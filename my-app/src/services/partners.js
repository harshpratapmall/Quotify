import { apiRequest, request, requestJson } from './apiClient';

export const connectPartner = (connectRequest) => apiRequest('POST', '/api/v1/auth/partner/connect', { request: connectRequest });

export const fetchPartnerLinks = () => requestJson('/api/v1/auth/partner/links');

export const disconnectPartner = (id) => request(`/api/v1/auth/partner/links/${encodeURIComponent(id)}`, { method: 'DELETE' });
