import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, Tag, CheckSquare, Square, Layers, Bluetooth, Usb, FastForward, Square as StopIcon, Timer } from 'lucide-react';
import Modal from './Modal';
import { formatCurrency, formatDate } from '../../config/constants';
import { useToast } from '../../context/ToastContext';
import { getSetComponents } from '../../config/garmentCatalog';
import {
  isWebBluetoothSupported,
  hasGrantedSerialPort,
  isWebSerialSupported,
  printTagsSequentiallyViaBle,
  printTagsSequentiallyViaSerial,
} from '../../utils/escposPrinter';

const PAPER_SIZES = [
  { id: 'label50x25', label: '50×25mm Vinyl Label', cssSize: '50mm 25mm', widthClass: 'w-[46mm]' },
  { id: 'matchbox58', label: '58mm Roll — Matchbox Size (50×38mm)', cssSize: '58mm auto', widthClass: 'w-[50mm]' },
  { id: 'sticker50x38', label: '50×38mm Matchbox Sticker', cssSize: '50mm 38mm', widthClass: 'w-[48mm]' },
  { id: '80mm', label: '80mm Roll (Compact)', cssSize: '80mm auto', widthClass: 'w-[56mm]' },
  { id: 'a4', label: 'A4 Sheet (Matchbox Grid)', cssSize: 'A4 portrait', widthClass: 'w-[50mm]' },
];

const PAPER_STORAGE_KEY = 'xpress_thermal_paper_size_v3';
const STEP_STORAGE_KEY = 'xpress_label_step_mm';
const DELAY_STORAGE_KEY = 'xpress_thermal_tear_delay_sec';

function getSavedPaperSize() {
  try {
    const saved = window.localStorage.getItem(PAPER_STORAGE_KEY);
    if (PAPER_SIZES.some((p) => p.id === saved)) return saved;
  } catch (e) {
    // Ignore storage issues
  }
  return 'label50x25';
}

function getSavedTearDelay() {
  try {
    const saved = window.localStorage.getItem(DELAY_STORAGE_KEY);
    if (saved !== null && !Number.isNaN(Number(saved))) return String(Number(saved));
  } catch (e) {
    // Ignore storage issues
  }
  return '10';
}

// Weight lines store kg in quantity, so tags must use the garment count instead
function pieceCount(item) {
  if (item.unit !== 'kg') return Number(item.quantity) || 1;
  return (item.breakdown || []).reduce((n, b) => n + b.qty, 0) || 1;
}

// Tags printed per piece: the item's own setting (Settings > Items & Prices), else worked out
// from the name (Kurta Pajama = 2). Names the tags after the garments when the counts match.
function tagsPerUnit(item) {
  if (item.unit === 'kg') return { count: 1, names: null };
  const parts = getSetComponents(item.name);
  const explicit = Math.floor(Number(item.tagCount)) || 0;
  const count = explicit > 0 ? explicit : parts?.length || 1;
  return { count, names: parts && parts.length === count ? parts : null };
}

function buildTagList(order, perPiece = true) {
  if (!order?.items?.length) return [];
  const tags = [];

  if (perPiece) {
    let globalCounter = 0;
    const lineTotal = (item) => pieceCount(item) * tagsPerUnit(item).count;
    const totalPieces = order.items.reduce((sum, item) => sum + lineTotal(item), 0);
    for (const item of order.items) {
      const { names: parts } = tagsPerUnit(item);
      const qty = lineTotal(item);
      for (let p = 1; p <= qty; p += 1) {
        globalCounter += 1;
        const partName = parts ? parts[(p - 1) % parts.length] : null;
        tags.push({
          key: `${item._id || item.name}-${p}`,
          globalIndex: globalCounter,
          globalTotal: totalPieces,
          pieceIndex: p,
          pieceTotal: qty,
          itemName: partName || item.name,
          category: item.category,
          serviceType: item.serviceType,
          notes: item.notes || '',
        });
      }
    }
  } else {
    order.items.forEach((item, idx) => {
      tags.push({
        key: `${item._id || item.name}-${idx}`,
        globalIndex: idx + 1,
        globalTotal: order.items.length,
        pieceIndex: 1,
        pieceTotal: pieceCount(item) * tagsPerUnit(item).count,
        isGroupedLine: true,
        itemName: item.name,
        category: item.category,
        serviceType: item.serviceType,
        notes: item.notes || '',
      });
    });
  }

  return tags;
}

