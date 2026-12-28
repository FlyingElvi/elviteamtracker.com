// My leagues (Nov 21, elvis). See MyLeaguesRepository; the lab it came from is design/rolodex.html.
// My leagues (Nov 21). Static files of the site (GitHub Pages); the API only sends JSON (and takes his answers).
// One file, two places (Dec 26): /myleagues/ on the site, and the My seasons tab of the Discord Activity, which
// can only load what is in its own folder. There the page around it (activity/app.js) signs the calls and leaves
// window.SeasonsHost = {root, call(method, path, body)}; root is in a shadow tree, away from the Manage page's
// look and clicks, so everything here looks for its elements and listens in R, never in document.
const HOST = window.SeasonsHost ?? null;
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const API = (LOCAL && new URLSearchParams(location.search).get('api')) || 'https://api.elviteamtracker.com';
const root = HOST ? HOST.root : document.querySelector('#members .wrap');
const R = root.getRootNode();
const STEP = () => 150;
async function get(aPath) {
  if (HOST) return HOST.call('GET', aPath.replace('?season=', '/'));
  const r = await fetch(`${API}${aPath}`, { credentials: 'include', cache: 'no-store' });
  if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
  return r.json();
}
// one triangle is a step, two are a week: the same drawing
const ico = (w, d) => `<svg viewBox="0 0 ${w} 16" width="${w}" height="16" aria-hidden="true"><path d="${d}"/></svg>`;
root.innerHTML = `<div class="mlg${HOST ? ' host' : ''}"><div class="top"><h1>My leagues</h1><div class="chips" id="chips"></div><div class="rec" id="rec"></div></div>
  <div class="scroller" id="sc"><div id="track"><div class="stage"><div class="deck" id="deck"></div></div></div></div>
  <div class="mlnav"><button id="prevw" class="wk" title="Previous week" aria-label="Previous week">${ico(22, 'M11 2v12L2 8zM20 2v12l-9-6z')}</button><button id="prev">${ico(13, 'M11 2v12L2 8z')}Earlier</button><button id="today">Today</button><button id="next">Later${ico(13, 'M2 2v12l9-6z')}</button><button id="nextw" class="wk" title="Next week" aria-label="Next week">${ico(22, 'M2 2v12l9-6zM11 2v12l9-6z')}</button></div>
  <div class="posl" id="pos"></div><div class="toast" id="mltoast"></div></div>`;
