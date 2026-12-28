/*
 * Wipes demo/test business data: customers, orders and their activity logs.
 * KEEPS: admins, shop settings, WhatsApp session (and everything else).
 *
 * Usage (from /server, with the production URI):
 *   MONGODB_URI="mongodb+srv://..." node scripts/wipe-data.js              # dry run (counts only)
 *   MONGODB_URI="mongodb+srv://..." node scripts/wipe-data.js --confirm    # actually deletes
 *   add --reset-counter to also restart order numbering
 *
 * Take a backup first (Atlas snapshot or mongodump): deletion cannot be undone.
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Customer = require('../src/models/Customer');
const Order = require('../src/models/Order');
const ActivityLog = require('../src/models/ActivityLog');
const { Counter } = require('../src/models/Counter');

const confirm = process.argv.includes('--confirm');
const resetCounter = process.argv.includes('--reset-counter');

(async () => {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI is not set. Refusing to run.');
    process.exit(1);
  }
  await mongoose.connect(uri);
  console.log(`Connected to database: ${mongoose.connection.name}`);

  const counts = {
    customers: await Customer.countDocuments(),
    orders: await Order.countDocuments(),
    activityLogs: await ActivityLog.countDocuments(),
  };
  console.log('Will delete:', counts, resetCounter ? '+ order counter reset' : '');

  if (!confirm) {
    console.log('Dry run only. Re-run with --confirm to delete.');
  } else {
    await Promise.all([
      Customer.deleteMany({}),
      Order.deleteMany({}),
      ActivityLog.deleteMany({}),
      resetCounter ? Counter.deleteMany({}) : Promise.resolve(),
    ]);
    console.log('Done. Admins, settings and WhatsApp session were not touched.');
  }
  await mongoose.disconnect();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
