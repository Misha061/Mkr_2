import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Database,
  GitCompareArrows,
  Map as MapIcon,
  Menu,
  Play,
  Sliders,
  X,
} from 'lucide-react';
import { DemandProfileChart } from './components/Charts';
import { CityGridMap } from './components/CityGridMap';
import { FuzzyEvaluationView } from './components/FuzzyEvaluationView';
import { LocationsDatabaseView } from './components/LocationsDatabaseView';
import { OptimizationView } from './components/OptimizationView';
import {
  AlgorithmType,
  ComparisonReport,
  DemandSlot,
  ExistingStationRecord,
  FuzzyEvaluation,
  LocationRecord,
  OptimizationParams,
  OptimizationResult,
  TIME_SLOTS,
} from './types/ev';

type NavTab = 'overview' | 'database' | 'fuzzy' | 'optimization';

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

const ALG_SHORT: Record<AlgorithmType, string> = {
  PSO: 'Рій частинок (PSO)',
  GA: 'Генетичний алгоритм (GA)',
  HYBRID_FUZZY: 'Гібридна нечітка система',
};

export default function App() {
  const [activeNav, setActiveNav] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [locations, setLocations] = useState<LocationRecord[]>([]);
  const [existingStations, setExistingStations] = useState<ExistingStationRecord[]>([]);
  const [fuzzyEvaluations, setFuzzyEvaluations] = useState<FuzzyEvaluation[]>([]);
  const [experimentsHistory, setExperimentsHistory] = useState<OptimizationResult[]>([]);

  const [params, setParams] = useState<OptimizationParams>(DEFAULT_PARAMS);
  const [comparisonReport, setComparisonReport] = useState<ComparisonReport | null>(null);
  const [activeResult, setActiveResult] = useState<OptimizationResult | null>(null);
  const [mapStrategy, setMapStrategy] = useState<AlgorithmType>('HYBRID_FUZZY');
  const [activeLocationId, setActiveLocationId] = useState<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchOverview = useCallback(async () => {
    try {
      setErrorMsg(null);
      const res = await fetch('/api/overview');
      if (!res.ok) throw new Error('Не вдалося завантажити дані з бази даних');
      const data = await res.json();
      setLocations(data.locations ?? []);
      setExistingStations(data.existingStations ?? []);
      setFuzzyEvaluations(data.fuzzyEvaluations ?? []);
      const exps: OptimizationResult[] = data.experiments ?? [];
      setExperimentsHistory(exps);

      if (data.locations?.length > 0) {
        setActiveLocationId((prev) => prev ?? data.locations[0].id);
      }

      if (exps.length > 0 && !activeResult) {
        setActiveResult(exps[0]);
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [activeResult]);

  const handleRunCompare = useCallback(async () => {
    setRunning(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/experiments/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ params }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Помилка виконання порівняння');

      const report = data as ComparisonReport;
      setComparisonReport(report);
      const bestRun =
        report.runs.find((r) => r.algorithm === report.bestOverall) ?? report.runs[0];
      setActiveResult(bestRun);
      setMapStrategy(bestRun.algorithm);
      await fetchOverview();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setRunning(false);
    }
  }, [params, fetchOverview]);

  const handleRunSingle = useCallback(
    async (algorithm: AlgorithmType) => {
      setRunning(true);
      setErrorMsg(null);
      try {
        const res = await fetch('/api/optimize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ algorithm, params }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Помилка оптимізації');
        const run = data as OptimizationResult;
        setActiveResult(run);
        setMapStrategy(run.algorithm);
        await fetchOverview();
      } catch (err) {
        setErrorMsg((err as Error).message);
      } finally {
        setRunning(false);
      }
    },
    [params, fetchOverview]
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await fetch('/api/overview');
        if (!res.ok) throw new Error('Помилка з’єднання з сервером');
        const data = await res.json();
        if (!mounted) return;
        setLocations(data.locations ?? []);
        setExistingStations(data.existingStations ?? []);
        setFuzzyEvaluations(data.fuzzyEvaluations ?? []);
        const exps: OptimizationResult[] = data.experiments ?? [];
        setExperimentsHistory(exps);
        if (data.locations?.length > 0) {
          setActiveLocationId(data.locations[0].id);
        }

        if (exps.length === 0 && (data.locations?.length ?? 0) > 0) {
          const cmpRes = await fetch('/api/experiments/compare', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ params: DEFAULT_PARAMS }),
          });
          if (cmpRes.ok && mounted) {
            const report = (await cmpRes.json()) as ComparisonReport;
            setComparisonReport(report);
            const bestRun =
              report.runs.find((r) => r.algorithm === report.bestOverall) ??
              report.runs[0];
            setActiveResult(bestRun);
            setMapStrategy(bestRun.algorithm);
            const refreshRes = await fetch('/api/overview');
            if (refreshRes.ok && mounted) {
              const refreshed = await refreshRes.json();
              setExperimentsHistory(refreshed.experiments ?? []);
            }
          }
        } else if (exps.length > 0) {
          setActiveResult(exps[0]);
          setMapStrategy(exps[0].algorithm);
        }
      } catch (err) {
        if (mounted) setErrorMsg((err as Error).message);
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const handleCreateLocation = async (
    payload: Omit<LocationRecord, 'id' | 'latitude' | 'longitude'>
  ) => {
    const res = await fetch('/api/locations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Не вдалося додати локацію');
    await fetchOverview();
  };

  const handleUpdateLocation = async (
    id: number,
    payload: Omit<LocationRecord, 'id' | 'latitude' | 'longitude'>
  ) => {
    const res = await fetch(`/api/locations/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Не вдалося оновити локацію');
    await fetchOverview();
  };

  const handleDeleteLocation = async (id: number) => {
    const res = await fetch(`/api/locations/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Не вдалося видалити локацію');
    await fetchOverview();
  };

  const handleCreateStation = async (
    payload: Omit<ExistingStationRecord, 'id' | 'latitude' | 'longitude'>
  ) => {
    const res = await fetch('/api/stations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Не вдалося додати станцію');
    await fetchOverview();
  };

  const handleDeleteStation = async (id: number) => {
    const res = await fetch(`/api/stations/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Не вдалося видалити станцію');
    await fetchOverview();
  };

  const handleResetDatabase = async () => {
    const res = await fetch('/api/database/reset', { method: 'POST' });
    if (!res.ok) throw new Error('Не вдалося скинути базу даних');
    setComparisonReport(null);
    setActiveResult(null);
    await fetchOverview();
  };

  const handleClearHistory = async () => {
    await fetch('/api/experiments', { method: 'DELETE' });
    setExperimentsHistory([]);
  };

  // Determine which selected IDs are displayed on the map
  const displayedRun = useMemo(() => {
    if (comparisonReport) {
      return (
        comparisonReport.runs.find((r) => r.algorithm === mapStrategy) ??
        activeResult
      );
    }
    return activeResult;
  }, [comparisonReport, mapStrategy, activeResult]);

  const selectedStationIds = displayedRun?.selectedLocationIds ?? [];

  // Aggregate demand across all city candidate locations by time slot
  const citywideDemandSlots: DemandSlot[] = useMemo(() => {
    return TIME_SLOTS.map((slot) => {
      let totalKwh = 0;
      let totalFlow = 0;
      for (const loc of locations) {
        const found = loc.demandProfiles.find((p) => p.timeSlot === slot);
        if (found) {
          totalKwh += found.demandKwh;
          totalFlow += found.evFlow;
        }
      }
      return {
        timeSlot: slot,
        demandKwh: Math.round(totalKwh * 10) / 10,
        evFlow: totalFlow,
      };
    });
  }, [locations]);

  const avgExistingLoad = useMemo(() => {
    if (existingStations.length === 0) return 0;
    return (
      existingStations.reduce((s, st) => s + st.currentLoadPct, 0) /
      existingStations.length
    );
  }, [existingStations]);

  const activeLocationObj =
    locations.find((l) => l.id === activeLocationId) ?? locations[0] ?? null;
  const activeFuzzyObj =
    fuzzyEvaluations.find((f) => f.locationId === activeLocationObj?.id) ?? null;

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Огляд та карта', icon: <MapIcon className="w-4 h-4" /> },
    { id: 'database', label: 'База даних локацій', icon: <Database className="w-4 h-4" /> },
    { id: 'fuzzy', label: 'Нечітка оцінка', icon: <Sliders className="w-4 h-4" /> },
    { id: 'optimization', label: 'Оптимізація та порівняння', icon: <GitCompareArrows className="w-4 h-4" /> },
  ];

  const sectionTitle: Record<NavTab, string> = {
    overview: 'Огляд міської інфраструктури та оптимальне розміщення ЕЗС',
    database: 'База даних локацій, трафіку та профілів попиту',
    fuzzy: 'Гібридна система нечіткої логіки оцінювання придатності',
    optimization: 'Експериментальне порівняння PSO, GA та гібридного підходу',
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200">
        <div className="h-16 px-5 flex items-center border-b border-slate-200">
          <span className="text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap">
            EV-Grid Планувальник
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs font-medium rounded-md transition-colors text-left whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <div className="font-medium text-slate-700">Стан даних SQLite</div>
          <div className="font-mono tabular-nums">
            {locations.length} локацій · {existingStations.length} ЕЗС
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-full bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="text-sm font-bold text-slate-900">
                EV-Grid Планувальник
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="p-3 space-y-1">
              {navItems.map((item) => {
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs font-medium rounded-md text-left ${
                      active
                        ? 'bg-teal-50 text-teal-800'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Відкрити меню"
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
              {sectionTitle[activeNav]}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={running || loading}
              onClick={() => {
                handleRunCompare();
                if (activeNav === 'database') setActiveNav('optimization');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              {running ? 'Розрахунок...' : 'Порівняти стратегії'}
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {errorMsg && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-md text-xs text-rose-800 flex items-center justify-between">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="text-rose-600 hover:text-rose-900 font-medium"
              >
                Закрити
              </button>
            </div>
          )}

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-sm text-slate-500">
              Завантаження даних міської інфраструктури...
            </div>
          ) : (
            <>
              {activeNav === 'overview' && (
                <div className="space-y-6">
                  {/* Top 4-KPI Summary Strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div className="bg-white border border-slate-200 rounded-lg p-4">
                      <div className="text-xs text-slate-500">Потенційні локації в БД</div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                        {locations.length}
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {existingStations.length} діючих ЕЗС · сер. навант.{' '}
                        <span className="font-mono tabular-nums text-slate-700">
                          {avgExistingLoad.toFixed(1)}%
                        </span>
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-lg p-4">
                      <div className="text-xs text-slate-500">Поточна стратегія на карті</div>
                      <div className="text-base font-semibold text-slate-900 mt-1.5 truncate">
                        {displayedRun ? ALG_SHORT[displayedRun.algorithm] : 'Не розраховано'}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                        {displayedRun
                          ? `K = ${displayedRun.stationsToPlace} нових станцій · ${displayedRun.executionTimeMs.toFixed(2)} мс`
                          : 'Запустіть оптимізацію'}
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-lg p-4">
                      <div className="text-xs text-slate-500">Точність прогнозу попиту</div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-teal-700 mt-1">
                        {displayedRun ? `${displayedRun.demandAccuracyPct.toFixed(2)}%` : '—'}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                        {displayedRun
                          ? `MAE ${displayedRun.maeKwh.toFixed(1)} кВт·год · R² = ${displayedRun.r2Score.toFixed(3)}`
                          : 'Очікування розрахунку'}
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-lg p-4">
                      <div className="text-xs text-slate-500">Покриття міського попиту</div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                        {displayedRun ? `${displayedRun.coveragePct.toFixed(1)}%` : '—'}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                        {displayedRun
                          ? `Сер. придатність: ${displayedRun.avgSuitability.toFixed(1)} / 100`
                          : 'Радіус покриття 1.8 км'}
                      </div>
                    </div>
                  </div>

                  {/* Strategy Switcher Bar for Map */}
                  {comparisonReport && (
                    <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-2 text-xs text-slate-700">
                        <Activity className="w-4 h-4 text-teal-700" />
                        <span>Відобразити рекомендовані точки розміщення для стратегії:</span>
                      </div>
                      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                        {comparisonReport.runs.map((r) => (
                          <button
                            key={r.algorithm}
                            type="button"
                            onClick={() => setMapStrategy(r.algorithm)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                              mapStrategy === r.algorithm
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {ALG_SHORT[r.algorithm]}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Main Map + Right Inspector Split */}
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                    <div className="xl:col-span-8">
                      <CityGridMap
                        locations={locations}
                        existingStations={existingStations}
                        fuzzyEvaluations={fuzzyEvaluations}
                        selectedNewStationIds={selectedStationIds}
                        coverageRadiusKm={params.coverageRadiusKm}
                        activeLocationId={activeLocationObj?.id ?? null}
                        onSelectLocation={(id) => setActiveLocationId(id)}
                      />
                    </div>

                    <div className="xl:col-span-4 space-y-6">
                      {/* Selected Optimal Locations List */}
                      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                        <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                          <h3 className="text-sm font-semibold text-slate-900">
                            Рекомендовані локації ({selectedStationIds.length})
                          </h3>
                          <button
                            type="button"
                            onClick={() => setActiveNav('optimization')}
                            className="text-xs font-medium text-teal-700 hover:text-teal-800"
                          >
                            Деталі →
                          </button>
                        </div>

                        <div className="divide-y divide-slate-100 text-xs">
                          {selectedStationIds.length === 0 ? (
                            <div className="py-4 text-slate-500">
                              Запустіть оптимізацію для формування рекомендацій
                            </div>
                          ) : (
                            selectedStationIds.map((id, idx) => {
                              const loc = locations.find((l) => l.id === id);
                              const f = fuzzyEvaluations.find((ev) => ev.locationId === id);
                              if (!loc) return null;
                              return (
                                <button
                                  key={id}
                                  type="button"
                                  onClick={() => setActiveLocationId(id)}
                                  className="w-full py-2.5 flex items-center justify-between text-left hover:bg-slate-50 px-1 rounded transition-colors"
                                >
                                  <div>
                                    <div className="font-medium text-slate-900">
                                      {idx + 1}. {loc.name}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      {loc.district} · Трафік {loc.trafficDensity} авт/год
                                    </div>
                                  </div>
                                  <div className="text-right font-mono tabular-nums">
                                    <div className="font-semibold text-teal-700">
                                      {f ? f.suitabilityScore.toFixed(1) : '—'}
                                    </div>
                                    <div className="text-[10px] text-slate-400">
                                      придатність
                                    </div>
                                  </div>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>

                      {/* Inspected Location Card */}
                      {activeLocationObj && activeFuzzyObj && (
                        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                          <div className="pb-2 border-b border-slate-200">
                            <div className="text-xs text-slate-500">
                              Обрана точка · {activeLocationObj.district} р-н
                            </div>
                            <h3 className="text-sm font-semibold text-slate-900 mt-0.5">
                              {activeLocationObj.name}
                            </h3>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5 text-xs">
                            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                              <div className="text-slate-500">Нечітка придатність</div>
                              <div className="font-mono tabular-nums font-semibold text-teal-700 mt-0.5">
                                {activeFuzzyObj.suitabilityScore.toFixed(1)} ({activeFuzzyObj.suitabilityLabel})
                              </div>
                            </div>
                            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded">
                              <div className="text-slate-500">Завант. сусідніх ЕЗС</div>
                              <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                                {activeLocationObj.existingStationLoad}%
                              </div>
                            </div>
                          </div>

                          <DemandProfileChart
                            slots={activeLocationObj.demandProfiles}
                            title="Попит у локації за проміжками часу (кВт·год)"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Citywide Aggregate Demand Profile */}
                  <div className="bg-white border border-slate-200 rounded-lg p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">
                          Сумарний добовий профіль попиту міської мережі
                        </h3>
                        <p className="text-xs text-slate-500">
                          Агреговане споживання електроенергії (кВт·год) та потік електромобілів по всіх {locations.length} локаціях
                        </p>
                      </div>
                      <div className="text-xs font-mono tabular-nums text-slate-700">
                        Усього за добу:{' '}
                        {citywideDemandSlots
                          .reduce((s, d) => s + d.demandKwh, 0)
                          .toFixed(1)}{' '}
                        кВт·год
                      </div>
                    </div>
                    <DemandProfileChart slots={citywideDemandSlots} />
                  </div>
                </div>
              )}

              {activeNav === 'database' && (
                <LocationsDatabaseView
                  locations={locations}
                  existingStations={existingStations}
                  onCreateLocation={handleCreateLocation}
                  onUpdateLocation={handleUpdateLocation}
                  onDeleteLocation={handleDeleteLocation}
                  onCreateStation={handleCreateStation}
                  onDeleteStation={handleDeleteStation}
                  onResetDatabase={handleResetDatabase}
                />
              )}

              {activeNav === 'fuzzy' && (
                <FuzzyEvaluationView
                  fuzzyEvaluations={fuzzyEvaluations}
                  locations={locations}
                />
              )}

              {activeNav === 'optimization' && (
                <OptimizationView
                  locations={locations}
                  params={params}
                  onChangeParams={setParams}
                  comparisonReport={comparisonReport}
                  activeResult={activeResult}
                  experimentsHistory={experimentsHistory}
                  running={running}
                  onRunSingle={handleRunSingle}
                  onRunCompare={handleRunCompare}
                  onSelectHistoryRun={(run) => {
                    setActiveResult(run);
                    setMapStrategy(run.algorithm);
                    setActiveNav('overview');
                  }}
                  onClearHistory={handleClearHistory}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
