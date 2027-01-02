// The live page of a stream (Nov 29, STREAM-VISION) -- see live.html.
//
// One read of /live/{slug} every 3 s. What the page shows follows the phase
// the vision script last saw: in the LOBBY the night's record and our cards,
// at MATCHMAKING the scouting of the opponent, in GAME the score, the goals
// and the latest stop's team stats. A new goal flashes (the scorer's card
// when he is ours). Cards: the web card of a player who opted in, else a
// letter card -- never a card the player did not publish.

import { renderCard } from './card.js?v=f4389ed631';

const params = new URLSearchParams(location.search);
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const API = (LOCAL && params.get('api')) || 'https://api.elviteamtracker.com';
const SLUG = (params.get('s') || 'flyingelvi').toLowerCase().replace(/[^a-z0-9_-]/g, '');
const VIEW = params.get('view') || (innerWidth <= 340 ? 'stream' : 'phone');
const POLL_MS = 3000;
const CARDS_MS = 10 * 60 * 1000;
const FLASH_MS = 8000;
const STATS_MS = 30000;

document.body.classList.add(VIEW);
if (params.get('bg') === 'transparent') document.body.classList.add('clear');

// The streamer's Twitch (elvis, Nov 29): the slug is his Twitch name; ?twitch= for another one.
const TWITCH = (params.get('twitch') || SLUG).toLowerCase().replace(/[^a-z0-9_]/g, '');
const $twitch = document.getElementById('twitch');
if ($twitch) {
  $twitch.href = `https://www.twitch.tv/${TWITCH}`;
  document.getElementById('twitch-name').textContent = `twitch.tv/${TWITCH}`;
}

// "Want this for YOUR lobby?" (elvis, Dec 31): the page that says how, for anybody but a player
// whose stream is set up already. Off the last /auth/me at first, then the server's (mountOwner).
const $want = document.getElementById('want');
const streamSet = (s) => Boolean(s && (s.auto || s.twitch));
if ($want) {
  let links = [];
  try { links = JSON.parse(localStorage.getItem('ett-me') || 'null')?.me?.links ?? []; } catch { /* private window */ }
  $want.hidden = streamSet(links.find((l) => l.id === 'mystream')?.stream);
}

const $board = document.getElementById('board');
const $main = document.getElementById('main');
const $flash = document.getElementById('flash');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const getJson = async (aUrl, aMs = 8000) => {
  const r = await fetch(aUrl, { cache: 'no-cache', signal: AbortSignal.timeout(aMs) });
  if (!r.ok) throw new Error(`${aUrl}: HTTP ${r.status}`);
  return r.json();
};

const theme = await getJson('data/theme.json');
await Promise.all([document.fonts.load('bold 20px EASSCard'), document.fonts.load('20px EASSCard')]);

// ------------------------------------------------------------------ cards

let cards = new Map();
async function loadCards() {
  try {
    const c = await getJson(`${API}/cards`, 15000);
    cards = new Map(c.players.map((p) => [p.id, p]));
  } catch (anErr) {
    console.warn('live: cards', anErr);
  }
}

