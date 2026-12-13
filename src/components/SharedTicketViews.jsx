import React, { useCallback, useEffect, useState } from 'react';
import { Flag, Lock, PhoneCall, Send, ShieldAlert } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function UrgencyBadge({ level }) {
    const map = {
        4: {
            label: 'Emergency',
            cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200',
        },
        3: {
            label: 'High',
            cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200',
        },
        2: {
            label: 'Medium',
            cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200',
        },
        1: {
            label: 'Low',
            cls: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
        },
    };
    const info = map[level] || map[2];
    return (<span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${info.cls}`}>
      {info.label}
    </span>);
}

export function StatusBadge({ status }) {
    const cls = status === 'Resolved' || status === 'Done'
        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
        : status === 'Blocked' || status === 'Declined'
            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
            : status === 'In Progress' || status === 'Accepted'
                ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200';
    return (<span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${cls}`}>
      {status}
    </span>);
}

export function EscalatedBadge() {
    return (<span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-semibold w-fit">
      <ShieldAlert className="w-3 h-3"/>
      Escalated
    </span>);
}

export function LiveChatPanel({ ticketId, viewerRole, canReply = true, onReported }) {
    const [messages, setMessages] = useState([]);
    const [text, setText] = useState('');
    const [sending, setSending] = useState(false);
    const [showReportBox, setShowReportBox] = useState(false);
    const [reportReason, setReportReason] = useState('');
    const [reportBusy, setReportBusy] = useState(false);
    const [reportMsg, setReportMsg] = useState('');

    const loadMessages = useCallback(async () => {
        try {
            const res = await api.get(`/tickets/${ticketId}/messages`);
            setMessages(res.data.messages || []);
        }
        catch {
            // ignore transient errors
        }
    }, [ticketId]);

    useEffect(() => {
        loadMessages();
        const timer = setInterval(loadMessages, 5000);
        return () => clearInterval(timer);
    }, [loadMessages]);

    const sendMessage = async (e) => {
        e.preventDefault();
        if (!text.trim() || sending)
            return;
        setSending(true);
        try {
            await api.post(`/tickets/${ticketId}/messages`, { text: text.trim() });
            setText('');
            await loadMessages();
        }
        finally {
            setSending(false);
        }
    };

    const submitReport = async (e) => {
        e.preventDefault();
        setReportBusy(true);
        try {
            await api.post(`/tickets/${ticketId}/report-chat`, {
                reason: reportReason.trim() || 'Requested Admin safety review of this chat.',
            });
            setShowReportBox(false);
            setReportReason('');
            setReportMsg('Admin has been notified for safety review.');
            if (onReported)
                onReported();
        }
        finally {
            setReportBusy(false);
        }
    };

    return (<div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
        <span className="inline-flex items-center gap-1.5">
          <Lock className="w-3 h-3 text-[#2f5240] dark:text-emerald-300 shrink-0"/>
          Messages are stored and visible only to you and your coordinator.
        </span>
        {viewerRole === 'student' && (<button type="button" onClick={() => setShowReportBox((v) => !v)} className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-300 font-semibold hover:underline cursor-pointer">
            <Flag className="w-3 h-3"/>
            Report this conversation
          </button>)}
      </div>

      {reportMsg && (<p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          {reportMsg}
        </p>)}

      {showReportBox && (<form onSubmit={submitReport} className="neu-inset rounded-2xl p-3 flex flex-wrap gap-2 items-center">
          <input type="text" placeholder="Tell Admin what happened (optional)..." value={reportReason} onChange={(e) => setReportReason(e.target.value)} className="neu-card flex-1 min-w-[180px] rounded-full px-3 py-1.5 text-xs focus:outline-none"/>
          <button type="submit" disabled={reportBusy} className="px-3.5 py-1.5 rounded-full bg-rose-700 text-white text-xs font-semibold cursor-pointer">
            {reportBusy ? 'Sending...' : 'Notify Admin'}
          </button>
          <button type="button" onClick={() => setShowReportBox(false)} className="neu-btn px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer">
            Cancel
          </button>
        </form>)}

      <div className="neu-inset rounded-2xl p-3.5 max-h-64 overflow-y-auto space-y-2.5">
        {messages.length === 0 ? (<p className="text-xs text-[#646b68] dark:text-[#9ea7a2] text-center py-4">
            No messages yet. Start the conversation below.
          </p>) : (messages.map((m) => {
            const mine = m.sender === viewerRole;
            return (<div key={m._id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                <div className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${mine
                    ? 'bg-[#2f5240] text-white'
                    : 'bg-white dark:bg-[#2a2e35] text-[#1c2220] dark:text-slate-100 shadow-xs'}`}>
                  <p className="text-[10px] opacity-75 mb-0.5 capitalize">{m.sender}</p>
                  <p>{m.text}</p>
                </div>
              </div>);
        }))}
      </div>

      {canReply && (<form onSubmit={sendMessage} className="flex gap-2">
          <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a message..." aria-label="Chat message" className="neu-inset flex-1 rounded-full px-4 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#2f5240]/40"/>
          <button type="submit" disabled={sending || !text.trim()} className="px-4 py-2 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
            <Send className="w-3.5 h-3.5"/>
            Send
          </button>
        </form>)}
    </div>);
}

export function HelplinesListCard({ helplines }) {
    return (<div className="neu-card p-5 space-y-3 border border-rose-200 dark:border-rose-900/50">
      <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300">
        <ShieldAlert className="w-5 h-5 shrink-0"/>
        <h3 className="font-display font-bold text-sm">
          Immediate Support Helplines
        </h3>
      </div>
      <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
        Help is being arranged for you on campus. You can also reach trained support lines right away using the tap-to-call numbers below.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {helplines.map((h) => (<div key={h._id} className="neu-inset rounded-2xl p-3.5 flex flex-col justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#1c2220] dark:text-white">{h.name}</p>
              <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2] mt-0.5">{h.description}</p>
            </div>
            <a href={`tel:${h.number.replace(/[^0-9+]/g, '')}`} className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-[#b91c1c] hover:bg-[#991b1b] text-white text-xs font-semibold w-fit">
              <PhoneCall className="w-3.5 h-3.5"/>
              Tap to call: {h.number}
            </a>
          </div>))}
      </div>
    </div>);
}

export function ProfilePasswordCard() {
    const { changePassword } = useAuth();
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [msg, setMsg] = useState('');
    const [err, setErr] = useState('');
    const [saving, setSaving] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setMsg('');
        setErr('');
        if (newPassword !== confirmPassword) {
            setErr('New password and confirmation do not match.');
            return;
        }
        setSaving(true);
        try {
            await changePassword(currentPassword, newPassword);
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            setMsg('Password updated successfully.');
        }
        catch (error) {
            const m = error?.response?.data?.error || 'Could not update password.';
            setErr(m);
        }
        finally {
            setSaving(false);
        }
    };

    return (<div className="neu-card p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Lock className="w-4 h-4 text-[#2f5240] dark:text-emerald-300"/>
        <h3 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white">
          Change Password
        </h3>
      </div>
      {msg && (<p className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">{msg}</p>)}
      {err && <p className="text-xs text-rose-700 dark:text-rose-300 font-medium">{err}</p>}
      <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <input type="password" required placeholder="Current password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="neu-inset rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#2f5240]/40"/>
        <input type="password" required placeholder="New password (8+ chars, A-z, 0-9, !@#)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="neu-inset rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#2f5240]/40"/>
        <div className="flex gap-2">
          <input type="password" required placeholder="Confirm new password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="neu-inset flex-1 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#2f5240]/40"/>
          <button type="submit" disabled={saving} className="px-4 py-2 rounded-full bg-[#2f5240] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 whitespace-nowrap">
            {saving ? 'Saving...' : 'Update'}
          </button>
        </div>
      </form>
    </div>);
}
