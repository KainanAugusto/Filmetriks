'use client';

import type { Locale, ScoreCurves } from 'shared';

import { useElementWidth } from '@/hooks/use-element-width';
import { formatDecimal } from '@/lib/format';

const PAD = { top: 56, right: 16, bottom: 32, left: 16 };
const X_MIN = 2;
const X_MAX = 10;

/**
 * Chapter 01's figure: the rating histogram of every eligible film, with
 * this film's raw average R, the mean C, and the corrected Q — drawn as the
 * pull from R toward C that the Bayesian prior applies. Everything comes
 * from the API's `curves.quality`; only pixel positions are computed here.
 */
export function QualityChart({
  curve,
  locale,
  labels,
}: {
  curve: ScoreCurves['quality'];
  locale: Locale;
  labels: { raw: string; mean: string; corrected: string; title: string };
}) {
  const [frameRef, W] = useElementWidth<HTMLDivElement>(760);
  const H = W < 560 ? 220 : 250;
  const bins = curve.bins.filter((b) => b.count > 0 && b.to > X_MIN);
  const density = bins.map((b) => b.count / Math.max(b.to - b.from, 1e-6));
  const max = Math.max(...density, 1);
  const x = (v: number) =>
    PAD.left + ((Math.min(Math.max(v, X_MIN), X_MAX) - X_MIN) / (X_MAX - X_MIN)) * (W - PAD.left - PAD.right);
  const base = H - PAD.bottom;
  const y = (d: number) => base - (d / max) * (base - PAD.top);
  const { raw, corpusMean, corrected } = curve.markers;
  const arrowY = PAD.top - 22;

  return (
    <div ref={frameRef} className="w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full overflow-visible"
        role="img"
        aria-label={labels.title}
      >
        {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((tick) => (
          <text
            key={tick}
            x={x(tick)}
            y={H - 8}
            textAnchor="middle"
            className="fill-muted-foreground font-mono text-[13px]"
          >
            {tick}
          </text>
        ))}
        <line x1={PAD.left} x2={W - PAD.right} y1={base} y2={base} className="stroke-chart-axis" />
        {bins.map((bin, i) => (
          <rect
            key={bin.from}
            x={x(bin.from) + 1}
            width={Math.max(x(bin.to) - x(bin.from) - 2, 1)}
            y={y(density[i]!)}
            height={base - y(density[i]!)}
            rx={1.5}
            className="fill-series-1/35"
          >
            <title>{`${formatDecimal(bin.from, locale)}–${formatDecimal(bin.to, locale)}: ${bin.count}`}</title>
          </rect>
        ))}

        {/* C — the mean every rating is pulled toward */}
        <line
          x1={x(corpusMean)}
          x2={x(corpusMean)}
          y1={PAD.top - 30}
          y2={base}
          className="stroke-foreground"
          strokeWidth={1.5}
        />
        <text
          x={x(corpusMean)}
          y={PAD.top - 36}
          textAnchor="middle"
          className="fill-foreground font-mono text-[13px]"
        >
          {labels.mean}
        </text>

        {/* The pull: from R toward C, stopping at Q */}
        <line
          x1={x(raw)}
          x2={x(corrected)}
          y1={arrowY}
          y2={arrowY}
          className="stroke-tungsten"
          strokeWidth={2}
        />
        <circle cx={x(raw)} cy={arrowY} r={5} className="fill-series-1 stroke-card" strokeWidth={2} />
        <line
          x1={x(corrected)}
          x2={x(corrected)}
          y1={arrowY - 8}
          y2={base}
          className="stroke-tungsten"
          strokeWidth={2}
        />
        <text
          x={x(raw)}
          y={arrowY - 12}
          textAnchor="middle"
          className="fill-muted-foreground font-mono text-[13px]"
        >
          {labels.raw}
        </text>
        <text
          x={x(corrected)}
          y={base - 6}
          dx={6}
          className="fill-tungsten font-mono text-[13px] font-medium"
        >
          {labels.corrected}
        </text>
      </svg>
    </div>
  );
}
