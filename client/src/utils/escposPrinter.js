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
  { showPayment = true, lineWidth = 32, feedLines = 3 } = {}
) {
  const chunks = [];
  const push = (...bytes) => chunks.push(...bytes);
  const text = (s) => chunks.push(...encodeAscii(s));

  // Initialize & set compact line spacing
  push(ESC, 0x40);
  push(ESC, 0x61, 0x00);
  push(ESC, 0x33, 24);

  // Line 1: Shop + Order ID + Tag counter (Bold)
  push(ESC, 0x45, 0x01);
  text(
    twoColLine(
      `${SHOP_CONFIG.shortName} ${order.orderId}`,
      `TAG ${tag.globalIndex}/${tag.globalTotal}`,
      lineWidth
    )
  );
  push(ESC, 0x45, 0x00);

  // Line 2: Customer Name & Mobile
  text(`${String(order.customerName || '').slice(0, 18)} | ${order.customerMobile || ''}\n`);

  // Line 3: Garment Name + Piece index (Bold)
  const garmentTitle = tag.isGroupedLine
    ? `${tag.pieceTotal}x ${tag.itemName}`
    : `${tag.itemName} (${tag.pieceIndex}/${tag.pieceTotal})`;
  push(ESC, 0x45, 0x01);
  text(`${garmentTitle.slice(0, lineWidth)}\n`);
  push(ESC, 0x45, 0x00);

  // Line 4: Service Type + Category
  text(twoColLine(tag.serviceType.toUpperCase(), tag.category, lineWidth));

  // Line 5: Dates & Payment
  const inDate = formatDate(order.receivedDate).slice(0, 6);
  const dueDate = formatDate(order.expectedDeliveryDate).slice(0, 6);
  const payText = showPayment
    ? Number(order.remainingPayment) > 0
      ? `DUE Rs.${Math.round(order.remainingPayment)}`
      : 'PAID'
    : '';
  text(twoColLine(`In:${inDate} Due:${dueDate}`, payText, lineWidth));

  // Optional short care note
  const note = tag.notes || order.specialInstructions;
  if (note) {
    text(`* ${String(note).slice(0, lineWidth - 2)}\n`);
  }

  // Cut / Tear line + feed enough to clear tear blade cleanly
  text(`${'-'.repeat(lineWidth)}\n`);
  push(ESC, 0x64, Math.max(1, feedLines));
  push(ESC, 0x32);
  push(GS, 0x56, 0x42, 0x00);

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
    showPayment = true,
    lineWidth = 32,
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
        lineWidth,
        feedLines: delaySeconds > 0 ? 3 : i === tags.length - 1 ? 3 : 2,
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

export async function printTagsSequentiallyViaBle(
  order,
  tags,
  {
    delaySeconds = 10,
    showPayment = true,
    lineWidth = 32,
    onProgress,
    controller,
  } = {}
) {
  if (!isWebBluetoothSupported()) {
    throw new Error('Web Bluetooth is not supported in this browser.');
  }

  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: BLE_PRINTER_SERVICES,
  });

  const server = await device.gatt.connect();
  let printedCount = 0;

  try {
    let writeChar = null;
    const services = await server.getPrimaryServices();
    for (const service of services) {
      const chars = await service.getCharacteristics();
      for (const ch of chars) {
        if (ch.properties.writeWithoutResponse || ch.properties.write) {
          writeChar = ch;
          break;
        }
      }
      if (writeChar) break;
    }

    if (!writeChar) {
      throw new Error(
        'No writable GATT print characteristic found on this Bluetooth printer. Use Print Bluetooth/COM instead.'
      );
    }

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
        lineWidth,
        feedLines: delaySeconds > 0 ? 3 : i === tags.length - 1 ? 3 : 2,
      });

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
    const title = `${item.quantity}x ${item.name}`;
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
    push(ESC, 0x45, 0x01);
    text(twoColLine('Grand Total', `Rs.${Math.round(order.totalBill || 0)}`, lineWidth));
    push(ESC, 0x45, 0x00);
    text(twoColLine('Paid', `Rs.${Math.round(order.advancePayment || 0)}`, lineWidth));
    push(ESC, 0x45, 0x01);
    text(twoColLine('Balance Due', `Rs.${Math.round(order.remainingPayment || 0)}`, lineWidth));
    push(ESC, 0x45, 0x00);
    text(sep);
  } else {
    const totalQty = (order.items || []).reduce((s, i) => s + (Number(i.quantity) || 1), 0);
    push(ESC, 0x45, 0x01);
    text(twoColLine('Total Pieces', String(totalQty), lineWidth));
    push(ESC, 0x45, 0x00);
    text(sep);
  }

  push(ESC, 0x61, 0x01);
  text('Thank you for choosing Xpress Hisar!\n');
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