const PALETTE = ['#5865f2', '#3ba55c', '#faa61a', '#ed4245', '#eb459e', '#00a8fc', '#9b59b6', '#1abc9c'];
function hue(aText) {
  let h = 0;
  for (const ch of String(aText)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** The letter card (elvis, Nov 29): a player with no public web card gets his initial, Discord style. */
function letterCard(p) {
  const W = theme.width;
  const H = theme.height;
  const tag = String(p.gamertag || '?');
  const letter = (tag.match(/[A-Za-z0-9]/) || ['?'])[0].toUpperCase();
  const c = hue(tag);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
    <rect x="4" y="4" width="${W - 8}" height="${H - 8}" rx="${W * 0.06}" fill="#16213a" stroke="${c}" stroke-width="6"/>
    <circle cx="${W / 2}" cy="${H * 0.42}" r="${W * 0.27}" fill="${c}"/>
    <text x="${W / 2}" y="${H * 0.42 + W * 0.1}" font-family="EASSCard" font-weight="bold" font-size="${W * 0.3}"
      text-anchor="middle" fill="#fff">${esc(letter)}</text>
    <text x="${W / 2}" y="${H * 0.78}" font-family="EASSCard" font-weight="bold" font-size="${W * 0.075}"
      text-anchor="middle" fill="#e8eef8">${esc(tag.length > 16 ? tag.slice(0, 15) + '…' : tag)}</text>
    <text x="${W / 2}" y="${H * 0.87}" font-family="EASSCard" font-size="${W * 0.06}"
      text-anchor="middle" fill="#8fa3c0">${esc(p.pos || '')}</text>
  </svg>`;
}

// The public web card; else the stand-in (elvis, Nov 29): the same template,
// the OVR off our books and the initial for an avatar; else the letter card.
function cardSvg(p) {
  const c = p && p.card ? cards.get(p.card) : null;
  if (c) return renderCard(c, 'front', theme);
  if (p && p.standin) return renderCard(p.standin, 'front', theme);
  return letterCard(p || {});
}

// ------------------------------------------------------------------ the data

const norm = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/**
 * When the session is, in words (elvis, Nov 29: "c'etait this afternoon", not
 * tonight): off its start in the viewer's clock -- This morning (5 h-noon),
 * This afternoon (noon-5 pm), Tonight -- or Last session when it was another day.
 */
function when(d) {
  const at = d?.session?.startedAt;
  if (!at) return 'Tonight';
  const start = new Date(at * 1000);
  const now = new Date();
  const sameDay = start.toDateString() === now.toDateString();
  // A late night (after midnight) still belongs to the evening before.
  const night = start.getHours() < 5 && (now - start) < 12 * 3600 * 1000;
  if (!sameDay && !night && !d.live) return 'Last session';
  const h = start.getHours();
  if (h >= 5 && h < 12) return 'This morning';
  if (h >= 12 && h < 17) return 'This afternoon';
  return 'Tonight';
}

/** The same, short, for the record next to the state: the stream column is 256 px wide. */
const whenTag = (d) => (VIEW === 'stream' ? when(d).replace(/^This (.)/, (m, c) => c.toUpperCase()).replace(/^Last session$/, 'Last') : when(d));

/** Tonight, per gamertag: the EA games of the session (bench) + the goals read live in games EA has not posted yet. */
function tonight(d) {
  const out = new Map();
  const get = (tag) => {
    const k = norm(tag);
    if (!out.has(k)) out.set(k, { g: 0, a: 0, sv: 0, ga: 0, gp: 0, goalie: false });
    return out.get(k);
  };
  const bench = d.session?.bench || {};
  for (const s of bench.skaters || []) Object.assign(get(s.name), { g: s.goals, a: s.assists, gp: s.gp });
  for (const s of bench.goalies || []) Object.assign(get(s.name), { sv: s.saves, ga: s.goalsAgainst, gp: s.gp, goalie: true });
  for (const g of d.games || []) {
    if (g.matchId || g.warmup) continue;
    for (const goal of g.goals || []) {
      if (goal.side !== 'us') continue;
      if (goal.scorer?.gamertag) get(goal.scorer.gamertag).g++;
      for (const a of goal.assists || []) if (a.gamertag) get(a.gamertag).a++;
    }
  }
  return out;
}

function line(t, aPos) {
  if (!t) return '';
  // what he played wins over the lobby's slot: TeeKnee listed G in the lobby, 1 G as a C (Nov 30)
  if (t.goalie || (aPos === 'G' && !t.g && !t.a)) {
    if (!t.sv && t.ga) return `<b>${t.ga}</b> GA`; // the opponent's goalie: what we put past him
    return t.sv || t.ga ? `<b>${t.sv}</b> SV · <b>${t.ga}</b> GA` : '';
  }
  return t.g || t.a ? `<b>${t.g}</b> G · <b>${t.a}</b> A` : '';
}

function phase(d) {
  if (!d || !d.session) return 'idle';
  const g = d.current;
  if (!g || !d.live) return 'lobby';
  if (g.status === 'matchmaking') return 'scout';
  if (g.status === 'live') return 'game';
  return 'lobby';
}

const POS_ORDER = ['LW', 'C', 'W', 'RW', 'LD', 'D', 'RD', 'G']; // W / D: 3v3 (Dec 3)
const byPos = (r) => [...(r || [])].sort((a, b) => POS_ORDER.indexOf(a.pos) - POS_ORDER.indexOf(b.pos));
const pretty = (s) => esc(s || '');
const shortName = (p) => {
  const n = String(p?.name || '').replace(/^#\d+/, '').replace(/^[\s.\-]+/, '');
  return n || p?.gamertag || '';
};

// ------------------------------------------------------------------ views

/**
 * The tug of war (elvis, Dec 19): our chance to win vs theirs, the scouting's
 * before the puck drop, then live (WinProb on the server). The line slides from
 * where it was (wpWas) to where it is, a redraw every poll.
 */
const wpWas = new Map();
function wpHtml(g) {
  const w = g && g.wp;
  if (!w || w.us == null) return '';
  const us = Math.max(0, Math.min(100, Math.round(w.us * 1000) / 10));
  const from = wpWas.has(g.id) ? wpWas.get(g.id) : us;
  return `<div class="wp"><div class="wp-head num"><b class="us">${us.toFixed(1)}%</b><span>Win probability</span><b class="them">${(100 - us).toFixed(1)}%</b></div>
    <div class="wp-bar"><i class="us" data-g="${esc(g.id)}" data-to="${us}" style="width:calc(${from}% - 1.5px)"></i><i></i></div></div>`;
}
function wpSlide() {
  wpHover();
  const bar = $board.querySelector('.wp-bar i.us');
  if (!bar) return;
  const to = Number(bar.dataset.to);
  wpWas.set(Number(bar.dataset.g), to);
  requestAnimationFrame(() => requestAnimationFrame(() => { bar.style.width = `calc(${to}% - 1.5px)`; }));
}

/**
 * The curve so far under the bar (elvis, Dec 20), web and app only: the whole
 * game on the x axis (the OT added when it comes), our chance on y, blue above
 * the 50 % line, orange below, a dot per goal. Hover / touch reads a point;
 * the spot under the pointer survives the poll's redraw (wpAt).
 */
let wpAt = null; // the game second under the pointer, kept across redraws
const WPC = { W: 600, H: 92, L: 4, R: 4, T: 6, B: 16 };
function wpClock(t) {
  if (t < 1) return 'Puck drop';
  if (t >= 3600) return `OT ${Math.floor((t - 3600) / 60)}:${String(Math.floor((t - 3600) % 60)).padStart(2, '0')}`;
  const i = Math.min(2, Math.floor(t / 1200));
  const left = Math.max(0, 1200 - (t - i * 1200));
  return `${['1ST', '2ND', '3RD'][i]} ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
}
function wpCurve(g) {
  const w = g && g.wp;
  if (!w || !(w.pts?.length >= 2)) return '';
  const pts = w.pts.map(([t, p]) => [Number(t), Number(p) / 1000]);
  const end = Math.max(3600, ...pts.map((p) => p[0]));
  const { W, H, L, R, T, B } = WPC;
  const x = (t) => L + (t / end) * (W - L - R);
  const y = (p) => T + (1 - p) * (H - T - B);
  const mid = y(0.5);
  const line = pts.map(([t, p], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)},${y(p).toFixed(1)}`).join('');
  const area = `${line}L${x(pts[pts.length - 1][0]).toFixed(1)},${mid}L${x(pts[0][0]).toFixed(1)},${mid}Z`;
  const at = (t) => {
    const i = pts.findIndex((p) => p[0] >= t);
    if (i <= 0) return i === 0 ? pts[0][1] : pts[pts.length - 1][1];
    const [t0, p0] = pts[i - 1], [t1, p1] = pts[i];
    return t1 === t0 ? p1 : p0 + (p1 - p0) * (t - t0) / (t1 - t0);
  };
  const periods = [[0, '1ST'], [1200, '2ND'], [2400, '3RD']].concat(end > 3600 ? [[3600, 'OT']] : []);
  const ticks = periods.map(([t], i) => (i ? `<line x1="${x(t)}" x2="${x(t)}" y1="${T}" y2="${H - B}" stroke="var(--line)" vector-effect="non-scaling-stroke"/>` : '')).join('');
  // Labels and goal dots in HTML over the stretched SVG: they keep their shape at any width.
  const pct = (v, of) => (v / of * 100).toFixed(2);
  const labels = periods.map(([t, lab]) => `<span class="wpc-lab" style="left:calc(${pct(x(t), W)}% + 4px)">${lab}</span>`).join('');
  const last = pts[pts.length - 1];
  const goals = (w.goals || []).filter((q) => q[0] <= last[0] + 5).map(([t, side]) =>
    `<i class="wpc-goal ${side === 'us' ? 'us' : 'them'}" style="left:${pct(x(t), W)}%;top:${pct(y(at(t)), H)}%"></i>`).join('');
  return `<div class="wp-curve" data-end="${end}" data-pts="${esc(JSON.stringify(w.pts))}">
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Our win probability through the game so far">
      <defs><clipPath id="wpc-top"><rect x="0" y="0" width="${W}" height="${mid}"/></clipPath>
        <clipPath id="wpc-bot"><rect x="0" y="${mid}" width="${W}" height="${H - mid}"/></clipPath></defs>
      ${ticks}
      <line x1="${L}" x2="${W - R}" y1="${mid}" y2="${mid}" stroke="var(--dim)" stroke-dasharray="3 4" opacity=".6"/>
      <path d="${area}" fill="var(--us)" opacity=".28" clip-path="url(#wpc-top)"/>
      <path d="${area}" fill="var(--them)" opacity=".28" clip-path="url(#wpc-bot)"/>
      <path d="${line}" fill="none" stroke="var(--text)" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      <line class="wpc-x" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="var(--dim)" visibility="hidden" vector-effect="non-scaling-stroke"/>
    </svg>${labels}${goals}<div class="wpc-tip num" hidden></div></div>`;
}
/** The last game's curve in the lobby (elvis, Dec 20: "c mieux APRES"), its game page when EA has it. */
function lastCurve(g) {
  const curve = wpCurve(g);
  if (!curve) return '';
  const page = g.matchId ? `<a class="link" href="/leaderboards/?game=${encodeURIComponent(g.matchId)}">Game page →</a>` : '';
  return `<div class="wp-last"><div class="wp-head"><span>Win probability · last game</span>${page}</div>${curve}</div>`;
}

function wpHover() {
  const box = $board.querySelector('.wp-curve');
  if (!box) return;
  const svg = box.querySelector('svg');
  const tip = box.querySelector('.wpc-tip');
  const cross = box.querySelector('.wpc-x');
  const pts = JSON.parse(box.dataset.pts).map(([t, p]) => [Number(t), Number(p) / 1000]);
  const end = Number(box.dataset.end);
  const { W, L, R } = WPC;
  const show = (t) => {
    t = Math.max(0, Math.min(pts[pts.length - 1][0], t)); // nothing past now
    let i = pts.findIndex((p) => p[0] >= t);
    if (i < 0) i = pts.length - 1;
    const p = i === 0 ? pts[0][1] : pts[i][0] === pts[i - 1][0] ? pts[i][1]
      : pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * (t - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]);
    const px = L + (t / end) * (W - L - R);
    cross.setAttribute('x1', px); cross.setAttribute('x2', px); cross.setAttribute('visibility', 'visible');
    tip.innerHTML = `${esc(wpClock(t))} · <b class="us">${(p * 100).toFixed(1)}%</b>`;
    tip.hidden = false;
    tip.style.left = `${Math.max(12, Math.min(88, (px / W) * 100))}%`;
  };
  const move = (ev) => {
    const r = svg.getBoundingClientRect();
    const sx = ((ev.clientX - r.left) / r.width) * W;
    wpAt = ((sx - L) / (W - L - R)) * end;
    show(wpAt);
  };
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointerleave', () => { wpAt = null; tip.hidden = true; cross.setAttribute('visibility', 'hidden'); });
  if (wpAt != null) show(wpAt);
}

/** Whose session it is (elvis, Dec 23), next to the state. Not on the OBS column: it is his own stream, 256 px wide. */
const whose = (d) => (VIEW !== 'stream' && d.streamer ? `<b class="whose">${esc(d.streamer)}</b>` : '');

function boardHtml(d, ph) {
  if (ph === 'idle') {
    return `<div class="state"><span>Offline</span><span>${esc(d?.streamer || SLUG)}</span></div>
      <div class="empty" style="padding:14px 0 4px">No session yet</div>`;
  }
  const s = d.session;
  const rec = s.record || { w: 0, l: 0, otl: 0 };
  const recTxt = `${rec.w}-${rec.l}-${rec.otl}`;
  const g = d.current;
  if (ph === 'lobby' || !g) {
    const last = g && (g.status === 'final' || g.status === 'dnf') ? g : null;
    return `<div class="state"><span>${d.live ? 'In lobby' : 'Session ended'}${whose(d)}</span><span>${whenTag(d)} ${recTxt}</span></div>
      <div class="vs"><div class="name">${pretty(s.club || 'Our club')}</div></div>
      ${last ? `<div class="meta"><span>Last: ${esc(last.us.abbr || 'US')} ${last.us.score}-${last.them.score} ${esc(last.them.abbr || '')}</span>
        <span>${last.status === 'dnf' ? 'DNF' : 'Final'}</span></div>${lastCurve(last)}` : ''}`;
  }
  if (ph === 'scout') {
    return `<div class="state"><span>Matchmaking${whose(d)}</span><span>${whenTag(d)} ${recTxt}</span></div>
      <div class="vs"><div class="name">${pretty(s.club)}</div><div class="club">vs</div>
      <div class="name them">${pretty(g.opponent || 'Opponent')}</div></div>${wpHtml(g)}`;
  }
  const period = g.period ? esc(g.period) : '';
  if (VIEW === 'stream') {
    // 256 px wide, 1080 tall (elvis, Nov 29): one line per team, stacked.
    // Power play (elvis, Nov 29): POWER PLAY on the line that has it, SHORT HANDED on the other.
    const ppTag = (aSide) => {
      if (!g.pp) return '';
      return g.pp.side === aSide
        ? `<span class="pp on">Power play${g.pp.clock ? ` ${esc(g.pp.clock)}` : ''}</span>`
        : '<span class="pp sh">Short handed</span>';
    };
    const row = (aSide, aName, aAbbr) => `<div class="row ${aSide}">
      <div class="who"><div class="name">${pretty(aName || aAbbr)}</div>
        <div class="sog num">SOG ${g[aSide].sog ?? '–'}${ppTag(aSide)}</div></div>
      <div class="pts num" id="sc-${aSide}">${g[aSide].score}</div></div>`;
    return `<div class="state"><span class="live">Live</span><span>${period} ${esc(g.clock || '')}</span></div>
      <div class="stack">${row('us', g.club || s.club, g.us.abbr)}${row('them', g.opponent, g.them.abbr)}</div>
      ${wpHtml(g)}
      ${periodTable(g)}${leagueHtml(g.league || d.session?.nextLeague, true)}${scoutHtml(g, true)}
      <div class="meta"><span>${whenTag(d)} ${recTxt}</span>${g.continues ? `<span>Seg. ${g.us.segment}-${g.them.segment}</span>` : ''}</div>
      ${g.continues ? '<div class="carry">Resumed after a disconnect</div>' : ''}`;
  }
  return `<div class="state"><span><span class="live">Live</span>${whose(d)}</span><span>${period} ${esc(g.clock || '')}</span></div>
    <div class="score">
      <div class="side"><div class="abbr us">${esc(g.us.abbr || 'US')}</div><div class="club">${pretty(s.club)}</div></div>
      <div class="goals num" id="sc">${g.us.score}<span class="dim"> - </span>${g.them.score}</div>
      <div class="side right"><div class="abbr them">${esc(g.them.abbr || 'THEM')}</div><div class="club">${pretty(g.opponent)}</div></div>
    </div>
    <div class="meta num"><span>SOG ${g.us.sog ?? '–'}</span><span>${whenTag(d)} ${recTxt}</span><span>SOG ${g.them.sog ?? '–'}</span></div>
    ${wpHtml(g)}
    ${g.continues ? `<div class="carry">Resumed after a disconnect · this segment ${g.us.segment}-${g.them.segment}</div>` : ''}`;
}

/**
 * The detailed scorebug (elvis, Nov 29): goals by period, the total, the
 * shots -- each team on a line, under the big score. A resumed game counts
 * this segment's goals by period, its first segment in a column of its own.
 */
function periodTable(g) {
  const periods = ['1ST', '2ND', '3RD'];
  const goals = g.goals || [];
  if (goals.some((x) => /^OT/.test(x.period || '')) || /^OT/.test(g.period || '')) periods.push('OT');
  const now = periods.indexOf(g.period);
  const cell = (aSide, aPer, i) => {
    if (now >= 0 && i > now) return '<td class="dim">–</td>';
    return `<td>${goals.filter((x) => x.side === aSide && x.period === aPer).length}</td>`;
  };
  const carry = g.continues ? `<th title="Before the disconnect">Seg.1</th>` : '';
  const carryCell = (aSide) => (g.continues ? `<td>${g[aSide].score - g[aSide].segment}</td>` : '');
  const line = (aSide) => `<tr class="${aSide}"><th>${esc(g[aSide].abbr || (aSide === 'us' ? 'US' : 'THEM'))}</th>
    ${carryCell(aSide)}${periods.map((p, i) => cell(aSide, p, i)).join('')}
    <td class="tot">${g[aSide].score}</td><td class="dim">${g[aSide].sog ?? '–'}</td></tr>`;
  return `<table class="periods num"><tr><th></th>${carry}${periods.map((p) => `<th>${p.replace(/(ST|ND|RD)$/, '')}</th>`).join('')}
    <th>T</th><th>SOG</th></tr>${line('us')}${line('them')}</table>`;
}

/**
 * The scouting report (elvis, Nov 29): EA's season record, win %, division,
 * the last ten, and our record against them. aCompact = one line, for the
 * game on now; else the full block of the matchmaking screen.
 */
function scoutHtml(g, aCompact) {
  const sc = g && g.scout;
  if (!sc) return '';
  const pct = sc.winPct != null ? sc.winPct.toFixed(3).replace(/^0/, '') : null;
  const vs = sc.versus && sc.versus.games ? `${sc.versus.w}-${sc.versus.l}-${sc.versus.otl}` : null;
  // oldest on the left, the latest game on the right (elvis, Dec 7: they read backwards)
  const dots = [...(sc.last10 || [])].sort((a, b) => (a.ts || 0) - (b.ts || 0)).map((x) => `<i class="r-${esc(x.r)}" title="${esc(x.gf)}-${esc(x.ga)} ${esc(x.opp || '')}">${esc(x.r === 'OTL' ? 'O' : x.r)}</i>`).join('');
  // Tonight's six against them (elvis, Nov 29), whatever club each one played for.
  const six = sc.group && sc.group.games ? `${sc.group.w}-${sc.group.l}-${sc.group.otl}` : null;
  if (aCompact) {
    const bits = [sc.record ? `${esc(sc.record)}${pct ? ` (${pct})` : ''}` : null, sc.last10Record ? `L10 ${esc(sc.last10Record)}` : null,
      vs ? `vs us ${vs}` : null, six && six !== vs ? `our 6 ${six}` : null].filter(Boolean);
    return bits.length ? `<div class="scout-line them">${esc(g.them.abbr || '')} ${bits.join(' · ')}</div>` : '';
  }
  // The full scouting page (elvis, Dec 2): My clubs, our club scouting theirs.
  const ours = sc.ourClubId ?? data?.session?.clubId;
  const more = sc.clubId ? `<a class="scout-more" href="/myclubs/?${ours ? `club=${encodeURIComponent(ours)}&` : ''}scout=${encodeURIComponent(sc.clubId)}&live=${encodeURIComponent(SLUG)}">Full scouting →</a>` : '';
  // The record first, the rest as it comes (elvis, Dec 22): "…" until then, never a false "never played".
  const later = sc.pending || sc.versusPending ? '…' : 'never played';
  const players = (sc.group?.players || []).map((p) => `<span><span class="dim">${esc(p.gamertag)}</span> <b class="num">${p.w}-${p.l}-${p.otl}</b></span>`).join('');
  const ea = sc.notFound && !sc.record ? '<div class="dim">Still searching EA…</div>' // never given up (Dec 4): retried every minute, by name then by players
    : sc.pending && !sc.record ? '<div class="dim">Asking EA…</div>'
    : `<div class="scout-row"><span class="big num">${esc(sc.record || '–')}</span>
      <span>${pct ? `<b class="pct num ${sc.winPct >= 0.5 ? 'up' : 'down'}">${pct}</b> <span class="dim">win</span>` : ''}<span class="dim">${sc.division ? ` · Div ${esc(sc.division)}` : ''}</span></span></div>
    ${dots ? `<div class="scout-row"><span class="dim">Last 10</span><span class="l10">${dots}</span><b class="num">${esc(sc.last10Record || '')}</b></div>`
      : sc.partial ? '<div class="scout-row"><span class="dim">Last 10</span><b class="num">…</b></div>' : ''}`;
  return `<div class="section scout"><h2>Scouting · ${pretty(sc.name || g.opponent)}</h2>
    ${ea}
    <div class="scout-row"><span class="dim">Vs ${pretty(g.club || data?.session?.club || 'us')} this year</span><b class="num">${vs || later}</b></div>
    <div class="scout-row"><span class="dim">Our six vs them, any club</span><b class="num">${six || later}</b></div>
    ${players ? `<div class="six">${players}</div>` : ''}
    ${more}</div>`;
}

/**
 * A league game (elvis, Nov 29): in the playoffs, the series -- tied 1-1, game
 * 3 of a best-of-5 -- then the regular season between the two, and ours.
 */
const RESULT_CODE = { W: 'W', L: 'L', OTL: 'OTL' };

function seriesWords(lg) {
  const s = lg.series;
  const us = esc(lg.ours);
  const them = esc(lg.theirs);
  if (s.state === 'won') return `${us} win ${s.w}-${s.l}`;
  if (s.state === 'lost') return `${them} win ${s.l}-${s.w}`;
  if (s.w === s.l) return `Series tied ${s.w}-${s.l}`;
  return s.w > s.l ? `${us} lead ${s.w}-${s.l}` : `${them} lead ${s.l}-${s.w}`;
}

const SERIES_ALERT = { decider: 'Winner takes all', clinch: 'A win takes the series', elimination: 'Elimination game' };

// The night's puck drop in the viewer's clock (elvis, Nov 29: "donner l'heure que ca commence").
const clockOf = (aEpoch) => (aEpoch ? new Date(aEpoch * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');

/**
 * The league block: lg = the game on screen's (current.league), or the one
 * coming tonight (session.nextLeague, upcoming): then "Up next", its game
 * marked Next, the puck drop -- shown through the warm-ups and the lobby.
 */
function leagueHtml(lg, aCompact) {
  if (!lg) return '';
  const s = lg.series;
  const round = s && s.round ? String(s.round).split(' · ')[0] : '';
  const rec = (r) => `${r.w}-${r.l}-${r.otl}`;
  // The night's first hour: once it is past, it is not the next game's (Nov 29: "9:30 PM" over G5).
  const drop = lg.startsAt && lg.startsAt * 1000 > Date.now() - 5 * 60 * 1000 ? clockOf(lg.startsAt) : '';
  if (aCompact) {
    if (lg.upcoming) {
      return `<div class="league-line"><b>Up next${drop ? ` ${esc(drop)}` : ''}</b> ${esc(lg.league)} ${esc(round)}${s && s.game ? ` G${s.game}` : ''} vs ${esc(lg.theirs)}${s ? ` · ${seriesWords(lg)}` : ''}</div>`;
    }
    if (!s) return `<div class="league-line"><b>${esc(lg.league)}</b> · season vs them ${rec(lg.versus)}</div>`;
    const alert = SERIES_ALERT[s.state];
    return `<div class="league-line"><b>${esc(lg.league)} ${esc(round)}${s.game ? ` · G${s.game}/${s.bestOf}` : ''}</b> ${seriesWords(lg)}${alert ? ` · <b>${alert}</b>` : ''}</div>`;
  }
  const title = lg.upcoming
    ? `Up next · ${esc(lg.league)}${s ? ` ${esc(round)}` : ''}` // one line in 256 px
    : `${esc(lg.league)} · ${s ? `Playoffs ${esc(round)}` : 'League game'}`;
  let html = `<div class="section league"><h2>${title}</h2>`;
  if (lg.upcoming) {
    html += `<div class="head up"><span class="big">vs ${esc(lg.theirs)}</span>${drop ? `<span class="alert">${esc(drop)}</span>` : ''}</div>`;
  }
  if (s) {
    const alert = SERIES_ALERT[s.state];
    const where = s.home != null ? (s.home ? ' · home' : ' · away') : '';
    html += `<div class="head"><span class="${lg.upcoming ? '' : 'big'}">${seriesWords(lg)}</span>${alert ? `<span class="alert">${alert}</span>` : ''}</div>
      <div class="dim" style="font-size:12px">${s.game ? `Game ${s.game} of a best-of-${s.bestOf}${where}` : `Best-of-${s.bestOf}`}${drop && !lg.upcoming ? ` · puck drop ${esc(drop)}` : ''}</div>
      <div class="sg num">${s.games.map((x) => `<div class="${RESULT_CODE[x.r] || ''}${x.now || x.next ? ' now' : ''}"><b>G${x.no}</b>${x.r
        ? `${x.r === 'OTL' ? 'OTL' : x.r} ${x.us ?? ''}${x.us != null ? '-' : ''}${x.them ?? ''}` : x.now ? 'Now' : x.next ? 'Next' : (x.home ? 'Home' : 'Away')}</div>`).join('')}</div>`;
  } else if (drop && !lg.upcoming) {
    html += `<div class="dim" style="font-size:12px">Puck drop ${esc(drop)}</div>`;
  }
  const past = (lg.versus.games || []).map((x) => `${x.r === 'OTL' ? 'OTL' : x.r} ${x.us}-${x.them}${x.ot && x.r !== 'OTL' ? ' OT' : ''}`).join(' · ');
  html += `<div class="row"><span class="dim">Regular season vs them</span><b class="num">${rec(lg.versus)}</b></div>
    ${past ? `<div class="past num dim">${past}</div>` : ''}
    <div class="row"><span class="dim">${esc(lg.ours)} season</span><b class="num">${rec(lg.season)}</b></div></div>`;
  return html;
}

// The scorer as shown: his gamertag, or a CPU's name off the banner (Nov 30).
const scorerName = (s) => (s?.gamertag || (s?.name ? `${s.name} (CPU)` : ''));
function goalsHtml(g, aMax) {
  const goals = [...(g?.goals || [])].reverse().slice(0, aMax);
  if (!goals.length) return '<div class="dim">No goals yet</div>';
  return goals.map((x) => {
    const who = x.scorer ? esc(scorerName(x.scorer)) : (x.side === 'us' ? 'Goal' : 'Goal against');
    const ast = (x.assists || []).map((a) => esc(a.gamertag || a.name)).join(', ');
    const abbr = x.side === 'us' ? g.us.abbr : g.them.abbr;
    // The goal's time off its banner (elvis, Nov 29), else the period only.
    return `<div class="goal"><div class="when"><b class="${x.side}">${esc(abbr || '')}</b><br>${esc(x.period || '')}${x.time ? `<br>${esc(x.time)}` : ''}</div>
      <div><div class="who">${who}</div><div class="ast">${ast ? 'A: ' + ast : (x.scorer ? 'Unassisted' : 'Scorer after the game')}</div></div></div>`;
  }).join('');
}

const STAT_LABELS = { TOTALSHOTS: 'Shots', HITS: 'Hits', TIMEONATTACK: 'Time on attack', PASSING: 'Passing',
  FACEOFFSWON: 'Faceoffs', PENALTYMINUTES: 'PIM', POWERPLAYS: 'Power plays', POWERPLAYMINUTES: 'PP minutes',
  SHORTHANDEDGOALS: 'SH goals' };
const statVal = (v) => {
  const s = String(v);
  if (/^\d+:\d\d$/.test(s)) { const [m, sec] = s.split(':').map(Number); return m * 60 + sec; }
  if (/^\d+\/\d+$/.test(s)) return Number(s.split('/')[0]);
  return parseFloat(s) || 0;
};

function statsHtml(snap) {
  if (!snap || !snap.stats) return '';
  const rows = Object.entries(snap.stats).map(([k, [a, b]]) => {
    const va = statVal(a); const vb = statVal(b);
    const pct = va + vb > 0 ? Math.round(100 * va / (va + vb)) : 50;
    return `<div class="stat num"><span class="l us">${esc(a)}</span><span class="lab">${esc(STAT_LABELS[k] || k)}
      <div class="bar"><i style="width:${pct}%"></i></div></span><span class="r them">${esc(b)}</span></div>`;
  }).join('');
  // When these numbers were taken (elvis, Nov 29: "2nd intermission" read like a label,
  // not "the stats after 2 periods").
  const AFTER = { '1ST': 'After 1 period', '2ND': 'After 2 periods', '3RD': 'After regulation' };
  const per = String(snap.period || '').toUpperCase();
  const title = snap.kind === 'INTERMISSION'
    ? esc(AFTER[per] || `After ${per.toLowerCase()}`)
    : `At the timeout · ${esc(per.replace(/(ST|ND|RD)$/, (m) => m.toLowerCase()))} ${esc(snap.clock || '')}`;
  return `<div class="section"><h2>${title}</h2>${rows}</div>`;
}

/**
 * The opponent's line tonight (elvis, Nov 29): the goals and assists the
 * banners gave them, over every game of the night against that club. A
 * goalie: the goals he let in (our goals in those games).
 */
function theirNight(d, aOpponent) {
  const out = new Map();
  const get = (tag) => {
    const k = norm(tag);
    if (!out.has(k)) out.set(k, { g: 0, a: 0, sv: 0, ga: 0, goalie: false });
    return out.get(k);
  };
  for (const g of d.games || []) {
    if (norm(g.opponent) !== norm(aOpponent)) continue;
    const goalie = (g.them.roster || []).find((p) => p.pos === 'G');
    for (const goal of g.goals || []) {
      if (goal.side === 'them') {
        if (goal.scorer?.gamertag) get(goal.scorer.gamertag).g++;
        for (const a of goal.assists || []) if (a.gamertag) get(a.gamertag).a++;
      } else if (goalie) {
        Object.assign(get(goalie.gamertag), { goalie: true }).ga++;
      }
    }
  }
  return out;
}

// The X-Factors read at matchmaking (Dec 1): art/xf.png has a row per ability in this
// order (stream-overlay/vision/lab/xf_sprite.py), columns gold / blue / red.
const XF_NAMES = {
  'ankle-breaker': 'Ankle Breaker', 'backhand-beauty': 'Backhand Beauty', 'big-rig': 'Big Rig', 'big-tipper': 'Big Tipper',
  'born-leader': 'Born Leader', 'dialed-in': 'Dialed In', 'elite-edges': 'Elite Edges', hipster: 'Hipster',
  'no-contest': 'No Contest', 'one-t': 'One T', 'post-to-post': 'Post to Post', pressure: 'Pressure+',
  'quick-pick': 'Quick Pick', 'quick-release': 'Quick Release', recharge: 'Recharge', rocket: 'Rocket',
  'second-wind': 'Second Wind', 'send-it': 'Send It', 'show-stopper': 'Show Stopper', 'spark-plug': 'Spark Plug',
  sponge: 'Sponge', 'stick-em-up': "Stick 'Em Up", 'tape-to-tape': 'Tape to Tape', truculence: 'Truculence',
  unstoppable: 'Unstoppable', warrior: 'Warrior', wheels: 'Wheels',
};
const XF_ORDER = Object.keys(XF_NAMES);
const XF_TIERS = ['gold', 'blue', 'red'];

function xfHtml(aXf) {
  if (!aXf || !aXf.length) return '';
  return `<span class="xf">${aXf.map((x) => {
    const row = XF_ORDER.indexOf(x.x);
    const col = XF_TIERS.indexOf(x.t);
    if (row < 0 || col < 0) return '';
    const name = `${XF_NAMES[x.x]} (${x.t})`;
    return `<i title="${esc(name)}" aria-label="${esc(name)}" style="background-position:${-col * 22}px ${-row * 22}px"></i>`;
  }).join('')}</span>`;
}

// The loadout type in 3 letters, for the 256 px stream column (elvis, Dec 1). The OCR
// bends the class ("po-WayDefenseman", "Puck Moving Defensoman."): keyed on word stubs.
const CLASS_ABBR = [
  ['PUCK', 'PMD'], ['DEFENSIVE', 'DFD'], ['OFFENSIVE', 'OFD'], [/ENFORCER.*DEF/, 'EFD'], ['ENFORCER', 'ENF'],
  [/WAY.*DEF/, 'TWD'], [/WAY.*FOR/, 'TWF'], ['POWER', 'PWF'], ['PLAYMAK', 'PLY'], ['SNIPER', 'SNP'],
  ['DANGL', 'DNG'], ['GRIND', 'GRN'], ['HYBRID', 'HYB'], ['BUTTERF', 'BUT'], ['STAND', 'STN'],
];

function classAbbr(aCls) {
  // a legend loadout (Dec 2): "Wayne Gretzky - PLY" -> "★Gretzky", the class dropped (elvis, Dec 6:
  // Wayne's attribute caps are not an ordinary Playmaker's)
  const legend = String(aCls || '').match(/^(.*?)\s*[-–]\s*(DFD|PWF|PLY|TWD|SNP|DNG|EFD|OFD|ENF|TWF|GRN|PMD|HYB|BUT|STN)\s*$/i);
  if (legend) {
    const who = legend[1].trim().split(/\s+/).pop();
    return who ? `★${who}` : legend[2].toUpperCase();
  }
  const k = String(aCls || '').toUpperCase().replace(/[^A-Z]/g, '');
  const hit = CLASS_ABBR.find(([m]) => (typeof m === 'string' ? k.includes(m) : m.test(k)));
  return hit ? hit[1] : aCls;
}

// The rank shield off the lineup screen (elvis, Jan 1): "platinum 3", online games only. 1 is the top of a tier.
const RANK_COLORS = { bronze: '#C77B45', silver: '#B4B8C0', gold: '#E6C93C', platinum: '#7FD4E8', diamond: '#B98CFF', elite: '#FF6B5E' };

function rankHtml(aRank) {
  const [tier, div] = String(aRank || '').split(' ');
  if (!RANK_COLORS[tier] || !/^[123]$/.test(div || '')) return '';
  const name = `${tier[0].toUpperCase()}${tier.slice(1)} ${div}`;
  return `<svg class="rank" viewBox="0 0 20 22" role="img" aria-label="${name}"><title>${name}</title>`
    + `<path d="M10 1 18.5 5 17.5 15 10 21 2.5 15 1.5 5Z" fill="${RANK_COLORS[tier]}" stroke="#0008" stroke-width="1"/>`
    + `<text x="10" y="15" text-anchor="middle" font-size="12" font-weight="900" fill="#111">${div}</text></svg>`;
}

/** A rage quit off the pause screen (elvis, Dec 6): QUIT next to the gamertag, the period and clock on hover. */
const quitTag = (p) => (p.quit ? ` <span class="quit-tag" title="${esc(p.quitAt ? `Quit at ${p.quitAt}` : 'Quit')}">QUIT</span>` : '');

/**
 * Our six against one of theirs (elvis, Dec 22): a VS chip on his name, the records in a bubble --
 * hover it on a PC, tap it (or hold his line) on a phone. No chip when none of ours ever met him.
 */
const vsChip = (p) => (p.vs?.games ? `<button type="button" class="vs-chip" data-vs="${esc(p.gamertag)}" aria-label="Our six versus ${esc(p.gamertag)}">vs</button>` : '');
const vsRecord = (r) => `${r.w}-${r.l}-${r.otl}`;
let vsTag = null;     // whose bubble is open
let vsPinned = false; // by a tap: it stays until the next one
const vsBubble = document.createElement('div');
vsBubble.className = 'vs-bubble';
vsBubble.hidden = true;
document.body.append(vsBubble);

function vsClose() {
  vsTag = null;
  vsPinned = false;
  vsBubble.hidden = true;
}

/** Draws the open bubble at its chip: again after every redraw of the page (every 3 s in a game). */
function vsShow() {
  if (!vsTag) return;
  const chip = [...document.querySelectorAll('.vs-chip')].find((b) => b.dataset.vs === vsTag);
  const p = (data?.current?.them?.roster || []).find((x) => x.gamertag === vsTag);
  if (!chip || !p?.vs?.games) {
    vsClose();
    return;
  }
  vsBubble.innerHTML = `<div class="vs-title"><span>Our six vs <b class="them">${esc(p.gamertag)}</b></span><b class="num">${vsRecord(p.vs)}</b></div>
    ${p.vs.players.map((r) => `<div class="vs-row"><span>${esc(r.gamertag)}</span><b class="num">${vsRecord(r)}</b></div>`).join('')}`;
  vsBubble.style.left = '0px'; // measured at its full width, not squeezed by where it was
  vsBubble.hidden = false;
  const at = chip.getBoundingClientRect();
  const h = vsBubble.offsetHeight;
  const up = at.bottom + h + 12 > innerHeight && at.top - h - 12 > 0;
  vsBubble.style.left = `${Math.max(8, Math.min(document.documentElement.clientWidth - vsBubble.offsetWidth - 8, at.left)) + scrollX}px`;
  vsBubble.style.top = `${(up ? at.top - h - 6 : at.bottom + 6) + scrollY}px`;
}

{
  let hold = 0;
  let held = false; // the bubble came from a long press: the click that ends it closes nothing
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || vsPinned) return;
    const chip = e.target.closest?.('.vs-chip');
    if (chip) {
      vsTag = chip.dataset.vs;
      vsShow();
    } else if (vsTag && !e.target.closest?.('.vs-bubble')) vsClose();
  });
  document.addEventListener('pointerdown', (e) => {
    held = false;
    clearTimeout(hold);
    const chip = e.pointerType === 'mouse' ? null : e.target.closest?.('.player.has-vs')?.querySelector('.vs-chip');
    if (!chip) return;
    const tag = chip.dataset.vs;
    hold = setTimeout(() => {
      held = true;
      vsTag = tag;
      vsPinned = true;
      vsShow();
    }, 450);
  });
  for (const end of ['pointerup', 'pointercancel']) document.addEventListener(end, () => clearTimeout(hold));
  document.addEventListener('contextmenu', (e) => { if (held || e.target.closest?.('.vs-chip')) e.preventDefault(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') vsClose(); });
  document.addEventListener('click', (e) => {
    if (held) {
      held = false;
      return;
    }
    const chip = e.target.closest?.('.vs-chip');
    if (!chip) {
      if (vsTag && !e.target.closest?.('.vs-bubble')) vsClose();
      return;
    }
    if (vsPinned && vsTag === chip.dataset.vs) {
      vsClose();
      return;
    }
    vsTag = chip.dataset.vs;
    vsPinned = true;
    vsShow();
  });
}

const SIXES = ['LW', 'C', 'RW', 'LD', 'RD', 'G'];
/**
 * The lineup with an empty row for each spot nobody holds (elvis, Dec 27: who is missing shows
 * at a glance). 6s only, and only when every player read has a spot of his own: else we can't
 * tell which one is empty.
 */
function withGaps(aRoster) {
  const spots = new Set(aRoster.map((p) => p.pos));
  if (data?.session?.mode !== '6s' || spots.size !== aRoster.length || [...spots].some((s) => !SIXES.includes(s))) return aRoster;
  return [...aRoster, ...SIXES.filter((s) => !spots.has(s)).map((pos) => ({ pos, gap: true }))];
}

function rosterHtml(aRoster, aTonight, aSide, aGaps) {
  if (!aRoster || !aRoster.length) return '<div class="dim">Not read yet</div>';
  const stream = VIEW === 'stream';
  return `<div class="roster">${byPos(aGaps ? withGaps(aRoster) : aRoster).map((p) => {
    if (p.gap) return `<div class="player gap"><span class="pos">${p.pos}</span><span><div class="tag">&nbsp;</div><div class="sub">&nbsp;</div></span></div>`;
    const t = aTonight ? aTonight.get(norm(p.gamertag)) : null;
    // the page abbreviates the long ones (elvis, Dec 3: "Puck Moving Defenseman" pushed the line onto 3 rows)
    const cls = stream || String(p.cls || '').length > 10 ? classAbbr(p.cls) : p.cls;
    const sub = [shortName(p) !== p.gamertag ? shortName(p) : '', cls].filter(Boolean).map(esc).join(' · ');
    // the stream column: the X-Factors on the row's side, over tonight's line (elvis, Dec 1)
    if (stream) {
      return `<div class="player${p.quit ? ' quit' : ''}"><span class="pos">${esc(p.pos || '')}${rankHtml(p.rank)}</span>
        <span><div class="tag ${aSide}">${esc(p.gamertag)}${quitTag(p)}</div><div class="sub">${sub}</div></span>
        <span class="side">${xfHtml(p.xf)}<span class="line">${line(t, p.pos)}</span></span></div>`;
    }
    const chip = vsChip(p);
    return `<div class="player${p.quit ? ' quit' : ''}${chip ? ' has-vs' : ''}"><span class="pos">${esc(p.pos || '')}${rankHtml(p.rank)}</span>
      <span><div class="tag ${aSide}"><span class="nm">${esc(p.gamertag)}${quitTag(p)}</span>${chip}</div><div class="sub"><span class="subt">${sub}</span>${xfHtml(p.xf)}</div></span>
      <span class="line">${line(t, p.pos)}</span></div>`;
  }).join('')}</div>`;
}

function sessionHtml(d) {
  const s = d.session;
  const rec = s.record || { w: 0, l: 0, otl: 0, games: 0 };
  // past the first league game, the warm-ups are gone from the record and the bench (elvis, Nov 30)
  const games = (d.games || []).filter((g) => (g.status === 'final' || g.status === 'dnf') && !g.warmup);
  // the ranked points it won or cost, about (elvis, Dec 22): none for a private, or when not read
  const rp = (g) => (VIEW !== 'stream' && g.rp ? `<span class="rp res-${g.rp > 0 ? 'W' : 'L'}" title="Ranked points ${g.rp > 0 ? 'won' : 'lost'}, about: the middle one of our six">${Math.round(Math.abs(g.rp) / 10) * 10} RP</span>` : '');
  const list = games.slice(-6).reverse().map((g) => {
    const res = g.us.score > g.them.score ? 'W' : g.us.score < g.them.score ? 'L' : '';
    // their EA record (elvis, Dec 3), quiet beside the name
    const inner = `<span>vs ${pretty(g.opponent)}${g.oppRecord ? ` <span class="dim opp-rec num">(${esc(g.oppRecord)})</span>` : ''}</span><span class="num gr">${rp(g)}<span class="sc res-${res}">${g.us.score}-${g.them.score}${g.eaResult === 'OTL' ? ' OT' : ''}${g.status === 'dnf' ? ' DNF' : ''}</span></span>`;
    // the game's full stats once EA has it (elvis, Dec 3); its page's ‹ Back returns here
    return g.matchId && VIEW !== 'stream'
      ? `<a class="g link" href="/leaderboards/?game=${encodeURIComponent(g.matchId)}" title="Full game stats">${inner}</a>`
      : `<div class="g">${inner}</div>`;
  }).join('');
  // RTG (elvis, Dec 1): the score post's game rating, averaged over the session's games
  const rtg = (r) => `<td class="rtg">${r.rtg != null ? r.rtg : '–'}</td>`;
  const pct = (r) => (r.shotsAgainst ? (r.saves / r.shotsAgainst).toFixed(3).replace(/^0/, '') : '–');
  const skaters = (s.bench?.skaters || []).slice(0, 8);
  const goalies = s.bench?.goalies || [];
  let tables = '';
  if (VIEW === 'stream') {
    // the 256 px column: the short line + RTG, our stat; the rest is the web page's (elvis, Dec 1)
    const sk = skaters.map((r) => `<tr><td>${esc(r.name)}</td>${rtg(r)}<td>${r.gp}</td><td>${r.goals}</td><td>${r.assists}</td><td>${r.goals + r.assists}</td></tr>`).join('');
    const gl = goalies.map((r) => `<tr><td>${esc(r.name)}</td>${rtg(r)}<td>${r.gp}</td><td colspan="2">${r.saves} SV</td><td>${pct(r)}</td></tr>`).join('');
    if (sk || gl) tables = `<table class="bench num"><tr><th>Player</th><th>RTG</th><th>GP</th><th>G</th><th>A</th><th>P</th></tr>${sk}${gl}</table>`;
  } else {
    // the page (elvis, Dec 1): +/-, shots, passes, takeaways, giveaways, hits; goalies apart
    const pm = (v) => (v > 0 ? `+${v}` : `${v}`);
    // per game (elvis, Dec 3): G/GP and P/GP for the skaters, GAA for the goalie (goals against per game)
    const per = (v, gp) => (gp ? (v / gp).toFixed(2) : '–');
    // GAA on the time in net when EA gives it (an OT game, a goalie swapped mid-game), else per game
    const gaa = (r) => {
      const ga = r.goalsAgainst ?? (r.shotsAgainst ?? 0) - (r.saves ?? 0);
      return r.toiSeconds > 0 ? (ga * 3600 / r.toiSeconds).toFixed(2) : per(ga, r.gp);
    };
    const sk = skaters.map((r) => `<tr><td>${esc(r.name)}</td>${rtg(r)}<td>${r.gp}</td><td>${r.goals}</td><td>${r.assists}</td><td>${r.goals + r.assists}</td>
      <td>${per(r.goals, r.gp)}</td><td>${per(r.goals + r.assists, r.gp)}</td><td>${pm(r.plusMinus ?? 0)}</td><td>${r.shots ?? 0}</td><td>${r.passes ?? 0}</td><td>${r.takeaways ?? 0}</td><td>${r.giveaways ?? 0}</td><td>${r.hits ?? 0}</td></tr>`).join('');
    const gl = goalies.map((r) => `<tr><td>${esc(r.name)}</td>${rtg(r)}<td>${r.gp}</td><td>${r.saves}</td><td>${r.shotsAgainst}</td><td>${pct(r)}</td><td>${gaa(r)}</td><td>${r.penSaves ?? 0}/${r.penShots ?? 0}</td>
      <td>${r.brkSaves ?? 0}/${r.brkShots ?? 0}</td><td>${r.desperationSaves ?? 0}</td></tr>`).join('');
    if (sk) tables += `<div class="bench-wrap"><table class="bench num"><tr><th>Player</th><th>RTG</th><th>GP</th><th>G</th><th>A</th><th>P</th><th title="Goals per game">G/GP</th><th title="Points per game">P/GP</th><th>+/-</th><th>S</th><th>PASS</th><th>TK</th><th>GV</th><th>HITS</th></tr>${sk}</table></div>`;
    if (gl) tables += `<div class="bench-wrap"><table class="bench num"><tr><th>Goalie</th><th>RTG</th><th>GP</th><th>SV</th><th>SA</th><th>SV%</th><th title="Goals against per 60 minutes">GAA</th><th title="Penalty shots: saves / attempts">PS</th><th>BRK</th><th>DESP</th></tr>${gl}</table></div>`;
  }
  return `<div class="section"><h2>${when(d)}${s.leagueFrom ? ' · League' : ''}</h2><div class="record num">${rec.w}-${rec.l}-${rec.otl}</div>
    <div class="games">${list || '<span class="dim">No game finished yet</span>'}</div>
    ${tables ? `${tables}
      <div class="dim" style="font-size:11px;margin-top:4px">From EA's box scores, a minute or two after each game.</div>` : ''}</div>`;
}

// ------------------------------------------------------------------ render

let data = null;
let lastSig = '';
let statsUntil = 0;
const seen = { game: null, goals: 0, periods: 0, scored: '' };

function ourRoster(d) {
  const g = d.current;
  const r = g && g.status !== 'final' && g.status !== 'dnf' && g.us.roster?.length ? g.us.roster : d.session?.roster;
  return byPos(r || []);
}

function render() {
  const d = data;
  const ph = phase(d);
  $board.innerHTML = boardHtml(d, ph);
  wpSlide();
  // The Twitch button only while a session is live (elvis, Nov 29: nobody sent to an offline channel),
  // or while the channel is on air. onAir (Dec 2): OBS's stream output -- true / false, absent = unknown.
  const air = d ? d.onAir : undefined;
  const on = Boolean(d && (d.live || air === true));
  if ($twitch) {
    // A lobby player's live link is a generated slug (Dec 9): his channel comes with the JSON.
    const chan = !params.get('twitch') && d && d.twitch ? String(d.twitch).toLowerCase().replace(/[^a-z0-9_]/g, '') : '';
    if (chan && chan !== TWITCH) {
      $twitch.href = `https://www.twitch.tv/${chan}`;
      document.getElementById('twitch-name').textContent = `twitch.tv/${chan}`;
    }
    $twitch.hidden = !on;
    $twitch.classList.toggle('off', air === false);
    document.getElementById('twitch-dot').hidden = air !== true;
    document.getElementById('twitch-label').textContent =
      air === true ? 'LIVE on Twitch' : air === false ? 'Not live on Twitch right now' : 'Watch on Twitch';
  }
  const $offline = document.getElementById('offline');
  if ($offline) {
    // Online, but every place is taken (Dec 23): said in the same spot, the Twitch button still there.
    $offline.hidden = on && !d?.full;
    $offline.querySelector('span').textContent = d?.full
      ? `The max of ${Number(d.full)} live streams is reached. This page starts on its own as soon as a spot frees up.`
      : 'Not streaming right now. This page comes alive with the next stream.';
  }
  if (ph === 'idle') {
    $main.innerHTML = '';
    vsClose();
    return;
  }
  const g = d.current;
  const t = tonight(d);
  const latestStop = g?.periods?.length ? g.periods[g.periods.length - 1] : null;
  const showStats = ph === 'game' && latestStop && Date.now() < statsUntil;
  let html = '';
  if (VIEW === 'stream') {
    // The column (elvis, Nov 29): the match on top, as much of it as fits;
    // the cards in a band of a card and a half at the bottom, scrolling.
    let mid = '';
    if (ph === 'scout') {
      mid += leagueHtml(g.league || d.session?.nextLeague, false);
      mid += scoutHtml(g, false);
      mid += `<div class="section"><h2>Their lineup</h2>${rosterHtml(g.them.roster, theirNight(d, g.opponent), 'them', true)}</div>`;
      const before = (d.games || []).filter((x) => x.id !== g.id && norm(x.opponent) === norm(g.opponent));
      if (before.length) mid += `<div class="section"><h2>${when(d)} vs them</h2>${before.map((x) => `<div class="num">${x.us.score}-${x.them.score} ${x.status === 'dnf' ? 'DNF' : ''}</div>`).join('')}</div>`;
    } else if (ph === 'game') {
      mid += `<div class="section"><h2>Goals</h2>${goalsHtml(g, 6)}</div>`;
      // The last stop's team stats stay on (there is room now), newest first.
      if (latestStop) mid += statsHtml(latestStop);
    } else {
      mid += leagueHtml(d.session?.nextLeague, false) + sessionHtml(d);
    }
    html += `<div class="mid">${mid}</div>`;
    if (ph !== 'scout') html += '<div id="reel"></div>';
  } else {
    if (ph === 'game') {
      // every goal, five in view, the rest a scroll away (elvis, Dec 3)
      html += `<div class="section"><h2>Goals</h2><div class="goal-list">${goalsHtml(g, 99)}</div></div>`;
      if (latestStop) html += statsHtml(latestStop);
    }
    if (ph === 'game' || ph === 'scout') html += leagueHtml(g.league || d.session?.nextLeague, false) + scoutHtml(g, false);
    if (g && (ph === 'game' || ph === 'scout')) {
      html += `<div class="section two"><div><h2 class="us">${esc(g.us.abbr || 'Us')}</h2>${rosterHtml(byPos(g.us.roster), t, 'us', true)}</div>
        <div><h2 class="them">${pretty(g.opponent || 'Them')}</h2>${rosterHtml(g.them.roster, theirNight(d, g.opponent), 'them', true)}</div></div>`;
    } else {
      html += leagueHtml(d.session?.nextLeague, false);
      html += `<div class="section"><h2>Lobby</h2>${rosterHtml(d.session.roster, t, 'us')}</div>`;
    }
    const mine = ourRoster(d);
    if (mine.length) {
      html += `<div class="section"><h2>Cards</h2><div class="cards">${mine.map((p) => `<div><div class="card">${cardSvg(p)}</div>
        <div class="tonight">${line(t.get(norm(p.gamertag)), p.pos) || '&nbsp;'}</div></div>`).join('')}</div></div>`;
    }
    html += sessionHtml(d);
  }
  // the goal list keeps its scroll across the poll's redraw -- until a new goal:
  // the latest always shows, newest on top (elvis, Dec 3)
  const was = $main.querySelector('.goal-list');
  const keep = was ? was.scrollTop : 0;
  const count = was ? was.children.length : -1;
  $main.innerHTML = html;
  vsShow(); // the open bubble follows its chip into the new page
  const list = $main.querySelector('.goal-list');
  if (list && keep && list.children.length === count) list.scrollTop = keep;
  if (VIEW === 'stream') buildReel(d, t);
}

