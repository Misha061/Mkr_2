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
 * Genetic Algorithm (GA):
 * - Evolves both demand model parameters and fixed-cardinality chromosome sets of K station locations
 *   using tournament selection, set-preserving crossover, swap mutation, and elitism.
 */
export function runGaOptimization(
  locations: LocationRecord[],
  existingStations: ExistingStationRecord[],
  params: OptimizationParams
): OptimizationResult {
  const t0 = performance.now();
  const n = locations.length;
  const k = Math.max(1, Math.min(params.stationsCount, n));

  const popSize = Math.max(16, Math.min(params.gaPopulationSize || 40, 100));
  const generations = Math.max(15, Math.min(params.gaGenerations || 60, 150));
  const crossoverRate = Math.max(0.4, Math.min(params.gaCrossoverRate || 0.82, 0.98));
  const mutationRate = Math.max(0.02, Math.min(params.gaMutationRate || 0.14, 0.5));

  const rand = seededRandom(137 + n * 11 + k * 19);

  const fuzzyEvals = evaluateFuzzySuitability(locations, existingStations);
  const suitabilityMap = new Map<number, number>(
    fuzzyEvals.map((f) => [f.locationId, f.suitabilityScore])
  );

  // Part 1: Evolutionary calibration of demand regression genes [wTraffic, wLoad, wParking, bias]
  const actuals = locations.map((l) => getLocationTotalDemand(l));
  const dists = locations.map((l) => getNearestExistingStationDist(l, existingStations));

  interface RegIndividual {
    genes: [number, number, number, number];
    mse: number;
  }

  const evalRegMse = (g: [number, number, number, number]): number => {
    let mse = 0;
    for (let i = 0; i < n; i++) {
      const l = locations[i];
      const pred =
        g[0] * l.trafficDensity +
        g[1] * l.existingStationLoad +
        g[2] * l.parkingSpots +
        g[3] +
        dists[i] * 2.5;
      const d = pred - actuals[i];
      mse += d * d;
    }
    return mse / Math.max(1, n);
  };

  let regPop: RegIndividual[] = Array.from({ length: 30 }, () => {
    const genes: [number, number, number, number] = [
      0.16 + rand() * 0.24,
      3.5 + rand() * 5.2,
      1.2 + rand() * 4.2,
      -25 + rand() * 60,
    ];
    return { genes, mse: evalRegMse(genes) };
  });

  const regGens = Math.max(25, Math.floor(generations * 0.75));
  for (let gen = 0; gen < regGens; gen++) {
    regPop.sort((a, b) => a.mse - b.mse);
    const nextReg: RegIndividual[] = [regPop[0], regPop[1]];
    while (nextReg.length < regPop.length) {
      const p1 = regPop[Math.floor(rand() * 12)];
      const p2 = regPop[Math.floor(rand() * 12)];
      const alpha = rand();
      const child: [number, number, number, number] = [
        alpha * p1.genes[0] + (1 - alpha) * p2.genes[0],
        alpha * p1.genes[1] + (1 - alpha) * p2.genes[1],
        alpha * p1.genes[2] + (1 - alpha) * p2.genes[2],
        alpha * p1.genes[3] + (1 - alpha) * p2.genes[3],
      ];
      if (rand() < 0.28) {
        const idx = Math.floor(rand() * 4);
        const scales = [0.03, 0.55, 0.45, 7.0];
        child[idx] += (rand() - 0.5) * scales[idx];
      }
      nextReg.push({ genes: child, mse: evalRegMse(child) });
    }
    regPop = nextReg;
  }

  regPop.sort((a, b) => a.mse - b.mse);
  const bestRegGenes = regPop[0].genes;

  const predictions: LocationPrediction[] = locations.map((loc, idx) => {
    const predicted =
      Math.round(
        Math.max(
          0,
          bestRegGenes[0] * loc.trafficDensity +
            bestRegGenes[1] * loc.existingStationLoad +
            bestRegGenes[2] * loc.parkingSpots +
            bestRegGenes[3] +
            dists[idx] * 2.5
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

  // Part 2: Genetic Algorithm for selecting optimal K distinct station IDs
  const allIds = locations.map((l) => l.id);

  const randomChromosome = (): number[] => {
    const pool = [...allIds];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, k);
  };

  interface Chromosome {
    genes: number[];
    fitness: number;
    coverage: number;
    avgSuitability: number;
  }

  const evaluateChromosome = (genes: number[]): Chromosome => {
    const m = evaluatePlacementMetrics(
      genes,
      locations,
      existingStations,
      suitabilityMap,
      params.coverageRadiusKm
    );
    return {
      genes,
      fitness: m.objectiveScore,
      coverage: m.coveragePct,
      avgSuitability: m.avgSuitability,
    };
  };

  let population: Chromosome[] = Array.from({ length: popSize }, () =>
    evaluateChromosome(randomChromosome())
  );

  const tournamentSelect = (pop: Chromosome[]): Chromosome => {
    let best = pop[Math.floor(rand() * pop.length)];
    for (let i = 0; i < 2; i++) {
      const cand = pop[Math.floor(rand() * pop.length)];
      if (cand.fitness > best.fitness) best = cand;
    }
    return best;
  };

  const crossover = (a: number[], b: number[]): number[] => {
    const union = Array.from(new Set([...a, ...b]));
    for (let i = union.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [union[i], union[j]] = [union[j], union[i]];
    }
    const child = union.slice(0, k);
    if (child.length < k) {
      for (const id of allIds) {
        if (child.length >= k) break;
        if (!child.includes(id)) child.push(id);
      }
    }
    return child;
  };

  const mutate = (genes: number[]): number[] => {
    if (n <= k) return genes;
    const copy = [...genes];
    const unselected = allIds.filter((id) => !copy.includes(id));
    if (unselected.length === 0) return copy;
    const pos = Math.floor(rand() * k);
    const replacement = unselected[Math.floor(rand() * unselected.length)];
    copy[pos] = replacement;
    return copy;
  };

  population.sort((a, b) => b.fitness - a.fitness);
  let bestEver = population[0];
  const convergenceHistory: ConvergencePoint[] = [];

  for (let gen = 1; gen <= generations; gen++) {
    population.sort((a, b) => b.fitness - a.fitness);
    if (population[0].fitness > bestEver.fitness) {
      bestEver = population[0];
    }

    const avgFitness =
      population.reduce((sum, ind) => sum + ind.fitness, 0) / population.length;

    convergenceHistory.push({
      iteration: gen,
      bestFitness: Math.round(bestEver.fitness * 100) / 100,
      avgFitness: Math.round(avgFitness * 100) / 100,
    });

    // Elitism: keep top 2 individuals
    const nextGen: Chromosome[] = [population[0], population[1]];

    while (nextGen.length < popSize) {
      const p1 = tournamentSelect(population);
      const p2 = tournamentSelect(population);
      let childGenes =
        rand() < crossoverRate ? crossover(p1.genes, p2.genes) : [...p1.genes];
      if (rand() < mutationRate) {
        childGenes = mutate(childGenes);
      }
      nextGen.push(evaluateChromosome(childGenes));
    }

    population = nextGen;
  }

  population.sort((a, b) => b.fitness - a.fitness);
  if (population[0].fitness > bestEver.fitness) {
    bestEver = population[0];
  }

  const regMetrics = computeRegressionMetrics(predictions);
  const executionTimeMs = Math.round((performance.now() - t0) * 1000) / 1000;

  return {
    algorithm: 'GA',
    stationsToPlace: k,
    executionTimeMs,
    demandAccuracyPct: regMetrics.demandAccuracyPct,
    maeKwh: regMetrics.maeKwh,
    rmseKwh: regMetrics.rmseKwh,
    r2Score: regMetrics.r2Score,
    coveragePct: bestEver.coverage,
    objectiveScore: bestEver.fitness,
    avgSuitability: bestEver.avgSuitability,
    selectedLocationIds: bestEver.genes,
    convergenceHistory,
    predictions,
    params,
  };
}
