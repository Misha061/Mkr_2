import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import {
  AlgorithmType,
  DemandSlot,
  ExistingStationRecord,
  LocationRecord,
  OptimizationParams,
  OptimizationResult,
  TIME_SLOTS,
} from '../src/types/ev.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'charging_infrastructure.db');
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS locations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      district TEXT NOT NULL,
      coord_x REAL NOT NULL,
      coord_y REAL NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      traffic_density REAL NOT NULL,
      existing_station_load REAL NOT NULL,
      grid_capacity_kw REAL NOT NULL,
      parking_spots INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS existing_stations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      district TEXT NOT NULL,
      coord_x REAL NOT NULL,
      coord_y REAL NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      chargers_count INTEGER NOT NULL,
      current_load_pct REAL NOT NULL,
      power_kw REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS demand_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      location_id INTEGER NOT NULL,
      time_slot TEXT NOT NULL,
      demand_kwh REAL NOT NULL,
      ev_flow INTEGER NOT NULL,
      FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS experiments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      algorithm TEXT NOT NULL,
      stations_to_place INTEGER NOT NULL,
      execution_time_ms REAL NOT NULL,
      demand_accuracy_pct REAL NOT NULL,
      mae_kwh REAL NOT NULL,
      rmse_kwh REAL NOT NULL,
      r2_score REAL NOT NULL,
      coverage_pct REAL NOT NULL,
      objective_score REAL NOT NULL,
      avg_suitability REAL NOT NULL,
      selected_location_ids TEXT NOT NULL,
      convergence_history TEXT NOT NULL,
      predictions_json TEXT NOT NULL,
      parameters_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM locations').get() as { cnt: number };
  if (countRow.cnt === 0) {
    seedDatabase();
  }
}

interface SeedLocation {
  name: string;
  district: string;
  coordX: number;
  coordY: number;
  trafficDensity: number;
  existingStationLoad: number;
  gridCapacityKw: number;
  parkingSpots: number;
  profilePattern: 'business' | 'residential' | 'transit' | 'retail';
}