// The stream column's cards (elvis, Nov 29: a section that scrolls, not a
// flash): our lineup scrolling up in a seamless loop in the room left under
// the rest, like the old card strip. The reel survives the 3 s re-renders --
// the same node is moved into the new page, its scroll where it was -- and
// is rebuilt only when a card or a line changes. All the cards fit: it stands still.
const SPEED = Math.max(5, Number(params.get('speed')) || 30); // px per second
const reelBox = document.createElement('div');
reelBox.className = 'reel-box';
const reelTrack = document.createElement('div');
reelTrack.className = 'reel-track';
reelBox.append(reelTrack);
let reelSig = '';
let reelLoop = 0;
let reelOffset = 0;

function buildReel(d, t) {
  const $spot = document.getElementById('reel');
  if (!$spot) return;
  $spot.replaceWith(reelBox);
  // The free space (elvis, Nov 29: "les cartes devraient simplement utiliser
  // l'espace libre"): the band grows into whatever the match leaves, shrinks
  // as stats come, never under its floor -- half a card, ?cards=<n> to change it.
  const itemH = (256 - 24) * theme.height / theme.width + 16 + 22;
  const floor = Math.max(0.25, Math.min(2, Number(params.get('cards')) || 0.5));
  reelBox.style.minHeight = `${Math.round(Math.min(floor * itemH, innerHeight * 0.5))}px`;
  const players = ourRoster(d);
  const one = players.map((p) => `<div class="reel-item"><div class="card">${cardSvg(p)}</div>
    <div class="tonight">${line(t.get(norm(p.gamertag)), p.pos) || '&nbsp;'}</div></div>`).join('');
  // Its height follows the match above: a new height can start or stop the loop.
  const sig = one + reelBox.clientHeight;
  if (sig === reelSig) return;
  reelSig = sig;
  reelTrack.innerHTML = one;
  const h = reelTrack.scrollHeight;
  if (players.length && h > reelBox.clientHeight) {
    reelTrack.innerHTML = one + one; // twice: the loop jumps back by one list, unseen
    reelLoop = h;
    reelOffset %= reelLoop;
  } else {
    reelLoop = 0;
    reelOffset = 0;
  }
  reelTrack.style.transform = `translateY(${-reelOffset}px)`;
}

