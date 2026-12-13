import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
    AlertTriangle,
    ArrowRightLeft,
    Award,
    Ban,
    CalendarClock,
    CheckCircle2,
    Eye,
    FolderKanban,
    GitBranch,
    ListChecks,
    MessageSquare,
    Pencil,
    PhoneCall,
    RefreshCw,
    RotateCcw,
    Search,
    ShieldAlert,
    ShieldCheck,
    Trash2,
    UserPlus,
    X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { StatCard } from '../components/StatCard';
import { BarChartCard } from '../components/DashboardCharts';
import { EscalatedBadge, LiveChatPanel, ProfilePasswordCard, StatusBadge, UrgencyBadge } from '../components/SharedTicketViews';
import { FAIR_HONOUR_SENTENCE, URGENCY_LEVEL_LABELS, WELLBEING_CATEGORIES } from '../types';

function getStudentObject(student) {
    if (!student || typeof student === 'string') {
        return { _id: '', name: 'Student', userId: '', email: '', phone: '', honourScore: 100 };
    }
    return student;
}

function formatAnswerValue(val) {
    if (Array.isArray(val))
        return val.join(', ');
    if (typeof val === 'boolean')
        return val ? 'Yes' : 'No';
    if (val === null || val === undefined || val === '')
        return '—';
    return String(val);
}

