import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { evaluateFuzzySuitability, runHybridFuzzyOptimization } from './server/algorithms/fuzzy.ts';
import { runGaOptimization } from './server/algorithms/ga.ts';
import { runPsoOptimization } from './server/algorithms/pso.ts';
import {
  clearExperiments,
  createExistingStation,
  createLocation,
  deleteExistingStation,
  deleteLocation,
  getAllLocations,
  getExistingStations,
  getExperiments,
  initDatabase,
  resetDatabaseToDefaults,
  saveExperiment,
  updateLocation,
} from './server/db.ts';
import {
  AlgorithmType,
  ComparisonReport,
  OptimizationParams,
  OptimizationResult,
} from './src/types/ev.ts';

const DEFAULT_PARAMS: OptimizationParams = {
  stationsCount: 5,
  coverageRadiusKm: 1.8,
  psoSwarmSize: 32,
  psoIterations: 50,
  psoInertia: 0.78,
  psoC1: 1.65,
  psoC2: 1.75,
  gaPopulationSize: 40,
  gaGenerations: 60,
  gaCrossoverRate: 0.82,
  gaMutationRate: 0.14,
};

function sanitizeParams(raw: Partial<OptimizationParams> | undefined): OptimizationParams {
  return {
    stationsCount: Math.max(1, Math.min(Number(raw?.stationsCount ?? DEFAULT_PARAMS.stationsCount), 15)),
    coverageRadiusKm: Math.max(0.5, Math.min(Number(raw?.coverageRadiusKm ?? DEFAULT_PARAMS.coverageRadiusKm), 5)),
    psoSwarmSize: Math.max(10, Math.min(Number(raw?.psoSwarmSize ?? DEFAULT_PARAMS.psoSwarmSize), 100)),
    psoIterations: Math.max(10, Math.min(Number(raw?.psoIterations ?? DEFAULT_PARAMS.psoIterations), 150)),
    psoInertia: Math.max(0.2, Math.min(Number(raw?.psoInertia ?? DEFAULT_PARAMS.psoInertia), 0.99)),
    psoC1: Math.max(0.5, Math.min(Number(raw?.psoC1 ?? DEFAULT_PARAMS.psoC1), 3.0)),
    psoC2: Math.max(0.5, Math.min(Number(raw?.psoC2 ?? DEFAULT_PARAMS.psoC2), 3.0)),
    gaPopulationSize: Math.max(12, Math.min(Number(raw?.gaPopulationSize ?? DEFAULT_PARAMS.gaPopulationSize), 120)),
    gaGenerations: Math.max(10, Math.min(Number(raw?.gaGenerations ?? DEFAULT_PARAMS.gaGenerations), 150)),
    gaCrossoverRate: Math.max(0.3, Math.min(Number(raw?.gaCrossoverRate ?? DEFAULT_PARAMS.gaCrossoverRate), 1.0)),
    gaMutationRate: Math.max(0.01, Math.min(Number(raw?.gaMutationRate ?? DEFAULT_PARAMS.gaMutationRate), 0.6)),
  };
}

function runAlgorithmByType(
  algorithm: AlgorithmType,
  params: OptimizationParams
): OptimizationResult {
  const locations = getAllLocations();
  const existingStations = getExistingStations();

  if (locations.length === 0) {
    throw new Error('База даних локацій порожня');
  }

  switch (algorithm) {
    case 'PSO':
      return runPsoOptimization(locations, existingStations, params);
    case 'GA':
      return runGaOptimization(locations, existingStations, params);
    case 'HYBRID_FUZZY':
      return runHybridFuzzyOptimization(locations, existingStations, params);
    default:
      throw new Error('Невідомий алгоритм оптимізації');
  }
}