let reelLast = performance.now();
function reelFrame(aNow) {
  const dt = Math.min(0.1, (aNow - reelLast) / 1000);
  reelLast = aNow;
  if (reelLoop > 0 && reelBox.isConnected) {
    reelOffset = (reelOffset + SPEED * dt) % reelLoop;
    reelTrack.style.transform = `translateY(${-reelOffset}px)`;
  }
  requestAnimationFrame(reelFrame);
}
if (VIEW === 'stream') requestAnimationFrame(reelFrame);

// The GOAL flash: a goal the poll had not seen. A banner that names the
// scorer a few seconds later fills the flash still on screen.
let flashTimer = null;
function flash(aGame, aGoal) {
  const ours = aGoal.side === 'us';
  const scorer = aGoal.scorer;
  const roster = ours ? aGame.us.roster : aGame.them.roster;
  const p = scorer?.gamertag ? (roster || []).find((r) => norm(r.gamertag) === norm(scorer.gamertag)) || scorer : null;
  const ast = (aGoal.assists || []).map((a) => esc(a.gamertag || a.name)).join(', ');
  $flash.innerHTML = `<div class="big ${aGoal.side}">${ours ? 'GOAL!' : 'Goal against'}</div>
    ${ours && p ? `<div class="card">${cardSvg(p)}</div>` : ''}
    <div style="font-size:18px;font-weight:bold">${scorer ? esc(scorerName(scorer)) : esc(ours ? aGame.us.abbr : aGame.them.abbr)}</div>
    ${ast ? `<div class="dim">A: ${ast}</div>` : ''}
    <div class="num" style="font-size:22px">${esc(aGame.us.abbr)} ${aGame.us.score} - ${aGame.them.score} ${esc(aGame.them.abbr)}</div>`;
  $flash.classList.remove('on');
  void $flash.offsetWidth;
  $flash.classList.add('on');
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => $flash.classList.remove('on'), FLASH_MS);
}

