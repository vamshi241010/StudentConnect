import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
    AlertTriangle,
    ArrowRightLeft,
    Award,
    Bell,
    CheckCircle2,
    Pencil,
    PhoneCall,
    RefreshCw,
    Send,
    ShieldAlert,
    Trash2,
    UserPlus,
    Users,
    X,
    XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { StatCard } from '../components/StatCard';
import { BarChartCard, ColorBarList, DonutCard, LineChartCard } from '../components/DashboardCharts';
import { ProfilePasswordCard } from '../components/SharedTicketViews';
import { AdminAuditLogTab, AdminImpactTab, AdminSettingsTab } from '../components/AdminExtraTabs';
import { WELLBEING_CATEGORIES } from '../types';

export function AdminWorkspacePage() {
    const { user } = useAuth();
    const { searchQuery, refreshShellData, showToast } = useOutletContext();
    const [searchParams, setSearchParams] = useSearchParams();
    const tabParam = searchParams.get('tab') || 'overview';
    const activeTab = [
        'overview',
        'honour-approvals',
        'departments',
        'coordinators',
        'urgent-alerts',
        'impact',
        'notifications',
        'settings',
        'audit-log',
        'profile',
    ].includes(tabParam)
        ? tabParam
        : 'overview';

    const setTab = (t) => {
        const next = new URLSearchParams();
        if (t !== 'overview')
            next.set('tab', t);
        setSearchParams(next);
    };

    const [overview, setOverview] = useState(null);
    const [departments, setDepartments] = useState([]);
    const [honourRequests, setHonourRequests] = useState([]);
    const [appeals, setAppeals] = useState([]);
    const [warnings, setWarnings] = useState([]);
    const [decisionNotes, setDecisionNotes] = useState({});

    // Coordinators & Reassignment
    const [coordinators, setCoordinators] = useState([]);
    const [reassignableTickets, setReassignableTickets] = useState([]);
    const [reassignTicketId, setReassignTicketId] = useState('');
    const [reassignCoordId, setReassignCoordId] = useState('');
    const [reassignReason, setReassignReason] = useState('Balanced workload reassignment by Admin.');
    const [reassigning, setReassigning] = useState(false);

    const [coordName, setCoordName] = useState('');
    const [coordEmail, setCoordEmail] = useState('');
    const [coordPhone, setCoordPhone] = useState('');
    const [coordCategory, setCoordCategory] = useState(WELLBEING_CATEGORIES[0]);
    const [coordSeniority, setCoordSeniority] = useState('junior');
    const [coordRank, setCoordRank] = useState(11);
    const [creatingCoord, setCreatingCoord] = useState(false);
    const [editingCoord, setEditingCoord] = useState(null);
    const [editName, setEditName] = useState('');
    const [editEmail, setEditEmail] = useState('');
    const [editPhone, setEditPhone] = useState('');
    const [editCategory, setEditCategory] = useState(WELLBEING_CATEGORIES[0]);
    const [editSeniority, setEditSeniority] = useState('junior');
    const [editRank, setEditRank] = useState(10);
    const [editActive, setEditActive] = useState(true);
    const [confirmDeleteCoord, setConfirmDeleteCoord] = useState(null);

    // Urgent Alerts & Helplines
    const [alerts, setAlerts] = useState([]);
    const [urgentLogs, setUrgentLogs] = useState([]);
    const [assignTargets, setAssignTargets] = useState({});
    const [helplines, setHelplines] = useState([]);
    const [editingHelpline, setEditingHelpline] = useState(null);
    const [helpName, setHelpName] = useState('');
    const [helpNumber, setHelpNumber] = useState('');
    const [helpDesc, setHelpDesc] = useState('');

    // Impact, Settings, Audit Log
    const [impactData, setImpactData] = useState(null);
    const [settingsData, setSettingsData] = useState(null);
    const [settingsDemoMode, setSettingsDemoMode] = useState(true);
    const [auditLogs, setAuditLogs] = useState([]);
    const [auditFilters, setAuditFilters] = useState({ q: '', action: '', role: '' });

    // Notification Manager
    const [notifRecipients, setNotifRecipients] = useState([]);
    const [sentNotifications, setSentNotifications] = useState([]);
    const [notifTargetType, setNotifTargetType] = useState('person');
    const [notifTargetUserId, setNotifTargetUserId] = useState('');
    const [notifCategory, setNotifCategory] = useState(WELLBEING_CATEGORIES[0]);
    const [notifType, setNotifType] = useState('info');
    const [notifTitle, setNotifTitle] = useState('');
    const [notifTicketId, setNotifTicketId] = useState('');
    const [notifMessage, setNotifMessage] = useState('');
    const [notifSending, setNotifSending] = useState(false);

    const loadAdminData = useCallback(async () => {
        try {
            const [ovRes, deptRes, hrRes, coordRes, alertRes, helpRes, notifRes, impRes, setRes] = await Promise.all([
                api.get('/admin/overview'),
                api.get('/admin/departments'),
                api.get('/admin/honour-requests'),
                api.get('/admin/coordinators'),
                api.get('/admin/urgent-alerts'),
                api.get('/helplines'),
                api.get('/admin/notifications'),
                api.get('/admin/impact'),
                api.get('/admin/settings'),
            ]);
            setOverview(ovRes.data);
            setDepartments(deptRes.data.departments || []);
            setHonourRequests(hrRes.data.requests || []);
            setAppeals(hrRes.data.appeals || []);
            setWarnings(hrRes.data.warnings || []);

            const coords = coordRes.data.coordinators || [];
            setCoordinators(coords);
            const ticketsForReassign = coordRes.data.reassignableTickets || [];
            setReassignableTickets(ticketsForReassign);
            setReassignTicketId((prev) => prev || ticketsForReassign[0]?._id || '');
            setReassignCoordId((prev) => prev || coords.find((c) => c.isActive)?.id || '');

            setAlerts(alertRes.data.alerts || []);
            setUrgentLogs(alertRes.data.logs || []);
            setHelplines(helpRes.data.helplines || []);

            const recList = notifRes.data.recipients || [];
            setNotifRecipients(recList);
            setNotifTargetUserId((prev) => prev || recList[0]?.id || 'all');
            setSentNotifications(notifRes.data.sentNotifications || []);

            setImpactData(impRes.data);
            setSettingsData(setRes.data.settings || null);
            setSettingsDemoMode(Boolean(setRes.data.demoMode));
        }
        catch {
            // resilient fetch
        }
    }, []);

    const loadAuditLogs = useCallback(async () => {
        try {
            const res = await api.get('/admin/audit-logs', { params: auditFilters });
            setAuditLogs(res.data.logs || []);
        }
        catch {
            // ignore
        }
    }, [auditFilters]);

    useEffect(() => {
        loadAdminData();
    }, [loadAdminData]);

    useEffect(() => {
        if (activeTab === 'audit-log') {
            loadAuditLogs();
        }
    }, [activeTab, loadAuditLogs]);

    useEffect(() => {
        if (activeTab !== 'urgent-alerts')
            return;
        const timer = setInterval(loadAdminData, 5000);
        return () => clearInterval(timer);
    }, [activeTab, loadAdminData]);

    const normalizedQuery = searchQuery.trim().toLowerCase();
    const filteredCoordinators = useMemo(() => {
        if (!normalizedQuery)
            return coordinators;
        return coordinators.filter((c) => c.name.toLowerCase().includes(normalizedQuery) ||
            c.userId.toLowerCase().includes(normalizedQuery) ||
            c.email.toLowerCase().includes(normalizedQuery) ||
            c.category.toLowerCase().includes(normalizedQuery));
    }, [coordinators, normalizedQuery]);

    const lineData = useMemo(() => (overview?.byMonth || []).map((m) => ({
        month: m.month,
        current: m.tickets,
        previous: Math.max(1, Math.round(m.tickets * 0.85)),
        resolved: m.resolved,
    })), [overview]);

    const solvedBarData = useMemo(() => (overview?.solvedByCoordinator || []).map((c) => ({
        name: c.name,
        count: c.solved,
    })), [overview]);

    const deptBarData = useMemo(() => departments.map((d) => ({
        department: d.category,
        total: d.total,
        overdue: d.blocked,
        pending: d.pending,
        inProgress: d.accepted,
        done: d.resolved,
    })), [departments]);

    const handleDecideHonour = async (id, decision) => {
        try {
            await api.patch(`/admin/honour-requests/${id}`, {
                decision,
                adminNote: decisionNotes[id] || '',
            });
            await loadAdminData();
            refreshShellData();
            showToast({
                title: `Request ${decision}`,
                body: decision === 'Approved'
                    ? 'Student Honour Score was updated and logged in their history.'
                    : 'The coordinator was notified that the decrease request was rejected.',
            });
        }
        catch (err) {
            const msg = err?.response?.data?.error || 'Could not process decision.';
            showToast({ title: 'Decision Blocked', body: msg });
        }
    };

    const handleDecideAppeal = async (id, decision) => {
        try {
            await api.patch(`/admin/appeals/${id}`, {
                decision,
                adminNote: decisionNotes[`appeal-${id}`] || '',
            });
            await loadAdminData();
            refreshShellData();
            showToast({ title: `Appeal ${decision}`, body: `Student appeal marked ${decision.toLowerCase()}.` });
        }
        catch (err) {
            const msg = err?.response?.data?.error || 'Could not decide appeal.';
            showToast({ title: 'Error', body: msg });
        }
    };

    const handleReassignTicket = async (e) => {
        e.preventDefault();
        if (!reassignTicketId || !reassignCoordId)
            return;
        setReassigning(true);
        try {
            await api.post(`/admin/tickets/${reassignTicketId}/reassign`, {
                coordinatorId: reassignCoordId,
                reason: reassignReason.trim(),
            });
            await loadAdminData();
            showToast({ title: 'Ticket Reassigned', body: 'Case ownership was reassigned and both parties notified.' });
        }
        catch (err) {
            const msg = err?.response?.data?.error || 'Could not reassign ticket.';
            showToast({ title: 'Reassign Error', body: msg });
        }
        finally {
            setReassigning(false);
        }
    };

    const handleCreateCoordinator = async (e) => {
        e.preventDefault();
        setCreatingCoord(true);
        try {
            const res = await api.post('/admin/coordinators', {
                name: coordName.trim(),
                email: coordEmail.trim(),
                phone: coordPhone.trim(),
                category: coordCategory,
                seniority: coordSeniority,
                seniorityRank: coordRank,
            });
            setCoordName('');
            setCoordEmail('');
            setCoordPhone('');
            await loadAdminData();
            showToast({
                title: 'Coordinator Created',
                body: res.data.emailStatus?.sent
                    ? `Credentials emailed to ${res.data.coordinator.email}.`
                    : 'Credentials generated (DEMO_MODE toast & server console). Password change required on first login.',
                credentials: res.data.demoCredentials,
            });
        }
        catch (err) {
            const msg = err?.response?.data?.error || 'Could not create coordinator.';
            showToast({ title: 'Error', body: msg });
        }
        finally {
            setCreatingCoord(false);
        }
    };

    const openEditCoordinator = (c) => {
        setEditingCoord(c);
        setEditName(c.name);
        setEditEmail(c.email);
        setEditPhone(c.phone || '');
        setEditCategory(c.category || WELLBEING_CATEGORIES[0]);
        setEditSeniority(c.seniority === 'senior' ? 'senior' : 'junior');
        setEditRank(c.seniorityRank || 10);
        setEditActive(c.isActive);
    };

    const handleSaveCoordinator = async (e) => {
        e.preventDefault();
        if (!editingCoord)
            return;
        try {
            await api.put(`/admin/coordinators/${editingCoord.id}`, {
                name: editName.trim(),
                email: editEmail.trim(),
                phone: editPhone.trim(),
                category: editCategory,
                seniority: editSeniority,
                seniorityRank: editRank,
                isActive: editActive,
            });
            setEditingCoord(null);
            await loadAdminData();
            showToast({ title: 'Coordinator Updated', body: `${editName} saved.` });
        }
        catch (err) {
            const msg = err?.response?.data?.error || 'Could not update coordinator.';
            showToast({ title: 'Error', body: msg });
        }
    };

    const handleToggleCoordActive = async (c) => {
        try {
            await api.put(`/admin/coordinators/${c.id}`, { isActive: !c.isActive });
            await loadAdminData();
            showToast({
                title: c.isActive ? 'Coordinator Deactivated' : 'Coordinator Activated',
                body: `${c.name} (${c.userId}) is now ${c.isActive ? 'inactive' : 'active'}.`,
            });
        }
        catch {
            showToast({ title: 'Error', body: 'Could not update status.' });
        }
    };

    const handleDeleteCoordinator = async () => {
        if (!confirmDeleteCoord)
            return;
        try {
            await api.delete(`/admin/coordinators/${confirmDeleteCoord.id}`);
            setConfirmDeleteCoord(null);
            await loadAdminData();
            showToast({
                title: 'Coordinator Removed',
                body: `${confirmDeleteCoord.name} was deleted and any open cases returned to Pending.`,
            });
        }
        catch {
            showToast({ title: 'Error', body: 'Could not delete coordinator.' });
        }
    };

    const handleAssignAlert = async (alertId, coordinatorId) => {
        try {
            await api.post(`/admin/urgent-alerts/${alertId}/assign`, {
                coordinatorId: coordinatorId || undefined,
            });
            await loadAdminData();
            refreshShellData();
            showToast({
                title: 'Urgent Alert Assigned',
                body: coordinatorId
                    ? 'The selected coordinator has been notified and assigned.'
                    : 'You accepted responsibility for this urgent alert.',
            });
        }
        catch (err) {
            const msg = err?.response?.data?.error || 'Could not assign urgent alert.';
            showToast({ title: 'Error', body: msg });
        }
    };

    const openEditHelpline = (h) => {
        setEditingHelpline(h);
        setHelpName(h.name);
        setHelpNumber(h.number);
        setHelpDesc(h.description);
    };

    const handleSaveHelpline = async (e) => {
        e.preventDefault();
        if (!editingHelpline)
            return;
        try {
            await api.put(`/admin/helplines/${editingHelpline._id}`, {
                name: helpName.trim(),
                number: helpNumber.trim(),
                description: helpDesc.trim(),
            });
            setEditingHelpline(null);
            await loadAdminData();
            showToast({ title: 'Helpline Updated', body: `${helpName} saved.` });
        }
        catch {
            showToast({ title: 'Error', body: 'Could not update helpline.' });
        }
    };

    const handleSaveSettings = async (formValues) => {
        try {
            const res = await api.put('/admin/settings', formValues);
            setSettingsData(res.data.settings);
            showToast({ title: 'Settings Saved', body: 'Urgent wave and escalation thresholds were updated.' });
        }
        catch (err) {
            const msg = err?.response?.data?.error || 'Could not update settings.';
            showToast({ title: 'Settings Error', body: msg });
        }
    };

    const handleSendAdminNotification = async (e) => {
        e.preventDefault();
        setNotifSending(true);
        try {
            const resolvedTargetType = notifTargetType === 'person' && notifTargetUserId === 'all'
                ? 'everyone'
                : notifTargetType;
            const res = await api.post('/admin/notifications', {
                targetType: resolvedTargetType,
                targetUserId: resolvedTargetType === 'person' ? notifTargetUserId : undefined,
                category: resolvedTargetType === 'category_coordinators' ? notifCategory : undefined,
                title: notifTitle.trim(),
                ticketId: notifTicketId.trim(),
                type: notifType,
                message: notifMessage.trim(),
            });
            setNotifTitle('');
            setNotifTicketId('');
            setNotifMessage('');
            await loadAdminData();
            showToast({
                title: 'Notification Posted',
                body: `Delivered to ${res.data.createdCount} recipient(s): ${res.data.audienceLabel}.`,
            });
        }
        catch (err) {
            const msg = err?.response?.data?.error || 'Could not post notification.';
            showToast({ title: 'Notification Error', body: msg });
        }
        finally {
            setNotifSending(false);
        }
    };

    const handleDeleteAdminNotification = async (id) => {
        try {
            await api.delete(`/admin/notifications/${id}`);
            await loadAdminData();
            showToast({ title: 'Removed', body: 'Notification removed from history.' });
        }
        catch {
            showToast({ title: 'Error', body: 'Could not delete notification.' });
        }
    };

    const pendingHonour = honourRequests.filter((r) => r.status === 'Pending');
    const decidedHonour = honourRequests.filter((r) => r.status !== 'Pending');
    const pendingAppeals = appeals.filter((a) => a.status === 'Pending');
    const decidedAppeals = appeals.filter((a) => a.status !== 'Pending');

    return (<div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2f5240] dark:text-emerald-300">
            Platform Administration · Privacy Metadata View
          </p>
          <h1 className="font-display font-bold text-2xl text-[#1c2220] dark:text-white">
            {activeTab === 'overview' && 'Admin Overview'}
            {activeTab === 'honour-approvals' && 'Honour Score Approvals & Appeals'}
            {activeTab === 'departments' && 'Department-wise Cases'}
            {activeTab === 'coordinators' && 'Coordinators & Workload'}
            {activeTab === 'urgent-alerts' && 'Urgent Alerts & Helplines'}
            {activeTab === 'impact' && 'Impact & Prototype Results'}
            {activeTab === 'notifications' && 'Notification Manager'}
            {activeTab === 'settings' && 'Wave & Escalation Settings'}
            {activeTab === 'audit-log' && 'Security & Workflow Audit Log'}
            {activeTab === 'profile' && 'Admin Profile'}
          </h1>
        </div>

        <button type="button" onClick={() => {
            loadAdminData();
            if (activeTab === 'audit-log')
                loadAuditLogs();
        }} className="neu-pill px-4 py-2 text-xs font-semibold text-[#1c2220] dark:text-white flex items-center gap-2 cursor-pointer">
          <RefreshCw className="w-3.5 h-3.5"/>
          Refresh
        </button>
      </div>

      {/* ================= OVERVIEW ================= */}
      {activeTab === 'overview' && (<div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard title="Total Tickets" value={overview?.stats.total ?? 0} changeText="Metadata only (private answers protected)" trend="up" sparkData={[4, 7, 10, 14, 17, overview?.stats.total ?? 20]}/>
            <StatCard title="Pending Queue" value={overview?.stats.pending ?? 0} changeText="Waiting assignment" trend="neutral" sparkData={[2, 4, 3, 5, 4, overview?.stats.pending ?? 4]}/>
            <StatCard title="Solved Cases" value={overview?.stats.solved ?? 0} changeText="Resolved" trend="up" sparkData={[1, 3, 5, 6, 8, overview?.stats.solved ?? 8]}/>
            <StatCard title="Escalated Items" value={overview?.stats.escalatedTotal ?? 0} changeText={`${overview?.stats.escalatedTickets ?? 0} tickets · ${overview?.stats.escalatedSubTasks ?? 0} subtasks`} trend={overview?.stats.escalatedTotal ? 'down' : 'neutral'} sparkData={[0, 1, 1, 2, 1, overview?.stats.escalatedTotal ?? 0]}/>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-7">
              <BarChartCard data={solvedBarData} title="Who Solved How Many (By Coordinator)"/>
            </div>
            <div className="xl:col-span-5">
              <DonutCard data={overview?.byStatus || []} title="Overall Ticket Status Breakdown"/>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            <div className="xl:col-span-8">
              <LineChartCard data={lineData} title="Campus Tickets Over Time"/>
            </div>
            <div className="xl:col-span-4 neu-card p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <h3 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white">
                  Pending Approvals &amp; Escalations
                </h3>
                <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
                  {pendingHonour.length} honour request(s), {pendingAppeals.length} appeal(s), and{' '}
                  <strong>{overview?.stats.escalatedTotal ?? 0}</strong> escalated ticket/subtask(s).
                </p>
              </div>
              <div className="space-y-2">
                <button type="button" onClick={() => setTab('honour-approvals')} className="w-full py-2.5 px-4 rounded-full bg-[#2f5240] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer">
                  <Award className="w-4 h-4"/>
                  Review Honour Approvals ({pendingHonour.length + pendingAppeals.length})
                </button>
                <button type="button" onClick={() => setTab('coordinators')} className="w-full py-2.5 px-4 rounded-full neu-pill text-xs font-semibold text-[#1c2220] dark:text-white flex items-center justify-center gap-2 cursor-pointer">
                  <ArrowRightLeft className="w-4 h-4"/>
                  Manage Workload &amp; Reassign
                </button>
                <button type="button" onClick={() => setTab('impact')} className="w-full py-2.5 px-4 rounded-full neu-pill text-xs font-semibold text-[#1c2220] dark:text-white flex items-center justify-center gap-2 cursor-pointer">
                  <ShieldAlert className="w-4 h-4"/>
                  View Prototype Results (Impact)
                </button>
              </div>
            </div>
          </div>
        </div>)}

      {/* ================= HONOUR SCORE APPROVALS ================= */}
      {activeTab === 'honour-approvals' && (<div className="space-y-5">
          <div className="neu-card p-5 space-y-3">
            <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white">
              Pending Honour Decrease Requests ({pendingHonour.length})
            </h2>
            <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
              Fair policy: max 10 points per request. Protected safety, danger-flagged, severe physical, or sleep/eating mental health cases are permanently blocked from decreases.
            </p>
            {pendingHonour.length === 0 ? (<p className="text-xs text-[#646b68] dark:text-[#9ea7a2] py-4">
                No pending honour adjustment requests right now.
              </p>) : (<div className="space-y-3">
                {pendingHonour.map((hr) => (<div key={hr._id} className="neu-inset rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#1c2220] dark:text-white">
                          Student: {hr.student?.name} ({hr.student?.userId}) · Current Score:{' '}
                          <span className="font-mono-num">{hr.student?.honourScore ?? 100}/100</span>
                        </p>
                        <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
                          Requested by {hr.coordinator?.name} ({hr.coordinator?.category}) ·{' '}
                          <strong className="text-rose-700 dark:text-rose-300">-{hr.points} pts</strong>
                          {hr.ticket ? ` · Ticket ${hr.ticket.ticketId}` : ''}
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200 text-[11px] font-semibold">
                        Pending
                      </span>
                    </div>

                    <p className="text-xs text-[#3b423e] dark:text-slate-200">{hr.description}</p>

                    <div className="flex flex-wrap items-center gap-2">
                      <input type="text" placeholder="Optional Admin note..." value={decisionNotes[hr._id] || ''} onChange={(e) => setDecisionNotes((prev) => ({ ...prev, [hr._id]: e.target.value }))} className="neu-card flex-1 min-w-[200px] rounded-full px-3.5 py-1.5 text-xs focus:outline-none"/>
                      <button type="button" onClick={() => handleDecideHonour(hr._id, 'Approved')} className="px-4 py-1.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer">
                        <CheckCircle2 className="w-3.5 h-3.5"/>
                        Approve
                      </button>
                      <button type="button" onClick={() => handleDecideHonour(hr._id, 'Rejected')} className="px-4 py-1.5 rounded-full bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer">
                        <XCircle className="w-3.5 h-3.5"/>
                        Reject
                      </button>
                    </div>
                  </div>))}
              </div>)}
          </div>

          <div className="neu-card p-5 space-y-3">
            <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white">
              Student Appeals ({pendingAppeals.length} pending)
            </h2>
            {appeals.length === 0 ? (<p className="text-xs text-[#646b68] dark:text-[#9ea7a2] py-4">
                No student appeals submitted yet.
              </p>) : (<div className="space-y-3">
                {[...pendingAppeals, ...decidedAppeals].map((ap) => (<div key={ap._id} className="neu-inset rounded-2xl p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#1c2220] dark:text-white">
                          {ap.student?.name} ({ap.student?.userId}) ·{' '}
                          {ap.type === 'blocked_ticket' ? 'Blocked Ticket Appeal' : 'Honour Score Appeal'}
                        </p>
                        {ap.ticket && (<p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
                            Ticket {ap.ticket.ticketId} ({ap.ticket.category})
                          </p>)}
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${ap.status === 'Approved'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                        : ap.status === 'Rejected'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200'}`}>
                        {ap.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#3b423e] dark:text-slate-200">{ap.reason}</p>
                    {ap.status === 'Pending' && (<div className="flex flex-wrap items-center gap-2">
                        <input type="text" placeholder="Optional Admin note..." value={decisionNotes[`appeal-${ap._id}`] || ''} onChange={(e) => setDecisionNotes((prev) => ({
                            ...prev,
                            [`appeal-${ap._id}`]: e.target.value,
                        }))} className="neu-card flex-1 min-w-[200px] rounded-full px-3.5 py-1.5 text-xs focus:outline-none"/>
                        <button type="button" onClick={() => handleDecideAppeal(ap._id, 'Approved')} className="px-4 py-1.5 rounded-full bg-emerald-700 text-white text-xs font-semibold cursor-pointer">
                          Approve Appeal
                        </button>
                        <button type="button" onClick={() => handleDecideAppeal(ap._id, 'Rejected')} className="px-4 py-1.5 rounded-full bg-rose-700 text-white text-xs font-semibold cursor-pointer">
                          Reject
                        </button>
                      </div>)}
                  </div>))}
              </div>)}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="neu-card p-5 space-y-3">
              <h3 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600"/>
                First-Offense Gentle Warnings Issued ({warnings.length})
              </h3>
              <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
                Stored for fairness visibility with zero score deduction.
              </p>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {warnings.map((w) => (<div key={w._id} className="neu-inset rounded-xl px-3.5 py-2.5 text-xs space-y-0.5">
                    <div className="flex items-center justify-between">
                      <strong>{w.student?.name} ({w.student?.userId})</strong>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                        0 pts penalty
                      </span>
                    </div>
                    <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">{w.reason}</p>
                  </div>))}
                {warnings.length === 0 && <p className="text-xs text-[#646b68]">No warnings recorded.</p>}
              </div>
            </div>

            <div className="neu-card p-5 space-y-3">
              <h3 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white">
                Decided Honour Requests ({decidedHonour.length})
              </h3>
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {decidedHonour.map((hr) => (<div key={hr._id} className="neu-inset rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <strong>{hr.student?.name}</strong> ({hr.student?.userId}) · -{hr.points} pts ·{' '}
                      <span className="text-[#646b68] dark:text-[#9ea7a2]">{hr.description}</span>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${hr.status === 'Approved'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200'}`}>
                      {hr.status}
                    </span>
                  </div>))}
                {decidedHonour.length === 0 && <p className="text-xs text-[#646b68]">No past decisions yet.</p>}
              </div>
            </div>
          </div>
        </div>)}

      {/* ================= DEPARTMENT-WISE CASES ================= */}
      {activeTab === 'departments' && (<div className="space-y-5">
          <ColorBarList departments={deptBarData} title="Cases Across All 5 Well-being Categories"/>

          <div className="neu-card p-5 overflow-x-auto">
            <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white mb-3">
              Category Breakdown Table (Metadata Only)
            </h2>
            <table className="w-full text-left border-separate border-spacing-y-2">
              <thead>
                <tr className="text-[11px] font-semibold text-[#646b68] dark:text-[#9ea7a2] uppercase">
                  <th className="px-3 py-2">Category</th>
                  <th className="px-3 py-2">Total</th>
                  <th className="px-3 py-2">Pending</th>
                  <th className="px-3 py-2">In Progress</th>
                  <th className="px-3 py-2">Resolved</th>
                  <th className="px-3 py-2">Blocked</th>
                  <th className="px-3 py-2">SubTasks</th>
                  <th className="px-3 py-2">Escalated</th>
                </tr>
              </thead>
              <tbody>
                {departments.map((d) => (<tr key={d.category} className="neu-inset text-xs font-mono-num">
                    <td className="px-3 py-3 rounded-l-xl font-sans font-semibold text-[#1c2220] dark:text-white">
                      {d.category}
                    </td>
                    <td className="px-3 py-3 font-bold">{d.total}</td>
                    <td className="px-3 py-3 text-amber-700 dark:text-amber-300">{d.pending}</td>
                    <td className="px-3 py-3 text-sky-700 dark:text-sky-300">{d.accepted}</td>
                    <td className="px-3 py-3 text-emerald-700 dark:text-emerald-300">{d.resolved}</td>
                    <td className="px-3 py-3 text-rose-700 dark:text-rose-300">{d.blocked}</td>
                    <td className="px-3 py-3">{d.subTasks ?? 0}</td>
                    <td className="px-3 py-3 rounded-r-xl font-bold text-rose-700 dark:text-rose-300">
                      {d.escalated ?? 0}
                    </td>
                  </tr>))}
              </tbody>
            </table>
          </div>
        </div>)}

      {/* ================= COORDINATORS & WORKLOAD ================= */}
      {activeTab === 'coordinators' && (<div className="space-y-5">
          {/* Reassign Ticket Panel */}
          <form onSubmit={handleReassignTicket} className="neu-card p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-[#2f5240] dark:text-emerald-300"/>
              <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white">
                Reassign Ticket to Balance Workload
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold mb-1">Active / Pending Ticket</label>
                <select aria-label="Ticket to reassign" value={reassignTicketId} onChange={(e) => setReassignTicketId(e.target.value)} className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none">
                  {reassignableTickets.map((t) => (<option key={t._id} value={t._id}>
                      {t.ticketId} · {t.category} ({t.status}){t.acceptedBy ? ` — ${t.acceptedBy.name}` : ''}
                    </option>))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Assign Coordinator</label>
                <select aria-label="Target coordinator" value={reassignCoordId} onChange={(e) => setReassignCoordId(e.target.value)} className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none">
                  {coordinators
                    .filter((c) => c.isActive)
                    .map((c) => (<option key={c.id} value={c.id}>
                      {c.name} ({c.category} · {c.openCases ?? 0} open · {c.dutyStatus || 'Available'})
                    </option>))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Reason</label>
                <input type="text" value={reassignReason} onChange={(e) => setReassignReason(e.target.value)} className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none"/>
              </div>
              <button type="submit" disabled={reassigning || !reassignTicketId} className="py-2 px-4 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-xs font-semibold cursor-pointer disabled:opacity-50">
                {reassigning ? 'Reassigning...' : 'Reassign Case'}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <form onSubmit={handleCreateCoordinator} className="lg:col-span-4 neu-card p-5 space-y-3">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-[#2f5240] dark:text-emerald-300"/>
                <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white">
                  Add Coordinator
                </h2>
              </div>
              <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
                Generates a unique Coordinator ID and temporary password, emails credentials, and locks login to the assigned category.
              </p>

              <div>
                <label className="block text-xs font-semibold mb-1">Full Name</label>
                <input type="text" required value={coordName} onChange={(e) => setCoordName(e.target.value)} placeholder="e.g. Dr. Priya Sharma" className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none"/>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Email</label>
                <input type="email" required value={coordEmail} onChange={(e) => setCoordEmail(e.target.value)} placeholder="coordinator@campus.edu" className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none"/>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Phone</label>
                <input type="text" value={coordPhone} onChange={(e) => setCoordPhone(e.target.value)} placeholder="+1-555-0190" className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none"/>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Assigned Category</label>
                <select value={coordCategory} onChange={(e) => setCoordCategory(e.target.value)} className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none">
                  {WELLBEING_CATEGORIES.map((cat) => (<option key={cat} value={cat}>{cat}</option>))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold mb-1">Seniority</label>
                  <select value={coordSeniority} onChange={(e) => {
                    const s = e.target.value;
                    setCoordSeniority(s);
                    setCoordRank(s === 'senior' ? 3 : 12);
                }} className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none">
                    <option value="senior">Senior (Waves 1–3)</option>
                    <option value="junior">Junior (Wave 4 / Fallback)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Rank (1 = Highest)</label>
                  <input type="number" min={1} max={100} value={coordRank} onChange={(e) => setCoordRank(Number(e.target.value))} className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none"/>
                </div>
              </div>

              <button type="submit" disabled={creatingCoord} className="w-full py-2.5 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-xs font-semibold cursor-pointer disabled:opacity-50">
                {creatingCoord ? 'Creating...' : 'Create Coordinator & Send Credentials'}
              </button>
            </form>

            <div className="lg:col-span-8 neu-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-semibold text-base text-[#1c2220] dark:text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#2f5240] dark:text-emerald-300"/>
                  Coordinators &amp; Live Workload ({filteredCoordinators.length})
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-separate border-spacing-y-2">
                  <thead>
                    <tr className="text-[11px] font-semibold text-[#646b68] dark:text-[#9ea7a2] uppercase">
                      <th className="px-2.5 py-2">Coordinator</th>
                      <th className="px-2.5 py-2">Category</th>
                      <th className="px-2.5 py-2">Workload</th>
                      <th className="px-2.5 py-2">Duty / Account</th>
                      <th className="px-2.5 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCoordinators.map((c) => (<tr key={c.id} className="neu-inset text-xs">
                        <td className="px-2.5 py-2.5 rounded-l-xl">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num font-bold text-[#2f5240] dark:text-emerald-300 shrink-0">
                              {c.userId}
                            </span>
                            <span className="font-semibold text-[#1c2220] dark:text-white truncate">
                              {c.name}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2] truncate max-w-[220px]">
                            {c.seniority} (#{c.seniorityRank}) · {c.email}
                          </p>
                        </td>
                        <td className="px-2.5 py-2.5 font-medium text-[11px]">{c.category}</td>
                        <td className="px-2.5 py-2.5 font-mono-num text-[11px]">
                          <p><strong>{c.openCases ?? 0}</strong> open</p>
                          <p className="text-[10px] text-[#646b68] dark:text-[#9ea7a2]">
                            Avg resp: {c.avgResponseMinutes ? `${c.avgResponseMinutes}m` : '—'}
                          </p>
                        </td>
                        <td className="px-2.5 py-2.5 space-y-1">
                          <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${c.dutyStatus === 'Available'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                            : c.dutyStatus === 'Busy'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                                : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                            {c.dutyStatus || 'Available'}
                          </span>
                          {!c.isActive && (<span className="block text-[10px] text-rose-600 font-semibold">Inactive</span>)}
                        </td>
                        <td className="px-2.5 py-2.5 rounded-r-xl text-right">
                          <div className="inline-flex flex-wrap justify-end items-center gap-1">
                            <button type="button" onClick={() => openEditCoordinator(c)} className="px-2.5 py-1 rounded-full neu-pill text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                              <Pencil className="w-3 h-3"/>
                              Edit
                            </button>
                            <button type="button" onClick={() => handleToggleCoordActive(c)} className="px-2.5 py-1 rounded-full neu-pill text-[11px] font-semibold cursor-pointer">
                              {c.isActive ? 'Disable' : 'Enable'}
                            </button>
                            <button type="button" onClick={() => setConfirmDeleteCoord(c)} aria-label={`Delete ${c.name}`} className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                              <Trash2 className="w-3 h-3"/>
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>)}

      {/* ================= URGENT ALERTS & HELPLINES ================= */}
      {activeTab === 'urgent-alerts' && (<div className="space-y-5">
          <div className="neu-card p-5 space-y-3">
            <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-600"/>
              Live &amp; Past Urgent Alerts ({alerts.length})
            </h2>
            {alerts.length === 0 ? (<p className="text-xs text-[#646b68] dark:text-[#9ea7a2] py-6 text-center">
                No urgent reminder alerts triggered yet.
              </p>) : (<div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                {alerts.map((al) => {
                    const st = typeof al.student === 'object'
                        ? al.student
                        : { name: 'Student', userId: '', phone: al.phone };
                    return (<div key={al._id} className="neu-inset rounded-2xl p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${al.status === 'Accepted'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                            : al.status === 'TimedOut'
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200'}`}>
                            {al.status} · Wave {al.currentWave}
                          </span>
                          <span className="text-xs font-bold text-[#1c2220] dark:text-white">
                            {st.name} ({st.userId})
                          </span>
                          <span className="text-xs font-mono-num text-[#646b68] dark:text-[#9ea7a2]">
                            Phone: {al.phone || '—'}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
                          Started {new Date(al.startedAt).toLocaleString()}
                        </span>
                      </div>

                      <p className="text-xs text-[#3b423e] dark:text-slate-200">{al.description}</p>

                      {al.acceptedBy ? (<p className="text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
                          Accepted by {al.acceptedBy.name} ({al.acceptedBy.category})
                        </p>) : (<div className="flex flex-wrap items-center gap-2 pt-1">
                          <button type="button" onClick={() => handleAssignAlert(al._id)} className="px-3.5 py-1.5 rounded-full bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold cursor-pointer">
                            Accept as Admin
                          </button>
                          <select aria-label="Assign coordinator" value={assignTargets[al._id] || coordinators.find((c) => c.isActive)?.id || ''} onChange={(e) => setAssignTargets((prev) => ({ ...prev, [al._id]: e.target.value }))} className="neu-card rounded-full px-3 py-1.5 text-xs focus:outline-none">
                            {coordinators
                                .filter((c) => c.isActive)
                                .map((c) => (<option key={c.id} value={c.id}>
                                  {c.name} ({c.category})
                                </option>))}
                          </select>
                          <button type="button" onClick={() => handleAssignAlert(al._id, assignTargets[al._id] || coordinators.find((c) => c.isActive)?.id)} className="px-3.5 py-1.5 rounded-full bg-[#2f5240] text-white text-xs font-semibold cursor-pointer">
                            Assign Coordinator
                          </button>
                        </div>)}
                    </div>);
                })}
              </div>)}
          </div>

          <div className="neu-card p-5 space-y-3">
            <h3 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white">
              Urgent Wave Log ({urgentLogs.length} recent events)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
              {urgentLogs.map((ul) => (<div key={ul._id} className="neu-inset rounded-xl px-3 py-2 text-[11px] flex items-center justify-between gap-2">
                  <span>
                    Wave {ul.wave} · <strong className="uppercase">{ul.outcome.replace('_', ' ')}</strong>
                    {ul.acceptedBy ? ` by ${ul.acceptedBy.name}` : ''}
                    {ul.responseTimeSeconds ? ` (${ul.responseTimeSeconds}s)` : ''}
                  </span>
                  <span className="text-[#646b68] dark:text-[#9ea7a2]">
                    {new Date(ul.timestamp).toLocaleDateString()}
                  </span>
                </div>))}
            </div>
          </div>

          <div className="neu-card p-5 space-y-3">
            <div className="flex items-center gap-2">
              <PhoneCall className="w-5 h-5 text-[#2f5240] dark:text-emerald-300"/>
              <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white">
                Emergency Helplines Shown on Urgent Alerts
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {helplines.map((h) => (<div key={h._id} className="neu-inset rounded-2xl p-4 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-[#1c2220] dark:text-white">{h.name}</p>
                    <p className="text-xs font-mono-num font-semibold text-rose-700 dark:text-rose-300 mt-0.5">
                      {h.number}
                    </p>
                    <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2] mt-1">
                      {h.description}
                    </p>
                  </div>
                  <button type="button" onClick={() => openEditHelpline(h)} className="neu-pill px-3 py-1 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0">
                    <Pencil className="w-3 h-3"/>
                    Edit
                  </button>
                </div>))}
            </div>
          </div>
        </div>)}

      {/* ================= IMPACT ================= */}
      {activeTab === 'impact' && <AdminImpactTab impact={impactData}/>}

      {/* ================= NOTIFICATION MANAGER ================= */}
      {activeTab === 'notifications' && (<div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form onSubmit={handleSendAdminNotification} className="lg:col-span-5 neu-card p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <Bell className="w-5 h-5 text-[#2f5240] dark:text-emerald-300"/>
              <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white">
                Post Personalized Notification
              </h2>
            </div>
            <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
              Send a targeted update to one student/coordinator or broadcast to a group. Use{' '}
              <code className="font-mono-num px-1 py-0.5 rounded bg-black/6 dark:bg-white/10">{'{name}'}</code>{' '}
              or{' '}
              <code className="font-mono-num px-1 py-0.5 rounded bg-black/6 dark:bg-white/10">{'{firstName}'}</code>{' '}
              to personalize automatically.
            </p>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Audience</label>
              <select aria-label="Notification target audience" value={notifTargetType} onChange={(e) => setNotifTargetType(e.target.value)} className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none">
                <option value="person">Specific Person or All</option>
                <option value="all_students">All Active Students</option>
                <option value="all_coordinators">All Active Coordinators</option>
                <option value="category_coordinators">Coordinators in a Specific Category</option>
                <option value="everyone">Everyone (All Students &amp; Coordinators)</option>
              </select>
            </div>

            {notifTargetType === 'person' && (<div>
                <label className="block text-xs font-semibold mb-1.5">Select Recipient</label>
                <select aria-label="Select notification recipient" value={notifTargetUserId} onChange={(e) => setNotifTargetUserId(e.target.value)} className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none">
                  <option value="all">All (All Active Students &amp; Coordinators)</option>
                  <optgroup label="Students">
                    {notifRecipients
                    .filter((r) => r.role === 'student')
                    .map((r) => (<option key={r.id} value={r.id}>
                          {r.name} ({r.userId}) — Student
                        </option>))}
                  </optgroup>
                  <optgroup label="Coordinators">
                    {notifRecipients
                    .filter((r) => r.role === 'coordinator')
                    .map((r) => (<option key={r.id} value={r.id}>
                          {r.name} ({r.userId}) — {r.category}
                        </option>))}
                  </optgroup>
                </select>
              </div>)}

            {notifTargetType === 'category_coordinators' && (<div>
                <label className="block text-xs font-semibold mb-1.5">Coordinator Category</label>
                <select aria-label="Select category for notification" value={notifCategory} onChange={(e) => setNotifCategory(e.target.value)} className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none">
                  {WELLBEING_CATEGORIES.map((cat) => (<option key={cat} value={cat}>{cat}</option>))}
                </select>
              </div>)}

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold mb-1.5">Type</label>
                <select aria-label="Notification type" value={notifType} onChange={(e) => setNotifType(e.target.value)} className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none">
                  <option value="info">Notice (Info)</option>
                  <option value="warning">Reminder (Warning)</option>
                  <option value="urgent">Urgent Alert</option>
                  <option value="honour">Honour / Policy</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Ticket ID (optional)</label>
                <input type="text" value={notifTicketId} onChange={(e) => setNotifTicketId(e.target.value)} placeholder="e.g. TKT-1001" className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none"/>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Subject / Title (optional)</label>
              <input type="text" value={notifTitle} onChange={(e) => setNotifTitle(e.target.value)} placeholder="e.g. Action needed for {firstName}" className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none"/>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Message</label>
              <textarea rows={4} required minLength={3} value={notifMessage} onChange={(e) => setNotifMessage(e.target.value)} placeholder="Hi {firstName}, please check your support desk update..." className="neu-inset w-full rounded-xl p-3 text-xs focus:outline-none"/>
            </div>

            <button type="submit" disabled={notifSending} className="w-full py-2.5 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50">
              <Send className="w-3.5 h-3.5"/>
              {notifSending ? 'Posting...' : 'Post Notification'}
            </button>
          </form>

          <div className="lg:col-span-7 neu-card p-5 space-y-3">
            <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white">
              Posted Admin Notifications ({sentNotifications.length})
            </h2>
            {sentNotifications.length === 0 ? (<div className="neu-inset rounded-2xl p-8 text-center space-y-1.5">
                <Bell className="w-7 h-7 text-[#646b68] mx-auto"/>
                <p className="text-xs font-semibold text-[#1c2220] dark:text-white">
                  No personalized notifications posted yet
                </p>
                <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
                  Use the composer on the left to notify any student, coordinator, or group.
                </p>
              </div>) : (<div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
                {sentNotifications.map((n) => (<div key={n._id} className="neu-inset rounded-2xl p-3.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${n.type === 'urgent'
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                        : n.type === 'warning'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200'
                            : n.type === 'honour'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                                : 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200'}`}>
                          {n.type}
                        </span>
                        <span className="text-xs font-bold text-[#1c2220] dark:text-white">
                          To: {n.user ? `${n.user.name} (${n.user.userId})` : n.audienceLabel || 'Recipient'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-[#646b68] dark:text-[#9ea7a2]">
                          {n.read ? 'Read' : 'Unread'} · {new Date(n.createdAt).toLocaleString()}
                        </span>
                        <button type="button" onClick={() => handleDeleteAdminNotification(n._id)} aria-label="Remove notification" className="p-1 rounded-full text-rose-700 hover:bg-rose-100 dark:text-rose-300 dark:hover:bg-rose-950/50 cursor-pointer">
                          <Trash2 className="w-3.5 h-3.5"/>
                        </button>
                      </div>
                    </div>
                    {n.title && (<p className="text-xs font-semibold text-[#2f5240] dark:text-emerald-300">{n.title}</p>)}
                    <p className="text-xs text-[#3b423e] dark:text-slate-200 leading-relaxed">{n.message}</p>
                  </div>))}
              </div>)}
          </div>
        </div>)}

      {/* ================= SETTINGS ================= */}
      {activeTab === 'settings' && (<AdminSettingsTab settings={settingsData} demoMode={settingsDemoMode} helplines={helplines} onSaveSettings={handleSaveSettings} onEditHelpline={openEditHelpline}/>)}

      {/* ================= AUDIT LOG ================= */}
      {activeTab === 'audit-log' && (<AdminAuditLogTab logs={auditLogs} filters={auditFilters} onChangeFilters={setAuditFilters}/>)}

      {/* ================= PROFILE ================= */}
      {activeTab === 'profile' && (<div className="space-y-5">
          <div className="neu-card p-6 flex flex-wrap items-center gap-4">
            <img src={user?.avatarUrl || '/src/assets/images/avatar_case_owner_1796925374999.jpg'} alt={user?.name} className="w-16 h-16 rounded-full object-cover ring-4 ring-[#2f5240]/20"/>
            <div>
              <h2 className="font-display font-bold text-xl text-[#1c2220] dark:text-white">
                {user?.name}
              </h2>
              <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
                Admin ID: <strong className="font-mono-num">{user?.userId}</strong> · Single Platform Administrator
              </p>
              <p className="text-xs text-[#646b68] dark:text-[#9ea7a2] mt-1">
                Email: {user?.email} · Phone: {user?.phone || 'Not set'}
              </p>
            </div>
          </div>

          <ProfilePasswordCard />
        </div>)}

      {/* ================= MODALS ================= */}
      {editingCoord && (<div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSaveCoordinator} className="neu-card max-w-md w-full p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">
                Edit Coordinator {editingCoord.userId}
              </h3>
              <button type="button" onClick={() => setEditingCoord(null)} className="neu-pill p-1.5 cursor-pointer">
                <X className="w-4 h-4"/>
              </button>
            </div>
            <input type="text" required value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Name" className="neu-inset w-full rounded-xl px-3 py-2 text-xs"/>
            <input type="email" required value={editEmail} onChange={(e) => setEditEmail(e.target.value)} placeholder="Email" className="neu-inset w-full rounded-xl px-3 py-2 text-xs"/>
            <input type="text" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} placeholder="Phone" className="neu-inset w-full rounded-xl px-3 py-2 text-xs"/>
            <select value={editCategory} onChange={(e) => setEditCategory(e.target.value)} className="neu-inset w-full rounded-xl px-3 py-2 text-xs">
              {WELLBEING_CATEGORIES.map((cat) => (<option key={cat} value={cat}>{cat}</option>))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <select value={editSeniority} onChange={(e) => setEditSeniority(e.target.value)} className="neu-inset w-full rounded-xl px-3 py-2 text-xs">
                <option value="senior">Senior</option>
                <option value="junior">Junior</option>
              </select>
              <input type="number" min={1} max={100} value={editRank} onChange={(e) => setEditRank(Number(e.target.value))} className="neu-inset w-full rounded-xl px-3 py-2 text-xs"/>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={editActive} onChange={(e) => setEditActive(e.target.checked)}/>
              Account is active
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingCoord(null)} className="px-4 py-2 rounded-full neu-pill text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-full bg-[#2f5240] text-white text-xs font-semibold cursor-pointer">
                Save Coordinator
              </button>
            </div>
          </form>
        </div>)}

      {confirmDeleteCoord && (<div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="neu-card max-w-sm w-full p-6 space-y-4">
            <h3 className="font-display font-bold text-base">
              Delete {confirmDeleteCoord.name}?
            </h3>
            <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
              Any open cases assigned to {confirmDeleteCoord.userId} will return to the Pending queue in {confirmDeleteCoord.category}.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDeleteCoord(null)} className="px-4 py-2 rounded-full neu-pill text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="button" onClick={handleDeleteCoordinator} className="px-4 py-2 rounded-full bg-rose-700 text-white text-xs font-semibold cursor-pointer">
                Delete Coordinator
              </button>
            </div>
          </div>
        </div>)}

      {editingHelpline && (<div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSaveHelpline} className="neu-card max-w-md w-full p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">Edit Helpline</h3>
              <button type="button" onClick={() => setEditingHelpline(null)} className="neu-pill p-1.5 cursor-pointer">
                <X className="w-4 h-4"/>
              </button>
            </div>
            <input type="text" required value={helpName} onChange={(e) => setHelpName(e.target.value)} placeholder="Helpline name" className="neu-inset w-full rounded-xl px-3 py-2 text-xs"/>
            <input type="text" required value={helpNumber} onChange={(e) => setHelpNumber(e.target.value)} placeholder="Phone number" className="neu-inset w-full rounded-xl px-3 py-2 text-xs"/>
            <textarea rows={2} required value={helpDesc} onChange={(e) => setHelpDesc(e.target.value)} placeholder="Description" className="neu-inset w-full rounded-xl p-3 text-xs"/>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingHelpline(null)} className="px-4 py-2 rounded-full neu-pill text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-full bg-[#2f5240] text-white text-xs font-semibold cursor-pointer">
                Save Helpline
              </button>
            </div>
          </form>
        </div>)}
    </div>);
}
