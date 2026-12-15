import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowRight, MoreVertical, TrendingDown, TrendingUp } from 'lucide-react';
import { formatCurrencyMT } from '../../utils/formatters';

export function formatCompactMT(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1).replace('.', ',')}M MT`;
  }
  if (abs >= 1_000) {
    return `${sign}${(abs / 1_000).toFixed(1).replace('.', ',')}k MT`;
  }
  return `${sign}${Math.round(abs)} MT`;
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

interface MiniSparklineProps {
  values: number[];
  strokeHex: string;
  fillHex: string;
}

function MiniSparkline({ values, strokeHex, fillHex }: MiniSparklineProps): JSX.Element {
  const gradId = useId();
  const safeValues = values.length >= 2 ? values : [0, 1, 0.5, 1.2, 0.9, 1.5];
  const min = Math.min(...safeValues);
  const max = Math.max(...safeValues);
  const range = max - min || 1;
  const w = 96;
  const h = 42;
  const padY = 6;

  const pts = safeValues.map((v, i) => ({
    x: (i / (safeValues.length - 1)) * w,
    y: h - padY - ((v - min) / range) * (h - padY * 2),
  }));

  const linePath = buildSmoothPath(pts);
  const areaPath = `${linePath} L ${w} ${h} L 0 ${h} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-24 h-11 shrink-0 overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={fillHex} stopOpacity="0.34" />
          <stop offset="100%" stopColor={fillHex} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={strokeHex}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export interface DashboardMetricCardProps {
  label: string;
  value: string | number;
  trendText: string;
  trendTone?: 'positive' | 'negative' | 'neutral';
  icon: ReactNode;
  sparkline: number[];
  featured?: boolean;
  featuredBgClass: string;
  iconBadgeClass: string;
  sparkStrokeHex: string;
  sparkFillHex: string;
  onClick?: () => void;
}

