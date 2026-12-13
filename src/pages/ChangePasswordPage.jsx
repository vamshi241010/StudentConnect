import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Circle, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
export function ChangePasswordPage() {
    const { user, changePassword, logout } = useAuth();
    const navigate = useNavigate();
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);
    if (!user)
        return null;
    const rules = [
        { label: 'At least 8 characters', ok: newPassword.length >= 8 },
        { label: 'One uppercase letter (A-Z)', ok: /[A-Z]/.test(newPassword) },
        { label: 'One lowercase letter (a-z)', ok: /[a-z]/.test(newPassword) },
        { label: 'One number (0-9)', ok: /[0-9]/.test(newPassword) },
        { label: 'One special character (!@#$...)', ok: /[^A-Za-z0-9]/.test(newPassword) },
        {
            label: 'Matches confirmation',
            ok: newPassword.length > 0 && newPassword === confirmPassword,
        },
    ];
    const allValid = rules.every((r) => r.ok) && currentPassword.length > 0;
    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        if (!allValid) {
            setError('Please satisfy all password strength requirements before continuing.');
            return;
        }
        setSubmitting(true);
        try {
            await changePassword(currentPassword, newPassword);
            navigate('/', { replace: true });
        }
        catch (err) {
            const msg = err?.response?.data?.error ||
                'Could not update password.';
            setError(msg);
        }
        finally {
            setSubmitting(false);
        }
    };
    return (<div className="min-h-screen bg-[#ebebec] dark:bg-[#181a1e] text-[#1c2220] dark:text-[#eef1ef] flex items-center justify-center p-4">
      <div className="w-full max-w-md neu-card p-7 space-y-5">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-2xl bg-[#2f5240] text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5"/>
          </span>
          <div>
            <h1 className="font-display font-bold text-xl text-[#1c2220] dark:text-white">
              Set your new password
            </h1>
            <p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
              Welcome, {user.name} ({user.userId}). Please replace your temporary password to continue.
            </p>
          </div>
        </div>

        {error && (<div className="rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 px-3.5 py-2.5 text-xs font-medium">
            {error}
          </div>)}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="cp-current" className="block text-xs font-medium mb-1">
              Temporary / Current Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#7a817e] absolute left-3 top-1/2 -translate-y-1/2"/>
              <input id="cp-current" type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="neu-inset w-full rounded-xl pl-9 pr-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#2f5240]/40"/>
            </div>
          </div>

          <div>
            <label htmlFor="cp-new" className="block text-xs font-medium mb-1">
              New Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#7a817e] absolute left-3 top-1/2 -translate-y-1/2"/>
              <input id="cp-new" type="password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="neu-inset w-full rounded-xl pl-9 pr-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#2f5240]/40"/>
            </div>
          </div>

          <div>
            <label htmlFor="cp-confirm" className="block text-xs font-medium mb-1">
              Confirm New Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#7a817e] absolute left-3 top-1/2 -translate-y-1/2"/>
              <input id="cp-confirm" type="password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="neu-inset w-full rounded-xl pl-9 pr-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#2f5240]/40"/>
            </div>
          </div>

          <div className="neu-inset rounded-2xl p-3.5 space-y-1.5">
            <p className="text-[11px] font-semibold text-[#474e4a] dark:text-slate-300">
              Password strength rules
            </p>
            {rules.map((r) => (<div key={r.label} className="flex items-center gap-2 text-[11px]">
                {r.ok ? (<CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0"/>) : (<Circle className="w-3.5 h-3.5 text-[#8c948f] shrink-0"/>)}
                <span className={r.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-[#646b68] dark:text-[#9ea7a2]'}>
                  {r.label}
                </span>
              </div>))}
          </div>

          <button type="submit" disabled={submitting || !allValid} className="w-full py-2.5 rounded-full bg-[#2f5240] hover:bg-[#254233] text-white text-sm font-semibold shadow-sm cursor-pointer disabled:opacity-50">
            {submitting ? 'Saving password...' : 'Save Password & Continue'}
          </button>

          <button type="button" onClick={() => {
            logout();
            navigate('/login');
        }} className="w-full py-2 rounded-full text-xs font-medium text-[#646b68] hover:text-[#1c2220] dark:text-[#9ea7a2] cursor-pointer">
            Sign out
          </button>
        </form>
      </div>
    </div>);
}
