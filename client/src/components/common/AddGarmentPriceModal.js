import React, { useRef, useState } from 'react';
import { Plus, X, FileUp } from 'lucide-react';
import Modal from './Modal';
import { garmentsApi } from '../../services/api';
import { useToast } from '../../context/ToastContext';

const INPUT =
  'w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold';

const emptyRow = (serviceType, initial = {}) => ({
  key: Math.random().toString(36).slice(2),
  name: '',
  group: 'mens',
  serviceType,
  unit: 'pc',
  price: '',
  tagCount: '',
  ...initial,
});

// Accepts either the id or the visible label, in any letter case
const match = (list, value, fallback) =>
  list.find((x) => [x.id, x.label].some((v) => v.toLowerCase() === String(value || '').toLowerCase()))?.id ||
  fallback;

export default function AddGarmentPriceModal({
  defaultService,
  initial,
  groups,
  services,
  garmentNames,
  onClose,
  onSaved,
}) {
  const [extraGroups, setExtraGroups] = useState([]);
  const [extraServices, setExtraServices] = useState([]);
  const groupOptions = [...groups.filter((g) => g.id !== 'all'), ...extraGroups];
  const serviceOptions = [...services, ...extraServices];
  const { showToast } = useToast();
  const [rows, setRows] = useState(() => [emptyRow(defaultService, initial)]);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  const setField = (key, field, value) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, [field]: value } : r)));

  // CSV columns: garment, category, service, unit (quantity/kg), price
  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const imported = text
      .split(/\r?\n/)
      .map((line) => line.split(',').map((c) => c.trim()))
      .filter(([name, , , , price]) => name && price && !Number.isNaN(Number(price)))
      .map(([name, group, service, unit, price]) => ({
        ...emptyRow(match(serviceOptions, service, service || defaultService), { name }),
        group: match(groupOptions, group, group || 'other'),
        unit: /^k/i.test(unit) ? 'kg' : 'pc',
        price,
      }));
    if (!imported.length) {
      showToast('No valid rows. Use: garment,category,service,unit,price', 'error');
      return;
    }
    setRows((prev) => [...prev.filter((r) => r.name || r.price), ...imported]);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await garmentsApi.bulkSave(rows.map(({ key, ...row }) =>
          // Count-only garments appear in the KG popup and carry no price
          row.unit === 'count' ? { ...row, serviceType: 'Count only', price: 0 } : row
        ));
      showToast(`${res.garments.length} item(s) saved!`);
      onSaved(res.garments);
    } catch (err) {
      showToast(err.message || 'Failed to save items.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const selects = [
    ['group', 'Category', groupOptions, setExtraGroups],
    ['serviceType', 'Service', serviceOptions, setExtraServices],
    ['unit', 'Unit', [{ id: 'pc', label: 'Quantity' }, { id: 'kg', label: 'Kilogram' }, { id: 'count', label: 'Count only (KG popup)' }]],
  ];

  // "+" beside a dropdown: type a new name and it is selected for that row
  const addOption = (row, field, label, options, setExtra) => {
    const value = window.prompt(`New ${label.toLowerCase()} name`)?.trim().slice(0, 40);
    if (!value) return;
    const existing = options.find((o) => o.label.toLowerCase() === value.toLowerCase());
    if (!existing) setExtra((prev) => [...prev, { id: value, label: value }]);
    setField(row.key, field, existing ? existing.id : value);
  };

  return (
    <Modal isOpen onClose={onClose} title="Add Garment Price" maxWidth="max-w-4xl">
      <form onSubmit={handleSave} className="space-y-3">
        <datalist id="garment-names">
          {garmentNames.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setRows((p) => [...p, emptyRow(defaultService)])} className="px-3 py-2 rounded-full border border-blue-600 text-blue-600 text-sm font-bold inline-flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> Add row
          </button>
          <button type="submit" disabled={saving || !rows.length} className="px-4 py-2 rounded-full bg-blue-600 text-white text-sm font-bold disabled:opacity-50">
            {saving ? 'Saving...' : 'Bulk Save'}
          </button>
          <button type="button" onClick={() => fileRef.current.click()} className="px-3 py-2 rounded-full border border-blue-600 text-blue-600 text-sm font-bold inline-flex items-center gap-1">
            <FileUp className="w-3.5 h-3.5" /> Bulk Import Prices (CSV)
          </button>
          <input ref={fileRef} type="file" accept=".csv,text/csv" onChange={handleImport} className="hidden" />
        </div>

        {rows.map((row) => (
          <div key={row.key} className="grid grid-cols-2 sm:grid-cols-[2fr_1.3fr_1.3fr_1fr_1fr_0.7fr_auto] gap-2 items-center pb-2 border-b border-slate-100 dark:border-slate-800">
            <input required list="garment-names" aria-label="Garment" placeholder="Garment" value={row.name} onChange={(e) => setField(row.key, 'name', e.target.value)} className={INPUT} />
            {selects.map(([field, label, options, setExtra]) => (
              <div key={field} className="flex gap-1">
                <select aria-label={label} value={row[field]} onChange={(e) => setField(row.key, field, e.target.value)} className={INPUT}>
                  {options.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </select>
                {setExtra && (
                  <button type="button" aria-label={`Add ${label}`} onClick={() => addOption(row, field, label, options, setExtra)} className="px-1 text-blue-600">
                    <Plus className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            <input required={row.unit !== 'count'} disabled={row.unit === 'count'} type="number" min="0" step="any" aria-label="Price" placeholder="Price" value={row.price} onChange={(e) => setField(row.key, 'price', e.target.value)} className={INPUT} />
            <input type="number" min="1" max="10" aria-label="Tags per piece" title="Tags per piece (empty = automatic)" placeholder="Tags" disabled={row.unit !== 'pc'} value={row.tagCount} onChange={(e) => setField(row.key, 'tagCount', e.target.value)} className={INPUT} />
            <button type="button" aria-label="Remove row" onClick={() => setRows((p) => p.filter((r) => r.key !== row.key))} className="p-2 text-rose-500 justify-self-end">
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </form>
    </Modal>
  );
}
