const dns = require('dns');
const mongoose = require('mongoose');

let memoryServerInstance = null;

function maskMongoUri(uri) {
  return String(uri).replace(/\/\/([^:]+):([^@]+)@/, '//***:***@');
}

function ensurePublicDnsForSrv(uri) {
  if (!uri.startsWith('mongodb+srv://')) return;
  const servers = dns.getServers();
  const onlyLoopback =
    servers.length === 0 || servers.every((s) => s === '127.0.0.1' || s === '::1');
  if (onlyLoopback) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }
}

async function connectDatabase() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/freshpress_laundry';
  const useFallback = process.env.USE_MEMORY_DB_FALLBACK !== 'false';
  const isRemoteSrv = uri.startsWith('mongodb+srv://');
  const isLocalUri = uri.includes('127.0.0.1') || uri.includes('localhost');

  ensurePublicDnsForSrv(uri);

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: isRemoteSrv ? 10000 : 3000,
    });
    console.log(`[DB] Connected to MongoDB at ${maskMongoUri(uri)}`);
    return { mode: 'mongodb', uri: maskMongoUri(uri) };
  } catch (err) {
    // Retry once with public DNS if SRV lookup was refused by system DNS
    if (isRemoteSrv && (err.code === 'ECONNREFUSED' || String(err.message).includes('querySrv'))) {
      console.warn('[DB] System DNS refused SRV lookup; retrying with public DNS (8.8.8.8, 1.1.1.1)...');
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 10000,
      });
      console.log(`[DB] Connected to MongoDB at ${maskMongoUri(uri)}`);
      return { mode: 'mongodb', uri: maskMongoUri(uri) };
    }

    if (!useFallback || !isLocalUri || process.env.NODE_ENV === 'production') {
      console.error('[DB] Failed to connect to MongoDB:', err.message);
      throw err;
    }

    console.warn(`[DB] Local MongoDB unavailable (${err.message}). Starting in-memory MongoDB server for development...`);
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServerInstance = await MongoMemoryServer.create();
    const memUri = memoryServerInstance.getUri();
    await mongoose.connect(memUri);
    console.log(`[DB] Connected to in-memory MongoDB at ${memUri}`);
    return { mode: 'memory', uri: memUri };
  }
}

async function disconnectDatabase() {
  await mongoose.disconnect();
  if (memoryServerInstance) {
    await memoryServerInstance.stop();
    memoryServerInstance = null;
  }
}

module.exports = {
  connectDatabase,
  disconnectDatabase,
};
