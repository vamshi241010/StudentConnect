import { useCallback, useEffect, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { CheckCircle2, X } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { FOOTER_COPY } from '../types';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { RightPanel } from './RightPanel';
import { UrgentIncomingModal } from './UrgentIncomingModal';
import { registerCoordinatorAudioUnlock } from '../utils/urgentSound';

export function AppLayout() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [collapsed, setCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [rightPanelOpen, setRightPanelOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [incomingAlert, setIncomingAlert] = useState(null);
    const [waveSeconds, setWaveSeconds] = useState(10);
    const [toast, setToast] = useState(null);

    const fetchNotifications = useCallback(async () => {
        if (!user || user.mustChangePassword)
            return;
        try {
            const res = await api.get('/notifications');
            setNotifications(res.data.notifications || []);
            setUnreadCount(res.data.unreadCount || 0);
        }
        catch {
            // resilient polling
        }
    }, [user]);

    const fetchIncomingUrgent = useCallback(async () => {
        if (!user || user.mustChangePassword || user.role !== 'coordinator') {
            setIncomingAlert(null);
            return;
        }
        try {
            const res = await api.get('/urgent/incoming');
            const alerts = res.data.alerts || [];
            setWaveSeconds(res.data.waveSeconds || 10);
            setIncomingAlert(alerts[0] || null);
        }
        catch {
            // ignore transient errors
        }
    }, [user]);

    useEffect(() => {
        fetchNotifications();
        const timer = setInterval(fetchNotifications, 10000);
        return () => clearInterval(timer);
    }, [fetchNotifications]);

    useEffect(() => {
        fetchIncomingUrgent();
        const timer = setInterval(fetchIncomingUrgent, 3000);
        return () => clearInterval(timer);
    }, [fetchIncomingUrgent]);

    
    useEffect(() => {
        if (!user || user.role !== 'coordinator')
            return;
        return registerCoordinatorAudioUnlock();
    }, [user]);
    
    useEffect(() => {
        setToast(null);
    }, [user?.id]);

    useEffect(() => {
        if (!toast || toast.credentials)
            return;
        const timer = setTimeout(() => setToast(null), 10000);
        return () => clearTimeout(timer);
    }, [toast]);

    const handleMarkRead = async (id) => {
        await api.patch(`/notifications/${id}/read`);
        fetchNotifications();
    };
    const handleMarkAllRead = async () => {
        await api.patch('/notifications/all/read');
        fetchNotifications();
    };
    const handleAcceptUrgent = async (id) => {
        try {
            await api.post(`/urgent/${id}/accept`);
            setIncomingAlert(null);
            await fetchNotifications();
            navigate('/?tab=my-cases');
        }
        catch (err) {
            const msg = err?.response?.data?.error || 'Another coordinator already accepted this alert.';
            setToast({ title: 'Alert Update', body: msg });
            setIncomingAlert(null);
        }
    };
    const handlePassUrgent = async (id) => {
        await api.post(`/urgent/${id}/pass`);
        setIncomingAlert(null);
        await fetchIncomingUrgent();
    };

    return (<div className="min-h-screen bg-[#ebebec] dark:bg-[#181a1e] text-[#1c2220] dark:text-[#eef1ef] p-3 sm:p-4 transition-colors">
      <div className="max-w-[1600px] mx-auto flex gap-4 items-stretch">
        <Sidebar collapsed={collapsed} onToggleCollapse={() => setCollapsed((v) => !v)} mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)}/>

        <main className="flex-1 min-w-0 flex flex-col">
          <TopBar searchQuery={searchQuery} onSearchChange={setSearchQuery} unreadCount={unreadCount} onToggleMobileNav={() => setMobileOpen(true)} onToggleRightPanel={() => setRightPanelOpen((v) => !v)}/>

          <div className="flex-1 min-w-0">
            <Outlet context={{
            searchQuery,
            refreshShellData: fetchNotifications,
            showToast: setToast,
        }}/>
          </div>

          <footer className="mt-8 pt-3 border-t border-black/8 dark:border-white/8 text-[11px] text-[#646b68] dark:text-[#9ea7a2] text-center sm:text-left">
            {FOOTER_COPY}
          </footer>
        </main>

        <RightPanel open={rightPanelOpen} onClose={() => setRightPanelOpen(false)} notifications={notifications} onMarkRead={handleMarkRead} onMarkAllRead={handleMarkAllRead}/>
      </div>

      <UrgentIncomingModal alert={incomingAlert} waveSeconds={waveSeconds} onAccept={handleAcceptUrgent} onPass={handlePassUrgent}/>

      {toast && (<div role="status" className="fixed bottom-5 right-5 z-[90] max-w-sm w-[calc(100%-2.5rem)] neu-card p-4 border border-[#2f5240]/30 space-y-2 shadow-xl">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#2f5240] dark:text-emerald-400 shrink-0"/>
              <p className="text-xs font-bold text-[#1c2220] dark:text-white">{toast.title}</p>
            </div>
            <button type="button" aria-label="Dismiss toast" onClick={() => setToast(null)} className="text-[#646b68] hover:text-[#1c2220] dark:hover:text-white cursor-pointer">
              <X className="w-4 h-4"/>
            </button>
          </div>
          <p className="text-xs text-[#4a524e] dark:text-slate-300">{toast.body}</p>
          {toast.credentials && (<div className="neu-inset rounded-xl p-2.5 text-[11px] font-mono-num space-y-0.5">
              <p>ID: <strong>{toast.credentials.userId}</strong></p>
              <p>Temp Password: <strong>{toast.credentials.temporaryPassword}</strong></p>
              <p>Email: {toast.credentials.email}</p>
            </div>)}
        </div>)}
    </div>);
}
