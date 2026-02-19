import api from './axiosInstance';

export const getMyOrders    = ()    => api.get('/orders/my');
export const getAllOrders    = (p)   => api.get('/orders', { params: p });
export const getOrderById   = (id)  => api.get(`/orders/${id}`);
