import { AlertTriangle, Award, Bell, CheckCheck, MessageCircle, ShieldAlert, X } from 'lucide-react';
function formatRelative(dateStr) {
    const diffMin = Math.max(0, Math.round((Date.now() - new Date(dateStr).getTime()) / 60000));
    if (diffMin < 1)
        return 'Just now';
    if (diffMin < 60)
        return `${diffMin}m ago`;
    const hrs = Math.round(diffMin / 60);
    if (hrs < 24)
        return `${hrs}h ago`;
    return `${Math.round(hrs / 24)}d ago`;
}
export function RightPanel({ open, onClose, notifications, onMarkRead, onMarkAllRead, }) {
    if (!open)
        return null;
    const unreadCount = notifications.filter((n) => !n.read).length;
    return (<div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/30 backdrop-blur-xs" onClick={onClose} aria-hidden="true"/>
      <div className="relative z-10 p-3 h-full">
        <aside className="glass-right-panel h-full w-[310px] rounded-[24px] p-4 flex flex-col gap-4 overflow-y-auto">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white">
                Notifications
              </h3>
              {unreadCount > 0 && (<span className="text-[11px] font-mono-num font-semibold text-[#2f5240] dark:text-emerald-400">
                  ({unreadCount})
                </span>)}
            </div>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (<button type="button" onClick={onMarkAllRead} title="Mark all read" className="p-1.5 rounded-lg text-[#646b68] hover:text-[#1c2220] dark:hover:text-white cursor-pointer">
                  <CheckCheck className="w-3.5 h-3.5"/>
                </button>)}
              <button type="button" onClick={onClose} aria-label="Close notifications panel" className="p-1.5 rounded-lg text-[#646b68] hover:text-[#1c2220] dark:hover:text-white cursor-pointer">
                <X className="w-4 h-4"/>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {notifications.map((n) => {
            const Icon = n.type === 'urgent'
                ? ShieldAlert
                : n.type === 'warning'
                    ? AlertTriangle
                    : n.type === 'honour'
                        ? Award
                        : n.type === 'chat'
                            ? MessageCircle
                            : Bell;
            const iconBg = n.type === 'urgent'
                ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                : n.type === 'warning'
                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'bg-[#e3ebdf] text-[#2f5240] dark:bg-emerald-950/60 dark:text-emerald-300';
            return (<button key={n._id} type="button" onClick={() => onMarkRead(n._id)} className={`w-full text-left flex items-start gap-2.5 p-2.5 rounded-xl transition-colors cursor-pointer ${n.read
                    ? 'opacity-70 hover:bg-black/4 dark:hover:bg-white/5'
                    : 'bg-white/65 dark:bg-white/6 hover:bg-white/90 dark:hover:bg-white/10'}`}>
                  <span className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${iconBg}`}>
                    <Icon className="w-3.5 h-3.5"/>
                  </span>
                  <div className="min-w-0 flex-1">
                    {n.title && (<p className="text-xs font-bold text-[#1c2220] dark:text-white leading-snug mb-0.5">
                        {n.title}
                      </p>)}
                    <p className="text-xs text-[#1c2220] dark:text-slate-100 leading-snug">
                      {n.message}
                    </p>
                    <p className="text-[10px] text-[#757c78] dark:text-[#98a19c] mt-0.5">
                      {formatRelative(n.createdAt)}
                    </p>
                  </div>
                </button>);
        })}
            {notifications.length === 0 && (<p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">All caught up.</p>)}
          </div>
        </aside>
      </div>
    </div>);
}
