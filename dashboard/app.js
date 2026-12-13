// PRE-TOKEN RADAR dashboard: filter, sort, detail — all from data.js rows.
const RADAR = window.RADAR || { summary: {}, rows: [] };
const rows = RADAR.rows;
const state = { search: '', category: '', status: 'No token recorded',
  sort: 'rank', watchlistOnly: false, selected: null };
const params = new URLSearchParams(location.search);
if (params.get('shot') === '3') { state.category = 'Dexs'; state.status = ''; }
const money = (v) => '$' + Math.round(v).toLocaleString('en-US');
const compact = (v) => v >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B'
  : v >= 1e6 ? '$' + Math.round(v / 1e6) + 'M' : money(v);
const pct = (v) => v === null || v === undefined ? '—'
  : (Math.abs(v) <= 2 ? v * 100 : v).toFixed(1) + '%';
const ageLabel = (days) => days === null ? '—'
  : days >= 365 ? (days / 365).toFixed(1) + 'y' : Math.round(days / 30) + 'mo';

function renderSummary() {
  const s = RADAR.summary;
  document.querySelector('#summary').innerHTML = [
    [s.board_rows, 'ranked rows'], [s.watchlist_covered + '/' + s.watchlist_size, 'watchlist covered'],
    [s.pre_token_rows, 'no token recorded'], [compact(s.top_implied_usd || 0), 'top implied'],
    [s.as_of, 'snapshot'],
  ].map(([v, label]) => '<div><b>' + v + '</b><span>' + label + '</span></div>').join('');
}
function visibleRows() {
  const q = state.search.toLowerCase();
  let out = rows.filter((r) =>
    (!state.status || r.token_status === state.status) &&
    (!state.category || r.category === state.category) &&
    (!state.watchlistOnly || r.watchlist) &&
    (!q || (r.name + ' ' + r.category + ' ' + r.chains.join(' ')).toLowerCase().includes(q)));
  const key = { rank: (r) => r.rank, tvl: (r) => -r.tvl_usd,
    growth: (r) => -(r.change_7d ?? -99), age: (r) => -(r.age_days ?? -1) }[state.sort];
  return out.sort((a, b) => key(a) - key(b)).slice(0, 28);
}
function renderBoard() {
  const visible = visibleRows();
  const maxValue = Math.max(...rows.map((r) => r.implied_value_usd), 1);
  document.querySelector('#board tbody').innerHTML = visible.map((r) =>
    '<tr data-slug="' + r.slug + '"' + (state.selected === r.slug ? ' class="selected"' : '') + '>' +
    '<td class="rank">' + r.rank + '</td>' +
    '<td><span class="name">' + r.name + '</span>' +
      (r.watchlist ? '<span class="badge watch">WATCHLIST</span>' : '') +
      '<span class="sub">' + r.category + ' · ' + r.chains.slice(0, 3).join(', ') + '</span>' +
      '<span class="bar"><i style="width:' + Math.max(2, r.implied_value_usd / maxValue * 100) + '%"></i></span></td>' +
    '<td class="money">' + compact(r.implied_value_usd) + '</td>' +
    '<td>' + compact(r.tvl_usd) + '</td>' +
    '<td class="' + ((r.change_7d ?? 0) >= 0 ? 'pos' : 'neg') + '">' + pct(r.change_7d) + '</td>' +
    '<td>' + ageLabel(r.age_days) + '</td><td>' + r.multiple.toFixed(2) + '×</td>' +
    '<td class="conf-' + r.confidence + '">' + r.confidence + '</td>' +
    '<td><span class="badge ' + (r.token_status === 'No token recorded' ? 'pre' : 'live') + '">' +
      r.token_status + '</span></td></tr>').join('');
  document.querySelector('#board-foot').textContent =
    'Showing ' + visible.length + ' of ' + rows.length + ' ranked rows · ' +
    RADAR.summary.protocols_in_snapshot + ' protocols in snapshot · floor ' +
    compact(RADAR.summary.floor_usd) + ' TVL. Click a row for its farm plan.';
  document.querySelectorAll('#board tbody tr').forEach((tr) => {
    tr.onclick = () => { state.selected = tr.dataset.slug; renderBoard(); renderDetail(); };
  });
}
function renderDetail() {
  const r = rows.find((row) => row.slug === state.selected) || visibleRows()[0] || rows[0];
  if (!r) return;
  state.selected = r.slug;
  document.querySelector('#detail').innerHTML =
    '<div class="badge ' + (r.token_status === 'No token recorded' ? 'pre' : 'live') + '">' +
      r.token_status + (r.watchlist ? ' · WATCHLIST' : '') + '</div>' +
    '<h2>#' + r.rank + ' ' + r.name + '</h2>' +
    '<p class="thesis">' + r.thesis + '</p>' +
    '<div class="big">' + money(r.implied_value_usd) + '</div>' +
    '<div>implied value if a token launched on today’s record</div>' +
    '<div class="grid">' +
      '<div><span>TVL</span><b>' + compact(r.tvl_usd) + '</b></div>' +
      '<div><span>7-day change</span><b>' + pct(r.change_7d) + '</b></div>' +
      '<div><span>Peer multiple</span><b>' + r.multiple.toFixed(2) + '×</b></div>' +
      '<div><span>Growth × age tilt</span><b>' + r.growth_factor.toFixed(2) + ' × ' + r.age_factor.toFixed(2) + '</b></div>' +
      '<div><span>Tracked for</span><b>' + ageLabel(r.age_days) + '</b></div>' +
      '<div><span>Confidence</span><b>' + r.confidence + '</b></div>' +
      '<div><span>Category</span><b>' + r.category + '</b></div>' +
      '<div><span>Chains</span><b>' + r.chains.slice(0, 4).join(', ') + '</b></div>' +
    '</div>' +
    '<h3>HOW TO FARM IT — COST AND TIME INCLUDED</h3>' +
    '<ol>' + r.farm_steps.map((step) => '<li>' + step + '</li>').join('') + '</ol>';
}
function initControls() {
  const categories = [...new Set(rows.map((r) => r.category))].sort();
  const select = document.querySelector('#category');
  categories.forEach((c) => {
    const option = document.createElement('option');
    option.value = c; option.textContent = c; select.appendChild(option);
  });
  select.value = state.category;
  document.querySelector('#status').value = state.status;
  document.querySelector('#search').oninput = (e) => { state.search = e.target.value; renderBoard(); };
  select.onchange = (e) => { state.category = e.target.value; renderBoard(); renderDetail(); };
  document.querySelector('#status').onchange = (e) => { state.status = e.target.value; renderBoard(); renderDetail(); };
  document.querySelector('#sort').onchange = (e) => { state.sort = e.target.value; renderBoard(); };
  const watch = document.querySelector('#watchlist-only');
  watch.onclick = () => {
    state.watchlistOnly = !state.watchlistOnly;
    watch.classList.toggle('active', state.watchlistOnly);
    renderBoard(); renderDetail();
  };
  if (params.get('shot') === '2') state.selected = rows[1]?.slug;
}
renderSummary();
initControls();
renderBoard();
renderDetail();
