import axios from 'axios';
export const TOKEN_STORAGE_KEY = 'studentconnect_jwt';
export const api = axios.create({
    baseURL: '/api',
    timeout: 15000,
});
api.interceptors.request.use((config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});
