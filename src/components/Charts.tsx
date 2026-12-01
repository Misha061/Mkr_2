import React from 'react';
import {
  AlgorithmType,
  DemandSlot,
  FuzzyEvaluation,
  OptimizationResult,
} from '../types/ev';

const ALG_LABELS: Record<AlgorithmType, string> = {
  PSO: 'Рій частинок (PSO)',
  GA: 'Генетичний алгоритм (GA)',
  HYBRID_FUZZY: 'Гібридна нечітка система',
};

const ALG_COLORS: Record<AlgorithmType, string> = {
  PSO: '#0284c7',
  GA: '#d97706',
  HYBRID_FUZZY: '#0f766e',
};

export const DemandProfileChart: React.FC<{
  slots: DemandSlot[];
  title?: string;
}> = ({ slots, title }) => {
  if (!slots || slots.length === 0) {
    return (
      <div className="py-8 text-center text-sm text-slate-500">
        Немає даних про погодинний попит
      </div>
    );
  }

  const maxKwh = Math.max(...slots.map((s) => s.demandKwh), 1);
  const width = 520;
  const height = 210;
  const padLeft = 44;
  const padRight = 16;
  const padTop = 20;
  const padBottom = 38;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;
  const barW = Math.min(44, (innerW / slots.length) * 0.62);
  const step = innerW / slots.length;

  return (
    <div>
      {title && (
        <div className="mb-2 text-xs font-medium text-slate-600">{title}</div>
      )}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label={title || 'Графік попиту за часовими проміжками'}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
          const y = padTop + innerH * (1 - tick);
          const val = Math.round(maxKwh * tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {val}
              </text>
            </g>
          );
        })}

        {slots.map((slot, idx) => {
          const cx = padLeft + step * idx + step / 2;
          const barH = (slot.demandKwh / maxKwh) * innerH;
          const x = cx - barW / 2;
          const y = padTop + innerH - barH;
          return (
            <g key={slot.timeSlot}>
              <rect
                x={x}
                y={y}
                width={barW}
                height={Math.max(2, barH)}
                rx="3"
                className="fill-teal-600/85 hover:fill-teal-700 transition-colors"
              />
              <text
                x={cx}
                y={y - 5}
                textAnchor="middle"
                className="fill-slate-700 text-[10px] font-mono tabular-nums"
              >
                {slot.demandKwh.toFixed(0)}
              </text>
              <text
                x={cx}
                y={height - 16}
                textAnchor="middle"
                className="fill-slate-600 text-[10px] font-mono"
              >
                {slot.timeSlot.split('-')[0]}
              </text>
              <text
                x={cx}
                y={height - 4}
                textAnchor="middle"
                className="fill-slate-400 text-[9px] font-mono"
              >
                {slot.evFlow} авт.
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const ConvergenceChart: React.FC<{
  runs: OptimizationResult[];
}> = ({ runs }) => {
  if (!runs || runs.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
        Запустіть оптимізацію для побудови кривої збіжності
      </div>
    );
  }

  const allValues = runs.flatMap((r) =>
    r.convergenceHistory.map((p) => p.bestFitness)
  );
  const minFit = Math.min(...allValues);
  const maxFit = Math.max(...allValues);
  const span = Math.max(1, maxFit - minFit);
  const yMin = Math.max(0, minFit - span * 0.12);
  const yMax = maxFit + span * 0.08;
  const maxIter = Math.max(
    ...runs.map((r) => r.convergenceHistory.length),
    1
  );

  const width = 560;
  const height = 240;
  const padL = 48;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const mapX = (iter: number, total: number) =>
    padL + ((iter - 1) / Math.max(1, total - 1)) * innerW;
  const mapY = (val: number) =>
    padT + innerH - ((val - yMin) / Math.max(0.001, yMax - yMin)) * innerH;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-5 mb-3 text-xs text-slate-600">
        {runs.map((r) => (
          <div key={r.algorithm} className="flex items-center gap-2">
            <span
              className="inline-block w-3 h-0.5"
              style={{ backgroundColor: ALG_COLORS[r.algorithm] }}
            />
            <span className="font-medium text-slate-800">
              {ALG_LABELS[r.algorithm]}
            </span>
            <span className="font-mono tabular-nums text-slate-500">
              ({r.objectiveScore.toFixed(2)})
            </span>
          </div>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto"
        role="img"
        aria-label="Криві збіжності алгоритмів"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padT + innerH * (1 - t);
          const val = yMin + (yMax - yMin) * t;
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {val.toFixed(1)}
              </text>
            </g>
          );
        })}

        {[1, Math.round(maxIter / 2), maxIter].map((iterTick) => {
          const x = mapX(iterTick, maxIter);
          return (
            <text
              key={iterTick}
              x={x}
              y={height - 10}
              textAnchor="middle"
              className="fill-slate-500 text-[10px] font-mono tabular-nums"
            >
              Ітер. {iterTick}
            </text>
          );
        })}

        {runs.map((run) => {
          const pts = run.convergenceHistory
            .map((pt) =>
              `${mapX(pt.iteration, run.convergenceHistory.length).toFixed(1)},${mapY(pt.bestFitness).toFixed(1)}`
            )
            .join(' ');
          return (
            <polyline
              key={run.algorithm}
              fill="none"
              stroke={ALG_COLORS[run.algorithm]}
              strokeWidth="2.2"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={pts}
            />
          );
        })}
      </svg>
    </div>
  );
};

export const ComparisonMetricsChart: React.FC<{
  runs: OptimizationResult[];
}> = ({ runs }) => {
  if (runs.length === 0) return null;

  const maxTime = Math.max(...runs.map((r) => r.executionTimeMs), 0.1);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="space-y-3">
        <div className="text-xs font-semibold text-slate-700">
          Точність прогнозування попиту та покриття (%)
        </div>
        <div className="space-y-3">
          {runs.map((r) => (
            <div key={r.algorithm} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-800">
                  {ALG_LABELS[r.algorithm]}
                </span>
                <span className="font-mono tabular-nums text-slate-700">
                  {r.demandAccuracyPct.toFixed(2)}% точн. · {r.coveragePct.toFixed(1)}% покр.
                </span>
              </div>
              <div className="h-2.5 w-full bg-slate-100 rounded overflow-hidden flex">
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, r.demandAccuracyPct)}%`,
                    backgroundColor: ALG_COLORS[r.algorithm],
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <div className="text-xs font-semibold text-slate-700">
          Час обчислень (мс — менше краще)
        </div>
        <div className="space-y-3">
          {runs.map((r) => (
            <div key={r.algorithm} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-800">
                  {ALG_LABELS[r.algorithm]}
                </span>
                <span className="font-mono tabular-nums text-slate-700">
                  {r.executionTimeMs.toFixed(3)} мс
                </span>
              </div>
              <div className="h-2.5 w-full bg-slate-100 rounded overflow-hidden">
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${Math.max(4, (r.executionTimeMs / maxTime) * 100)}%`,
                    backgroundColor: ALG_COLORS[r.algorithm],
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const FuzzyMembershipBars: React.FC<{
  evaluation: FuzzyEvaluation;
}> = ({ evaluation }) => {
  const groups = [
    {
      label: 'Щільність трафіку',
      items: [
        { name: 'Низька', value: evaluation.membership.traffic.low },
        { name: 'Середня', value: evaluation.membership.traffic.medium },
        { name: 'Висока', value: evaluation.membership.traffic.high },
      ],
    },
    {
      label: 'Завантаженість станцій',
      items: [
        { name: 'Вільна', value: evaluation.membership.load.free },
        { name: 'Помірна', value: evaluation.membership.load.moderate },
        { name: 'Перевантажена', value: evaluation.membership.load.overloaded },
      ],
    },
    {
      label: 'Характеристика попиту',
      items: [
        { name: 'Малий', value: evaluation.membership.demand.low },
        { name: 'Середній', value: evaluation.membership.demand.medium },
        { name: 'Високий', value: evaluation.membership.demand.high },
      ],
    },
    {
      label: 'Резерв мережі та віддаленість',
      items: [
        { name: 'Слабкий', value: evaluation.membership.infrastructure.weak },
        { name: 'Достатній', value: evaluation.membership.infrastructure.adequate },
        { name: 'Оптимальний', value: evaluation.membership.infrastructure.optimal },
      ],
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {groups.map((group) => (
        <div
          key={group.label}
          className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5"
        >
          <div className="text-xs font-semibold text-slate-800">
            {group.label}
          </div>
          <div className="space-y-2">
            {group.items.map((item) => (
              <div key={item.name} className="space-y-1">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>{item.name}</span>
                  <span className="font-mono tabular-nums text-slate-800">
                    μ = {item.value.toFixed(2)}
                  </span>
                </div>
                <div className="h-1.5 w-full bg-slate-200 rounded overflow-hidden">
                  <div
                    className="h-full bg-teal-600 transition-all duration-200"
                    style={{ width: `${Math.round(item.value * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};
