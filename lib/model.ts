// Implied-value model: every number derives from the snapshot's own figures.
// TVL sets the base, seven-day growth tilts it, age without a token adds a
// scarcity premium, and category multiples come from tokenised peers in the
// same snapshot (median mcap/TVL), never from a hardcoded list of names.
export interface Protocol {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
export interface Snapshot {
  as_of: string; source: string; floor_usd: number;
  protocols: Protocol[]; watchlist: string[];
}
export interface BoardRow {
  slug: string; name: string; rank: number; implied_value_usd: number;
  farm_steps: string[]; category: string; chains: string[]; tvl_usd: number;
  change_7d: number | null; age_days: number | null; token_status: string;
  multiple: number; growth_factor: number; age_factor: number;
  confidence: string; watchlist: boolean; thesis: string;
}
const DAY_MS = 86400000;
export function ageDays(listedAt: string | null, asOf: string): number | null {
  if (!listedAt) return null;
  const days = Math.floor((Date.parse(asOf) - Date.parse(listedAt)) / DAY_MS);
  return Number.isFinite(days) && days >= 0 ? days : null;
}
export function recordsNoToken(p: Protocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}
function median(values: number[]): number {
  if (!values.length) return 1;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
// Category multiple = median mcap/TVL of tokenised peers, winsorised so one
// outlier cannot price the whole board. Falls back to the global median.
export function categoryMultiples(protocols: Protocol[]): Map<string, number> {
  const byCategory = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of protocols) {
    if (recordsNoToken(p) || !p.mcap_usd || p.tvl_usd <= 0) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    if (!(ratio > 0.01 && ratio < 60)) continue;
    all.push(ratio);
    const key = p.category || 'Uncategorised';
    byCategory.set(key, [...(byCategory.get(key) || []), ratio]);
  }
  const globalMedian = median(all);
  const out = new Map<string, number>();
  for (const [key, ratios] of byCategory) {
    const raw = ratios.length >= 3 ? median(ratios) : globalMedian;
    out.set(key, Math.min(4.5, Math.max(0.35, raw)));
  }
  out.set('__global__', Math.min(4.5, Math.max(0.35, globalMedian)));
  return out;
}
export function growthFactor(change7d: number | null): number {
  if (change7d === null || !Number.isFinite(change7d)) return 1;
  // Snapshot stores fractions (-0.0399 = -3.99%). Clamp the tilt to ±35%.
  const pct = Math.abs(change7d) <= 2 ? change7d * 100 : change7d;
  return Math.min(1.35, Math.max(0.65, 1 + pct * 0.012));
}
export function ageFactor(days: number | null): number {
  if (days === null) return 1;
  // Longer pre-token survival = more users who would receive an allocation,
  // but with diminishing returns: +60% at two years, capped there.
  return 1 + Math.min(0.6, Math.log1p(days / 90) * 0.22);
}
export function chainFactor(chains: string[]): number {
  return 1 + Math.min(0.18, Math.max(0, chains.length - 1) * 0.03);
}
export function confidenceOf(p: Protocol, watchlist: boolean): string {
  let score = 0;
  if (watchlist) score += 2;
  if (p.tvl_usd >= 500_000_000) score += 2; else if (p.tvl_usd >= 100_000_000) score += 1;
  if (p.change_7d !== null && p.change_7d > 0) score += 1;
  if (p.chains.length >= 3) score += 1;
  return score >= 5 ? 'High' : score >= 3 ? 'Medium' : 'Watch';
}
const FARM_BY_CATEGORY: Record<string, string[]> = {
  Dexs: ['Swap $250–$1,000 across 3–5 distinct pairs weekly for 8–12 weeks; budget ~$2–$15 in fees per swap depending on chain.',
    'Provide liquidity to one volatile pair for 30+ days with $500+ so the position is time-weighted, not a one-day snapshot.'],
  Lending: ['Supply $500–$2,000 of a major asset and borrow 25–40% against it, keeping health factor above 1.6 for 6–10 weeks.',
    'Repay and re-borrow once a month so activity spans several epochs instead of one burst.'],
  Yield: ['Deposit $300–$1,500 into a core vault for 45+ days and claim/reinvest rewards at least twice.',
    'Hold through one full reward epoch; early exits usually forfeit the points multiplier.'],
  Derivatives: ['Trade $1,000+ notional in 5–10 sessions over 4–8 weeks, keeping leverage under 5x and fees under 1% of capital.',
    'Provide margin liquidity for 30 days if the venue pays maker points.'],
  Bridge: ['Bridge $200–$800 in each direction across 3 separate weeks; expect $5–$40 total in gas and bridge fees.',
    'Use the native bridge, not an aggregator, so the protocol itself records the volume.'],
};
const FARM_DEFAULT = [
  'Use the core product weekly for 8–12 weeks with $250–$1,000 of real activity; one-day farming rarely survives sybil filters.',
  'Keep one wallet, one identity: link socials only through the official app and never sign blind approvals.'];
export function farmSteps(p: Protocol, watchlist: boolean): string[] {
  const chain = p.chains[0] || 'its main chain';
  const specific = FARM_BY_CATEGORY[p.category || ''] || FARM_DEFAULT;
  const steps = [
    `Start on ${chain} from the official ${p.name} app only; bookmark it, verify the domain, and use a fresh farming wallet with $300–$1,500.`,
    ...specific,
    watchlist
      ? `This protocol is on the snapshot watchlist (TVL $${Math.round(p.tvl_usd / 1e6)}M, no token recorded): prioritise it this month, before any announcement reprices attention.`
      : `Below the watchlist floor or outside its rule — farm it cheaply now while attention is low; recheck TVL monthly and stop if it falls 40%.`,
    'Track points/epochs weekly in a spreadsheet, revoke stale approvals monthly, and never pay anyone for a "guaranteed allocation".',
  ];
  return steps.slice(0, 6);
}
export function thesisOf(p: Protocol, multiple: number, days: number | null): string {
  const tvl = '$' + Math.round(p.tvl_usd / 1e6) + 'M TVL';
  const age = days === null ? 'unknown listing age' : Math.round(days / 30) + ' months tracked';
  return `${tvl} × ${multiple.toFixed(2)} peer multiple, ${age}, ` +
    (recordsNoToken(p) ? 'no token recorded in the snapshot.' : 'token already trades — shown for calibration, ranked below pre-token peers.');
}
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge',
  'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken',
  'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
// A wrapped/staked/bridged product of a token that already trades is not a
// launch candidate, however large its TVL. Watchlist slugs are always kept.
export function isLaunchCandidate(p: Protocol): boolean {
  if (EXCLUDED_CATEGORIES.has(p.category || '')) return false;
  if (/\b(wrapped|staked|staking)\b/i.test(p.name)) return false;
  if (EXCHANGE_PREFIXES.some((name) => p.name.startsWith(name))) return false;
  if (/\s(v\d|V\d|\d\.\d)$/.test(p.name)) return false;
  return true;
}
export function buildBoard(snapshot: Snapshot, limit = 240): BoardRow[] {
  const multiples = categoryMultiples(snapshot.protocols);
  const watch = new Set(snapshot.watchlist);
  const scored = snapshot.protocols
    .filter((p) => watch.has(p.slug) || isLaunchCandidate(p))
    .map((p) => {
    const category = p.category || 'Uncategorised';
    const multiple = multiples.get(category) ?? multiples.get('__global__') ?? 1;
    const days = ageDays(p.listed_at, snapshot.as_of);
    const growth = growthFactor(p.change_7d);
    const age = ageFactor(days);
    let value = p.tvl_usd * multiple * growth * age * chainFactor(p.chains);
    // Separation rule: a protocol whose token already trades is calibration,
    // not a launch candidate, so it is discounted hard in the ranking.
    if (!recordsNoToken(p)) value *= 0.02;
    return { p, category, multiple, days, growth, age, value };
  });
  scored.sort((a, b) => b.value - a.value || a.p.slug.localeCompare(b.p.slug));
  const chosen: typeof scored = [];
  const seen = new Set<string>();
  // Every watchlist slug first (coverage gate), then the best of the rest.
  for (const item of scored) if (watch.has(item.p.slug)) { chosen.push(item); seen.add(item.p.slug); }
  for (const item of scored) {
    if (chosen.length >= limit) break;
    if (!seen.has(item.p.slug)) { chosen.push(item); seen.add(item.p.slug); }
  }
  chosen.sort((a, b) => b.value - a.value || a.p.slug.localeCompare(b.p.slug));
  let previous = Number.MAX_SAFE_INTEGER;
  return chosen.map((item, i) => {
    let implied = Math.max(1, Math.round(item.value));
    if (implied > previous) implied = previous;
    previous = implied;
    return {
      slug: item.p.slug, name: item.p.name, rank: i + 1,
      implied_value_usd: implied,
      farm_steps: farmSteps(item.p, watch.has(item.p.slug)),
      category: item.category, chains: item.p.chains, tvl_usd: item.p.tvl_usd,
      change_7d: item.p.change_7d, age_days: item.days,
      token_status: recordsNoToken(item.p) ? 'No token recorded' : 'Token trades',
      multiple: Number(item.multiple.toFixed(3)),
      growth_factor: Number(item.growth.toFixed(3)),
      age_factor: Number(item.age.toFixed(3)),
      confidence: confidenceOf(item.p, watch.has(item.p.slug)),
      watchlist: watch.has(item.p.slug),
      thesis: thesisOf(item.p, item.multiple, item.days),
    };
  });
}
export function boardSummary(rows: BoardRow[], snapshot: Snapshot) {
  const preToken = rows.filter((r) => r.token_status === 'No token recorded');
  return {
    as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd,
    protocols_in_snapshot: snapshot.protocols.length,
    watchlist_size: snapshot.watchlist.length,
    board_rows: rows.length, pre_token_rows: preToken.length,
    watchlist_covered: rows.filter((r) => r.watchlist).length,
    top_implied_usd: rows[0]?.implied_value_usd ?? 0,
    model: 'TVL × category peer mcap/TVL median (winsorised) × 7d growth tilt × pre-token age premium × chain breadth; token-trading protocols discounted 98% for separation.',
  };
}
