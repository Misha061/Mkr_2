import {
  ConvergencePoint,
  ExistingStationRecord,
  LocationPrediction,
  LocationRecord,
  OptimizationParams,
  OptimizationResult,
} from '../../src/types/ev.ts';
import { evaluateFuzzySuitability } from './fuzzy.ts';
import {
  computeRegressionMetrics,
  evaluatePlacementMetrics,
  getLocationTotalDemand,
  getNearestExistingStationDist,
} from './metrics.ts';

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Particle Swarm Optimization (PSO):
 * - Optimizes both the selection of K charging station locations (continuous priority vector -> top-K)
 *   and calibrates demand forecasting regression weights via swarm search.
 */
export function runPsoOptimization(
  locations: LocationRecord[],
  existingStations: ExistingStationRecord[],
  params: OptimizationParams
): OptimizationResult {
  const t0 = performance.now();
  const n = locations.length;
  const k = Math.max(1, Math.min(params.stationsCount, n));

  const swarmSize = Math.max(12, Math.min(params.psoSwarmSize || 30, 80));
  const iterations = Math.max(15, Math.min(params.psoIterations || 50, 150));
  const wMax = params.psoInertia || 0.78;
  const wMin = 0.35;
  const c1 = params.psoC1 || 1.65;
  const c2 = params.psoC2 || 1.75;

  const rand = seededRandom(42 + n * 7 + k * 13);

  const fuzzyEvals = evaluateFuzzySuitability(locations, existingStations);
  const suitabilityMap = new Map<number, number>(
    fuzzyEvals.map((f) => [f.locationId, f.suitabilityScore])
  );

  // Part 1: PSO calibration of demand prediction weights [wTraffic, wLoad, wParking, wDist]
  const regSwarmSize = 24;
  const regIters = Math.max(25, Math.floor(iterations * 0.8));
  const actuals = locations.map((l) => getLocationTotalDemand(l));
  const dists = locations.map((l) => getNearestExistingStationDist(l, existingStations));

  interface RegParticle {
    pos: [number, number, number, number];
    vel: [number, number, number, number];
    bestPos: [number, number, number, number];
    bestErr: number;
  }

  const evalRegError = (w: [number, number, number, number]): number => {
    let mse = 0;
    for (let i = 0; i < n; i++) {
      const l = locations[i];
      const pred =
        w[0] * l.trafficDensity +
        w[1] * l.existingStationLoad +
        w[2] * l.parkingSpots +
        w[3] * dists[i];
      const diff = pred - actuals[i];
      mse += diff * diff;
    }
    return mse / Math.max(1, n);
  };

  const regSwarm: RegParticle[] = [];
  let gBestRegPos: [number, number, number, number] = [0.28, 6.2, 3.0, 12.0];
  let gBestRegErr = Infinity;

  for (let p = 0; p < regSwarmSize; p++) {
    const pos: [number, number, number, number] = [
      0.15 + rand() * 0.25,
      3.5 + rand() * 5.0,
      1.0 + rand() * 4.5,
      -20 + rand() * 50,
    ];
    const vel: [number, number, number, number] = [
      (rand() - 0.5) * 0.04,
      (rand() - 0.5) * 0.6,
      (rand() - 0.5) * 0.5,
      (rand() - 0.5) * 4.0,
    ];
    const err = evalRegError(pos);
    if (err < gBestRegErr) {
      gBestRegErr = err;
      gBestRegPos = [...pos];
    }
    regSwarm.push({ pos, vel, bestPos: [...pos], bestErr: err });
  }

  for (let it = 0; it < regIters; it++) {
    const w = wMax - ((wMax - wMin) * it) / regIters;
    for (const p of regSwarm) {
      for (let d = 0; d < 4; d++) {
        p.vel[d] =
          w * p.vel[d] +
          c1 * rand() * (p.bestPos[d] - p.pos[d]) +
          c2 * rand() * (gBestRegPos[d] - p.pos[d]);
        p.pos[d] += p.vel[d];
      }
      const err = evalRegError(p.pos);
      if (err < p.bestErr) {
        p.bestErr = err;
        p.bestPos = [...p.pos];
        if (err < gBestRegErr) {
          gBestRegErr = err;
          gBestRegPos = [...p.pos];
        }
      }
    }
  }

  const predictions: LocationPrediction[] = locations.map((loc, idx) => {
    const predicted =
      Math.round(
        Math.max(
          0,
          gBestRegPos[0] * loc.trafficDensity +
            gBestRegPos[1] * loc.existingStationLoad +
            gBestRegPos[2] * loc.parkingSpots +
            gBestRegPos[3] * dists[idx]
        ) * 10
      ) / 10;
    const actual = Math.round(actuals[idx] * 10) / 10;
    return {
      locationId: loc.id,
      locationName: loc.name,
      actualDemandKwh: actual,
      predictedDemandKwh: predicted,
      errorKwh: Math.round(Math.abs(actual - predicted) * 10) / 10,
      suitabilityScore: suitabilityMap.get(loc.id) ?? 50,
    };
  });

  // Part 2: PSO spatial placement optimization (continuous priority vector in [0,1]^N -> top K)
  const decodeTopK = (pos: number[]): number[] => {
    return pos
      .map((val, idx) => ({ val, id: locations[idx].id }))
      .sort((a, b) => b.val - a.val)
      .slice(0, k)
      .map((item) => item.id);
  };

  interface PlacementParticle {
    pos: number[];
    vel: number[];
    bestPos: number[];
    bestFitness: number;
  }

  const swarm: PlacementParticle[] = [];
  let gBestPos: number[] = [];
  let gBestFitness = -Infinity;
  let gBestSelected: number[] = [];
  let gBestCoverage = 0;
  let gBestSuitability = 0;

  for (let p = 0; p < swarmSize; p++) {
    const pos = Array.from({ length: n }, () => rand());
    const vel = Array.from({ length: n }, () => (rand() - 0.5) * 0.25);
    const selected = decodeTopK(pos);
    const metrics = evaluatePlacementMetrics(
      selected,
      locations,
      existingStations,
      suitabilityMap,
      params.coverageRadiusKm
    );

    if (metrics.objectiveScore > gBestFitness) {
      gBestFitness = metrics.objectiveScore;
      gBestPos = [...pos];
      gBestSelected = selected;
      gBestCoverage = metrics.coveragePct;
      gBestSuitability = metrics.avgSuitability;
    }

    swarm.push({
      pos,
      vel,
      bestPos: [...pos],
      bestFitness: metrics.objectiveScore,
    });
  }

  const convergenceHistory: ConvergencePoint[] = [];

  for (let iter = 1; iter <= iterations; iter++) {
    const w = wMax - ((wMax - wMin) * iter) / iterations;
    let sumFitness = 0;

    for (const particle of swarm) {
      for (let d = 0; d < n; d++) {
        const r1 = rand();
        const r2 = rand();
        let v =
          w * particle.vel[d] +
          c1 * r1 * (particle.bestPos[d] - particle.pos[d]) +
          c2 * r2 * (gBestPos[d] - particle.pos[d]);
        v = Math.max(-0.45, Math.min(0.45, v));
        particle.vel[d] = v;
        particle.pos[d] = Math.max(0, Math.min(1, particle.pos[d] + v));
      }

      const selected = decodeTopK(particle.pos);
      const metrics = evaluatePlacementMetrics(
        selected,
        locations,
        existingStations,
        suitabilityMap,
        params.coverageRadiusKm
      );
      sumFitness += metrics.objectiveScore;

      if (metrics.objectiveScore > particle.bestFitness) {
        particle.bestFitness = metrics.objectiveScore;
        particle.bestPos = [...particle.pos];
      }

      if (metrics.objectiveScore > gBestFitness) {
        gBestFitness = metrics.objectiveScore;
        gBestPos = [...particle.pos];
        gBestSelected = selected;
        gBestCoverage = metrics.coveragePct;
        gBestSuitability = metrics.avgSuitability;
      }
    }

    convergenceHistory.push({
      iteration: iter,
      bestFitness: Math.round(gBestFitness * 100) / 100,
      avgFitness: Math.round((sumFitness / swarmSize) * 100) / 100,
    });
  }

  const regMetrics = computeRegressionMetrics(predictions);
  const executionTimeMs = Math.round((performance.now() - t0) * 1000) / 1000;

  return {
    algorithm: 'PSO',
    stationsToPlace: k,
    executionTimeMs,
    demandAccuracyPct: regMetrics.demandAccuracyPct,
    maeKwh: regMetrics.maeKwh,
    rmseKwh: regMetrics.rmseKwh,
    r2Score: regMetrics.r2Score,
    coveragePct: gBestCoverage,
    objectiveScore: Math.round(gBestFitness * 100) / 100,
    avgSuitability: gBestSuitability,
    selectedLocationIds: gBestSelected,
    convergenceHistory,
    predictions,
    params,
  };
}
