import React, { useState } from 'react';
import { Play, Trash2 } from 'lucide-react';
import {
  AlgorithmType,
  ComparisonReport,
  LocationRecord,
  OptimizationParams,
  OptimizationResult,
} from '../types/ev';
import { ComparisonMetricsChart, ConvergenceChart } from './Charts';

interface OptimizationViewProps {
  locations: LocationRecord[];
  params: OptimizationParams;
  onChangeParams: (next: OptimizationParams) => void;
  comparisonReport: ComparisonReport | null;
  activeResult: OptimizationResult | null;
  experimentsHistory: OptimizationResult[];
  running: boolean;
  onRunSingle: (alg: AlgorithmType) => Promise<void>;
  onRunCompare: () => Promise<void>;
  onSelectHistoryRun: (run: OptimizationResult) => void;
  onClearHistory: () => Promise<void>;
}

const ALG_NAMES: Record<AlgorithmType, string> = {
  PSO: 'Алгоритм рою частинок (PSO)',
  GA: 'Генетичний алгоритм (GA)',
  HYBRID_FUZZY: 'Гібридна система нечіткої логіки',
};

export const OptimizationView: React.FC<OptimizationViewProps> = ({
  locations,
  params,
  onChangeParams,
  comparisonReport,
  activeResult,
  experimentsHistory,
  running,
  onRunSingle,
  onRunCompare,
  onSelectHistoryRun,
  onClearHistory,
}) => {
  const [inspectAlg, setInspectAlg] = useState<AlgorithmType>('HYBRID_FUZZY');

  const updateNum = (key: keyof OptimizationParams, val: string, fallback: number) => {
    const parsed = parseFloat(val);
    onChangeParams({
      ...params,
      [key]: Number.isFinite(parsed) ? parsed : fallback,
    });
  };

  const runsToShow: OptimizationResult[] = comparisonReport
    ? comparisonReport.runs
    : activeResult
      ? [activeResult]
      : [];

  const inspectedPredictionRun =
    comparisonReport?.runs.find((r) => r.algorithm === inspectAlg) ??
    activeResult ??
    comparisonReport?.runs[0] ??
    null;

  return (
    <div className="space-y-6">
      {/* Configuration Panel */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Параметри оптимізації та експериментального порівняння
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Налаштування гіперпараметрів для PSO, GA та гібридної системи нечіткої логіки
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={running}
              onClick={() => onRunSingle('PSO')}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Запустити PSO
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() => onRunSingle('GA')}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Запустити GA
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() => onRunSingle('HYBRID_FUZZY')}
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              Запустити Гібридну нечітку
            </button>
            <button
              type="button"
              disabled={running}
              onClick={onRunCompare}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              {running ? 'Виконання...' : 'Порівняти всі 3 стратегії'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
          {/* General parameters */}
          <div className="space-y-3 p-4 bg-slate-50 border border-slate-200 rounded-md">
            <div className="font-semibold text-slate-800">Загальні умови задачі</div>
            <label className="block space-y-1">
              <span className="text-slate-600 block">
                Кількість нових станцій (K, макс. {locations.length})
              </span>
              <input
                type="number"
                min="1"
                max={Math.max(1, locations.length)}
                value={params.stationsCount}
                onChange={(e) => updateNum('stationsCount', e.target.value, 5)}
                className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded font-mono tabular-nums"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-600 block">Радіус обслуговування (км)</span>
              <input
                type="number"
                step="0.1"
                min="0.5"
                max="5"
                value={params.coverageRadiusKm}
                onChange={(e) => updateNum('coverageRadiusKm', e.target.value, 1.8)}
                className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded font-mono tabular-nums"
              />
            </label>
          </div>

          {/* PSO parameters */}
          <div className="space-y-3 p-4 bg-slate-50 border border-slate-200 rounded-md">
            <div className="font-semibold text-slate-800">Алгоритм рою частинок (PSO)</div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-slate-600 block">Розмір рою</span>
                <input
                  type="number"
                  min="10"
                  max="100"
                  value={params.psoSwarmSize}
                  onChange={(e) => updateNum('psoSwarmSize', e.target.value, 32)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded font-mono tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-600 block">Ітерації</span>
                <input
                  type="number"
                  min="10"
                  max="150"
                  value={params.psoIterations}
                  onChange={(e) => updateNum('psoIterations', e.target.value, 50)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded font-mono tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-600 block">Інерція (w)</span>
                <input
                  type="number"
                  step="0.05"
                  min="0.2"
                  max="0.99"
                  value={params.psoInertia}
                  onChange={(e) => updateNum('psoInertia', e.target.value, 0.78)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded font-mono tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-600 block">Коефіцієнти c1 / c2</span>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    step="0.05"
                    min="0.5"
                    max="3"
                    value={params.psoC1}
                    onChange={(e) => updateNum('psoC1', e.target.value, 1.65)}
                    className="w-1/2 px-2 py-1.5 bg-white border border-slate-200 rounded font-mono tabular-nums"
                  />
                  <input
                    type="number"
                    step="0.05"
                    min="0.5"
                    max="3"
                    value={params.psoC2}
                    onChange={(e) => updateNum('psoC2', e.target.value, 1.75)}
                    className="w-1/2 px-2 py-1.5 bg-white border border-slate-200 rounded font-mono tabular-nums"
                  />
                </div>
              </label>
            </div>
          </div>

          {/* GA parameters */}
          <div className="space-y-3 p-4 bg-slate-50 border border-slate-200 rounded-md">
            <div className="font-semibold text-slate-800">Генетичний алгоритм (GA)</div>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-slate-600 block">Популяція</span>
                <input
                  type="number"
                  min="12"
                  max="120"
                  value={params.gaPopulationSize}
                  onChange={(e) => updateNum('gaPopulationSize', e.target.value, 40)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded font-mono tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-600 block">Покоління</span>
                <input
                  type="number"
                  min="10"
                  max="150"
                  value={params.gaGenerations}
                  onChange={(e) => updateNum('gaGenerations', e.target.value, 60)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded font-mono tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-600 block">Схрещування</span>
                <input
                  type="number"
                  step="0.02"
                  min="0.3"
                  max="1.0"
                  value={params.gaCrossoverRate}
                  onChange={(e) => updateNum('gaCrossoverRate', e.target.value, 0.82)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded font-mono tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-600 block">Мутація</span>
                <input
                  type="number"
                  step="0.02"
                  min="0.01"
                  max="0.6"
                  value={params.gaMutationRate}
                  onChange={(e) => updateNum('gaMutationRate', e.target.value, 0.14)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded font-mono tabular-nums"
                />
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Experimental Comparison Summary & Table */}
      {runsToShow.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
          {comparisonReport && (
            <div className="p-4 bg-teal-50/60 border border-teal-200 rounded-md space-y-1.5">
              <div className="text-xs font-semibold text-teal-900">
                Підсумок експериментального порівняння стратегій
              </div>
              <p className="text-xs leading-relaxed text-slate-700">
                {comparisonReport.summaryText}
              </p>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3">Алгоритм / Стратегія</th>
                  <th className="py-2.5 px-3 text-right">Точність прогнозу</th>
                  <th className="py-2.5 px-3 text-right">MAE (кВт·год)</th>
                  <th className="py-2.5 px-3 text-right">RMSE (кВт·год)</th>
                  <th className="py-2.5 px-3 text-right">R²</th>
                  <th className="py-2.5 px-3 text-right">Покриття попиту</th>
                  <th className="py-2.5 px-3 text-right">Сер. придатність</th>
                  <th className="py-2.5 px-3 text-right">Цільова функція</th>
                  <th className="py-2.5 px-3 text-right">Час обчислень</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {runsToShow.map((run) => {
                  const isBestAcc = comparisonReport?.bestByAccuracy === run.algorithm;
                  const isBestSpeed = comparisonReport?.bestBySpeed === run.algorithm;
                  const isBestOverall = comparisonReport?.bestOverall === run.algorithm;
                  return (
                    <tr key={`${run.algorithm}-${run.id ?? 'curr'}`} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">
                          {ALG_NAMES[run.algorithm]}
                        </div>
                        {isBestOverall && (
                          <div className="text-[11px] text-teal-700 font-medium">
                            Рекомендована стратегія
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {run.demandAccuracyPct.toFixed(2)}%
                        {isBestAcc && (
                          <span className="block text-[10px] font-sans font-normal text-teal-700">
                            найвища точність
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {run.maeKwh.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {run.rmseKwh.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {run.r2Score.toFixed(4)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                        {run.coveragePct.toFixed(1)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                        {run.avgSuitability.toFixed(1)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {run.objectiveScore.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                        {run.executionTimeMs.toFixed(3)} мс
                        {isBestSpeed && (
                          <span className="block text-[10px] font-sans font-normal text-sky-700">
                            найшвидший
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-3 border-t border-slate-200">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Динаміка збіжності цільової функції
              </h3>
              <ConvergenceChart runs={runsToShow} />
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-3">
                Порівняння точності прогнозу та часу обчислень
              </h3>
              <ComparisonMetricsChart runs={runsToShow} />
            </div>
          </div>
        </div>
      )}

      {/* Demand Forecasting Error Breakdown */}
      {inspectedPredictionRun && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Порівняння фактичного та прогнозованого попиту по локаціях
              </h3>
              <p className="text-xs text-slate-500">
                Обрана модель: {ALG_NAMES[inspectedPredictionRun.algorithm]} · Відібрані точки виділено
              </p>
            </div>

            {comparisonReport && (
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {comparisonReport.runs.map((r) => (
                  <button
                    key={r.algorithm}
                    type="button"
                    onClick={() => setInspectAlg(r.algorithm)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      inspectAlg === r.algorithm
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {r.algorithm === 'HYBRID_FUZZY' ? 'Гібридна нечітка' : r.algorithm}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="overflow-x-auto max-h-80 overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 sticky top-0">
                  <th className="py-2 px-3">Локація</th>
                  <th className="py-2 px-3 text-right">Статус вибору</th>
                  <th className="py-2 px-3 text-right">Факт. попит (кВт·год)</th>
                  <th className="py-2 px-3 text-right">Прогноз (кВт·год)</th>
                  <th className="py-2 px-3 text-right">Похибка |Δ| (кВт·год)</th>
                  <th className="py-2 px-3 text-right">Нечітка придатність</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {inspectedPredictionRun.predictions.map((p) => {
                  const chosen = inspectedPredictionRun.selectedLocationIds.includes(
                    p.locationId
                  );
                  return (
                    <tr
                      key={p.locationId}
                      className={chosen ? 'bg-teal-50/50' : 'hover:bg-slate-50'}
                    >
                      <td className="py-2 px-3 font-medium text-slate-900">
                        {p.locationName}
                      </td>
                      <td className="py-2 px-3 text-right">
                        {chosen ? (
                          <span className="text-teal-700 font-semibold">Обрано</span>
                        ) : (
                          <span className="text-slate-400">Резерв</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                        {p.actualDemandKwh.toFixed(1)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900">
                        {p.predictedDemandKwh.toFixed(1)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-600">
                        {p.errorKwh.toFixed(1)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                        {p.suitabilityScore.toFixed(1)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Experiment Log stored in SQLite */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Журнал експериментів (збережено в БД)
            </h3>
            <p className="text-xs text-slate-500">
              Натисніть на запис, щоб відобразити обрані станції на карті
            </p>
          </div>
          {experimentsHistory.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Очистити журнал
            </button>
          )}
        </div>

        {experimentsHistory.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500">
            Історія експериментів поки що порожня. Запустіть будь-який алгоритм або порівняння.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2 px-3">Час запуску</th>
                  <th className="py-2 px-3">Алгоритм</th>
                  <th className="py-2 px-3 text-right">K станцій</th>
                  <th className="py-2 px-3 text-right">Точність (%)</th>
                  <th className="py-2 px-3 text-right">Покриття (%)</th>
                  <th className="py-2 px-3 text-right">Цільова функція</th>
                  <th className="py-2 px-3 text-right">Час (мс)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {experimentsHistory.slice(0, 12).map((exp) => (
                  <tr
                    key={exp.id}
                    onClick={() => onSelectHistoryRun(exp)}
                    className="cursor-pointer hover:bg-slate-50"
                  >
                    <td className="py-2 px-3 font-mono tabular-nums text-slate-500">
                      {exp.createdAt
                        ? new Date(exp.createdAt).toLocaleString('uk-UA')
                        : '—'}
                    </td>
                    <td className="py-2 px-3 font-medium text-slate-900">
                      {ALG_NAMES[exp.algorithm]}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                      {exp.stationsToPlace}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900">
                      {exp.demandAccuracyPct.toFixed(2)}%
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                      {exp.coveragePct.toFixed(1)}%
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                      {exp.objectiveScore.toFixed(2)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                      {exp.executionTimeMs.toFixed(3)} мс
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