const SEED_LOCATIONS: SeedLocation[] = [
  { name: 'БЦ Гулівер', district: 'Печерський', coordX: 5.4, coordY: 5.1, trafficDensity: 2850, existingStationLoad: 89, gridCapacityKw: 450, parkingSpots: 42, profilePattern: 'business' },
  { name: 'Центральний залізничний вокзал', district: 'Солом’янський', coordX: 3.1, coordY: 4.5, trafficDensity: 3120, existingStationLoad: 92, gridCapacityKw: 600, parkingSpots: 56, profilePattern: 'transit' },
  { name: 'ТРЦ Ocean Plaza', district: 'Голосіївський', coordX: 5.6, coordY: 2.9, trafficDensity: 2740, existingStationLoad: 86, gridCapacityKw: 500, parkingSpots: 64, profilePattern: 'retail' },
  { name: 'ТРЦ Lavina Mall', district: 'Святошинський', coordX: 1.1, coordY: 7.4, trafficDensity: 2290, existingStationLoad: 74, gridCapacityKw: 550, parkingSpots: 80, profilePattern: 'retail' },
  { name: 'Оболонська набережна', district: 'Оболонський', coordX: 4.9, coordY: 8.6, trafficDensity: 1840, existingStationLoad: 68, gridCapacityKw: 320, parkingSpots: 36, profilePattern: 'residential' },
  { name: 'Контрактова площа', district: 'Подільський', coordX: 4.7, coordY: 6.4, trafficDensity: 2410, existingStationLoad: 81, gridCapacityKw: 350, parkingSpots: 28, profilePattern: 'business' },
  { name: 'ТРЦ River Mall', district: 'Дарницький', coordX: 8.2, coordY: 3.2, trafficDensity: 2560, existingStationLoad: 85, gridCapacityKw: 480, parkingSpots: 58, profilePattern: 'retail' },
  { name: 'Позняки — просп. Григоренка', district: 'Дарницький', coordX: 8.8, coordY: 2.5, trafficDensity: 2150, existingStationLoad: 88, gridCapacityKw: 400, parkingSpots: 34, profilePattern: 'residential' },
  { name: 'КПІ — Політехнічний провулок', district: 'Солом’янський', coordX: 2.6, coordY: 5.5, trafficDensity: 2190, existingStationLoad: 72, gridCapacityKw: 380, parkingSpots: 30, profilePattern: 'business' },
  { name: 'Автовокзал Деміївський', district: 'Голосіївський', coordX: 5.8, coordY: 2.1, trafficDensity: 2480, existingStationLoad: 79, gridCapacityKw: 420, parkingSpots: 40, profilePattern: 'transit' },
  { name: 'Троєщина — вул. Маяковського', district: 'Деснянський', coordX: 8.5, coordY: 8.4, trafficDensity: 1920, existingStationLoad: 91, gridCapacityKw: 360, parkingSpots: 44, profilePattern: 'residential' },
  { name: 'Лівобережна — Броварський просп.', district: 'Дніпровський', coordX: 7.4, coordY: 6.1, trafficDensity: 2630, existingStationLoad: 83, gridCapacityKw: 440, parkingSpots: 38, profilePattern: 'transit' },
  { name: 'Лук’янівська площа', district: 'Шевченківський', coordX: 3.8, coordY: 6.2, trafficDensity: 2340, existingStationLoad: 77, gridCapacityKw: 340, parkingSpots: 24, profilePattern: 'business' },
  { name: 'Аеропорт Жуляни (Термінал A)', district: 'Солом’янський', coordX: 2.1, coordY: 2.4, trafficDensity: 1760, existingStationLoad: 54, gridCapacityKw: 520, parkingSpots: 62, profilePattern: 'transit' },
  { name: 'ВДНГ — просп. Глушкова', district: 'Голосіївський', coordX: 4.3, coordY: 1.2, trafficDensity: 1980, existingStationLoad: 63, gridCapacityKw: 460, parkingSpots: 52, profilePattern: 'retail' },
  { name: 'Печерська площа', district: 'Печерський', coordX: 6.3, coordY: 4.4, trafficDensity: 1690, existingStationLoad: 61, gridCapacityKw: 300, parkingSpots: 22, profilePattern: 'business' },
  { name: 'ТРЦ Dream Yellow', district: 'Оболонський', coordX: 4.5, coordY: 9.1, trafficDensity: 2450, existingStationLoad: 84, gridCapacityKw: 490, parkingSpots: 70, profilePattern: 'retail' },
  { name: 'Берестейський просп. (Нивки)', district: 'Святошинський', coordX: 1.9, coordY: 6.3, trafficDensity: 2520, existingStationLoad: 76, gridCapacityKw: 410, parkingSpots: 35, profilePattern: 'transit' },
  { name: 'Дарницька площа', district: 'Дніпровський', coordX: 7.9, coordY: 4.9, trafficDensity: 2270, existingStationLoad: 82, gridCapacityKw: 390, parkingSpots: 32, profilePattern: 'transit' },
  { name: 'Харківське шосе (Бориспільська)', district: 'Дарницький', coordX: 9.3, coordY: 3.9, trafficDensity: 1580, existingStationLoad: 48, gridCapacityKw: 350, parkingSpots: 28, profilePattern: 'residential' },
];

const SEED_EXISTING_STATIONS = [
  { name: 'ЕЗС Центр-Бессарабка', district: 'Печерський', coordX: 5.2, coordY: 5.3, chargersCount: 6, currentLoadPct: 91, powerKw: 180 },
  { name: 'ЕЗС Вокзальна-Південна', district: 'Солом’янський', coordX: 3.3, coordY: 4.3, chargersCount: 4, currentLoadPct: 88, powerKw: 120 },
  { name: 'ЕЗС Оболонь-Мінська', district: 'Оболонський', coordX: 4.6, coordY: 8.8, chargersCount: 4, currentLoadPct: 79, powerKw: 120 },
  { name: 'ЕЗС Осокорки-Північна', district: 'Дарницький', coordX: 8.3, coordY: 2.8, chargersCount: 6, currentLoadPct: 86, powerKw: 150 },
  { name: 'ЕЗС Поділ-Сагайдачного', district: 'Подільський', coordX: 4.9, coordY: 6.2, chargersCount: 3, currentLoadPct: 74, powerKw: 90 },
  { name: 'ЕЗС Шулявка-КПІ', district: 'Солом’янський', coordX: 2.4, coordY: 5.8, chargersCount: 4, currentLoadPct: 69, powerKw: 120 },
  { name: 'ЕЗС Лівобережний хаб', district: 'Дніпровський', coordX: 7.2, coordY: 5.9, chargersCount: 5, currentLoadPct: 82, powerKw: 150 },
  { name: 'ЕЗС Голосіївська', district: 'Голосіївський', coordX: 5.4, coordY: 2.6, chargersCount: 4, currentLoadPct: 84, powerKw: 120 },
];

