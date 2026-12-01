import {
  ExistingStationRecord,
  LocationPrediction,
  LocationRecord,
} from '../../src/types/ev.ts';

export function distanceKm(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

export function getLocationTotalDemand(loc: LocationRecord): number {
  return loc.demandProfiles.reduce((sum, s) => sum + s.demandKwh, 0);
}

export function getLocationPeakDemand(loc: LocationRecord): number {
  if (loc.demandProfiles.length === 0) return 0;
  return Math.max(...loc.demandProfiles.map((s) => s.demandKwh));
}

export function getNearestExistingStationDist(
  loc: LocationRecord,
  existingStations: ExistingStationRecord[]
): number {
  if (existingStations.length === 0) return 5.0;
  let minD = Infinity;
  for (const st of existingStations) {
    const d = distanceKm(loc.coordX, loc.coordY, st.coordX, st.coordY);
    if (d < minD) minD = d;
  }
  return Math.round(minD * 100) / 100;
}

export function evaluatePlacementMetrics(
  selectedIds: number[],
  locations: LocationRecord[],
  existingStations: ExistingStationRecord[],
  suitabilityById: Map<number, number>,
  coverageRadiusKm: number
): {
  objectiveScore: number;
  coveragePct: number;
  avgSuitability: number;
} {
  const selectedSet = new Set(selectedIds);
  const selectedLocs = locations.filter((l) => selectedSet.has(l.id));
  if (selectedLocs.length === 0) {
    return { objectiveScore: 0, coveragePct: 0, avgSuitability: 0 };
  }

  let totalUrbanDemand = 0;
  let coveredDemand = 0;

  for (const loc of locations) {
    const dTotal = getLocationTotalDemand(loc);
    totalUrbanDemand += dTotal;

    let bestCapture = 0;
    for (const sel of selectedLocs) {
      const dist = distanceKm(loc.coordX, loc.coordY, sel.coordX, sel.coordY);
      if (dist <= coverageRadiusKm) {
        const decay = 1 - (dist / (coverageRadiusKm * 1.15)) * 0.45;
        if (decay > bestCapture) bestCapture = decay;
      }
    }

    // Existing stations with spare capacity also cover a fraction of demand
    for (const st of existingStations) {
      const dist = distanceKm(loc.coordX, loc.coordY, st.coordX, st.coordY);
      if (dist <= coverageRadiusKm * 0.85) {
        const spareFactor = Math.max(0.15, (100 - st.currentLoadPct) / 100);
        const existingCapture = spareFactor * (1 - dist / coverageRadiusKm) * 0.65;
        if (existingCapture > bestCapture) bestCapture = existingCapture;
      }
    }

    coveredDemand += dTotal * Math.min(1, bestCapture);
  }

  // Dispersion bonus so selected stations do not cluster on top of each other
  let minPairDist = Infinity;
  if (selectedLocs.length > 1) {
    for (let i = 0; i < selectedLocs.length; i++) {
      for (let j = i + 1; j < selectedLocs.length; j++) {
        const d = distanceKm(
          selectedLocs[i].coordX,
          selectedLocs[i].coordY,
          selectedLocs[j].coordX,
          selectedLocs[j].coordY
        );
        if (d < minPairDist) minPairDist = d;
      }
    }
  } else {
    minPairDist = coverageRadiusKm;
  }

  const avgSuitability =
    selectedLocs.reduce((s, l) => s + (suitabilityById.get(l.id) ?? 50), 0) /
    selectedLocs.length;

  const coveragePct =
    totalUrbanDemand > 0 ? Math.min(100, (coveredDemand / totalUrbanDemand) * 100) : 0;

  const dispersionFactor = Math.min(1, minPairDist / Math.max(0.8, coverageRadiusKm * 0.75));
  const objectiveScore =
    coveragePct * 0.52 + avgSuitability * 0.36 + dispersionFactor * 12;

  return {
    objectiveScore: Math.round(objectiveScore * 100) / 100,
    coveragePct: Math.round(coveragePct * 100) / 100,
    avgSuitability: Math.round(avgSuitability * 100) / 100,
  };
}

export function computeRegressionMetrics(predictions: LocationPrediction[]): {
  maeKwh: number;
  rmseKwh: number;
  r2Score: number;
  demandAccuracyPct: number;
} {
  if (predictions.length === 0) {
    return { maeKwh: 0, rmseKwh: 0, r2Score: 0, demandAccuracyPct: 0 };
  }

  const n = predictions.length;
  let sumAbsErr = 0;
  let sumSqErr = 0;
  let sumActual = 0;

  for (const p of predictions) {
    const err = Math.abs(p.actualDemandKwh - p.predictedDemandKwh);
    sumAbsErr += err;
    sumSqErr += err * err;
    sumActual += p.actualDemandKwh;
  }

  const meanActual = sumActual / n;
  const maeKwh = sumAbsErr / n;
  const rmseKwh = Math.sqrt(sumSqErr / n);

  let ssTot = 0;
  for (const p of predictions) {
    const diff = p.actualDemandKwh - meanActual;
    ssTot += diff * diff;
  }
  const r2Score = ssTot > 0 ? Math.max(0, 1 - sumSqErr / ssTot) : 1;
  const demandAccuracyPct =
    meanActual > 0 ? Math.max(0, Math.min(99.9, (1 - maeKwh / meanActual) * 100)) : 0;

  return {
    maeKwh: Math.round(maeKwh * 100) / 100,
    rmseKwh: Math.round(rmseKwh * 100) / 100,
    r2Score: Math.round(r2Score * 10000) / 10000,
    demandAccuracyPct: Math.round(demandAccuracyPct * 100) / 100,
  };
}
