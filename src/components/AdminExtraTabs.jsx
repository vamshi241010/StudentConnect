import React, { useEffect, useState } from 'react';
import { BarChart3, Clock, FileText, Pencil, PhoneCall, Save, Search, ShieldCheck, SlidersHorizontal, TrendingUp } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { StatCard } from './StatCard';

const WAVE_COLORS = ['#2f5240', '#588157', '#84a98c', '#b7a98a', '#b91c1c'];

export function AdminImpactTab({ impact }) {
    if (!impact) {
        return (<div className="neu-card p-8 text-center text-xs text-[#646b68] dark:text-[#9ea7a2]">
        Loading prototype results...
      </div>);
    }

    const coordChartData = (impact.perCoordinator || []).map((c) => ({
        name: c.name.split(' ')[0] + (c.userId ? ` (${c.userId.slice(-3)})` : ''),
        count: c.count,
    }));

    return (<div className="space-y-5">
      <div className="neu-inset rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-[#2f5240] dark:text-emerald-300 inline-flex items-center gap-1.5">
          <TrendingUp className="w-4 h-4"/>
          {impact.label || 'Prototype results'} — Live database measurements across all well-being desks
        </span>
        <span className="font-mono-num text-[#646b68] dark:text-[#9ea7a2]">
          {impact.totalTickets} tickets · {impact.subTasksCount} cross-category subtasks · {impact.totalUrgentOutcomes} urgent waves logged
        </span>
      </div>

      {/* Top KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard title="Avg First Response" value={`${impact.avgFirstResponseMinutes} min`} changeText="Ticket submission → response" trend="up"/>
        <StatCard title="Avg Resolution Time" value={`${impact.avgResolutionHours} hrs`} changeText="Created → resolved" trend="up"/>
        <StatCard title="Student Satisfaction" value={impact.ratedCount ? `${impact.avgSatisfaction} / 5` : 'No ratings'} changeText={`${impact.ratedCount} student ratings`} trend="up"/>
        <StatCard title="Urgent Accept Speed" value={`${impact.avgUrgentAcceptSeconds}s`} changeText={`${impact.totalUrgentOutcomes} urgent alerts tracked`} trend="neutral"/>
      </div>

      {/* Fairness & Workflow Breakdown Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="neu-card p-4 space-y-1">
          <p className="text-[11px] font-semibold text-[#646b68] dark:text-[#9ea7a2] uppercase">Urgency Review Edits</p>
          <p className="font-display font-bold text-2xl font-mono-num text-[#1c2220] dark:text-white">
            {impact.urgencyCorrections?.totalCorrected ?? 0}
          </p>
          <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
            {impact.urgencyCorrections?.raised ?? 0} raised · {impact.urgencyCorrections?.lowered ?? 0} lowered · {impact.urgencyCorrections?.confirmed ?? 0} confirmed
          </p>
        </div>

        <div className="neu-card p-4 space-y-1">
          <p className="text-[11px] font-semibold text-[#646b68] dark:text-[#9ea7a2] uppercase">Transfers &amp; SubTasks</p>
          <p className="font-display font-bold text-2xl font-mono-num text-[#1c2220] dark:text-white">
            {impact.transfersCount + impact.subTasksCount}
          </p>
          <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
            {impact.transfersCount} transfers · {impact.subTasksCount} cross-category subtasks
          </p>
        </div>

        <div className="neu-card p-4 space-y-1">
          <p className="text-[11px] font-semibold text-[#646b68] dark:text-[#9ea7a2] uppercase">Slow-Ticket Escalations</p>
          <p className="font-display font-bold text-2xl font-mono-num text-rose-700 dark:text-rose-300">
            {impact.escalationsCount}
          </p>
          <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
            {impact.ticketEscalations} tickets · {impact.subTaskEscalations} blocking subtasks
          </p>
        </div>

        <div className="neu-card p-4 space-y-1">
          <p className="text-[11px] font-semibold text-[#646b68] dark:text-[#9ea7a2] uppercase">Warnings vs Penalties</p>
          <p className="font-display font-bold text-2xl font-mono-num text-[#1c2220] dark:text-white">
            {impact.warningsIssued} : {impact.penaltiesApproved}
          </p>
          <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
            {impact.warningsIssued} gentle warnings · {impact.penaltiesApproved} approved penalties
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-6 neu-card p-5 space-y-3">
          <h3 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#2f5240] dark:text-emerald-300"/>
            Tickets per Well-being Category
          </h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={impact.perCategory || []} margin={{ top: 10, right: 12, left: -12, bottom: 28 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2}/>
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#646b68' }} interval={0} angle={-12} textAnchor="end"/>
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#646b68' }}/>
                <Tooltip />
                <Bar dataKey="count" fill="#2f5240" radius={[8, 8, 0, 0]} barSize={32} isAnimationActive={false}/>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-6 neu-card p-5 space-y-3">
          <h3 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#2f5240] dark:text-emerald-300"/>
            Urgent Alerts Answered per Wave (%)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={(impact.urgentWaveBreakdown || []).filter((w) => w.count > 0)} dataKey="count" nameKey="label" innerRadius={42} outerRadius={78} paddingAngle={2} isAnimationActive={false}>
                    {(impact.urgentWaveBreakdown || []).filter((w) => w.count > 0).map((entry, idx) => (<Cell key={entry.label} fill={WAVE_COLORS[idx % WAVE_COLORS.length]}/>))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2">
              {(impact.urgentWaveBreakdown || []).map((w, idx) => (<div key={w.label} className="neu-inset rounded-xl px-3 py-2 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-semibold">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: WAVE_COLORS[idx % WAVE_COLORS.length] }}/>
                    {w.label}
                  </span>
                  <span className="font-mono-num font-bold">
                    {w.percent}% ({w.count})
                  </span>
                </div>))}
            </div>
          </div>
        </div>
      </div>

      {/* Tickets per Coordinator */}
      <div className="neu-card p-5 space-y-3">
        <h3 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white">
          Tickets Handled per Coordinator
        </h3>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={coordChartData} margin={{ top: 10, right: 12, left: -12, bottom: 28 }}>
              <CartesianGrid strokeDasharray="3 3" opacity={0.2}/>
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#646b68' }} interval={0} angle={-15} textAnchor="end"/>
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#646b68' }}/>
              <Tooltip />
              <Bar dataKey="count" fill="#588157" radius={[8, 8, 0, 0]} barSize={28} isAnimationActive={false}/>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>);
}