function buildDemandSlots(loc: SeedLocation, index: number): Omit<DemandSlot, 'id' | 'locationId'>[] {
  const weightsByPattern: Record<SeedLocation['profilePattern'], number[]> = {
    business: [0.08, 0.21, 0.24, 0.25, 0.16, 0.06],
    residential: [0.18, 0.14, 0.09, 0.13, 0.28, 0.18],
    transit: [0.10, 0.22, 0.18, 0.23, 0.20, 0.07],
    retail: [0.06, 0.12, 0.22, 0.28, 0.24, 0.08],
  };

  const weights = weightsByPattern[loc.profilePattern];
  const baseDailyKwh =
    (loc.trafficDensity * 0.28) +
    (loc.existingStationLoad * 6.4) +
    (loc.parkingSpots * 3.1) +
    ((index % 3) * 28);

  return TIME_SLOTS.map((slot, slotIdx) => {
    const w = weights[slotIdx];
    const deterministicNoise = 1 + (((index * 7 + slotIdx * 13) % 11) - 5) * 0.015;
    const demandKwh = Math.round(baseDailyKwh * w * deterministicNoise * 10) / 10;
    const evFlow = Math.max(2, Math.round(demandKwh / 18.5));
    return {
      timeSlot: slot,
      demandKwh,
      evFlow,
    };
  });
}

function toLatLng(x: number, y: number): { latitude: number; longitude: number } {
  return {
    latitude: Math.round((50.38 + y * 0.014) * 10000) / 10000,
    longitude: Math.round((30.40 + x * 0.026) * 10000) / 10000,
  };
}

export function seedDatabase(): void {
  const insertLoc = db.prepare(`
    INSERT INTO locations (name, district, coord_x, coord_y, latitude, longitude, traffic_density, existing_station_load, grid_capacity_kw, parking_spots)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertDemand = db.prepare(`
    INSERT INTO demand_profiles (location_id, time_slot, demand_kwh, ev_flow)
    VALUES (?, ?, ?, ?)
  `);
  const insertStation = db.prepare(`
    INSERT INTO existing_stations (name, district, coord_x, coord_y, latitude, longitude, chargers_count, current_load_pct, power_kw)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const runSeed = db.transaction(() => {
    SEED_LOCATIONS.forEach((loc, idx) => {
      const { latitude, longitude } = toLatLng(loc.coordX, loc.coordY);
      const info = insertLoc.run(
        loc.name,
        loc.district,
        loc.coordX,
        loc.coordY,
        latitude,
        longitude,
        loc.trafficDensity,
        loc.existingStationLoad,
        loc.gridCapacityKw,
        loc.parkingSpots
      );
      const locationId = Number(info.lastInsertRowid);
      const slots = buildDemandSlots(loc, idx);
      for (const slot of slots) {
        insertDemand.run(locationId, slot.timeSlot, slot.demandKwh, slot.evFlow);
      }
    });

    for (const st of SEED_EXISTING_STATIONS) {
      const { latitude, longitude } = toLatLng(st.coordX, st.coordY);
      insertStation.run(
        st.name,
        st.district,
        st.coordX,
        st.coordY,
        latitude,
        longitude,
        st.chargersCount,
        st.currentLoadPct,
        st.powerKw
      );
    }
  });

  runSeed();
}

export function resetDatabaseToDefaults(): void {
  const runReset = db.transaction(() => {
    db.prepare('DELETE FROM demand_profiles').run();
    db.prepare('DELETE FROM locations').run();
    db.prepare('DELETE FROM existing_stations').run();
    db.prepare('DELETE FROM experiments').run();
  });
  runReset();
  seedDatabase();
}

export function getAllLocations(): LocationRecord[] {
  const rows = db
    .prepare(
      `SELECT id, name, district, coord_x, coord_y, latitude, longitude, traffic_density, existing_station_load, grid_capacity_kw, parking_spots
       FROM locations ORDER BY id ASC`
    )
    .all() as Array<{
      id: number;
      name: string;
      district: string;
      coord_x: number;
      coord_y: number;
      latitude: number;
      longitude: number;
      traffic_density: number;
      existing_station_load: number;
      grid_capacity_kw: number;
      parking_spots: number;
    }>;

  const demandRows = db
    .prepare(`SELECT id, location_id, time_slot, demand_kwh, ev_flow FROM demand_profiles ORDER BY id ASC`)
    .all() as Array<{
      id: number;
      location_id: number;
      time_slot: string;
      demand_kwh: number;
      ev_flow: number;
    }>;

  const demandByLocation = new Map<number, DemandSlot[]>();
  for (const d of demandRows) {
    const list = demandByLocation.get(d.location_id) ?? [];
    list.push({
      id: d.id,
      locationId: d.location_id,
      timeSlot: d.time_slot,
      demandKwh: d.demand_kwh,
      evFlow: d.ev_flow,
    });
    demandByLocation.set(d.location_id, list);
  }

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    district: r.district,
    coordX: r.coord_x,
    coordY: r.coord_y,
    latitude: r.latitude,
    longitude: r.longitude,
    trafficDensity: r.traffic_density,
    existingStationLoad: r.existing_station_load,
    gridCapacityKw: r.grid_capacity_kw,
    parkingSpots: r.parking_spots,
    demandProfiles: demandByLocation.get(r.id) ?? [],
  }));
}

