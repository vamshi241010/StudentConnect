import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, } from 'recharts';
export function LineChartCard({ data, title = 'Support Tickets Over Time', }) {
    const [metricTab, setMetricTab] = useState('cases');
    return (<div className="neu-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-4">
          <h3 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white">
            {title}
          </h3>
          <div className="flex items-center gap-1.5 text-xs">
            <button type="button" onClick={() => setMetricTab('cases')} className={`px-2.5 py-1 rounded-full font-medium transition-colors cursor-pointer ${metricTab === 'cases'
            ? 'bg-[#2f5240] text-white'
            : 'text-[#646b68] dark:text-[#9ea7a2] hover:bg-black/5 dark:hover:bg-white/5'}`}>
              Tickets
            </button>
            <button type="button" onClick={() => setMetricTab('resolved')} className={`px-2.5 py-1 rounded-full font-medium transition-colors cursor-pointer ${metricTab === 'resolved'
            ? 'bg-[#2f5240] text-white'
            : 'text-[#646b68] dark:text-[#9ea7a2] hover:bg-black/5 dark:hover:bg-white/5'}`}>
              Resolved
            </button>
          </div>
        </div>

        <div className="flex items-center gap-4 text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#2f5240] inline-block"/>
            This period
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 border-b-2 border-dashed border-[#8b5cf6] inline-block"/>
            Baseline
          </span>
        </div>
      </div>

      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(140,145,142,0.18)" vertical={false}/>
            <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#777d7a' }} axisLine={false} tickLine={false}/>
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#777d7a' }} axisLine={false} tickLine={false}/>
            <Tooltip contentStyle={{
            borderRadius: '14px',
            border: 'none',
            boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
            fontSize: '12px',
        }}/>
            <Line type="monotone" dataKey={metricTab === 'cases' ? 'current' : 'resolved'} name={metricTab === 'cases' ? 'Tickets' : 'Resolved'} stroke="#2f5240" strokeWidth={2.5} dot={{ r: 3, fill: '#2f5240' }} activeDot={{ r: 5 }} isAnimationActive={false}/>
            <Line type="monotone" dataKey="previous" name="Baseline" stroke="#8b5cf6" strokeWidth={2} strokeDasharray="5 5" dot={false} isAnimationActive={false}/>
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>);
}
export function ColorBarList({ departments, title = 'By Category', }) {
    return (<div className="neu-card p-5 flex flex-col justify-between">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white">
          {title}
        </h3>
        <span className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">Resolved / Total</span>
      </div>

      {departments.length === 0 ? (<p className="text-xs text-[#646b68] dark:text-[#9ea7a2] py-8 text-center">
          No category records yet.
        </p>) : (<div className="space-y-3.5">
          {departments.slice(0, 6).map((d) => {
                const total = Math.max(1, d.total);
                const overduePct = (d.overdue / total) * 100;
                const pendingPct = (d.pending / total) * 100;
                const progressPct = (d.inProgress / total) * 100;
                const donePct = (d.done / total) * 100;
                return (<div key={d.department} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#2c3330] dark:text-slate-200 truncate">
                    {d.department}
                  </span>
                  <span className="font-mono-num text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
                    {d.done}/{d.total}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-black/8 dark:bg-white/10">
                  {overduePct > 0 && (<div style={{ width: `${overduePct}%` }} className="bg-rose-500 h-full" title={`Blocked: ${d.overdue}`}/>)}
                  {pendingPct > 0 && (<div style={{ width: `${pendingPct}%` }} className="bg-amber-400 h-full" title={`Pending: ${d.pending}`}/>)}
                  {progressPct > 0 && (<div style={{ width: `${progressPct}%` }} className="bg-sky-500 h-full" title={`In Progress: ${d.inProgress}`}/>)}
                  {donePct > 0 && (<div style={{ width: `${donePct}%` }} className="bg-emerald-600 h-full" title={`Resolved: ${d.done}`}/>)}
                </div>
              </div>);
            })}
        </div>)}

      <div className="flex flex-wrap items-center gap-3 mt-4 pt-3 border-t border-black/8 dark:border-white/10 text-[11px] text-[#646b68] dark:text-[#9ea7a2]">
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-rose-500"/>Blocked</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400"/>Pending</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-sky-500"/>In Progress</span>
        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-600"/>Resolved</span>
      </div>
    </div>);
}
const BAR_COLORS = ['#2f5240', '#6366f1', '#0ea5e9', '#d97706', '#8b5cf6'];
export function BarChartCard({ data, title = 'Cases Handled', }) {
    return (<div className="neu-card p-5">
      <h3 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white mb-4">
        {title}
      </h3>
      <div className="h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(140,145,142,0.16)" vertical={false}/>
            <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#777d7a' }} axisLine={false} tickLine={false} tickFormatter={(v) => (v.length > 12 ? `${v.slice(0, 11)}…` : v)}/>
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#777d7a' }} axisLine={false} tickLine={false}/>
            <Tooltip contentStyle={{
            borderRadius: '14px',
            border: 'none',
            boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
            fontSize: '12px',
        }}/>
            <Bar dataKey="count" radius={[10, 10, 4, 4]} barSize={28} isAnimationActive={false}>
              {data.map((_, idx) => (<Cell key={idx} fill={BAR_COLORS[idx % BAR_COLORS.length]}/>))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>);
}
const DONUT_COLORS = {
    Resolved: '#16a34a',
    'In Progress': '#0ea5e9',
    Accepted: '#0ea5e9',
    Pending: '#f59e0b',
    Blocked: '#e11d48',
};
export function DonutCard({ data, title = 'Ticket Status Breakdown', }) {
    const total = data.reduce((sum, item) => sum + item.value, 0);
    return (<div className="neu-card p-5">
      <h3 className="font-display font-semibold text-sm text-[#1c2220] dark:text-white mb-4">
        {title}
      </h3>
      <div className="flex flex-col sm:flex-row items-center gap-4">
        <div className="w-40 h-40 shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={data} dataKey="value" nameKey="name" innerRadius={42} outerRadius={66} paddingAngle={3} isAnimationActive={false}>
                {data.map((entry, idx) => (<Cell key={idx} fill={DONUT_COLORS[entry.name] || BAR_COLORS[idx % BAR_COLORS.length]}/>))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="flex-1 w-full space-y-2">
          {data.map((entry, idx) => {
            const pct = total > 0 ? Math.round((entry.value / total) * 100) : 0;
            const color = DONUT_COLORS[entry.name] || BAR_COLORS[idx % BAR_COLORS.length];
            return (<div key={entry.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-[#2c3330] dark:text-slate-200 truncate">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }}/>
                  <span className="truncate">{entry.name}</span>
                </span>
                <span className="font-mono-num font-semibold text-[#1c2220] dark:text-white">
                  {pct}% ({entry.value})
                </span>
              </div>);
        })}
          {data.length === 0 && (<p className="text-xs text-[#646b68] dark:text-[#9ea7a2]">No tickets yet.</p>)}
        </div>
      </div>
    </div>);
}
