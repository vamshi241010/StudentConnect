import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, BookOpen, Briefcase, Coins, HeartHandshake, HeartPulse, Lock, ShieldCheck, Sparkles, UserCheck, Users, } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { unlockUrgentAudio } from '../utils/urgentSound';

import { FOOTER_COPY, WELLBEING_CATEGORIES } from '../types';
const CATEGORY_ICONS = {
    'Financial Well-being': Coins,
    'Mental and Emotional': HeartHandshake,
    'Physical Well-being': HeartPulse,
    Academic: BookOpen,
    'Social and Personal': Users,
};
export function LoginPage() {
    const { user, demoMode, demoAccounts, login } = useAuth();
    const navigate = useNavigate();
    const [role, setRole] = useState('student');
    const [category, setCategory] = useState('');
    const [userId, setUserId] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);
    useEffect(() => {
        if (user) {
            navigate(user.mustChangePassword ? '/change-password' : '/', { replace: true });
        }
    }, [user, navigate]);
    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        if (!userId.trim()) {
            setError('Please enter your ID.');
            return;
        }
        if (!password) {
            setError('Please enter your password.');
            return;
        }
        if (role === 'coordinator' && !category) {
            setError('Please select your assigned well-being category.');
            return;
        }
        setSubmitting(true);
        unlockUrgentAudio().catch(() => { });

        try {
            const signedIn = await login({
                userId: userId.trim(),
                password,
                role,
                category: role === 'coordinator' ? category : undefined,
            });
            navigate(signedIn.mustChangePassword ? '/change-password' : '/', { replace: true });
        }
        catch (err) {
            const msg = err?.response?.data?.error ||
                'Sign-in failed. Please check your ID, password, and role.';
            setError(msg);
        }
        finally {
            setSubmitting(false);
        }
    };
    const handleQuickDemo = async (acc) => {
        setRole(acc.role);
        setCategory(acc.role === 'coordinator' ? acc.category : '');
        setUserId(acc.userId);
        setPassword('Demo@2026');
        setError('');
        setSubmitting(true);
        unlockUrgentAudio().catch(() => { });

        try {
            const signedIn = await login({
                userId: acc.userId,
                password: 'Demo@2026',
                role: acc.role,
                category: acc.role === 'coordinator' ? acc.category : undefined,
            });
            navigate(signedIn.mustChangePassword ? '/change-password' : '/', { replace: true });
        }
        catch (err) {
            const msg = err?.response?.data?.error ||
                'Unable to sign into demo account.';
            setError(msg);
        }
        finally {
            setSubmitting(false);
        }
    };
    const primaryDemos = [
        demoAccounts.find((a) => a.userId === 'STU-101'),
        demoAccounts.find((a) => a.userId === 'STU-113'),
        demoAccounts.find((a) => a.userId === 'CRD-102'),
        demoAccounts.find((a) => a.userId === 'ADM-001'),
    ].filter(Boolean);
    const otherCoordinators = demoAccounts.filter((a) => a.role === 'coordinator' && a.userId !== 'CRD-102');
    return (<div className="min-h-screen bg-[#ebebec] dark:bg-[#181a1e] text-[#1c2220] dark:text-[#eef1ef] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-5xl space-y-4">
        <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#646b68] hover:text-[#1c2220] dark:text-[#9ea7a2] dark:hover:text-white">
          <ArrowLeft className="w-3.5 h-3.5"/>
          Back to StudentConnect
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Calm Forest Brand Panel */}
          <div className="lg:col-span-4 bg-[#2f5240] text-white rounded-[24px] p-7 flex flex-col justify-between shadow-xl">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/12 text-xs font-medium">
                <HeartHandshake className="w-4 h-4 text-[#a9c8b4]"/>
                <span>StudentConnect</span>
              </div>

              <h1 className="font-display font-bold text-2xl leading-tight">
                One place to ask for help, and someone who answers.
              </h1>

              <p className="text-xs text-[#d6e4dc] leading-relaxed">
                Sign in with the ID issued to you. Coordinators must select their assigned well-being category to access incoming requests.
              </p>
            </div>

            <div className="space-y-2.5 pt-6 border-t border-white/15 text-xs text-[#d6e4dc]">
              <p className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#a9c8b4] shrink-0"/>
                Role-verified access &amp; first-login password protection
              </p>
              <p className="text-[11px] opacity-85">
                No self-registration: Admin adds coordinators, and coordinators register students.
              </p>
            </div>
          </div>

          {/* Right Login Card */}
          <div className="lg:col-span-8 neu-card p-6 sm:p-8 flex flex-col justify-between gap-6">
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <h2 className="font-display font-bold text-xl text-[#1c2220] dark:text-white">
                  Sign in to your account
                </h2>
                <p className="text-xs text-[#646b68] dark:text-[#9ea7a2] mt-1">
                  Select your role, enter your ID and password.
                </p>
              </div>

              {error && (<div role="alert" className="rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 px-3.5 py-2.5 text-xs font-medium">
                  {error}
                </div>)}

              {/* Role Selector */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#474e4a] dark:text-slate-300">
                  Role
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
            { value: 'student', label: 'Student', icon: UserCheck },
            { value: 'coordinator', label: 'Coordinator', icon: Briefcase },
            { value: 'admin', label: 'Admin', icon: ShieldCheck },
        ].map((opt) => {
            const Icon = opt.icon;
            const active = role === opt.value;
            return (<button key={opt.value} type="button" onClick={() => {
                    setRole(opt.value);
                    setError('');
                    if (opt.value !== 'coordinator')
                        setCategory('');
                }} className={`rounded-2xl py-2.5 px-3 text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${active
                    ? 'bg-[#2f5240] text-white shadow-sm'
                    : 'neu-btn text-[#1c2220] dark:text-slate-200'}`}>
                        <Icon className="w-3.5 h-3.5"/>
                        <span>{opt.label}</span>
                      </button>);
        })}
                </div>
              </div>

              {/* Coordinator 5-Category Card Selector */}
              {role === 'coordinator' && (<div className="space-y-2">
                  <label className="block text-xs font-semibold text-[#474e4a] dark:text-slate-300">
                    Assigned Well-being Category <span className="text-rose-600">*</span>
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                    {WELLBEING_CATEGORIES.map((cat) => {
                const Icon = CATEGORY_ICONS[cat];
                const selected = category === cat;
                return (<button key={cat} type="button" onClick={() => {
                        setCategory(cat);
                        setError('');
                    }} className={`rounded-2xl p-3 text-left flex items-center gap-2.5 text-xs font-semibold transition-all cursor-pointer ${selected
                        ? 'bg-[#2f5240] text-white shadow-sm ring-2 ring-[#2f5240]/30'
                        : 'neu-btn text-[#1c2220] dark:text-slate-200'}`}>
                          <Icon className="w-4 h-4 shrink-0"/>
                          <span className="leading-tight">{cat}</span>
                        </button>);
            })}
                  </div>
                </div>)}

              {/* ID & Password */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="login-userid" className="block text-xs font-medium mb-1">
                    ID
                  </label>
                  <div className="relative">
                    <Sparkles className="w-4 h-4 text-[#7a817e] absolute left-3 top-1/2 -translate-y-1/2"/>
                    <input id="login-userid" type="text" required placeholder="e.g. STU-101, CRD-102, ADM-001" value={userId} onChange={(e) => setUserId(e.target.value)} className="neu-inset w-full rounded-xl pl-9 pr-3 py-2.5 text-xs uppercase placeholder:normal-case focus:outline-none focus:ring-2 focus:ring-[#2f5240]/40"/>
                  </div>
                </div>

                <div>
                  <label htmlFor="login-password" className="block text-xs font-medium mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#7a817e] absolute left-3 top-1/2 -translate-y-1/2"/>
                    <input id="login-password" type="password" required placeholder="Enter your password" value={password} onChange={(e) => setPassword(e.target.value)} className="neu-inset w-full rounded-xl pl-9 pr-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#2f5240]/40"/>
                  </div>
                </div>
              </div>

              <button type="submit" disabled={submitting} className="w-full py-2.5 rounded-full bg-[#2f5240] hover:bg-[#254233] text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-60">
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            {/* Quick-Fill Demo Accounts (DEMO_MODE=true only) */}
            {demoMode && demoAccounts.length > 0 && (<div className="pt-4 border-t border-black/10 dark:border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#2f5240] dark:text-emerald-300">
                    Quick Demo Accounts
                  </p>
                  <span className="text-[11px] font-mono-num text-[#646b68] dark:text-[#9ea7a2]">
                    Password: Demo@2026
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {primaryDemos.map((acc) => acc ? (<button key={acc.id} type="button" disabled={submitting} onClick={() => handleQuickDemo(acc)} className="neu-btn rounded-xl p-2.5 text-left hover:scale-[1.01] transition-transform cursor-pointer">
                        <p className="text-xs font-semibold text-[#1c2220] dark:text-white">
                          {acc.name} <span className="font-mono-num opacity-70">({acc.userId})</span>
                        </p>
                        <p className="text-[10px] text-[#646b68] dark:text-[#9ea7a2] capitalize">
                          {acc.role === 'coordinator' ? `Coordinator · ${acc.category}` : acc.role}
                        </p>
                      </button>) : null)}
                </div>

                {otherCoordinators.length > 0 && (<details className="group">
                    <summary className="text-[11px] font-semibold text-[#646b68] dark:text-[#9ea7a2] hover:text-[#1c2220] dark:hover:text-white cursor-pointer select-none list-none flex items-center gap-1.5">
                      <span>All Category Coordinators ({otherCoordinators.length})</span>
                      <span className="text-[10px] opacity-75 group-open:hidden">· Show</span>
                      <span className="text-[10px] opacity-75 hidden group-open:inline">· Hide</span>
                    </summary>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
                      {otherCoordinators.map((acc) => (<button key={acc.id} type="button" disabled={submitting} onClick={() => handleQuickDemo(acc)} className="neu-btn rounded-xl p-2 text-left hover:scale-[1.01] transition-transform cursor-pointer">
                          <p className="text-xs font-semibold text-[#1c2220] dark:text-white truncate">
                            {acc.name} ({acc.userId})
                          </p>
                          <p className="text-[10px] text-[#646b68] dark:text-[#9ea7a2] truncate">
                            {acc.category} · {acc.seniority}
                          </p>
                        </button>))}
                    </div>
                  </details>)}
              </div>)}
          </div>
        </div>
        <footer className="text-center text-[11px] text-[#646b68] dark:text-[#9ea7a2] pt-2">
          {FOOTER_COPY}
        </footer>
      </div>
    </div>);
}