export function createLocation(payload: {
  name: string;
  district: string;
  coordX: number;
  coordY: number;
  trafficDensity: number;
  existingStationLoad: number;
  gridCapacityKw: number;
  parkingSpots: number;
  demandProfiles?: DemandSlot[];
}): LocationRecord {
  const { latitude, longitude } = toLatLng(payload.coordX, payload.coordY);
  const insertLoc = db.prepare(`
    INSERT INTO locations (name, district, coord_x, coord_y, latitude, longitude, traffic_density, existing_station_load, grid_capacity_kw, parking_spots)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertDemand = db.prepare(`
    INSERT INTO demand_profiles (location_id, time_slot, demand_kwh, ev_flow)
    VALUES (?, ?, ?, ?)
  `);

  const createdId = db.transaction(() => {
    const info = insertLoc.run(
      payload.name,
      payload.district,
      payload.coordX,
      payload.coordY,
      latitude,
      longitude,
      payload.trafficDensity,
      payload.existingStationLoad,
      payload.gridCapacityKw,
      payload.parkingSpots
    );
    const locId = Number(info.lastInsertRowid);
    const profiles =
      payload.demandProfiles && payload.demandProfiles.length === TIME_SLOTS.length
        ? payload.demandProfiles
        : TIME_SLOTS.map((slot, idx) => {
            const weights = [0.09, 0.19, 0.21, 0.24, 0.19, 0.08];
            const total = payload.trafficDensity * 0.28 + payload.existingStationLoad * 6.0 + payload.parkingSpots * 3.0;
            const kwh = Math.round(total * weights[idx] * 10) / 10;
            return { timeSlot: slot, demandKwh: kwh, evFlow: Math.max(2, Math.round(kwh / 18.5)) };
          });

    for (const p of profiles) {
      insertDemand.run(locId, p.timeSlot, p.demandKwh, p.evFlow);
    }
    return locId;
  })();

  const created = getAllLocations().find((l) => l.id === createdId);
  if (!created) {
    throw new Error('Failed to load created location');
  }
  return created;
}

export function updateLocation(
  id: number,
  payload: {
    name: string;
    district: string;
    coordX: number;
    coordY: number;
    trafficDensity: number;
    existingStationLoad: number;
    gridCapacityKw: number;
    parkingSpots: number;
    demandProfiles?: DemandSlot[];
  }
): LocationRecord | null {
  const existing = db.prepare('SELECT id FROM locations WHERE id = ?').get(id);
  if (!existing) return null;

  const { latitude, longitude } = toLatLng(payload.coordX, payload.coordY);
  const updateLoc = db.prepare(`
    UPDATE locations
    SET name = ?, district = ?, coord_x = ?, coord_y = ?, latitude = ?, longitude = ?,
        traffic_density = ?, existing_station_load = ?, grid_capacity_kw = ?, parking_spots = ?
    WHERE id = ?
  `);

  db.transaction(() => {
    updateLoc.run(
      payload.name,
      payload.district,
      payload.coordX,
      payload.coordY,
      latitude,
      longitude,
      payload.trafficDensity,
      payload.existingStationLoad,
      payload.gridCapacityKw,
      payload.parkingSpots,
      id
    );
    if (payload.demandProfiles && payload.demandProfiles.length > 0) {
      db.prepare('DELETE FROM demand_profiles WHERE location_id = ?').run(id);
      const insertDemand = db.prepare(
        'INSERT INTO demand_profiles (location_id, time_slot, demand_kwh, ev_flow) VALUES (?, ?, ?, ?)'
      );
      for (const p of payload.demandProfiles) {
        insertDemand.run(id, p.timeSlot, p.demandKwh, p.evFlow);
      }
    }
  })();

  return getAllLocations().find((l) => l.id === id) ?? null;
}

export function deleteLocation(id: number): boolean {
  const res = db.prepare('DELETE FROM locations WHERE id = ?').run(id);
  return res.changes > 0;
}

export function getExistingStations(): ExistingStationRecord[] {
  const rows = db
    .prepare(
      `SELECT id, name, district, coord_x, coord_y, latitude, longitude, chargers_count, current_load_pct, power_kw
       FROM existing_stations ORDER BY id ASC`
    )
    .all() as Array<{
      id: number;
      name: string;
      district: string;
      coord_x: number;
      coord_y: number;
      latitude: number;
      longitude: number;
      chargers_count: number;
      current_load_pct: number;
      power_kw: number;
    }>;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    district: r.district,
    coordX: r.coord_x,
    coordY: r.coord_y,
    latitude: r.latitude,
    longitude: r.longitude,
    chargersCount: r.chargers_count,
    currentLoadPct: r.current_load_pct,
    powerKw: r.power_kw,
  }));
}

export function createExistingStation(payload: {
  name: string;
  district: string;
  coordX: number;
  coordY: number;
  chargersCount: number;
  currentLoadPct: number;
  powerKw: number;
}): ExistingStationRecord {
  const { latitude, longitude } = toLatLng(payload.coordX, payload.coordY);
  const info = db
    .prepare(
      `INSERT INTO existing_stations (name, district, coord_x, coord_y, latitude, longitude, chargers_count, current_load_pct, power_kw)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      payload.name,
      payload.district,
      payload.coordX,
      payload.coordY,
      latitude,
      longitude,
      payload.chargersCount,
      payload.currentLoadPct,
      payload.powerKw
    );

  const id = Number(info.lastInsertRowid);
  return {
    id,
    name: payload.name,
    district: payload.district,
    coordX: payload.coordX,
    coordY: payload.coordY,
    latitude,
    longitude,
    chargersCount: payload.chargersCount,
    currentLoadPct: payload.currentLoadPct,
    powerKw: payload.powerKw,
  };
}

