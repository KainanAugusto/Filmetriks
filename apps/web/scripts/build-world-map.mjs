/**
 * Generates src/data/world-map.json: every country of Natural Earth
 * (via world-atlas) pre-projected to SVG paths, keyed by ISO 3166-1 alpha-2
 * — the code TMDB's `with_origin_country` uses. Run once after bumping
 * world-atlas; the output is committed, so neither the browser nor the
 * server projects anything at request time.
 *
 *   pnpm --filter web map:build
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { geoEqualEarth, geoPath } from 'd3-geo';
import countries from 'i18n-iso-countries';
import { feature } from 'topojson-client';
import { presimplify, quantile, simplify } from 'topojson-simplify';

const require = createRequire(import.meta.url);
const WIDTH = 960;
const ANTARCTICA = '010';
/** Keep about this share of the 50m vertices (the most significant ones) — plenty at 960px, a fraction of the bytes. */
const SIMPLIFY_QUANTILE = 0.12;
/** Countries smaller than this (px²) are also drawn as a dot, so a click can reach them. */
const DOT_AREA = 6;

const raw = JSON.parse(readFileSync(require.resolve('world-atlas/countries-50m.json'), 'utf8'));
const pre = presimplify(raw);
const topology = simplify(pre, quantile(pre, SIMPLIFY_QUANTILE));
const all = feature(topology, topology.objects.countries).features.filter((f) => f.id !== ANTARCTICA);
const collection = { type: 'FeatureCollection', features: all };

// Equal Earth: an equal-area projection, so a country's ink is proportional to its land — the honest base for a choropleth.
const projection = geoEqualEarth().fitWidth(WIDTH, collection);
const path = geoPath(projection).digits(1);
const [[, top], [, bottom]] = path.bounds(collection);
projection.translate([projection.translate()[0], projection.translate()[1] - top]);

const byCode = new Map();
for (const f of all) {
  const code = f.id ? countries.numericToAlpha2(f.id) : undefined;
  const d = path(f);
  if (!code || !d) continue;
  const entry = byCode.get(code) ?? { code, d: '', area: 0, centroid: path.centroid(f) };
  entry.d += d;
  entry.area += path.area(f);
  byCode.set(code, entry);
}

const round = (n) => Math.round(n * 10) / 10;
const output = {
  width: WIDTH,
  height: Math.ceil(bottom - top),
  countries: [...byCode.values()]
    .map(({ code, d, area, centroid }) => ({
      code,
      d,
      ...(area < DOT_AREA && Number.isFinite(centroid[0]) ? { dot: [round(centroid[0]), round(centroid[1])] } : {}),
    }))
    .sort((a, b) => a.code.localeCompare(b.code)),
};
const target = new URL('../src/data/world-map.json', import.meta.url);
writeFileSync(target, JSON.stringify(output));
const dots = output.countries.filter((c) => c.dot).length;
console.log(`world-map.json: ${output.countries.length} countries (${dots} as dots), ${output.width}×${output.height}`);
