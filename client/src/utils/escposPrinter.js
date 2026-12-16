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

export function buildMatchboxTagsEscPos(order, tags, { showPayment = true, lineWidth = 32 } = {}) {
  const chunks = [];
  const push = (...bytes) => chunks.push(...bytes);
  const text = (s) => chunks.push(...encodeAscii(s));

  // Initialize printer
  push(ESC, 0x40);

  for (let idx = 0; idx < tags.length; idx += 1) {
    const tag = tags[idx];

    // Align left, compact line spacing
    push(ESC, 0x61, 0x00);
    push(ESC, 0x33, 24); // Tighter line spacing (~3mm/line) so tag stays matchbox height

    // Line 1: Shop + Order ID + Tag counter (Bold)
    push(ESC, 0x45, 0x01); // Bold ON
    text(twoColLine(`${SHOP_CONFIG.shortName} ${order.orderId}`, `TAG ${tag.globalIndex}/${tag.globalTotal}`, lineWidth));
    push(ESC, 0x45, 0x00); // Bold OFF

    // Line 2: Customer Name & Mobile
    text(`${String(order.customerName || '').slice(0, 18)} | ${order.customerMobile || ''}\n`);

    // Line 3: Garment Name + Piece index (Bold + slightly taller)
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

    // Cut / Tear separator
    text(`${'-'.repeat(lineWidth)}\n`);
    // Small feed so next tag starts cleanly
    push(ESC, 0x64, idx === tags.length - 1 ? 3 : 1);
  }

  // Reset line spacing & partial cut if supported
  push(ESC, 0x32);
  push(GS, 0x56, 0x42, 0x00);

  return new Uint8Array(chunks);
}

let rememberedSerialPort = null;

export function isWebSerialSupported() {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

export function isWebBluetoothSupported() {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

export async function printEscPosViaWebSerial(bytes, { baudRate = 9600, forceSelectPort = false } = {}) {
  if (!isWebSerialSupported()) {
    throw new Error('Web Serial is not supported in this browser. Please use Google Chrome or Microsoft Edge on desktop.');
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
  try {
    const chunkSize = 256;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      const slice = bytes.slice(offset, offset + chunkSize);
      await writer.write(slice);
      await new Promise((r) => setTimeout(r, 25));
    }
  } finally {
    writer.releaseLock();
    // Wait briefly so Bluetooth RFCOMM buffer drains before closing
    await new Promise((r) => setTimeout(r, 450));
    await port.close().catch(() => {});
  }
}

const BLE_PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
];

export async function printEscPosViaWebBluetooth(bytes) {
  if (!isWebBluetoothSupported()) {
    throw new Error('Web Bluetooth is not supported in this browser.');
  }

  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: BLE_PRINTER_SERVICES,
  });

  const server = await device.gatt.connect();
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
      throw new Error('No writable GATT print characteristic found on this Bluetooth printer. Use Bluetooth Serial (COM Port) instead.');
    }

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
  } finally {
    await new Promise((r) => setTimeout(r, 300));
    device.gatt.disconnect();
  }
}
