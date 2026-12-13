// PRE-TOKEN LEDGER — value model. Every number below is derived from the sealed
// snapshot's own fields (TVL, 7-day change, listed_at, category, chains).
// No protocol name is hardcoded anywhere in the scoring path.
//
// Implied value = TVL x category multiple x growth factor x age factor x reach factor,
// then haircut for categories whose TVL is mostly other people's collateral.
// The multiple is anchored to how live-token protocols in the same snapshot trade
// (median mcap/TVL per category), clamped so one outlier cannot bend the board.

export interface Protocol {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
export interface Snapshot { as_of: string; source: string; floor_usd: number; protocols: Protocol[]; watchlist: string[]; }
export interface Row {
  slug: string; name: string; rank: number; implied_value_usd: number; farm_steps: string[];
  category: string; chains: string[]; tvl_usd: number; change_7d: number | null;
  age_days: number | null; tier: string; watchlist: boolean; multiple: number;
  growth_factor: number; age_factor: number; reach_factor: number; confidence: number;
  farm_cost_usd: number; farm_weeks: number; verdict: string; risks: string[];
}

const DAY = 86400000;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)]! : 0; };

// Categories whose TVL double-counts collateral that already backs a live token,
// or that are wrappers/bridges of a token that trades: excluded from the early board
// unless the house watchlist itself names them.
const WRAPPER_CATS = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking',
  'Restaked BTC', 'CEX', 'Stablecoin Wrapper', 'Wrapped Tokens', 'Staking Pool']);
// TVL here is largely custodial/curated third-party capital: a token captures a
// fee stream on it, not the principal, so the multiple is haircut hard.
const CUSTODIAL: Record<string, number> = {
  'Risk Curators': 0.42, 'Onchain Capital Allocator': 0.5, 'CDP': 0.5, 'RWA': 0.62,
  'Payments': 0.7, 'Chain': 0.8, 'Insurance': 0.65, 'CeDeFi': 0.55,
};

export function parseSnapshot(text: string): Snapshot {
  const d = JSON.parse(text);
  if (!Array.isArray(d.protocols) || !Array.isArray(d.watchlist)) throw new Error('snapshot shape');
  return d as Snapshot;
}

function ageDays(p: Protocol, asOf: string): number | null {
  if (!p.listed_at) return null;
  const a = Date.parse(p.listed_at), b = Date.parse(asOf);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.round((b - a) / DAY));
}

/** Median live mcap/TVL per category from the snapshot itself: the anchor. */
function categoryMultiples(snap: Snapshot): Map<string, number> {
  const byCat = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snap.protocols) {
    if (p.mcap_usd && p.tvl_usd > 20_000_000) {
      const r = p.mcap_usd / p.tvl_usd;
      if (r > 0.01 && r < 30) { all.push(r); const c = p.category ?? 'Other'; byCat.set(c, [...(byCat.get(c) ?? []), r]); }
    }
  }
  const global = clamp(median(all) || 0.8, 0.25, 2.5);
  const out = new Map<string, number>();
  for (const [c, xs] of byCat) out.set(c, xs.length >= 3 ? clamp(median(xs), 0.08, 4) : global);
  out.set('__global__', global);
  return out;
}