export function AdminSettingsTab({ settings, demoMode, helplines, onSaveSettings, onEditHelpline }) {
    const [form, setForm] = useState(settings || {});
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (settings)
            setForm(settings);
    }, [settings]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            await onSaveSettings(form);
        }
        finally {
            setSaving(false);
        }
    };

    const numInput = (key, label, hint, min, max) => (<div>
      <label className="block text-xs font-semibold mb-1">{label}</label>
      <input type="number" min={min} max={max} value={form[key] ?? ''} onChange={(e) => setForm((prev) => ({ ...prev, [key]: Number(e.target.value) }))} className="neu-inset w-full rounded-xl px-3 py-2 text-xs font-mono-num focus:outline-none"/>
      {hint && <p className="text-[10px] text-[#646b68] dark:text-[#9ea7a2] mt-0.5">{hint}</p>}
    </div>);

    return (<div className="space-y-5">
      <form onSubmit={handleSubmit} className="neu-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-[#2f5240] dark:text-emerald-300"/>
            <div>
              <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white">
                Urgent Wave &amp; Slow-Ticket Escalation Rules
              </h2>
              <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
                {demoMode
                ? 'DEMO_MODE is enabled: demo timers are active right now so waves and timeouts run quickly.'
                : 'Standard production timers are active.'}
              </p>
            </div>
          </div>
          <button type="submit" disabled={saving} className="px-5 py-2 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
            <Save className="w-3.5 h-3.5"/>
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {numInput('waveSize', 'Wave Size (Coordinators per wave)', 'Default: 5 seniors per wave', 1, 20)}
          {numInput('waveSeconds', 'Standard Wave Interval (seconds)', 'Used when DEMO_MODE is false', 5, 300)}
          {numInput('timeoutSeconds', 'Standard Timeout Limit (seconds)', 'Triggers fallback escalation', 15, 1800)}
          {numInput('demoWaveSeconds', 'DEMO_MODE Wave Interval (seconds)', 'Fast preview wave timing', 3, 120)}
          {numInput('demoTimeoutSeconds', 'DEMO_MODE Timeout (seconds)', 'Fast preview timeout', 10, 600)}
          {numInput('stage2Multiplier', 'Stage 2 Escalation Multiplier', 'e.g. 2× Stage 1 time limit', 1.5, 5)}
        </div>

        <div className="pt-4 border-t border-black/8 dark:border-white/8 space-y-3">
          <h3 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white">
            Pending Ticket &amp; SubTask Escalation Thresholds (minutes)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {numInput('escalationLevel4Minutes', 'Level 4 (Emergency) Limit', 'Default: 2 min', 1, 120)}
            {numInput('escalationLevel3Minutes', 'Level 3 (High) Limit', 'Default: 10 min', 1, 240)}
            {numInput('escalationLevel2Minutes', 'Level 2 (Medium) Limit', 'Default: 60 min', 2, 720)}
            {numInput('escalationLevel1Minutes', 'Level 1 (Low) Limit', 'Default: 240 min (4h)', 5, 1440)}
            {numInput('subTaskIdleMinutes', 'Cross-Category SubTask Idle Limit', 'Default: 15 min', 1, 720)}
            {numInput('acceptedIdleMinutes', 'Accepted Case Inactivity Reminder', 'Default: 30 min', 1, 1440)}
          </div>
        </div>
      </form>

      <div className="neu-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <PhoneCall className="w-5 h-5 text-[#2f5240] dark:text-emerald-300"/>
          <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white">
            Helplines Directory
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(helplines || []).map((h) => (<div key={h._id} className="neu-inset rounded-2xl p-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#1c2220] dark:text-white">{h.name}</p>
                <p className="text-xs font-mono-num font-semibold text-rose-700 dark:text-rose-300 mt-0.5">
                  {h.number}
                </p>
                <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2] mt-1">{h.description}</p>
              </div>
              <button type="button" onClick={() => onEditHelpline(h)} className="neu-pill px-3 py-1 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0">
                <Pencil className="w-3 h-3"/>
                Edit
              </button>
            </div>))}
        </div>
      </div>
    </div>);
}