function BarcodeStrip({ value }) {
  const bars = useMemo(() => {
    const text = String(value || 'XPRESS');
    const widths = [];
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      widths.push((code % 3) + 1, ((code >> 2) % 2) + 1, ((code >> 4) % 3) + 1);
    }
    return widths;
  }, [value]);

  let x = 0;
  return (
    <svg
      viewBox={`0 0 ${bars.reduce((a, b) => a + b + 1, 0)} 12`}
      className="w-full h-2.5 text-black"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {bars.map((w, idx) => {
        const rectX = x;
        x += w + 1.2;
        return idx % 2 === 0 ? (
          <rect key={idx} x={rectX} y="0" width={w} height="12" fill="currentColor" />
        ) : null;
      })}
    </svg>
  );
}

const ThermalTagCard = memo(function ThermalTagCard({ order, tag, paperSize, showPayment, showBarcode, isPrintMode = false }) {
  const paper = PAPER_SIZES.find((p) => p.id === paperSize) || PAPER_SIZES[0];
  const isLabel = paperSize === 'label50x25';
  const isSticker = isLabel || paperSize === 'sticker50x38';

  return (
    <div
      // One label per page; slightly under 25mm so it never spills onto a second one
      style={isLabel && isPrintMode ? { height: '23mm', overflow: 'hidden', boxSizing: 'border-box', paddingTop: '1mm' } : undefined}
      className={`bg-white text-black font-mono ${
        isPrintMode ? `${paper.widthClass} mx-auto` : 'w-full max-w-[215px] mx-auto'
      } px-1 py-0.5 text-[10px] leading-[1.1] border ${
        isLabel && isPrintMode
          ? 'border-0 thermal-tag-break'
          : isSticker
          ? 'border-black thermal-tag-break'
          : 'border-dashed border-black'
      }`}
    >
      {/* Three short lines so everything fits on a 25mm sticker */}
      <div className="flex items-center justify-between gap-1">
        <span className="font-black text-[11px]">{order.orderId}</span>
        <span className="font-bold text-[9px] truncate flex-1 text-center">{order.customerName}</span>
        <span className="font-black text-[10px]">
          {tag.globalIndex}/{tag.globalTotal}
        </span>
      </div>

      <div className="font-black text-[10px] uppercase truncate">
        {tag.isGroupedLine
          ? `${tag.pieceTotal}x ${tag.itemName}`
          : `${tag.itemName} (${tag.pieceIndex}/${tag.pieceTotal})`}
        {` · ${tag.serviceType}`}
        {(tag.notes || order.specialInstructions) && ` · ${tag.notes || order.specialInstructions}`}
      </div>

      {/* Dates and payment */}
      <div className="flex items-center justify-between gap-1 text-[9px] font-black">
        <span>In:{formatDate(order.receivedDate).slice(0, 6)}</span>
        <span>Due:{formatDate(order.expectedDeliveryDate).slice(0, 6)}</span>
        {showPayment && (
          <span>
            {Number(order.remainingPayment) > 0 ? `DUE:${formatCurrency(order.remainingPayment)}` : 'PAID'}
          </span>
        )}
      </div>

      {/* Optional Compact Barcode */}
      {showBarcode && (
        <div className="mt-0.5 pt-0.5 border-t border-dotted border-black">
          <BarcodeStrip value={`${order.orderId}-${tag.globalIndex}`} />
        </div>
      )}
    </div>
  );
});