function farmPlan(p: Protocol, tier: string): { steps: string[]; cost: number; weeks: number } {
  const chain = p.chains[0] ?? 'its main chain';
  const second = p.chains[1] ?? chain;
  const cat = (p.category ?? 'DeFi').toLowerCase();
  const size = p.tvl_usd >= 200_000_000 ? 2500 : p.tvl_usd >= 50_000_000 ? 1000 : p.tvl_usd >= 10_000_000 ? 400 : 150;
  const weeks = tier === 'WATCHLIST' ? 12 : tier === 'EARLY' ? 8 : 5;
  const verb: Record<string, string> = {
    'lending': 'Supply a blue-chip asset, borrow 30% against it, repay and repeat weekly so both sides of the book see your wallet',
    'dexs': 'Provide liquidity in the deepest pair and route 5-10 swaps a week through it instead of an aggregator',
    'yield': 'Deposit into the flagship vault and let it compound untouched; early vault shares are the classic points surface',
    'rwa': 'Complete any KYC the issuer asks for, then hold the tokenised asset rather than flipping it week to week',
    'restaking': 'Restake through the native route (not a wrapper) and delegate to an operator with a public track record',
    'risk curators': 'Deposit into a curated vault on two different lending markets; curators reward sticky, cross-market capital',
    'onchain capital allocator': 'Allocate to the flagship strategy vault and add on dips instead of chasing the highest headline APY',
    'basis trading': 'Run the delta-neutral position through a full funding cycle, including one negative-funding week, without closing',
    'payments': 'Make real, small payments to distinct counterparties weekly; payment networks reward breadth of counterparties',
    'chain': 'Bridge in once, then use 3-5 native apps weekly so activity is spread across the ecosystem, not one contract',
    'cdp': 'Mint modestly against collateral, keep the health factor above 2, and hold the stablecoin instead of selling it',
    'collateral markets': 'Post collateral and keep a live position through volatility; liquidation-free longevity is the signal',
    'insurance': 'Buy cover on a position you actually hold and renew it once; renewals separate users from tourists',
    'governance incentives': 'Vote in every live proposal and claim incentives to the same wallet that earned them',
  };
  const core = verb[cat] ?? `Use the core ${cat} product weekly with real size, not dust transactions that read as sybil farming`;
  const steps = [
    `Start on ${chain}: bridge about $${size.toLocaleString('en-US')} and keep it there — TVL-weighted snapshots punish capital that arrives the week before a snapshot.`,
    `${core}. Budget roughly $${Math.round(size * 0.04)}-$${Math.round(size * 0.12)} in gas and spread over ${weeks} weeks.`,
    `Repeat the same activity on ${second} if supported; multi-chain users survive per-chain snapshot cuts that erase single-chain farmers.`,
    `Hold through at least one drawdown week without withdrawing. Protocols that track retention explicitly weight wallets that stayed when TVL fell.`,
    `Link the wallet to the protocol's own quest/points page if one exists, join its governance forum, and vote once — identity-linked wallets are the cheapest sybil filter to pass.`,
    `Stop adding size if TVL falls 30%+ in 7 days or the team goes silent for a month; implied value assumes the record stays as it is, and a broken record voids the farm.`,
  ];
  return { steps, cost: Math.round(size * 0.08), weeks };
}