const AUDIT_ACTIONS = [
    'viewed',
    'accepted',
    'urgency_verified',
    'transferred',
    'blocked',
    'resolved',
    'subtask_created',
    'subtask_updated',
    'escalated',
    'honour_requested',
    'honour_decided',
    'false_alert_marked',
    'conversation_reported',
    'password_changed',
    'user_created',
    'user_deleted',
    'settings_updated',
    'ticket_reassigned',
];

export function AdminAuditLogTab({ logs, filters, onChangeFilters }) {
    return (<div className="neu-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FileText className="w-5 h-5 text-[#2f5240] dark:text-emerald-300"/>
          <div>
            <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white">
              Security &amp; Workflow Audit Log ({logs.length})
            </h2>
            <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
              Metadata audit trail without exposing private student ticket answers or chat text.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full neu-inset text-[11px] font-semibold text-[#2f5240] dark:text-emerald-300">
          <ShieldCheck className="w-3.5 h-3.5"/>
          Privacy-preserving metadata only
        </span>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#7a817e] absolute left-3 top-1/2 -translate-y-1/2"/>
          <input type="search" value={filters.q} onChange={(e) => onChangeFilters({ ...filters, q: e.target.value })} placeholder="Filter by ticket ID, user, or text..." className="neu-inset w-full rounded-full pl-8 pr-3 py-2 text-xs focus:outline-none"/>
        </div>

        <select aria-label="Filter by action" value={filters.action} onChange={(e) => onChangeFilters({ ...filters, action: e.target.value })} className="neu-inset rounded-full px-3.5 py-2 text-xs focus:outline-none">
          <option value="">All Actions</option>
          {AUDIT_ACTIONS.map((a) => (<option key={a} value={a}>{a.replace(/_/g, ' ')}</option>))}
        </select>

        <select aria-label="Filter by actor role" value={filters.role} onChange={(e) => onChangeFilters({ ...filters, role: e.target.value })} className="neu-inset rounded-full px-3.5 py-2 text-xs focus:outline-none">
          <option value="">All Roles</option>
          <option value="student">Student</option>
          <option value="coordinator">Coordinator</option>
          <option value="admin">Admin</option>
          <option value="system">System</option>
        </select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-separate border-spacing-y-2">
          <thead>
            <tr className="text-[11px] font-semibold text-[#646b68] dark:text-[#9ea7a2] uppercase">
              <th className="px-3 py-2">When</th>
              <th className="px-3 py-2">Actor</th>
              <th className="px-3 py-2">Action</th>
              <th className="px-3 py-2">Ticket</th>
              <th className="px-3 py-2">Details</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (<tr key={log._id} className="neu-inset text-xs">
                <td className="px-3 py-2.5 rounded-l-xl whitespace-nowrap text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
                  {new Date(log.timestamp).toLocaleString()}
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  <span className="font-semibold text-[#1c2220] dark:text-white">{log.actorName}</span>{' '}
                  <span className="font-mono-num text-[10px] text-[#646b68] dark:text-[#9ea7a2]">
                    ({log.actorUserId} · {log.actorRole})
                  </span>
                </td>
                <td className="px-3 py-2.5 whitespace-nowrap">
                  <span className="px-2 py-0.5 rounded-full bg-[#e3ebdf] dark:bg-emerald-950/60 text-[#2f5240] dark:text-emerald-300 text-[10px] font-semibold uppercase">
                    {String(log.action).replace(/_/g, ' ')}
                  </span>
                </td>
                <td className="px-3 py-2.5 font-mono-num font-bold whitespace-nowrap">
                  {log.ticketCode || '—'}
                </td>
                <td className="px-3 py-2.5 rounded-r-xl text-[#3b423e] dark:text-slate-200">
                  {log.details}
                </td>
              </tr>))}
            {logs.length === 0 && (<tr>
                <td colSpan={5} className="py-8 text-center text-xs text-[#646b68] dark:text-[#9ea7a2]">
                  No audit log entries match the current filters.
                </td>
              </tr>)}
          </tbody>
        </table>
      </div>
    </div>);
}