export default function ThermalTagPrinterModal({ isOpen, onClose, order }) {
  const { showToast } = useToast();
  const [perPiece, setPerPiece] = useState(true);
  const [paperSize, setPaperSize] = useState(getSavedPaperSize);
  const [showPayment, setShowPayment] = useState(true);
  const [showBarcode, setShowBarcode] = useState(false);
  const [baudRate, setBaudRate] = useState('9600');
  const [tearDelay, setTearDelay] = useState(getSavedTearDelay);
  const [bottomFeed, setBottomFeed] = useState('1');
  // Distance from the top of one sticker to the top of the next
  const [labelStep, setLabelStep] = useState(() => {
    try {
      return window.localStorage.getItem(STEP_STORAGE_KEY) || '25';
    } catch (e) {
      return '25';
    }
  });

  const handleStepChange = (mm) => {
    setLabelStep(mm);
    try {
      window.localStorage.setItem(STEP_STORAGE_KEY, mm);
    } catch (e) {
      // Ignore storage errors
    }
  };
  const [printingDirect, setPrintingDirect] = useState(false);
  const [printProgress, setPrintProgress] = useState(null);
  const printControllerRef = useRef({ aborted: false, skipCurrentWait: false });
  const [selectedKeys, setSelectedKeys] = useState([]);
  const [portalTarget, setPortalTarget] = useState(null);

  const tags = useMemo(() => buildTagList(order, perPiece), [order, perPiece]);

  useEffect(() => {
    setSelectedKeys(tags.map((t) => t.key));
  }, [tags]);

  useEffect(() => {
    let el = document.getElementById('thermal-print-portal');
    if (!el) {
      el = document.createElement('div');
      el.id = 'thermal-print-portal';
      document.body.appendChild(el);
    }
    setPortalTarget(el);
  }, []);

  const handlePaperChange = (id) => {
    setPaperSize(id);
    try {
      window.localStorage.setItem(PAPER_STORAGE_KEY, id);
    } catch (e) {
      // Ignore storage errors
    }
  };

  const handleDelayChange = (sec) => {
    setTearDelay(sec);
    try {
      window.localStorage.setItem(DELAY_STORAGE_KEY, sec);
    } catch (e) {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    if (!isOpen && printControllerRef.current) {
      printControllerRef.current.aborted = true;
    }
  }, [isOpen]);

  const toggleTag = useCallback((key) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }, []);

  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);
  const selectedTags = useMemo(
    () => tags.filter((t) => selectedSet.has(t.key)),
    [tags, selectedSet]
  );

  const handlePrint = () => {
    if (!selectedTags.length) return;
    const paper = PAPER_SIZES.find((p) => p.id === paperSize) || PAPER_SIZES[0];

    let pageStyle = document.getElementById('thermal-page-size-style');
    if (!pageStyle) {
      pageStyle = document.createElement('style');
      pageStyle.id = 'thermal-page-size-style';
      document.head.appendChild(pageStyle);
    }
    pageStyle.textContent = `@page { size: ${paper.cssSize}; margin: ${
      paper.id === 'a4' ? '6mm' : '0'
    }; }`;

    document.body.classList.add('printing-thermal');

    const cleanup = () => {
      document.body.classList.remove('printing-thermal');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);

    setTimeout(() => {
      window.print();
    }, 60);
  };

  const handleDirectSerialPrint = async (forceSelectPort = false) => {
    if (!selectedTags.length) return;
    printControllerRef.current = { aborted: false, skipCurrentWait: false };
    setPrintingDirect(true);
    setPrintProgress({ phase: 'printing', currentIndex: 1, total: selectedTags.length, secondsLeft: 0 });
    try {
      const lineWidth = paperSize === '80mm' ? 42 : paperSize === 'label50x25' ? 30 : 32;
      const result = await printTagsSequentiallyViaSerial(order, selectedTags, {
        baudRate: Number(baudRate) || 9600,
        forceSelectPort,
        delaySeconds: paperSize === 'label50x25' ? 0 : Number(tearDelay) || 0,
        feedLines: Number(bottomFeed) || 0,
        showPayment,
        lineWidth,
        labelMode: paperSize === 'label50x25',
        labelStepMm: Number(labelStep) || 25,
        controller: printControllerRef.current,
        onProgress: (info) => setPrintProgress(info),
      });
      if (result.cancelled) {
        showToast(`Stopped after printing ${result.printedCount} tag(s).`, 'info');
      } else {
        showToast(`Printed all ${result.printedCount} tag(s) to Thermal Printer!`);
      }
    } catch (err) {
      if (err.name === 'NotFoundError') {
        showToast('Printer port selection cancelled.', 'info');
      } else {
        showToast(err.message || 'Direct thermal print failed.', 'error');
      }
    } finally {
      setPrintingDirect(false);
      setPrintProgress(null);
    }
  };

  // Main button: use an already-permitted COM port if there is one; otherwise go straight to
  // Bluetooth (BLE) pairing, because the COM chooser is empty ("no compatible devices") for BLE printers.
  const handleSmartPrint = async () => {
    if ((await hasGrantedSerialPort()) || !isWebBluetoothSupported()) {
      handleDirectSerialPrint(false);
    } else {
      handleDirectBlePrint();
    }
  };

  const handleDirectBlePrint = async (forceSelect = false) => {
    if (!selectedTags.length) return;
    printControllerRef.current = { aborted: false, skipCurrentWait: false };
    setPrintingDirect(true);
    setPrintProgress({ phase: 'printing', currentIndex: 1, total: selectedTags.length, secondsLeft: 0 });
    try {
      const lineWidth = paperSize === '80mm' ? 42 : paperSize === 'label50x25' ? 30 : 32;
      const result = await printTagsSequentiallyViaBle(order, selectedTags, {
        forceSelect,
        delaySeconds: paperSize === 'label50x25' ? 0 : Number(tearDelay) || 0,
        feedLines: Number(bottomFeed) || 0,
        showPayment,
        lineWidth,
        labelMode: paperSize === 'label50x25',
        labelStepMm: Number(labelStep) || 25,
        controller: printControllerRef.current,
        onProgress: (info) => setPrintProgress(info),
      });
      if (result.cancelled) {
        showToast(`Stopped after printing ${result.printedCount} tag(s).`, 'info');
      } else {
        showToast(`Sent all ${result.printedCount} tag(s) via Bluetooth BLE!`);
      }
    } catch (err) {
      if (err.name === 'NotFoundError') {
        showToast('Bluetooth printer selection cancelled.', 'info');
      } else {
        showToast(err.message || 'Bluetooth BLE print failed.', 'error');
      }
    } finally {
      setPrintingDirect(false);
      setPrintProgress(null);
    }
  };

  if (!order) return null;

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={`Print Matchbox Tags · ${order.orderId}`}
        subtitle={`${order.customerName} · Received ${formatDate(order.receivedDate)}`}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4">
          {/* Printer & Mode Controls */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                Tag Size / Thermal Paper
              </label>
              <select
                value={paperSize}
                onChange={(e) => handlePaperChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
              >
                {PAPER_SIZES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-between gap-2">
              <label className="block text-[11px] font-bold uppercase text-slate-500">
                Tag Mode
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPerPiece(true)}
                  className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-bold border transition-all inline-flex items-center justify-center gap-1 ${
                    perPiece
                      ? 'bg-[#0F2557] text-white border-[#0F2557] dark:bg-blue-600'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Tag className="w-3.5 h-3.5" />
                  1 Tag / Piece
                </button>
                <button
                  type="button"
                  onClick={() => setPerPiece(false)}
                  className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-bold border transition-all inline-flex items-center justify-center gap-1 ${
                    !perPiece
                      ? 'bg-[#0F2557] text-white border-[#0F2557] dark:bg-blue-600'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  1 Tag / Item
                </button>
              </div>
            </div>
          </div>

          {/* Selection & Visibility Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setSelectedKeys(
                    selectedKeys.length === tags.length ? [] : tags.map((t) => t.key)
                  )
                }
                className="font-bold text-blue-600 dark:text-sky-400 hover:underline"
              >
                {selectedKeys.length === tags.length ? 'Deselect All' : 'Select All'} ({selectedKeys.length}/{tags.length})
              </button>
              <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={showPayment}
                  onChange={(e) => setShowPayment(e.target.checked)}
                  className="w-3.5 h-3.5 accent-blue-600"
                />
                Paid/Due
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={showBarcode}
                  onChange={(e) => setShowBarcode(e.target.checked)}
                  className="w-3.5 h-3.5 accent-blue-600"
                />
                Barcode
              </label>
            </div>

            <span className="text-[11px] text-slate-400">
              {(PAPER_SIZES.find((p) => p.id === paperSize) || PAPER_SIZES[0]).label}
            </span>
          </div>

          {/* Tag Previews Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-h-[46vh] overflow-y-auto p-1">
            {tags.map((tag) => {
              const selected = selectedSet.has(tag.key);
              return (
                <div
                  key={tag.key}
                  onClick={() => toggleTag(tag.key)}
                  className={`relative cursor-pointer rounded-xl p-1.5 border-2 transition-all ${
                    selected
                      ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20'
                      : 'border-slate-200 dark:border-slate-800 opacity-50'
                  }`}
                >
                  <div className="flex items-center justify-between px-1 pb-1 text-[10px] font-bold">
                    <span className="text-slate-500">
                      {selected ? 'Selected' : 'Excluded'}
                    </span>
                    {selected ? (
                      <CheckSquare className="w-3.5 h-3.5 text-blue-600" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </div>
                  <ThermalTagCard
                    order={order}
                    tag={tag}
                    paperSize={paperSize}
                    showPayment={showPayment}
                    showBarcode={showBarcode}
                  />
                </div>
              );
            })}
          </div>

          {/* Action Footer */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            {/* Live Sequential Tear Countdown Banner */}
            {printingDirect && printProgress && (
              <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900 dark:text-amber-200">
                    <Timer className="w-4 h-4 text-amber-600 animate-pulse shrink-0" />
                    <span>
                      {printProgress.phase === 'waiting'
                        ? `Tag ${printProgress.currentIndex}/${printProgress.total} printed — Tear tag now! Next in ${printProgress.secondsLeft}s...`
                        : `Printing Tag ${printProgress.currentIndex} of ${printProgress.total}...`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {printProgress.phase === 'waiting' && (
                      <button
                        type="button"
                        onClick={() => {
                          printControllerRef.current.skipCurrentWait = true;
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                      >
                        <FastForward className="w-3.5 h-3.5" />
                        Print Next Now
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        printControllerRef.current.aborted = true;
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold"
                    >
                      <StopIcon className="w-3 h-3" />
                      Stop
                    </button>
                  </div>
                </div>
                <div className="h-1.5 rounded-full bg-amber-200 dark:bg-amber-900 overflow-hidden">
                  <div
                    style={{
                      width: `${Math.round(
                        (printProgress.currentIndex / Math.max(1, printProgress.total)) * 100
                      )}%`,
                    }}
                    className="h-full bg-emerald-600 transition-all duration-300"
                  />
                </div>
              </div>
            )}

            {isWebSerialSupported() && (
              <div className="p-3 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="text-[11px] text-slate-700 dark:text-slate-200">
                  <strong className="text-[#0F2557] dark:text-sky-300">
                    Direct Bluetooth / EZO Thermal Printer:
                  </strong>{' '}
                  Pick your printer&apos;s COM port (e.g. <code>COM14</code>).
                  <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                    {paperSize === 'label50x25' && (
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-slate-500">Sticker Step:</span>
                        <select
                          value={labelStep}
                          disabled={printingDirect}
                          onChange={(e) => handleStepChange(e.target.value)}
                          className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold"
                        >
                          {Array.from({ length: 21 }, (_, i) => String(20 + i * 0.5)).map((mm) => (
                            <option key={mm} value={mm}>{mm} mm</option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-slate-500">Tear Pause:</span>
                      <select
                        value={tearDelay}
                        disabled={printingDirect}
                        onChange={(e) => handleDelayChange(e.target.value)}
                        className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold"
                      >
                        <option value="10">10 sec (Default)</option>
                        <option value="5">5 sec</option>
                        <option value="15">15 sec</option>
                        <option value="0">No Pause (0s)</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-slate-500">Bottom Space:</span>
                      <select
                        value={bottomFeed}
                        disabled={printingDirect}
                        onChange={(e) => setBottomFeed(e.target.value)}
                        className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold"
                      >
                        <option value="0">Zero (0 lines)</option>
                        <option value="1">Compact (1 line)</option>
                        <option value="2">Tear Gap (2 lines)</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-slate-500">Baud:</span>
                      <select
                        value={baudRate}
                        disabled={printingDirect}
                        onChange={(e) => setBaudRate(e.target.value)}
                        className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold"
                      >
                        <option value="9600">9600</option>
                        <option value="115200">115200</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={printingDirect}
                      onClick={() => handleDirectSerialPrint(true)}
                      className="text-[10px] font-bold text-blue-600 dark:text-sky-400 hover:underline"
                    >
                      Change COM Port
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={selectedTags.length === 0 || printingDirect}
                    onClick={handleSmartPrint}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-md disabled:opacity-50"
                  >
                    <Usb className="w-4 h-4" />
                    <span>
                      {printingDirect
                        ? 'Printing...'
                        : `Print Bluetooth/COM (${selectedTags.length})`}
                    </span>
                  </button>
                  {isWebBluetoothSupported() && (
                    <button
                      type="button"
                      disabled={selectedTags.length === 0 || printingDirect}
                      onClick={() => handleDirectBlePrint(false)}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        handleDirectBlePrint(true);
                      }}
                      title="Print via Bluetooth BLE (right-click to pick a different printer)"
                      className="inline-flex items-center justify-center gap-1 px-3 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm disabled:opacity-50"
                    >
                      <Bluetooth className="w-3.5 h-3.5" />
                      <span>BLE</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300"
              >
                Close
              </button>
              <button
                type="button"
                disabled={selectedTags.length === 0}
                onClick={handlePrint}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0F2557] to-blue-600 hover:from-blue-700 hover:to-blue-600 text-white text-xs font-extrabold shadow-glow disabled:opacity-50"
              >
                <Printer className="w-4 h-4" />
                <span>Browser / Driver Print ({selectedTags.length})</span>
              </button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Isolated Print Output Portal */}
      {isOpen &&
        portalTarget &&
        createPortal(
          <div
            className={
              paperSize === 'a4'
                ? 'grid grid-cols-3 gap-2 p-2 bg-white'
                : paperSize === 'label50x25' || paperSize === 'sticker50x38'
                ? 'block bg-white' // page breaks are unreliable inside flex layouts
                : 'flex flex-col items-center gap-0.5 bg-white'
            }
          >
            {selectedTags.map((tag) => (
              <ThermalTagCard
                key={`print-${tag.key}`}
                order={order}
                tag={tag}
                paperSize={paperSize}
                showPayment={showPayment}
                showBarcode={showBarcode}
                isPrintMode
              />
            ))}
          </div>,
          portalTarget
        )}
    </>
  );
}
