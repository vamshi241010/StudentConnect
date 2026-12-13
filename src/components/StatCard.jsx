import { Line, LineChart, ResponsiveContainer } from 'recharts';
export function StatCard({ title, value, changeText, trend, sparkData = [4, 7, 5, 9, 8, 12, 11], }) {
    const trendColor = trend === 'up'
        ? 'text-emerald-600 dark:text-emerald-400'
        : trend === 'down'
            ? 'text-rose-600 dark:text-rose-400'
            : 'text-amber-600 dark:text-amber-400';
    const strokeColor = trend === 'up' ? '#16a34a' : trend === 'down' ? '#e11d48' : '#d97706';
    const chartPoints = sparkData.map((v, i) => ({ idx: i, v }));
    return (<div className="neu-card p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0">
      <div className="flex items-start justify-between gap-2 min-w-0">
        <p className="text-xs font-medium text-[#646b68] dark:text-[#9ea7a2] leading-snug min-w-0">
          {title}
        </p>
        <span className={`text-[11px] font-semibold font-mono-num text-right leading-tight shrink-0 max-w-[55%] ${trendColor}`}>
          {changeText}
        </span>
      </div>

      <div className="flex items-end justify-between gap-2 min-w-0">
        <p className="font-display font-bold text-2xl text-[#1c2220] dark:text-white font-mono-num tracking-tight truncate min-w-0">
          {value}
        </p>

        <div className="w-14 h-9 overflow-hidden shrink-0" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartPoints}>
              <Line type="monotone" dataKey="v" stroke={strokeColor} strokeWidth={2} dot={false} isAnimationActive={false}/>
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>);
}
