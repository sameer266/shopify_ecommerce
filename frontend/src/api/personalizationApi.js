import api from './axiosInstance';

export const getRecommendations      = () => api.get('/personalization/recommendations');
export const getGuestRecommendations = () => api.get('/personalization/recommendations/guest');
export const getPersonalizedOffer    = () => api.get('/personalization/offer');
