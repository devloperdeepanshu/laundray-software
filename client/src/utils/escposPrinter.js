import { SHOP_CONFIG } from '../config/shopConfig';
import { formatDate } from '../config/constants';

const ESC = 0x1b;
const GS = 0x1d;

function encodeAscii(str) {
  const clean = String(str || '')
    .replace(/₹/g, 'Rs.')
    .replace(/·/g, '|')
    .replace(/[—–]/g, '-')
    .replace(/[^\x20-\x7E\n]/g, '');
  const bytes = [];
  for (let i = 0; i < clean.length; i += 1) {
    bytes.push(clean.charCodeAt(i));
  }
  return bytes;
}

function twoColLine(left, right, width = 32) {
  const r = String(right || '');
  const maxLeft = Math.max(4, width - r.length - 1);
  const l = String(left || '').slice(0, maxLeft);
  const spaces = Math.max(1, width - l.length - r.length);
  return `${l}${' '.repeat(spaces)}${r}\n`;
}

export function buildSingleTagEscPos(
  order,
  tag,
  { showPayment = true, lineWidth = 32, feedLines = 1, labelMode = false, labelStepMm = 28 } = {}
) {
  const chunks = [];
  const push = (...bytes) => chunks.push(...bytes);
  const text = (s) => chunks.push(...encodeAscii(s));

  // Initialize & set tight line spacing
  push(ESC, 0x40);
  push(ESC, 0x61, 0x00);
  push(ESC, 0x33, 22);

  const garmentTitle = tag.isGroupedLine
    ? `${tag.pieceTotal}x ${tag.itemName}`
    : `${tag.itemName} (${tag.pieceIndex}/${tag.pieceTotal})`;
  const payText = showPayment
    ? Number(order.remainingPayment) > 0
      ? `DUE:${Math.round(order.remainingPayment)}`
      : 'PAID'
    : '';
  const note = tag.notes || order.specialInstructions;
  const inDate = formatDate(order.receivedDate).slice(0, 6);
  const dueDate = formatDate(order.expectedDeliveryDate).slice(0, 6);

  // Three lines only: a sticker that starts a little low must still hold the dates
  const rows = [
    twoColLine(
      `${order.orderId} ${order.customerName || ''}`,
      `${tag.globalIndex}/${tag.globalTotal}`,
      lineWidth
    ),
    `${[garmentTitle, tag.serviceType.toUpperCase(), note].filter(Boolean).join(' | ').slice(0, lineWidth)}\n`,
    twoColLine(`In:${inDate} Due:${dueDate}`, payText, lineWidth),
  ];

  push(ESC, 0x45, 0x01);
  if (labelMode) {
    // Stickers: feed by exact dots (ESC J, 8 dots = 1mm) so each tag uses one sticker
    const LINE_DOTS = 28; // characters are 24 dots tall
    for (const row of rows) {
      text(row.replace('\n', ''));
      push(ESC, 0x4a, LINE_DOTS);
    }
    const rest = Math.round(labelStepMm * 8) - LINE_DOTS * rows.length;
    push(ESC, 0x4a, Math.max(0, Math.min(255, rest)));
    push(ESC, 0x45, 0x00);
  } else {
    rows.forEach(text);
    push(ESC, 0x45, 0x00);
    // Cut / Tear line with minimal micro-feed (no extra GS V blank paper feed)
    text(`${'-'.repeat(lineWidth)}\n`);
    const lines = Math.max(0, Number(feedLines) || 0);
    if (lines > 0) {
      push(ESC, 0x64, lines);
    }
  }
  push(ESC, 0x32);

  return new Uint8Array(chunks);
}

export function buildMatchboxTagsEscPos(order, tags, options = {}) {
  const parts = tags.map((tag) => buildSingleTagEscPos(order, tag, options));
  const totalLen = parts.reduce((sum, arr) => sum + arr.length, 0);
  const merged = new Uint8Array(totalLen);
  let offset = 0;
  for (const part of parts) {
    merged.set(part, offset);
    offset += part.length;
  }
  return merged;
}

let rememberedSerialPort = null;

