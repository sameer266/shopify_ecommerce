import api from './axiosInstance';

// POST /api/checkout
export const placeOrder = (payload) => api.post('/checkout', payload);
