import React, { useEffect, useState } from 'react';
import { Plus, Search, Trash2, Save } from 'lucide-react';
import AddGarmentPriceModal from './AddGarmentPriceModal';
import { garmentsApi } from '../../services/api';
import { CATALOG_GROUPS, ORDER_SERVICES, getSetComponents } from '../../config/garmentCatalog';
import { useToast } from '../../context/ToastContext';

const INPUT =
  'w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white';
const UNITS = { pc: 'Quantity', kg: 'Kilogram', count: 'Count only' };

// Keeps custom categories and services selectable alongside the built-in ones
const withCustom = (base, values) => [
  ...base,
  ...[...new Set(values)].filter((v) => !base.some((b) => b.id === v)).map((v) => ({ id: v, label: v })),
];

function ItemRow({ item, groups, services, onSaved, onRemoved }) {
  const { showToast } = useToast();
  const [draft, setDraft] = useState(item);
  const [busy, setBusy] = useState(false);
  const autoTags = getSetComponents(item.name)?.length || 1;
  const dirty = ['name', 'group', 'serviceType', 'price', 'tagCount'].some((f) => String(draft[f] ?? '') !== String(item[f] ?? ''));
  const set = (field) => (e) => {
    const { value } = e.target;
    setDraft((d) => ({ ...d, [field]: value }));
  };

  const run = async (action) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      showToast(err.message || 'Something went wrong.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      const res = await garmentsApi.update(item._id, draft);
      setDraft(res.garment);
      onSaved(res.garment);
      showToast('Item saved.');
    });

  const remove = () => {
    if (!window.confirm(`Remove "${item.name}" (${item.serviceType})?`)) return;
    run(async () => {
      await garmentsApi.remove(item._id);
      onRemoved(item._id);
      showToast('Item removed.');
    });
  };

  return (
    <div className="grid grid-cols-2 lg:grid-cols-[2fr_1.2fr_1.4fr_1fr_0.7fr_auto] gap-2 items-center py-2 border-t border-slate-100 dark:border-slate-800">
      <input aria-label="Name" value={draft.name} onChange={set('name')} className={INPUT} />
      <select aria-label="Category" value={draft.group} onChange={set('group')} className={INPUT}>
        {groups.map((g) => (
          <option key={g.id} value={g.id}>{g.label}</option>
        ))}
      </select>
      {item.unit === 'count' ? (
        <span className="text-xs font-semibold text-slate-500">{UNITS.count}</span>
      ) : (
        <select aria-label="Service" value={draft.serviceType} onChange={set('serviceType')} className={INPUT}>
          {services.map((s) => (
            <option key={s.id} value={s.id}>{s.label}</option>
          ))}
        </select>
      )}
      {item.unit === 'count' ? (
        <span />
      ) : (
        <label className="flex items-center gap-1 text-[11px] font-bold text-slate-500">
          ₹
          <input type="number" min="0" aria-label="Price" value={draft.price} onChange={set('price')} className={INPUT} />
          {item.unit === 'kg' && '/kg'}
        </label>
      )}
      {item.unit === 'pc' ? (
        <label className="flex items-center gap-1 text-[11px] font-bold text-slate-500" title="Tags printed per piece">
          Tags
          <input type="number" min="1" max="10" aria-label="Tags per piece" placeholder={String(autoTags)} value={draft.tagCount ?? ''} onChange={set('tagCount')} className={INPUT} />
        </label>
      ) : (
        <span />
      )}
      <div className="flex justify-end gap-1 col-span-2 lg:col-span-1">
        <button type="button" onClick={save} disabled={!dirty || busy} aria-label="Save item" className="p-2 rounded-lg text-blue-600 disabled:opacity-30">
          <Save className="w-4 h-4" />
        </button>
        <button type="button" onClick={remove} disabled={busy} aria-label="Remove item" className="p-2 rounded-lg text-rose-500">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export default function ItemsManager() {
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('all');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    garmentsApi
      .list()
      .then((res) => setItems(res.garments || []))
      .catch((err) => showToast(err.message || 'Could not load items.', 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  const groups = withCustom(CATALOG_GROUPS.filter((g) => g.id !== 'all'), items.map((i) => i.group));
  const services = withCustom(
    ORDER_SERVICES,
    items.filter((i) => i.unit !== 'count').map((i) => i.serviceType)
  );
  const shown = items.filter(
    (i) =>
      (group === 'all' || i.group === group) && i.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const handleAdded = (saved) => {
    const ids = new Set(saved.map((g) => g._id));
    setItems((prev) => [...saved, ...prev.filter((g) => !ids.has(g._id))]);
    setAdding(false);
  };

  return (
    <section className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-100 dark:border-slate-800 shadow-soft space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Items &amp; Prices</h2>
          <p className="text-xs text-slate-500">{shown.length} of {items.length} items</p>
        </div>
        <button type="button" onClick={() => setAdding(true)} className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center gap-1">
          <Plus className="w-4 h-4" /> Add Item
        </button>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {[{ id: 'all', label: 'All' }, ...groups].map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => setGroup(g.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border ${
              group === g.id ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            {g.label}
          </button>
        ))}
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search item..." aria-label="Search item" className={`${INPUT} !pl-9`} />
      </div>

      <div className="max-h-[520px] overflow-y-auto pr-1">
        {loading ? (
          <p className="py-6 text-center text-xs text-slate-500">Loading items...</p>
        ) : shown.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">No items found</p>
        ) : (
          shown.map((item) => (
            <ItemRow
              key={item._id}
              item={item}
              groups={groups}
              services={services}
              onSaved={(saved) => setItems((prev) => prev.map((i) => (i._id === saved._id ? saved : i)))}
              onRemoved={(id) => setItems((prev) => prev.filter((i) => i._id !== id))}
            />
          ))
        )}
      </div>

      {adding && (
        <AddGarmentPriceModal
          defaultService="Dry Cleaning"
          initial={{ name: search.trim(), group: group === 'all' ? 'mens' : group }}
          groups={groups}
          services={services}
          garmentNames={[...new Set(items.map((i) => i.name))]}
          onClose={() => setAdding(false)}
          onSaved={handleAdded}
        />
      )}
    </section>
  );
}