export function isWebSerialSupported() {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

export function isWebBluetoothSupported() {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

async function waitWithSkipAndAbort(delaySeconds, { onTick, controller }) {
  const totalMs = Math.max(0, Number(delaySeconds) || 0) * 1000;
  if (totalMs <= 0) return;

  const start = Date.now();
  while (true) {
    if (controller?.aborted || controller?.skipCurrentWait) {
      if (controller) controller.skipCurrentWait = false;
      return;
    }
    const elapsed = Date.now() - start;
    const remainingMs = totalMs - elapsed;
    if (remainingMs <= 0) return;

    const secondsLeft = Math.ceil(remainingMs / 1000);
    if (onTick) onTick(secondsLeft);

    await new Promise((r) => setTimeout(r, Math.min(250, remainingMs)));
  }
}

export async function printTagsSequentiallyViaSerial(
  order,
  tags,
  {
    baudRate = 9600,
    forceSelectPort = false,
    delaySeconds = 10,
    feedLines = 1,
    showPayment = true,
    lineWidth = 32,
    labelMode = false,
    labelStepMm = 28,
    onProgress,
    controller,
  } = {}
) {
  if (!isWebSerialSupported()) {
    throw new Error(
      'Web Serial is not supported in this browser. Please use Google Chrome or Microsoft Edge on desktop.'
    );
  }

  let port = forceSelectPort ? null : rememberedSerialPort;

  if (!port && !forceSelectPort) {
    const existingPorts = await navigator.serial.getPorts();
    if (existingPorts.length === 1) {
      port = existingPorts[0];
    }
  }

  if (!port) {
    port = await navigator.serial.requestPort();
  }

  rememberedSerialPort = port;

  if (!port.readable && !port.writable) {
    await port.open({ baudRate: Number(baudRate) || 9600 });
  }

  const writer = port.writable.getWriter();
  let printedCount = 0;

  try {
    for (let i = 0; i < tags.length; i += 1) {
      if (controller?.aborted) break;

      const tag = tags[i];
      if (onProgress) {
        onProgress({
          phase: 'printing',
          currentIndex: i + 1,
          total: tags.length,
          tag,
          secondsLeft: 0,
        });
      }

      const bytes = buildSingleTagEscPos(order, tag, {
        showPayment,
        labelMode,
        labelStepMm,
        lineWidth,
        feedLines,
      });

      const chunkSize = 256;
      for (let offset = 0; offset < bytes.length; offset += chunkSize) {
        const slice = bytes.slice(offset, offset + chunkSize);
        await writer.write(slice);
        await new Promise((r) => setTimeout(r, 25));
      }

      printedCount += 1;

      if (i < tags.length - 1 && delaySeconds > 0 && !controller?.aborted) {
        await waitWithSkipAndAbort(delaySeconds, {
          controller,
          onTick: (secondsLeft) => {
            if (onProgress) {
              onProgress({
                phase: 'waiting',
                currentIndex: i + 1,
                total: tags.length,
                tag,
                secondsLeft,
              });
            }
          },
        });
      }
    }
  } finally {
    writer.releaseLock();
    await new Promise((r) => setTimeout(r, 450));
    await port.close().catch(() => {});
  }

  return { printedCount, cancelled: Boolean(controller?.aborted) };
}

const BLE_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
];

const BLE_DEVICE_ID_KEY = 'xpress_ble_printer_id';
let rememberedBleDevice = null;

function readSavedBleId() {
  try {
    return window.localStorage.getItem(BLE_DEVICE_ID_KEY);
  } catch (e) {
    return null;
  }
}

function saveBleId(id) {
  try {
    window.localStorage.setItem(BLE_DEVICE_ID_KEY, id);
  } catch (e) {
    /* storage unavailable: pairing will just be asked again */
  }
}

/** True when a printer was already permitted (serial port granted), so no chooser is needed. */
export async function hasGrantedSerialPort() {
  if (!isWebSerialSupported()) return false;
  if (rememberedSerialPort) return true;
  try {
    return (await navigator.serial.getPorts()).length > 0;
  } catch (e) {
    return false;
  }
}

/**
 * Finds the BLE printer without asking every time: reuse the device from this session,
 * else a device the browser already has permission for, else show the pairing chooser once.
 */
async function getBleDevice({ forceSelect = false } = {}) {
  if (!isWebBluetoothSupported()) {
    throw new Error('Web Bluetooth is not supported in this browser. Use Google Chrome or Microsoft Edge.');
  }
  if (!forceSelect) {
    if (rememberedBleDevice) return rememberedBleDevice;
    if (typeof navigator.bluetooth.getDevices === 'function') {
      try {
        const granted = await navigator.bluetooth.getDevices();
        const savedId = readSavedBleId();
        const match = granted.find((d) => d.id === savedId) || (granted.length === 1 ? granted[0] : null);
        if (match) {
          rememberedBleDevice = match;
          return match;
        }
      } catch (e) {
        /* fall through to the chooser */
      }
    }
  }
  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: BLE_PRINTER_SERVICES,
  });
  rememberedBleDevice = device;
  saveBleId(device.id);
  return device;
}