export function deleteExistingStation(id: number): boolean {
  const res = db.prepare('DELETE FROM existing_stations WHERE id = ?').run(id);
  return res.changes > 0;
}

export function saveExperiment(run: OptimizationResult): OptimizationResult {
  const createdAt = run.createdAt ?? new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO experiments (
        algorithm, stations_to_place, execution_time_ms, demand_accuracy_pct,
        mae_kwh, rmse_kwh, r2_score, coverage_pct, objective_score, avg_suitability,
        selected_location_ids, convergence_history, predictions_json, parameters_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      run.algorithm,
      run.stationsToPlace,
      run.executionTimeMs,
      run.demandAccuracyPct,
      run.maeKwh,
      run.rmseKwh,
      run.r2Score,
      run.coveragePct,
      run.objectiveScore,
      run.avgSuitability,
      JSON.stringify(run.selectedLocationIds),
      JSON.stringify(run.convergenceHistory),
      JSON.stringify(run.predictions),
      JSON.stringify(run.params),
      createdAt
    );

  return {
    ...run,
    id: Number(info.lastInsertRowid),
    createdAt,
  };
}

export function getExperiments(): OptimizationResult[] {
  const rows = db
    .prepare(`SELECT * FROM experiments ORDER BY id DESC LIMIT 40`)
    .all() as Array<{
      id: number;
      algorithm: AlgorithmType;
      stations_to_place: number;
      execution_time_ms: number;
      demand_accuracy_pct: number;
      mae_kwh: number;
      rmse_kwh: number;
      r2_score: number;
      coverage_pct: number;
      objective_score: number;
      avg_suitability: number;
      selected_location_ids: string;
      convergence_history: string;
      predictions_json: string;
      parameters_json: string;
      created_at: string;
    }>;

  return rows.map((r) => ({
    id: r.id,
    algorithm: r.algorithm,
    stationsToPlace: r.stations_to_place,
    executionTimeMs: r.execution_time_ms,
    demandAccuracyPct: r.demand_accuracy_pct,
    maeKwh: r.mae_kwh,
    rmseKwh: r.rmse_kwh,
    r2Score: r.r2_score,
    coveragePct: r.coverage_pct,
    objectiveScore: r.objective_score,
    avgSuitability: r.avg_suitability,
    selectedLocationIds: JSON.parse(r.selected_location_ids) as number[],
    convergenceHistory: JSON.parse(r.convergence_history),
    predictions: JSON.parse(r.predictions_json),
    params: JSON.parse(r.parameters_json) as OptimizationParams,
    createdAt: r.created_at,
  }));
}

export function clearExperiments(): void {
  db.prepare('DELETE FROM experiments').run();
}