async function startServer() {
  initDatabase();

  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/overview', (_req, res) => {
    try {
      const locations = getAllLocations();
      const existingStations = getExistingStations();
      const fuzzyEvaluations = evaluateFuzzySuitability(locations, existingStations);
      const experiments = getExperiments();
      res.json({
        locations,
        existingStations,
        fuzzyEvaluations,
        experiments,
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/locations', (req, res) => {
    try {
      const {
        name,
        district,
        coordX,
        coordY,
        trafficDensity,
        existingStationLoad,
        gridCapacityKw,
        parkingSpots,
        demandProfiles,
      } = req.body;

      if (!name || !district) {
        res.status(400).json({ error: 'Вкажіть назву локації та район' });
        return;
      }

      const created = createLocation({
        name: String(name).trim(),
        district: String(district).trim(),
        coordX: Math.max(0, Math.min(10, Number(coordX) || 5)),
        coordY: Math.max(0, Math.min(10, Number(coordY) || 5)),
        trafficDensity: Math.max(100, Number(trafficDensity) || 1500),
        existingStationLoad: Math.max(0, Math.min(100, Number(existingStationLoad) || 65)),
        gridCapacityKw: Math.max(50, Number(gridCapacityKw) || 350),
        parkingSpots: Math.max(4, Math.round(Number(parkingSpots) || 24)),
        demandProfiles,
      });

      res.status(201).json(created);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.put('/api/locations/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isFinite(id)) {
        res.status(400).json({ error: 'Некоректний ідентифікатор' });
        return;
      }
      const updated = updateLocation(id, {
        name: String(req.body.name ?? '').trim(),
        district: String(req.body.district ?? '').trim(),
        coordX: Math.max(0, Math.min(10, Number(req.body.coordX) || 5)),
        coordY: Math.max(0, Math.min(10, Number(req.body.coordY) || 5)),
        trafficDensity: Math.max(100, Number(req.body.trafficDensity) || 1500),
        existingStationLoad: Math.max(0, Math.min(100, Number(req.body.existingStationLoad) || 65)),
        gridCapacityKw: Math.max(50, Number(req.body.gridCapacityKw) || 350),
        parkingSpots: Math.max(4, Math.round(Number(req.body.parkingSpots) || 24)),
        demandProfiles: req.body.demandProfiles,
      });

      if (!updated) {
        res.status(404).json({ error: 'Локацію не знайдено' });
        return;
      }
      res.json(updated);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/locations/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      const ok = deleteLocation(id);
      if (!ok) {
        res.status(404).json({ error: 'Локацію не знайдено' });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/stations', (req, res) => {
    try {
      const { name, district, coordX, coordY, chargersCount, currentLoadPct, powerKw } = req.body;
      if (!name || !district) {
        res.status(400).json({ error: 'Вкажіть назву станції та район' });
        return;
      }
      const created = createExistingStation({
        name: String(name).trim(),
        district: String(district).trim(),
        coordX: Math.max(0, Math.min(10, Number(coordX) || 5)),
        coordY: Math.max(0, Math.min(10, Number(coordY) || 5)),
        chargersCount: Math.max(1, Math.round(Number(chargersCount) || 4)),
        currentLoadPct: Math.max(0, Math.min(100, Number(currentLoadPct) || 75)),
        powerKw: Math.max(22, Number(powerKw) || 120),
      });
      res.status(201).json(created);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/stations/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      const ok = deleteExistingStation(id);
      if (!ok) {
        res.status(404).json({ error: 'Станцію не знайдено' });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/database/reset', (_req, res) => {
    try {
      resetDatabaseToDefaults();
      res.json({ reset: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/optimize', (req, res) => {
    try {
      const algorithm = req.body.algorithm as AlgorithmType;
      const params = sanitizeParams(req.body.params);
      const result = runAlgorithmByType(algorithm, params);
      const saved = saveExperiment(result);
      res.json(saved);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/experiments/compare', (req, res) => {
    try {
      const params = sanitizeParams(req.body.params);
      const algorithms: AlgorithmType[] = ['PSO', 'GA', 'HYBRID_FUZZY'];
      const runs = algorithms.map((alg) => saveExperiment(runAlgorithmByType(alg, params)));

      const bestByAccuracy = [...runs].sort(
        (a, b) => b.demandAccuracyPct - a.demandAccuracyPct
      )[0].algorithm;

      const bestBySpeed = [...runs].sort(
        (a, b) => a.executionTimeMs - b.executionTimeMs
      )[0].algorithm;

      // Composite efficiency index: accuracy (45%) + coverage & suitability (40%) + speed (15%)
      const maxTime = Math.max(...runs.map((r) => r.executionTimeMs), 0.001);
      const scored = runs.map((r) => {
        const speedScore = (1 - r.executionTimeMs / (maxTime * 1.15)) * 100;
        const composite =
          r.demandAccuracyPct * 0.45 +
          r.objectiveScore * 0.4 +
          speedScore * 0.15;
        return { algorithm: r.algorithm, composite };
      });
      const bestOverall = scored.sort((a, b) => b.composite - a.composite)[0].algorithm;

      const labelMap: Record<AlgorithmType, string> = {
        PSO: 'Алгоритм рою частинок (PSO)',
        GA: 'Генетичний алгоритм (GA)',
        HYBRID_FUZZY: 'Гібридна система нечіткої логіки',
      };

      const bestAccRun = runs.find((r) => r.algorithm === bestByAccuracy)!;
      const bestSpeedRun = runs.find((r) => r.algorithm === bestBySpeed)!;

      const summaryText = `За однакових експериментальних умов (K = ${params.stationsCount} станцій, радіус покриття ${params.coverageRadiusKm} км) найвищу точність прогнозування попиту показала стратегія «${labelMap[bestByAccuracy]}» (${bestAccRun.demandAccuracyPct.toFixed(2)}%, MAE = ${bestAccRun.maeKwh.toFixed(1)} кВт·год), тоді як найменший час обчислень зафіксовано для «${labelMap[bestBySpeed]}» (${bestSpeedRun.executionTimeMs.toFixed(2)} мс). За інтегральним критерієм якості розміщення та точності прогнозу оптимальною визнано: ${labelMap[bestOverall]}.`;

      const report: ComparisonReport = {
        runs,
        bestByAccuracy,
        bestBySpeed,
        bestOverall,
        summaryText,
      };

      res.json(report);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/experiments', (_req, res) => {
    try {
      clearExperiments();
      res.json({ cleared: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
