import React, { useState } from 'react';
import { BookOpen, CalendarPlus, PlayCircle, Sparkles, X } from 'lucide-react';

export function WhileYouWaitCard({ resources = [], title = 'While you wait — self-guided support', subtitle = 'Helpful steps and campus drop-in options matched to your request.', }) {
    const [activeResource, setActiveResource] = useState(null);

    if (!resources || resources.length === 0)
        return null;

    const handleDownloadIcs = (res) => {
        const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10).replace(/-/g, '');
        const ics = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'BEGIN:VEVENT',
            `SUMMARY:StudentConnect: ${res.title}`,
            `DESCRIPTION:${res.description.replace(/\n/g, ' ')}`,
            `DTSTART:${tomorrow}T170000`,
            `DTEND:${tomorrow}T173000`,
            'END:VEVENT',
            'END:VCALENDAR',
        ].join('\r\n');
        const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${res.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (<div className="neu-card p-5 space-y-3 border border-[#2f5240]/15">
      <div className="flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-[#2f5240] dark:text-emerald-300 shrink-0"/>
        <div>
          <h3 className="font-display font-bold text-sm text-[#1c2220] dark:text-white">
            {title}
          </h3>
          <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2]">{subtitle}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {resources.map((res) => (<div key={res._id || res.title} className="neu-inset rounded-2xl p-3.5 flex flex-col justify-between gap-2.5">
            <div className="space-y-1">
              <span className="inline-block px-2 py-0.5 rounded-full bg-[#e3ebdf] dark:bg-emerald-950/60 text-[#2f5240] dark:text-emerald-300 text-[10px] font-semibold">
                {res.type}
              </span>
              <p className="text-xs font-bold text-[#1c2220] dark:text-white">{res.title}</p>
              <p className="text-[11px] text-[#646b68] dark:text-[#9ea7a2] leading-relaxed">
                {res.description}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setActiveResource(res)} className="px-3 py-1.5 rounded-full bg-[#2f5240] hover:bg-[#244031] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                <PlayCircle className="w-3.5 h-3.5"/>
                Start now
              </button>
              <button type="button" onClick={() => handleDownloadIcs(res)} className="neu-btn px-3 py-1.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                <CalendarPlus className="w-3.5 h-3.5"/>
                Add to calendar
              </button>
            </div>
          </div>))}
      </div>

      {activeResource && (<div role="dialog" aria-modal="true" aria-label={activeResource.title} className="fixed inset-0 z-[95] bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="neu-card max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#2f5240] dark:text-emerald-300 shrink-0"/>
                <div>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#2f5240] dark:text-emerald-300">
                    {activeResource.type}
                  </span>
                  <h4 className="font-display font-bold text-base text-[#1c2220] dark:text-white">
                    {activeResource.title}
                  </h4>
                </div>
              </div>
              <button type="button" onClick={() => setActiveResource(null)} aria-label="Close guide" className="neu-pill p-1.5 cursor-pointer">
                <X className="w-4 h-4"/>
              </button>
            </div>

            <p className="text-xs text-[#4a524e] dark:text-slate-300 leading-relaxed">
              {activeResource.description}
            </p>

            {(activeResource.steps || []).length > 0 && (<div className="neu-inset rounded-2xl p-4 space-y-2">
                <p className="text-xs font-semibold text-[#1c2220] dark:text-white">
                  Guided Steps
                </p>
                <ol className="space-y-1.5 list-decimal list-inside text-xs text-[#3b423e] dark:text-slate-200">
                  {activeResource.steps.map((step, idx) => (<li key={idx} className="leading-relaxed">{step}</li>))}
                </ol>
              </div>)}

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => handleDownloadIcs(activeResource)} className="neu-btn px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                <CalendarPlus className="w-3.5 h-3.5"/>
                Add to calendar
              </button>
              <button type="button" onClick={() => setActiveResource(null)} className="px-5 py-2 rounded-full bg-[#2f5240] text-white text-xs font-semibold cursor-pointer">
                Done
              </button>
            </div>
          </div>
        </div>)}
    </div>);
}
