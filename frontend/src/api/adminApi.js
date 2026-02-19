import api from './axiosInstance';

export const getAlerts    = (params) => api.get('/alerts', { params });
export const markRead     = (id)     => api.patch(`/alerts/${id}/read`);
export const markAllRead  = ()       => api.patch('/alerts/read-all');
export const deleteAlert  = (id)     => api.delete(`/alerts/${id}`);

// Admin: sync triggers
export const syncAll       = () => api.post('/sync/all');
export const syncProducts  = () => api.post('/sync/products');
export const syncOrders    = () => api.post('/sync/orders');

// Admin: tag runs
export const runTagging = () => api.post('/tags/run');

// Admin: all orders
export const getAllOrders = (p) => api.get('/orders', { params: p });

// Analytics
export const getDashboardAnalytics = () => api.get('/analytics/dashboard');
