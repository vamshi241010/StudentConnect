import { Link } from 'react-router-dom';
import { BellRing, HeartHandshake, ShieldCheck } from 'lucide-react';
import { FOOTER_COPY } from '../types';
export function LandingPage() {
    return (<div className="min-h-screen bg-[#ebebec] dark:bg-[#181a1e] text-[#1c2220] dark:text-[#eef1ef] flex flex-col justify-between p-6 sm:p-10 transition-colors">
      {/* Top minimal header with single Login button */}
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-2xl bg-[#2f5240] text-white flex items-center justify-center shadow-sm">
            <HeartHandshake className="w-5 h-5"/>
          </span>
          <span className="font-display font-bold text-lg tracking-tight">StudentConnect</span>
        </div>

        <Link to="/login" className="px-6 py-2.5 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-sm font-semibold shadow-sm transition-colors">
          Login
        </Link>
      </header>

      {/* Calm central hero */}
      <main className="max-w-4xl w-full mx-auto my-12 space-y-10 text-center">
        <div className="space-y-5">
          <h1 className="font-display font-bold text-4xl sm:text-5xl tracking-tight text-[#1c2220] dark:text-white leading-tight">
            StudentConnect
          </h1>
          <p className="text-lg sm:text-xl text-[#464e4a] dark:text-[#b7c0ba] max-w-2xl mx-auto font-medium">
            One place to ask for help, and someone who answers
          </p>
          <div className="pt-2">
            <Link to="/login" className="inline-flex items-center justify-center px-8 py-3.5 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-sm font-semibold shadow-md transition-colors">
              Login
            </Link>
          </div>
        </div>

        {/* Three short feature highlights */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-left">
          <div className="neu-card p-6 space-y-2.5">
            <span className="w-10 h-10 rounded-2xl bg-[#e3ebdf] dark:bg-emerald-950/60 text-[#2f5240] dark:text-emerald-300 flex items-center justify-center">
              <HeartHandshake className="w-5 h-5"/>
            </span>
            <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white">
              Right coordinator, first time
            </h2>
            <p className="text-xs text-[#646b68] dark:text-[#9ea7a2] leading-relaxed">
              Choose from five campus well-being areas and answer tailored questions so your request reaches the exact team ready to help.
            </p>
          </div>

          <div className="neu-card p-6 space-y-2.5">
            <span className="w-10 h-10 rounded-2xl bg-[#e3ebdf] dark:bg-emerald-950/60 text-[#2f5240] dark:text-emerald-300 flex items-center justify-center">
              <BellRing className="w-5 h-5"/>
            </span>
            <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white">
              Escalating urgent waves
            </h2>
            <p className="text-xs text-[#646b68] dark:text-[#9ea7a2] leading-relaxed">
              Urgent reminders alert on-duty coordinators in structured waves and immediately surface verified helplines alongside grounding tips.
            </p>
          </div>

          <div className="neu-card p-6 space-y-2.5">
            <span className="w-10 h-10 rounded-2xl bg-[#e3ebdf] dark:bg-emerald-950/60 text-[#2f5240] dark:text-emerald-300 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5"/>
            </span>
            <h2 className="font-display font-semibold text-base text-[#1c2220] dark:text-white">
              Transparent follow-up
            </h2>
            <p className="text-xs text-[#646b68] dark:text-[#9ea7a2] leading-relaxed">
              Track every step in one timeline with direct chat, coordinator phone reach-outs, scheduled room meetings, and fair review rules.
            </p>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-center text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
        {FOOTER_COPY}
      </footer>
    </div>);
}