async function post(aPath, aBody) {
  if (HOST) return HOST.call('POST', aPath, aBody);
  const r = await fetch(`${API}${aPath}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-ETT': '1' }, body: JSON.stringify(aBody) });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(body.error || `HTTP ${r.status}`), { status: r.status });
  return body;
}
// a link to the site: from the Activity it opens in his browser
const OUT = HOST ? ' target="_blank" rel="noopener"' : '';
let toastT;
function toast(aMsg) { const t = $('mltoast'); t.textContent = aMsg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200); }
const $ = (i) => R.getElementById(i);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const POS = { center: 'C', leftWing: 'LW', rightWing: 'RW', defenseMen: 'D', goalie: 'G' };
const init = (s) => String(s || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
// Short names: the same rules as the Manage page (manage/app.js, Nov 19) so a lineup reads the same everywhere.
const SHORT = new Map();
function autoShort(aName) {
  const clean = (x) => String(x).replace(/[^A-Za-z0-9]+/g, ' ').replace(/\b(I{2,}|l{2,}|x{2,})\b/gi, ' ').trim()
    .replace(/(?<=[A-Za-z])\d+$/, '').replace(/^\d+(?=[A-Za-z])/, '').trim();
  const m = /^(.*?)\s*[(\[](.+?)[)\]]\s*$/.exec(String(aName).trim());
  const cands = (m ? [m[1], m[2]] : [aName]).map(clean).filter((x) => x.length >= 2);
  if (!cands.length) return String(aName);
  let pick = cands.sort((a, b) => a.length - b.length)[0];
  // words: spaces, then camelCase (FlyingElvi), never inside an all-caps run
  const words = pick.split(' ').flatMap((w) => w.split(/(?<=[a-z0-9])(?=[A-Z])/)).filter(Boolean);
  const is = words.findIndex((w, i) => i > 0 && /^(is|was|da|tha)$/i.test(w));
  if (pick.replace(/ /g, '').length <= 7) pick = words.join('');          // short enough already: BigMac, TeeKnee
  else if (is > 0) pick = words.slice(0, is).join('');                  // CamIsHeated -> Cam (who, not how)
  else if (words.length > 1 && words[words.length - 1].length >= 3) pick = words[words.length - 1];
  else if (words.length > 1) pick = words.join('');
  pick = pick.replace(/\d+$/, '') || pick;
  if (pick.length >= 5 && pick === pick.toUpperCase()) pick = pick[0] + pick.slice(1).toLowerCase();
  if (pick.length > 9) pick = pick.slice(0, 4);
  return pick;
}
function sn(aName) {
  if (!aName) return '';
  const k = String(aName);
  if (!SHORT.has(k)) SHORT.set(k, autoShort(k));
  return SHORT.get(k);
}
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
let items = [], els = [], D = null, BOX = {};

function crest(logo, name) {
  return `<span class="cr">${logo ? `<img src="${esc(logo)}" alt="">` : esc(init(name))}</span>`;
}
const logoOf = (box, us) => ((box && box.clubs) || []).find((c) => (c.clubId === D.club) === us)?.logo || null;
// The team's banner (Dec 28, elvis: the one of its management panel in Discord), drawn here so its words stay
// sharp at any size. Its colour comes out of the logo, by the same rule as the server's TeamBanner: the hue the
// logo has the most of, the ice blue when it is grey. The logo is a data: URI, so the page may read its pixels.
const ICE = '46,134,190';
const LOOKS = new Map();
async function lookOf(logo) {
  if (!logo) return { c: ICE, img: null };
  if (LOOKS.has(logo)) return LOOKS.get(logo);
  let look = { c: ICE, img: logo };
  try {
    const im = new Image(); im.src = logo; await im.decode();
    const w = im.naturalWidth, h = im.naturalHeight, cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
    const px = x.getImageData(0, 0, w, h).data, hues = new Array(24).fill(0);
    let seen = 0, vivid = 0, l = w, t = h, r = -1, b = -1;
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 24) continue;
      const at = i / 4, cx = at % w, cy = (at - cx) / w;
      l = Math.min(l, cx); r = Math.max(r, cx); t = Math.min(t, cy); b = Math.max(b, cy);
      if (px[i + 3] < 128) continue;
      seen++;
      const R1 = px[i], G1 = px[i + 1], B1 = px[i + 2], mx = Math.max(R1, G1, B1), d = mx - Math.min(R1, G1, B1);
      const sat = mx ? d / mx : 0, bri = mx / 255;
      if (sat < 0.35 || bri < 0.25) continue;
      vivid++;
      const hue = (mx === R1 ? (G1 - B1) / d + 6 : mx === G1 ? (B1 - R1) / d + 2 : (R1 - G1) / d + 4) / 6 % 1;
      hues[Math.floor(hue * 24) % 24] += sat * bri;
    }
    if (r >= 0) {   // without the empty space around it, so every logo shows as big
      const cut = document.createElement('canvas'); cut.width = r - l + 1; cut.height = b - t + 1;
      cut.getContext('2d').drawImage(im, -l, -t);
      look.img = cut.toDataURL();
      if (vivid && vivid >= seen * 0.08) {
        const hue = (hues.indexOf(Math.max(...hues)) + 0.5) / 24, orange = hue > 0.03 && hue < 0.13;   // a dark orange is a brown
        const [H, S, V] = orange ? [0.035, 0.88, 0.86] : [hue, 0.8, 0.72];
        const f = (n) => { const k = (n + H * 6) % 6; return Math.round(255 * V * (1 - S * Math.max(0, Math.min(k, 4 - k, 1)))); };
        look.c = `${f(5)},${f(3)},${f(1)}`;
      }
    }
  } catch { look = { c: ICE, img: logo }; }
  LOOKS.set(logo, look);
  return look;
}
// a star's short name: the name his team knows him by (the Discord name, <= 7 chars stays whole), else the rule
const starName = (n) => sn(((D && D.names) || {})[String(n).toLowerCase()] || n);
function starsOf(box) {
  return ((box && box.stars) || []).slice(0, 3).map((s, i) => `<span class="s${i + 1}" title="${esc(s.name)}">&#9733; ${esc(starName(s.name))} <em>${esc(s.detail)}</em></span>`).join('');
}
const PO = { LW: 0, C: 1, RW: 2, LD: 3, RD: 4, D: 5 };
// The stat columns that FIT the card (elvis, Nov 21): columns are dropped, never scrolled; the Game page has them all.
// Each column carries its rank (1 = the first kept). RTG is rank 1: it is THE stat of the bot (elvis, Nov 21).
const sgn = (v) => (v > 0 ? '+' + v : v);
const SKC = [['RTG', (x) => x.rating, 1, 'rtg'], ['G', (x) => x.goals, 3], ['A', (x) => x.assists, 4], ['P', (x) => x.points, 2, 'p'],
  ['+/-', (x) => sgn(x.plusMinus), 5], ['PIM', (x) => x.pim, 8], ['S', (x) => x.shots, 6], ['H', (x) => x.hits, 7],
  ['B', (x) => x.blocks, 9], ['TK', (x) => x.takeaways, 10], ['GV', (x) => x.giveaways, 11], ['PAS', (x) => x.passes, 12]];
const GKC = [['RTG', (x) => x.rating, 1, 'rtg'], ['SV%', (x) => x.savePct + '%', 2, 'p hl'], ['GAA', (x) => (+x.gaa).toFixed(2), 3],
  ['SV', (x) => x.saves, 4], ['SA', (x) => x.shots, 5], ['GA', (x) => x.ga, 6],
  ['BRK', (x) => `${x.breakawaySaves}/${x.breakawayShots}`, 7], ['PS', (x) => `${x.penaltyShotSaves}/${x.penaltyShots}`, 8]];
const TOT = { G: 'goals', A: 'assists', P: 'points', PIM: 'pim', S: 'shots', H: 'hits', B: 'blocks', TK: 'takeaways', GV: 'giveaways', PAS: 'passes' };
function keepCols(cols, fixedPx) {
  const room = (parseFloat(getComputedStyle($('deck')).width) || 340) - 26 - fixedPx;
  const n = Math.max(3, Math.floor(room / 42));
  const keep = new Set([...cols].sort((a, b) => a[2] - b[2]).slice(0, n).map((c) => c[0]));
  return cols.filter((c) => keep.has(c[0]));
}
// a table's own width, not the width it was stretched to (it is min-width:100%, so offsetWidth never says)
function naturalWidth(tb) {
  const w0 = tb.style.width, m0 = tb.style.minWidth;
  tb.style.width = 'max-content'; tb.style.minWidth = '0';
  const n = tb.offsetWidth;
  tb.style.width = w0; tb.style.minWidth = m0;
  return n;
}
function fitSheets(el) {
  if (!el) return;
  el.querySelectorAll('.body').forEach((body) => {
    body.querySelectorAll('table').forEach((tb) => {
      let guard = 12;
      while (guard-- > 0 && naturalWidth(tb) + 24 > body.clientWidth) {   // 24 = the box's side margins and borders: no sideways scroll left
        const ths = [...tb.querySelectorAll('thead th[data-r]')];
        if (ths.length <= 3) break;
        const worst = ths.reduce((a, b) => (+b.dataset.r > +a.dataset.r ? b : a));
        const idx = [...worst.parentElement.children].indexOf(worst);
        tb.querySelectorAll('tr').forEach((tr) => { if (tr.children[idx]) tr.children[idx].remove(); });
      }
    });
  });
}
function sheet(g, box, side) {
  const cl = (box?.clubs || []).find((c) => (side === 'us') === (c.clubId === D.club));
  if (!cl) return `<div class="sh"><table><tr><td>${box && box.clubs ? 'No box score' : 'Loading the box score...'}</td></tr></table></div>`;
  const sk = cl.skaters.slice().sort((x, y) => (PO[x.position] ?? 9) - (PO[y.position] ?? 9));
  const t = cl.totals || {};
  const sc = SKC;   // all of them first: fitSheets then measures and drops the lowest ranks until the table fits
  const cell = (c, v) => `<td${c[3] ? ` class="${c[3]}"` : ''}>${v}</td>`;
  const skaters = `<div class="sh"><table><thead><tr><th>Player</th><th>POS</th>${sc.map((c) => `<th data-r="${c[2]}">${c[0]}</th>`).join('')}</tr></thead>
    <tbody>${sk.map((x) => `<tr><td>${esc(x.name)}</td><td class="pos">${esc(x.position)}</td>${sc.map((c) => cell(c, c[1](x))).join('')}</tr>`).join('')}</tbody></table></div>`;   // no TOTALS row (elvis, Nov 21): the Game page has it
  const gc = GKC;
  const goalies = (cl.goalies || []).length
    ? `<div class="sh"><table><thead><tr><th>Goalie</th>${gc.map((c) => `<th data-r="${c[2]}">${c[0]}</th>`).join('')}</tr></thead>
    <tbody>${cl.goalies.map((x) => `<tr><td>${esc(x.name)}</td>${gc.map((c) => cell(c, c[1](x))).join('')}</tr>`).join('')}</tbody></table></div>` : '';
  return skaters + goalies;
}
// A game ruled a forfeit (Nov 23): no EA match, so no score, no box score
function forfeitCard(g) {
  const who = { us: `${D.clubName} forfeited`, them: `${g.opp} forfeited`, both: 'Both teams forfeited' }[g.forfeitSide] || 'Forfeit';
  return `<div class="in"><div class="strip"><span><b>${g.dow.toUpperCase()} ${g.mon.toUpperCase()} ${g.day}</b>${g.time ? ` &middot; ${esc(g.time)}` : ''}</span><span>WEEK ${g.week ?? '?'} &middot; G${g.gameNo ?? ''}</span></div>
    <div class="mu"><div class="tm">${crest(D.logo || null, D.clubName)}${esc(D.clubName)}</div>
      <div class="sc"><span></span><span class="fl">FORFEIT</span><span></span></div>
      <div class="tm">${crest((D.logos || {})[g.oppId] || g.logo || null, g.opp)}${esc(g.opp)}</div></div>
    <div class="sog"><span></span><span>${g.res === 'W' ? 'WIN' : 'LOSS'} BY FORFEIT</span><span></span></div>
    <div class="stars"><div class="d2" style="text-align:center;padding:24px 8px">${esc(who)}${g.forfeitReason ? ` &middot; ${esc(g.forfeitReason)}` : ''}</div></div></div>`;
}
function gameCard(g, box) {
  if (g.forfeit) return forfeitCard(g);
  const top = starsOf(box);
  const pct = g.sf && g.sa ? Math.round(100 * g.sf / (g.sf + g.sa)) : 50;
  const oppName = (box?.clubs || []).find((c) => c.clubId !== D.club)?.name || g.opp;
  return `<div class="in"><div class="strip"><span><b>${g.dow.toUpperCase()} ${g.mon.toUpperCase()} ${g.day}</b> &middot; ${esc(g.time)}</span><span>${g.me ? `<span class="you">YOU &middot; ${esc(POS[g.me] || g.me)}</span>` : ''}WEEK ${g.week ?? '?'} &middot; G${g.gameNo ?? ''}</span></div>
    <div class="mu"><div class="tm">${crest(logoOf(box, true) || D.logo || null, D.clubName)}${esc(D.clubName)}</div>
      <div class="sc"><span class="${g.gf > g.ga ? '' : 'lo'}">${g.gf}</span><span class="fl">${g.ot ? 'FINAL/OT' : 'FINAL'}</span><span class="${g.gf > g.ga ? 'lo' : ''}">${g.ga}</span></div>
      <div class="tm">${crest(logoOf(box, false), oppName)}${esc(oppName)}</div></div>
    <div class="sog"><span>SOG ${g.sf ?? '-'}</span><span>${g.res === 'W' ? 'WIN' : g.res === 'OTL' ? 'OT LOSS' : 'LOSS'}</span><span>SOG ${g.sa ?? '-'}</span></div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="stars">${top}</div>
    <div class="tt"><button class="on" data-side="us">${esc(D.clubName)}</button><button data-side="them">${esc(oppName)}</button></div>
    <div class="body" data-mid="${g.matchId}">${sheet(g, box, 'us')}</div>
    <div class="ft"><span>Post-game notes</span><a href="/leaderboards/?game=${g.matchId}" target="_blank" rel="noopener">Game page &#8599;</a></div></div>`;
}
// Week separator (elvis, Nov 21): the first night of a week has a bigger tab that names the week.
const wkTab = (o, dt) => (o.wkStart ? `<span class="tab wk">${esc(o.wkText)} &middot; ${dt}</span>` : `<span class="tab">${dt}</span>`);
const weekOfLabel = (t) => (String(t || '').split(/ - | \u00b7 /)[0].trim() || 'Coming up').toUpperCase();
function divCard(n) {
  const w = n.games.filter((g) => g.res === 'W').length, l = n.games.length - w;
  const pills = n.games.map((g) => `<i class="${g.res}">${g.gf}-${g.ga}</i>`).join('');
  return `${wkTab(n, `${n.dow.toUpperCase()} ${n.mon.toUpperCase()} ${n.day}`)}<div class="in dv">
    <div class="d2">${n.games.length} GAME${n.games.length > 1 ? 'S' : ''}</div>
    <div class="r2">${w}-${l}</div><div class="gms">${pills}</div></div>`;
}
const wk = (t) => String(t || '').replace(/[^ -~]+/g, ' · ');
const AVL = { in: '&#10003; In &mdash; all times', out: '&#10005; Out', maybe: '&#9995; Maybe' };
const CFL = { yes: "&#10003; I'm In + Warmups", game: '&#9719; Game Time', no: "&#10005; Can't" };
const isOn = (u, a) => u.answer === a;
const avLabel = (u, a) => (a === 'in' && u.answer === 'in' && u.hours.some((x) => x.out) ? '&#10003; In &mdash; partial' : AVL[a]);
const isOnC = (u, c) => u.confirm === c;
function lineupGrid(u) {
  if (!u.lineup || !u.lineup.length) return '';
  return `<div class="lg">${['LW', 'C', 'RW', 'LD', 'G', 'RD'].map((p) => {
    const x = u.lineup.find((l) => l.pos === p);
    return `<div class="lt ${p}${x && x.me ? ' me' : ''}"><b${x ? ` title="${esc(x.name)}"` : ''}>${x ? esc(sn(x.name)) : '&mdash;'}</b></div>`;
  }).join('')}</div>`;
}
function nightCard(u) {
  const dt = `${u.dow.toUpperCase()} ${u.mon.toUpperCase()} ${u.day}`;
  const pub = u.status === 'published';
  const lu = pub ? (u.pos ? `<div class="lu yes">YOU'RE IN THE LINEUP &middot; ${esc(POS[u.pos] || u.pos)}</div>` : `<div class="lu no">LINEUP PUBLISHED &middot; YOU'RE NOT IN</div>`) : '<div class="lu open">AVAILABILITY OPEN</div>';
  return `${wkTab(u, dt)}<div class="in nt"><div class="strip"><span></span><span>${u.status === 'published' && u.pos ? `<span class="you">YOU &middot; ${esc(POS[u.pos] || u.pos)}</span>` : ''}${u.phase === 'playoffs' ? 'PLAYOFFS' : 'COMING UP'}</span></div>
    <div class="nb"><div class="nday">${LONG[u.dow].toUpperCase()} &mdash; ${MONTHS[u.mon]} ${ord(u.day)}</div><div class="nk">${esc(wk(u.weekLabel)).toUpperCase()}</div><div class="vs">${u.opp ? 'vs ' + esc(u.opp) : 'Opponent TBD'}</div>
    <div class="hrs">${u.hours.map((x, i) => (pub ? `<i class="st">${esc(x.h)}</i>` : `<button data-i="${i}" class="${x.out ? 'off' : ''}">${esc(x.h)}</button>`)).join('')}</div>${lu}
    ${lineupGrid(u)}
    <div class="av" data-nid="${u.nightId}">${pub
      ? ['yes', 'game', 'no'].map((c) => `<button data-c="${c}" class="${isOnC(u, c) ? 'on' : ''}">${CFL[c]}</button>`).join('')
      : ['in', 'out', 'maybe'].map((a) => `<button data-a="${a}" class="${isOn(u, a) ? 'on' : ''}">${avLabel(u, a)}</button>`).join('')}</div></div></div>`;
}
const LONG = { Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday' };
const MONTHS = { Jan: 'JANUARY', Feb: 'FEBRUARY', Mar: 'MARCH', Apr: 'APRIL', May: 'MAY', Jun: 'JUNE', Jul: 'JULY', Aug: 'AUGUST', Sep: 'SEPTEMBER', Oct: 'OCTOBER', Nov: 'NOVEMBER', Dec: 'DECEMBER' };
const ord = (n) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
function myLines() {
  const m = D.my || {}, o = [];
  if (m.goalie) { const g = m.goalie; o.push(`<b>G</b>${g.gp} GP &middot; ${g.w}-${g.l} &middot; SV% ${g.sa ? (g.sv / g.sa).toFixed(3).replace(/^0/, '') : '-'} &middot; GAA ${g.gaa ?? '-'}`); }
  if (m.skater) { const k = m.skater; o.push(`<b>Skater</b>${k.gp} GP &middot; ${k.g} G &middot; ${k.a} A &middot; ${k.g + k.a} P &middot; ${k.pm > 0 ? '+' : ''}${k.pm}`); }
  return o.map((x) => `<div class="ml">${x}</div>`).join('') || '<div class="ml">No league games yet</div>';
}
// the league's own logo, never its division's (elvis, Dec 28): ITHL for ITHL NA Sweat, LMS for LMS NHL. LG has
// only its divisions' logos, so none there; EHL's 3s and 6s both wear the league's.
const leagueMark = (x) => (x ? x.groupLogo ?? (x.group === 'LG' ? null : x.leagueLogo) : null);
function seasonCard() {
  const ups = D.upcoming || [], t = D.team || {}, lk = D.look || { c: ICE, img: D.logo };
  const mark = leagueMark(IDX.seasons.find((x) => x.seasonId === D.season)), said = String(D.seasonLabel).startsWith(D.league);
  const chips = IDX.seasons.filter((x) => x.league === D.league).map((x) => `<button class="ss${x.seasonId === D.season ? ' on' : ''}" data-sid="${x.seasonId}">${esc(x.label)}</button>`).join('');
  let al = '';
  if (D.active) {
    for (const u of ups.filter((x) => x.status === 'published' && x.pos)) {
      al += `<div class="al pl"><div><b>You're playing ${LONG[u.dow]} ${u.mon} ${ord(u.day)} at ${esc((u.playing && u.playing.length ? u.playing : u.hours.map((x) => x.h)).join(' / '))}</b><span>${esc(POS[u.pos] || u.pos)}${u.opp ? ' vs ' + esc(u.opp) : ''}</span></div><button data-go="${u.nightId}">View</button></div>`;
    }
    // the notifications are what tells him about a lineup or an availability to give (elvis, Nov 21)
    if (D.managed !== false && D.notify && !D.notify.on) {
      al += `<div class="al todo"><div><b>Notifications are off</b><span>${D.notify.subscribed ? 'Availability and lineup are switched off.' : "You won't be told when you are in a lineup or when to answer."}</span></div><a class="alb" href="/?notify=1"${OUT}>Turn on</a></div>`;
    }
    if (D.managed === false) al += `<div class="al nm2"><div class="nm">${NOT_MANAGED}</div></div>`;
    const un = ups.filter((x) => x.answer == null);
    if (un.length) al += `<div class="al todo"><div><b>Enter your availability</b><span>${un.length} night${un.length > 1 ? 's' : ''} still need${un.length > 1 ? '' : 's'} your answer</span></div><button data-go="${un[0].nightId}">Set it now</button></div>`;
    else if (ups.length) al += `<div class="al ok"><div><b>Availability set</b><span>${ups.length} night${ups.length > 1 ? 's' : ''} answered</span></div><button data-go="${ups[0].nightId}">Review</button></div>`;
  }
  // Playbook (Beta, Dec 24): the team's plays, drawn and animated on /playbook/ -- one playbook per team.
  // The Activity opens it over itself (app.js)
  const pb = D.club ? `<a class="mg" href="/playbook/?club=${encodeURIComponent(D.club)}&amp;team=${encodeURIComponent(D.clubName || '')}"${HOST ? ' data-playbook' : ''}>Playbook (Beta)</a>` : '';
  return `<span class="tab">SEASON</span><div class="in sn" style="--tc:rgb(${lk.c})${lk.img ? `;--tl:url('${lk.img}')` : ''}"><div class="sschips">${chips}${pb}${D.manage && !HOST ? `<a class="mg" href="${esc(D.manage)}" target="_blank" rel="noopener">Manage &#8599;</a>` : ''}</div>
    <div class="hero"><i class="hbg"></i><div class="hl">${lk.img ? `<img src="${esc(lk.img)}" alt="">` : `<b>${esc(init(D.clubName))}</b>`}</div>
      <div class="hw"><div class="hk">${mark ? `<img src="${esc(mark)}" alt="">` : ''}<span>${said ? '' : `${esc(D.league)} &middot; `}${esc(D.seasonLabel)}</span></div><div class="hn${String(D.clubName).length > 18 ? ' long' : ''}">${esc(D.clubName)}</div>
        <div class="hr">${t.w}-${t.l}-${t.otl}</div><div class="hg">${D.games.length} GP &middot; GF ${t.gf} &middot; GA ${t.ga}</div></div></div>
    <div class="mine"><div class="mh">YOUR SEASON</div>${myLines()}</div>
    <div class="als">${al}</div></div>`;
}
function refreshSeason() { if (els[0]) els[0].innerHTML = seasonCard() + backCard(items[0]); }
// a team our bot does not manage: the imported calendar only, nothing to answer
// (elvis, Nov 21) the bot's name on a line of its own, with its logo
const NOT_MANAGED = `Availability and lineup are not managed by<span class="ett"><img src="${HOST ? 'logo-64.png' : '/assets/logo-64.png'}" alt="">Elvi's Team Tracker</span>for this team. You may want to contact your team to use it.`;
function calNightCard(n) {
  const dt = `${n.dow.toUpperCase()} ${n.mon.toUpperCase()} ${n.day}`;
  return `${wkTab(n, dt)}<div class="in dv"><div class="d2">${n.games.length} GAME${n.games.length > 1 ? 'S' : ''} SCHEDULED</div>
    <div class="gms">${n.games.map((g) => `<i class="cl">${esc(g.time || 'TBD')}</i>`).join('')}</div></div>`;
}
function calCard(c) {
  const dt = `${c.dow.toUpperCase()} ${c.mon.toUpperCase()} ${c.day}`;
  return `<div class="in nt"><div class="strip"><span><b>${dt}</b>${c.time ? ` &middot; ${esc(c.time)}` : ''}</span><span>${c.phase === 'playoffs' ? 'PLAYOFFS' : c.week ? `WEEK ${c.week}` : 'COMING UP'}</span></div>
    <div class="nb"><div class="nk">${esc(D.league).toUpperCase()}</div><div class="vs">${c.home ? 'vs' : '@'} ${esc(c.opp)}</div>
      <div class="hrs"><i class="st">${esc(c.time || 'Time to be set')}</i></div><div class="lu no">SCHEDULED</div>
      <div class="nm">${NOT_MANAGED}</div></div></div>`;
}
function phaseCard(ph) {
  const gs = D.games.filter((g) => g.phase === ph);
  const w = gs.filter((g) => g.res === 'W').length, ot = gs.filter((g) => g.res === 'OTL').length;
  const nights = new Set(gs.map((g) => g.night)).size;
  const po = ph === 'playoffs';
  const ss = '';
  return `<span class="tab" style="${po ? 'background:#3a2a12;border-color:#9a6a22;color:#ffd48a' : ''}">${po ? 'PLAYOFFS' : 'SEASON'}</span><div class="in dv ph">${ss}<div class="d2">${esc(D.seasonLabel).toUpperCase()}</div>
    <div class="big">${po ? 'PLAYOFFS' : 'REGULAR SEASON'}</div>
    <div class="r2">${gs.length ? `${w}-${gs.length - w - ot}${ot ? '-' + ot : ''}` : ''}</div><div class="d2">${gs.length ? `${gs.length} GAMES &middot; ${nights} NIGHTS` : esc(wk(((D.upcoming || []).find((x) => x.phase === ph) || {}).weekLabel)).toUpperCase()}</div></div>`;
}
function backCard(it) {
  let l, r, big = '', sub = '';
  if (it.kind === 'game') {
    const g = it.g;
    l = `${g.me ? '&#9733; ' : ''}${g.dow.toUpperCase()} ${g.mon.toUpperCase()} ${g.day}${g.time ? ` &middot; ${esc(g.time)}` : ''}`; r = g.forfeit ? `FORFEIT ${g.res}` : `${g.gf}-${g.ga} ${g.res}`;
    big = `${g.dow.toUpperCase()} ${g.mon.toUpperCase()} ${g.day}`; sub = `${g.time ? `${esc(g.time)} &middot; ` : ''}vs ${esc(g.opp)}`;
  } else if (it.kind === 'div') {
    const n = it.n, w = n.games.filter((x) => x.res === 'W').length;
    l = `${n.dow.toUpperCase()} ${n.mon.toUpperCase()} ${n.day}`; r = `${w}-${n.games.length - w}`;
    big = l; sub = `${n.games.length} game${n.games.length > 1 ? 's' : ''}`;
  } else if (it.kind === 'calnight') {
    const n = it.n;
    l = `${n.dow.toUpperCase()} ${n.mon.toUpperCase()} ${n.day}`; r = `${n.games.length} SCHEDULED`; big = l; sub = n.games.map((g) => g.time).join(' \u00b7 ');
  } else if (it.kind === 'cal') {
    const c = it.c;
    l = `${c.dow.toUpperCase()} ${c.mon.toUpperCase()} ${c.day}${c.time ? ` \u00b7 ${esc(c.time)}` : ''}`; r = 'SCHEDULED'; big = `${c.dow.toUpperCase()} ${c.mon.toUpperCase()} ${c.day}`; sub = `vs ${esc(c.opp)}`;
  } else if (it.kind === 'season') {
    l = 'SEASON'; r = esc(D.seasonLabel).toUpperCase(); big = esc(D.clubName);
  } else if (it.kind === 'night') {
    const u = it.u;
    l = `${u.dow.toUpperCase()} ${u.mon.toUpperCase()} ${u.day}`; r = u.status === 'published' ? ({ yes: 'IN + WARMUPS', game: 'GAME TIME', no: "CAN'T" }[u.confirm] || 'CONFIRM?') : ({ in: 'IN', out: 'OUT', maybe: 'MAYBE' }[u.answer] || 'NO ANSWER');
    big = l; sub = u.hours.map((x) => x.h).join(' · ');
  } else {
    l = it.ph === 'playoffs' ? 'PLAYOFFS' : 'REGULAR SEASON'; r = esc(D.seasonLabel).toUpperCase(); big = l;
  }
  return `<div class="back"><div class="bs"><b>${l}</b><span>${r}</span></div><div class="bb"><div class="bt">${big}</div><div class="bu">${sub}</div></div></div>`;
}
function renderItem(it) {
  if (it.kind === 'calnight') return calNightCard(it.n);
  if (it.kind === 'cal') return calCard(it.c);
  return it.kind === 'game' ? gameCard(it.g, BOX[it.g.matchId]) : it.kind === 'div' ? divCard(it.n) : it.kind === 'night' ? nightCard(it.u) : it.kind === 'season' ? seasonCard() : phaseCard(it.ph);
}
// the box scores: /game/{id}, two at a time, the cards nearest the active one first (the Manage page's way)
const BOXQ = []; let boxBusy = 0;
function wantBox(mid) { if (BOX[mid] !== undefined || BOXQ.includes(mid)) return; BOXQ.push(mid); pumpBox(); }
function pumpBox() {
  while (boxBusy < 2 && BOXQ.length) {
    const mid = BOXQ.shift(); boxBusy++; BOX[mid] = 'loading';
    get(`/game/${mid}`).then((b) => { BOX[mid] = b; }).catch(() => { BOX[mid] = { error: true }; })
      .finally(() => { boxBusy--; refreshGame(mid); pumpBox(); });
  }
}
function refreshGame(mid) {
  const i = items.findIndex((it) => it.kind === 'game' && String(it.g.matchId) === String(mid));
  if (i >= 0 && els[i]) { els[i].innerHTML = renderItem(items[i]) + backCard(items[i]); els[i]._stale = false; if (els[i]._on) fitSheets(els[i]); else els[i]._fit = true; }
}
// Only the cards near the active one are in the page (Dec 8: the deck laid out a whole season, each card three
// 3D layers, and paint restyled all of them every frame -- laggy, then the phone's WebView ran out of memory and
// the app crashed). The rest wait under display:none, measured (fitSheets) and redrawn when they come in.
// Two cards of margin past where a card stops showing (3.4 behind, 6 ahead): they sit in the page at opacity 0,
// already painted, so a quick flick on a phone does not wait for the GPU to draw the card it brings in.
const SHOW_BEHIND = 5.5, SHOW_AHEAD = 8;
function showCard(e, i) {
  if (e._stale) { e.innerHTML = renderItem(items[i]) + backCard(items[i]); e._stale = false; e._fit = true; }
  if (!e._on) { e.style.display = ''; e._on = true; }
  if (e._fit) { e._fit = false; fitSheets(e); }
}
function hideCard(e) { if (e._on) { e.style.display = 'none'; e._on = false; } }
// only the cards around the active one (a season is 60 games: never all of them), that one first; the cards
// a jump only went past are not asked for any more
function queueBoxes() {
  const c = cur();
  BOXQ.length = 0;
  for (const i of [c, c + 1, c - 1, c + 2, c - 2, c + 3]) {
    if (items[i] && items[i].kind === 'game' && !items[i].g.forfeit) wantBox(items[i].g.matchId);
  }
}
// the app and a small phone: the whole page must fit (cards, Today, Earlier / Later), so the deck is scaled down
function fit() {
  const g = R.querySelector('.mlg'); if (!g) return;
  const top = $('sc').getBoundingClientRect().top + scrollY;
  const under = R.querySelector('.mlg .mlnav').offsetHeight + $('pos').offsetHeight + 4;
  const tabs = document.querySelector('.app-tabs');
  const room = innerHeight - top - under - (tabs ? tabs.getBoundingClientRect().height + 2 : 12);
  // Text no smaller than 85% of its design size (elvis, Nov 21: smaller than My clubs): when the room is short
  // the CARD gets shorter instead (its box score scrolls inside), the scale stays at 85%.
  let s = room / 692, ch = 570;
  if (s < 0.85) { s = 0.85; ch = Math.max(380, Math.floor(room / s - 122)); }
  g.style.setProperty('--s', Math.min(1, s).toFixed(3));
  g.style.setProperty('--ch', ch + 'px');
}
// the header can still grow after the first draw (the css arrives after this file, a league note wraps):
// fit again whenever it changes, and keep the scroll track the deck's height
const hidden = () => !$('sc')?.clientWidth;      // the Activity is on another tab
function refit() {
  if (hidden()) return;
  fit();
  $('track').style.height = (Math.max(0, items.length - 1) * STEP() + $('sc').clientHeight) + 'px';
  if (els.length) paint();
}
new ResizeObserver(() => refit()).observe(R.querySelector('.mlg .top'));
addEventListener('load', refit);
function build() {
  fit();
  const nights = [];
  for (const g of D.games) {
    let n = nights[nights.length - 1];
    if (!n || n.night !== g.night) { n = { night: g.night, dow: g.dow, mon: g.mon, day: g.day, phase: g.phase, games: [] }; nights.push(n); }
    n.games.push(g);
  }
  items = [{ kind: 'season' }]; let ph = 'regular'; let lastWeek = null;
  const mark = (o, key, text) => { o.wkStart = key !== lastWeek; o.wkText = text; lastWeek = key; };
  for (const n of nights) {
    if (n.phase !== ph) { ph = n.phase; items.push({ kind: 'phase', ph }); }
    mark(n, 'w' + n.games[0].week, n.games[0].week ? `WEEK ${n.games[0].week}` : 'WEEK');
    items.push({ kind: 'div', n });
    for (const g of n.games) items.push({ kind: 'game', g });
  }
  for (const u of (D.upcoming || [])) {
    if (u.phase !== ph) { ph = u.phase; items.push({ kind: 'phase', ph }); }
    mark(u, 'l' + u.weekLabel, weekOfLabel(u.weekLabel));
    items.push({ kind: 'night', u });
  }
  let cn = null;
  for (const c of (D.calendar || [])) {
    if (c.phase !== ph) { ph = c.phase; items.push({ kind: 'phase', ph }); }
    if (!cn || cn.night !== c.night) { cn = { night: c.night, dow: c.dow, mon: c.mon, day: c.day, games: [] }; mark(cn, 'w' + c.week, c.week ? `WEEK ${c.week}` : 'WEEK'); items.push({ kind: 'calnight', n: cn }); }
    cn.games.push(c);
    items.push({ kind: 'cal', c });
  }
  const deck = $('deck'); deck.innerHTML = '';
  els = items.map((it) => {
    const e = document.createElement('div');
    e.className = 'it ' + (it.kind === 'game' ? it.g.res : it.kind === 'night' ? (it.u.status === 'published' && it.u.pos ? 'IN' : 'UP') : '');
    e.innerHTML = renderItem(it) + backCard(it);
    e.style.display = 'none'; e._on = false; e._fit = true;
    deck.appendChild(e); return e;
  });
  const sc = $('sc'), track = $('track');
  track.style.height = ((items.length - 1) * STEP() + sc.clientHeight) + 'px';
  sc.querySelectorAll('.snap').forEach((x) => x.remove());
  items.forEach((_, i) => { const x = document.createElement('div'); x.className = 'snap'; x.style.top = ((items.length - 1 - i) * STEP()) + 'px'; track.appendChild(x); });
  const w = D.games.filter((g) => g.res === 'W').length, ot = D.games.filter((g) => g.res === 'OTL').length;
  $('rec').innerHTML = `<b>${esc(D.clubName)}</b> &middot; ${w}-${D.games.length - w - ot}-${ot} &middot; ${D.games.length} games &middot; ${nights.length} nights${(D.upcoming || []).length + (D.calendar || []).length ? ` &middot; ${(D.upcoming || []).length + (D.calendar || []).length} coming` : ''}`;
}
R.addEventListener('click', (e) => {
  const b = e.target.closest('.tt button'); if (!b) return;
  const card = b.closest('.in'), body = card.querySelector('.body'), mid = body.dataset.mid;
  card.querySelectorAll('.tt button').forEach((x) => x.classList.toggle('on', x === b));
  const g = D.games.find((x) => String(x.matchId) === mid);
  body.innerHTML = sheet(g, BOX[mid], b.dataset.side);
  fitSheets(card);
});
function paint() {
  const sc = $('sc'), step = STEP();
  const p = Math.max(0, Math.min(items.length - 1, items.length - 1 - sc.scrollTop / step));
  els.forEach((e, i) => {
    const d = i - p;
    if (d < -SHOW_BEHIND || d > SHOW_AHEAD) { hideCard(e); return; }
    showCard(e, i);
    let tf, op = 1, z = 1000 - Math.round(Math.abs(d) * 10) + (d < 0 ? -2000 : 0);
    if (d >= 0) {
      const dd = Math.min(d, 6);
      tf = `translate3d(0,${-dd * 24}px,${-dd * 38}px) scale(${1 - dd * 0.035})`;
      op = d > 5 ? Math.max(0, 6 - d) : 1;
      e.style.transformOrigin = '50% 0%';
      e.classList.remove('fl');
    } else {
      const t = Math.min(1, -d), k = Math.max(0, -d - 1);
      tf = `translate3d(${k * 10}px,${k * 16}px,${Math.sin(t * Math.PI) * 70 - k * 3}px) rotateX(${-t * 180}deg)`;
      e.classList.toggle('fl', t > 0.5);
      e.classList.toggle('ld', t > 0.9);
      const sq = Math.max(0, Math.min(1, (t - 0.55) / 0.45));
      e.style.setProperty('--bf', 1);
      e.style.transformOrigin = '50% 100%';
      op = k > 2.4 ? 0 : 1;
      z = 3000 + Math.round(-d * -10);
    }
    e.style.transform = tf; e.style.opacity = op; e.style.zIndex = d < 0 ? 1100 - Math.round(-d * 10) : 1000 - Math.round(d * 10);
    // opacity 0, never visibility:hidden (that one is not painted, see SHOW_AHEAD); no clicks on what is not seen
    e.style.pointerEvents = op <= 0.01 ? 'none' : '';
  });
  const cur = Math.round(p), it = items[cur];
  queueBoxes();
  $('pos').textContent = it ? (it.kind === 'game' ? `${it.g.dow} ${it.g.mon} ${it.g.day} - ${it.g.res} ${it.g.gf}-${it.g.ga}` : it.kind === 'div' ? `${it.n.dow} ${it.n.mon} ${it.n.day}` : it.kind === 'night' ? `${it.u.dow} ${it.u.mon} ${it.u.day} - coming up` : it.kind === 'calnight' ? `${it.n.dow} ${it.n.mon} ${it.n.day} - scheduled` : it.kind === 'cal' ? `${it.c.dow} ${it.c.mon} ${it.c.day} - vs ${it.c.opp}` : it.kind === 'season' ? 'Season' : (it.ph === 'playoffs' ? 'Playoffs' : 'Regular season')) : '';
}
let tk = false;
$('sc').addEventListener('scroll', () => { if (!tk) { tk = true; requestAnimationFrame(() => { paint(); tk = false; }); } });
function go(i) { $('sc').scrollTo({ top: (items.length - 1 - Math.max(0, Math.min(items.length - 1, i))) * STEP(), behavior: 'smooth' }); }
const cur = () => Math.round(items.length - 1 - $('sc').scrollTop / STEP());
const itemDate = (it) => (it.kind === 'game' ? it.g.night : it.kind === 'div' ? it.n.night : it.kind === 'night' ? it.u.night : it.kind === 'calnight' ? it.n.night : it.kind === 'cal' ? it.c.night : null);
const todayIso = () => new URLSearchParams(location.search).get('today') || new Date().toLocaleDateString('en-CA');
// today's night, else the next one; when it is all behind us, the last night (elvis, Dec 26)
function todayIdx() {
  const t = todayIso(), days = items.map(itemDate), last = days.filter(Boolean).pop();
  return Math.max(0, days.findIndex((d) => d && (d >= t || d === last)));
}
// The weeks (elvis, Dec 26): a season is long to go through night by night. A game without a week number
// goes by its calendar week. Back goes to the start of the week we are in first, then to the one before.
function weekStarts() {
  const at = []; let was = null;
  items.forEach((it, i) => {
    const o = it.n || it.u, d = itemDate(it);
    if (!o || !d) return;
    const day = new Date(`${d}T12:00:00Z`);
    day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7);
    const key = /\d/.test(o.wkText || '') ? o.wkText : day.toISOString().slice(0, 10);
    if (key !== was) at.push(i);
    was = key;
  });
  return at;
}
// Clicks add up while the deck is still moving: they count from where it is going, not from where it is.
let aim = null, aimIdle;
$('sc').addEventListener('scroll', () => { if (aim == null) return; clearTimeout(aimIdle); aimIdle = setTimeout(() => { aim = null; }, 160); });
for (const type of ['pointerdown', 'wheel']) $('sc').addEventListener(type, () => { aim = null; }, { passive: true });
function jump(aNext) {
  aim = Math.max(0, Math.min(items.length - 1, aNext(aim ?? cur())));
  clearTimeout(aimIdle); aimIdle = setTimeout(() => { aim = null; }, 400);
  go(aim);
}
$('today').onclick = () => jump(todayIdx);
$('nextw').onclick = () => jump((from) => weekStarts().find((i) => i > from) ?? items.length - 1);
$('prevw').onclick = () => jump((from) => weekStarts().filter((i) => i < from).pop() ?? 0);
function syncNight(card, u) {
  card.querySelectorAll('.av button').forEach((x) => { x.classList.toggle('on', x.dataset.c ? isOnC(u, x.dataset.c) : isOn(u, x.dataset.a)); if (x.dataset.a) x.innerHTML = avLabel(u, x.dataset.a); });
  card.querySelectorAll('.hrs button').forEach((x, i) => x.classList.toggle('off', u.hours[i].out));
}
R.addEventListener('click', (e) => {
  const card = e.target.closest('.nt'); if (!card) return;
  const u = D.upcoming.find((x) => x.nightId === +card.querySelector('.av').dataset.nid);
  const b = e.target.closest('.av button'), h = e.target.closest('.hrs button');
  if (b) {
    if (b.dataset.c) u.confirm = b.dataset.c;
    else {
      const a = b.dataset.a;
      u.answer = a;
      if (a === 'in') u.hours.forEach((x) => { x.out = false; });
      if (a === 'out') u.hours.forEach((x) => { x.out = true; });
      if (a === 'maybe' && u.hours.every((x) => x.out)) u.hours.forEach((x) => { x.out = false; });
    }
  } else if (h) {
    const x = u.hours[+h.dataset.i]; x.out = !x.out;
    if (u.hours.every((y) => y.out)) u.answer = 'out'; else if (u.answer !== 'maybe') u.answer = 'in';
  } else return;
  syncNight(card, u); refreshSeason();
  save(u, b && b.dataset.c ? 'confirm' : 'answer');
  // every night needs his answer: after a button he is taken to the next night still waiting for one
  if (b && !b.dataset.c) advanceFrom(u);
});
// what he taps is saved at once (a burst of hour taps = one save, the last picture)
const saving = new Map();
function save(u, what) {
  clearTimeout(saving.get(u.nightId + what));
  saving.set(u.nightId + what, setTimeout(async () => {
    try {
      if (what === 'confirm') await post('/me/league/confirm', { nightId: u.nightId, answer: u.confirm });
      else await post('/me/league/answer', { nightId: u.nightId, answer: u.answer, out: u.hours.map((x) => !!x.out) });
    } catch (e) {
      toast(e.status === 403 ? 'You answer for this team in Discord first.' : 'Not saved. Try again in a moment.');
    }
  }, 350));
}
// auto-advance (Nov 21, elvis): a short beat, then the next night with no answer; none left = he is done
function advanceFrom(u) {
  setTimeout(() => {
    const here = items.findIndex((it) => it.kind === 'night' && it.u.nightId === u.nightId);
    const needs = (it) => it.kind === 'night' && it.u.status !== 'published' && it.u.answer == null;
    let i = items.findIndex((it, k) => k > here && needs(it));
    if (i < 0) i = items.findIndex(needs);
    if (i >= 0) go(i); else toast('All your availability is in. Thanks!');
  }, 900);
}
R.addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]'); if (!b) return;
  const i = items.findIndex((it) => it.kind === 'night' && it.u.nightId === +b.dataset.go);
  if (i >= 0) go(i);
});
// The mouse wheel (elvis, Nov 21): wheel DOWN drops the cards, like a finger pulling down on the phone. The
// native wheel would go the other way now that the deck reads the scroll reversed, so the wheel steps the
// deck itself, one card per notch (a trackpad's small deltas add up), the box score's sideways scroll untouched.
let wheelAcc = 0, wheelLock = 0, wheelTarget = null, wheelIdle;
$('sc').addEventListener('wheel', (e) => {
  if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
  e.preventDefault();
  wheelAcc += e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
  clearTimeout(wheelIdle);
  wheelIdle = setTimeout(() => { wheelTarget = null; wheelAcc = 0; }, 450);
  const now = Date.now();
  if (now < wheelLock || Math.abs(wheelAcc) < 40) return;
  wheelTarget = Math.max(0, Math.min(items.length - 1, (wheelTarget ?? cur()) + (wheelAcc > 0 ? 1 : -1)));
  wheelAcc = 0;
  wheelLock = now + 220;
  go(wheelTarget);
}, { passive: false });
$('prev').onclick = () => jump((from) => from - 1); $('next').onclick = () => jump((from) => from + 1);
addEventListener('keydown', (e) => { if (hidden()) return; if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { go(cur() + 1); e.preventDefault(); } if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { go(cur() - 1); e.preventDefault(); } });
// A resize no longer rebuilds the deck (every card, every box score measured: seconds on a phone, and the phone
// fires resizes for its bars and keyboard). A new width redraws the cards as they come in (fitSheets drops
// columns for good); a new height only refits.
let lastW = innerWidth;
addEventListener('resize', () => {
  if (innerWidth !== lastW) { lastW = innerWidth; els.forEach((e) => { e._stale = true; }); els.forEach((e) => { if (e._on) { e._on = false; e.style.display = 'none'; } }); }
  refit();
});
let IDX = null, curSeason = null;
function leaguesOf() {
  const m = new Map();
  for (const x of IDX.seasons) if (!m.has(x.league)) m.set(x.league, x);
  return [...m.values()];
}
// ITHL's sub-leagues (Dec 25: ITHL NA Sweat, ITHL NA Rammer) work the same way.
// So do LMS NHL and LMS AHL, EHL 3s and 6s, AGL and its CL, QL, FL. The LG leagues (LG AHL, LG CHL, LG NHL...) share one pill with a sub-menu (elvis, Nov 21), but only when he
// plays in more than one of them: with a single LG league its own pill is enough.
const famOf = (x) => x.group ?? /^(LG|LMS|EHL|AGL)\b/.exec(x.league)?.[1] ?? null;
// the pill's short name (ITHL NA -> ITHL): five pills and their logos must fit one row of a phone
const leagueLabel = (n) => String(n).replace(/ NA\b/, '');
let famOpen = null;
function pillGroups() {
  const all = leaguesOf(), out = [];
  for (const x of all) {
    const f = famOf(x), items = f ? all.filter((y) => famOf(y) === f) : [];
    if (items.length < 2) out.push({ x });
    else if (items[0] === x) {
      out.push({ fam: f, logo: items.find((y) => y.groupLogo)?.groupLogo ?? x.leagueLogo, items: [...items].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)) });
    }
  }
  return out;
}
const lgImg = (x) => (x.leagueLogo ? `<img class="lgl" src="${esc(x.leagueLogo)}" alt="">` : '');
function renderPicker() {
  // in a team's Manage there is one team: its league needs no pill, unless it plays in several
  if (HOST) { $('chips').hidden = leaguesOf().length < 2; refit(); }
  const sel = IDX.seasons.find((x) => x.seasonId === curSeason);
  const pill = (x, sub) => `<button class="chip${x.league === sel.league ? ' on' : ''}" data-sid="${x.seasonId}">${lgImg(x)}${esc(sub && x.shortName ? x.shortName : leagueLabel(x.league))}</button>`;
  const groups = pillGroups();
  // one sub-menu at a time: the family opened by hand, else the season's own
  const inFam = (g) => g.items.some((x) => x.league === sel.league);
  const fam = groups.find((g) => g.fam && g.fam === famOpen) ?? groups.find((g) => g.fam && inFam(g));
  $('chips').innerHTML = `<div class="pk">${groups.map((g) => (g.fam
      ? `<button class="chip fam${inFam(g) ? ' on' : ''}" data-fam="${g.fam}">${lgImg({ leagueLogo: g.logo })}${esc(leagueLabel(g.fam))} <span class="caret">&#9662;</span></button>`
      : pill(g.x, false))).join('')}</div>`
    + (fam ? `<div class="pk sub">${fam.items.map((x) => pill(x, true)).join('')}</div>` : '')
    + (sel.otherTeams.length ? `<div class="alt">Also played for ${sel.otherTeams.map((t) => esc(t.name)).join(', ')} this season &mdash; see My teams</div>` : '');
}
// the line under the pills shows only while they slide
let slideT;
R.addEventListener('scroll', (e) => {
  const c = e.target && e.target.classList;
  const pk = c && (c.contains('pk') || c.contains('body')) ? e.target : null;
  if (!pk) return;
  pk.classList.add('sliding'); clearTimeout(slideT); slideT = setTimeout(() => pk.classList.remove('sliding'), 700);
}, true);
R.addEventListener('click', (e) => {
  const f = e.target.closest('.chip[data-fam]'); if (!f) return;
  famOpen = famOpen === f.dataset.fam ? null : f.dataset.fam; renderPicker();
});
// The tab answers the click at once and the deck dims until its season is there. Several clicks: the last
// one wins, whatever order the answers come back in. A season that would not load gives the tab back.
// A league seen in the last five minutes comes back at once: his answers are already in what we kept.
let picks = 0;
// Back on the Activity's tab: he may have posted a week or a lineup meanwhile. The deck stays on its card.
if (HOST) {
  HOST.shown = async () => {
    refit();
    const sid = curSeason, my = picks;
    if (!D || D.season !== sid) return;
    KEPT.clear();
    const next = await season(sid);
    if (my !== picks || JSON.stringify(next) === JSON.stringify(D)) return;
    const id = (it) => `${it.kind} ${it.g?.matchId ?? it.g?.ts ?? it.u?.nightId ?? it.c?.gameId ?? it.n?.night ?? it.ph}`;
    const was = items[cur()] && id(items[cur()]);
    D = next;
    renderPicker(); build();
    $('sc').scrollTop = (items.length - 1 - Math.max(0, items.findIndex((it) => id(it) === was))) * STEP();
    paint();
  };
}
const KEPT = new Map(), KEEP_MS = 5 * 60 * 1000;
async function season(sid) {
  const k = KEPT.get(sid);
  if (k && Date.now() - k.at < KEEP_MS) return k.data;
  const data = await get(`/me/league?season=${sid}`);
  data.look = await lookOf(data.logo);
  KEPT.set(sid, { at: Date.now(), data });
  return data;
}
async function pick(sid, front, focusNight) {
  const my = ++picks, deck = $('track');
  const was = D ? D.season : null;
  curSeason = sid;
  BOXQ.length = 0;
  renderPicker();
  deck.classList.add('busy');
  let next;
  try { next = await season(sid); } catch (e) {
    if (my !== picks) return;
    deck.classList.remove('busy');
    if (was == null) throw e;
    curSeason = was; renderPicker(); toast('Could not load that league. Try again.');
    return;
  }
  if (my !== picks) return;
  deck.classList.remove('busy');
  D = next;
  renderPicker(); R.querySelector('.chip.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); build();
  const sc = $('sc'); sc.style.scrollSnapType = 'none';
  const at = focusNight ? items.findIndex((it) => it.kind === 'night' && it.u.nightId === focusNight) : -1;
  sc.scrollTop = (items.length - 1 - (at >= 0 ? at : (front || !D.active) ? 0 : todayIdx())) * STEP();
  paint();
  queueBoxes();
  requestAnimationFrame(() => { sc.style.scrollSnapType = 'y mandatory'; });
}
R.addEventListener('click', (e) => {
  const b = e.target.closest('.chip[data-sid], .ss[data-sid]'); if (!b) return;
  // the pill already on (or this season's own pill): back to the front page of the deck (elvis, Nov 21)
  if (b.classList.contains('on') || +b.dataset.sid === curSeason) { go(items.length ? 0 : 0); return; }
  const target = IDX.seasons.find((x) => x.seasonId === +b.dataset.sid);
  if (target && famOf(target) !== famOpen) famOpen = null;
  pick(+b.dataset.sid, true);
});
// a notification's link: ?night=<id> opens the season of that night's league, on that night
const wantNight = new URLSearchParams(location.search).get('night');
get('/me/leagues' + (wantNight && /^\d{1,12}$/.test(wantNight) ? `?night=${wantNight}` : '')).then((ix) => {
  IDX = ix;
  if (!IDX.seasons.length) { $('rec').textContent = HOST ? 'No league games with this team yet.' : 'No league games yet this era.'; R.querySelector('.mlnav').style.display = 'none'; return; }
  // a load lands on the front page of the deck (elvis, Nov 21); a notification's link lands on its night
  return ix.focus ? pick(ix.focus, true, ix.focusNight) : pick(IDX.seasons[0].seasonId, true);
}).catch(() => { $('rec').textContent = 'Could not load your leagues. Try again in a minute.'; });
