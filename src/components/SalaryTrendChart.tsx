import React, { useMemo, useState } from 'react';
import { EyeOff } from 'lucide-react';
import type { AppLanguage, Payslip } from '../types/payroll';
import { formatCompactCurrency, formatCurrency } from '../lib/payroll';
import { localizeMonthTitleFromOrder, t } from '../lib/i18n';

interface LiveTrendPoint {
  monthOrder: number;
  monthTitle: string;
  netPayable: number;
}

interface SalaryTrendChartProps {
  payslips: Payslip[];
  currencySymbol: string;
  liveCurrentPoint?: LiveTrendPoint | null;
  lang: AppLanguage;
  privacyHidden: boolean;
}

interface ChartDatum {
  monthOrder: number;
  monthTitle: string;
  netPayable: number;
  isLiveEstimate: boolean;
}

export const SalaryTrendChart: React.FC<SalaryTrendChartProps> = ({
  payslips,
  currencySymbol,
  liveCurrentPoint,
  lang,
  privacyHidden,
}) => {
  const ordered = useMemo<ChartDatum[]>(() => {
    const saved: ChartDatum[] = payslips.map((p) => ({
      monthOrder: p.monthOrder,
      monthTitle: p.monthTitle,
      netPayable: p.netPayable,
      isLiveEstimate: false,
    }));

    if (
      liveCurrentPoint &&
      liveCurrentPoint.netPayable > 0 &&
      !saved.some((s) => s.monthOrder === liveCurrentPoint.monthOrder)
    ) {
      saved.push({
        monthOrder: liveCurrentPoint.monthOrder,
        monthTitle: liveCurrentPoint.monthTitle,
        netPayable: liveCurrentPoint.netPayable,
        isLiveEstimate: true,
      });
    }

    return saved.sort((a, b) => a.monthOrder - b.monthOrder);
  }, [payslips, liveCurrentPoint]);

  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (privacyHidden) {
    return (
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 p-7 text-center space-y-2">
        <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto">
          <EyeOff className="w-4 h-4" />
        </div>
        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
          {t(lang, 'trendPrivacyTitle')}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {t(lang, 'trendPrivacyHint')}
        </p>
      </div>
    );
  }

  if (ordered.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 p-6 text-center">
        <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
          {t(lang, 'noTrendDataTitle')}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {t(lang, 'noTrendDataHint')}
        </p>
      </div>
    );
  }

  const height = 210;
  const padTop = 26;
  const padBottom = 38;
  const padLeft = 52;
  const padRight = 24;
  const pointSpacing = ordered.length <= 6 ? 86 : 74;
  const width = Math.max(
    360,
    padLeft + padRight + Math.max(1, ordered.length - 1) * pointSpacing
  );

  const values = ordered.map((s) => s.netPayable);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const spread = rawMax - rawMin;
  const minVal =
    spread === 0 ? Math.max(0, rawMin * 0.85) : Math.max(0, rawMin - spread * 0.22);
  const maxVal = spread === 0 ? rawMax * 1.15 + 100 : rawMax + spread * 0.18;
  const range = Math.max(1, maxVal - minVal);

  const plotHeight = height - padTop - padBottom;
  const plotWidth = width - padLeft - padRight;

  const points = ordered.map((item, idx) => {
    const x =
      ordered.length === 1
        ? padLeft + plotWidth / 2
        : padLeft + (idx / (ordered.length - 1)) * plotWidth;
    const y = padTop + (1 - (item.netPayable - minVal) / range) * plotHeight;
    const shortParts = item.monthTitle.split(' ');
    const shortMonth = shortParts[0]?.slice(0, 3) || '';
    const shortYear = shortParts[1]?.slice(-2) || '';
    return {
      x,
      y,
      item,
      label: shortYear ? `${shortMonth} '${shortYear}` : shortMonth,
    };
  });

  // Smooth single-line path (never red, always calm emerald)
  const linePath = points
    .map((p, i) => {
      if (i === 0) return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      const prev = points[i - 1];
      const cx = ((prev.x + p.x) / 2).toFixed(1);
      return `C ${cx} ${prev.y.toFixed(1)}, ${cx} ${p.y.toFixed(1)}, ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    })
    .join(' ');

  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(height - padBottom).toFixed(1)} L ${points[0].x.toFixed(1)} ${(height - padBottom).toFixed(1)} Z`
      : '';

  const yTicks = [0, 0.5, 1].map((tm) => {
    const val = minVal + tm * range;
    const y = padTop + (1 - tm) * plotHeight;
    return { val, y };
  });

  const selectedPoint =
    activeIndex !== null && points[activeIndex]
      ? points[activeIndex]
      : points[points.length - 1];

  const selectedMonthLabel = localizeMonthTitleFromOrder(
    selectedPoint.item.monthOrder,
    selectedPoint.item.monthTitle,
    lang
  );

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {selectedMonthLabel} ·{' '}
            {selectedPoint.item.isLiveEstimate
              ? t(lang, 'liveEstimate')
              : t(lang, 'netPay')}
          </p>
          <p className="font-mono tabular-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
            {formatCurrency(selectedPoint.item.netPayable, currencySymbol)}
          </p>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          {lang === 'bn'
            ? `${ordered.length} মাস`
            : `${ordered.length} ${ordered.length === 1 ? 'month' : 'months'}`}
        </p>
      </div>

      <div className="w-full overflow-x-auto pb-1">
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="min-w-full h-auto select-none"
          role="img"
          aria-label="Monthly Net Pay trend chart"
        >
          <defs>
            <linearGradient id="netPayArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#059669" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#059669" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal grid lines */}
          {yTicks.map((tick, idx) => (
            <g key={idx}>
              <line
                x1={padLeft}
                y1={tick.y}
                x2={width - padRight}
                y2={tick.y}
                stroke="currentColor"
                className="text-slate-200/80 dark:text-slate-800"
                strokeDasharray="3 4"
              />
              <text
                x={padLeft - 8}
                y={tick.y + 4}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
              >
                {formatCompactCurrency(tick.val, currencySymbol)}
              </text>
            </g>
          ))}

          {/* Soft area under single emerald curve */}
          {areaPath && <path d={areaPath} fill="url(#netPayArea)" />}

          {/* Single clean emerald line */}
          {points.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke="#059669"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Interactive nodes */}
          {points.map((pt, idx) => {
            const isSelected =
              activeIndex === idx ||
              (activeIndex === null && idx === points.length - 1);
            return (
              <g
                key={pt.item.monthOrder}
                className="cursor-pointer"
                onClick={() => setActiveIndex(idx)}
                onMouseEnter={() => setActiveIndex(idx)}
              >
                <circle cx={pt.x} cy={pt.y} r={18} fill="transparent" />
                {isSelected && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={9}
                    fill="#059669"
                    fillOpacity="0.16"
                  />
                )}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? 4.5 : 3.5}
                  strokeDasharray={pt.item.isLiveEstimate ? '2 2' : undefined}
                  className={
                    isSelected
                      ? 'fill-emerald-600 stroke-white dark:stroke-slate-900'
                      : 'fill-white dark:fill-slate-900 stroke-emerald-600'
                  }
                  strokeWidth="2"
                />
                <text
                  x={pt.x}
                  y={height - 12}
                  textAnchor="middle"
                  className={`text-[10px] font-mono ${
                    isSelected
                      ? 'fill-slate-900 dark:fill-slate-100 font-semibold'
                      : 'fill-slate-400 dark:fill-slate-500'
                  }`}
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
