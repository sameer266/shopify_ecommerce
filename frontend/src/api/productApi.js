/**
 * productApi.js — Backend product endpoints (ADMIN ONLY)
 *
 * Public product data comes from Shopify Storefront API (see shopifyApi.js).
 * These endpoints are only used by the Admin Dashboard.
 */
import api from './axiosInstance';

// Admin: all products including hidden ones (for dashboard inventory view)
export const getAllProducts  = (params) => api.get('/products/all', { params });

// Admin: set low-stock threshold for a product
export const setThreshold   = (id, threshold) => api.patch(`/products/${id}/threshold`, { threshold });

// Admin: manually show/hide a product
export const setVisibility  = (id, isVisible) => api.patch(`/products/${id}/visibility`, { isVisible });
