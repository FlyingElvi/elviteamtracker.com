// The stream overlay's score ticker (Nov 17, elvis) -- see scores.html.
//
// /stream/scores every 2 minutes; the reel holds the games twice (or more,
// to fill the bar) and slides left by one set, then jumps back: a seamless
// loop. A new list is swapped in at the jump, never mid-screen.

const params = new URLSearchParams(location.search);
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
const API = (LOCAL && params.get('api')) || 'https://api.elviteamtracker.com';
const SPEED = Math.max(5, Number(params.get('speed')) || 70); // px per second
const REFRESH_MS = 20 * 1000; // 20 s: a finished game is announced within ~half a minute

// ?c=<code> : a ticker built on the web (ticker.html) -- its discord, clubs and
// leagues live on the server. No code = the Furballs' original ticker.
const CODE = (params.get('c') || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16);

const reel = document.getElementById('reel');
const view = reel.parentElement;
// ?fs=<px> : text size (default 19) ; the other sizes scale with it.
const FS = Number(params.get('fs'));
if (FS >= 8 && FS <= 60) document.documentElement.style.setProperty('--k', String(FS / 19));
// ?bg=transparent = no backdrop ; ?bg=true = the dark backdrop (the default) ;
// ?bg=<hex, e.g. 0a1428> = a backdrop of that colour.
const BG = params.get('bg');
if (BG === 'transparent') document.body.classList.add('clear');
else if (/^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(BG || '')) document.body.style.background = '#' + BG;

