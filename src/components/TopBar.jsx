import { useState } from 'react';
import { Bell, Menu, Moon, Search, Sun } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { DUTY_STATUS_OPTIONS } from '../types';

export function TopBar({ searchQuery, onSearchChange, unreadCount, onToggleMobileNav, onToggleRightPanel, }) {
    const { user, refreshUser } = useAuth();
    const { darkMode, toggleDarkMode } = useTheme();
    const [savingDuty, setSavingDuty] = useState(false);

    const currentDuty = user?.dutyStatus || 'Available';

    const handleChangeDuty = async (nextStatus) => {
        if (savingDuty || nextStatus === currentDuty)
            return;
        setSavingDuty(true);
        try {
            await api.patch('/coordinator/duty-status', { dutyStatus: nextStatus });
            await refreshUser();
        }
        catch {
            // ignore transient failure
        }
        finally {
            setSavingDuty(false);
        }
    };

    const dutyTone = currentDuty === 'Available'
        ? 'bg-emerald-600'
        : currentDuty === 'Busy'
            ? 'bg-amber-500'
            : 'bg-slate-400';

    return (<header className="flex items-center justify-between gap-4 pb-4">
      <div className="flex items-center gap-3 min-w-0">
        <button type="button" onClick={onToggleMobileNav} aria-label="Open navigation menu" className="lg:hidden neu-btn p-2.5 rounded-full text-slate-700 dark:text-slate-200 cursor-pointer shrink-0">
          <Menu className="w-4 h-4"/>
        </button>

        <Link to="/" className="hidden sm:inline font-display font-bold text-base tracking-tight text-[#1c2220] dark:text-white whitespace-nowrap shrink-0">
          StudentConnect
        </Link>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <div className="relative hidden md:block w-44 lg:w-56">
          <Search className="w-3.5 h-3.5 text-[#7a817e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"/>
          <input type="search" value={searchQuery} onChange={(e) => onSearchChange(e.target.value)} placeholder="Search tickets..." aria-label="Search tickets" className="neu-inset w-full rounded-full pl-8 pr-3 py-1.5 text-xs text-[#1c2220] dark:text-white placeholder:text-[#7d8480] focus:outline-none focus:ring-2 focus:ring-[#2f5240]/40"/>
        </div>

        {user?.role === 'coordinator' && (<div className="neu-inset rounded-full px-2 py-1 flex items-center gap-1.5" title="On-duty status controls urgent alert ringing in waves 1–3">
            <span className={`w-2 h-2 rounded-full shrink-0 ${dutyTone}`} aria-hidden="true"/>
            <select aria-label="On-duty status" disabled={savingDuty} value={currentDuty} onChange={(e) => handleChangeDuty(e.target.value)} className="bg-transparent text-xs font-semibold text-[#1c2220] dark:text-white focus:outline-none cursor-pointer pr-1">
              {DUTY_STATUS_OPTIONS.map((opt) => (<option key={opt} value={opt} className="bg-[#ebebec] dark:bg-[#1e2127] text-[#1c2220] dark:text-white">
                  {opt}
                </option>))}
            </select>
          </div>)}

        <button type="button" onClick={toggleDarkMode} aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'} className="neu-btn p-2 rounded-full text-[#424946] dark:text-slate-200 cursor-pointer">
          {darkMode ? <Sun className="w-3.5 h-3.5"/> : <Moon className="w-3.5 h-3.5"/>}
        </button>

        <button type="button" onClick={onToggleRightPanel} aria-label={`Notifications (${unreadCount} unread)`} title="Notifications" className="neu-btn relative p-2 rounded-full text-[#424946] dark:text-slate-200 cursor-pointer">
          <Bell className="w-3.5 h-3.5"/>
          {unreadCount > 0 && (<span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#2f5240] text-white text-[10px] font-bold flex items-center justify-center font-mono-num">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>)}
        </button>
      </div>
    </header>);
}
