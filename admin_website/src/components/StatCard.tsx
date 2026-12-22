import type { LucideIcon } from 'lucide-react';

type CardAccentTone = 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky';

interface StatCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  tone?: CardAccentTone;
}

const TONE_CLASSES: Record<CardAccentTone, { badge: string; text: string }> = {
  indigo: { badge: 'bg-indigo-50 text-indigo-600', text: 'text-slate-900' },
  emerald: { badge: 'bg-emerald-50 text-emerald-600', text: 'text-emerald-700' },
  amber: { badge: 'bg-amber-50 text-amber-600', text: 'text-amber-700' },
  rose: { badge: 'bg-rose-50 text-rose-600', text: 'text-rose-700' },
  sky: { badge: 'bg-sky-50 text-sky-600', text: 'text-sky-700' },
};

export function StatCard({ title, value, subtitle, icon: Icon, tone = 'indigo' }: StatCardProps) {
  const toneStyle = TONE_CLASSES[tone];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-shadow hover:shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{title}</p>
          <p className={`mt-2 text-2xl font-bold ${toneStyle.text}`}>{value}</p>
          {subtitle ? <p className="mt-1 text-xs text-slate-500">{subtitle}</p> : null}
        </div>
        <div className={`rounded-lg p-2.5 ${toneStyle.badge}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}
