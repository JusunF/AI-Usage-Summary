import { useMemo, useState } from 'react';
import type { DailySeriesPoint, ProviderId, ProviderMeta } from '../types/usage';
import { formatCurrency, formatTokens, PROVIDER_IDS, resolveProviderMeta } from '../utils/pricing';

interface UsageChartProps {
  series: DailySeriesPoint[];
  providerFilter: ProviderId | 'all';
  providerIds?: ProviderId[];
  providerMetaMap?: Record<string, ProviderMeta>;
}

type ChartMetric = 'cost' | 'tokens';

export function UsageChart({
  series,
  providerFilter,
  providerIds = PROVIDER_IDS,
  providerMetaMap,
}: UsageChartProps) {
  const [metric, setMetric] = useState<ChartMetric>('cost');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const getMeta = (pid: ProviderId): ProviderMeta =>
    providerMetaMap?.[pid] ?? resolveProviderMeta(pid);

  const visibleProviders = useMemo(() => {
    if (providerFilter !== 'all') return [providerFilter];
    const ids = new Set<string>(providerIds);
    for (const pt of series) {
      for (const pid of Object.keys(pt.byProviderCost)) {
        if ((pt.byProviderCost[pid] ?? 0) > 0 || (pt.byProviderTokens[pid] ?? 0) > 0) {
          ids.add(pid);
        }
      }
    }
    return Array.from(ids);
  }, [providerFilter, providerIds, series]);

  const activeProviders = useMemo(() => {
    return visibleProviders.filter((pid) =>
      series.some((pt) =>
        metric === 'cost' ? (pt.byProviderCost[pid] ?? 0) > 0 : (pt.byProviderTokens[pid] ?? 0) > 0,
      ),
    );
  }, [series, visibleProviders, metric]);

  const maxVal = useMemo(() => {
    let peak = 0;
    for (const pt of series) {
      const val = metric === 'cost' ? pt.totalCostUsd : pt.totalTokens;
      if (val > peak) peak = val;
    }
    if (peak <= 0) return metric === 'cost' ? 10 : 100_000;
    return peak * 1.15;
  }, [series, metric]);

  const hoveredPoint = hoveredIndex !== null ? series[hoveredIndex] : null;

  // SVG layout dimensions
  const width = 760;
  const height = 260;
  const padLeft = 56;
  const padRight = 12;
  const padTop = 16;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const barGap = series.length > 20 ? 3 : 8;
  const slotW = series.length > 0 ? plotW / series.length : plotW;
  const barW = Math.max(4, Math.min(34, slotW - barGap));

  const labelStep = series.length <= 10 ? 1 : series.length <= 20 ? 2 : Math.ceil(series.length / 8);

  const totalMetricValue = series.reduce(
    (sum, pt) => sum + (metric === 'cost' ? pt.totalCostUsd : pt.totalTokens),
    0,
  );

  return (
    <section className="h-full bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 flex flex-col">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Daily usage trend
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {metric === 'cost'
              ? `${formatCurrency(totalMetricValue)} API spend across ${series.length} days`
              : `${formatTokens(totalMetricValue)} tokens across ${series.length} days`}
          </p>
        </div>

        <div
          role="group"
          aria-label="Chart metric"
          className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start sm:self-auto"
        >
          <button
            type="button"
            onClick={() => setMetric('cost')}
            aria-pressed={metric === 'cost'}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              metric === 'cost'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Spend (USD)
          </button>
          <button
            type="button"
            onClick={() => setMetric('tokens')}
            aria-pressed={metric === 'tokens'}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              metric === 'tokens'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            Tokens
          </button>
        </div>
      </div>

      {/* Hover summary strip (always reserved height so zero jitter) */}
      <div className="min-h-6 mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        {hoveredPoint ? (
          <>
            <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {hoveredPoint.date}
            </span>
            <span className="text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              {formatCurrency(hoveredPoint.totalCostUsd)}
            </span>
            <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              {formatTokens(hoveredPoint.totalTokens)} tokens
            </span>
            <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-600 dark:text-slate-300 font-mono tabular-nums">
              {hoveredPoint.totalRequests} requests
            </span>
          </>
        ) : (
          activeProviders.map((pid) => {
            const meta = getMeta(pid);
            return (
              <span key={pid} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                <span
                  className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                  style={{ backgroundColor: meta.color }}
                  aria-hidden="true"
                />
                <span>{meta.name}</span>
              </span>
            );
          })
        )}
      </div>

      {series.length === 0 ? (
        <div className="flex-1 min-h-56 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
          No usage recorded in this period.
        </div>
      ) : (
        <div className="w-full overflow-x-auto flex-1 flex items-center">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full min-w-[480px] h-full min-h-[260px] max-h-[360px] select-none"
            role="img"
            aria-label={`Stacked bar chart showing daily ${metric === 'cost' ? 'spend in USD' : 'token volume'} by AI provider`}
            onMouseLeave={() => setHoveredIndex(null)}
          >
            {/* Horizontal grid lines */}
            {yTicks.map((ratio) => {
              const y = padTop + plotH - ratio * plotH;
              const val = maxVal * ratio;
              return (
                <g key={ratio}>
                  <line
                    x1={padLeft}
                    x2={width - padRight}
                    y1={y}
                    y2={y}
                    className="stroke-slate-100 dark:stroke-slate-800"
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                  >
                    {metric === 'cost' ? formatCurrency(val, val < 10) : formatTokens(val)}
                  </text>
                </g>
              );
            })}

            {/* Stacked bars */}
            {series.map((pt, idx) => {
              const xCenter = padLeft + idx * slotW + slotW / 2;
              const x = xCenter - barW / 2;
              const isHovered = hoveredIndex === idx;
              let currentY = padTop + plotH;

              const segments = visibleProviders
                .map((pid) => {
                  const raw = metric === 'cost' ? (pt.byProviderCost[pid] ?? 0) : (pt.byProviderTokens[pid] ?? 0);
                  return { pid, raw };
                })
                .filter((s) => s.raw > 0);

              return (
                <g
                  key={pt.date}
                  onMouseEnter={() => setHoveredIndex(idx)}
                  className="cursor-pointer"
                >
                  {/* Hover column highlight */}
                  <rect
                    x={padLeft + idx * slotW}
                    y={padTop}
                    width={slotW}
                    height={plotH}
                    className={
                      isHovered
                        ? 'fill-slate-100/80 dark:fill-slate-800/50'
                        : 'fill-transparent'
                    }
                  />

                  {segments.map((seg, segIdx) => {
                    const segH = Math.max(2, (seg.raw / maxVal) * plotH);
                    const y = currentY - segH;
                    currentY = y;
                    const isTop = segIdx === segments.length - 1;
                    return (
                      <rect
                        key={seg.pid}
                        x={x}
                        y={y}
                        width={barW}
                        height={segH}
                        rx={isTop ? 2 : 0}
                        fill={getMeta(seg.pid).color}
                        opacity={hoveredIndex === null || isHovered ? 0.92 : 0.45}
                      />
                    );
                  })}

                  {/* X-axis tick label */}
                  {((idx % labelStep === 0 && series.length - 1 - idx >= Math.ceil(labelStep * 0.7)) ||
                    idx === series.length - 1) && (
                    <text
                      x={xCenter}
                      y={height - 10}
                      textAnchor="middle"
                      className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
                    >
                      {pt.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </section>
  );
}
