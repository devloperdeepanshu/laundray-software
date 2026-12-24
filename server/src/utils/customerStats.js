const Customer = require('../models/Customer');
const Order = require('../models/Order');

async function syncCustomerStats(customerId) {
  const orders = await Order.find({
    customer: customerId,
    status: { $ne: 'Cancelled' },
  }).sort({ receivedDate: -1 });

  const totalOrders = orders.length;
  let totalSpent = 0;
  const customer = await Customer.findById(customerId).select('openingBalance').lean();
  let pendingBalance = Number(customer?.openingBalance) || 0;

  for (const order of orders) {
    totalSpent += Number(order.totalBill) || 0;
    pendingBalance += Number(order.remainingPayment) || 0;
  }

  const lastOrderAt = orders.length > 0 ? orders[0].receivedDate : null;

  await Customer.findByIdAndUpdate(customerId, {
    totalOrders,
    totalSpent: Math.round(totalSpent * 100) / 100,
    pendingBalance: Math.round(pendingBalance * 100) / 100,
    lastOrderAt,
  });
}

function normalizeMobile(mobile) {
  return String(mobile || '').replace(/\s+/g, '').trim();
}

module.exports = {
  syncCustomerStats,
  normalizeMobile,
};
