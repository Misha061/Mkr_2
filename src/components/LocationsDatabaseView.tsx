import React, { useMemo, useState } from 'react';
import { Pencil, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import {
  DemandSlot,
  ExistingStationRecord,
  LocationRecord,
  TIME_SLOTS,
} from '../types/ev';
import { DemandProfileChart } from './Charts';

interface LocationsDatabaseViewProps {
  locations: LocationRecord[];
  existingStations: ExistingStationRecord[];
  onCreateLocation: (payload: Omit<LocationRecord, 'id' | 'latitude' | 'longitude'>) => Promise<void>;
  onUpdateLocation: (id: number, payload: Omit<LocationRecord, 'id' | 'latitude' | 'longitude'>) => Promise<void>;
  onDeleteLocation: (id: number) => Promise<void>;
  onCreateStation: (payload: Omit<ExistingStationRecord, 'id' | 'latitude' | 'longitude'>) => Promise<void>;
  onDeleteStation: (id: number) => Promise<void>;
  onResetDatabase: () => Promise<void>;
}

const DISTRICTS = [
  'Усі райони',
  'Печерський',
  'Солом’янський',
  'Голосіївський',
  'Святошинський',
  'Оболонський',
  'Подільський',
  'Дарницький',
  'Дніпровський',
  'Деснянський',
  'Шевченківський',
];

function createDefaultDemandSlots(): DemandSlot[] {
  const defaults = [85, 195, 220, 260, 210, 95];
  return TIME_SLOTS.map((slot, i) => ({
    timeSlot: slot,
    demandKwh: defaults[i],
    evFlow: Math.round(defaults[i] / 18.5),
  }));
}

export const LocationsDatabaseView: React.FC<LocationsDatabaseViewProps> = ({
  locations,
  existingStations,
  onCreateLocation,
  onUpdateLocation,
  onDeleteLocation,
  onCreateStation,
  onDeleteStation,
  onResetDatabase,
}) => {
  const [activeTab, setActiveTab] = useState<'candidates' | 'existing'>('candidates');
  const [searchQuery, setSearchQuery] = useState('');
  const [districtFilter, setDistrictFilter] = useState('Усі райони');
  const [inspectedLocation, setInspectedLocation] = useState<LocationRecord | null>(
    locations[0] ?? null
  );

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formName, setFormName] = useState('');
  const [formDistrict, setFormDistrict] = useState('Печерський');
  const [formX, setFormX] = useState('5.0');
  const [formY, setFormY] = useState('5.0');
  const [formTraffic, setFormTraffic] = useState('2100');
  const [formLoad, setFormLoad] = useState('75');
  const [formGrid, setFormGrid] = useState('400');
  const [formParking, setFormParking] = useState('35');
  const [formSlots, setFormSlots] = useState<DemandSlot[]>(createDefaultDemandSlots());
  const [saving, setSaving] = useState(false);

  const [stationModalOpen, setStationModalOpen] = useState(false);
  const [stName, setStName] = useState('');
  const [stDistrict, setStDistrict] = useState('Печерський');
  const [stX, setStX] = useState('5.0');
  const [stY, setStY] = useState('5.0');
  const [stChargers, setStChargers] = useState('4');
  const [stLoad, setStLoad] = useState('80');
  const [stPower, setStPower] = useState('150');

  const filteredLocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return locations.filter((loc) => {
      const matchDistrict =
        districtFilter === 'Усі райони' || loc.district === districtFilter;
      const matchText =
        !q ||
        loc.name.toLowerCase().includes(q) ||
        loc.district.toLowerCase().includes(q);
      return matchDistrict && matchText;
    });
  }, [locations, searchQuery, districtFilter]);

  const openAddLocation = () => {
    setEditingId(null);
    setFormName('');
    setFormDistrict('Печерський');
    setFormX('5.0');
    setFormY('5.0');
    setFormTraffic('2100');
    setFormLoad('75');
    setFormGrid('400');
    setFormParking('35');
    setFormSlots(createDefaultDemandSlots());
    setIsModalOpen(true);
  };

  const openEditLocation = (loc: LocationRecord) => {
    setEditingId(loc.id);
    setFormName(loc.name);
    setFormDistrict(loc.district);
    setFormX(String(loc.coordX));
    setFormY(String(loc.coordY));
    setFormTraffic(String(loc.trafficDensity));
    setFormLoad(String(loc.existingStationLoad));
    setFormGrid(String(loc.gridCapacityKw));
    setFormParking(String(loc.parkingSpots));
    setFormSlots(
      loc.demandProfiles.length === TIME_SLOTS.length
        ? loc.demandProfiles.map((p) => ({ ...p }))
        : createDefaultDemandSlots()
    );
    setIsModalOpen(true);
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: formName.trim(),
        district: formDistrict,
        coordX: Math.max(0, Math.min(10, parseFloat(formX) || 5)),
        coordY: Math.max(0, Math.min(10, parseFloat(formY) || 5)),
        trafficDensity: Math.max(100, parseFloat(formTraffic) || 1500),
        existingStationLoad: Math.max(0, Math.min(100, parseFloat(formLoad) || 65)),
        gridCapacityKw: Math.max(50, parseFloat(formGrid) || 350),
        parkingSpots: Math.max(4, parseInt(formParking, 10) || 24),
        demandProfiles: formSlots,
      };
      if (editingId !== null) {
        await onUpdateLocation(editingId, payload);
      } else {
        await onCreateLocation(payload);
      }
      setIsModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveStation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stName.trim()) return;
    setSaving(true);
    try {
      await onCreateStation({
        name: stName.trim(),
        district: stDistrict,
        coordX: Math.max(0, Math.min(10, parseFloat(stX) || 5)),
        coordY: Math.max(0, Math.min(10, parseFloat(stY) || 5)),
        chargersCount: Math.max(1, parseInt(stChargers, 10) || 4),
        currentLoadPct: Math.max(0, Math.min(100, parseFloat(stLoad) || 75)),
        powerKw: Math.max(22, parseFloat(stPower) || 120),
      });
      setStationModalOpen(false);
      setStName('');
    } finally {
      setSaving(false);
    }
  };

  const currentInspected =
    locations.find((l) => l.id === inspectedLocation?.id) ?? locations[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setActiveTab('candidates')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'candidates'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Потенційні локації ({locations.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('existing')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'existing'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Існуючі станції ({existingStations.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {activeTab === 'candidates' && (
            <>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Пошук локації або району..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 w-56"
                />
              </div>

              <select
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                aria-label="Фільтр за районом"
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-700 focus:outline-none focus:border-teal-600"
              >
                {DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </>
          )}

          <button
            type="button"
            onClick={onResetDatabase}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Скинути БД
          </button>

          {activeTab === 'candidates' ? (
            <button
              type="button"
              onClick={openAddLocation}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Додати локацію
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStationModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Додати станцію
            </button>
          )}
        </div>
      </div>

      {activeTab === 'candidates' ? (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
          {/* Candidate Locations Table */}
          <div className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">Локація</th>
                    <th className="py-2.5 px-3 text-right">Коорд. (км)</th>
                    <th className="py-2.5 px-3 text-right">Трафік (авт/год)</th>
                    <th className="py-2.5 px-3 text-right">Завант. (%)</th>
                    <th className="py-2.5 px-3 text-right">Попит (кВт·год)</th>
                    <th className="py-2.5 px-3 text-right">Мережа (кВт)</th>
                    <th className="py-2.5 px-4 text-right">Дії</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredLocations.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500">
                        За обраним фільтром локацій не знайдено.
                      </td>
                    </tr>
                  ) : (
                    filteredLocations.map((loc) => {
                      const totalDemand = loc.demandProfiles.reduce(
                        (s, d) => s + d.demandKwh,
                        0
                      );
                      const isSelected = currentInspected?.id === loc.id;
                      return (
                        <tr
                          key={loc.id}
                          onClick={() => setInspectedLocation(loc)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-slate-900">
                              {loc.name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {loc.district} р-н · {loc.parkingSpots} місць
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                            {loc.coordX.toFixed(1)}, {loc.coordY.toFixed(1)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                            {loc.trafficDensity}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                              loc.existingStationLoad >= 85
                                ? 'text-rose-700'
                                : loc.existingStationLoad >= 70
                                  ? 'text-amber-700'
                                  : 'text-emerald-700'
                            }`}
                          >
                            {loc.existingStationLoad}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                            {totalDemand.toFixed(1)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                            {loc.gridCapacityKw}
                          </td>
                          <td
                            className="py-2.5 px-4 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => openEditLocation(loc)}
                              title="Редагувати локацію"
                              className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteLocation(loc.id)}
                              title="Видалити локацію"
                              className="p-1.5 text-slate-400 hover:text-rose-700 rounded hover:bg-rose-50 ml-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right Panel: Demand Breakdown for Selected Location */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            {currentInspected ? (
              <>
                <div className="pb-3 border-b border-slate-200">
                  <div className="text-xs text-slate-500">
                    {currentInspected.district} район · {currentInspected.latitude.toFixed(4)}° N,{' '}
                    {currentInspected.longitude.toFixed(4)}° E
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 mt-1">
                    {currentInspected.name}
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 bg-slate-50 rounded-md border border-slate-200">
                    <div className="text-slate-500">Щільність трафіку</div>
                    <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {currentInspected.trafficDensity} авт/год
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-md border border-slate-200">
                    <div className="text-slate-500">Навантаження сусідніх ЕЗС</div>
                    <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {currentInspected.existingStationLoad}%
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-md border border-slate-200">
                    <div className="text-slate-500">Потужність мережі</div>
                    <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {currentInspected.gridCapacityKw} кВт
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-md border border-slate-200">
                    <div className="text-slate-500">Паркомісця</div>
                    <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                      {currentInspected.parkingSpots} місць
                    </div>
                  </div>
                </div>

                <DemandProfileChart
                  slots={currentInspected.demandProfiles}
                  title="Характеристика попиту за часовими проміжками (кВт·год)"
                />
              </>
            ) : (
              <div className="py-12 text-center text-sm text-slate-500">
                Оберіть локацію в таблиці для перегляду попиту
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Existing Stations Table */
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Назва діючої ЕЗС</th>
                  <th className="py-2.5 px-3">Район</th>
                  <th className="py-2.5 px-3 text-right">Коорд. (км)</th>
                  <th className="py-2.5 px-3 text-right">Геокоординати</th>
                  <th className="py-2.5 px-3 text-right">Порти</th>
                  <th className="py-2.5 px-3 text-right">Потужність (кВт)</th>
                  <th className="py-2.5 px-3 text-right">Завантаженість</th>
                  <th className="py-2.5 px-4 text-right">Дії</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {existingStations.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {st.name}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{st.district}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {st.coordX.toFixed(1)}, {st.coordY.toFixed(1)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                      {st.latitude.toFixed(4)}, {st.longitude.toFixed(4)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {st.chargersCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {st.powerKw}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                        st.currentLoadPct >= 85
                          ? 'text-rose-700'
                          : st.currentLoadPct >= 70
                            ? 'text-amber-700'
                            : 'text-emerald-700'
                      }`}
                    >
                      {st.currentLoadPct}%
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteStation(st.id)}
                        title="Видалити станцію"
                        className="p-1.5 text-slate-400 hover:text-rose-700 rounded hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Add / Edit Candidate Location */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                {editingId !== null ? 'Редагувати локацію' : 'Нова потенційна локація'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveLocation} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Назва локації</span>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Наприклад: ТРЦ Проспект"
                    className="w-full px-3 py-2 border border-slate-200 rounded-md focus:outline-none focus:border-teal-600"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Район</span>
                  <select
                    value={formDistrict}
                    onChange={(e) => setFormDistrict(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md focus:outline-none focus:border-teal-600"
                  >
                    {DISTRICTS.filter((d) => d !== 'Усі райони').map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Координата X (0–10 км)</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="10"
                    value={formX}
                    onChange={(e) => setFormX(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono tabular-nums focus:outline-none focus:border-teal-600"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Координата Y (0–10 км)</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="10"
                    value={formY}
                    onChange={(e) => setFormY(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono tabular-nums focus:outline-none focus:border-teal-600"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Щільність трафіку (авт/год)</span>
                  <input
                    type="number"
                    min="100"
                    max="6000"
                    value={formTraffic}
                    onChange={(e) => setFormTraffic(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono tabular-nums focus:outline-none focus:border-teal-600"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Завантаженість існуючих ЕЗС (%)</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={formLoad}
                    onChange={(e) => setFormLoad(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono tabular-nums focus:outline-none focus:border-teal-600"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Доступна потужність мережі (кВт)</span>
                  <input
                    type="number"
                    min="50"
                    max="2000"
                    value={formGrid}
                    onChange={(e) => setFormGrid(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono tabular-nums focus:outline-none focus:border-teal-600"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Кількість паркомісць</span>
                  <input
                    type="number"
                    min="4"
                    max="300"
                    value={formParking}
                    onChange={(e) => setFormParking(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono tabular-nums focus:outline-none focus:border-teal-600"
                  />
                </label>
              </div>

              <div className="pt-2 border-t border-slate-200">
                <div className="text-xs font-semibold text-slate-800 mb-2.5">
                  Попит у різні проміжки часу (кВт·год та потік електромобілів)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {formSlots.map((slot, idx) => (
                    <div
                      key={slot.timeSlot}
                      className="flex items-center justify-between gap-2 p-2 bg-slate-50 border border-slate-200 rounded-md"
                    >
                      <span className="font-mono text-slate-700 shrink-0">
                        {slot.timeSlot}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={slot.demandKwh}
                          onChange={(e) => {
                            const val = Math.max(0, parseFloat(e.target.value) || 0);
                            setFormSlots((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      demandKwh: val,
                                      evFlow: Math.max(1, Math.round(val / 18.5)),
                                    }
                                  : item
                              )
                            );
                          }}
                          className="w-20 px-2 py-1 border border-slate-200 rounded bg-white text-right font-mono tabular-nums"
                        />
                        <span className="text-slate-500">кВт·год</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                >
                  Скасувати
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-60"
                >
                  {saving ? 'Збереження...' : 'Зберегти'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Existing Station */}
      {stationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                Додати існуючу зарядну станцію
              </h3>
              <button
                type="button"
                onClick={() => setStationModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStation} className="space-y-3 text-xs">
              <label className="space-y-1 block">
                <span className="font-medium text-slate-700 block">Назва станції</span>
                <input
                  type="text"
                  required
                  value={stName}
                  onChange={(e) => setStName(e.target.value)}
                  placeholder="Наприклад: ЕЗС Політех"
                  className="w-full px-3 py-2 border border-slate-200 rounded-md focus:outline-none focus:border-teal-600"
                />
              </label>

              <label className="space-y-1 block">
                <span className="font-medium text-slate-700 block">Район</span>
                <select
                  value={stDistrict}
                  onChange={(e) => setStDistrict(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md focus:outline-none focus:border-teal-600"
                >
                  {DISTRICTS.filter((d) => d !== 'Усі райони').map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Координата X (км)</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="10"
                    value={stX}
                    onChange={(e) => setStX(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Координата Y (км)</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="10"
                    value={stY}
                    onChange={(e) => setStY(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Кількість портів</span>
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={stChargers}
                    onChange={(e) => setStChargers(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700 block">Завантаженість (%)</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={stLoad}
                    onChange={(e) => setStLoad(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono tabular-nums"
                  />
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="font-medium text-slate-700 block">Сумарна потужність (кВт)</span>
                <input
                  type="number"
                  min="22"
                  max="1000"
                  value={stPower}
                  onChange={(e) => setStPower(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-md font-mono tabular-nums"
                />
              </label>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setStationModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50"
                >
                  Скасувати
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-60"
                >
                  {saving ? 'Збереження...' : 'Додати станцію'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
