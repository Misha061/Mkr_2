import {
  ConvergencePoint,
  ExistingStationRecord,
  FuzzyEvaluation,
  FuzzyRuleActivation,
  LocationPrediction,
  LocationRecord,
  OptimizationParams,
  OptimizationResult,
} from '../../src/types/ev.ts';
import {
  computeRegressionMetrics,
  distanceKm,
  evaluatePlacementMetrics,
  getLocationTotalDemand,
  getNearestExistingStationDist,
} from './metrics.ts';

function triangular(x: number, a: number, b: number, c: number): number {
  if (x <= a || x >= c) return 0;
  if (x === b) return 1;
  if (x < b) return (x - a) / (b - a);
  return (c - x) / (c - b);
}

function trapezoidal(x: number, a: number, b: number, c: number, d: number): number {
  if (x <= a || x >= d) return 0;
  if (x >= b && x <= c) return 1;
  if (x < b) return (x - a) / (b - a);
  return (d - x) / (d - c);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function suitabilityLabelFromScore(score: number): string {
  if (score >= 78) return 'Дуже висока';
  if (score >= 60) return 'Висока';
  if (score >= 42) return 'Помірна';
  return 'Низька';
}

export function evaluateFuzzySuitability(
  locations: LocationRecord[],
  existingStations: ExistingStationRecord[]
): FuzzyEvaluation[] {
  if (locations.length === 0) return [];

  const totals = locations.map((l) => getLocationTotalDemand(l));
  const minTraffic = Math.min(...locations.map((l) => l.trafficDensity));
  const maxTraffic = Math.max(...locations.map((l) => l.trafficDensity));
  const minDemand = Math.min(...totals);
  const maxDemand = Math.max(...totals);
  const minGrid = Math.min(...locations.map((l) => l.gridCapacityKw));
  const maxGrid = Math.max(...locations.map((l) => l.gridCapacityKw));

  const norm = (val: number, min: number, max: number) =>
    max > min ? clamp01((val - min) / (max - min)) : 0.5;

  return locations.map((loc, idx) => {
    const totalDemand = totals[idx];
    const nearestDist = getNearestExistingStationDist(loc, existingStations);

    const tNorm = norm(loc.trafficDensity, minTraffic, maxTraffic);
    const lNorm = clamp01(loc.existingStationLoad / 100);
    const dNorm = norm(totalDemand, minDemand, maxDemand);
    const gridNorm = norm(loc.gridCapacityKw, minGrid, maxGrid);
    const distNorm = clamp01(nearestDist / 3.0);
    const infraNorm = clamp01(gridNorm * 0.65 + distNorm * 0.35);

    // Fuzzification
    const trafficMF = {
      low: trapezoidal(tNorm, -0.1, 0.0, 0.25, 0.45),
      medium: triangular(tNorm, 0.25, 0.55, 0.8),
      high: trapezoidal(tNorm, 0.6, 0.8, 1.0, 1.1),
    };
    const loadMF = {
      free: trapezoidal(lNorm, -0.1, 0.0, 0.45, 0.62),
      moderate: triangular(lNorm, 0.5, 0.7, 0.85),
      overloaded: trapezoidal(lNorm, 0.75, 0.86, 1.0, 1.1),
    };
    const demandMF = {
      low: trapezoidal(dNorm, -0.1, 0.0, 0.28, 0.48),
      medium: triangular(dNorm, 0.3, 0.55, 0.8),
      high: trapezoidal(dNorm, 0.62, 0.82, 1.0, 1.1),
    };
    const infraMF = {
      weak: trapezoidal(infraNorm, -0.1, 0.0, 0.25, 0.48),
      adequate: triangular(infraNorm, 0.3, 0.55, 0.8),
      optimal: trapezoidal(infraNorm, 0.62, 0.82, 1.0, 1.1),
    };

    type ConsequentTerm = 'low' | 'medium' | 'high' | 'veryHigh';
    const rules: Array<{
      rule: string;
      strength: number;
      term: ConsequentTerm;
      consequent: string;
    }> = [
      {
        rule: 'ЯКЩО трафік Високий І попит Високий І навантаження Перевантажене',
        strength: Math.min(trafficMF.high, demandMF.high, loadMF.overloaded),
        term: 'veryHigh',
        consequent: 'Дуже висока придатність',
      },
      {
        rule: 'ЯКЩО попит Високий І інфраструктура Оптимальна',
        strength: Math.min(demandMF.high, infraMF.optimal),
        term: 'veryHigh',
        consequent: 'Дуже висока придатність',
      },
      {
        rule: 'ЯКЩО трафік Високий І навантаження Перевантажене І інфраструктура Достатня',
        strength: Math.min(trafficMF.high, loadMF.overloaded, infraMF.adequate),
        term: 'veryHigh',
        consequent: 'Дуже висока придатність',
      },
      {
        rule: 'ЯКЩО трафік Високий І попит Середній І навантаження Помірне',
        strength: Math.min(trafficMF.high, demandMF.medium, loadMF.moderate),
        term: 'high',
        consequent: 'Висока придатність',
      },
      {
        rule: 'ЯКЩО трафік Середній І попит Високий І інфраструктура Достатня',
        strength: Math.min(trafficMF.medium, demandMF.high, infraMF.adequate),
        term: 'high',
        consequent: 'Висока придатність',
      },
      {
        rule: 'ЯКЩО навантаження Перевантажене І інфраструктура Оптимальна',
        strength: Math.min(loadMF.overloaded, infraMF.optimal),
        term: 'high',
        consequent: 'Висока придатність',
      },
      {
        rule: 'ЯКЩО трафік Середній І навантаження Перевантажене І попит Середній',
        strength: Math.min(trafficMF.medium, loadMF.overloaded, demandMF.medium),
        term: 'high',
        consequent: 'Висока придатність',
      },
      {
        rule: 'ЯКЩО трафік Середній І попит Середній І інфраструктура Достатня',
        strength: Math.min(trafficMF.medium, demandMF.medium, infraMF.adequate),
        term: 'medium',
        consequent: 'Помірна придатність',
      },
      {
        rule: 'ЯКЩО трафік Високий І навантаження Вільне І попит Середній',
        strength: Math.min(trafficMF.high, loadMF.free, demandMF.medium),
        term: 'medium',
        consequent: 'Помірна придатність',
      },
      {
        rule: 'ЯКЩО попит Низький І інфраструктура Оптимальна І навантаження Помірне',
        strength: Math.min(demandMF.low, infraMF.optimal, loadMF.moderate),
        term: 'medium',
        consequent: 'Помірна придатність',
      },
      {
        rule: 'ЯКЩО трафік Низький І попит Середній І навантаження Перевантажене',
        strength: Math.min(trafficMF.low, demandMF.medium, loadMF.overloaded),
        term: 'medium',
        consequent: 'Помірна придатність',
      },
      {
        rule: 'ЯКЩО трафік Низький І попит Низький',
        strength: Math.min(trafficMF.low, demandMF.low),
        term: 'low',
        consequent: 'Низька придатність',
      },
      {
        rule: 'ЯКЩО навантаження Вільне І інфраструктура Слабка',
        strength: Math.min(loadMF.free, infraMF.weak),
        term: 'low',
        consequent: 'Низька придатність',
      },
      {
        rule: 'ЯКЩО попит Низький І навантаження Вільне',
        strength: Math.min(demandMF.low, loadMF.free),
        term: 'low',
        consequent: 'Низька придатність',
      },
    ];

    const aggregated: Record<ConsequentTerm, number> = {
      low: 0,
      medium: 0,
      high: 0,
      veryHigh: 0,
    };

    for (const r of rules) {
      if (r.strength > aggregated[r.term]) {
        aggregated[r.term] = r.strength;
      }
    }

    // Mamdani Centroid Defuzzification on universe [0, 100]
    let num = 0;
    let den = 0;
    for (let z = 0; z <= 100; z += 1) {
      const muLow = Math.min(aggregated.low, trapezoidal(z, -1, 0, 20, 40));
      const muMed = Math.min(aggregated.medium, triangular(z, 28, 48, 68));
      const muHigh = Math.min(aggregated.high, triangular(z, 55, 74, 90));
      const muVeryHigh = Math.min(aggregated.veryHigh, trapezoidal(z, 76, 88, 100, 101));
      const mu = Math.max(muLow, muMed, muHigh, muVeryHigh);
      num += z * mu;
      den += mu;
    }

    const suitabilityScore =
      den > 0 ? Math.round((num / den) * 100) / 100 : Math.round((tNorm * 45 + lNorm * 35 + dNorm * 20) * 100) / 100;

    // Fuzzy-weighted local demand prediction (TSK-style interpolation calibrated to urban demand dynamics)
    const baseSignal =
      loc.trafficDensity * 0.28 +
      loc.existingStationLoad * 6.35 +
      loc.parkingSpots * 3.1;

    const fuzzyCorrection =
      0.94 +
      0.08 * aggregated.veryHigh +
      0.04 * aggregated.high -
      0.03 * aggregated.low +
      0.03 * (loc.gridCapacityKw / Math.max(1, maxGrid));

    const predictedDemandKwh = Math.round(baseSignal * fuzzyCorrection * 10) / 10;

    const activatedRules: FuzzyRuleActivation[] = rules
      .filter((r) => r.strength > 0.01)
      .sort((a, b) => b.strength - a.strength)
      .slice(0, 5)
      .map((r) => ({
        rule: r.rule,
        strength: Math.round(r.strength * 1000) / 1000,
        consequent: r.consequent,
      }));

    return {
      locationId: loc.id,
      locationName: loc.name,
      district: loc.district,
      suitabilityScore,
      suitabilityLabel: suitabilityLabelFromScore(suitabilityScore),
      predictedDemandKwh,
      actualTotalDemandKwh: Math.round(totalDemand * 10) / 10,
      nearestStationDistKm: nearestDist,
      membership: {
        traffic: {
          low: Math.round(trafficMF.low * 1000) / 1000,
          medium: Math.round(trafficMF.medium * 1000) / 1000,
          high: Math.round(trafficMF.high * 1000) / 1000,
        },
        load: {
          free: Math.round(loadMF.free * 1000) / 1000,
          moderate: Math.round(loadMF.moderate * 1000) / 1000,
          overloaded: Math.round(loadMF.overloaded * 1000) / 1000,
        },
        demand: {
          low: Math.round(demandMF.low * 1000) / 1000,
          medium: Math.round(demandMF.medium * 1000) / 1000,
          high: Math.round(demandMF.high * 1000) / 1000,
        },
        infrastructure: {
          weak: Math.round(infraMF.weak * 1000) / 1000,
          adequate: Math.round(infraMF.adequate * 1000) / 1000,
          optimal: Math.round(infraMF.optimal * 1000) / 1000,
        },
      },
      activatedRules,
    };
  });
}

/**
 * Hybrid Fuzzy-Guided Optimization:
 * 1) Computes Mamdani fuzzy suitability and fuzzy-weighted local TSK demand regressions.
 * 2) Refines TSK demand rule weights using fast least-squares/gradient steps on fuzzy membership degrees.
 * 3) Runs Fuzzy-Guided Swarm + 2-opt local swap refinement to find optimal charging station placements.
 */
export function runHybridFuzzyOptimization(
  locations: LocationRecord[],
  existingStations: ExistingStationRecord[],
  params: OptimizationParams
): OptimizationResult {
  const t0 = performance.now();

  const k = Math.max(1, Math.min(params.stationsCount, locations.length));
  const fuzzyEvals = evaluateFuzzySuitability(locations, existingStations);
  const suitabilityMap = new Map<number, number>(
    fuzzyEvals.map((f) => [f.locationId, f.suitabilityScore])
  );

  // Calibrate fuzzy-weighted Takagi-Sugeno demand regression using fuzzy membership clusters
  // Each location has 3 cluster activations: low, medium, high suitability regimes
  const features = locations.map((loc, idx) => {
    const f = fuzzyEvals[idx];
    const wLow = Math.max(0.05, f.membership.demand.low + f.membership.traffic.low * 0.5);
    const wMed = Math.max(0.05, f.membership.demand.medium + f.membership.traffic.medium * 0.5);
    const wHigh = Math.max(0.05, f.membership.demand.high + f.membership.traffic.high * 0.5);
    const wSum = wLow + wMed + wHigh;
    return {
      loc,
      actual: getLocationTotalDemand(loc),
      suitability: f.suitabilityScore,
      mu: [wLow / wSum, wMed / wSum, wHigh / wSum] as [number, number, number],
    };
  });

  // Normalized features for stable fuzzy-TSK cluster regression
  const maxT = Math.max(...features.map((f) => f.loc.trafficDensity), 1);
  const maxL = Math.max(...features.map((f) => f.loc.existingStationLoad), 1);
  const maxP = Math.max(...features.map((f) => f.loc.parkingSpots), 1);
  const maxG = Math.max(...features.map((f) => f.loc.gridCapacityKw), 1);

  const clusterWeights = [
    [700, 450, 180, 40, 20],
    [800, 550, 200, 60, 40],
    [900, 650, 220, 80, 60],
  ];

  const lr = 0.18;
  for (let epoch = 0; epoch < 160; epoch++) {
    for (const item of features) {
      const x = [
        item.loc.trafficDensity / maxT,
        item.loc.existingStationLoad / maxL,
        item.loc.parkingSpots / maxP,
        item.loc.gridCapacityKw / maxG,
        1,
      ];
      let pred = 0;
      for (let c = 0; c < 3; c++) {
        let localPred = 0;
        for (let j = 0; j < 5; j++) {
          localPred += clusterWeights[c][j] * x[j];
        }
        pred += item.mu[c] * localPred;
      }
      const err = pred - item.actual;
      for (let c = 0; c < 3; c++) {
        const g = err * item.mu[c];
        for (let j = 0; j < 5; j++) {
          clusterWeights[c][j] -= lr * g * x[j] / features.length;
        }
      }
    }
  }

  const predictions: LocationPrediction[] = features.map((item) => {
    const x = [
      item.loc.trafficDensity / maxT,
      item.loc.existingStationLoad / maxL,
      item.loc.parkingSpots / maxP,
      item.loc.gridCapacityKw / maxG,
      1,
    ];
    let pred = 0;
    for (let c = 0; c < 3; c++) {
      let localPred = 0;
      for (let j = 0; j < 5; j++) {
        localPred += clusterWeights[c][j] * x[j];
      }
      pred += item.mu[c] * localPred;
    }
    const predicted = Math.round(Math.max(0, pred) * 10) / 10;

    return {
      locationId: item.loc.id,
      locationName: item.loc.name,
      actualDemandKwh: Math.round(item.actual * 10) / 10,
      predictedDemandKwh: predicted,
      errorKwh: Math.round(Math.abs(item.actual - predicted) * 10) / 10,
      suitabilityScore: item.suitability,
    };
  });

  // Fuzzy-guided placement search (initialize with top fuzzy candidates + fuzzy-weighted dispersion)
  const rankedByFuzzy = [...fuzzyEvals].sort((a, b) => b.suitabilityScore - a.suitabilityScore);
  let bestIds = rankedByFuzzy.slice(0, k).map((f) => f.locationId);

  // Greedy fuzzy-spatial seeding to avoid picking adjacent spots initially
  const greedyIds: number[] = [];
  for (const cand of rankedByFuzzy) {
    if (greedyIds.length >= k) break;
    const candLoc = locations.find((l) => l.id === cand.locationId);
    if (!candLoc) continue;
    const tooClose = greedyIds.some((gid) => {
      const gloc = locations.find((l) => l.id === gid);
      return gloc
        ? distanceKm(candLoc.coordX, candLoc.coordY, gloc.coordX, gloc.coordY) <
            params.coverageRadiusKm * 0.55
        : false;
    });
    if (!tooClose) greedyIds.push(cand.locationId);
  }
  for (const cand of rankedByFuzzy) {
    if (greedyIds.length >= k) break;
    if (!greedyIds.includes(cand.locationId)) greedyIds.push(cand.locationId);
  }

  let bestEval = evaluatePlacementMetrics(
    bestIds,
    locations,
    existingStations,
    suitabilityMap,
    params.coverageRadiusKm
  );
  const greedyEval = evaluatePlacementMetrics(
    greedyIds,
    locations,
    existingStations,
    suitabilityMap,
    params.coverageRadiusKm
  );
  if (greedyEval.objectiveScore > bestEval.objectiveScore) {
    bestIds = greedyIds;
    bestEval = greedyEval;
  }

  // Hybrid swarm + local 2-opt swap search
  const iterations = Math.max(20, Math.min(params.psoIterations || 50, 80));
  const convergenceHistory: ConvergencePoint[] = [];
  let currentIds = [...bestIds];

  for (let iter = 1; iter <= iterations; iter++) {
    let sumFitness = 0;
    let trials = 0;

    // Explore 1-swap neighbors guided by fuzzy suitability
    for (let sIdx = 0; sIdx < currentIds.length; sIdx++) {
      for (const candidate of rankedByFuzzy) {
        if (currentIds.includes(candidate.locationId)) continue;
        const trial = [...currentIds];
        trial[sIdx] = candidate.locationId;
        const evalTrial = evaluatePlacementMetrics(
          trial,
          locations,
          existingStations,
          suitabilityMap,
          params.coverageRadiusKm
        );
        sumFitness += evalTrial.objectiveScore;
        trials++;

        if (evalTrial.objectiveScore > bestEval.objectiveScore) {
          bestEval = evalTrial;
          bestIds = trial;
        }
      }
      if (trials > 45) break;
    }

    currentIds = [...bestIds];

    // Controlled perturbation to escape local optima on early iterations
    if (iter < iterations * 0.7 && locations.length > k) {
      const unselected = locations.filter((l) => !currentIds.includes(l.id));
      if (unselected.length > 0) {
        const swapOut = iter % k;
        const pickIn = unselected[(iter * 3) % unselected.length];
        currentIds[swapOut] = pickIn.id;
      }
    }

    const avgFit = trials > 0 ? sumFitness / trials : bestEval.objectiveScore;
    convergenceHistory.push({
      iteration: iter,
      bestFitness: bestEval.objectiveScore,
      avgFitness: Math.round(avgFit * 100) / 100,
    });
  }

  const regMetrics = computeRegressionMetrics(predictions);
  const executionTimeMs = Math.round((performance.now() - t0) * 1000) / 1000;

  return {
    algorithm: 'HYBRID_FUZZY',
    stationsToPlace: k,
    executionTimeMs,
    demandAccuracyPct: regMetrics.demandAccuracyPct,
    maeKwh: regMetrics.maeKwh,
    rmseKwh: regMetrics.rmseKwh,
    r2Score: regMetrics.r2Score,
    coveragePct: bestEval.coveragePct,
    objectiveScore: bestEval.objectiveScore,
    avgSuitability: bestEval.avgSuitability,
    selectedLocationIds: bestIds,
    convergenceHistory,
    predictions,
    params,
  };
}