export function buildRadar(snap: Snapshot) {
  const watch = new Set(snap.watchlist);
  const mult = categoryMultiples(snap);
  const global = mult.get('__global__')!;
  const scored: Row[] = [];
  let live = 0;
  for (const p of snap.protocols) {
    const hasToken = Boolean(p.gecko_id || p.symbol);
    if (hasToken) { live++; continue; }
    const onWatch = watch.has(p.slug);
    if (!onWatch && (WRAPPER_CATS.has(p.category ?? '') || p.tvl_usd < 5_000_000)) continue;
    if (!onWatch && /\b(wrapped|staked|staking)\b/i.test(p.name)) continue;
    if (!onWatch && /\s(v\d+|\d+\.0)$/i.test(p.name)) continue; // version of a protocol that likely already issued
    const cat = p.category ?? 'Other';
    const age = ageDays(p, snap.as_of);
    // Growth: 7d change annualised softly; missing data is neutral, never rewarded.
    const g = p.change_7d === null ? 0 : clamp(p.change_7d, -35, 35);
    const growth = clamp(1 + g / 55, 0.55, 1.65);
    // Age: long tokenless track record = proven demand; brand-new listings discounted.
    const ageF = age === null ? 0.8 : clamp(0.55 + Math.log10(age + 10) / 3.2, 0.55, 1.45);
    // Reach: each extra chain is distribution a token can monetise, with diminishing returns.
    const reach = clamp(0.85 + Math.sqrt(Math.max(1, p.chains.length)) * 0.09, 0.85, 1.35);
    const haircut = CUSTODIAL[cat] ?? 1;
    // Blend category median with the global median: a thin category sample
    // (few live peers) must not crown an obscure protocol #1 on its own.
    const blended = 0.55 * (mult.get(cat) ?? global) + 0.45 * global;
    const multiple = clamp(blended, 0.06, 1.1) * haircut;
    const implied = Math.max(1000, Math.round(p.tvl_usd * multiple * growth * ageF * reach));
    const tier = onWatch ? 'WATCHLIST' : p.tvl_usd >= 20_000_000 ? 'EARLY' : 'DEEP EARLY';
    const farm = farmPlan(p, tier);
    const confidence = clamp(Math.round(
      38 + (onWatch ? 22 : 0) + Math.min(16, p.chains.length * 2) +
      (age !== null && age > 365 ? 12 : age !== null && age > 90 ? 6 : 0) +
      (p.change_7d !== null ? 6 : 0) + (p.tvl_usd >= snap.floor_usd ? 6 : 0)), 5, 97);
    const risks: string[] = [];
    if (haircut < 1) risks.push(`TVL is largely third-party capital; multiple haircut to ${(haircut * 100).toFixed(0)}% of category median.`);
    if (p.change_7d !== null && p.change_7d < -8) risks.push(`TVL fell ${Math.abs(p.change_7d).toFixed(1)}% in 7 days; the record is deteriorating.`);
    if (age !== null && age < 90) risks.push(`Tracked only ${age} days; a short record can be incentive-inflated TVL.`);
    if (age === null) risks.push('No listing date in the snapshot; age factor set conservatively.');
    if (p.chains.length <= 1) risks.push('Single-chain: one ecosystem shock hits the whole thesis.');
    if (!risks.length) risks.push('No structural flag in the snapshot; main risk is simply that no token is ever issued.');
    scored.push({
      slug: p.slug, name: p.name, rank: 0, implied_value_usd: implied, farm_steps: farm.steps,
      category: cat, chains: p.chains, tvl_usd: p.tvl_usd, change_7d: p.change_7d, age_days: age,
      tier, watchlist: onWatch, multiple: Number(multiple.toFixed(3)),
      growth_factor: Number(growth.toFixed(3)), age_factor: Number(ageF.toFixed(3)),
      reach_factor: Number(reach.toFixed(3)), confidence, farm_cost_usd: farm.cost,
      farm_weeks: farm.weeks, risks,
      verdict: confidence >= 75 ? 'Farm it properly' : confidence >= 55 ? 'Farm it small' : 'Watch, do not chase',
    });
  }
  scored.sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd);
  // Board: every watchlist protocol plus the strongest early names, 180 rows.
  const board: Row[] = [];
  const earlyCap = 180;
  for (const r of scored) { if (r.watchlist || board.length < earlyCap) board.push(r); }
  const final = board.slice(0, Math.max(180, snap.watchlist.length));
  // Guarantee watchlist coverage even if the cap ever bites.
  for (const r of scored) if (r.watchlist && !final.includes(r)) final.push(r);
  final.sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd);
  final.forEach((r, i) => { r.rank = i + 1; });
  const cats = [...new Set(final.map(r => r.category))].sort();
  const chains = [...new Set(final.flatMap(r => r.chains))].sort();
  return {
    board: final,
    radar: {
      as_of: snap.as_of, source: snap.source, floor_usd: snap.floor_usd,
      total_protocols: snap.protocols.length, watchlist_size: snap.watchlist.length,
      live_size: live, early_size: final.filter(r => !r.watchlist).length,
      global_multiple: Number(global.toFixed(3)), categories: cats, chains, rows: final,
    },
  };
}

export function boardIssue(board: Row[], snap: Snapshot): string | null {
  if (board.length < 100) return `only ${board.length} rows`;
  const slugs = new Set(board.map(r => r.slug));
  if (slugs.size !== board.length) return 'duplicate slug';
  for (const s of snap.watchlist) if (!slugs.has(s)) return `watchlist missing ${s}`;
  for (let i = 0; i < board.length; i++) {
    const r = board[i]!;
    if (r.rank !== i + 1) return 'rank sequence';
    if (i && board[i - 1]!.implied_value_usd < r.implied_value_usd) return 'value rises with rank';
    if (r.farm_steps.length < 3 || r.farm_steps.some(s => s.trim().length < 20 || s.trim().length > 600)) return `farm steps ${r.slug}`;
  }
  return null;
}

export function dataScript(radar: unknown): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
