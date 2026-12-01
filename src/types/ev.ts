export const TIME_SLOTS = [
  '00:00-06:00',
  '06:00-10:00',
  '10:00-14:00',
  '14:00-18:00',
  '18:00-22:00',
  '22:00-00:00',
] as const;

export type TimeSlot = (typeof TIME_SLOTS)[number];

export interface DemandSlot {
  id?: number;
  locationId?: number;
  timeSlot: string;
  demandKwh: number;
  evFlow: number;
}

export interface LocationRecord {
  id: number;
  name: string;
  district: string;
  coordX: number;
  coordY: number;
  latitude: number;
  longitude: number;
  trafficDensity: number;
  existingStationLoad: number;
  gridCapacityKw: number;
  parkingSpots: number;
  demandProfiles: DemandSlot[];
}

export interface ExistingStationRecord {
  id: number;
  name: string;
  district: string;
  coordX: number;
  coordY: number;
  latitude: number;
  longitude: number;
  chargersCount: number;
  currentLoadPct: number;
  powerKw: number;
}

export interface FuzzyRuleActivation {
  rule: string;
  strength: number;
  consequent: string;
}

export interface FuzzyEvaluation {
  locationId: number;
  locationName: string;
  district: string;
  suitabilityScore: number;
  suitabilityLabel: string;
  predictedDemandKwh: number;
  actualTotalDemandKwh: number;
  nearestStationDistKm: number;
  membership: {
    traffic: { low: number; medium: number; high: number };
    load: { free: number; moderate: number; overloaded: number };
    demand: { low: number; medium: number; high: number };
    infrastructure: { weak: number; adequate: number; optimal: number };
  };
  activatedRules: FuzzyRuleActivation[];
}

export type AlgorithmType = 'PSO' | 'GA' | 'HYBRID_FUZZY';

export interface OptimizationParams {
  stationsCount: number;
  coverageRadiusKm: number;
  psoSwarmSize: number;
  psoIterations: number;
  psoInertia: number;
  psoC1: number;
  psoC2: number;
  gaPopulationSize: number;
  gaGenerations: number;
  gaCrossoverRate: number;
  gaMutationRate: number;
}

export interface ConvergencePoint {
  iteration: number;
  bestFitness: number;
  avgFitness: number;
}

export interface LocationPrediction {
  locationId: number;
  locationName: string;
  actualDemandKwh: number;
  predictedDemandKwh: number;
  errorKwh: number;
  suitabilityScore: number;
}

export interface OptimizationResult {
  id?: number;
  algorithm: AlgorithmType;
  stationsToPlace: number;
  executionTimeMs: number;
  demandAccuracyPct: number;
  maeKwh: number;
  rmseKwh: number;
  r2Score: number;
  coveragePct: number;
  objectiveScore: number;
  avgSuitability: number;
  selectedLocationIds: number[];
  convergenceHistory: ConvergencePoint[];
  predictions: LocationPrediction[];
  params: OptimizationParams;
  createdAt?: string;
}

export interface ComparisonReport {
  runs: OptimizationResult[];
  bestByAccuracy: AlgorithmType;
  bestBySpeed: AlgorithmType;
  bestOverall: AlgorithmType;
  summaryText: string;
}
