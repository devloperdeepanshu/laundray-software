import axios from 'axios';

const API_URL_STORAGE_KEY = 'freshpress_api_base_url';
const TOKEN_STORAGE_KEY = 'freshpress_admin_token';

export function getApiBaseUrl() {
  try {
    const saved = window.localStorage.getItem(API_URL_STORAGE_KEY);
    if (saved && saved.trim()) {
      return saved.trim().replace(/\/+$/, '');
    }
  } catch (e) {
    // Ignore storage errors in restricted WebViews
  }
  return (process.env.REACT_APP_API_URL || 'https://laundray-software.onrender.com').replace(/\/+$/, '');
}

export function setApiBaseUrl(url) {
  try {
    if (!url || !url.trim()) {
      window.localStorage.removeItem(API_URL_STORAGE_KEY);
    } else {
      window.localStorage.setItem(API_URL_STORAGE_KEY, url.trim().replace(/\/+$/, ''));
    }
    api.defaults.baseURL = `${getApiBaseUrl()}/api`;
  } catch (e) {
    // Ignore storage errors
  }
}

export function getStoredToken() {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch (e) {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch (e) {
    // Ignore storage errors
  }
}

const api = axios.create({
  baseURL: `${getApiBaseUrl()}/api`,
  timeout: 45000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  config.baseURL = `${getApiBaseUrl()}/api`;
  const token = getStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error.response?.data?.message ||
      error.message ||
      'Network error. Please check your connection.';
    return Promise.reject(new Error(message));
  }
);

export const authApi = {
  login: (credentials) => api.post('/auth/login', credentials).then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
  updateProfile: (payload) => api.put('/auth/profile', payload).then((r) => r.data),
  listStaff: () => api.get('/auth/staff').then((r) => r.data),
  addStaff: (payload) => api.post('/auth/staff', payload).then((r) => r.data),
};

export const dashboardApi = {
  getOverview: () => api.get('/dashboard/overview').then((r) => r.data),
};

export const customersApi = {
  list: (params) => api.get('/customers', { params }).then((r) => r.data),
  create: (payload) => api.post('/customers', payload).then((r) => r.data),
  getById: (id) => api.get(`/customers/${id}`).then((r) => r.data),
  update: (id, payload) => api.put(`/customers/${id}`, payload).then((r) => r.data),
};

export const ordersApi = {
  list: (params) => api.get('/orders', { params }).then((r) => r.data),
  create: (payload) => api.post('/orders', payload).then((r) => r.data),
  getById: (id) => api.get(`/orders/${id}`).then((r) => r.data),
  update: (id, payload) => api.put(`/orders/${id}`, payload).then((r) => r.data),
  updateItemStatus: (orderId, itemId, payload) =>
    api.patch(`/orders/${orderId}/items/${itemId}/status`, payload).then((r) => r.data),
  bulkUpdateItems: (orderId, status) =>
    api.patch(`/orders/${orderId}/items/bulk-status`, { status }).then((r) => r.data),
  updateOrderStatus: (orderId, payload) =>
    api.patch(`/orders/${orderId}/status`, payload).then((r) => r.data),
  recordPayment: (orderId, payload) =>
    api.post(`/orders/${orderId}/payments`, payload).then((r) => r.data),
  notifyWhatsApp: (orderId, payload = {}) =>
    api.post(`/orders/${orderId}/notify-whatsapp`, payload).then((r) => r.data),
};

export const garmentsApi = {
  list: () => api.get('/garments').then((r) => r.data),
  bulkSave: (items) => api.post('/garments/bulk', { items }).then((r) => r.data),
  update: (id, payload) => api.put(`/garments/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/garments/${id}`).then((r) => r.data),
};

export const settingsApi = {
  get: () => api.get('/settings').then((r) => r.data),
  update: (payload) => api.put('/settings', payload).then((r) => r.data),
  getWhatsAppStatus: () => api.get('/settings/whatsapp/status').then((r) => r.data),
  connectWhatsApp: (forceNew = false, phoneNumber = '') =>
    api.post('/settings/whatsapp/connect', { forceNew, phoneNumber }).then((r) => r.data),
  disconnectWhatsApp: () => api.post('/settings/whatsapp/disconnect').then((r) => r.data),
};

export const agentApi = {
  sendPrompt: (prompt, context = null) =>
    api.post('/agent/prompt', { prompt, context }).then((r) => r.data),
};

export const portalApi = {
  getCatalog: () => api.get('/portal/catalog').then((r) => r.data),
  trackOrder: (orderId) =>
    api.get(`/portal/track/${encodeURIComponent(orderId)}`).then((r) => r.data),
  lookupByMobile: (mobile) =>
    api.get('/portal/lookup', { params: { mobile } }).then((r) => r.data),
};

export default api;
