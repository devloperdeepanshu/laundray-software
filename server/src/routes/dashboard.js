const express = require('express');
const Customer = require('../models/Customer');
const Order = require('../models/Order');
const ActivityLog = require('../models/ActivityLog');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/dashboard/overview
router.get('/overview', requireAuth, async (req, res, next) => {
  try {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const sevenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);

    const [
      totalCustomers,
      allNonCancelledOrders,
      recentOrders,
      recentActivity,
    ] = await Promise.all([
      Customer.countDocuments(),
      Order.find({ status: { $ne: 'Cancelled' } }).select('-photos').lean(),
      Order.find().select('-photos').sort({ createdAt: -1 }).limit(8).lean(),
      ActivityLog.find().sort({ createdAt: -1 }).limit(12).lean(),
    ]);

    let totalOrders = allNonCancelledOrders.length;
    let newOrdersToday = 0;
    let ordersInProgress = 0;
    let readyForPickup = 0;
    let deliveredOrders = 0;
    let pendingPaymentAmount = 0;
    let pendingPaymentCount = 0;
    let todaysRevenue = 0;
    let monthlyRevenue = 0;
    let totalItemsCount = 0;
    let itemsReadyCount = 0;

    const statusCounts = {
      Received: 0,
      'In Progress': 0,
      'Partially Ready': 0,
      'Ready for Pickup': 0,
      Delivered: 0,
    };

    const serviceCounts = {};
    const dailyRevenueMap = {};

    // Initialize last 7 days map
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      dailyRevenueMap[key] = {
        date: key,
        label: d.toLocaleDateString('en-US', { weekday: 'short' }),
        revenue: 0,
        orders: 0,
      };
    }

    for (const order of allNonCancelledOrders) {
      const receivedAt = new Date(order.receivedDate || order.createdAt);
      const bill = Number(order.totalBill) || 0;
      const remaining = Number(order.remainingPayment) || 0;

      if (receivedAt >= startOfToday) {
        newOrdersToday += 1;
        todaysRevenue += bill;
      }
      if (receivedAt >= startOfMonth) {
        monthlyRevenue += bill;
      }

      if (statusCounts[order.status] !== undefined) {
        statusCounts[order.status] += 1;
      }

      if (['Received', 'In Progress', 'Partially Ready'].includes(order.status)) {
        ordersInProgress += 1;
      }
      if (order.status === 'Ready for Pickup') {
        readyForPickup += 1;
      }
      if (order.status === 'Delivered') {
        deliveredOrders += 1;
      }

      if (remaining > 0) {
        pendingPaymentAmount += remaining;
        pendingPaymentCount += 1;
      }

      if (receivedAt >= sevenDaysAgo) {
        const dayKey = receivedAt.toISOString().slice(0, 10);
        if (dailyRevenueMap[dayKey]) {
          dailyRevenueMap[dayKey].revenue += bill;
          dailyRevenueMap[dayKey].orders += 1;
        }
      }

      for (const item of order.items || []) {
        const qty = Number(item.quantity) || 1;
        totalItemsCount += qty;
        if (item.status === 'Ready' || item.status === 'Delivered') {
          itemsReadyCount += qty;
        }
        serviceCounts[item.serviceType] = (serviceCounts[item.serviceType] || 0) + qty;
      }
    }

    const revenueTrend = Object.values(dailyRevenueMap).map((d) => ({
      ...d,
      revenue: Math.round(d.revenue * 100) / 100,
    }));

    const serviceBreakdown = Object.entries(serviceCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const statusBreakdown = Object.entries(statusCounts).map(([status, count]) => ({
      status,
      count,
    }));

    res.json({
      stats: {
        totalCustomers,
        totalOrders,
        newOrdersToday,
        ordersInProgress,
        readyForPickup,
        deliveredOrders,
        pendingPayments: Math.round(pendingPaymentAmount * 100) / 100,
        pendingPaymentCount,
        todaysRevenue: Math.round(todaysRevenue * 100) / 100,
        monthlyRevenue: Math.round(monthlyRevenue * 100) / 100,
        totalItemsCount,
        itemsReadyCount,
      },
      charts: {
        revenueTrend,
        statusBreakdown,
        serviceBreakdown,
      },
      recentOrders,
      recentActivity,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
