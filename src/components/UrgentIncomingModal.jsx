import { useEffect, useState } from 'react';
import { PhoneCall, ShieldAlert, Volume2, VolumeX } from 'lucide-react';
import { playBigUrgentBeep, unlockUrgentAudio } from '../utils/urgentSound';

export function UrgentIncomingModal({ alert, waveSeconds, onAccept, onPass, }) {
    const [muted, setMuted] = useState(false);
    const [soundBlocked, setSoundBlocked] = useState(false);
    const [busy, setBusy] = useState(false);
    const [countdown, setCountdown] = useState(waveSeconds);

    useEffect(() => {
        if (!alert)
            return;
        const tick = () => {
            const elapsed = Math.floor((Date.now() - new Date(alert.waveStartedAt).getTime()) / 1000);
            setCountdown(Math.max(0, waveSeconds - elapsed));
        };
        tick();
        const timer = setInterval(tick, 1000);
        return () => clearInterval(timer);
    }, [alert, waveSeconds]);

    useEffect(() => {
        if (!alert || muted) {
            setSoundBlocked(false);
            return;
        }
        let cancelled = false;
        const triggerBeep = async () => {
            const status = await playBigUrgentBeep();
            if (!cancelled) {
                setSoundBlocked(status === 'suspended');
            }
        };
        triggerBeep();
        const intervalId = setInterval(triggerBeep, 1250);
        return () => {
            cancelled = true;
            clearInterval(intervalId);
        };
    }, [alert?._id, muted]);

    if (!alert)
        return null;

    const studentObj = typeof alert.student === 'object' ? alert.student : null;

    const handleEnableSoundClick = async () => {
        await unlockUrgentAudio();
        const status = await playBigUrgentBeep();
        setSoundBlocked(status === 'suspended');
    };

    return (<div role="dialog" aria-modal="true" aria-label="Incoming Urgent Help Alert" className="fixed inset-0 z-[100] bg-rose-950/90 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-[26px] bg-white dark:bg-[#1e2127] p-7 shadow-2xl border-2 border-rose-500 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-12 h-12 rounded-2xl bg-rose-600 text-white flex items-center justify-center animate-pulse shrink-0">
              <PhoneCall className="w-6 h-6"/>
            </span>
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                <ShieldAlert className="w-3.5 h-3.5"/>
                Incoming Urgent Alert · Wave {alert.currentWave} of 4
              </span>
              <h2 className="font-display font-bold text-xl text-[#1c2220] dark:text-white mt-0.5">
                {studentObj ? `${studentObj.name} (${studentObj.userId})` : 'Student needs urgent help'}
              </h2>
            </div>
          </div>

          <button type="button" onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Unmute alarm sound' : 'Mute alarm sound'} title={muted ? 'Unmute alarm sound' : 'Mute alarm sound'} className={`px-3 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 ${muted ? 'neu-btn text-[#646b68]' : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-200'}`}>
            {muted ? <VolumeX className="w-4 h-4"/> : <Volume2 className="w-4 h-4 animate-pulse"/>}
            <span>{muted ? 'Muted' : 'Alarm On'}</span>
          </button>
        </div>

        {soundBlocked && !muted && (<button type="button" onClick={handleEnableSoundClick} className="w-full py-2.5 px-4 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm animate-pulse cursor-pointer">
            <Volume2 className="w-4 h-4"/>
            Tap here to play loud urgent alert alarm
          </button>)}

        <div className="neu-inset rounded-2xl p-4 space-y-2">
          <p className="text-sm font-medium text-[#1c2220] dark:text-slate-100 leading-relaxed">
            {alert.description}
          </p>
          {alert.phone && (<p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">
              Student phone: <strong className="font-mono-num">{alert.phone}</strong>
            </p>)}
        </div>

        <div className="flex items-center justify-between text-xs text-[#646b68] dark:text-[#9ea7a2]">
          <span>
            {alert.currentWave < 4
            ? `Next wave in ${countdown}s`
            : 'Final wave — ringing all active coordinators'}
          </span>
          <span className="font-mono-num font-semibold text-rose-600 dark:text-rose-400">
            First coordinator to accept wins
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <button type="button" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
                await onAccept(alert._id);
            }
            finally {
                setBusy(false);
            }
        }} className="py-3 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-sm font-semibold shadow-md cursor-pointer disabled:opacity-60">
            Accept &amp; Respond
          </button>

          <button type="button" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
                await onPass(alert._id);
            }
            finally {
                setBusy(false);
            }
        }} className="neu-btn py-3 rounded-full text-sm font-semibold text-[#474e4a] dark:text-slate-200 cursor-pointer disabled:opacity-60">
            Busy, pass
          </button>
        </div>
      </div>
    </div>);
}
