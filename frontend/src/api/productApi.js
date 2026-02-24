
import api from './axiosInstance';

export const getAllProducts     = (params) => api.get('/products/all', { params });
export const setThreshold      = (id, threshold) => api.patch(`/products/${id}/threshold`, { threshold });
export const setGlobalThreshold = (threshold) => api.patch('/products/global-threshold', { threshold });
export const setVisibility     = (id, isVisible) => api.patch(`/products/${id}/visibility`, { isVisible });
