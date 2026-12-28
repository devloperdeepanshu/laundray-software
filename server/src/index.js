require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const { createApp } = require('./app');
const { connectDatabase } = require('./config/db');
const { setIO } = require('./utils/realtime');
const { seedIfEmpty } = require('./seed/seedData');
const ShopSettings = require('./models/ShopSettings');

// The shop is now called "Express": fix the name already saved in settings (runs harmlessly every start)
async function renameXpressToExpress() {
  const settings = await ShopSettings.getSettings();
  if (/\bxpress\b/i.test(settings.shopName || '')) {
    settings.shopName = settings.shopName.replace(/\bxpress\b/gi, (m) => (m === m.toUpperCase() ? 'EXPRESS' : 'Express'));
    await settings.save();
  }
}
const { autoRestoreWhatsAppIfLinked } = require('./utils/whatsappClient');

const PORT = process.env.PORT || 5000;

async function startServer() {
  await connectDatabase();
  await seedIfEmpty();
  await renameXpressToExpress();

  const app = createApp();
  const server = http.createServer(app);

  const io = new Server(server, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    },
  });

  setIO(io);

  io.on('connection', (socket) => {
    socket.on('join:admin', () => {
      socket.join('admin');
    });

    socket.on('join:order', (orderId) => {
      if (orderId) {
        socket.join(`order:${String(orderId).trim().toUpperCase()}`);
      }
    });

    socket.on('leave:order', (orderId) => {
      if (orderId) {
        socket.leave(`order:${String(orderId).trim().toUpperCase()}`);
      }
    });

    socket.on('join:mobile', (mobile) => {
      if (mobile) {
        socket.join(`mobile:${String(mobile).replace(/\s+/g, '').trim()}`);
      }
    });
  });

  server.listen(PORT, () => {
    console.log(`[Server] FreshPress API running on http://localhost:${PORT}`);
    autoRestoreWhatsAppIfLinked();
  });
}

startServer().catch((err) => {
  console.error('[Startup Error]', err);
  process.exit(1);
});
