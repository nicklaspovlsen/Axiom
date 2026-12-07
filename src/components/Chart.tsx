'use client';
import { useState } from 'react';

export interface Pt { label: string; value: number; low?: number | null; high?: number | null }

const nf = new Intl.NumberFormat('da-DK');

export default function Chart({ points, unit = 'kr.', ariaLabel }: { points: Pt[]; unit?: string; ariaLabel: string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length === 0) return null;
  const W = 600, H = 220, P = 28;
  const vals = points.flatMap((p) => [p.value, p.low ?? p.value, p.high ?? p.value]);
  const min = Math.min(...vals), max = Math.max(...vals);
  const span = max - min || max || 1;
  const x = (i: number) => (points.length === 1 ? W / 2 : P + (i * (W - 2 * P)) / (points.length - 1));
  const y = (v: number) => H - P - ((v - min) / span) * (H - 2 * P);
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const active = hover != null ? points[hover] : points[points.length - 1];
  return (
    <div>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} onMouseLeave={() => setHover(null)}>
        <defs><linearGradient id="axfill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#2C3E35" stopOpacity=".18" /><stop offset="1" stopColor="#2C3E35" stopOpacity="0" /></linearGradient></defs>
        {[0.25, 0.5, 0.75].map((t) => <line key={t} x1={P} x2={W - P} y1={P + t * (H - 2 * P)} y2={P + t * (H - 2 * P)} stroke="#E7E5DF" />)}
        {points.length > 1 && <path d={`${line} L${x(points.length - 1).toFixed(1)},${H - P} L${x(0).toFixed(1)},${H - P} Z`} fill="url(#axfill)" />}
        {points.map((p, i) => p.low != null && p.high != null && (
          <line key={`r${i}`} x1={x(i)} x2={x(i)} y1={y(p.low)} y2={y(p.high)} stroke="var(--brass-soft)" strokeWidth="6" strokeLinecap="round" opacity=".6" />
        ))}
        {points.length > 1 && <path d={line} fill="none" stroke="#2C3E35" strokeWidth="2" />}
        {points.map((p, i) => (
          <g key={i} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0}>
            <circle cx={x(i)} cy={y(p.value)} r={hover === i ? 7 : 4.5} fill="var(--green)" />
            <circle cx={x(i)} cy={y(p.value)} r="16" fill="transparent" />
          </g>
        ))}
      </svg>
      <div className="chart-tip" aria-live="polite">{active.label}: <b>{nf.format(Math.round(active.value))} {unit}</b>{active.low != null && active.high != null ? ` (interval ${nf.format(Math.round(active.low))}–${nf.format(Math.round(active.high))})` : ''}</div>
    </div>
  );
}
