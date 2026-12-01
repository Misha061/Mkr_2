import React, { useMemo, useState } from 'react';
import { FuzzyEvaluation, LocationRecord } from '../types/ev';
import { DemandProfileChart, FuzzyMembershipBars } from './Charts';

interface FuzzyEvaluationViewProps {
  fuzzyEvaluations: FuzzyEvaluation[];
  locations: LocationRecord[];
}

export const FuzzyEvaluationView: React.FC<FuzzyEvaluationViewProps> = ({
  fuzzyEvaluations,
  locations,
}) => {
  const sorted = useMemo(
    () => [...fuzzyEvaluations].sort((a, b) => b.suitabilityScore - a.suitabilityScore),
    [fuzzyEvaluations]
  );

  const [selectedId, setSelectedId] = useState<number | null>(
    sorted[0]?.locationId ?? null
  );

  const activeEval =
    sorted.find((e) => e.locationId === selectedId) ?? sorted[0] ?? null;
  const activeLoc =
    locations.find((l) => l.id === activeEval?.locationId) ?? null;

  const labelTone = (label: string) => {
    if (label === 'Дуже висока') return 'text-teal-700 font-semibold';
    if (label === 'Висока') return 'text-sky-700 font-semibold';
    if (label === 'Помірна') return 'text-amber-700 font-medium';
    return 'text-slate-500';
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left: Ranked Table of Fuzzy Suitability */}
      <div className="xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Рейтинг придатності локацій (нечіткий висновок Мамдані)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Дефазифікація методом центру тяжіння (0–100 балів) на основі 14 правил нечіткої логіки
          </p>
        </div>

        <div className="overflow-x-auto max-h-[640px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 sticky top-0">
                <th className="py-2.5 px-3">#</th>
                <th className="py-2.5 px-3">Локація</th>
                <th className="py-2.5 px-3 text-right">Індекс</th>
                <th className="py-2.5 px-3 text-right">Оцінка</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {sorted.map((item, idx) => {
                const isSelected = activeEval?.locationId === item.locationId;
                return (
                  <tr
                    key={item.locationId}
                    onClick={() => setSelectedId(item.locationId)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-900">
                        {item.locationName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {item.district} · До найбл. ЕЗС {item.nearestStationDistKm.toFixed(2)} км
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {item.suitabilityScore.toFixed(1)}
                    </td>
                    <td className={`py-2.5 px-3 text-right ${labelTone(item.suitabilityLabel)}`}>
                      {item.suitabilityLabel}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right: Detailed Fuzzy Inference Inspector */}
      <div className="xl:col-span-7 space-y-6">
        {activeEval && activeLoc ? (
          <>
            <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
                <div>
                  <div className="text-xs text-slate-500">
                    {activeEval.district} район · Координати ({activeLoc.coordX.toFixed(1)}, {activeLoc.coordY.toFixed(1)}) км
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
                    {activeEval.locationName}
                  </h3>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500">Інтегральна придатність</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-teal-700">
                    {activeEval.suitabilityScore.toFixed(2)} <span className="text-sm font-normal text-slate-500">/ 100</span>
                  </div>
                  <div className={`text-xs ${labelTone(activeEval.suitabilityLabel)}`}>
                    Рівень: {activeEval.suitabilityLabel}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <div className="text-slate-500">Фактичний попит</div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                    {activeEval.actualTotalDemandKwh.toFixed(1)} кВт·год
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <div className="text-slate-500">Нечіткий прогноз</div>
                  <div className="font-mono tabular-nums font-semibold text-teal-700 mt-0.5">
                    {activeEval.predictedDemandKwh.toFixed(1)} кВт·год
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <div className="text-slate-500">Трафік</div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                    {activeLoc.trafficDensity} авт/год
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <div className="text-slate-500">Відст. до найбл. ЕЗС</div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                    {activeEval.nearestStationDistKm.toFixed(2)} км
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-800 mb-3">
                  Ступені належності вхідних змінних (фазифікація)
                </h4>
                <FuzzyMembershipBars evaluation={activeEval} />
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-800 mb-2.5">
                  Активовані нечіткі правила виводу (найвища сила спрацювання)
                </h4>
                <div className="border border-slate-200 rounded-md divide-y divide-slate-100 text-xs">
                  {activeEval.activatedRules.length === 0 ? (
                    <div className="p-3 text-slate-500">
                      Немає правил із суттєвою активацією
                    </div>
                  ) : (
                    activeEval.activatedRules.map((rule, i) => (
                      <div
                        key={i}
                        className="p-3 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="text-slate-700">
                          {rule.rule} → <span className="font-semibold text-slate-900">{rule.consequent}</span>
                        </div>
                        <div className="font-mono tabular-nums text-teal-700 font-medium shrink-0">
                          α = {rule.strength.toFixed(3)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <DemandProfileChart
                slots={activeLoc.demandProfiles}
                title={`Розподіл добового попиту для «${activeLoc.name}»`}
              />
            </div>
          </>
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-sm text-slate-500">
            Дані для нечіткого аналізу відсутні
          </div>
        )}
      </div>
    </div>
  );
};
