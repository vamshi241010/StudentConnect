import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, TOKEN_STORAGE_KEY } from '../api/client';
const AuthContext = createContext(null);
export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [demoMode, setDemoMode] = useState(true);
    const [demoAccounts, setDemoAccounts] = useState([]);
    const [loading, setLoading] = useState(true);
    const loadDemoAccounts = useCallback(async () => {
        try {
            const res = await api.get('/auth/demo-accounts');
            setDemoMode(Boolean(res.data.demoMode));
            setDemoAccounts(res.data.accounts || []);
        }
        catch {
            // ignore if offline
        }
    }, []);
    const refreshUser = useCallback(async () => {
        const token = localStorage.getItem(TOKEN_STORAGE_KEY);
        if (!token) {
            setUser(null);
            setLoading(false);
            return;
        }
        try {
            const res = await api.get('/auth/me');
            setUser(res.data.user);
            setDemoMode(Boolean(res.data.demoMode));
        }
        catch {
            localStorage.removeItem(TOKEN_STORAGE_KEY);
            setUser(null);
        }
        finally {
            setLoading(false);
        }
    }, []);
    useEffect(() => {
        loadDemoAccounts();
        refreshUser();
    }, [loadDemoAccounts, refreshUser]);
    const login = async (input) => {
        const res = await api.post('/auth/login', input);
        localStorage.setItem(TOKEN_STORAGE_KEY, res.data.token);
        setUser(res.data.user);
        setDemoMode(Boolean(res.data.demoMode));
        loadDemoAccounts();
        return res.data.user;
    };
    const changePassword = async (currentPassword, newPassword) => {
        const res = await api.post('/auth/change-password', { currentPassword, newPassword });
        localStorage.setItem(TOKEN_STORAGE_KEY, res.data.token);
        setUser(res.data.user);
        loadDemoAccounts();
        return res.data.user;
    };
    const switchDemoAccount = async (id) => {
        const res = await api.post('/auth/demo-switch', { id });
        localStorage.setItem(TOKEN_STORAGE_KEY, res.data.token);
        setUser(res.data.user);
    };
    const logout = () => {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        setUser(null);
    };
    return (<AuthContext.Provider value={{
            user,
            demoMode,
            demoAccounts,
            loading,
            login,
            changePassword,
            switchDemoAccount,
            refreshUser,
            logout,
        }}>
      {children}
    </AuthContext.Provider>);
}
export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx)
        throw new Error('useAuth must be used inside AuthProvider');
    return ctx;
}
