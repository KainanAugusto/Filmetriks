'use client';

import { useTranslations } from 'next-intl';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Locale } from 'shared';

import { formatCompact } from '@/lib/format';

export type Column = {
  key: string;
  /** Axis label. */
  label: string;
  value: number;
  /** Still accumulating (or cut by the range) — drawn lighter and named in the tooltip. */
  partial: boolean;
};

/**
 * Counts over time as columns (Recharts). One hue; a partial period is the
 * same hue at lower opacity plus a tooltip line, so it is never told by
 * color alone. `isAnimationActive={false}` is required here: the enter
 * animation never advances past its first frame in this setup and every
 * bar renders at height 0 (CLAUDE.md, "Armadilhas de versão").
 */
export function ColumnChart({
  data,
  locale,
  partialLabel,
  height = 280,
  ticks,
}: {
  data: Column[];
  locale: Locale;
  partialLabel: string;
  height?: number;
  /** The x labels to print (e.g. round decades) — 77 yearly labels don't fit. All of them when omitted. */
  ticks?: string[];
}) {
  const tCommon = useTranslations('common');
  return (
    <div className="h-(--chart-h) w-full" style={{ '--chart-h': `${height}px` } as React.CSSProperties}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap={data.length > 30 ? 1 : '24%'}>
          <CartesianGrid vertical={false} stroke="var(--color-chart-grid)" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={{ stroke: 'var(--color-chart-axis)' }}
            ticks={ticks}
            interval={ticks ? 0 : 'preserveStartEnd'}
            tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12, fontFamily: 'var(--font-mono)' }}
            tickMargin={8}
          />
          <YAxis
            width={64}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => formatCompact(value, locale)}
            tick={{ fill: 'var(--color-muted-foreground)', fontSize: 12, fontFamily: 'var(--font-mono)' }}
          />
          <Tooltip
            cursor={{ fill: 'var(--color-muted)', opacity: 0.6 }}
            isAnimationActive={false}
            content={({ active, payload }) => {
              const column = active ? (payload?.[0]?.payload as Column | undefined) : undefined;
              if (!column) return null;
              return (
                <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs shadow-lg">
                  <p className="font-mono font-medium text-popover-foreground">{column.label}</p>
                  <p className="mt-0.5 font-mono text-popover-foreground tabular">{tCommon('films', { count: column.value })}</p>
                  {column.partial && <p className="mt-1 text-tungsten">{partialLabel}</p>}
                </div>
              );
            }}
          />
          <Bar dataKey="value" isAnimationActive={false} radius={data.length > 30 ? [2, 2, 0, 0] : [4, 4, 0, 0]} maxBarSize={64}>
            {data.map((column) => (
              <Cell key={column.key} fill="var(--color-series-2)" fillOpacity={column.partial ? 0.38 : 1} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
