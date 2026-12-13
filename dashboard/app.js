// PRE-TOKEN LEDGER dashboard: board, filters, sorting and per-protocol detail.
// Data arrives as window.RADAR from ../data.js, written by main.ts from the
// same scored rows as board.json, so screen and board can never disagree.
const R = window.RADAR, rows = R.rows;
const $ = id => document.getElementById(id);
const money = v => v >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M' : '$' + Math.round(v / 1e3) + 'k';
const pct = v => v === null ? '—' : (v > 0 ? '+' : '') + v.toFixed(1) + '%';
let selected = rows[0];

$('stamp').innerHTML = `Snapshot <b>${R.as_of}</b> · floor <b>${money(R.floor_usd)}</b><br>${R.total_protocols} protocols scanned · ${R.live_size} live tokens set aside`;
const totalImplied = rows.reduce((a, r) => a + r.implied_value_usd, 0);
const stats = [
  [rows.length, 'protocols ranked'], [R.watchlist_size, 'watchlist covered'],
  [R.early_size, 'early, below the floor'], [money(totalImplied), 'total implied value'],
  [R.global_multiple + '×', 'median live mcap/TVL'], [money(rows[0].implied_value_usd), 'top row: ' + rows[0].name],
];
$('stats').innerHTML = stats.map(s => `<div class="stat"><b>${s[0]}</b><span>${s[1]}</span></div>`).join('');
for (const c of R.categories) $('cat').insertAdjacentHTML('beforeend', `<option>${c}</option>`);
for (const c of R.chains) $('chain').insertAdjacentHTML('beforeend', `<option>${c}</option>`);

function visible() {
  const q = $('q').value.toLowerCase(), cat = $('cat').value, chain = $('chain').value, tier = $('tier').value;
  let out = rows.filter(r =>
    (!q || (r.name + ' ' + r.category + ' ' + r.chains.join(' ')).toLowerCase().includes(q)) &&
    (!cat || r.category === cat) && (!chain || r.chains.includes(chain)) &&
    (!tier || r.tier === tier) && (!$('watchOnly').checked || r.watchlist));
  const key = $('sort').value;
  const by = { rank: (a, b) => a.rank - b.rank, tvl: (a, b) => b.tvl_usd - a.tvl_usd,
    growth: (a, b) => (b.change_7d ?? -99) - (a.change_7d ?? -99),
    conf: (a, b) => b.confidence - a.confidence, cheap: (a, b) => a.farm_cost_usd - b.farm_cost_usd };
  return out.sort(by[key]);
}

function render() {
  const list = visible();
  $('count').textContent = `${list.length} of ${rows.length} rows shown`;
  $('rows').innerHTML = list.slice(0, 60).map(r => `
    <div class="row ${r.slug === selected.slug ? 'sel' : ''}" data-slug="${r.slug}">
      <span class="rank">${r.rank}</span>
      <span class="pname"><b>${r.name}</b><span class="badge ${r.watchlist ? '' : 'early'}">${r.tier}</span>
        <div class="sub">${r.category} · ${r.chains.slice(0, 3).join(', ')}${r.chains.length > 3 ? ' +' + (r.chains.length - 3) : ''} · ${r.age_days === null ? 'age unknown' : r.age_days + 'd tokenless'}</div></span>
      <span class="val">${money(r.implied_value_usd)}<div class="sub">${r.multiple}× TVL</div></span>
      <span>${money(r.tvl_usd)}</span>
      <span class="${(r.change_7d ?? 0) >= 0 ? 'up' : 'down'}">${pct(r.change_7d)}</span>
      <span class="conf">${r.confidence}<div class="bar"><i style="width:${r.confidence}%"></i></div></span>
      <span>$${r.farm_cost_usd} · ${r.farm_weeks}wk<div class="sub">${r.verdict}</div></span>
    </div>`).join('') || '<div class="row">No protocol matches those filters.</div>';
  for (const el of document.querySelectorAll('.row[data-slug]'))
    el.onclick = () => { selected = rows.find(r => r.slug === el.dataset.slug); render(); };
  detail();
}

function detail() {
  const r = selected;
  $('detail').innerHTML = `
    <div class="sub">RANK #${r.rank} · ${r.tier}${r.watchlist ? ' · house watchlist' : ' · below the $50M floor'}</div>
    <h2>${r.name}</h2><div class="verdict">“${r.verdict}” — confidence ${r.confidence}/100</div>
    <div class="kv">
      <div><b>${money(r.implied_value_usd)}</b><span>implied value</span></div>
      <div><b>${money(r.tvl_usd)}</b><span>TVL · 7d ${pct(r.change_7d)}</span></div>
      <div><b>${r.age_days === null ? 'unknown' : r.age_days + ' days'}</b><span>tracked, no token recorded</span></div>
      <div><b>$${r.farm_cost_usd} · ${r.farm_weeks} weeks</b><span>farm budget (gas + spread)</span></div>
    </div>
    <div class="factors">price = ${money(r.tvl_usd)} TVL × ${r.multiple} category × ${r.growth_factor} growth × ${r.age_factor} age × ${r.reach_factor} reach (${r.chains.length} chains)<br>category: ${r.category} · chains: ${r.chains.join(', ')}</div>
    <h3>FARM PLAN — ${r.farm_steps.length} STEPS, COSTED</h3>
    <ol>${r.farm_steps.map(s => `<li>${s}</li>`).join('')}</ol>
    <h3>WHAT BREAKS THIS ROW</h3>
    ${r.risks.map(s => `<p class="risk">⚠ ${s}</p>`).join('')}`;
}
for (const id of ['q', 'cat', 'chain', 'tier', 'sort', 'watchOnly'])
  $(id).addEventListener('input', render);
// Deep-linkable views for screenshots and sharing: ?cat=RWA, ?tier=EARLY, ?slug=…
const params = new URLSearchParams(location.search);
if (params.get('cat')) $('cat').value = params.get('cat');
if (params.get('tier')) $('tier').value = params.get('tier');
if (params.get('chain')) $('chain').value = params.get('chain');
if (params.get('q')) $('q').value = params.get('q');
if (params.get('slug')) selected = rows.find(r => r.slug === params.get('slug')) ?? selected;
render();