async function openBleWriteChannel({ forceSelect = false } = {}) {
  const device = await getBleDevice({ forceSelect });
  let server;
  try {
    server = await device.gatt.connect();
  } catch (err) {
    if (forceSelect) throw err;
    // Remembered device is gone/out of range: forget it and let the user pick again.
    rememberedBleDevice = null;
    return openBleWriteChannel({ forceSelect: true });
  }

  let writeChar = null;
  const services = await server.getPrimaryServices();
  for (const service of services) {
    const chars = await service.getCharacteristics();
    writeChar = chars.find((ch) => ch.properties.writeWithoutResponse || ch.properties.write) || null;
    if (writeChar) break;
  }
  if (!writeChar) {
    device.gatt.disconnect();
    throw new Error(
      'No writable GATT print characteristic found on this Bluetooth printer. Use Print Bluetooth/COM instead.'
    );
  }
  return { device, writeChar };
}

async function writeBleChunks(writeChar, bytes) {
  const chunkSize = 100;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const slice = bytes.slice(offset, offset + chunkSize);
    if (writeChar.properties.writeWithoutResponse) {
      await writeChar.writeValueWithoutResponse(slice);
    } else {
      await writeChar.writeValue(slice);
    }
    await new Promise((r) => setTimeout(r, 25));
  }
}

export async function printRawBytesViaBle(bytes, { forceSelect = false } = {}) {
  const { device, writeChar } = await openBleWriteChannel({ forceSelect });
  try {
    await writeBleChunks(writeChar, bytes);
  } finally {
    await new Promise((r) => setTimeout(r, 300));
    device.gatt.disconnect();
  }
}

export async function printTagsSequentiallyViaBle(
  order,
  tags,
  {
    delaySeconds = 10,
    feedLines = 1,
    showPayment = true,
    lineWidth = 32,
    labelMode = false,
    labelStepMm = 28,
    forceSelect = false,
    onProgress,
    controller,
  } = {}
) {
  const { device, writeChar } = await openBleWriteChannel({ forceSelect });
  let printedCount = 0;

  try {
    for (let i = 0; i < tags.length; i += 1) {
      if (controller?.aborted) break;

      const tag = tags[i];
      if (onProgress) {
        onProgress({ phase: 'printing', currentIndex: i + 1, total: tags.length, tag, secondsLeft: 0 });
      }

      await writeBleChunks(
        writeChar,
        buildSingleTagEscPos(order, tag, { showPayment, labelMode, labelStepMm, lineWidth, feedLines })
      );
      printedCount += 1;

      if (i < tags.length - 1 && delaySeconds > 0 && !controller?.aborted) {
        await waitWithSkipAndAbort(delaySeconds, {
          controller,
          onTick: (secondsLeft) => {
            if (onProgress) {
              onProgress({ phase: 'waiting', currentIndex: i + 1, total: tags.length, tag, secondsLeft });
            }
          },
        });
      }
    }
  } finally {
    await new Promise((r) => setTimeout(r, 300));
    device.gatt.disconnect();
  }

  return { printedCount, cancelled: Boolean(controller?.aborted) };
}