const esc = (s) => String(s ?? '').replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function when(aTs) {
  const d = new Date(aTs * 1000);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return Date.now() - d.getTime() < 20 * 3600 * 1000
    ? time : `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
}

async function load() {
  try {
    const r = await fetch(`${API}/stream/scores${CODE ? `?c=${CODE}` : ''}`,
      { cache: 'no-cache', signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } catch (anErr) {
    console.warn('stream scores:', anErr);
    return null;
  }
}

// One club: its name, then its last games (up to 3, newest first).
const game = (g) => `<span class="g">${g.result ? `<span class="r ${g.result}">${g.result}</span>` : ''}`
  + `<span class="s">${g.gf}-${g.ga}</span><span class="opp">${esc(g.opp ?? '')}</span>`
  + `<span class="t">${when(g.ts)}</span></span>`;
// The ETT's remarks on a game (feats), right after its score.
const notes = (g) => (g.notes || []).map((n) =>
  `<span class="g note"><span class="elvi"><i></i></span><span class="txt">${esc(n)}</span></span>`).join('');
// A league's chip opens its group of clubs (clubs arrive grouped by league).
// When fewer than 3 games are live, last night's league results follow
// (c.prev), under a LAST NIGHT chip.
const item = (c, i, all) => ((c.prev && !all[i - 1]?.prev) ? '<span class="lg night">Last night</span>' : '')
  + ((c.league && (c.league !== all[i - 1]?.league || c.prev !== !!all[i - 1]?.prev))
    ? `<span class="lg">${esc(c.league)}</span>` : '')
  + `<span class="club${c.kind === 'primary' ? ' primary' : ''}">${esc(c.club)}</span>`
  + c.games.map((g) => game(g) + notes(g)).join('');

// The "around the league" block (Nov 25, elvis liked it): the day's finals of the
// other teams of the followed leagues, closing each loop of the reel, by league.
const aroundItem = (o) => `<span class="g"><span class="us">${esc(o.a)}</span>`
  + `<span class="s">${o.as}-${o.bs}</span><span class="opp">${esc(o.b)}</span>`
  + `<span class="t">${when(o.ts)}</span></span>`;
function around(aOthers) {
  const list = aOthers.slice(0, 14);
  if (!list.length) return '';
  const byLeague = new Map();
  for (const o of list) byLeague.set(o.league, [...(byLeague.get(o.league) ?? []), o]);
  return '<span class="lg night">Around the league</span>'
    + [...byLeague].map(([lg, rows]) => `<span class="lg">${esc(lg)}</span>${rows.map(aroundItem).join('')}`).join('');
}

// The league leaders (Dec 9, elvis): per league followed, its top 3 in points and its top 3
// goalies by save % (3 games min),
// closing the loop after "around the league".
const top3 = (aLabel, aRows) => (aRows?.length ? `<span class="g"><span class="vs">${aLabel}</span>`
  + aRows.map((p, i) => `${i ? '<span class="t">·</span>' : ''}<span class="us">${esc(p.name)}</span>`
    + `<span class="s">${p.v}</span>`).join('') + '</span>' : '');
const leaders = (aRows) => (aRows.length ? '<span class="lg night">League leaders</span>'
  + aRows.map((r) => `<span class="lg">${esc(r.league)}${r.playoffs ? ' playoffs' : ''}</span>`
    + `${top3('Top 3 PTS', r.pts)}${top3('Top 3 G · SV%', r.g)}`).join('')
  : '');

// The coming wave of league games (Nov 30, elvis): "8:00 PM · AGL · A vs B ...", or NOW PLAYING
// while it is on; a game leaves the list once EA has its final (the score takes over).
const clock = (aTs) => new Date(aTs * 1000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
// The streamer's own league game (Nov 30, elvis: "dans la liste de now playing, quand c mon
// matchup, le score partiel avec le time of game"): his matchup in the list carries the live
// score, refreshed in place at every load. live = {ours, theirs, us, them, period, clock}.
let live = null;
const teamKey = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const isMine = (g) => !!(live?.ours && live?.theirs)
  && [teamKey(g.a), teamKey(g.b)].sort().join('|') === [teamKey(live.ours), teamKey(live.theirs)].sort().join('|');
const mineScore = (g) => (teamKey(g.a) === teamKey(live.ours) ? `${live.us}-${live.them}` : `${live.them}-${live.us}`);
const mineAt = () => [live.period, live.clock].filter(Boolean).join(' ');
// A playoff series is one entry (Dec 9, elvis): {a, b, w, l, game}, a the team ahead.
// A series in one tag: not started (best of), tied, or led; the game to come.
const seriesTag = (g) => {
  if (g.game == null) return '';
  const state = !g.w && !g.l ? (g.bo ? `Best of ${g.bo}` : 'Series 0-0')
    : g.w === g.l ? `Series tied ${g.w}-${g.l}` : `Series ${g.w}-${g.l}`;
  const game = g.bo && g.game === g.bo && g.bo > 1 ? `Game ${g.game}` : `G${g.game}`;
  return `<span class="t">${state} · ${game}</span>`;
};
const upcoming = (aSlots) => aSlots.map((u) => `<span class="lg night">${u.now ? 'Now playing' : `Up next ${clock(u.at)}`}</span>`
  + `<span class="lg">${esc(u.league)}</span>`
  + u.games.map((g) => (isMine(g)
    ? `<span class="g mine" data-a="${esc(g.a)}"><span class="lv-tag">LIVE</span><span class="us">${esc(g.a)}</span>`
      + `<span class="s">${mineScore(g)}</span><span class="opp">${esc(g.b)}</span><span class="t">${esc(mineAt())}</span></span>`
    : `<span class="g"><span class="us">${esc(g.a)}</span><span class="vs">vs</span>`
      + `<span class="opp">${esc(g.b)}</span>${seriesTag(g)}</span>`)).join('')).join('');

// "Your live session" (Dec 21, elvis: "les resultats de la soiree et le match en cours"): opens
// the reel with the night's record, the game on now (its score moves in place at every load)
// and the finals, newest first. session = {record, games, current}, only while he is live.
const sessAt = (c) => [c.period, c.clock].filter(Boolean).join(' ');
const sessKey = (g) => `${g.ts}|${g.gf}|${g.ga}`;
function tonight(aSession, aClubs) {
  if (!aSession || (!aSession.current && !aSession.games.length)) return '';
  const { w, l, otl } = aSession.record;
  // the ETT's remarks come with the clubs' games: they follow the game here
  const said = new Map(aClubs.flatMap((c) => c.games.map((g) => [sessKey(g), g.notes])));
  let club = null;
  const named = (aName) => {
    if (!aName || aName === club) return '';
    club = aName;
    return `<span class="club primary">${esc(aName)}</span>`;
  };
  const cur = aSession.current;
  return `<span class="lg night">Tonight${aSession.games.length ? ` ${w}-${l}-${otl}` : ''}</span>`
    + (cur ? named(cur.club) + `<span class="g mine sess" data-id="${esc(cur.id)}"><span class="lv-tag">LIVE</span>`
      + `<span class="s">${cur.us}-${cur.them}</span><span class="opp">${esc(cur.opp ?? '')}</span>`
      + `<span class="t">${esc(sessAt(cur))}</span></span>` : '')
    + aSession.games.map((g) => named(g.club) + game(g) + notes({ notes: said.get(sessKey(g)) })).join('');
}
/** The clubs' games without those the session block already shows. */
function besides(aClubs, aSession) {
  if (!aSession?.games.length) return aClubs;
  const shown = new Set(aSession.games.map(sessKey));
  return aClubs.map((c) => ({ ...c, games: c.games.filter((g) => !shown.has(sessKey(g))) }))
    .filter((c) => c.games.length);
}
function refreshSession(aCurrent) {
  if (!aCurrent) return;
  for (const el of reel.querySelectorAll('.g.sess')) {
    if (el.dataset.id !== String(aCurrent.id)) continue; // another game: the reel's next turn
    el.querySelector('.s').textContent = `${aCurrent.us}-${aCurrent.them}`;
    el.querySelector('.t').textContent = sessAt(aCurrent);
  }
}

/** A new load's score and clock into the matchup already on the reel (every copy). */
function refreshMine() {
  if (!live) return;
  for (const el of reel.querySelectorAll('.g.mine:not(.sess)')) {
    el.querySelector('.s').textContent = mineScore({ a: el.dataset.a });
    el.querySelector('.t').textContent = mineAt();
  }
}

let games = null;
let pending = null;
let setWidth = 0;
let offset = 0;
let last = performance.now();

function build(aData) {
  games = aData;
  live = aData.live ?? null;
  const mine = tonight(aData.session, aData.clubs ?? []);
  const clubs = besides(aData.clubs ?? [], aData.session);
  const others = aData.others ?? [];
  const coming = aData.upcoming ?? [];
  offset = 0;
  if (!mine && !clubs.length && !others.length && !coming.length && !(aData.leaders ?? []).length) {
    reel.innerHTML = '<span class="empty">No recent games</span>';
    setWidth = 0;
    return;
  }
  const one = mine + upcoming(coming) + clubs.map(item).join('') + around(others) + leaders(aData.leaders ?? []);
  reel.innerHTML = one;
  setWidth = reel.scrollWidth;
  // One set plus enough copies to cover the bar while it slides.
  reel.innerHTML = one.repeat(1 + Math.ceil(view.clientWidth / setWidth));
}

function frame(aNow) {
  const dt = Math.min(0.1, (aNow - last) / 1000);
  last = aNow;
  if (setWidth > 0) {
    offset += SPEED * dt;
    if (offset >= setWidth) {
      offset -= setWidth;
      if (pending) { build(pending); pending = null; }
    }
    reel.style.transform = `translateX(${-offset}px)`;
  } else if (pending) {
    build(pending);
    pending = null;
  }
  requestAnimationFrame(frame);
}

await document.fonts.ready;
const first = await load();
build(first ?? {});
requestAnimationFrame(frame);

// SCORE ALERT (Nov 25, elvis): a game that has just finished takes over the bar
// for a few seconds. A game is "new" when it was not in an earlier load and
// finished in the last 20 minutes (a late link or a backfill never alerts).
// Our own games alert one by one; the OTHER teams of the leagues (j.others) come
// as "AROUND THE LEAGUE" passes -- up to 4 results a pass, 2 passes at most, then
// 3 minutes of quiet -- so a league night's cluster of finals never floods the bar.
// The first load only learns what is there. ?alert=test plays one of each.
const alertEl = document.getElementById('alert');
const seen = new Set();
const queue = [];
const pool = [];          // other-league results waiting for their pass
let lastPass = 0;
let showing = false;
const key = (c, g) => `${c.club}|${g.ts}`;
const okey = (o) => `o|${o.ts}|${o.a}|${o.b}`;
const flat = (aClubs) => aClubs.flatMap((c) => c.games.map((g) => ({ c, g })));
const fresh = (aTs) => Date.now() / 1000 - aTs < 20 * 60;

function learn(aJson, aAlert) {
  // The session's finals EA has posted alert too, unless a club's list carries them.
  const listed = new Set(flat(aJson.clubs ?? []).map(({ g }) => sessKey(g)));
  for (const g of aJson.session?.games ?? []) {
    const k = `s|${sessKey(g)}`;
    if (!g.ea || seen.has(k)) continue;
    seen.add(k);
    if (listed.has(sessKey(g))) continue;
    seen.add(`a|${sessKey(g)}`);
    if (aAlert && fresh(g.ts)) queue.push({ own: true, c: { club: g.club }, g });
  }
  for (const { c, g } of flat(aJson.clubs ?? [])) {
    const k = key(c, g);
    if (seen.has(k)) continue;
    seen.add(k);
    // already announced off the session, a load earlier
    if (seen.has(`a|${sessKey(g)}`)) continue;
    if (aAlert && !c.prev && fresh(g.ts)) queue.push({ own: true, c, g });
  }
  for (const o of aJson.others ?? []) {
    const k = okey(o);
    if (seen.has(k)) continue;
    seen.add(k);
    if (aAlert && fresh(o.ts)) pool.push(o);
  }
}

// Collect the pool into at most 2 passes of 4, once the quiet time is over.
function schedulePasses() {
  if (!pool.length || Date.now() - lastPass < 3 * 60 * 1000) return;
  pool.sort((x, y) => y.ts - x.ts);
  queue.push({ pass: pool.splice(0, 12), left: 2 });
  pool.length = 0;
  lastPass = Date.now();
}

const ownHtml = ({ c, g }) => {
  const win = g.result === 'W';
  return '<span class="al-tag">SCORE ALERT</span><span class="al-fin">FINAL</span>'
    + (c.league ? `<span class="lg">${esc(c.league)}</span>` : '')
    + `<span class="al-club">${esc(c.club)}</span>`
    + (g.result ? `<span class="r ${g.result}">${g.result}</span>` : '')
    + `<span class="al-sc">${g.gf}-${g.ga}</span>`
    + `<span class="al-opp">${win ? 'over' : 'vs'} ${esc(g.opp ?? '')}</span>`
    + (g.notes?.length ? `<span class="al-note">${esc(g.notes[0])}</span>` : '');
};
const resHtml = (o) => `<span class="al-res"><span class="lg">${esc(o.league)}</span>`
  + `<span class="al-w">${esc(o.a)}</span><span class="al-sc">${o.as}-${o.bs}</span>`
  + `<span class="al-opp">${esc(o.b)}</span></span>`;
// Puts as many results on the strip as fit (never a cut-off name); returns how many.
function fillPass(aList) {
  alertEl.innerHTML = '<span class="al-tag pass">AROUND THE LEAGUE</span>';
  let n = 0;
  for (const o of aList) {
    alertEl.insertAdjacentHTML('beforeend', resHtml(o));
    if (alertEl.scrollWidth > alertEl.clientWidth + 1 && n > 0) {
      alertEl.lastElementChild.remove();
      break;
    }
    n++;
  }
  return n;
}

async function playAlerts() {
  if (showing) return;
  showing = true;
  while (queue.length) {
    const item = queue.shift();
    alertEl.classList.toggle('pass', !item.own);
    if (item.own) {
      alertEl.innerHTML = ownHtml(item);
    } else {
      // What did not fit goes to a second pass (never more than 2 in all).
      const n = fillPass(item.pass);
      if (item.pass.length > n && item.left > 1) queue.unshift({ pass: item.pass.slice(n), left: item.left - 1 });
    }
    alertEl.classList.add('on');
    await new Promise((r) => setTimeout(r, item.own ? 10000 : 12000));
    alertEl.classList.remove('on');
    await new Promise((r) => setTimeout(r, 700));
  }
  showing = false;
}

learn(first ?? {}, false);
if (params.get('alert') === 'test') {
  const t = flat(first?.clubs ?? [])[0];
  if (t) queue.push({ own: true, ...t });
  if (first?.others?.length) queue.push({ pass: first.others.slice(0, 12), left: 2 });
  playAlerts();
}

setInterval(async () => {
  const next = await load();
  if (!next) return;
  // The same matchup: its score moves now; a new or ended one waits for the reel's turn.
  if (next.live && isMine({ a: next.live.ours, b: next.live.theirs })) {
    live = next.live;
    refreshMine();
  }
  refreshSession(next.session?.current);
  learn(next, true);
  schedulePasses();
  playAlerts();
  if (JSON.stringify(next) !== JSON.stringify(games)) pending = next;
}, REFRESH_MS);