function events(d) {
  const g = d.current;
  if (!g || !d.live) return;
  const goals = g.goals || [];
  const periods = (g.periods || []).length;
  if (seen.game === g.id) {
    if (goals.length > seen.goals) {
      flash(g, goals[goals.length - 1]);
      const last = goals[goals.length - 1];
      const sc = document.getElementById(`sc-${last.side}`) || document.getElementById('sc');
      if (sc) sc.classList.add('bump');
    } else if ($flash.classList.contains('on') && goals.length) {
      const last = goals[goals.length - 1];
      const tag = scorerName(last.scorer);
      if (tag && tag !== seen.scored) flash(g, last);
    }
    if (periods > seen.periods) statsUntil = Date.now() + STATS_MS;
  }
  seen.game = g.id;
  seen.goals = goals.length;
  seen.periods = periods;
  seen.scored = goals.length ? scorerName(goals[goals.length - 1].scorer) : '';
}

async function poll() {
  try {
    const d = await getJson(`${API}/live/${SLUG}`, 6000);
    const sig = JSON.stringify(d) + (Date.now() < statsUntil);
    data = d;
    if (sig !== lastSig) {
      lastSig = sig;
      render();
    }
    events(d);
  } catch (anErr) {
    console.warn('live:', anErr);
  }
}