export function buildMiniReceiptEscPos(order, { mode = 'invoice', lineWidth = 32 } = {}) {
  const chunks = [];
  const push = (...bytes) => chunks.push(...bytes);
  const text = (s) => chunks.push(...encodeAscii(s));
  const sep = `${'-'.repeat(lineWidth)}\n`;

  push(ESC, 0x40);
  push(ESC, 0x61, 0x01); // Center
  push(ESC, 0x45, 0x01);
  text(`${SHOP_CONFIG.name}\n`);
  push(ESC, 0x45, 0x00);
  text(`${SHOP_CONFIG.city} | ${mode === 'challan' ? 'ORDER CHALLAN' : 'MINI INVOICE'}\n`);
  push(ESC, 0x61, 0x00); // Left
  text(sep);

  push(ESC, 0x45, 0x01);
  text(twoColLine(`Order: ${order.orderId}`, order.status, lineWidth));
  push(ESC, 0x45, 0x00);
  text(`Cust: ${order.customerName}\n`);
  text(`Mob : ${order.customerMobile}\n`);
  text(twoColLine(`In: ${formatDate(order.receivedDate)}`, `Due: ${formatDate(order.expectedDeliveryDate)}`, lineWidth));
  text(sep);

  for (const item of order.items || []) {
    const title = `${item.quantity}${item.unit === 'kg' ? 'kg' : 'x'} ${item.name}`;
    const right = mode === 'challan' ? item.status : `Rs.${Math.round(item.totalPrice)}`;
    text(twoColLine(title, right, lineWidth));
    text(`   ${item.serviceType}\n`);
  }

  text(sep);
  if (mode !== 'challan') {
    text(twoColLine('Subtotal', `Rs.${Math.round(order.subtotal || 0)}`, lineWidth));
    if (order.discount > 0) {
      text(twoColLine('Discount', `-Rs.${Math.round(order.discount)}`, lineWidth));
    }
    if (order.extraCharge > 0) {
      text(twoColLine('Extra Charge', `Rs.${Math.round(order.extraCharge)}`, lineWidth));
    }
    push(ESC, 0x45, 0x01);
    text(twoColLine('Grand Total', `Rs.${Math.round(order.totalBill || 0)}`, lineWidth));
    push(ESC, 0x45, 0x00);
    text(twoColLine('Paid', `Rs.${Math.round(order.advancePayment || 0)}`, lineWidth));
    push(ESC, 0x45, 0x01);
    text(twoColLine('Balance Due', `Rs.${Math.round(order.remainingPayment || 0)}`, lineWidth));
    push(ESC, 0x45, 0x00);
    text(sep);
  } else {
    const totalQty = (order.items || []).reduce((s, i) => s + (i.unit === 'kg' ? (i.breakdown || []).reduce((n, b) => n + b.qty, 0) || 1 : Number(i.quantity) || 1), 0);
    push(ESC, 0x45, 0x01);
    text(twoColLine('Total Pieces', String(totalQty), lineWidth));
    push(ESC, 0x45, 0x00);
    text(sep);
  }

  push(ESC, 0x61, 0x01);
  text('Thank you for choosing Express Laundry!\n');
  push(ESC, 0x64, 3);
  push(GS, 0x56, 0x42, 0x00);
  return new Uint8Array(chunks);
}

export async function printRawBytesViaSerial(bytes, { baudRate = 9600, forceSelectPort = false } = {}) {
  if (!isWebSerialSupported()) {
    throw new Error('Web Serial is not supported in this browser. Use Google Chrome or Microsoft Edge.');
  }

  let port = forceSelectPort ? null : rememberedSerialPort;
  if (!port && !forceSelectPort) {
    const existing = await navigator.serial.getPorts();
    if (existing.length === 1) port = existing[0];
  }
  if (!port) {
    port = await navigator.serial.requestPort();
  }
  rememberedSerialPort = port;

  if (!port.readable && !port.writable) {
    await port.open({ baudRate: Number(baudRate) || 9600 });
  }
  const writer = port.writable.getWriter();
  try {
    const chunkSize = 256;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      await writer.write(bytes.slice(offset, offset + chunkSize));
      await new Promise((r) => setTimeout(r, 25));
    }
  } finally {
    writer.releaseLock();
    await new Promise((r) => setTimeout(r, 450));
    await port.close().catch(() => {});
  }
}
