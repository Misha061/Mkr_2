import React, { useState } from 'react';
import {
  ExistingStationRecord,
  FuzzyEvaluation,
  LocationRecord,
} from '../types/ev';

interface CityGridMapProps {
  locations: LocationRecord[];
  existingStations: ExistingStationRecord[];
  fuzzyEvaluations: FuzzyEvaluation[];
  selectedNewStationIds: number[];
  coverageRadiusKm: number;
  activeLocationId: number | null;
  onSelectLocation: (id: number) => void;
}

export const CityGridMap: React.FC<CityGridMapProps> = ({
  locations,
  existingStations,
  fuzzyEvaluations,
  selectedNewStationIds,
  coverageRadiusKm,
  activeLocationId,
  onSelectLocation,
}) => {
  const [showCoverage, setShowCoverage] = useState(true);
  const [showExisting, setShowExisting] = useState(true);
  const [hoveredId, setHoveredId] = useState<number | null>(null);

  const width = 720;
  const height = 460;
  const pad = 42;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;

  const toSvgX = (xKm: number) => pad + (xKm / 10) * innerW;
  const toSvgY = (yKm: number) => height - pad - (yKm / 10) * innerH;
  const radiusPxX = (coverageRadiusKm / 10) * innerW;
  const radiusPxY = (coverageRadiusKm / 10) * innerH;
  const avgRadiusPx = (radiusPxX + radiusPxY) / 2;

  const fuzzyMap = new Map(fuzzyEvaluations.map((f) => [f.locationId, f]));
  const selectedSet = new Set(selectedNewStationIds);

  const inspectedId = hoveredId ?? activeLocationId;
  const inspectedLoc = locations.find((l) => l.id === inspectedId) ?? null;
  const inspectedFuzzy = inspectedId ? fuzzyMap.get(inspectedId) ?? null : null;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Просторова схема міської інфраструктури (10 × 10 км)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Координати кандидатів, існуючих зарядних станцій та рекомендованих точок розміщення
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCoverage((v) => !v)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              showCoverage
                ? 'bg-teal-50 border-teal-300 text-teal-800'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            Радіус покриття ({coverageRadiusKm} км)
          </button>
          <button
            type="button"
            onClick={() => setShowExisting((v) => !v)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              showExisting
                ? 'bg-slate-100 border-slate-300 text-slate-900'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            Існуючі ЕЗС ({existingStations.length})
          </button>
        </div>
      </div>

      <div className="mt-4 relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto bg-slate-50/70 border border-slate-200 rounded-md"
          role="img"
          aria-label="Координатна сітка міської інфраструктури"
        >
          {/* Coordinate grid lines */}
          {[0, 2, 4, 6, 8, 10].map((km) => {
            const x = toSvgX(km);
            const y = toSvgY(km);
            return (
              <g key={km}>
                <line
                  x1={x}
                  y1={pad}
                  x2={x}
                  y2={height - pad}
                  stroke="#e2e8f0"
                  strokeWidth="1"
                  strokeDasharray={km === 0 || km === 10 ? undefined : '3 3'}
                />
                <line
                  x1={pad}
                  y1={y}
                  x2={width - pad}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeWidth="1"
                  strokeDasharray={km === 0 || km === 10 ? undefined : '3 3'}
                />
                <text
                  x={x}
                  y={height - pad + 16}
                  textAnchor="middle"
                  className="fill-slate-400 text-[10px] font-mono tabular-nums"
                >
                  {km} км
                </text>
                <text
                  x={pad - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono tabular-nums"
                >
                  {km}
                </text>
              </g>
            );
          })}

          {/* Major city arteries (visual reference axes) */}
          <line
            x1={toSvgX(0.5)}
            y1={toSvgY(5.2)}
            x2={toSvgX(9.5)}
            y2={toSvgY(4.8)}
            stroke="#cbd5e1"
            strokeWidth="2.5"
          />
          <line
            x1={toSvgX(5.0)}
            y1={toSvgY(0.5)}
            x2={toSvgX(4.8)}
            y2={toSvgY(9.5)}
            stroke="#cbd5e1"
            strokeWidth="2.5"
          />

          {/* Coverage circles for selected optimal locations */}
          {showCoverage &&
            locations
              .filter((l) => selectedSet.has(l.id))
              .map((l) => (
                <circle
                  key={`cov-${l.id}`}
                  cx={toSvgX(l.coordX)}
                  cy={toSvgY(l.coordY)}
                  r={avgRadiusPx}
                  fill="rgba(13, 148, 136, 0.08)"
                  stroke="rgba(13, 148, 136, 0.4)"
                  strokeWidth="1.2"
                  strokeDasharray="4 3"
                />
              ))}

          {/* Existing stations */}
          {showExisting &&
            existingStations.map((st) => {
              const cx = toSvgX(st.coordX);
              const cy = toSvgY(st.coordY);
              const overloaded = st.currentLoadPct >= 85;
              return (
                <g key={`ex-${st.id}`}>
                  <rect
                    x={cx - 5.5}
                    y={cy - 5.5}
                    width="11"
                    height="11"
                    rx="2"
                    className={
                      overloaded
                        ? 'fill-rose-600 stroke-white'
                        : 'fill-amber-500 stroke-white'
                    }
                    strokeWidth="1.5"
                  />
                  <text
                    x={cx + 9}
                    y={cy + 3}
                    className="fill-slate-500 text-[9px] font-mono tabular-nums"
                  >
                    {st.currentLoadPct}%
                  </text>
                </g>
              );
            })}

          {/* Candidate locations */}
          {locations.map((loc) => {
            const cx = toSvgX(loc.coordX);
            const cy = toSvgY(loc.coordY);
            const isSelected = selectedSet.has(loc.id);
            const isActive = activeLocationId === loc.id;
            const fuzzy = fuzzyMap.get(loc.id);
            const score = fuzzy?.suitabilityScore ?? 50;

            return (
              <g
                key={loc.id}
                className="cursor-pointer"
                onClick={() => onSelectLocation(loc.id)}
                onMouseEnter={() => setHoveredId(loc.id)}
                onMouseLeave={() => setHoveredId(null)}
              >
                {isActive && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={13}
                    fill="none"
                    stroke="#0f172a"
                    strokeWidth="1.5"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 8.5 : 6}
                  className={
                    isSelected
                      ? 'fill-teal-600 stroke-white'
                      : score >= 70
                        ? 'fill-sky-600 stroke-white'
                        : 'fill-slate-400 stroke-white'
                  }
                  strokeWidth="2"
                />
                {isSelected && (
                  <text
                    x={cx}
                    y={cy - 12}
                    textAnchor="middle"
                    className="fill-teal-900 text-[10px] font-semibold"
                  >
                    {loc.name.length > 18 ? `${loc.name.slice(0, 16)}…` : loc.name}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {/* Legend + Selected point summary strip */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-5">
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded-full bg-teal-600" />
              Рекомендована нова ЕЗС
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-sky-600" />
              Кандидат високої придатності
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-slate-400" />
              Інший кандидат
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-sm bg-rose-600" />
              Існуюча ЕЗС (≥85% зав.)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-sm bg-amber-500" />
              Існуюча ЕЗС (&lt;85% зав.)
            </span>
          </div>

          {inspectedLoc && inspectedFuzzy && (
            <div className="text-xs text-slate-700 font-mono tabular-nums">
              {inspectedLoc.name} · ({inspectedLoc.coordX.toFixed(1)}, {inspectedLoc.coordY.toFixed(1)}) км · Трафік {inspectedLoc.trafficDensity} авт/год · Придатність {inspectedFuzzy.suitabilityScore.toFixed(1)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