export function DashboardMetricCard({
  label,
  value,
  trendText,
  trendTone = 'neutral',
  icon,
  sparkline,
  featured = false,
  featuredBgClass,
  iconBadgeClass,
  sparkStrokeHex,
  sparkFillHex,
  onClick,
}: DashboardMetricCardProps): JSX.Element {
  const trendColor = featured
    ? trendTone === 'negative'
      ? 'text-amber-200'
      : 'text-emerald-300'
    : trendTone === 'positive'
      ? 'text-emerald-600'
      : trendTone === 'negative'
        ? 'text-rose-600'
        : 'text-slate-500';

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') onClick();
            }
          : undefined
      }
      className={`rounded-2xl p-5 border transition-all ${
        featured
          ? `${featuredBgClass} border-transparent shadow-md`
          : 'bg-white border-slate-200/80 shadow-sm hover:border-slate-300'
      } ${onClick ? 'cursor-pointer' : ''}`}
    >
      <div className="flex items-start justify-between">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center ${
            featured ? 'bg-white/15 text-white' : iconBadgeClass
          }`}
        >
          {icon}
        </div>
        <MoreVertical
          className={`w-4 h-4 ${featured ? 'text-white/50' : 'text-slate-400'}`}
          strokeWidth={1.75}
        />
      </div>

      <div className="mt-4 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p
            className={`text-xs font-medium truncate ${
              featured ? 'text-white/75' : 'text-slate-500'
            }`}
          >
            {label}
          </p>
          <p
            className={`mt-1 text-xl xl:text-2xl font-bold tracking-tight tabular-nums truncate ${
              featured ? 'text-white' : 'text-slate-900'
            }`}
          >
            {value}
          </p>
        </div>
        <MiniSparkline values={sparkline} strokeHex={sparkStrokeHex} fillHex={sparkFillHex} />
      </div>

      <div className={`mt-3 flex items-center gap-1 text-xs font-medium ${trendColor}`}>
        {trendTone === 'positive' ? (
          <TrendingUp className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
        ) : trendTone === 'negative' ? (
          <TrendingDown className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
        ) : null}
        <span className="truncate">{trendText}</span>
      </div>
    </div>
  );
}

export interface AreaSeriesPoint {
  label: string;
  value: number;
}

export interface SmoothAreaChartCardProps {
  title: string;
  subtitle: string;
  icon: ReactNode;
  iconBgClass: string;
  periodLabel: string;
  seriesA: { label: string; data: AreaSeriesPoint[]; strokeHex: string; fillHex: string };
  seriesB?: { label: string; data: AreaSeriesPoint[]; strokeHex: string; fillHex: string };
  activePillClass: string;
  tooltipBgClass: string;
  isCurrency?: boolean;
}

export function SmoothAreaChartCard({
  title,
  subtitle,
  icon,
  iconBgClass,
  periodLabel,
  seriesA,
  seriesB,
  activePillClass,
  tooltipBgClass,
  isCurrency = true,
}: SmoothAreaChartCardProps): JSX.Element {
  const gradId = useId();
  const [selectedKey, setSelectedKey] = useState<'A' | 'B'>('A');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const activeSeries = selectedKey === 'B' && seriesB ? seriesB : seriesA;
  const data = activeSeries.data.length > 0 ? activeSeries.data : [{ label: 'Atual', value: 0 }];

  const width = 640;
  const height = 220;
  const padLeft = 56;
  const padRight = 22;
  const padTop = 34;
  const padBottom = 30;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const rawMax = Math.max(...data.map((d) => d.value), 1);
  const niceMax = Math.ceil(rawMax * 1.15);

  const points = data.map((d, idx) => ({
    x:
      data.length === 1
        ? padLeft + chartW / 2
        : padLeft + (idx / (data.length - 1)) * chartW,
    y: padTop + chartH - (d.value / niceMax) * chartH,
    label: d.label,
    value: d.value,
  }));

  const peakIndex = points.reduce(
    (bestIdx, pt, idx, arr) => (pt.value > arr[bestIdx].value ? idx : bestIdx),
    0,
  );
  const activeIdx = hoveredIdx !== null ? hoveredIdx : peakIndex;
  const activePt = points[activeIdx] ?? points[0];

  const linePath = buildSmoothPath(points);
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + chartH).toFixed(1)} Z`
      : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${iconBgClass}`}>
            {icon}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-500">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {seriesB ? (
            <div className="inline-flex items-center rounded-full bg-slate-100 p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => {
                  setSelectedKey('A');
                  setHoveredIdx(null);
                }}
                className={`px-3 py-1 rounded-full transition-colors ${
                  selectedKey === 'A' ? activePillClass : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {seriesA.label}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedKey('B');
                  setHoveredIdx(null);
                }}
                className={`px-3 py-1 rounded-full transition-colors ${
                  selectedKey === 'B' ? activePillClass : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {seriesB.label}
              </button>
            </div>
          ) : null}
          <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-slate-100 text-xs font-medium text-slate-600">
            {periodLabel}
          </span>
        </div>
      </div>

      <div className="mt-4 relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[420px] h-[220px] select-none"
          role="img"
          aria-label={title}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={activeSeries.fillHex} stopOpacity="0.28" />
              <stop offset="100%" stopColor={activeSeries.fillHex} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {yTicks.map((t) => {
            const y = padTop + chartH - t * chartH;
            const tickVal = niceMax * t;
            return (
              <g key={t}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray={t === 0 ? undefined : '4 4'}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px]"
                >
                  {isCurrency
                    ? tickVal >= 1000
                      ? `${Math.round(tickVal / 1000)}k`
                      : Math.round(tickVal)
                    : Math.round(tickVal)}
                </text>
              </g>
            );
          })}

          {areaPath ? <path d={areaPath} fill={`url(#${gradId})`} /> : null}
          {linePath ? (
            <path
              d={linePath}
              fill="none"
              stroke={activeSeries.strokeHex}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}

          {activePt ? (
            <g>
              <line
                x1={activePt.x}
                y1={activePt.y}
                x2={activePt.x}
                y2={padTop + chartH}
                stroke={activeSeries.strokeHex}
                strokeOpacity="0.35"
                strokeDasharray="3 3"
              />
              <circle
                cx={activePt.x}
                cy={activePt.y}
                r="5.5"
                fill="#FFFFFF"
                stroke={activeSeries.strokeHex}
                strokeWidth="2.5"
              />
              {(() => {
                const text = isCurrency
                  ? formatCurrencyMT(activePt.value)
                  : `${activePt.value}`;
                const boxW = Math.max(76, text.length * 6.6 + 18);
                const boxH = 24;
                const bx = Math.min(
                  Math.max(activePt.x - boxW / 2, padLeft),
                  width - padRight - boxW,
                );
                const by = Math.max(activePt.y - boxH - 12, 4);
                return (
                  <g>
                    <rect
                      x={bx}
                      y={by}
                      width={boxW}
                      height={boxH}
                      rx="7"
                      className={tooltipBgClass}
                    />
                    <text
                      x={bx + boxW / 2}
                      y={by + 15.5}
                      textAnchor="middle"
                      className="fill-white text-[10.5px] font-semibold"
                    >
                      {text}
                    </text>
                  </g>
                );
              })()}
            </g>
          ) : null}

          {points.map((pt, idx) => (
            <g key={`${pt.label}-${idx}`}>
              <text
                x={pt.x}
                y={height - 8}
                textAnchor="middle"
                className="fill-slate-400 text-[10px]"
              >
                {pt.label}
              </text>
              <rect
                x={pt.x - Math.max(18, chartW / Math.max(points.length * 2, 2))}
                y={padTop}
                width={Math.max(36, chartW / Math.max(points.length, 1))}
                height={chartH}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

export interface DonutChartCardProps {
  title: string;
  periodLabel: string;
  centerLabel: string;
  centerValue: string;
  icon: ReactNode;
  iconBgClass: string;
  segments: DonutSegment[];
}

export function DonutChartCard({
  title,
  periodLabel,
  centerLabel,
  centerValue,
  icon,
  iconBgClass,
  segments,
}: DonutChartCardProps): JSX.Element {
  const total = segments.reduce((sum, s) => sum + Math.max(s.value, 0), 0);
  const radius = 56;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;

  let cumulativePercent = 0;

  return (
    <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${iconBgClass}`}>
            {icon}
          </div>
          <h3 className="text-sm font-semibold text-slate-900 truncate">{title}</h3>
        </div>
        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-[11px] font-medium text-slate-600 shrink-0">
          {periodLabel}
        </span>
      </div>

      <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-36 h-36 shrink-0">
          <svg viewBox="0 0 150 150" className="w-full h-full -rotate-90" aria-label={title}>
            <circle
              cx="75"
              cy="75"
              r={radius}
              fill="none"
              stroke="#F1F5F9"
              strokeWidth={strokeWidth}
            />
            {total > 0
              ? segments.map((seg) => {
                  const pct = Math.max(seg.value, 0) / total;
                  const dash = pct * circumference;
                  const offset = -cumulativePercent * circumference;
                  cumulativePercent += pct;
                  if (pct <= 0) return null;
                  return (
                    <circle
                      key={seg.label}
                      cx="75"
                      cy="75"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={strokeWidth}
                      strokeDasharray={`${Math.max(dash - 1.5, 0)} ${circumference}`}
                      strokeDashoffset={offset}
                      strokeLinecap="butt"
                    />
                  );
                })
              : null}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
            <span className="text-sm font-bold text-slate-900 tabular-nums leading-tight">
              {centerValue}
            </span>
            <span className="text-[10px] text-slate-500 mt-0.5">{centerLabel}</span>
          </div>
        </div>

        <ul className="w-full flex-1 space-y-2.5 min-w-0">
          {segments.map((seg) => {
            const pct = total > 0 ? Math.round((Math.max(seg.value, 0) / total) * 100) : 0;
            return (
              <li key={seg.label} className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <span className="text-slate-600 truncate">{seg.label}</span>
                </div>
                <span className="font-semibold text-slate-900 tabular-nums shrink-0">{pct}%</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export interface DashboardSectionHeaderProps {
  title: string;
  icon: ReactNode;
  iconBgClass: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function DashboardCardHeader({
  title,
  icon,
  iconBgClass,
  actionLabel,
  onAction,
}: DashboardSectionHeaderProps): JSX.Element {
  return (
    <div className="flex items-center justify-between gap-2 mb-4">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${iconBgClass}`}>
          {icon}
        </div>
        <h3 className="text-sm font-semibold text-slate-900 truncate">{title}</h3>
      </div>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors shrink-0"
        >
          {actionLabel}
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} />
        </button>
      ) : null}
    </div>
  );
}
