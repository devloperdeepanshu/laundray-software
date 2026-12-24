let ioInstance = null;

function setIO(io) {
  ioInstance = io;
}

function getIO() {
  return ioInstance;
}

function emitOrderUpdate(order, eventType = 'order:updated') {
  if (!ioInstance || !order) return;

  // Photos stay out of live events, which also reach the customer portal
  const { photos, ...safeOrder } = order;

  const payload = {
    eventType,
    orderId: order.orderId,
    status: order.status,
    paymentStatus: order.paymentStatus,
    remainingPayment: order.remainingPayment,
    customerMobile: order.customerMobile,
    order: safeOrder,
    timestamp: new Date().toISOString(),
  };

  // Notify admin dashboard listeners
  ioInstance.to('admin').emit(eventType, payload);
  ioInstance.to('admin').emit('dashboard:refresh', { reason: eventType, orderId: order.orderId });

  // Notify customer tracking rooms for this specific order and customer mobile
  ioInstance.to(`order:${order.orderId}`).emit('order:updated', payload);
  if (order.customerMobile) {
    ioInstance.to(`mobile:${order.customerMobile}`).emit('order:updated', payload);
  }
}

function emitDashboardRefresh(reason = 'activity') {
  if (!ioInstance) return;
  ioInstance.to('admin').emit('dashboard:refresh', {
    reason,
    timestamp: new Date().toISOString(),
  });
}

module.exports = {
  setIO,
  getIO,
  emitOrderUpdate,
  emitDashboardRefresh,
};
