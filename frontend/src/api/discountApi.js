import api from './axiosInstance';

export const getActiveDiscounts  = ()                    => api.get('/discounts/active');
export const getUserDiscounts    = ()                    => api.get('/discounts/user');
export const getProductDiscounts = (productId)           => api.get(`/discounts/product/${productId}`);
export const validateDiscount    = (code, productId)     => api.post('/discounts/validate', { code, productId });
export const removeDiscount      = (code)                => api.delete('/discounts/remove', { data: { code } });
