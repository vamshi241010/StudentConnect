import React, { useCallback, useEffect, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import {
    AlertTriangle,
    Award,
    BookOpen,
    CalendarPlus,
    CheckCircle2,
    Clock,
    Coins,
    GitBranch,
    HeartHandshake,
    HeartPulse,
    Lock,
    MapPin,
    PhoneCall,
    ShieldAlert,
    ShieldCheck,
    Star,
    Users,
    Wind,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { StatCard } from '../components/StatCard';
import { ColorBarList, DonutCard, LineChartCard } from '../components/DashboardCharts';
import { EscalatedBadge, HelplinesListCard, LiveChatPanel, ProfilePasswordCard, StatusBadge, UrgencyBadge } from '../components/SharedTicketViews';
import { WhileYouWaitCard } from '../components/WhileYouWaitCard';
import { FAIR_HONOUR_SENTENCE, URGENCY_LEVEL_LABELS, WELLBEING_CATEGORIES } from '../types';

const CATEGORY_META = {
    'Financial Well-being': { subtitle: 'Fees, stipends, essentials, or urgent financial strain', icon: Coins },
    'Mental and Emotional': { subtitle: 'Stress, anxiety, low mood, burnout, or feeling overwhelmed', icon: HeartHandshake },
    'Physical Well-being': { subtitle: 'Illness, injury, ongoing health needs, or clinic visits', icon: HeartPulse },
    Academic: { subtitle: 'Attendance, exams, coursework, backlogs, or project deadlines', icon: BookOpen },
    'Social and Personal': { subtitle: 'Roommates, bullying/harassment, family, or confidential support', icon: Users },
};

export function StudentWorkspacePage() {
    const { user, refreshUser } = useAuth();
    const { searchQuery, refreshShellData, showToast } = useOutletContext();
    const [searchParams, setSearchParams] = useSearchParams();
    const tabParam = searchParams.get('tab') || 'overview';
    const activeTab = ['overview', 'raise-ticket', 'history', 'urgent', 'profile'].includes(tabParam)
        ? tabParam
        : 'overview';

    const setTab = (t, ticketId) => {
        const next = new URLSearchParams();
        if (t !== 'overview')
            next.set('tab', t);
        if (ticketId)
            next.set('ticket', ticketId);
        setSearchParams(next);
    };

    const [overview, setOverview] = useState(null);
    const [tickets, setTickets] = useState([]);
    const [selectedTicketId, setSelectedTicketId] = useState(searchParams.get('ticket') || '');
    const [detailData, setDetailData] = useState(null);
    const [blockedAppealReason, setBlockedAppealReason] = useState('');
    const [ratingValue, setRatingValue] = useState(5);
    const [ratingNote, setRatingNote] = useState('');
    const [checkInRating, setCheckInRating] = useState(3);
    const [checkInNote, setCheckInNote] = useState('');
    const [checkInBusy, setCheckInBusy] = useState(false);

    // Raise a Ticket 3-Step State + Consent & Identity Privacy
    const [wizardStep, setWizardStep] = useState(1);
    const [chosenCategory, setChosenCategory] = useState('Mental and Emotional');
    const [formAnswers, setFormAnswers] = useState({});
    const [ticketDesc, setTicketDesc] = useState('');
    const [howUrgent, setHowUrgent] = useState('this week');
    const [timeCriticalDate, setTimeCriticalDate] = useState('');
    const [safeNow, setSafeNow] = useState('yes');
    const [affectingDailyLife, setAffectingDailyLife] = useState('somewhat');
    const [shareConsent, setShareConsent] = useState('needed_only');
    const [identityVisibility, setIdentityVisibility] = useState('name');
    const [submittingTicket, setSubmittingTicket] = useState(false);
    const [ticketFormErr, setTicketFormErr] = useState('');
    const [createdTicket, setCreatedTicket] = useState(null);
    const [createdResources, setCreatedResources] = useState([]);
    const [crisisHelplines, setCrisisHelplines] = useState([]);

    // Urgent Reminder State
    const [urgentDesc, setUrgentDesc] = useState('');
    const [urgentPhone, setUrgentPhone] = useState(user?.phone || '');
    const [urgentSubmitting, setUrgentSubmitting] = useState(false);
    const [urgentErr, setUrgentErr] = useState('');
    const [activeUrgentAlert, setActiveUrgentAlert] = useState(null);
    const [urgentHelplines, setUrgentHelplines] = useState([]);

    // Profile / Honour State
    const [honourData, setHonourData] = useState(null);
    const [appealEventId, setAppealEventId] = useState('');
    const [honourAppealReason, setHonourAppealReason] = useState('');

    const loadStudentData = useCallback(async () => {
        try {
            const [ovRes, tRes, hRes] = await Promise.all([
                api.get('/student/overview'),
                api.get('/tickets/mine'),
                api.get('/students/me/honour'),
            ]);
            setOverview(ovRes.data);
            setTickets(tRes.data.tickets || []);
            setHonourData(hRes.data);
        }
        catch {
            // resilient fetch
        }
    }, []);

    const loadTicketDetail = useCallback(async (idOrCode) => {
        if (!idOrCode)
            return;
        try {
            const res = await api.get(`/tickets/${idOrCode}`);
            setDetailData({
                ticket: res.data.ticket,
                interactions: res.data.interactions || [],
                queuePosition: res.data.queuePosition ?? null,
                appeal: res.data.appeal || null,
                subTasks: res.data.subTasks || [],
                resources: res.data.resources || [],
                checkInNeeded: Boolean(res.data.checkInNeeded),
            });
        }
        catch {
            // ignore
        }
    }, []);

    useEffect(() => {
        if (activeTab === 'overview' || activeTab === 'history' || activeTab === 'profile') {
            loadStudentData();
        }
    }, [activeTab, loadStudentData]);

    useEffect(() => {
        const paramTicket = searchParams.get('ticket');
        if (paramTicket)
            setSelectedTicketId(paramTicket);
    }, [searchParams]);

    useEffect(() => {
        if (activeTab === 'history') {
            const target = selectedTicketId || tickets[0]?.ticketId || '';
            if (target)
                loadTicketDetail(target);
        }
    }, [activeTab, selectedTicketId, tickets, loadTicketDetail]);

    useEffect(() => {
        if (!activeUrgentAlert || activeUrgentAlert.status !== 'Ringing')
            return;
        const poll = async () => {
            try {
                const res = await api.get(`/urgent/${activeUrgentAlert._id}/status`);
                setActiveUrgentAlert(res.data.alert);
                if (res.data.helplines?.length)
                    setUrgentHelplines(res.data.helplines);
            }
            catch {
                // ignore
            }
        };
        const timer = setInterval(poll, 3000);
        return () => clearInterval(timer);
    }, [activeUrgentAlert]);

    const toggleMultiAnswer = (key, val) => {
        const prev = Array.isArray(formAnswers[key]) ? formAnswers[key] : [];
        const next = prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val];
        setFormAnswers({ ...formAnswers, [key]: next });
    };

    const handleSubmitTicket = async (e) => {
        e.preventDefault();
        setTicketFormErr('');
        if (!ticketDesc.trim() || ticketDesc.trim().length < 5) {
            setTicketFormErr('Please include a short description (at least 5 characters).');
            return;
        }
        setSubmittingTicket(true);
        try {
            const res = await api.post('/tickets', {
                category: chosenCategory,
                formAnswers,
                urgencyAnswers: {
                    howUrgent,
                    timeCriticalDate: timeCriticalDate || null,
                    safeNow,
                    affectingDailyLife,
                },
                shareConsent,
                identityVisibility,
                description: ticketDesc.trim(),
            });
            setCreatedTicket(res.data.ticket);
            setCreatedResources(res.data.resources || []);
            if (res.data.crisisTriggered) {
                setCrisisHelplines(res.data.helplines || []);
                if (res.data.urgentAlert)
                    setActiveUrgentAlert(res.data.urgentAlert);
                setWizardStep('CRISIS');
            }
            else {
                setWizardStep('DONE');
            }
            await Promise.all([loadStudentData(), refreshShellData()]);
        }
        catch (err) {
            setTicketFormErr(err?.response?.data?.error || 'Unable to submit ticket right now.');
        }
        finally {
            setSubmittingTicket(false);
        }
    };

    const handleSubmitUrgent = async (e) => {
        e.preventDefault();
        setUrgentErr('');
        if (!urgentDesc.trim() || urgentDesc.trim().length < 4) {
            setUrgentErr('Please describe what is happening right now.');
            return;
        }
        setUrgentSubmitting(true);
        try {
            const res = await api.post('/urgent', {
                description: urgentDesc.trim(),
                phone: urgentPhone.trim(),
            });
            setActiveUrgentAlert(res.data.alert);
            setUrgentHelplines(res.data.helplines || []);
            setUrgentDesc('');
            await Promise.all([loadStudentData(), refreshShellData()]);
        }
        catch (err) {
            setUrgentErr(err?.response?.data?.error || 'Could not send urgent reminder.');
        }
        finally {
            setUrgentSubmitting(false);
        }
    };

    const handleSubTaskConsent = async (ticketId, subTaskId, decision) => {
        try {
            await api.post(`/tickets/${ticketId}/subtasks/${subTaskId}/consent`, { decision });
            showToast({
                title: decision === 'approve' ? 'Support Approved' : 'Declined',
                body: decision === 'approve'
                    ? 'The partner team can now see your support note and assist.'
                    : 'Your preference was respected and the partner team was not added.',
            });
            await loadTicketDetail(ticketId);
        }
        catch {
            showToast({ title: 'Notice', body: 'Could not save your preference.' });
        }
    };

    const handleWellBeingCheckIn = async (e) => {
        e.preventDefault();
        if (!detailData?.ticket)
            return;
        setCheckInBusy(true);
        try {
            const res = await api.post(`/tickets/${detailData.ticket.ticketId}/checkin`, {
                rating: checkInRating,
                note: checkInNote.trim(),
            });
            setCheckInNote('');
            showToast({
                title: 'Check-In Recorded',
                body: res.data.checkInResult?.message || 'Thank you for sharing how you are doing.',
            });
            if (res.data.urgentAlert) {
                setActiveUrgentAlert(res.data.urgentAlert);
                setUrgentHelplines(res.data.helplines || []);
                setTab('urgent');
            }
            else {
                await Promise.all([loadTicketDetail(detailData.ticket.ticketId), loadStudentData()]);
            }
        }
        catch {
            showToast({ title: 'Error', body: 'Could not save check-in.' });
        }
        finally {
            setCheckInBusy(false);
        }
    };

    const downloadCalendarInvite = (labName, location, date, slot, ticketId) => {
        const cleanDate = date.replace(/-/g, '') || new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const ics = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'BEGIN:VEVENT',
            `SUMMARY:StudentConnect Meeting (${ticketId})`,
            `DESCRIPTION:Well-being support meeting at ${labName} (${slot})`,
            `LOCATION:${labName} - ${location}`,
            `DTSTART:${cleanDate}T093000`,
            `DTEND:${cleanDate}T101500`,
            'END:VEVENT',
            'END:VCALENDAR',
        ].join('\r\n');
        const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${ticketId}-meeting.ics`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const filteredTickets = tickets.filter((t) => {
        if (!searchQuery.trim())
            return true;
        const q = searchQuery.toLowerCase();
        return (t.ticketId.toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q) ||
            t.description.toLowerCase().includes(q) ||
            t.status.toLowerCase().includes(q));
    });

    if (!user)
        return null;

    const warningEvents = (honourData?.events || []).filter((ev) => ev.kind === 'warning');
    const scoreAdjustmentEvents = (honourData?.events || []).filter((ev) => ev.kind !== 'warning');

    return (<div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl text-[#1c2220] dark:text-white tracking-tight">
            {activeTab === 'overview'
            ? 'Overview'
            : activeTab === 'raise-ticket'
                ? 'Raise a Ticket'
                : activeTab === 'history'
                    ? 'Ticket History'
                    : activeTab === 'urgent'
                        ? 'Urgent Reminder'
                        : 'My Profile & Honour Score'}
          </h1>
          <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
            {user.name} ({user.userId}) · One place to ask for help, and someone who answers.
          </p>
        </div>

        {activeTab === 'overview' && (<div className="flex items-center gap-2">
            <button type="button" onClick={() => {
                setWizardStep(1);
                setTab('raise-ticket');
            }} className="px-4 py-2 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-xs font-semibold cursor-pointer">
              Raise a Ticket
            </button>
            <button type="button" onClick={() => setTab('urgent')} className="px-4 py-2 rounded-full bg-[#b91c1c] hover:bg-[#991b1b] text-white text-xs font-semibold cursor-pointer">
              Urgent Reminder
            </button>
          </div>)}
      </div>

      {/* 1. OVERVIEW */}
      {activeTab === 'overview' && (<div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <StatCard title="Total tickets" value={overview?.stats.total ?? 0} changeText="All requests" trend="neutral"/>
            <StatCard title="Pending" value={overview?.stats.pending ?? 0} changeText="Waiting review" trend="neutral"/>
            <StatCard title="In progress" value={overview?.stats.inProgress ?? 0} changeText="With coordinator" trend="up"/>
            <StatCard title="Resolved" value={overview?.stats.resolved ?? 0} changeText="Completed" trend="up"/>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7">
              <LineChartCard title="Tickets per Month" data={(overview?.byMonth || []).map((m) => ({
                month: m.month,
                current: m.tickets,
                previous: Math.max(0, m.tickets - 1),
                resolved: m.resolved,
            }))}/>
            </div>
            <div className="lg:col-span-5">
              <ColorBarList title="Tickets by Category" departments={(overview?.byCategory || []).map((c) => ({
                department: c.category,
                total: c.total,
                overdue: 0,
                pending: c.pending,
                inProgress: c.inProgress,
                done: c.resolved,
            }))}/>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5">
              <DonutCard data={overview?.byStatus || []} title="Tickets by Status"/>
            </div>
            <div className="lg:col-span-7 neu-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white">
                  Recent Tickets
                </h3>
                <button type="button" onClick={() => setTab('history')} className="text-xs font-semibold text-[#2f5240] dark:text-emerald-300 hover:underline cursor-pointer">
                  Open History →
                </button>
              </div>
              <div className="space-y-2.5">
                {tickets.slice(0, 3).map((t) => (<button key={t._id} type="button" onClick={() => setTab('history', t.ticketId)} className="w-full text-left neu-inset rounded-2xl p-3 flex items-center justify-between gap-3 hover:opacity-95 cursor-pointer">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#1c2220] dark:text-white truncate">
                        <span className="font-mono-num text-[#2f5240] dark:text-emerald-300 mr-2">{t.ticketId}</span>
                        {t.category}
                      </p>
                      <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2] truncate mt-0.5">{t.description}</p>
                    </div>
                    <StatusBadge status={t.status}/>
                  </button>))}
                {tickets.length === 0 && <p className="text-xs text-[#646b68]">No tickets submitted yet.</p>}
              </div>
            </div>
          </div>
        </div>)}

      {/* 2. RAISE A TICKET */}
      {activeTab === 'raise-ticket' && (<div className="max-w-3xl space-y-4">
          <div className="neu-inset rounded-2xl px-4 py-2.5 flex items-center gap-2 text-xs text-[#2f5240] dark:text-emerald-300 font-semibold">
            <ShieldCheck className="w-4 h-4 shrink-0"/>
            <span>{FAIR_HONOUR_SENTENCE}</span>
          </div>

          {typeof wizardStep === 'number' && (<div className="neu-card p-4 flex items-center justify-between text-xs font-semibold">
              {[
                { step: 1, label: '1. Choose Category' },
                { step: 2, label: '2. Tell Us More' },
                { step: 3, label: '3. Urgency & Privacy' },
            ].map((s) => (<div key={s.step} className={`flex items-center gap-2 ${wizardStep === s.step ? 'text-[#2f5240] dark:text-emerald-300' : wizardStep > s.step ? 'text-emerald-600' : 'text-[#868d89]'}`}>
                  <span>{s.label}</span>
                </div>))}
            </div>)}

          {wizardStep === 1 && (<div className="neu-card p-6 space-y-4">
              <div>
                <h2 className="font-display font-bold text-lg text-[#1c2220] dark:text-white">
                  What kind of support do you need?
                </h2>
                <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
                  Choose the category that fits best. If another team fits better later, coordinators can transfer it without affecting your Honour Score.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {WELLBEING_CATEGORIES.map((cat) => {
                const meta = CATEGORY_META[cat];
                const Icon = meta.icon;
                const active = chosenCategory === cat;
                return (<button key={cat} type="button" onClick={() => {
                        setChosenCategory(cat);
                        setFormAnswers({});
                    }} className={`rounded-2xl p-4 text-left flex items-start gap-3 transition-all cursor-pointer ${active ? 'bg-[#2f5240] text-white shadow-md' : 'neu-btn text-[#1c2220] dark:text-slate-200'}`}>
                      <Icon className="w-5 h-5 shrink-0 mt-0.5"/>
                      <div>
                        <p className="text-sm font-bold">{cat}</p>
                        <p className={`text-[11px] mt-0.5 ${active ? 'text-white/85' : 'text-[#646b68] dark:text-[#9ea7a2]'}`}>{meta.subtitle}</p>
                      </div>
                    </button>);
            })}
              </div>
              <div className="flex justify-end pt-2">
                <button type="button" onClick={() => setWizardStep(2)} className="px-6 py-2.5 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-xs font-semibold cursor-pointer">
                  Continue →
                </button>
              </div>
            </div>)}

          {wizardStep === 2 && (<div className="neu-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display font-bold text-lg text-[#1c2220] dark:text-white">{chosenCategory}</h2>
                  <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">Share details so your coordinator is prepared right away.</p>
                </div>
                <button type="button" onClick={() => setWizardStep(1)} className="text-xs font-semibold text-[#646b68] hover:text-[#1c2220] cursor-pointer">
                  ← Change category
                </button>
              </div>

              {chosenCategory === 'Financial Well-being' && (<div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Issue type</label>
                    <select value={String(formAnswers.issueType || 'Fee payment issue')} onChange={(e) => setFormAnswers({ ...formAnswers, issueType: e.target.value })} className="neu-inset w-full rounded-xl px-3 py-2 text-xs">
                      {['Fee payment issue', 'Scholarship or stipend delay', 'Unable to afford essentials', 'Other'].map((o) => (<option key={o} value={o}>{o}</option>))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Amount involved</label>
                      <input type="text" placeholder="e.g. 8,000" value={String(formAnswers.amount || '')} onChange={(e) => setFormAnswers({ ...formAnswers, amount: e.target.value })} className="neu-inset w-full rounded-xl px-3 py-2 text-xs"/>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Deadline date (optional)</label>
                      <input type="date" value={String(formAnswers.deadlineDate || '')} onChange={(e) => setFormAnswers({ ...formAnswers, deadlineDate: e.target.value })} className="neu-inset w-full rounded-xl px-3 py-2 text-xs"/>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Have you spoken to the accounts office?</label>
                    <div className="flex gap-2">
                      {['yes', 'no'].map((v) => (<button key={v} type="button" onClick={() => setFormAnswers({ ...formAnswers, spokenToAccounts: v })} className={`px-4 py-1.5 rounded-full text-xs font-semibold capitalize cursor-pointer ${formAnswers.spokenToAccounts === v ? 'bg-[#2f5240] text-white' : 'neu-btn'}`}>{v}</button>))}
                    </div>
                  </div>
                </div>)}

              {chosenCategory === 'Mental and Emotional' && (<div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">What are you feeling? (select all that apply)</label>
                    <div className="flex flex-wrap gap-2">
                      {['Stress', 'Anxiety', 'Low mood', 'Loneliness', 'Burnout', 'Other'].map((f) => {
                        const active = Array.isArray(formAnswers.feelings) && formAnswers.feelings.includes(f);
                        return (<button key={f} type="button" onClick={() => toggleMultiAnswer('feelings', f)} className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${active ? 'bg-[#2f5240] text-white' : 'neu-btn'}`}>{f}</button>);
                    })}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">How long has this lasted?</label>
                      <select value={String(formAnswers.duration || 'Less than a week')} onChange={(e) => setFormAnswers({ ...formAnswers, duration: e.target.value })} className="neu-inset w-full rounded-xl px-3 py-2 text-xs">
                        {['Less than a week', '1-2 weeks', 'More than 2 weeks'].map((o) => (<option key={o} value={o}>{o}</option>))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Preferred contact</label>
                      <select value={String(formAnswers.preferredContact || 'chat')} onChange={(e) => setFormAnswers({ ...formAnswers, preferredContact: e.target.value })} className="neu-inset w-full rounded-xl px-3 py-2 text-xs">
                        <option value="chat">Chat</option>
                        <option value="call">Call</option>
                        <option value="meet">Meet in person</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Is it affecting any of these?</label>
                    <div className="flex flex-wrap gap-2">
                      {['Sleep', 'Eating', 'Studies'].map((a) => {
                        const active = Array.isArray(formAnswers.affecting) && formAnswers.affecting.includes(a);
                        return (<button key={a} type="button" onClick={() => toggleMultiAnswer('affecting', a)} className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${active ? 'bg-[#2f5240] text-white' : 'neu-btn'}`}>{a}</button>);
                    })}
                    </div>
                  </div>
                </div>)}

              {chosenCategory === 'Physical Well-being' && (<div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Concern type</label>
                      <select value={String(formAnswers.concernType || 'Illness')} onChange={(e) => setFormAnswers({ ...formAnswers, concernType: e.target.value })} className="neu-inset w-full rounded-xl px-3 py-2 text-xs">
                        {['Illness', 'Injury', 'Ongoing condition', 'Medication needed', 'Other'].map((o) => (<option key={o} value={o}>{o}</option>))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Symptoms severity</label>
                      <select value={String(formAnswers.severity || 'mild')} onChange={(e) => setFormAnswers({ ...formAnswers, severity: e.target.value })} className="neu-inset w-full rounded-xl px-3 py-2 text-xs">
                        <option value="mild">Mild</option>
                        <option value="moderate">Moderate</option>
                        <option value="severe">Severe</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Do you need to see a doctor today?</label>
                    <div className="flex gap-2">
                      {['yes', 'no'].map((v) => (<button key={v} type="button" onClick={() => setFormAnswers({ ...formAnswers, doctorToday: v })} className={`px-4 py-1.5 rounded-full text-xs font-semibold capitalize cursor-pointer ${formAnswers.doctorToday === v ? 'bg-[#2f5240] text-white' : 'neu-btn'}`}>{v}</button>))}
                    </div>
                  </div>
                </div>)}

              {chosenCategory === 'Academic' && (<div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Issue type</label>
                      <select value={String(formAnswers.issueType || 'Attendance shortage')} onChange={(e) => setFormAnswers({ ...formAnswers, issueType: e.target.value })} className="neu-inset w-full rounded-xl px-3 py-2 text-xs">
                        {['Attendance shortage', 'Exam stress', 'Backlogs', 'Course difficulty', 'Project or deadline problem', 'Other'].map((o) => (<option key={o} value={o}>{o}</option>))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Subject or course</label>
                      <input type="text" placeholder="e.g. CS302" value={String(formAnswers.course || '')} onChange={(e) => setFormAnswers({ ...formAnswers, course: e.target.value })} className="neu-inset w-full rounded-xl px-3 py-2 text-xs"/>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">Upcoming exam or deadline date (optional)</label>
                    <input type="date" value={String(formAnswers.examDeadline || '')} onChange={(e) => setFormAnswers({ ...formAnswers, examDeadline: e.target.value })} className="neu-inset w-full rounded-xl px-3 py-2 text-xs"/>
                  </div>
                </div>)}

              {chosenCategory === 'Social and Personal' && (<div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">Issue type</label>
                    <select value={String(formAnswers.issueType || 'Roommate conflict')} onChange={(e) => setFormAnswers({ ...formAnswers, issueType: e.target.value })} className="neu-inset w-full rounded-xl px-3 py-2 text-xs">
                      {['Roommate conflict', 'Harassment or bullying', 'Family problem', 'Relationship issue', 'Homesickness', 'Other'].map((o) => (<option key={o} value={o}>{o}</option>))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Is the other person on campus?</label>
                      <select value={String(formAnswers.onCampus || 'not sure')} onChange={(e) => setFormAnswers({ ...formAnswers, onCampus: e.target.value })} className="neu-inset w-full rounded-xl px-3 py-2 text-xs">
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                        <option value="not sure">Not sure</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">Want it handled confidentially?</label>
                      <select value={String(formAnswers.confidential || 'yes')} onChange={(e) => setFormAnswers({ ...formAnswers, confidential: e.target.value })} className="neu-inset w-full rounded-xl px-3 py-2 text-xs">
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </select>
                    </div>
                  </div>
                </div>)}

              <div>
                <label htmlFor="ticket-short-desc" className="block text-xs font-semibold mb-1">
                  Short description <span className="text-rose-600">*</span>
                </label>
                <textarea id="ticket-short-desc" rows={3} required placeholder="Describe what is happening in your own words..." value={ticketDesc} onChange={(e) => setTicketDesc(e.target.value)} className="neu-inset w-full rounded-2xl p-3 text-xs focus:outline-none focus:ring-2 focus:ring-[#2f5240]/40"/>
              </div>

              <div className="flex justify-between pt-2">
                <button type="button" onClick={() => setWizardStep(1)} className="neu-btn px-5 py-2 rounded-full text-xs font-semibold cursor-pointer">Back</button>
                <button type="button" onClick={() => {
                if (!ticketDesc.trim() || ticketDesc.trim().length < 5) {
                    setTicketFormErr('Please enter a short description before continuing.');
                    return;
                }
                setTicketFormErr('');
                setWizardStep(3);
            }} className="px-6 py-2.5 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-xs font-semibold cursor-pointer">
                  Next: Urgency &amp; Privacy →
                </button>
              </div>
              {ticketFormErr && <p className="text-xs text-rose-600 font-medium">{ticketFormErr}</p>}
            </div>)}

          {wizardStep === 3 && (<form onSubmit={handleSubmitTicket} className="neu-card p-6 space-y-5">
              <div>
                <h2 className="font-display font-bold text-lg text-[#1c2220] dark:text-white">
                  Urgency, Safety &amp; Privacy Preferences
                </h2>
                <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
                  These questions help coordinators prioritize fairly and protect how your details are shared.
                </p>
              </div>

              {ticketFormErr && (<p className="rounded-xl bg-rose-100 text-rose-800 px-3 py-2 text-xs font-medium">{ticketFormErr}</p>)}

              <div>
                <label className="block text-xs font-semibold mb-1.5">How urgent does this feel?</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                { val: 'can wait', label: 'Can wait' },
                { val: 'this week', label: 'This week' },
                { val: 'in a day or two', label: 'In a day or two' },
                { val: 'today', label: 'Today' },
            ].map((opt) => (<button key={opt.val} type="button" onClick={() => setHowUrgent(opt.val)} className={`py-2 px-3 rounded-xl text-xs font-semibold cursor-pointer ${howUrgent === opt.val ? 'bg-[#2f5240] text-white' : 'neu-btn'}`}>
                      {opt.label}
                    </button>))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Is something time-critical coming up? (optional)</label>
                  <input type="date" value={timeCriticalDate} onChange={(e) => setTimeCriticalDate(e.target.value)} className="neu-inset w-full rounded-xl px-3 py-2 text-xs"/>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Is this affecting your daily life?</label>
                  <select value={affectingDailyLife} onChange={(e) => setAffectingDailyLife(e.target.value)} className="neu-inset w-full rounded-xl px-3 py-2 text-xs">
                    <option value="not much">Not much</option>
                    <option value="somewhat">Somewhat</option>
                    <option value="a lot">A lot</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">Are you safe right now?</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                { val: 'yes', label: 'Yes' },
                { val: 'not sure', label: 'Not sure' },
                { val: 'no', label: 'No' },
            ].map((opt) => (<button key={opt.val} type="button" onClick={() => setSafeNow(opt.val)} className={`py-2 px-3 rounded-xl text-xs font-semibold cursor-pointer ${safeNow === opt.val ? (opt.val === 'no' ? 'bg-[#b91c1c] text-white' : 'bg-[#2f5240] text-white') : 'neu-btn'}`}>
                      {opt.label}
                    </button>))}
                </div>
              </div>

              {/* Privacy & Consent Controls */}
              <div className="pt-3 border-t border-black/8 dark:border-white/8 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1c2220] dark:text-white">
                  <Lock className="w-3.5 h-3.5 text-[#2f5240] dark:text-emerald-300"/>
                  <span>Privacy &amp; Cross-Team Sharing</span>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">Can your coordinator involve other teams if needed?</label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                { val: 'full', label: 'Yes, share needed details' },
                { val: 'needed_only', label: 'Summary note only' },
                { val: 'ask_first', label: 'Ask me first each time' },
            ].map((opt) => (<button key={opt.val} type="button" onClick={() => setShareConsent(opt.val)} className={`py-2 px-3 rounded-xl text-xs font-semibold cursor-pointer ${shareConsent === opt.val ? 'bg-[#2f5240] text-white' : 'neu-btn'}`}>
                        {opt.label}
                      </button>))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">How should we identify you?</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {[
                { val: 'name', label: 'Show my name & contact details' },
                { val: 'id_only', label: 'Identify me by Student ID only' },
            ].map((opt) => (<button key={opt.val} type="button" onClick={() => setIdentityVisibility(opt.val)} className={`py-2 px-3 rounded-xl text-xs font-semibold cursor-pointer ${identityVisibility === opt.val ? 'bg-[#2f5240] text-white' : 'neu-btn'}`}>
                        {opt.label}
                      </button>))}
                  </div>
                </div>
              </div>

              <div className="flex justify-between pt-2">
                <button type="button" onClick={() => setWizardStep(2)} className="neu-btn px-5 py-2 rounded-full text-xs font-semibold cursor-pointer">Back</button>
                <button type="submit" disabled={submittingTicket} className="px-6 py-2.5 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-xs font-semibold cursor-pointer disabled:opacity-60">
                  {submittingTicket ? 'Submitting...' : 'Submit Ticket'}
                </button>
              </div>
            </form>)}

          {wizardStep === 'DONE' && createdTicket && (<div className="space-y-4">
              <div className="neu-card p-6 space-y-4">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-8 h-8 text-[#2f5240] dark:text-emerald-400 shrink-0"/>
                  <div>
                    <h2 className="font-display font-bold text-lg text-[#1c2220] dark:text-white">
                      Your request ({createdTicket.ticketId}) has been received
                    </h2>
                    <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
                      Thank you for reaching out. Coordinators in {createdTicket.category} can now review your request.
                    </p>
                  </div>
                </div>
                <div className="neu-inset rounded-2xl p-4 text-xs space-y-1.5">
                  <p><strong>What happens next:</strong></p>
                  <p>1. Your request starts at <strong>{URGENCY_LEVEL_LABELS[createdTicket.urgencyLevel]}</strong> priority until a coordinator reviews it.</p>
                  <p>2. Once accepted, you will see verified urgency, chat updates, phone reach-outs, and scheduled rooms in History.</p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button type="button" onClick={() => setTab('history', createdTicket.ticketId)} className="px-5 py-2 rounded-full bg-[#2f5240] text-white text-xs font-semibold cursor-pointer">
                    View in History
                  </button>
                  <button type="button" onClick={() => {
                setTicketDesc('');
                setFormAnswers({});
                setWizardStep(1);
            }} className="neu-btn px-5 py-2 rounded-full text-xs font-semibold cursor-pointer">
                    Raise another ticket
                  </button>
                </div>
              </div>

              <WhileYouWaitCard resources={createdResources} title="While you wait — tools matched to your request" subtitle="You do not have to wait empty-handed. Try a calm guide or reminder below."/>
            </div>)}

          {wizardStep === 'CRISIS' && (<div className="space-y-4">
              <div className="neu-card p-5 border-2 border-rose-500 space-y-2">
                <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300">
                  <ShieldAlert className="w-5 h-5"/>
                  <h2 className="font-display font-bold text-base">Immediate Support Activated</h2>
                </div>
                <p className="text-xs text-[#3f4643] dark:text-slate-200">
                  You are not alone. We are reaching coordinators right now and bypassed normal queue limits.
                </p>
                {activeUrgentAlert && (<p className="text-xs font-semibold text-[#2f5240] dark:text-emerald-300">
                    Alert status: {activeUrgentAlert.status === 'Accepted'
                        ? `Accepted by ${activeUrgentAlert.acceptedBy?.name} (${activeUrgentAlert.acceptedBy?.phone || 'Campus Desk'})`
                        : `Reaching on-duty coordinators (Wave ${activeUrgentAlert.currentWave} of 4)`}
                  </p>)}
              </div>
              <HelplinesListCard helplines={crisisHelplines}/>
            </div>)}
        </div>)}

      {/* 3. HISTORY & ISSUE FEEDBACK */}
      {activeTab === 'history' && (<div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-5 space-y-2.5">
            {filteredTickets.map((t) => {
                const selected = detailData?.ticket.ticketId === t.ticketId;
                return (<button key={t._id} type="button" onClick={() => setTab('history', t.ticketId)} className={`w-full text-left p-4 rounded-[20px] transition-all cursor-pointer ${selected ? 'bg-[#2f5240] text-white shadow-md' : 'neu-card text-[#1c2220] dark:text-white'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-num text-xs font-bold">{t.ticketId}</span>
                    <div className="flex items-center gap-1.5">
                      <UrgencyBadge level={t.urgencyLevel}/>
                      <StatusBadge status={t.status}/>
                    </div>
                  </div>
                  <p className="text-xs font-semibold mt-1.5">{t.category}</p>
                  <p className={`text-[11px] line-clamp-2 mt-0.5 ${selected ? 'text-white/80' : 'text-[#646b68] dark:text-[#9ea7a2]'}`}>{t.description}</p>
                  <p className={`text-[10px] mt-1.5 ${selected ? 'text-white/70' : 'text-[#818884]'}`}>
                    {new Date(t.createdAt).toLocaleDateString()}
                  </p>
                </button>);
            })}
            {filteredTickets.length === 0 && (<div className="neu-card p-6 text-center text-xs text-[#646b68]">No tickets found.</div>)}
          </div>

          <div className="lg:col-span-7 space-y-4">
            {detailData ? (<>
                <div className="neu-card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num font-bold text-sm text-[#2f5240] dark:text-emerald-300">
                        {detailData.ticket.ticketId}
                      </span>
                      <span className="text-xs font-semibold">{detailData.ticket.category}</span>
                      {detailData.ticket.escalated && <EscalatedBadge />}
                    </div>
                    <div className="flex items-center gap-2">
                      <UrgencyBadge level={detailData.ticket.urgencyLevel}/>
                      <StatusBadge status={detailData.ticket.status}/>
                    </div>
                  </div>

                  <p className="text-xs text-[#3f4643] dark:text-slate-200 leading-relaxed">{detailData.ticket.description}</p>

                  {/* Claimed vs Verified Urgency Comparison */}
                  <div className="neu-inset rounded-2xl p-3.5 text-xs space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span>
                        You said: <strong className="capitalize">{detailData.ticket.urgencyAnswers?.howUrgent || 'this week'}</strong>
                      </span>
                      <span>
                        After review:{' '}
                        <strong className="text-[#2f5240] dark:text-emerald-300">
                          {detailData.ticket.urgencyStatus && detailData.ticket.urgencyStatus !== 'Unreviewed'
                            ? `${URGENCY_LEVEL_LABELS[detailData.ticket.verifiedUrgencyLevel || detailData.ticket.urgencyLevel]} (${detailData.ticket.urgencyStatus})`
                            : `${URGENCY_LEVEL_LABELS[detailData.ticket.urgencyLevel]} (Pending review)`}
                        </strong>
                      </span>
                    </div>
                    {detailData.ticket.urgencyReason && (<p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
                        Coordinator note: {detailData.ticket.urgencyReason}
                      </p>)}
                    <p className="text-[10px] text-[#646b68] dark:text-[#9ea7a2]">
                      Sharing consent: <strong>{detailData.ticket.shareConsent || 'needed_only'}</strong> · Identity:{' '}
                      <strong>{detailData.ticket.identityVisibility === 'id_only' ? 'Student ID only' : 'Name & contact'}</strong>
                    </p>
                  </div>

                  {Object.keys(detailData.ticket.formAnswers || {}).length > 0 && (<div className="neu-inset rounded-2xl p-3 text-[11px] space-y-1">
                      <p className="font-semibold text-[#474e4a] dark:text-slate-300">Submitted details</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {Object.entries(detailData.ticket.formAnswers).map(([k, v]) => (<p key={k} className="text-[#646b68] dark:text-[#9ea7a2]">
                            <span className="capitalize">{k.replace(/([A-Z])/g, ' $1')}: </span>
                            <strong className="text-[#1c2220] dark:text-white">{Array.isArray(v) ? v.join(', ') : String(v)}</strong>
                          </p>))}
                      </div>
                    </div>)}

                  <div className="pt-2">
                    <p className="text-[11px] font-semibold text-[#646b68] dark:text-[#9ea7a2] mb-2">Status Timeline</p>
                    <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
                      {['Submitted', 'Accepted', 'In Progress', 'Resolved'].map((stage, idx) => {
                        const tStatus = detailData.ticket.status;
                        const currentStageIdx = tStatus === 'Resolved' ? 3 : tStatus === 'In Progress' ? 2 : tStatus === 'Accepted' ? 1 : 0;
                        const reached = tStatus !== 'Blocked' && idx <= currentStageIdx;
                        return (<div key={stage} className={`rounded-xl py-2 px-1 font-semibold ${reached ? 'bg-[#2f5240] text-white' : 'neu-inset text-[#7a817e]'}`}>
                            {stage}
                          </div>);
                    })}
                    </div>
                  </div>
                </div>

                {/* Mental & Emotional > 3 Days Well-Being Check-In Prompt */}
                {detailData.checkInNeeded && (<form onSubmit={handleWellBeingCheckIn} className="neu-card p-5 space-y-3 border border-[#2f5240]/30">
                    <div className="flex items-center gap-2 text-[#2f5240] dark:text-emerald-300">
                      <HeartHandshake className="w-5 h-5"/>
                      <h3 className="font-display font-bold text-sm">How are you doing right now?</h3>
                    </div>
                    <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
                      Your Mental and Emotional request has been open for a few days. Let us know how you feel today (1 = feeling much worse / need urgent help, 5 = doing okay).
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {[1, 2, 3, 4, 5].map((n) => (<button key={n} type="button" onClick={() => setCheckInRating(n)} className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${checkInRating === n ? (n === 1 ? 'bg-rose-700 text-white' : 'bg-[#2f5240] text-white') : 'neu-btn'}`}>
                          {n} {n === 1 ? '· Urgent' : n === 5 ? '· Doing okay' : ''}
                        </button>))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input type="text" placeholder="Optional quick update for your coordinator..." value={checkInNote} onChange={(e) => setCheckInNote(e.target.value)} className="neu-inset flex-1 min-w-[180px] rounded-full px-3.5 py-1.5 text-xs"/>
                      <button type="submit" disabled={checkInBusy} className="px-4 py-1.5 rounded-full bg-[#2f5240] text-white text-xs font-semibold cursor-pointer">
                        {checkInBusy ? 'Saving...' : 'Send Check-In'}
                      </button>
                    </div>
                  </form>)}

                {/* Unified Journey Cross-Category Support SubTasks */}
                {(detailData.subTasks || []).length > 0 && (<div className="neu-card p-5 space-y-3">
                    <h3 className="font-display font-bold text-sm text-[#1c2220] dark:text-white flex items-center gap-2">
                      <GitBranch className="w-4 h-4 text-[#2f5240] dark:text-emerald-300"/>
                      Cross-Team Support Steps ({detailData.subTasks.length})
                    </h3>
                    <div className="space-y-2.5">
                      {detailData.subTasks.map((st) => (<div key={st._id} className="neu-inset rounded-2xl p-3.5 text-xs space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#1c2220] dark:text-white">
                              {st.category} Support
                            </span>
                            <StatusBadge status={st.status}/>
                          </div>
                          <p className="text-[#4a524e] dark:text-slate-300">{st.note}</p>
                          {st.waitsFor && (<p className="text-[11px] text-amber-700 dark:text-amber-300">
                              Scheduled after: {st.waitsFor.category} ({st.waitsFor.status})
                            </p>)}
                          {st.response && (<p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">
                              Outcome: {st.response}
                            </p>)}
                          {!st.consentApproved && !st.consentDeclined && (<div className="pt-1 flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                                Approval requested before sharing with {st.category}:
                              </span>
                              <button type="button" onClick={() => handleSubTaskConsent(detailData.ticket.ticketId, st._id, 'approve')} className="px-3 py-1 rounded-full bg-[#2f5240] text-white text-[11px] font-semibold cursor-pointer">
                                Approve
                              </button>
                              <button type="button" onClick={() => handleSubTaskConsent(detailData.ticket.ticketId, st._id, 'decline')} className="px-3 py-1 rounded-full bg-rose-700 text-white text-[11px] font-semibold cursor-pointer">
                                Decline
                              </button>
                            </div>)}
                        </div>))}
                    </div>
                  </div>)}

                {/* While-you-wait support card if lowered urgency or still open */}
                {(detailData.ticket.urgencyStatus === 'Lowered' || ['Pending', 'Accepted', 'In Progress'].includes(detailData.ticket.status)) && (detailData.resources || []).length > 0 && (
                  <WhileYouWaitCard resources={detailData.resources} title={detailData.ticket.urgencyStatus === 'Lowered' ? 'Helpful support tools while your coordinator prepares' : 'While you wait — self-guided support'} subtitle="Asking for help is always welcomed. Use these practical steps anytime."/>
                )}

                <div className="neu-card p-5 space-y-4">
                  <h3 className="font-display font-bold text-sm text-[#1c2220] dark:text-white">Issue feedback</h3>

                  {detailData.ticket.status === 'Pending' && (<div className="neu-inset rounded-2xl p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-xs">
                        <Clock className="w-4 h-4 text-amber-600 shrink-0"/>
                        <span>
                          <strong>Waiting for a coordinator</strong> in {detailData.ticket.category}.
                        </span>
                      </div>
                      {detailData.queuePosition && (<span className="font-mono-num text-xs font-bold text-[#2f5240] dark:text-emerald-300">
                          Queue #{detailData.queuePosition}
                        </span>)}
                    </div>)}

                  {detailData.ticket.status === 'Blocked' && (<div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-4 space-y-3">
                      <p className="text-xs font-semibold text-rose-900 dark:text-rose-200">
                        This request was reviewed and could not be accepted.
                      </p>
                      {detailData.ticket.blockedReason && (<p className="text-xs text-rose-800 dark:text-rose-300">Reason: {detailData.ticket.blockedReason}</p>)}
                      {detailData.appeal ? (<p className="text-xs font-semibold text-[#2f5240] dark:text-emerald-300">Appeal submitted ({detailData.appeal.status})</p>) : (<form onSubmit={async (e) => {
                            e.preventDefault();
                            if (!blockedAppealReason.trim())
                                return;
                            await api.post('/students/me/appeals', {
                                type: 'blocked_ticket',
                                ticketId: detailData.ticket.ticketId,
                                reason: blockedAppealReason.trim(),
                            });
                            setBlockedAppealReason('');
                            showToast({ title: 'Appeal Sent', body: 'Your appeal has been sent to Admin for review.' });
                            await loadTicketDetail(detailData.ticket.ticketId);
                        }} className="flex gap-2">
                          <input type="text" required placeholder="Explain why you want Admin to review this..." value={blockedAppealReason} onChange={(e) => setBlockedAppealReason(e.target.value)} className="neu-inset flex-1 rounded-full px-3 py-1.5 text-xs"/>
                          <button type="submit" className="px-4 py-1.5 rounded-full bg-[#2f5240] text-white text-xs font-semibold cursor-pointer">Appeal to Admin</button>
                        </form>)}
                    </div>)}

                  {detailData.interactions.filter((i) => i.type === 'call' || i.type === 'meet').map((inter) => {
                    if (inter.type === 'call') {
                        const phone = String(inter.payload?.coordinatorPhone || '');
                        const note = String(inter.payload?.note || '');
                        return (<div key={inter._id} className="neu-inset rounded-2xl p-4 space-y-1.5">
                            <p className="text-xs font-bold flex items-center gap-2 text-[#2f5240] dark:text-emerald-300">
                              <PhoneCall className="w-4 h-4"/>
                              Coordinator Phone Outreach
                            </p>
                            <p className="text-xs">Coordinator number: <strong className="font-mono-num">{phone}</strong></p>
                            {note && <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">{note}</p>}
                          </div>);
                    }
                    const labName = String(inter.payload?.labName || 'Support Room');
                    const location = String(inter.payload?.location || '');
                    const date = String(inter.payload?.date || '');
                    const slot = String(inter.payload?.slot || '');
                    return (<div key={inter._id} className="neu-inset rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-1">
                            <p className="text-xs font-bold flex items-center gap-2 text-[#2f5240] dark:text-emerald-300">
                              <MapPin className="w-4 h-4"/>
                              Scheduled In-person Meeting: {labName}
                            </p>
                            <p className="text-xs text-[#474e4a] dark:text-slate-300">{location} · {date} · <strong>{slot}</strong></p>
                          </div>
                          <button type="button" onClick={() => downloadCalendarInvite(labName, location, date, slot, detailData.ticket.ticketId)} className="neu-btn px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                            <CalendarPlus className="w-3.5 h-3.5"/>
                            Add to calendar
                          </button>
                        </div>);
                })}

                  {(detailData.ticket.status === 'Accepted' || detailData.ticket.status === 'In Progress' || detailData.ticket.status === 'Resolved' || detailData.interactions.some((i) => i.type === 'chat')) && (<div className="space-y-2">
                      <p className="text-xs font-semibold text-[#474e4a] dark:text-slate-300">
                        Coordinator Chat {detailData.ticket.acceptedBy ? `· ${detailData.ticket.acceptedBy.name}` : ''}
                      </p>
                      <LiveChatPanel ticketId={detailData.ticket.ticketId} viewerRole="student" canReply={detailData.ticket.status !== 'Blocked'}/>
                    </div>)}

                  {detailData.ticket.status === 'Resolved' && (<div className="pt-3 border-t border-black/8 dark:border-white/10 space-y-2">
                      {(detailData.ticket.feedbackRating || detailData.ticket.studentRating) ? (<p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                          <Star className="w-4 h-4 fill-amber-400 text-amber-400"/>
                          Thank you for rating this support {detailData.ticket.feedbackRating || detailData.ticket.studentRating}/5!
                        </p>) : (<form onSubmit={async (e) => {
                            e.preventDefault();
                            await api.post(`/tickets/${detailData.ticket.ticketId}/rate`, { rating: ratingValue, note: ratingNote });
                            await loadTicketDetail(detailData.ticket.ticketId);
                        }} className="space-y-2">
                          <p className="text-xs font-semibold">Did this help? Share quick feedback (1–5)</p>
                          <div className="flex flex-wrap items-center gap-2">
                            {[1, 2, 3, 4, 5].map((n) => (<button key={n} type="button" onClick={() => setRatingValue(n)} className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${ratingValue === n ? 'bg-[#2f5240] text-white' : 'neu-btn'}`}>
                                {n} ★
                              </button>))}
                            <input type="text" placeholder="Optional note..." value={ratingNote} onChange={(e) => setRatingNote(e.target.value)} className="neu-inset flex-1 rounded-full px-3 py-1 text-xs"/>
                            <button type="submit" className="px-4 py-1.5 rounded-full bg-[#2f5240] text-white text-xs font-semibold cursor-pointer">Send Feedback</button>
                          </div>
                        </form>)}
                    </div>)}
                </div>
              </>) : (<div className="neu-card p-8 text-center text-xs text-[#646b68]">
                Select a ticket on the left to view its timeline and Issue feedback.
              </div>)}
          </div>
        </div>)}

      {/* 4. URGENT REMINDER */}
      {activeTab === 'urgent' && (<div className="max-w-3xl space-y-4">
          <div className="neu-inset rounded-2xl px-4 py-2.5 flex items-center gap-2 text-xs text-[#2f5240] dark:text-emerald-300 font-semibold">
            <ShieldCheck className="w-4 h-4 shrink-0"/>
            <span>{FAIR_HONOUR_SENTENCE}</span>
          </div>

          {!activeUrgentAlert ? (<form onSubmit={handleSubmitUrgent} className="neu-card p-6 space-y-4">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-[#b91c1c] text-white flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5"/>
                </span>
                <div>
                  <h2 className="font-display font-bold text-lg text-[#1c2220] dark:text-white">I need urgent help</h2>
                  <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
                    Rings on-duty senior coordinators in waves while immediately showing grounding tips and emergency helplines.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 p-3.5 text-xs text-amber-950 dark:text-amber-100">
                Use this for urgent situations. First accidental triggers receive a gentle reminder with zero score loss.
              </div>

              {urgentErr && (<p className="rounded-xl bg-rose-100 text-rose-800 px-3 py-2 text-xs font-medium">{urgentErr}</p>)}

              <div>
                <label htmlFor="urgent-desc" className="block text-xs font-semibold mb-1">
                  What is happening right now? <span className="text-rose-600">*</span>
                </label>
                <textarea id="urgent-desc" rows={3} required placeholder="Briefly describe your urgent situation..." value={urgentDesc} onChange={(e) => setUrgentDesc(e.target.value)} className="neu-inset w-full rounded-2xl p-3 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500/40"/>
              </div>

              <div>
                <label htmlFor="urgent-phone" className="block text-xs font-semibold mb-1">Phone number (optional)</label>
                <input id="urgent-phone" type="text" placeholder="e.g. +1-555-0201" value={urgentPhone} onChange={(e) => setUrgentPhone(e.target.value)} className="neu-inset w-full rounded-xl px-3 py-2 text-xs"/>
              </div>

              <button type="submit" disabled={urgentSubmitting} className="w-full py-3 rounded-full bg-[#b91c1c] hover:bg-[#991b1b] text-white text-sm font-semibold shadow-md cursor-pointer disabled:opacity-60">
                {urgentSubmitting ? 'Starting Urgent Alert...' : 'I need urgent help'}
              </button>
            </form>) : (<div className="space-y-4">
              <div className="neu-card p-6 space-y-4">
                {activeUrgentAlert.status === 'Ringing' && (<div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <span className="w-10 h-10 rounded-full bg-rose-600 text-white flex items-center justify-center animate-pulse">
                        <PhoneCall className="w-5 h-5"/>
                      </span>
                      <div>
                        <h2 className="font-display font-bold text-lg text-[#1c2220] dark:text-white">
                          You are not alone. We are reaching people now.
                        </h2>
                        <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
                          Wave {activeUrgentAlert.currentWave} of 4 is active — contacting available coordinators right now.
                        </p>
                      </div>
                    </div>

                    {/* Calm Wave Progress Bar without stressful countdown */}
                    <div className="grid grid-cols-4 gap-2 pt-1 text-center text-[11px]">
                      {[1, 2, 3, 4].map((w) => (<div key={w} className={`rounded-xl py-1.5 px-2 font-semibold ${activeUrgentAlert.currentWave >= w ? 'bg-[#2f5240] text-white' : 'neu-inset text-[#7a817e]'}`}>
                          Wave {w}{w === 4 ? ' (All)' : ''}
                        </div>))}
                    </div>
                  </div>)}

                {activeUrgentAlert.status === 'Accepted' && (<div className="space-y-2">
                    <div className="flex items-center gap-2 text-[#2f5240] dark:text-emerald-300">
                      <CheckCircle2 className="w-6 h-6"/>
                      <h2 className="font-display font-bold text-lg">A coordinator is responding</h2>
                    </div>
                    <p className="text-xs text-[#3f4643] dark:text-slate-200">
                      Coordinator: <strong>{activeUrgentAlert.acceptedBy?.name}</strong> ({activeUrgentAlert.acceptedBy?.category})
                    </p>
                    <p className="text-xs font-mono-num">
                      Contact phone: <strong>{activeUrgentAlert.acceptedBy?.phone || 'Campus Emergency Desk'}</strong>
                    </p>
                    {activeUrgentAlert.ticket?.ticketId && (<button type="button" onClick={() => setTab('history', activeUrgentAlert.ticket.ticketId)} className="mt-2 px-4 py-2 rounded-full bg-[#2f5240] text-white text-xs font-semibold cursor-pointer">
                        Open Case {activeUrgentAlert.ticket.ticketId}
                      </button>)}
                  </div>)}

                {activeUrgentAlert.status === 'TimedOut' && (<div className="space-y-2">
                    <h2 className="font-display font-bold text-lg text-rose-700 dark:text-rose-300">
                      Help is still being arranged — please use a support line below
                    </h2>
                    <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
                      All coordinators and Admin were notified, and your ticket stays pinned at the top of every queue.
                    </p>
                  </div>)}

                {/* Immediate Grounding & Breathing Tip */}
                <div className="neu-inset rounded-2xl p-4 space-y-2">
                  <p className="text-xs font-bold text-[#2f5240] dark:text-emerald-300 flex items-center gap-1.5">
                    <Wind className="w-4 h-4"/>
                    Take one slow breath while we connect you
                  </p>
                  <p className="text-xs text-[#3b423e] dark:text-slate-200 leading-relaxed">
                    <strong>4-7-8 Breathing:</strong> Breathe in gently for 4 seconds, hold softly for 7 seconds, and breathe out slowly for 8 seconds. Look around and name 3 steady objects near you.
                  </p>
                </div>

                <div>
                  <button type="button" onClick={() => {
                    setActiveUrgentAlert(null);
                    setUrgentHelplines([]);
                }} className="neu-btn px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer">
                    Start new urgent check
                  </button>
                </div>
              </div>

              {urgentHelplines.length > 0 && <HelplinesListCard helplines={urgentHelplines}/>}
            </div>)}
        </div>)}

      {/* 5. PROFILE & HONOUR SCORE */}
      {activeTab === 'profile' && (<div className="space-y-4">
          <div className="neu-inset rounded-2xl px-4 py-2.5 flex items-center gap-2 text-xs text-[#2f5240] dark:text-emerald-300 font-semibold">
            <ShieldCheck className="w-4 h-4 shrink-0"/>
            <span>{FAIR_HONOUR_SENTENCE}</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 neu-card p-6 space-y-4">
              <div className="flex items-center gap-3">
                <img src={user.avatarUrl || '/src/assets/images/avatar_student_ravi_1796925374680.jpg'} alt={user.name} className="w-12 h-12 rounded-full object-cover"/>
                <div>
                  <h2 className="font-display font-bold text-lg text-[#1c2220] dark:text-white">{user.name}</h2>
                  <p className="text-xs font-mono-num text-[#646b68] dark:text-[#9ea7a2]">{user.userId}</p>
                </div>
              </div>
              <div className="neu-inset rounded-2xl p-4 text-xs space-y-1.5">
                <p>Email: <strong>{user.email}</strong></p>
                <p>Phone: <strong>{user.phone || 'Not provided'}</strong></p>
                <p>Role: <strong className="capitalize">{user.role}</strong></p>
              </div>
            </div>

            <div className="lg:col-span-7 neu-card p-6 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-[#2f5240] dark:text-emerald-300"/>
                  <h3 className="font-display font-bold text-base text-[#1c2220] dark:text-white">Honour Score</h3>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#e3ebdf] dark:bg-emerald-950/60 text-[#2f5240] dark:text-emerald-300 text-xs font-bold">
                  {honourData?.honourTier || user.honourTier} Tier
                </span>
              </div>

              <div className="flex items-baseline gap-3">
                <span className="font-display font-bold text-4xl font-mono-num text-[#1c2220] dark:text-white">
                  {honourData?.honourScore ?? user.honourScore}
                </span>
                <span className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
                  / 100 · Starter (&lt;60), Good (60–89), Excellent (90+)
                </span>
              </div>

              <p className="text-xs text-[#646b68] dark:text-[#9ea7a2] leading-relaxed">
                Your Honour Score affects <strong>one thing only</strong>: it adds a small capped tiebreaker (up to 5 points) in queue priority. It never blocks any feature and never lowers your access to help. Wrong categories or transferred requests never count against you.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Gentle Warnings (separate from score changes) */}
            <div className="neu-card p-5 space-y-3">
              <h3 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600"/>
                Gentle Warnings ({warningEvents.length})
              </h3>
              <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
                First-time alerts flagged as non-urgent are recorded as friendly guidance with zero points deducted.
              </p>
              <div className="space-y-2">
                {warningEvents.map((ev) => (<div key={ev._id} className="neu-inset rounded-2xl p-3.5 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-amber-800 dark:text-amber-300">Gentle Reminder (0 pts)</span>
                      <span className="text-[10px] text-[#646b68]">{new Date(ev.createdAt).toLocaleDateString()}</span>
                    </div>
                    <p className="text-[#4a524e] dark:text-slate-300">{ev.reason}</p>
                  </div>))}
                {warningEvents.length === 0 && <p className="text-xs text-[#646b68]">No gentle warnings recorded.</p>}
              </div>
            </div>

            {/* Score Changes + Appeal */}
            <div className="neu-card p-5 space-y-3">
              <h3 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white">
                Score Adjustments &amp; Restorations ({scoreAdjustmentEvents.length})
              </h3>
              <div className="space-y-2.5">
                {scoreAdjustmentEvents.map((ev) => (<div key={ev._id} className="neu-inset rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-[#1c2220] dark:text-white">
                        {ev.change > 0 ? `+${ev.change}` : ev.change} pts ({ev.previousScore} → {ev.newScore})
                      </p>
                      <p className="text-[#646b68] dark:text-[#9ea7a2] mt-0.5">{ev.reason}</p>
                      <p className="text-[10px] text-[#808884] mt-0.5">
                        Reviewed by {ev.actor} · {new Date(ev.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    {ev.change < 0 && (<button type="button" onClick={() => setAppealEventId(ev._id)} className="neu-btn px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer">
                        Appeal
                      </button>)}
                  </div>))}
                {scoreAdjustmentEvents.length === 0 && <p className="text-xs text-[#646b68]">No honour score adjustments recorded.</p>}
              </div>

              {appealEventId && (<form onSubmit={async (e) => {
                        e.preventDefault();
                        if (!honourAppealReason.trim())
                            return;
                        await api.post('/students/me/appeals', {
                            type: 'honour_decrease',
                            honourEventId: appealEventId,
                            reason: honourAppealReason.trim(),
                        });
                        setAppealEventId('');
                        setHonourAppealReason('');
                        showToast({ title: 'Appeal Sent', body: 'Your honour appeal was submitted to Admin.' });
                        await Promise.all([loadStudentData(), refreshUser()]);
                    }} className="pt-2 flex flex-wrap gap-2">
                  <input type="text" required placeholder="Write why you are appealing this decrease..." value={honourAppealReason} onChange={(e) => setHonourAppealReason(e.target.value)} className="neu-inset flex-1 rounded-full px-4 py-2 text-xs"/>
                  <button type="submit" className="px-4 py-2 rounded-full bg-[#2f5240] text-white text-xs font-semibold cursor-pointer">Submit Appeal</button>
                  <button type="button" onClick={() => setAppealEventId('')} className="neu-btn px-3 py-2 rounded-full text-xs font-semibold cursor-pointer">Cancel</button>
                </form>)}
            </div>
          </div>

          <ProfilePasswordCard />
        </div>)}
    </div>);
}