export function CoordinatorWorkspacePage() {
    const { user } = useAuth();
    const { searchQuery, refreshShellData, showToast } = useOutletContext();
    const [searchParams, setSearchParams] = useSearchParams();
    const tabParam = searchParams.get('tab') || 'overview';
    const activeTab = [
        'overview',
        'all-requests',
        'my-cases',
        'honour-decrease',
        'student-registration',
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
    const [requests, setRequests] = useState([]);
    const [subTasks, setSubTasks] = useState([]);
    const [myCases, setMyCases] = useState([]);
    const [assignedSubTasks, setAssignedSubTasks] = useState([]);
    const [labs, setLabs] = useState([]);
    const [viewTicket, setViewTicket] = useState(null);
    const [selectedCaseId, setSelectedCaseId] = useState('');
    const [caseActionPanel, setCaseActionPanel] = useState('chat');
    const [acceptingId, setAcceptingId] = useState('');

    // Search, Filter & Sort state for Requests & My Cases
    const [reqLocalSearch, setReqLocalSearch] = useState('');
    const [reqUrgencyFilter, setReqUrgencyFilter] = useState('all');
    const [reqStatusTagFilter, setReqStatusTagFilter] = useState('all');
    const [reqSort, setReqSort] = useState('priority');

    const [caseLocalSearch, setCaseLocalSearch] = useState('');
    const [caseStatusFilter, setCaseStatusFilter] = useState('all');
    const [caseSort, setCaseSort] = useState('newest');

    // Verified Urgency Accept Modal
    const [acceptModalTicket, setAcceptModalTicket] = useState(null);
    const [verifyDecision, setVerifyDecision] = useState('Confirm');
    const [verifyLevel, setVerifyLevel] = useState(2);
    const [verifyReason, setVerifyReason] = useState('');

    // Call / Meet / Block / Transfer / SubTask state
    const [callPhone, setCallPhone] = useState(user?.phone || '');
    const [callNote, setCallNote] = useState('');
    const [meetLabId, setMeetLabId] = useState('');
    const [meetDate, setMeetDate] = useState(() => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
    const [meetSlot, setMeetSlot] = useState('');
    const [blockReason, setBlockReason] = useState('');

    const [transferCategory, setTransferCategory] = useState('');
    const [transferReason, setTransferReason] = useState('');

    const [subTaskCategory, setSubTaskCategory] = useState('');
    const [subTaskNote, setSubTaskNote] = useState('');
    const [subTaskWaitsFor, setSubTaskWaitsFor] = useState('');
    const [subTaskResponses, setSubTaskResponses] = useState({});

    // False alert modal
    const [falseAlertTicket, setFalseAlertTicket] = useState(null);
    const [falseAlertDesc, setFalseAlertDesc] = useState('Verified non-urgent submission after coordinator review.');
    const [falseAlertPoints, setFalseAlertPoints] = useState(10);

    // Honour Request tab
    const [students, setStudents] = useState([]);
    const [honourRequests, setHonourRequests] = useState([]);
    const [hrStudentId, setHrStudentId] = useState('');
    const [hrTicketId, setHrTicketId] = useState('');
    const [hrPoints, setHrPoints] = useState(10);
    const [hrDescription, setHrDescription] = useState('');
    const [hrSaving, setHrSaving] = useState(false);

    // Student Registration tab
    const [stuName, setStuName] = useState('');
    const [stuUserId, setStuUserId] = useState('');
    const [stuEmail, setStuEmail] = useState('');
    const [stuPhone, setStuPhone] = useState('');
    const [stuCreating, setStuCreating] = useState(false);
    const [editingStudent, setEditingStudent] = useState(null);
    const [editStuName, setEditStuName] = useState('');
    const [editStuEmail, setEditStuEmail] = useState('');
    const [editStuPhone, setEditStuPhone] = useState('');
    const [editStuActive, setEditStuActive] = useState(true);
    const [confirmDeactivateStudent, setConfirmDeactivateStudent] = useState(null);

    const loadAllCoordinatorData = useCallback(async () => {
        try {
            const [ovRes, reqRes, casesRes, labsRes, stuRes, hrRes] = await Promise.all([
                api.get('/coordinator/overview'),
                api.get('/requests'),
                api.get('/my-cases'),
                api.get('/labs'),
                api.get('/students'),
                api.get('/honour-requests/mine'),
            ]);
            setOverview(ovRes.data);
            setRequests(reqRes.data.requests || []);
            setSubTasks(reqRes.data.subTasks || []);
            const fetchedCases = casesRes.data.cases || [];
            setMyCases(fetchedCases);
            setAssignedSubTasks(casesRes.data.assignedSubTasks || []);
            setSelectedCaseId((prev) => prev && fetchedCases.some((c) => c._id === prev) ? prev : fetchedCases[0]?._id || '');

            const fetchedLabs = labsRes.data.labs || [];
            setLabs(fetchedLabs);
            if (fetchedLabs.length > 0) {
                setMeetLabId((prev) => prev || fetchedLabs[0]._id);
                setMeetSlot((prev) => prev || fetchedLabs[0].availableSlots[0] || '10:00 AM - 10:30 AM');
            }
            const fetchedStudents = stuRes.data.students || [];
            setStudents(fetchedStudents);
            if (fetchedStudents.length > 0) {
                setHrStudentId((prev) => prev || fetchedStudents.find((s) => s.isActive)?.id || fetchedStudents[0].id);
            }
            setHonourRequests(hrRes.data.requests || []);
        }
        catch {
            // resilient fetch
        }
    }, []);

    useEffect(() => {
        loadAllCoordinatorData();
    }, [loadAllCoordinatorData]);

    useEffect(() => {
        const otherCats = WELLBEING_CATEGORIES.filter((c) => c !== user?.category);
        if (otherCats.length > 0) {
            setTransferCategory((prev) => prev || otherCats[0]);
            setSubTaskCategory((prev) => prev || otherCats[0]);
        }
    }, [user?.category]);

    useEffect(() => {
        if (activeTab !== 'all-requests' && activeTab !== 'my-cases')
            return;
        const timer = setInterval(loadAllCoordinatorData, 8000);
        return () => clearInterval(timer);
    }, [activeTab, loadAllCoordinatorData]);

    const selectedCase = useMemo(() => myCases.find((c) => c._id === selectedCaseId) || null, [myCases, selectedCaseId]);
    const selectedLab = useMemo(() => labs.find((l) => l._id === meetLabId) || labs[0] || null, [labs, meetLabId]);

    const openAcceptUrgencyModal = (ticket) => {
        setAcceptModalTicket(ticket);
        setVerifyDecision('Confirm');
        setVerifyLevel(ticket.claimedUrgencyLevel || ticket.urgencyLevel || 2);
        setVerifyReason('');
    };

    const handleConfirmVerifiedAccept = async (e) => {
        e.preventDefault();
        if (!acceptModalTicket)
            return;
        if ((verifyDecision === 'Raise' || verifyDecision === 'Lower') && verifyReason.trim().length < 3) {
            showToast({ title: 'Reason Required', body: 'Please write a brief reason when raising or lowering urgency.' });
            return;
        }
        setAcceptingId(acceptModalTicket._id);
        try {
            const res = await api.post(`/requests/${acceptModalTicket._id}/accept`, {
                decision: verifyDecision,
                verifiedLevel: verifyLevel,
                urgencyReason: verifyReason.trim(),
            });
            const accepted = res.data.ticket;
            setAcceptModalTicket(null);
            setViewTicket(null);
            await loadAllCoordinatorData();
            refreshShellData();
            setSelectedCaseId(accepted._id);
            setTab('my-cases');
            showToast({
                title: 'Case Accepted & Urgency Verified',
                body: `${accepted.ticketId} set to ${URGENCY_LEVEL_LABELS[accepted.urgencyLevel] || 'Medium'} (${accepted.urgencyStatus}).`,
            });
        }
        catch (err) {
            const msg = err?.response?.data?.error || 'Could not accept this request.';
            showToast({ title: 'Queue Notice', body: msg });
            await loadAllCoordinatorData();
        }
        finally {
            setAcceptingId('');
        }
    };

    const handleAcceptSubTask = async (subTaskId) => {
        try {
            await api.post(`/subtasks/${subTaskId}/accept`);
            await loadAllCoordinatorData();
            refreshShellData();
            setTab('my-cases');
            showToast({ title: 'Support Request Accepted', body: 'You can now respond and complete this cross-category task under My Cases.' });
        }
        catch (err) {
            const msg = err?.response?.data?.error || 'Could not accept support request.';
            showToast({ title: 'Notice', body: msg });
        }
    };

    const handleCompleteSubTask = async (subTaskId, status) => {
        const resp = (subTaskResponses[subTaskId] || '').trim();
        if (resp.length < 3) {
            showToast({ title: 'Summary Required', body: 'Please write a short response summary before finishing this support task.' });
            return;
        }
        try {
            await api.post(`/subtasks/${subTaskId}/complete`, { status, response: resp });
            await loadAllCoordinatorData();
            refreshShellData();
            showToast({ title: `Support Task ${status}`, body: 'The owning coordinator and student were updated.' });
        }
        catch (err) {
            const msg = err?.response?.data?.error || 'Could not update support task.';
            showToast({ title: 'Error', body: msg });
        }
    };

    const handleTransferCase = async (e) => {
        e.preventDefault();
        if (!selectedCase || !transferCategory)
            return;
        try {
            await api.post(`/cases/${selectedCase._id}/transfer`, {
                toCategory: transferCategory,
                reason: transferReason.trim(),
            });
            setTransferReason('');
            await loadAllCoordinatorData();
            refreshShellData();
            showToast({ title: 'Case Transferred', body: `${selectedCase.ticketId} moved to ${transferCategory} with all chats and answers preserved.` });
        }
        catch (err) {
            const msg = err?.response?.data?.error || 'Could not transfer case.';
            showToast({ title: 'Transfer Error', body: msg });
        }
    };

    const handleCreateSubTask = async (e) => {
        e.preventDefault();
        if (!selectedCase || !subTaskCategory)
            return;
        try {
            await api.post(`/cases/${selectedCase._id}/subtasks`, {
                category: subTaskCategory,
                note: subTaskNote.trim(),
                waitsFor: subTaskWaitsFor || undefined,
            });
            setSubTaskNote('');
            setSubTaskWaitsFor('');
            await loadAllCoordinatorData();
            refreshShellData();
            showToast({
                title: 'Support Request Sent',
                body: selectedCase.shareConsent === 'ask_first'
                    ? `Student was asked to approve sharing with ${subTaskCategory}.`
                    : `${subTaskCategory} coordinators were notified.`,
            });
        }
        catch (err) {
            const msg = err?.response?.data?.error || 'Could not create support request.';
            showToast({ title: 'Error', body: msg });
        }
    };

    const handleLogCall = async (e) => {
        e.preventDefault();
        if (!selectedCase)
            return;
        try {
            await api.post(`/cases/${selectedCase._id}/call`, {
                phone: callPhone.trim() || user?.phone || 'Campus Desk',
                note: callNote.trim() || 'Coordinator logged a phone call with the student.',
            });
            setCallNote('');
            await loadAllCoordinatorData();
            showToast({ title: 'Call Logged', body: `Call details shared on ${selectedCase.ticketId}.` });
        }
        catch (err) {
            showToast({ title: 'Error', body: err?.response?.data?.error || 'Could not save call update.' });
        }
    };

    const handleScheduleMeet = async (e) => {
        e.preventDefault();
        if (!selectedCase || !meetLabId || !meetDate || !meetSlot)
            return;
        try {
            await api.post(`/cases/${selectedCase._id}/meet`, { labId: meetLabId, date: meetDate, slot: meetSlot });
            await loadAllCoordinatorData();
            showToast({ title: 'Meeting Scheduled', body: `Scheduled ${selectedLab?.name || 'Lab'} on ${meetDate} (${meetSlot}).` });
        }
        catch (err) {
            showToast({ title: 'Error', body: err?.response?.data?.error || 'Could not schedule meeting.' });
        }
    };

    const handleBlockCase = async (disposition) => {
        if (!selectedCase)
            return;
        if (!blockReason.trim() || blockReason.trim().length < 4) {
            showToast({ title: 'Reason Required', body: 'Please write a short reason before blocking or returning this request.' });
            return;
        }
        try {
            await api.post(`/cases/${selectedCase._id}/block`, { reason: blockReason.trim(), disposition });
            setBlockReason('');
            await loadAllCoordinatorData();
            refreshShellData();
            showToast({
                title: disposition === 'return' ? 'Returned to Queue' : 'Case Closed as Blocked',
                body: disposition === 'return' ? `${selectedCase.ticketId} returned to All Requests.` : `${selectedCase.ticketId} marked Blocked.`,
            });
        }
        catch (err) {
            showToast({ title: 'Error', body: err?.response?.data?.error || 'Action failed.' });
        }
    };

    const handleResolveCase = async () => {
        if (!selectedCase)
            return;
        try {
            await api.post(`/cases/${selectedCase._id}/resolve`);
            await loadAllCoordinatorData();
            refreshShellData();
            showToast({ title: 'Case Resolved', body: `${selectedCase.ticketId} marked Resolved.` });
        }
        catch (err) {
            showToast({ title: 'Cannot Resolve Yet', body: err?.response?.data?.error || 'Could not resolve case.' });
        }
    };

    const handleSubmitFalseAlert = async (e) => {
        e.preventDefault();
        if (!falseAlertTicket)
            return;
        try {
            const res = await api.post(`/urgent/${falseAlertTicket._id}/false-alert`, {
                description: falseAlertDesc.trim(),
                points: falseAlertPoints,
            });
            setFalseAlertTicket(null);
            await loadAllCoordinatorData();
            showToast({
                title: res.data.warningOnly ? 'Gentle Warning Sent (0 pts)' : 'Sent to Admin Review',
                body: res.data.message || 'False alert policy action recorded.',
            });
        }
        catch (err) {
            showToast({ title: 'Policy Notice', body: err?.response?.data?.error || 'Could not submit false alert review.' });
        }
    };

    const handleSubmitHonourRequest = async (e) => {
        e.preventDefault();
        setHrSaving(true);
        try {
            await api.post('/honour-requests', {
                studentId: hrStudentId,
                ticketId: hrTicketId || undefined,
                points: Math.min(10, Math.max(1, hrPoints)),
                description: hrDescription.trim(),
            });
            setHrDescription('');
            setHrTicketId('');
            await loadAllCoordinatorData();
            showToast({ title: 'Honour Decrease Requested', body: 'Request sent to Admin (max 10 pts). No score changes until Admin approves.' });
        }
        catch (err) {
            showToast({ title: 'Policy Block', body: err?.response?.data?.error || 'Could not create request.' });
        }
        finally {
            setHrSaving(false);
        }
    };

    const handleCreateStudent = async (e) => {
        e.preventDefault();
        setStuCreating(true);
        try {
            const res = await api.post('/students', {
                name: stuName.trim(),
                userId: stuUserId.trim() || undefined,
                email: stuEmail.trim(),
                phone: stuPhone.trim(),
            });
            setStuName('');
            setStuUserId('');
            setStuEmail('');
            setStuPhone('');
            await loadAllCoordinatorData();
            showToast({
                title: 'Student Account Created',
                body: res.data.emailStatus?.sent ? `Credentials emailed to ${res.data.student.email}.` : 'Credentials generated (DEMO_MODE toast & server console).',
                credentials: res.data.demoCredentials,
            });
        }
        catch (err) {
            showToast({ title: 'Registration Error', body: err?.response?.data?.error || 'Could not register student.' });
        }
        finally {
            setStuCreating(false);
        }
    };

    const handleUpdateStudent = async (e) => {
        e.preventDefault();
        if (!editingStudent)
            return;
        try {
            await api.put(`/students/${editingStudent.id}`, {
                name: editStuName.trim(),
                email: editStuEmail.trim(),
                phone: editStuPhone.trim(),
                isActive: editStuActive,
            });
            setEditingStudent(null);
            await loadAllCoordinatorData();
            showToast({ title: 'Student Updated', body: `${editStuName} was updated.` });
        }
        catch (err) {
            showToast({ title: 'Update Error', body: err?.response?.data?.error || 'Could not update student.' });
        }
    };

    const handleSoftDeleteStudent = async () => {
        if (!confirmDeactivateStudent)
            return;
        try {
            await api.delete(`/students/${confirmDeactivateStudent.id}`);
            setConfirmDeactivateStudent(null);
            await loadAllCoordinatorData();
            showToast({ title: 'Student Deactivated', body: `${confirmDeactivateStudent.name} deactivated.` });
        }
        catch {
            showToast({ title: 'Error', body: 'Could not deactivate student.' });
        }
    };

    const openEditStudentModal = (st) => {
        setEditingStudent(st);
        setEditStuName(st.name);
        setEditStuEmail(st.email);
        setEditStuPhone(st.phone || '');
        setEditStuActive(st.isActive);
    };

    const combinedReqQuery = (reqLocalSearch || searchQuery).trim().toLowerCase();
    const filteredRequests = useMemo(() => {
        let list = requests.filter((r) => {
            if (reqUrgencyFilter !== 'all' && String(r.urgencyLevel) !== reqUrgencyFilter)
                return false;
            if (reqStatusTagFilter === 'escalated' && !r.escalated)
                return false;
            if (reqStatusTagFilter === 'emergency' && !r.isEmergencyPinned && r.urgencyLevel < 4)
                return false;
            if (!combinedReqQuery)
                return true;
            const st = getStudentObject(r.student);
            return (r.ticketId.toLowerCase().includes(combinedReqQuery) ||
                st.name.toLowerCase().includes(combinedReqQuery) ||
                st.userId.toLowerCase().includes(combinedReqQuery) ||
                r.description.toLowerCase().includes(combinedReqQuery));
        });
        if (reqSort === 'newest')
            list = [...list].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        else if (reqSort === 'oldest')
            list = [...list].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        return list;
    }, [requests, combinedReqQuery, reqUrgencyFilter, reqStatusTagFilter, reqSort]);

    const combinedCaseQuery = (caseLocalSearch || searchQuery).trim().toLowerCase();
    const filteredCases = useMemo(() => {
        let list = myCases.filter((c) => {
            if (caseStatusFilter !== 'all' && c.status !== caseStatusFilter)
                return false;
            if (!combinedCaseQuery)
                return true;
            const st = getStudentObject(c.student);
            return (c.ticketId.toLowerCase().includes(combinedCaseQuery) ||
                st.name.toLowerCase().includes(combinedCaseQuery) ||
                st.userId.toLowerCase().includes(combinedCaseQuery) ||
                c.description.toLowerCase().includes(combinedCaseQuery));
        });
        if (caseSort === 'oldest')
            list = [...list].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        else if (caseSort === 'urgency')
            list = [...list].sort((a, b) => b.urgencyLevel - a.urgencyLevel);
        else
            list = [...list].sort((a, b) => new Date(b.acceptedAt || b.createdAt).getTime() - new Date(a.acceptedAt || a.createdAt).getTime());
        return list;
    }, [myCases, combinedCaseQuery, caseStatusFilter, caseSort]);

    const filteredStudents = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q)
            return students;
        return students.filter((s) => s.name.toLowerCase().includes(q) || s.userId.toLowerCase().includes(q) || s.email.toLowerCase().includes(q));
    }, [students, searchQuery]);

    const studentCasesForHr = useMemo(() => {
        if (!hrStudentId)
            return myCases;
        return myCases.filter((c) => getStudentObject(c.student)._id === hrStudentId);
    }, [myCases, hrStudentId]);

    const selectedHrTicket = useMemo(() => studentCasesForHr.find((c) => c._id === hrTicketId) || null, [studentCasesForHr, hrTicketId]);
    const weeklyBarData = useMemo(() => (overview?.byWeek || []).map((w) => ({ name: w.week, count: w.handled })), [overview]);

    return (<div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#2f5240] dark:text-emerald-300">
            {user?.category || 'Coordinator'} Desk · {user?.seniority === 'senior' ? 'Senior' : 'Junior'} Coordinator · Duty: {user?.dutyStatus || 'Available'}
          </p>
          <h1 className="font-display font-bold text-2xl text-[#1c2220] dark:text-white">
            {activeTab === 'overview' && 'Coordinator Overview'}
            {activeTab === 'all-requests' && `${user?.category || 'Category'} Requests`}
            {activeTab === 'my-cases' && 'My Accepted Cases'}
            {activeTab === 'honour-decrease' && 'Honour Score Decrease'}
            {activeTab === 'student-registration' && 'Student Registration'}
            {activeTab === 'profile' && 'Coordinator Profile'}
          </h1>
        </div>

        <button type="button" onClick={loadAllCoordinatorData} className="neu-pill px-4 py-2 text-xs font-semibold text-[#1c2220] dark:text-white flex items-center gap-2 cursor-pointer">
          <RefreshCw className="w-3.5 h-3.5"/>
          Refresh
        </button>
      </div>

      {/* ================= OVERVIEW ================= */}
      {activeTab === 'overview' && (<div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard title="Pending Requests" value={overview?.stats.pendingRequests ?? requests.length} changeText={`${overview?.stats.escalatedPendingCount ?? 0} escalated`} trend={overview?.stats.escalatedPendingCount ? 'down' : 'neutral'} sparkData={[3, 5, 4, 6, 5, overview?.stats.pendingRequests ?? 2]}/>
            <StatCard title="My Open Workload" value={overview?.stats.openCases ?? 0} changeText="Active accepted cases" trend="up" sparkData={[1, 2, 2, 3, 2, overview?.stats.openCases ?? 1]}/>
            <StatCard title="Avg First Response" value={`${overview?.stats.avgFirstResponseMinutes ?? 0} min`} changeText="Submission → accept/reply" trend="up" sparkData={[25, 22, 18, 16, 15, overview?.stats.avgFirstResponseMinutes ?? 15]}/>
            <StatCard title="SubTasks Waiting" value={overview?.stats.subTasksWaitingOnMe ?? 0} changeText="Cross-category requests" trend="neutral" sparkData={[0, 1, 1, 2, 1, overview?.stats.subTasksWaitingOnMe ?? 0]}/>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            <div className="xl:col-span-2">
              <BarChartCard data={weeklyBarData} title="Cases Handled Over Recent Weeks"/>
            </div>

            <div className="neu-card p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <h3 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white">
                  Queue Quick Actions
                </h3>
                <p className="text-xs text-[#646b68] dark:text-[#9ea7a2] leading-relaxed">
                  Your queue shows <strong>{user?.category}</strong> tickets plus consented cross-category support requests. Accepting a ticket verifies urgency transparently.
                </p>
                <div className="neu-inset rounded-xl p-2.5 text-[11px] flex justify-between">
                  <span>Resolved by me: <strong>{overview?.stats.resolvedByMe ?? 0}</strong></span>
                  <span>Blocked: <strong>{overview?.stats.blockedByMe ?? 0}</strong></span>
                </div>
              </div>

              <div className="space-y-2">
                <button type="button" onClick={() => setTab('all-requests')} className="w-full py-2.5 px-4 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer">
                  <ListChecks className="w-4 h-4"/>
                  Open All Requests ({(overview?.stats.pendingRequests ?? requests.length) + subTasks.length})
                </button>
                <button type="button" onClick={() => setTab('my-cases')} className="w-full py-2.5 px-4 rounded-full neu-pill text-xs font-semibold text-[#1c2220] dark:text-white flex items-center justify-center gap-2 cursor-pointer">
                  <FolderKanban className="w-4 h-4"/>
                  Go to My Cases ({myCases.length})
                </button>
              </div>
            </div>
          </div>
        </div>)}

      {/* ================= ALL REQUESTS ================= */}
      {activeTab === 'all-requests' && (<div className="space-y-5">
          {/* Linked Cross-Category Support SubTasks Waiting */}
          {subTasks.length > 0 && (<div className="neu-card p-5 space-y-3 border border-[#2f5240]/25">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-[#2f5240] dark:text-emerald-300"/>
                  Cross-Category Support Requests ({subTasks.length})
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-[#e3ebdf] dark:bg-emerald-950/60 text-[#2f5240] dark:text-emerald-300 text-[11px] font-semibold">
                  Support request
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {subTasks.map((st) => (<div key={st._id} className={`neu-inset rounded-2xl p-4 space-y-2 ${st.isBlocking ? 'ring-2 ring-rose-500/70' : ''}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-[#2f5240] text-white text-[10px] font-semibold">
                          Support request
                        </span>
                        <span className="font-mono-num text-xs font-bold">{st.ticket?.ticketId}</span>
                        {st.escalated && <EscalatedBadge />}
                      </div>
                      <UrgencyBadge level={st.ticket?.urgencyLevel || 2}/>
                    </div>
                    <p className="text-xs font-semibold text-[#1c2220] dark:text-white">
                      From {st.requestedBy?.name} ({st.requestedBy?.category})
                    </p>
                    <p className="text-xs text-[#3b423e] dark:text-slate-200">{st.note}</p>
                    {st.ticket?.shareConsent === 'full' && st.ticket?.description && (
                      <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2] italic">
                        Shared context: {st.ticket.description}
                      </p>
                    )}
                    {st.waitsFor && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold">
                        Depends on: {st.waitsFor.category} ({st.waitsFor.status})
                      </p>
                    )}
                    <div className="pt-1 flex justify-end">
                      <button type="button" onClick={() => handleAcceptSubTask(st._id)} className="px-4 py-1.5 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-xs font-semibold cursor-pointer">
                        Accept Support Task
                      </button>
                    </div>
                  </div>))}
              </div>
            </div>)}

          <div className="neu-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white">
                  Pending {user?.category} Queue
                </h2>
                <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
                  Ordered by emergency pin, escalation, verified urgency level, and priority score.
                </p>
              </div>
              <span className="text-xs font-semibold px-3 py-1 rounded-full neu-inset text-[#2f5240] dark:text-emerald-300">
                {filteredRequests.length} waiting
              </span>
            </div>

            {/* Search, Filter & Sort Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#7a817e] absolute left-3 top-1/2 -translate-y-1/2"/>
                <input type="search" value={reqLocalSearch} onChange={(e) => setReqLocalSearch(e.target.value)} placeholder="Search ticket ID or student..." className="neu-inset w-full rounded-full pl-8 pr-3 py-1.5 text-xs focus:outline-none"/>
              </div>
              <select aria-label="Filter by urgency" value={reqUrgencyFilter} onChange={(e) => setReqUrgencyFilter(e.target.value)} className="neu-inset rounded-full px-3 py-1.5 text-xs focus:outline-none">
                <option value="all">All Urgency Levels</option>
                <option value="4">Emergency (Level 4)</option>
                <option value="3">High (Level 3)</option>
                <option value="2">Medium (Level 2)</option>
                <option value="1">Low (Level 1)</option>
              </select>
              <select aria-label="Filter by queue tag" value={reqStatusTagFilter} onChange={(e) => setReqStatusTagFilter(e.target.value)} className="neu-inset rounded-full px-3 py-1.5 text-xs focus:outline-none">
                <option value="all">All Status Tags</option>
                <option value="escalated">Escalated Only</option>
                <option value="emergency">Emergency / High Risk</option>
              </select>
              <select aria-label="Sort requests" value={reqSort} onChange={(e) => setReqSort(e.target.value)} className="neu-inset rounded-full px-3 py-1.5 text-xs focus:outline-none">
                <option value="priority">Sort: Priority Rank</option>
                <option value="newest">Sort: Newest First</option>
                <option value="oldest">Sort: Oldest First</option>
              </select>
            </div>

            {filteredRequests.length === 0 ? (<div className="neu-inset rounded-2xl p-8 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-[#2f5240] dark:text-emerald-400 mx-auto"/>
                <p className="text-sm font-semibold text-[#1c2220] dark:text-white">
                  No pending requests match your filters
                </p>
              </div>) : (<div className="overflow-x-auto">
                <table className="w-full text-left border-separate border-spacing-y-2">
                  <thead>
                    <tr className="text-[11px] font-semibold text-[#646b68] dark:text-[#9ea7a2] uppercase">
                      <th className="px-3 py-2">Ticket</th>
                      <th className="px-3 py-2">Student</th>
                      <th className="px-3 py-2">Urgency</th>
                      <th className="px-3 py-2">Why This Rank</th>
                      <th className="px-3 py-2">Submitted</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRequests.map((ticket) => {
                        const st = getStudentObject(ticket.student);
                        return (<tr key={ticket._id} className={`neu-inset text-xs ${ticket.isEmergencyPinned || ticket.escalated ? 'ring-2 ring-rose-500/60' : ''}`}>
                          <td className="px-3 py-3 rounded-l-xl font-mono-num font-bold text-[#1c2220] dark:text-white whitespace-nowrap">
                            <div className="flex flex-col gap-1">
                              <span>{ticket.ticketId}</span>
                              {ticket.escalated && <EscalatedBadge />}
                              {ticket.isEmergencyPinned && (<span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-semibold w-fit">
                                  <ShieldAlert className="w-3 h-3"/>
                                  Emergency Fallback
                                </span>)}
                              {ticket.transferCount > 0 && (<span className="inline-block px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200 text-[10px] font-semibold w-fit">
                                  Transferred ({ticket.transferCount})
                                </span>)}
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <p className="font-semibold text-[#1c2220] dark:text-white">{st.name}</p>
                            <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2] font-mono-num">
                              {st.userId}{st.identityMasked ? ' · ID-only privacy' : ''}
                            </p>
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-col gap-1">
                              <UrgencyBadge level={ticket.urgencyLevel}/>
                              <span className="text-[10px] text-[#646b68] dark:text-[#9ea7a2] font-mono-num">
                                Score {ticket.priorityScore} · {ticket.urgencyStatus || 'Unreviewed'}
                              </span>
                            </div>
                          </td>
                          <td className="px-3 py-3 max-w-xs text-[#4a524e] dark:text-slate-300">
                            {ticket.rankReason}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap text-[#646b68] dark:text-[#9ea7a2]">
                            {new Date(ticket.createdAt).toLocaleDateString()}
                          </td>
                          <td className="px-3 py-3 rounded-r-xl text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button type="button" onClick={() => setViewTicket(ticket)} className="px-3 py-1.5 rounded-full neu-pill text-xs font-semibold text-[#1c2220] dark:text-white inline-flex items-center gap-1 cursor-pointer">
                                <Eye className="w-3.5 h-3.5"/>
                                View
                              </button>
                              <button type="button" disabled={acceptingId === ticket._id} onClick={() => openAcceptUrgencyModal(ticket)} className="px-3.5 py-1.5 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-xs font-semibold cursor-pointer disabled:opacity-50">
                                {acceptingId === ticket._id ? 'Accepting...' : 'Accept'}
                              </button>
                            </div>
                          </td>
                        </tr>);
                    })}
                  </tbody>
                </table>
              </div>)}
          </div>
        </div>)}

      {/* ================= MY CASES ================= */}
      {activeTab === 'my-cases' && (<div className="space-y-5">
          {assignedSubTasks.length > 0 && (<div className="neu-card p-5 space-y-3 border border-[#2f5240]/20">
              <h2 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-[#2f5240] dark:text-emerald-300"/>
                My Cross-Category Support Tasks ({assignedSubTasks.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {assignedSubTasks.map((st) => (<div key={st._id} className="neu-inset rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-xs font-bold">{st.ticket?.ticketId}</span>
                        <StatusBadge status={st.status}/>
                        {st.isBlocking && <EscalatedBadge />}
                      </div>
                      <span className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
                        Owner: {st.requestedBy?.name}
                      </span>
                    </div>
                    <p className="text-xs text-[#1c2220] dark:text-white">{st.note}</p>
                    {st.status === 'Accepted' ? (<div className="space-y-2">
                        <input type="text" placeholder="Write completion summary or guidance..." value={subTaskResponses[st._id] || ''} onChange={(e) => setSubTaskResponses((p) => ({ ...p, [st._id]: e.target.value }))} className="neu-card w-full rounded-xl px-3 py-1.5 text-xs focus:outline-none"/>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => handleCompleteSubTask(st._id, 'Done')} className="px-3.5 py-1.5 rounded-full bg-emerald-700 text-white text-xs font-semibold cursor-pointer">
                            Mark Done
                          </button>
                          <button type="button" onClick={() => handleCompleteSubTask(st._id, 'Declined')} className="px-3.5 py-1.5 rounded-full bg-rose-700 text-white text-xs font-semibold cursor-pointer">
                            Decline
                          </button>
                        </div>
                      </div>) : (<p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
                        Response: <strong>{st.response}</strong>
                      </p>)}
                  </div>))}
              </div>
            </div>)}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-4 neu-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white">
                  My Cases ({filteredCases.length})
                </h2>
              </div>

              <div className="space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#7a817e] absolute left-3 top-1/2 -translate-y-1/2"/>
                  <input type="search" value={caseLocalSearch} onChange={(e) => setCaseLocalSearch(e.target.value)} placeholder="Search my cases..." className="neu-inset w-full rounded-full pl-8 pr-3 py-1.5 text-xs focus:outline-none"/>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select aria-label="Filter cases by status" value={caseStatusFilter} onChange={(e) => setCaseStatusFilter(e.target.value)} className="neu-inset rounded-full px-2.5 py-1 text-[11px] focus:outline-none">
                    <option value="all">All Statuses</option>
                    <option value="Accepted">Accepted</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Blocked">Blocked</option>
                  </select>
                  <select aria-label="Sort my cases" value={caseSort} onChange={(e) => setCaseSort(e.target.value)} className="neu-inset rounded-full px-2.5 py-1 text-[11px] focus:outline-none">
                    <option value="newest">Newest</option>
                    <option value="oldest">Oldest</option>
                    <option value="urgency">Urgency</option>
                  </select>
                </div>
              </div>

              {filteredCases.length === 0 ? (<div className="neu-inset rounded-2xl p-5 text-center space-y-2">
                  <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">No matching cases.</p>
                </div>) : (<div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                  {filteredCases.map((c) => {
                        const st = getStudentObject(c.student);
                        const active = selectedCase?._id === c._id;
                        return (<button key={c._id} type="button" onClick={() => setSelectedCaseId(c._id)} className={`w-full text-left p-3.5 rounded-2xl transition-all cursor-pointer ${active ? 'bg-[#2f5240] text-white shadow-md' : 'neu-inset hover:bg-white/40 dark:hover:bg-white/5'}`}>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-mono-num text-xs font-bold">{c.ticketId}</span>
                          <StatusBadge status={c.status}/>
                        </div>
                        <p className={`text-xs font-semibold truncate ${active ? 'text-white' : 'text-[#1c2220] dark:text-white'}`}>
                          {st.name} ({st.userId})
                        </p>
                        <p className={`text-[11px] line-clamp-2 mt-0.5 ${active ? 'text-emerald-100' : 'text-[#646b68] dark:text-[#9ea7a2]'}`}>
                          {c.description}
                        </p>
                      </button>);
                    })}
                </div>)}
            </div>

            <div className="lg:col-span-8 space-y-4">
              {!selectedCase ? (<div className="neu-card p-8 text-center text-xs text-[#646b68] dark:text-[#9ea7a2]">
                  Select a case on the left to chat, call, meet, transfer, request support, or mark resolved.
                </div>) : (<div className="neu-card p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num font-bold text-sm text-[#2f5240] dark:text-emerald-300">
                          {selectedCase.ticketId}
                        </span>
                        <StatusBadge status={selectedCase.status}/>
                        <UrgencyBadge level={selectedCase.urgencyLevel}/>
                        {selectedCase.urgencyStatus && selectedCase.urgencyStatus !== 'Unreviewed' && (<span className="px-2 py-0.5 rounded-full bg-[#e3ebdf] dark:bg-emerald-950/60 text-[#2f5240] dark:text-emerald-300 text-[10px] font-semibold">
                            Urgency {selectedCase.urgencyStatus}
                          </span>)}
                        {selectedCase.isPenaltyBlocked && (<span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200 text-[10px] font-semibold">
                            <ShieldCheck className="w-3 h-3"/>
                            Penalty Protected
                          </span>)}
                      </div>
                      <h3 className="font-display font-bold text-lg text-[#1c2220] dark:text-white mt-1">
                        {getStudentObject(selectedCase.student).name}{' '}
                        <span className="text-xs font-normal text-[#646b68] dark:text-[#9ea7a2]">
                          ({getStudentObject(selectedCase.student).userId})
                        </span>
                      </h3>
                      <p className="text-xs text-[#646b68] dark:text-[#9ea7a2] mt-0.5">
                        Phone: <strong className="text-[#1c2220] dark:text-white">{getStudentObject(selectedCase.student).phone || 'Hidden'}</strong> · Email:{' '}
                        {getStudentObject(selectedCase.student).email || 'Hidden'} · Honour Score:{' '}
                        <strong className="font-mono-num">{getStudentObject(selectedCase.student).honourScore ?? 100}/100</strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {selectedCase.status !== 'Resolved' && selectedCase.status !== 'Blocked' && (<button type="button" disabled={selectedCase.hasOpenSubTasks} title={selectedCase.hasOpenSubTasks ? 'Resolve is locked while linked SubTasks are still Pending or Accepted' : 'Mark case resolved'} onClick={handleResolveCase} className="px-4 py-2 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed">
                          <CheckCircle2 className="w-3.5 h-3.5"/>
                          Mark resolved
                        </button>)}
                      {selectedCase.isUrgentReminder && !selectedCase.isPenaltyBlocked && (<button type="button" onClick={() => setFalseAlertTicket(selectedCase)} className="px-3.5 py-2 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                          <AlertTriangle className="w-3.5 h-3.5"/>
                          Mark as false alert
                        </button>)}
                    </div>
                  </div>

                  {selectedCase.hasOpenSubTasks && (<p className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/50 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                      This ticket cannot be marked Resolved while linked cross-category SubTasks remain Pending or Accepted.
                    </p>)}

                  <div className="neu-inset rounded-2xl p-4 space-y-2">
                    <p className="text-xs font-semibold text-[#1c2220] dark:text-white">Student Statement</p>
                    <p className="text-xs text-[#3b423e] dark:text-slate-200 leading-relaxed">{selectedCase.description}</p>
                    <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
                      Rank note: {selectedCase.rankReason}
                      {selectedCase.urgencyReason ? ` · Review note: ${selectedCase.urgencyReason}` : ''}
                    </p>
                    {Object.keys(selectedCase.formAnswers || {}).length > 0 && (<div className="pt-2 border-t border-black/10 dark:border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {Object.entries(selectedCase.formAnswers).map(([k, v]) => (<div key={k} className="text-[11px]">
                            <span className="text-[#646b68] dark:text-[#9ea7a2] capitalize">{k.replace(/([A-Z])/g, ' $1')}: </span>
                            <span className="font-semibold text-[#1c2220] dark:text-white">{formatAnswerValue(v)}</span>
                          </div>))}
                      </div>)}
                  </div>

                  {/* Linked SubTasks on this case */}
                  {(selectedCase.subTasks || []).length > 0 && (<div className="neu-inset rounded-2xl p-4 space-y-2">
                      <p className="text-xs font-semibold text-[#1c2220] dark:text-white flex items-center gap-1.5">
                        <GitBranch className="w-3.5 h-3.5 text-[#2f5240] dark:text-emerald-300"/>
                        Linked Cross-Category Support ({selectedCase.subTasks.length})
                      </p>
                      <div className="space-y-2">
                        {selectedCase.subTasks.map((st) => (<div key={st._id} className={`neu-card rounded-xl p-3 text-xs space-y-1 ${st.isBlocking ? 'ring-2 ring-rose-500/60' : ''}`}>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-[#1c2220] dark:text-white">
                                {st.category} {st.acceptedBy ? `· ${st.acceptedBy.name}` : ''}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {st.isBlocking && <EscalatedBadge />}
                                {!st.consentApproved && !st.consentDeclined && (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-semibold">
                                    Awaiting student consent
                                  </span>
                                )}
                                <StatusBadge status={st.status}/>
                              </div>
                            </div>
                            <p className="text-[#4a524e] dark:text-slate-300">{st.note}</p>
                            {st.waitsFor && (<p className="text-[11px] text-amber-700 dark:text-amber-300">
                                Waits for: {st.waitsFor.category} ({st.waitsFor.status})
                              </p>)}
                            {st.response && (<p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">
                                Team response: {st.response}
                              </p>)}
                          </div>))}
                      </div>
                    </div>)}

                  {/* Action Tabs */}
                  <div className="flex flex-wrap gap-2">
                    {[
                        { id: 'chat', label: 'Chat', icon: MessageSquare },
                        { id: 'call', label: 'Call', icon: PhoneCall },
                        { id: 'meet', label: 'Meet', icon: CalendarClock },
                        { id: 'subtask', label: 'Request Support', icon: GitBranch },
                        { id: 'transfer', label: 'Transfer', icon: ArrowRightLeft },
                        { id: 'block', label: 'Block', icon: Ban },
                    ].map((action) => {
                        const Icon = action.icon;
                        const active = caseActionPanel === action.id;
                        return (<button key={action.id} type="button" onClick={() => setCaseActionPanel(action.id)} className={`px-3.5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${active ? 'bg-[#2f5240] text-white' : 'neu-pill text-[#1c2220] dark:text-white'}`}>
                          <Icon className="w-3.5 h-3.5"/>
                          {action.label}
                        </button>);
                    })}
                  </div>

                  {caseActionPanel === 'chat' && (<LiveChatPanel ticketId={selectedCase._id} viewerRole="coordinator" canReply={selectedCase.status !== 'Blocked'}/>)}

                  {caseActionPanel === 'call' && (<form onSubmit={handleLogCall} className="neu-inset rounded-2xl p-4 space-y-3">
                      <p className="text-xs font-semibold text-[#1c2220] dark:text-white">Share Call Details &amp; Log Outreach</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input type="text" value={callPhone} onChange={(e) => setCallPhone(e.target.value)} placeholder="Your phone / extension" className="neu-card px-3 py-2 rounded-xl text-xs focus:outline-none"/>
                        <input type="text" value={callNote} onChange={(e) => setCallNote(e.target.value)} placeholder="Call summary or time you will call" className="neu-card px-3 py-2 rounded-xl text-xs focus:outline-none"/>
                      </div>
                      <button type="submit" className="px-4 py-2 rounded-full bg-[#2f5240] text-white text-xs font-semibold cursor-pointer">
                        Send Call Info to Student
                      </button>
                    </form>)}

                  {caseActionPanel === 'meet' && (<form onSubmit={handleScheduleMeet} className="neu-inset rounded-2xl p-4 space-y-3">
                      <p className="text-xs font-semibold text-[#1c2220] dark:text-white">Schedule In-Person Campus Meeting</p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <select aria-label="Select lab or room" value={meetLabId} onChange={(e) => {
                        const id = e.target.value;
                        setMeetLabId(id);
                        const found = labs.find((l) => l._id === id);
                        if (found?.availableSlots?.[0])
                            setMeetSlot(found.availableSlots[0]);
                    }} className="neu-card px-3 py-2 rounded-xl text-xs focus:outline-none">
                          {labs.map((lab) => (<option key={lab._id} value={lab._id}>{lab.name} ({lab.location})</option>))}
                        </select>
                        <input type="date" aria-label="Meeting date" value={meetDate} onChange={(e) => setMeetDate(e.target.value)} className="neu-card px-3 py-2 rounded-xl text-xs focus:outline-none"/>
                        <select aria-label="Time slot" value={meetSlot} onChange={(e) => setMeetSlot(e.target.value)} className="neu-card px-3 py-2 rounded-xl text-xs focus:outline-none">
                          {(selectedLab?.availableSlots || ['10:00 AM - 10:30 AM']).map((slot) => (<option key={slot} value={slot}>{slot}</option>))}
                        </select>
                      </div>
                      <button type="submit" className="px-4 py-2 rounded-full bg-[#2f5240] text-white text-xs font-semibold cursor-pointer">
                        Confirm Meeting Slot
                      </button>
                    </form>)}

                  {caseActionPanel === 'subtask' && (<form onSubmit={handleCreateSubTask} className="neu-inset rounded-2xl p-4 space-y-3">
                      <p className="text-xs font-semibold text-[#1c2220] dark:text-white">
                        Request Support From Another Category (Linked SubTask)
                      </p>
                      <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
                        Student sharing consent on this ticket: <strong className="uppercase">{selectedCase.shareConsent || 'needed_only'}</strong>. You remain the primary owner until all SubTasks finish.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <select aria-label="Support category" value={subTaskCategory} onChange={(e) => setSubTaskCategory(e.target.value)} className="neu-card px-3 py-2 rounded-xl text-xs focus:outline-none">
                          {WELLBEING_CATEGORIES.map((c) => (<option key={c} value={c}>{c}</option>))}
                        </select>
                        <select aria-label="Depends on SubTask" value={subTaskWaitsFor} onChange={(e) => setSubTaskWaitsFor(e.target.value)} className="neu-card px-3 py-2 rounded-xl text-xs focus:outline-none">
                          <option value="">No dependency (starts right away)</option>
                          {(selectedCase.subTasks || []).map((st) => (<option key={st._id} value={st._id}>
                              Waits for: {st.category} — {st.note.slice(0, 32)}
                            </option>))}
                        </select>
                      </div>
                      <textarea rows={2} required minLength={4} value={subTaskNote} onChange={(e) => setSubTaskNote(e.target.value)} placeholder="Describe what help or check is needed from that team..." className="neu-card w-full p-3 rounded-xl text-xs focus:outline-none"/>
                      <button type="submit" className="px-4 py-2 rounded-full bg-[#2f5240] text-white text-xs font-semibold cursor-pointer">
                        Create Support Request
                      </button>
                    </form>)}

                  {caseActionPanel === 'transfer' && (<form onSubmit={handleTransferCase} className="neu-inset rounded-2xl p-4 space-y-3">
                      <p className="text-xs font-semibold text-[#1c2220] dark:text-white">
                        Transfer Ticket to Another Category
                      </p>
                      <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
                        Moves the ticket back to Pending in the chosen category, keeps all chats &amp; answers, and never counts against the student&apos;s Honour Score.
                      </p>
                      <select aria-label="Target transfer category" value={transferCategory} onChange={(e) => setTransferCategory(e.target.value)} className="neu-card w-full px-3 py-2 rounded-xl text-xs focus:outline-none">
                        {WELLBEING_CATEGORIES.filter((c) => c !== selectedCase.category).map((c) => (<option key={c} value={c}>{c}</option>))}
                      </select>
                      <textarea rows={2} required minLength={4} value={transferReason} onChange={(e) => setTransferReason(e.target.value)} placeholder="Required reason for moving to another team..." className="neu-card w-full p-3 rounded-xl text-xs focus:outline-none"/>
                      <button type="submit" className="px-4 py-2 rounded-full bg-[#2f5240] text-white text-xs font-semibold cursor-pointer">
                        Transfer Request
                      </button>
                    </form>)}

                  {caseActionPanel === 'block' && (<div className="neu-inset rounded-2xl p-4 space-y-3">
                      <p className="text-xs font-semibold text-[#1c2220] dark:text-white">Block or Return Ticket</p>
                      <textarea rows={3} value={blockReason} onChange={(e) => setBlockReason(e.target.value)} placeholder="Provide a clear reason..." className="neu-card w-full p-3 rounded-xl text-xs focus:outline-none"/>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => handleBlockCase('return')} className="px-4 py-2 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                          <RotateCcw className="w-3.5 h-3.5"/>
                          Return to All Requests
                        </button>
                        <button type="button" onClick={() => handleBlockCase('close')} className="px-4 py-2 rounded-full bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                          <Ban className="w-3.5 h-3.5"/>
                          Close as blocked
                        </button>
                      </div>
                    </div>)}

                  {(selectedCase.interactions || []).length > 0 && (<div className="pt-3 border-t border-black/8 dark:border-white/8 space-y-2">
                      <p className="text-xs font-semibold text-[#1c2220] dark:text-white">
                        Logged Updates ({selectedCase.interactions?.length})
                      </p>
                      <div className="space-y-1.5">
                        {selectedCase.interactions?.map((inter) => (<div key={inter._id} className="neu-inset rounded-xl px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2">
                            <span>
                              <strong className="uppercase">{inter.type.replace('_', ' ')}</strong>:{' '}
                              {inter.type === 'call' && `Phone ${String(inter.payload?.coordinatorPhone || '')} — ${String(inter.payload?.note || '')}`}
                              {inter.type === 'meet' && `${String(inter.payload?.labName || '')} (${String(inter.payload?.date || '')}, ${String(inter.payload?.slot || '')})`}
                              {inter.type === 'block' && `${String(inter.payload?.disposition || '')}: ${String(inter.payload?.reason || '')}`}
                              {inter.type === 'transfer' && `Moved ${inter.payload?.fromCategory} → ${inter.payload?.toCategory}: ${inter.payload?.reason}`}
                              {inter.type === 'urgency_review' && `${inter.payload?.urgencyStatus} (${inter.payload?.label}): ${inter.payload?.reason}`}
                              {inter.type === 'subtask' && `Requested ${inter.payload?.category} support`}
                              {inter.type === 'checkin' && `Student check-in ${inter.payload?.rating}/5`}
                              {inter.type === 'chat' && 'Chat conversation active'}
                            </span>
                            <span className="text-[#646b68] dark:text-[#9ea7a2]">
                              {new Date(inter.createdAt).toLocaleString()}
                            </span>
                          </div>))}
                      </div>
                    </div>)}
                </div>)}
            </div>
          </div>
        </div>)}

      {/* ================= HONOUR SCORE DECREASE ================= */}
      {activeTab === 'honour-decrease' && (<div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form onSubmit={handleSubmitHonourRequest} className="lg:col-span-5 neu-card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-[#2f5240] dark:text-emerald-300"/>
              <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white">
                Request Honour Score Decrease
              </h2>
            </div>
            <div className="neu-inset rounded-xl p-3 text-xs text-[#3b423e] dark:text-slate-200 space-y-1">
              <p className="font-semibold text-[#2f5240] dark:text-emerald-300">{FAIR_HONOUR_SENTENCE}</p>
              <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
                Decreases are capped at <strong>10 points</strong>, require Admin approval, and are permanently blocked on safety-protected cases (not safe, danger keywords, severe physical, or sleep/eating mental health).
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Student</label>
                <select required value={hrStudentId} onChange={(e) => {
                setHrStudentId(e.target.value);
                setHrTicketId('');
            }} className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none">
                  {students.map((st) => (<option key={st.id} value={st.id}>
                      {st.name} ({st.userId}) — Score {st.honourScore}
                    </option>))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Related Ticket (optional)</label>
                <select value={hrTicketId} onChange={(e) => setHrTicketId(e.target.value)} className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none">
                  <option value="">None / General behaviour note</option>
                  {studentCasesForHr.map((c) => (<option key={c._id} value={c._id} disabled={c.isPenaltyBlocked}>
                      {c.ticketId} — {c.status} {c.isPenaltyBlocked ? '(Protected by Safety Policy)' : ''}
                    </option>))}
                </select>
                {selectedHrTicket?.isPenaltyBlocked && (<p className="text-[11px] text-rose-600 mt-1">{selectedHrTicket.penaltyBlockReason}</p>)}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Points to Decrease (1–10 max)</label>
                <input type="number" min={1} max={10} required value={hrPoints} onChange={(e) => setHrPoints(Math.min(10, Math.max(1, Number(e.target.value))))} className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none"/>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Description / Evidence</label>
                <textarea rows={3} required minLength={5} value={hrDescription} onChange={(e) => setHrDescription(e.target.value)} placeholder="Describe why this adjustment is requested (2nd+ confirmed false alert)..." className="neu-inset w-full rounded-xl p-3 text-xs focus:outline-none"/>
              </div>

              <button type="submit" disabled={hrSaving || Boolean(selectedHrTicket?.isPenaltyBlocked)} className="w-full py-2.5 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-xs font-semibold cursor-pointer disabled:opacity-50">
                {hrSaving ? 'Submitting...' : 'Submit Request to Admin'}
              </button>
            </div>
          </form>

          <div className="lg:col-span-7 neu-card p-5 space-y-3">
            <h3 className="font-display font-semibold text-base text-[#1c2220] dark:text-white">
              My Submitted Honour Requests ({honourRequests.length})
            </h3>
            {honourRequests.length === 0 ? (<p className="text-xs text-[#646b68] dark:text-[#9ea7a2] py-6 text-center">
                No honour decrease requests submitted yet.
              </p>) : (<div className="space-y-2.5">
                {honourRequests.map((hr) => (<div key={hr._id} className="neu-inset rounded-2xl p-3.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#1c2220] dark:text-white">
                        {hr.student?.name} ({hr.student?.userId}) · -{hr.points} pts
                      </p>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${hr.status === 'Approved'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                        : hr.status === 'Rejected'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200'}`}>
                        {hr.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#4a524e] dark:text-slate-300">{hr.description}</p>
                    {hr.adminNote && (<p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">Admin note: {hr.adminNote}</p>)}
                  </div>))}
              </div>)}
          </div>
        </div>)}

      {/* ================= STUDENT REGISTRATION ================= */}
      {activeTab === 'student-registration' && (<div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form onSubmit={handleCreateStudent} className="lg:col-span-4 neu-card p-5 space-y-3">
            <div className="flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-[#2f5240] dark:text-emerald-300"/>
              <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white">
                Register New Student
              </h2>
            </div>
            <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
              Generates a unique student ID and temporary password, emails credentials, and requires a password change on first login.
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">Full Name</label>
              <input type="text" required value={stuName} onChange={(e) => setStuName(e.target.value)} placeholder="e.g. Ananya Iyer" className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none"/>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Student ID (optional)</label>
              <input type="text" value={stuUserId} onChange={(e) => setStuUserId(e.target.value)} placeholder="Auto-generated STU-XXX if blank" className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none"/>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Email</label>
              <input type="email" required value={stuEmail} onChange={(e) => setStuEmail(e.target.value)} placeholder="student@campus.edu" className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none"/>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Phone</label>
              <input type="text" value={stuPhone} onChange={(e) => setStuPhone(e.target.value)} placeholder="+1-555-0140" className="neu-inset w-full rounded-xl px-3 py-2 text-xs focus:outline-none"/>
            </div>
            <button type="submit" disabled={stuCreating} className="w-full py-2.5 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-xs font-semibold cursor-pointer disabled:opacity-50">
              {stuCreating ? 'Creating...' : 'Create Student & Send Credentials'}
            </button>
          </form>

          <div className="lg:col-span-8 neu-card p-5 space-y-3">
            <h3 className="font-display font-semibold text-base text-[#1c2220] dark:text-white">
              Registered Students ({filteredStudents.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-separate border-spacing-y-2">
                <thead>
                  <tr className="text-[11px] font-semibold text-[#646b68] dark:text-[#9ea7a2] uppercase">
                    <th className="px-3 py-2">ID</th>
                    <th className="px-3 py-2">Name &amp; Email</th>
                    <th className="px-3 py-2">Phone</th>
                    <th className="px-3 py-2">Honour</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.map((st) => (<tr key={st.id} className="neu-inset text-xs">
                      <td className="px-3 py-2.5 rounded-l-xl font-mono-num font-bold">{st.userId}</td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-[#1c2220] dark:text-white">{st.name}</p>
                        <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">{st.email}</p>
                      </td>
                      <td className="px-3 py-2.5 text-[#646b68] dark:text-[#9ea7a2]">{st.phone || '—'}</td>
                      <td className="px-3 py-2.5 font-mono-num font-semibold">{st.honourScore} ({st.honourTier})</td>
                      <td className="px-3 py-2.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${st.isActive ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200' : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'}`}>
                          {st.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 rounded-r-xl text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button type="button" onClick={() => openEditStudentModal(st)} className="px-2.5 py-1 rounded-full neu-pill text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                            <Pencil className="w-3 h-3"/>
                            Edit
                          </button>
                          {st.isActive && (<button type="button" onClick={() => setConfirmDeactivateStudent(st)} className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                              <Trash2 className="w-3 h-3"/>
                              Deactivate
                            </button>)}
                        </div>
                      </td>
                    </tr>))}
                </tbody>
              </table>
            </div>
          </div>
        </div>)}

      {/* ================= PROFILE ================= */}
      {activeTab === 'profile' && (<div className="space-y-5">
          <div className="neu-card p-6 grid grid-cols-1 md:grid-cols-3 gap-5 items-center">
            <div className="flex items-center gap-4 md:col-span-2">
              <img src={user?.avatarUrl || '/src/assets/images/avatar_staff_advisor_1796925376425.jpg'} alt={user?.name} className="w-16 h-16 rounded-full object-cover ring-4 ring-[#2f5240]/20"/>
              <div>
                <h2 className="font-display font-bold text-xl text-[#1c2220] dark:text-white">{user?.name}</h2>
                <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
                  ID: <strong className="font-mono-num">{user?.userId}</strong> · {user?.category} · <span className="capitalize">{user?.seniority}</span> Coordinator
                </p>
                <p className="text-xs text-[#646b68] dark:text-[#9ea7a2] mt-1">
                  Email: {user?.email} · Phone: {user?.phone || 'Not set'} · Duty: <strong>{user?.dutyStatus || 'Available'}</strong>
                </p>
              </div>
            </div>
            <div className="neu-inset rounded-2xl p-4 text-center">
              <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2] uppercase font-semibold">Cases Resolved</p>
              <p className="font-display font-bold text-3xl text-[#2f5240] dark:text-emerald-300 font-mono-num mt-1">
                {overview?.stats.resolvedByMe ?? 0}
              </p>
            </div>
          </div>

          <ProfilePasswordCard />
        </div>)}

      {/* ================= MODALS ================= */}
      {viewTicket && (<div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="neu-card max-w-2xl w-full p-6 space-y-4 max-h-[88vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num font-bold text-sm text-[#2f5240] dark:text-emerald-300">{viewTicket.ticketId}</span>
                  <UrgencyBadge level={viewTicket.urgencyLevel}/>
                  {viewTicket.escalated && <EscalatedBadge />}
                </div>
                <h3 className="font-display font-bold text-lg text-[#1c2220] dark:text-white mt-1">
                  {getStudentObject(viewTicket.student).name} ({getStudentObject(viewTicket.student).userId})
                </h3>
              </div>
              <button type="button" aria-label="Close request details" onClick={() => setViewTicket(null)} className="neu-pill p-1.5 cursor-pointer">
                <X className="w-4 h-4"/>
              </button>
            </div>

            <div className="neu-inset rounded-2xl p-4 space-y-2 text-xs">
              <p className="font-semibold text-[#1c2220] dark:text-white">Description</p>
              <p className="leading-relaxed text-[#3b423e] dark:text-slate-200">{viewTicket.description}</p>
              <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">Why this rank: {viewTicket.rankReason}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="neu-inset rounded-2xl p-3.5 space-y-1.5">
                <p className="font-semibold text-[#1c2220] dark:text-white">Category Answers</p>
                {Object.entries(viewTicket.formAnswers || {}).map(([k, v]) => (<p key={k}>
                    <span className="text-[#646b68] dark:text-[#9ea7a2] capitalize">{k.replace(/([A-Z])/g, ' $1')}: </span>
                    <strong>{formatAnswerValue(v)}</strong>
                  </p>))}
              </div>
              <div className="neu-inset rounded-2xl p-3.5 space-y-1.5">
                <p className="font-semibold text-[#1c2220] dark:text-white">Urgency Check Answers</p>
                {Object.entries(viewTicket.urgencyAnswers || {}).map(([k, v]) => (<p key={k}>
                    <span className="text-[#646b68] dark:text-[#9ea7a2] capitalize">{k.replace(/([A-Z])/g, ' $1')}: </span>
                    <strong>{formatAnswerValue(v)}</strong>
                  </p>))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setViewTicket(null)} className="px-4 py-2 rounded-full neu-pill text-xs font-semibold cursor-pointer">
                Close
              </button>
              <button type="button" onClick={() => openAcceptUrgencyModal(viewTicket)} className="px-5 py-2 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-xs font-semibold cursor-pointer">
                Accept &amp; Verify Urgency
              </button>
            </div>
          </div>
        </div>)}

      {/* Verified Urgency Accept Modal */}
      {acceptModalTicket && (<div role="dialog" aria-modal="true" aria-label="Verify Urgency & Accept Ticket" className="fixed inset-0 z-[60] bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleConfirmVerifiedAccept} className="neu-card max-w-lg w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="font-mono-num text-xs font-bold text-[#2f5240] dark:text-emerald-300">
                  {acceptModalTicket.ticketId} · Verified Urgency Check
                </span>
                <h3 className="font-display font-bold text-lg text-[#1c2220] dark:text-white mt-0.5">
                  Review Urgency Before Accepting
                </h3>
              </div>
              <button type="button" onClick={() => setAcceptModalTicket(null)} className="neu-pill p-1.5 cursor-pointer">
                <X className="w-4 h-4"/>
              </button>
            </div>

            <div className="neu-inset rounded-2xl p-3.5 text-xs space-y-1">
              <p>
                Student said: <strong>{acceptModalTicket.urgencyAnswers?.howUrgent || 'this week'}</strong>{' '}
                (Claimed Level {acceptModalTicket.claimedUrgencyLevel || acceptModalTicket.urgencyLevel} · Pre-review queue level: <strong>{URGENCY_LEVEL_LABELS[acceptModalTicket.urgencyLevel]}</strong>)
              </p>
              <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
                A wrong urgency estimate never counts against the student.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold">Decision</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                    { id: 'Confirm', label: 'Confirm urgency' },
                    { id: 'Raise', label: 'Raise urgency' },
                    { id: 'Lower', label: 'Lower urgency' },
                ].map((opt) => (<button key={opt.id} type="button" onClick={() => {
                        setVerifyDecision(opt.id);
                        if (opt.id === 'Confirm') {
                            setVerifyLevel(acceptModalTicket.claimedUrgencyLevel || acceptModalTicket.urgencyLevel);
                        }
                        else if (opt.id === 'Raise') {
                            setVerifyLevel(Math.min(4, (acceptModalTicket.urgencyLevel || 2) + 1));
                        }
                        else {
                            setVerifyLevel(Math.max(1, (acceptModalTicket.urgencyLevel || 2) - 1));
                        }
                    }} className={`py-2 px-2.5 rounded-xl text-xs font-semibold cursor-pointer ${verifyDecision === opt.id ? 'bg-[#2f5240] text-white' : 'neu-btn'}`}>
                    {opt.label}
                  </button>))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Set Verified Urgency Level (1–4)</label>
              <div className="grid grid-cols-4 gap-2">
                {[1, 2, 3, 4].map((lvl) => (<button key={lvl} type="button" onClick={() => setVerifyLevel(lvl)} className={`py-2 px-2 rounded-xl text-xs font-semibold cursor-pointer ${verifyLevel === lvl ? 'bg-[#2f5240] text-white' : 'neu-btn'}`}>
                    {lvl}. {URGENCY_LEVEL_LABELS[lvl]}
                  </button>))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                Short reason shown kindly to student {verifyDecision === 'Confirm' ? '(optional)' : '(required)'}
              </label>
              <textarea rows={2} required={verifyDecision !== 'Confirm'} value={verifyReason} onChange={(e) => setVerifyReason(e.target.value)} placeholder={verifyDecision === 'Lower' ? 'e.g. Exam is next week, so we will support you step by step starting today...' : 'Brief triage note for the student...'} className="neu-inset w-full rounded-xl p-3 text-xs focus:outline-none"/>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAcceptModalTicket(null)} className="px-4 py-2 rounded-full neu-pill text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={Boolean(acceptingId)} className="px-5 py-2 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-xs font-semibold cursor-pointer disabled:opacity-50">
                {acceptingId ? 'Accepting...' : 'Confirm & Accept Case'}
              </button>
            </div>
          </form>
        </div>)}

      {falseAlertTicket && (<div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSubmitFalseAlert} className="neu-card max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#1c2220] dark:text-white">
                Review False Alert ({falseAlertTicket.ticketId})
              </h3>
              <button type="button" onClick={() => setFalseAlertTicket(null)} className="neu-pill p-1.5 cursor-pointer">
                <X className="w-4 h-4"/>
              </button>
            </div>
            <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
              Policy: the student&apos;s <strong>first</strong> false alert sends a gentle warning only (0 points). From the <strong>second</strong> onward, it submits a Pending Honour Score request (max 10 pts) for Admin approval.
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">Points if 2nd+ Offense (1–10 max)</label>
              <input type="number" min={1} max={10} value={falseAlertPoints} onChange={(e) => setFalseAlertPoints(Math.min(10, Math.max(1, Number(e.target.value))))} className="neu-inset w-full rounded-xl px-3 py-2 text-xs"/>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Reason for Log / Admin</label>
              <textarea rows={3} required value={falseAlertDesc} onChange={(e) => setFalseAlertDesc(e.target.value)} className="neu-inset w-full rounded-xl p-3 text-xs"/>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setFalseAlertTicket(null)} className="px-4 py-2 rounded-full neu-pill text-xs font-semibold cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-full bg-amber-600 text-white text-xs font-semibold cursor-pointer">
                Submit False Alert Review
              </button>
            </div>
          </form>
        </div>)}

      {editingStudent && (<div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleUpdateStudent} className="neu-card max-w-md w-full p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">Edit Student {editingStudent.userId}</h3>
              <button type="button" onClick={() => setEditingStudent(null)} className="neu-pill p-1.5 cursor-pointer">
                <X className="w-4 h-4"/>
              </button>
            </div>
            <input type="text" required value={editStuName} onChange={(e) => setEditStuName(e.target.value)} placeholder="Name" className="neu-inset w-full rounded-xl px-3 py-2 text-xs"/>
            <input type="email" required value={editStuEmail} onChange={(e) => setEditStuEmail(e.target.value)} placeholder="Email" className="neu-inset w-full rounded-xl px-3 py-2 text-xs"/>
            <input type="text" value={editStuPhone} onChange={(e) => setEditStuPhone(e.target.value)} placeholder="Phone" className="neu-inset w-full rounded-xl px-3 py-2 text-xs"/>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={editStuActive} onChange={(e) => setEditStuActive(e.target.checked)}/>
              Account is active
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingStudent(null)} className="px-4 py-2 rounded-full neu-pill text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-full bg-[#2f5240] text-white text-xs font-semibold cursor-pointer">Save Changes</button>
            </div>
          </form>
        </div>)}

      {confirmDeactivateStudent && (<div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="neu-card max-w-sm w-full p-6 space-y-4">
            <h3 className="font-display font-bold text-base text-[#1c2220] dark:text-white">
              Deactivate {confirmDeactivateStudent.name}?
            </h3>
            <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
              Soft deletion preserves past ticket history while blocking {confirmDeactivateStudent.userId} from logging in.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDeactivateStudent(null)} className="px-4 py-2 rounded-full neu-pill text-xs font-semibold cursor-pointer">Cancel</button>
              <button type="button" onClick={handleSoftDeleteStudent} className="px-4 py-2 rounded-full bg-rose-700 text-white text-xs font-semibold cursor-pointer">Deactivate</button>
            </div>
          </div>
        </div>)}
    </div>);
}