// A new version published: the page reloads itself (Nov 29: OBS kept the old
// page up to 10 minutes, GitHub Pages' cache). The html names its live.js?v=.
const MY_VERSION = (document.querySelector('script[src*="live.js"]')?.getAttribute('src') || '').split('v=')[1] || '';
if (MY_VERSION) {
  setInterval(async () => {
    try {
      const r = await fetch(`live.html?check=${Date.now()}`, { cache: 'no-store' });
      const v = ((await r.text()).match(/live\.js\?v=([\w-]+)/) || [])[1];
      if (v && v !== MY_VERSION) location.reload();
    } catch { /* offline: try again later */ }
  }, 2 * 60 * 1000);
}

// The streamer's own reset (elvis, Dec 2: "quand je change complètement de groupe... mais juste
// moi"): signed in as the streamer, a New session button; the server checks it again.
async function mountOwner() {
  if (VIEW === 'stream') return;
  try {
    const r = await fetch(`${API}/me/live/${SLUG}`, { credentials: 'include', cache: 'no-store' });
    if (!r.ok) return; // signed out
    const owner = Boolean((await r.json()).owner);
    if ($want) {
      const own = owner ? null : await fetch(`${API}/me/stream`, { credentials: 'include', cache: 'no-store' });
      $want.hidden = owner || (own.ok && streamSet((await own.json()).stream));
    }
    if (!owner) return;
  } catch { return; }
  const bar = document.createElement('div');
  bar.className = 'owner';
  // Reset lobby (Dec 17, "pour faciliter la detection"): the club and roster only, the
  // night's record and games stay; New session starts the whole night over.
  bar.innerHTML = '<span>Your stream</span><button type="button" data-a="reset-lobby">⟳ Reset lobby</button>'
    + '<button type="button" data-a="reset">↺ New session</button>';
  const ACTIONS = {
    'reset-lobby': ['Reset the lobby? Its club and roster are read fresh from the next lobby screen. Tonight\'s record and games stay.',
      'Lobby reset: the next lobby screen reads it fresh'],
    reset: ['Start a new session? Tonight\'s record, bench, games and lobby start over with the next lobby screen.',
      'New session: it starts with the next lobby screen'],
  };
  for (const btn of bar.querySelectorAll('button')) {
    btn.addEventListener('click', async () => {
      const [ask, done] = ACTIONS[btn.dataset.a];
      if (!confirm(ask)) return;
      bar.querySelectorAll('button').forEach(b => { b.disabled = true; });
      try {
        const r = await fetch(`${API}/me/live/${SLUG}/${btn.dataset.a}`, {
          method: 'POST', credentials: 'include', cache: 'no-store',
          headers: { 'Content-Type': 'application/json', 'X-ETT': '1' }, body: '{}',
        });
        const j = await r.json().catch(() => ({}));
        bar.querySelector('span').textContent = r.ok ? done : (j.error || `HTTP ${r.status}`);
        lastSig = '';
        await poll();
      } finally {
        bar.querySelectorAll('button').forEach(b => { b.disabled = false; });
      }
    });
  }
  const $after = document.getElementById('twitch');
  $after.parentNode.insertBefore(bar, $after.nextSibling);
}

// A source resized in OBS: as many cards as the new height holds.
addEventListener('resize', () => { if (data) { lastSig = ''; render(); } });
// The score first: the cards (a bigger read) are drawn in when they arrive.
await poll();
mountOwner();
loadCards().then(() => { lastSig = ''; if (data) render(); });
setInterval(poll, POLL_MS);
setInterval(loadCards, CARDS_MS);
// The timeout's stats come down by themselves after 30 s.
setInterval(() => { if (statsUntil && Date.now() > statsUntil) { statsUntil = 0; lastSig = ''; render(); } }, 2000);
