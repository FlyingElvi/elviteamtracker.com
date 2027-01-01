// The home page (Nov 4): three pages in one, by who is looking.
//   1. not signed in   -> what it is, Sign in with Discord, Add the bot
//   2. signed in, no gamertag linked -> the link form (and, for a gamertag we
//      never saw, the club finder)
//   3. linked          -> your card and your last games
// Any Discord account signs in: no server of the bot needed (web only players).

import { mountAuth, linkGamertag, searchClub, trackClub, loginUrl, ask, ACTIVITY, API_BASE as API }
  from '/leaderboards/auth.js?v=39';
import * as cardJs from '/playercards/card.js';
const { renderCard, FACES, PREMIUM_FACES, FACE_ORDER } = cardJs;
// Absent until the server's card.js has it (Nov 11): the emoji meanwhile.
const faceIcon = cardJs.faceIcon;

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
/** The lab's API rides every link on localhost (?api=). */
const apiQ = (aSep) => (LOCAL && params.get('api') ? `${aSep}api=${encodeURIComponent(params.get('api'))}` : '');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function show(aState) {
  for (const s of ['out', 'link', 'mine']) $(`st-${s}`).hidden = s !== aState;
  document.documentElement.classList.remove('signed');
}

$('signin').href = loginUrl('/');

/** The session, once /auth/me answers (see the bottom of this file). */
let me;

/** Your live card, asked at once with the slug this browser kept from its
 *  last visit -- before /auth/me, not after it (Nov 4, elvis). */
const early = (() => {
  try {
    const slug = JSON.parse(localStorage.getItem('ett-me') || 'null')?.me?.slug;
    if (!slug) return null;
    const card = fetch(`${API}/cards/${encodeURIComponent(slug)}?t=${Math.floor(Date.now() / 15000)}`,
      { signal: AbortSignal.timeout(30000) })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });
    card.catch(() => {});
    return { slug, card };
  } catch {
    return null;
  }
})();

// ── 2. link your gamertag ─────────────────────────────────────────────
function say(anId, aText, aBad) {
  const p = $(anId);
  p.textContent = aText;
  p.classList.toggle('bad', !!aBad);
}

function drawLink() {
  $('link-hi').textContent = `Hi ${me.name} — link your gamertag`;
  $('link-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const tag = $('link-tag').value.trim();
    if (!tag) return;
    const btn = e.submitter ?? $('link-form').querySelector('button');
    btn.disabled = true;
    say('link-msg', 'Linking…');
    try {
      const r = await linkGamertag(tag);
      say('link-msg', `✅ Linked to ${r.playerName}. Loading your card…`);
      // From the Cards page's "Link your gamertag and add my card here"
      // (Nov 13, elvis: one action): straight on to the consent box there.
      location.replace(params.get('then') === 'card'
        ? `/playercards/?consent=1${apiQ('&')}` : `/${apiQ('?')}`);
    } catch (anErr) {
      btn.disabled = false;
      if (anErr.status === 422 && anErr.body?.needClub) {
        say('link-msg', `${anErr.message} Check the spelling first — it has to match the game.`, true);
        $('club').hidden = false;
      } else if (anErr.status === 401) {
        say('link-msg', 'Your sign-in expired — sign in again.', true);
      } else {
        say('link-msg', anErr.message || 'Couldn\'t link right now — try again in a minute.', true);
      }
    }
  });

  $('club-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('club-name').value.trim();
    if (!name) return;
    const list = $('club-list');
    list.replaceChildren();
    say('club-msg', 'Searching EA…');
    let clubs;
    try {
      clubs = await searchClub(name);
    } catch (anErr) {
      say('club-msg', anErr.message || 'The search didn\'t work — try again in a minute.', true);
      return;
    }
    if (!clubs.length) {
      say('club-msg', `No club found starting with "${name}". Type the start of its name.`, true);
      return;
    }
    say('club-msg', clubs.length === 1 ? 'Is this your club?' : 'Pick your club:');
    for (const c of clubs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `${esc(c.name ?? `Club ${c.clubId}`)}${c.division ? `<small>Div ${esc(c.division)}</small>` : ''}`;
      b.addEventListener('click', async () => {
        for (const x of list.querySelectorAll('button')) x.disabled = true;
        say('club-msg', 'One moment…');
        try {
          const r = await trackClub(c.clubId, c.name);
          list.replaceChildren();
          const club = c.name ?? 'your club';
          say('club-msg', r.outcome === 'already'
            ? `We already follow ${club}: its newest games are being pulled from EA now. Give it a few minutes, then link your gamertag again.`
            : `Done — we follow ${club} now and are pulling its games from EA. Give it a few minutes, then link your gamertag again.`);
        } catch (anErr) {
          for (const x of list.querySelectorAll('button')) x.disabled = false;
          say('club-msg', anErr.message || 'Couldn\'t do that right now — try again in a minute.', true);
        }
      });
      list.append(b);
    }
  });
}

// ── 3. your card, your games ──────────────────────────────────────────
/** The app (Jan 1, 2027): the club and the Scout button on one line, in fewer words when the phone's text is large. */
function clubLine() {
  if (!document.documentElement.classList.contains('app') || document.querySelector('.home-line')) return;
  const club = $('me-club'), scout = $('me-scout'), line = document.createElement('div');
  line.className = 'home-line';
  club.replaceWith(line);
  line.append(club, scout);
  const fit = () => {
    line.classList.remove('tight');
    line.classList.toggle('tight', club.scrollWidth > club.clientWidth || line.scrollWidth > line.clientWidth);
  };
  new ResizeObserver(fit).observe(line);
  fit();
}

async function drawMine() {
  drawNudge();
  $('me-tag').textContent = me.gamertag;
  // the avatar already says who is signed in (Nov 23): the club alone, the Scout button on the right
  $('me-club').textContent = me.club?.name ?? '';
  $('me-scout').href = `/scout/${apiQ('?')}`;
  clubLine();
  $('log-all').href = `/myplayer/${apiQ('?')}`;

  // The ways on (My player, Leaderboards, Elvi Coins) live in the nav
  // since Nov 4 -- no second row of them here.
  drawGames();
  // Not on the web (Nov 13, elvis): you see your card anyway -- for your eyes
  // only, through /me/card -- and a banner nags you to publish it.
  if (!me.webCard) {
    $('pubnudge').href = `/playercards/?consent=1${apiQ('&')}`;
    $('pubnudge').hidden = false;
  }
  await drawCard(!me.webCard);
}

// ── the challenge nudge (Nov 13, elvis) ───────────────────────────────
// "On veut encourager le plus possible les gens a prendre des challenges":
// no challenge running = a banner over your name, whatever face is on show,
// on the site and in the app (the app opens here). One click draws it and
// turns the card to it. Gone as soon as one runs.

/** Shows the banner when no challenge runs; hides it on any doubt. */
async function drawNudge() {
  const b = $('nudge');
  // Dec 8 ("jumpy"): the banner shows from last visit's answer, before the
  // fetch -- it pushes the whole card down, so it must not pop in late.
  const KEY = 'ett.nudge';
  if (b.dataset.fromCache !== '1') {
    b.dataset.fromCache = '1';
    try { if (localStorage.getItem(KEY) === '1') b.hidden = false; } catch { /* private mode */ }
  }
  let show = false;
  try {
    const r = await fetch(`${API}/me/quest`, { credentials: 'include', cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const st = await r.json();
    show = !st.hasActive;
  } catch {
    show = false;
  }
  b.hidden = !show;
  try { localStorage.setItem(KEY, show ? '1' : '0'); } catch { /* private mode */ }
}

$('nudge').addEventListener('click', async () => {
  const b = $('nudge');
  if (b.disabled) return;
  b.disabled = true;
  $('nudge-go').textContent = 'Drawing your challenge…';
  try {
    const r = await fetch(`${API}/me/quest`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-ETT': '1' },
      body: JSON.stringify({ action: 'draw' }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    b.hidden = true;
    // The card turns to the one just drawn.
    if (view.p && view.faces.some((f) => f.id === 'quests')) {
      view.face = 'quests';
      await paint(true, true);
    }
  } catch (anErr) {
    $('nudge-go').textContent = `Couldn't draw one: ${anErr.message} — tap to try again`;
  } finally {
    b.disabled = false;
    // Drawn: the label is ready for the next time. Failed: the error stays.
    if (b.hidden) $('nudge-go').textContent = 'Get your next challenge →';
  }
});

// The app stays open for days: back on it after a game that finished the
// challenge, the banner has to be there.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && me && !$('st-mine').hidden) drawNudge();
});

/** A 15-second bucket: past the browser's cache after a game, one URL per click burst. */
const bucket = () => Math.floor(Date.now() / 15000);

const view = { p: null, face: 'front', faces: FACES, theme: null, data: new Map(), own: false };

/**
 * Your card on the home page.
 *
 * @param aPrivate true when it is not on the web (Nov 13): the card and its
 *        faces come from /me/card, the session's own -- nothing public.
 */
async function drawCard(aPrivate) {
  const slug = me.slug;
  view.own = !!aPrivate;
  // Two ways to the same card, raced (Nov 4): the live one (recomputed at the
  // origin -- warmed by /auth/me, but seconds when cold) and the full list
  // (edge-cached, built in the background; a card just linked is not in it
  // yet). The first to answer draws; the other completes it after: the list
  // brings the card's extra faces, the live one the newest game.
  const live = view.own
    ? fetch(`${API}/me/card?t=${bucket()}`, { credentials: 'include', signal: AbortSignal.timeout(30000) })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    : early?.slug === slug ? early.card
      : fetch(`${API}/cards/${encodeURIComponent(slug)}?t=${bucket()}`, { signal: AbortSignal.timeout(30000) })
        .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });
  // Not on the web: it is in no list.
  const listed = view.own ? Promise.resolve(null) : fetch(`${API}/cards`, { signal: AbortSignal.timeout(20000) })
    .then((r) => r.json()).then((j) => j.players?.find((x) => x.id === slug) ?? null).catch(() => null);
  live.catch(() => {});
  // Your card's own faces (Nov 5): asked of the server by its owner's rules
  // -- a card just linked is not in the list yet, and a web only player's
  // Clubs face is where he tracks a club. They win over the list's.
  const own = fetch(view.own ? `${API}/me/card/faces` : `${API}/cards/${encodeURIComponent(slug)}/faces`,
    { credentials: 'include' })
    .then((r) => (r.ok ? r.json() : null)).then((j) => j?.faces ?? null).catch(() => null);
  let ownDone = false;
  const redraw = () => { if (view.p && !PREMIUM_FACES.some((f) => f.id === view.face)) paint(false); };
  try {
    const [theme, card] = await Promise.all([
      fetch('/playercards/data/theme.json', { cache: 'no-cache' }).then((r) => r.json()),
      Promise.any([listed.then((x) => x ?? Promise.reject(new Error('not listed'))), live]),
      document.fonts.load('bold 20px EASSCard'),
      document.fonts.load('20px EASSCard'),
    ]);
    view.theme = theme;
    view.p = { ...card };
    view.faces = facesFrom(null);
  } catch (anErr) {
    console.warn('home: card', anErr);
    // Just linked: the card's first drawing can take a moment.
    $('card').innerHTML = '<p class="home-wait">Your card is being drawn — refresh in a minute.</p>';
    return;
  }
  // A notification's button lands on its face (Nov 5): /?face=quests after
  // "Get my next challenge" shows the one just drawn.
  const want = params.get('face');
  if (want && [...FACES, ...PREMIUM_FACES].some((f) => f.id === want)) view.face = want;
  paint(false);
  $('card').addEventListener('click', () => {
    const at = view.faces.findIndex((f) => f.id === view.face);
    turn(view.faces[(at + 1) % view.faces.length].id);
  });
  own.then((f) => {
    if (!f) return;
    ownDone = true;
    view.faces = facesFrom({ faces: f });
    redraw();
    preloadFaces(); // the redraw skips a premium face on screen: the new faces still load
  });
  listed.then((x) => {
    if (!x || ownDone) return;
    view.faces = facesFrom(x);
    redraw();
  });
  live.then((fresh) => {
    Object.assign(view.p, fresh);
    redraw();
  }).catch(() => {});
}

/** The faces of your card: the three, plus its extra ones -- all of them,
 *  it is yours (Challenges alone until the server answers). */
/** The chips' order on the home page (Nov 5, elvis): Discord's, with Frenzy
 *  and Duels swapped so the eleven fit three rows of a phone (335 px). */
const HOME_ORDER = ['front', 'back', 'awards', 'last10', 'quests', 'streaks', 'frenzy', 'duels',
  'milestones', 'bets', 'clubs'];

function facesFrom(aListed) {
  const extra = aListed?.faces ?? ['quests'];
  const rank = (aId) => (HOME_ORDER.includes(aId) ? HOME_ORDER.indexOf(aId) : 100 + FACE_ORDER.indexOf(aId));
  return [...FACES, ...PREMIUM_FACES.filter((f) => extra.includes(f.id))]
    .sort((a, b) => rank(a.id) - rank(b.id));
}

function faceData(aFace, aFresh) {
  if (aFresh) view.data.delete(aFace);
  if (!view.data.has(aFace)) {
    const t = aFresh ? `${bucket()}-${Date.now()}` : bucket();
    view.data.set(aFace, fetch(view.own ? `${API}/me/card/face/${aFace}?t=${t}`
      : `${API}/cards/${encodeURIComponent(view.p.id)}/face/${aFace}?t=${t}`,
      { credentials: 'include' })
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .catch((anErr) => { view.data.delete(aFace); throw anErr; }));
  }
  return view.data.get(aFace);
}

// Preload (Nov 7, elvis): once your card is drawn, its other faces load in
// the background -- ONE at a time, when the browser is idle -- so a flip is
// instant instead of a cold read. Every face goes through the server's DB
// lock: never all at once.
const idle = (aFn) => (window.requestIdleCallback
  ? requestIdleCallback(aFn, { timeout: 2000 }) : setTimeout(aFn, 300));
let preloadKey = null;
function preloadFaces() {
  const ids = view.faces.filter((f) => PREMIUM_FACES.some((x) => x.id === f.id)).map((f) => f.id);
  const key = `${view.p.id}:${ids.join()}`;
  if (preloadKey === key) return;
  preloadKey = key;
  const next = () => {
    if (preloadKey !== key) return; // the face list changed: a newer run took over
    const face = ids.shift();
    if (face) faceData(face).catch(() => {}).finally(() => idle(next));
  };
  idle(next);
}

let ticket = 0;
const underCards = (aSvg) => aSvg.replace(/href="(?!https?:|\/|#|data:)/g, 'href="/playercards/');

async function paint(anAnimate, aFresh) {
  // A theme only tried on, then another face: the one worn, before it is drawn.
  if (view.face !== 'front' && view.themeSaved !== undefined) view.p.theme = view.themeSaved;
  const mine = ++ticket;
  let data;
  if (PREMIUM_FACES.some((f) => f.id === view.face)) {
    try {
      data = await faceData(view.face, aFresh);
    } catch {
      view.face = 'front';
    }
    if (mine !== ticket) return;
  }
  const draw = () => {
    // The card's art (frames/, logos/, avatars/, art/) is relative to the
    // Cards section: from here, it lives under /playercards/.
    $('card').innerHTML = underCards(renderCard(view.p, view.face, view.theme, data));
    $('faces').replaceChildren(...view.faces.map((f) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(f.id === view.face));
      if (f.art && faceIcon) {
        // The section icons (Nov 11): card, clubs.
        b.append(faceIcon(f.art, f.icon, 'width:1.15em;height:1.15em;vertical-align:-0.2em;margin-right:4px'),
          f.label);
      } else if (f.img) {
        // The Elvi Coin art, not the emoji (relative to /playercards/).
        const img = document.createElement('img');
        img.src = `/playercards/${f.img}`;
        img.alt = '';
        img.style.cssText = 'width:1.15em;height:1.15em;vertical-align:-0.2em;margin-right:4px';
        b.append(img, f.label);
      } else {
        // "Frenzy" alone on the chip (Nov 5): the row has no room for
        // the first name, and the trophy says the rest.
        b.textContent = `${f.icon} ${f.id === 'frenzy' ? 'Frenzy' : f.label}`;
      }
      b.addEventListener('click', () => turn(f.id));
      return b;
    }));
    drawAction(aFresh);
    preloadFaces();
  };
  if (!anAnimate) { draw(); return; }
  $('card').classList.add('turning');
  setTimeout(() => { draw(); requestAnimationFrame(() => $('card').classList.remove('turning')); }, 160);
}

function turn(aFace) {
  if (aFace === view.face) return;
  view.face = aFace;
  paint(true);
}

/**
 * The face's own gestures, in the panel under Last games (Nov 4, elvis):
 * Challenges = get the next one / abandon it (Discord's rule), Clubs = track
 * an EA club. The other faces have none: the panel hides. A redraw of the
 * same face keeps the panel (and what is typed in it) unless forced.
 */
async function drawAction(aForce) {
  const box = $('cardact');
  const face = view.face;
  if (!aForce && box.dataset.face === face) return;
  box.dataset.face = face;
  // A signature previewed then left for another face: the saved one again.
  if (face !== 'front' && view.sigSaved !== undefined) view.p.signature = view.sigSaved;
  if (face !== 'front' && view.badgesSaved !== undefined) view.p.badges = view.badgesSaved;
  if (face === 'quests') {
    await questAction(box);
  } else if (face === 'clubs') {
    clubAction(box);
  } else if (face === 'duels') {
    await duelAction(box);
  } else if (face === 'front' && cardJs.signature) {
    signAction(box);
  } else {
    box.hidden = true;
    box.replaceChildren();
  }
}

/** The panel's frame: a title, a line, then the controls. */
function panel(aBox, aTitle, aText, ...aNodes) {
  const h = document.createElement('h2');
  h.textContent = aTitle;
  const p = document.createElement('p');
  p.className = 'home-acts-text';
  p.textContent = aText;
  aBox.replaceChildren(h, p, ...aNodes);
  aBox.hidden = false;
}

async function questAction(aBox) {
  let st;
  try {
    const r = await fetch(`${API}/me/quest`, { credentials: 'include', cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    st = await r.json();
  } catch {
    aBox.hidden = true;
    return;
  }
  if (view.face !== 'quests') return;
  const draw = !st.hasActive;
  const skip = st.hasActive && st.skippable;
  if (!draw && !skip) {
    panel(aBox, 'Your challenge', 'It\'s running: every game counts toward it. Ten games '
      + 'without finishing it and you can abandon it for another.');
    return;
  }
  const b = document.createElement('button');
  b.type = 'button';
  b.className = `btn ${skip ? 'home-danger' : 'btn-primary'}`;
  b.textContent = draw ? 'Get a challenge' : 'Abandon this challenge';
  const note = document.createElement('p');
  note.className = 'home-msg';
  note.setAttribute('role', 'status');
  b.addEventListener('click', async () => {
    if (skip && !await ask('Abandon this challenge?\n\nIt unlocks nothing — its sequel waits for a real completion.')) return;
    b.disabled = true;
    try {
      const r = await fetch(`${API}/me/quest`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-ETT': '1' },
        body: JSON.stringify({ action: draw ? 'draw' : 'skip' }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      drawNudge();
      await paint(false, true);
    } catch (anErr) {
      b.disabled = false;
      note.textContent = `Couldn't do that: ${anErr.message}`;
    }
  });
  panel(aBox, draw ? 'Next challenge' : 'Your challenge',
    draw ? 'Draw one: it fills up with your games, one after the other.'
      : 'Ten games without finishing it: you can abandon it and draw another.', b, note);
}

/**
 * Duels (Nov 5): the composer, on the Duels face -- Discord's, on the web.
 * A Face-off (most X in N games, a third seat makes it a truel) or Repeat
 * the feat (one of your recent exploits to match). The server creates it
 * like the bot's and the bot posts the challenge in the Furballs' channel,
 * where Accept / Decline live.
 */
async function duelAction(aBox) {
  let opt;
  try {
    const r = await fetch(`${API}/me/duel`, { credentials: 'include', cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    opt = await r.json();
  } catch {
    aBox.hidden = true;
    return;
  }
  if (view.face !== 'duels') return;
  if (opt.live) {
    panel(aBox, 'Your duel', 'One at a time: it settles when the windows fill (or they answer), then you can send another.');
    return;
  }
  const form = document.createElement('form');
  form.className = 'home-duel';
  const field = (aLabel, aControl) => {
    const l = document.createElement('label');
    l.append(aLabel, aControl);
    return l;
  };
  const select = (aOptions, aValue) => {
    const s = document.createElement('select');
    for (const o of aOptions) {
      const op = document.createElement('option');
      op.value = o.value;
      op.textContent = o.label;
      if (o.disabled) op.disabled = true;
      s.append(op);
    }
    if (aValue != null) s.value = aValue;
    return s;
  };
  const kind = select([{ value: 'faceoff', label: 'Face-off — most X in N games' },
    { value: 'repeat', label: 'Repeat the feat — match one of my recent exploits' }]);
  const stats = opt.stats ?? [];
  const stat = select(stats.map((s) => ({ value: s.key, label: s.lowest ? `fewest ${s.label}` : `most ${s.label}` })));
  const windowSel = select([1, 2, 3, 4, 5].map((w) => ({ value: String(w), label: `${w} game${w === 1 ? '' : 's'}` })), '3');
  const feats = opt.feats ?? [];
  const feat = select(feats.length
    ? feats.map((f, i) => ({ value: String(i), label: `${f.total} ${f.statLabel} in ${f.window} game${f.window === 1 ? '' : 's'}` }))
    : [{ value: '', label: 'No recent feat to repeat yet — play a few games', disabled: true }]);
  const roster = opt.roster ?? [];
  const who = (aNone) => select([{ value: '', label: aNone }, ...roster.map((r) => ({
    value: r.slug, label: r.busy ? `${r.name} — in a duel` : r.name, disabled: !!r.busy }))]);
  const opponent = who('Pick an opponent');
  const third = who('Nobody — a plain duel');
  const subject = document.createElement('input');
  subject.type = 'text';
  subject.maxLength = 80;
  subject.placeholder = 'The stakes, if any (“loser buys the pizza”)';
  subject.setAttribute('aria-label', 'The stakes');
  const send = document.createElement('button');
  send.type = 'submit';
  send.className = 'btn btn-primary';
  send.textContent = 'Send the challenge';
  const note = document.createElement('p');
  note.className = 'home-msg';
  note.setAttribute('role', 'status');
  const fStat = field('Stat', stat);
  const fWindow = field('Window', windowSel);
  const fFeat = field('Feat to repeat', feat);
  const fThird = field('Third player (truel)', third);
  const mode = () => {
    const repeat = kind.value === 'repeat';
    fStat.hidden = repeat;
    fWindow.hidden = repeat;
    fFeat.hidden = !repeat;
    fThird.hidden = repeat;
  };
  kind.addEventListener('change', mode);
  mode();
  form.append(field('Kind', kind), fStat, fWindow, fFeat, field('Opponent', opponent), fThird,
    field('Stakes', subject), send, note);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const repeat = kind.value === 'repeat';
    if (!opponent.value) { note.textContent = 'Pick an opponent.'; return; }
    if (repeat && !feats.length) { note.textContent = 'No feat to repeat yet.'; return; }
    const body = { challenged: opponent.value, subject: subject.value.trim() || null };
    if (repeat) {
      const f = feats[Number(feat.value)];
      Object.assign(body, { stat: f.stat, windowGames: f.window, target: f.total });
    } else {
      Object.assign(body, { stat: stat.value, windowGames: Number(windowSel.value), third: third.value || null });
    }
    send.disabled = true;
    note.textContent = 'Sending…';
    try {
      const r = await fetch(`${API}/me/duel`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-ETT': '1' },
        body: JSON.stringify(body),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      note.textContent = 'Challenge sent — the bot posts it in the Furballs\' channel within a minute. They answer there, or from their phone.';
      await paint(false, true);
    } catch (anErr) {
      send.disabled = false;
      note.textContent = `Couldn't send it: ${anErr.message}`;
    }
  });
  panel(aBox, 'Challenge someone', 'A duel between Furballs: pick the stat and the window, name your opponent — '
    + 'a third one makes it a truel. Or dare them to repeat one of your feats.', form);
}

/** The Upload tab's Ctrl+V listener (one at a time). */
let sigPaste = null;

/**
 * An uploaded picture's ink as a black-on-white mask fitted into the
 * signature box (Dec 3). A transparent PNG: the ink is what is not
 * transparent. Else the background is the border's median brightness and the
 * ink what differs from it by more than aThr. Cropped to the ink, scaled to
 * fit 1000 x 300.
 *
 * @returns {{canvas: HTMLCanvasElement, alpha: boolean}}
 */
function maskOf(anImg, aThr) {
  const SIG = cardJs.SIG;
  const k = Math.min(1, 1600 / Math.max(anImg.naturalWidth, anImg.naturalHeight));
  const W = Math.max(1, Math.round(anImg.naturalWidth * k));
  const H = Math.max(1, Math.round(anImg.naturalHeight * k));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(anImg, 0, 0, W, H);
  const px = g.getImageData(0, 0, W, H).data;
  const lum = (i) => (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000;
  let clear = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] < 128) clear++;
  const alpha = clear > (W * H) / 20;
  let bg = 0;
  if (!alpha) {
    const edge = [];
    for (let x = 0; x < W; x += 2) edge.push(lum(x * 4), lum(((H - 1) * W + x) * 4));
    for (let y = 0; y < H; y += 2) edge.push(lum(y * W * 4), lum((y * W + W - 1) * 4));
    edge.sort((a, b) => a - b);
    bg = edge[edge.length >> 1];
  }
  const ink = new Uint8Array(W * H);
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (px[i + 3] < 128 || (!alpha && Math.abs(lum(i) - bg) <= aThr)) continue;
      ink[y * W + x] = 1;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) throw new Error('No signature found in that picture — try the sensitivity, or a plainer background.');
  const cw = x1 - x0 + 1;
  const ch = y1 - y0 + 1;
  const s = Math.min(SIG.w / cw, SIG.h / ch);
  const mw = Math.max(2, Math.round(cw * s));
  const mh = Math.max(2, Math.round(ch * s));
  const m = document.createElement('canvas');
  m.width = mw;
  m.height = mh;
  const mg = m.getContext('2d');
  const out = mg.createImageData(mw, mh);
  for (let y = 0; y < mh; y++) {
    const sy = y0 + Math.min(ch - 1, Math.floor(y / s));
    for (let x = 0; x < mw; x++) {
      const sx = x0 + Math.min(cw - 1, Math.floor(x / s));
      const v = ink[sy * W + sx] ? 0 : 255;
      const o = (y * mw + x) * 4;
      out.data[o] = v; out.data[o + 1] = v; out.data[o + 2] = v; out.data[o + 3] = 255;
    }
  }
  mg.putImageData(out, 0, 0);
  return { canvas: m, alpha };
}

/**
 * Personalize > Badges (Dec 4, elvis): the tier crests, earned by holding
 * Fire elite / Elite night after night. Unlocked ones pin on the card front
 * (three at most, in the order picked), locked ones show the progress. Every
 * click previews on the card above; Save keeps it. Quiet until the server
 * says the feature is live (GET /me/badges -> {live:false}).
 */
async function badgeBlock(aBox) {
  if (!cardJs.crest) return;
  let st;
  try {
    const r = await fetch(`${API}/me/badges`, { credentials: 'include', cache: 'no-store' });
    st = await r.json();
    if (!r.ok || !st.live) return;
  } catch {
    return;
  }
  if (!aBox.isConnected || view.face !== 'front') return;
  if (view.badgesSaved === undefined) view.badgesSaved = view.p.badges ?? null;
  const byId = Object.fromEntries(st.badges.map((b) => [b.id, b]));
  const savedPicks = st.picks.slice();
  let picks = st.picks.slice();

  const wrap = document.createElement('div');
  wrap.className = 'bdg';
  const h = document.createElement('h3');
  h.textContent = 'Badges';
  const fire = st.progress['fire-elite'];
  const elite = st.progress.elite;
  const p = document.createElement('p');
  p.className = 'home-acts-text';
  p.textContent = `Earned by holding the tier night after night (nights you play). Fire elite: ${fire.nights} `
    + `night${fire.nights === 1 ? '' : 's'}, best run ${fire.bestRun}. Elite or better: ${elite.nights}, `
    + `best run ${elite.bestRun}. Pin up to ${st.max} on your card.`;
  const grid = document.createElement('div');
  grid.className = 'bdg-grid';
  const msg = document.createElement('p');
  msg.className = 'home-msg';
  msg.setAttribute('role', 'status');
  const tell = (aText, aBad) => { msg.textContent = aText; msg.classList.toggle('bad', !!aBad); };
  const row = document.createElement('div');
  row.className = 'sig-row';
  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'btn btn-primary';
  saveBtn.textContent = 'Save badges';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn';
  cancelBtn.textContent = 'Cancel';
  row.append(saveBtn, cancelBtn);

  const changed = () => picks.join(',') !== savedPicks.join(',');
  const preview = () => {
    view.p.badges = picks.length ? picks.map((id) => ({ id, tier: byId[id].tier, value: byId[id].value, word: byId[id].word })) : null;
    if (view.face === 'front') paint(false);
  };
  const draw = () => {
    grid.replaceChildren(...st.badges.map((b, i) => {
      const on = picks.includes(b.id);
      const t = document.createElement('button');
      t.type = 'button';
      t.className = 'bdg-tile';
      t.classList.toggle('locked', !b.unlocked);
      t.setAttribute('aria-pressed', String(on));
      t.disabled = !b.unlocked;
      t.title = b.unlocked ? `${b.label} — unlocked ${b.unlocked}` : `${b.label} — ${Math.min(b.have, b.value)}/${b.value}`;
      t.innerHTML = `<svg viewBox="-2 -2 106 134" aria-hidden="true">${cardJs.crest(b, `bdgpick${i}`)}</svg>`;
      const cap = document.createElement('span');
      cap.textContent = b.unlocked ? (on ? `Pinned ${picks.indexOf(b.id) + 1}` : b.tier === 'fire-elite' ? 'Fire elite' : 'Elite')
        : `${Math.min(b.have, b.value)}/${b.value}`;
      t.append(cap);
      t.addEventListener('click', () => {
        if (on) picks = picks.filter((x) => x !== b.id);
        else if (picks.length >= st.max) { tell(`${st.max} at most: unpin one first.`, true); return; }
        else picks.push(b.id);
        tell('');
        preview();
        draw();
      });
      return t;
    }));
    row.hidden = !changed();
  };
  cancelBtn.addEventListener('click', () => { picks = savedPicks.slice(); tell(''); preview(); draw(); });
  saveBtn.addEventListener('click', async () => {
    saveBtn.disabled = true;
    try {
      const r = await fetch(`${API}/me/badges`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-ETT': '1' },
        body: JSON.stringify({ picks }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      savedPicks.splice(0, savedPicks.length, ...picks);
      view.badgesSaved = view.p.badges ?? null;
      tell(picks.length ? '✅ Pinned! It shows on Discord and the web within a few minutes.' : 'Badges removed.');
    } catch (anErr) {
      tell(anErr.message || 'Couldn\'t do that right now — try again in a minute.', true);
    }
    saveBtn.disabled = false;
    draw();
  });
  draw();
  wrap.append(h, p, grid, row, msg);
  aBox.append(wrap);
}

/**
 * Personalize > Theme (Dec 29, Alx and elvis): the seven tiers dressed. Every
 * tile is your own card in that theme, locked or not, and a click tries it on
 * the card above. A locked one is unlocked by its quest, accepted here, one
 * at a time and beside your challenge. Quiet until the server says the
 * feature is live for you (GET /me/themes -> {live:false}).
 */
async function themeBlock(aBox) {
  let st;
  try {
    const r = await fetch(`${API}/me/themes`, { credentials: 'include', cache: 'no-store' });
    st = await r.json();
    if (!r.ok || !st.live || !st.themes.length) return;
  } catch {
    return;
  }
  if (!aBox.isConnected || view.face !== 'front') return;
  view.themeSaved = st.worn;
  if ((view.p.theme ?? null) !== st.worn) { // the server's word, over a preview left there
    view.p.theme = st.worn;
    paint(false);
  }
  let shown = st.worn;

  const wrap = document.createElement('div');
  wrap.className = 'bdg';
  const h = document.createElement('h3');
  h.textContent = 'Theme';
  const p = document.createElement('p');
  p.className = 'home-acts-text';
  const free = st.themes.find((t) => t.freeUntil);
  p.textContent = 'Your frame still follows your OVR, dressed your way. Tap one to try it on. '
    + (free ? `${free.name} is free through ${free.freeUntil}. The others each have their own quest, beside your challenge.`
      : 'Each theme has its own quest, and it runs beside your challenge.');
  const grid = document.createElement('div');
  grid.className = 'thm-grid';
  const quest = document.createElement('p');
  quest.className = 'home-acts-text thm-quest';
  const row = document.createElement('div');
  row.className = 'sig-row';
  const msg = document.createElement('p');
  msg.className = 'home-msg';
  msg.setAttribute('role', 'status');
  const tell = (aText, aBad) => { msg.textContent = aText; msg.classList.toggle('bad', !!aBad); };

  const button = (aLabel, aMain, aClick) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = aMain ? 'btn btn-primary' : 'btn';
    b.textContent = aLabel;
    b.addEventListener('click', aClick);
    return b;
  };
  const act = async (aBody, aDone) => {
    for (const b of row.children) b.disabled = true;
    try {
      const r = await fetch(`${API}/me/themes`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-ETT': '1' },
        body: JSON.stringify(aBody),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      st = j;
      view.themeSaved = st.worn;
      tell(aDone);
    } catch (anErr) {
      tell(anErr.message || 'Couldn\'t do that right now — try again in a minute.', true);
    }
    draw();
  };
  const tryOn = (anId) => {
    shown = anId;
    view.p.theme = anId;
    if (view.face === 'front') paint(false);
    tell('');
    draw();
  };
  const caption = (t) => (st.worn === t.id ? 'On your card' : t.freeUntil ? '🎁 Free' : t.id === null || t.unlocked ? 'Yours'
    : t.active ? `${t.count}/${t.target}` : '🔒 Locked');

  function draw() {
    const all = [{ id: null, name: 'Classic', unlocked: true }, ...st.themes];
    grid.replaceChildren(...all.map((t) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bdg-tile thm-tile';
      b.setAttribute('aria-pressed', String(shown === t.id));
      b.innerHTML = underCards(cardJs.renderCard({ ...view.p, theme: t.id, badges: null }, 'front', view.theme));
      const name = document.createElement('strong');
      name.textContent = t.name;
      const cap = document.createElement('span');
      cap.textContent = caption(t);
      b.append(name, cap);
      b.addEventListener('click', () => tryOn(t.id));
      return b;
    }));
    const t = all.find((x) => x.id === shown) ?? all[0];
    const running = st.themes.find((x) => x.active);
    const buttons = [];
    quest.textContent = '';
    if (t.unlocked) {
      if (t.freeUntil) quest.textContent = `Free through ${t.freeUntil}, no quest. Wear it once and it's yours for good.`;
      if (st.worn !== t.id) {
        buttons.push(button(t.id ? `Wear ${t.name}` : 'Back to Classic', true, () => act({ action: 'wear', theme: t.id },
          '✅ Done! It shows on Discord and the web within a few minutes.')));
      }
    } else {
      quest.textContent = `Quest: ${t.quest}. ${t.description}.`;
      if (t.active) {
        quest.textContent += ` ${t.count}/${t.target} so far, ${t.games} game${t.games === 1 ? '' : 's'} played.`;
        buttons.push(button('Give up', false, async () => {
          if (await ask(`Give up on ${t.quest}? Its progress is lost.`)) act({ action: 'quit' }, 'Quest dropped.');
        }));
      } else if (running) {
        quest.textContent += ` One theme quest at a time: finish ${running.quest} (${running.name}) first, or give up on it.`;
      } else {
        buttons.push(button('Accept the quest', true, () => act({ action: 'start', theme: t.id },
          '✅ Quest accepted! Every game from now on counts.')));
      }
    }
    if (shown !== st.worn) buttons.push(button('Cancel', false, () => tryOn(st.worn)));
    row.replaceChildren(...buttons);
    row.hidden = !buttons.length;
    quest.hidden = !quest.textContent;
  }
  draw();
  wrap.append(h, p, grid, quest, row, msg);
  aBox.append(wrap);
}

/**
 * Card: Personalize your card (Dec 3, elvis) -- THE place for the card's
 * customizations to come (unlocks after N challenges, etc.). First: sign
 * it. YOUR card only, so no approval: a typed
 * autograph (your gamertag in one of six script fonts -- the server turns
 * it into outlines) or one drawn with a finger. Every pick previews on the
 * card above; Save keeps it, Cancel puts the card back.
 */
function signAction(aBox, aNote) {
  const SIG = cardJs.SIG;
  const svgOf = cardJs.signature;
  let st = null;              // GET /me/signature
  let mode = 'type';          // 'type' | 'draw'
  let style = null;
  let ink = 'ink'; // black by default: the Sharpie (Dec 3, elvis)
  let number = null;
  let strokes = [];           // [[x, y, x, y, ...]] in box units
  // Upload (Dec 3): the picture, the sensitivity, the mask sent, its outlines.
  const up = { img: null, thr: 60, alpha: false, mask: null, d: null, ticket: 0 };
  // What the server holds -- never a preview left on the card by an editor
  // abandoned on another face (drawAction puts it back).
  if (view.sigSaved === undefined) view.sigSaved = view.p.signature ?? null;
  const saved = view.sigSaved;

  const msg = document.createElement('p');
  msg.className = 'home-msg';
  msg.setAttribute('role', 'status');
  const tell = (aText, aBad) => { msg.textContent = aText; msg.classList.toggle('bad', !!aBad); };

  const preview = (aSig) => {
    view.p.signature = aSig;
    if (view.face === 'front') paint(false);
  };
  const inkOf = () => st.inks.find((i) => i.id === ink) ?? st.inks[0];
  const look = (aMode, aD) => ({ mode: aMode, d: aD, color: inkOf().color, shadow: inkOf().shadow, outline: inkOf().outline });

  // ── closed: one line and a button ──
  const closed = () => {
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'btn btn-primary';
    go.textContent = saved ? '✍️ Re-sign' : '✍️ Sign it';
    go.addEventListener('click', open);
    const row = document.createElement('div');
    row.className = 'sig-row';
    row.append(go);
    if (saved) {
      const off = document.createElement('button');
      off.type = 'button';
      off.className = 'btn';
      off.textContent = 'Remove signature';
      off.addEventListener('click', async () => {
        if (!await ask('Remove the signature from your card?')) return;
        await save({ kind: 'none' }, off);
      });
      row.append(off);
    }
    panel(aBox, 'Personalize your card', saved
      ? 'Signed: your autograph replaces the name on your card, on Discord and on the web.'
      : 'Make it yours. Sign it: pick a style or draw your autograph — it replaces the name on your card.', row, msg);
    themeBlock(aBox).then(() => badgeBlock(aBox));
  };

  async function load() {
    const q = number === undefined ? '' : `?number=${number ?? ''}`;
    const r = await fetch(`${API}/me/signature${q}`, { credentials: 'include', cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    return j;
  }

  async function open() {
    tell('One moment…');
    try {
      number = undefined; // the saved one, first time
      st = await load();
    } catch (anErr) {
      tell(anErr.message || 'Couldn\'t load that — try again in a minute.', true);
      return;
    }
    number = st.number ?? null;
    const cur = st.current;
    if (cur) {
      ink = cur.ink ?? 'ink';
      if (cur.mode === 'stroke') mode = 'draw';
      else if (!cur.style) mode = 'upload';
      else { mode = 'type'; style = cur.style; }
    }
    style = style ?? st.styles[0].id;
    tell('');
    editor();
  }

  // ── the editor ──
  function editor() {
    const tabs = document.createElement('div');
    tabs.className = 'sig-tabs';
    for (const [id, label] of [['type', 'Generated'], ['draw', 'Draw it'], ['upload', 'Upload']]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.setAttribute('aria-pressed', String(mode === id));
      b.addEventListener('click', () => { mode = id; editor(); });
      tabs.append(b);
    }

    const inks = document.createElement('div');
    inks.className = 'sig-inks';
    for (const i of st.inks) {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = i.id;
      b.setAttribute('aria-label', `${i.id} ink`);
      b.setAttribute('aria-pressed', String(ink === i.id));
      b.style.background = i.color;
      b.addEventListener('click', () => { ink = i.id; editor(); });
      inks.append(b);
    }

    const body = document.createElement('div');
    if (mode === 'type') {
      const num = document.createElement('input');
      num.type = 'number';
      num.min = '0';
      num.max = '99';
      num.inputMode = 'numeric';
      num.placeholder = '#';
      num.value = number ?? '';
      num.className = 'sig-num';
      num.setAttribute('aria-label', 'Your number (optional)');
      let wait;
      num.addEventListener('input', () => {
        clearTimeout(wait);
        wait = setTimeout(async () => {
          const v = num.value.trim();
          const n = v === '' ? null : Math.max(0, Math.min(99, parseInt(v, 10)));
          if (Number.isNaN(n)) return;
          number = n;
          try {
            st = { ...st, ...(await load()) };
            drawStyles();
          } catch { /* the old previews stay */ }
        }, 400);
      });
      const numRow = document.createElement('label');
      numRow.className = 'sig-numrow';
      numRow.append('Number (optional) ', num);
      const grid = document.createElement('div');
      grid.className = 'sig-styles';
      const drawStyles = () => {
        grid.replaceChildren(...st.styles.map((s) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.setAttribute('aria-pressed', String(style === s.id));
          b.setAttribute('aria-label', s.label);
          b.classList.toggle('light', ink === 'ink');
          b.innerHTML = `<svg viewBox="0 0 ${SIG.w} ${SIG.h}" aria-hidden="true">${svgOf(look('fill', s.d), true)}</svg>`;
          b.addEventListener('click', () => { style = s.id; drawStyles(); });
          return b;
        }));
        const on = st.styles.find((s) => s.id === style);
        if (on) preview(look('fill', on.d));
      };
      drawStyles();
      body.append(numRow, grid);
    } else if (mode === 'upload') {
      uploadBody(body);
    } else {
      // The pad: the box's own shape, a jersey-dark ground so silver reads.
      const pad = document.createElement('canvas');
      pad.className = 'sig-pad';
      pad.classList.toggle('light', ink === 'ink');
      pad.width = SIG.w;
      pad.height = SIG.h;
      const g = pad.getContext('2d');
      const redraw = () => {
        g.clearRect(0, 0, SIG.w, SIG.h);
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.lineWidth = SIG.pen;
        g.strokeStyle = inkOf().color;
        for (const s of strokes) {
          g.beginPath();
          g.moveTo(s[0], s[1]);
          if (s.length === 2) g.lineTo(s[0] + 0.5, s[1]);
          for (let i = 2; i < s.length; i += 2) g.lineTo(s[i], s[i + 1]);
          g.stroke();
        }
        const d = strokes.map((s) => `M${s[0]} ${s[1]}${s.length === 2 ? `L${s[0] + 0.5} ${s[1]}`
          : s.slice(2).reduce((a, v, i) => a + (i % 2 ? ` ${v}` : `L${v}`), '')}`).join('');
        preview(d ? look('stroke', d) : saved);
      };
      const at = (e) => {
        const r = pad.getBoundingClientRect();
        return [Math.round((e.clientX - r.left) * SIG.w / r.width), Math.round((e.clientY - r.top) * SIG.h / r.height)];
      };
      let cur = null;
      pad.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        pad.setPointerCapture(e.pointerId);
        cur = at(e);
        strokes.push(cur);
        redraw();
      });
      pad.addEventListener('pointermove', (e) => {
        if (!cur) return;
        const [x, y] = at(e);
        const n = cur.length;
        if (Math.hypot(x - cur[n - 2], y - cur[n - 1]) < 4) return;
        cur.push(x, y);
        redraw();
      });
      const up = () => { cur = null; };
      pad.addEventListener('pointerup', up);
      pad.addEventListener('pointercancel', up);
      const tools = document.createElement('div');
      tools.className = 'sig-row';
      const undo = document.createElement('button');
      undo.type = 'button';
      undo.className = 'btn';
      undo.textContent = 'Undo';
      undo.addEventListener('click', () => { strokes.pop(); redraw(); });
      const clear = document.createElement('button');
      clear.type = 'button';
      clear.className = 'btn';
      clear.textContent = 'Clear';
      clear.addEventListener('click', () => { strokes = []; redraw(); });
      tools.append(undo, clear);
      body.append(pad, tools);
      redraw();
    }

    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'btn btn-primary';
    ok.textContent = 'Save signature';
    ok.addEventListener('click', () => {
      if (mode === 'draw') {
        if (!strokes.length) { tell('Draw your signature in the box first.', true); return; }
        save({ kind: 'draw', ink, strokes }, ok);
      } else if (mode === 'upload') {
        if (!up.mask) { tell('Pick, paste or drop a picture of your signature first.', true); return; }
        save({ kind: 'upload', ink, mask: up.mask }, ok);
      } else {
        save({ kind: 'type', ink, style, number }, ok);
      }
    });
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn';
    cancel.textContent = 'Cancel';
    cancel.addEventListener('click', () => { preview(saved); tell(''); closed(); });
    const actions = document.createElement('div');
    actions.className = 'sig-row';
    actions.append(ok, cancel);

    panel(aBox, 'Personalize your card', {
      draw: 'Sign in the box with your finger or your mouse — it previews on your card.',
      upload: 'A picture of your signature (an AI one works) on a plain background — it previews on your card.',
    }[mode] ?? 'Your gamertag in the style you pick — it previews on your card.', tabs, inks, body, actions, msg);
  }

  // ── Upload (Dec 3, elvis): a picture -> its ink as a mask -> outlines ──
  // The page finds the ink (transparent PNG: what is not transparent; else
  // what stands out from the border's colour, by the sensitivity), crops it,
  // fits it into the signature box and sends that black-on-white mask; the
  // server traces it (/me/signature/trace for the preview). No picture kept.
  function uploadBody(aBody) {
    const drop = document.createElement('div');
    drop.className = 'sig-drop';
    drop.classList.toggle('light', ink === 'ink');
    drop.tabIndex = 0;
    const shown = document.createElement('canvas');
    shown.width = SIG.w;
    shown.height = SIG.h;
    const hint = document.createElement('p');
    hint.textContent = 'Paste it (Ctrl+V), drop it here, or choose a picture';
    drop.append(shown, hint);
    const file = document.createElement('input');
    file.type = 'file';
    file.accept = 'image/*';
    file.hidden = true;
    const pick = document.createElement('button');
    pick.type = 'button';
    pick.className = 'btn';
    pick.textContent = 'Choose a picture';
    pick.addEventListener('click', () => file.click());
    drop.addEventListener('click', () => file.click());
    const range = document.createElement('input');
    range.type = 'range';
    range.min = '15';
    range.max = '180';
    range.value = String(up.thr);
    range.setAttribute('aria-label', 'Sensitivity');
    const rangeRow = document.createElement('label');
    rangeRow.className = 'sig-numrow';
    rangeRow.append('Sensitivity ', range);
    const tools = document.createElement('div');
    tools.className = 'sig-row';
    tools.append(pick);

    const show = () => {
      const g = shown.getContext('2d');
      g.clearRect(0, 0, SIG.w, SIG.h);
      hint.hidden = !!up.img;
      rangeRow.hidden = !up.img || up.alpha;
      if (!up.maskCanvas) return;
      // The mask in the ink's colour, centred in the box like the card.
      const m = up.maskCanvas;
      const tint = document.createElement('canvas');
      tint.width = m.width;
      tint.height = m.height;
      const t = tint.getContext('2d');
      t.drawImage(m, 0, 0);
      const px = t.getImageData(0, 0, m.width, m.height);
      const [r, gg, b] = [1, 3, 5].map((i) => parseInt(inkOf().color.slice(i, i + 2), 16));
      for (let i = 0; i < px.data.length; i += 4) {
        const on = px.data[i] < 128;
        px.data[i] = r; px.data[i + 1] = gg; px.data[i + 2] = b; px.data[i + 3] = on ? 255 : 0;
      }
      t.putImageData(px, 0, 0);
      g.drawImage(tint, (SIG.w - m.width) / 2, (SIG.h - m.height) / 2);
    };

    const process = async () => {
      if (!up.img) return;
      let made;
      try {
        made = maskOf(up.img, up.thr);
      } catch (anErr) {
        up.mask = null;
        up.maskCanvas = null;
        show();
        tell(anErr.message, true);
        return;
      }
      up.alpha = made.alpha;
      up.maskCanvas = made.canvas;
      up.mask = made.canvas.toDataURL('image/png');
      show();
      const mine = ++up.ticket;
      tell('Tracing…');
      try {
        const r = await fetch(`${API}/me/signature/trace`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-ETT': '1' },
          body: JSON.stringify({ mask: up.mask }),
        });
        const j = await r.json().catch(() => ({}));
        if (mine !== up.ticket) return;
        if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
        up.d = j.d;
        preview(look('fill', j.d));
        tell('');
      } catch (anErr) {
        if (mine !== up.ticket) return;
        tell(anErr.message || 'Couldn\'t read that picture — try another one.', true);
      }
    };

    const take = (aBlob) => {
      if (!aBlob || !aBlob.type.startsWith('image/')) { tell('That isn\'t a picture.', true); return; }
      if (aBlob.size > 15 * 1024 * 1024) { tell('That picture is too big (15 MB max).', true); return; }
      const img = new Image();
      const url = URL.createObjectURL(aBlob);
      img.onload = () => { URL.revokeObjectURL(url); up.img = img; process(); };
      img.onerror = () => { URL.revokeObjectURL(url); tell('Couldn\'t open that picture.', true); };
      img.src = url;
    };
    file.addEventListener('change', () => take(file.files[0]));
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      drop.classList.remove('over');
      take(e.dataTransfer.files[0]);
    });
    // Ctrl+V anywhere while this tab is open (one listener, replaced each time).
    if (sigPaste) document.removeEventListener('paste', sigPaste);
    sigPaste = (e) => {
      if (!drop.isConnected) { document.removeEventListener('paste', sigPaste); sigPaste = null; return; }
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith('image/'));
      if (!item) return;
      e.preventDefault();
      take(item.getAsFile());
    };
    document.addEventListener('paste', sigPaste);
    let wait;
    range.addEventListener('input', () => {
      up.thr = Number(range.value);
      clearTimeout(wait);
      wait = setTimeout(process, 350);
    });
    aBody.append(drop, file, tools, rangeRow);
    show();
    if (up.d) preview(look('fill', up.d));
  }

  async function save(aBody, aBtn) {
    aBtn.disabled = true;
    tell('Saving…');
    try {
      const r = await fetch(`${API}/me/signature`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-ETT': '1' },
        body: JSON.stringify(aBody),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      // The card as the server draws it now (a drawing comes back fitted).
      const fresh = await fetch(view.own ? `${API}/me/card?t=${Date.now()}` : `${API}/cards/${encodeURIComponent(view.p.id)}?t=${Date.now()}`,
        { credentials: 'include' }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (fresh) Object.assign(view.p, fresh);
      if (aBody.kind === 'none') view.p.signature = null;
      view.sigSaved = view.p.signature ?? null;
      paint(false);
      // The panel starts over from the saved card, with the news.
      signAction(aBox, aBody.kind === 'none' ? 'Signature removed.'
        : '✅ Signed! It shows on Discord and the web within a few minutes.');
    } catch (anErr) {
      aBtn.disabled = false;
      tell(anErr.message || 'Couldn\'t do that right now — try again in a minute.', true);
    }
  }

  closed();
  if (aNote) tell(aNote);
}

/** Clubs: a club you play for that we don't follow yet -- find it, track it. */
function clubAction(aBox) {
  const form = document.createElement('form');
  form.className = 'home-form';
  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 40;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.placeholder = 'Start of the club\'s name';
  input.setAttribute('aria-label', 'Start of the club\'s name');
  const find = document.createElement('button');
  find.type = 'submit';
  find.className = 'btn';
  find.textContent = 'Find';
  form.append(input, find);
  const msg = document.createElement('p');
  msg.className = 'home-msg';
  msg.setAttribute('role', 'status');
  const list = document.createElement('div');
  list.className = 'home-clubs';
  const tell = (aText, aBad) => { msg.textContent = aText; msg.classList.toggle('bad', !!aBad); };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = input.value.trim();
    if (!name) return;
    list.replaceChildren();
    tell('Searching EA…');
    let clubs;
    try {
      clubs = await searchClub(name);
    } catch (anErr) {
      tell(anErr.message || 'The search didn\'t work — try again in a minute.', true);
      return;
    }
    if (!clubs.length) {
      tell(`No club found starting with "${name}".`, true);
      return;
    }
    tell(clubs.length === 1 ? 'This one?' : 'Pick the club:');
    for (const c of clubs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `${esc(c.name ?? `Club ${c.clubId}`)}${c.division ? `<small>Div ${esc(c.division)}</small>` : ''}`;
      b.addEventListener('click', async () => {
        for (const x of list.querySelectorAll('button')) x.disabled = true;
        tell('One moment…');
        try {
          const r = await trackClub(c.clubId, c.name);
          list.replaceChildren();
          input.value = '';
          const club = c.name ?? 'That club';
          tell(r.outcome === 'already'
            ? `${club} is already tracked — its newest games are being pulled now.`
            : `Done — ${club} is tracked now. Its games show up on your card within a few minutes.`);
        } catch (anErr) {
          for (const x of list.querySelectorAll('button')) x.disabled = false;
          tell(anErr.message || 'Couldn\'t do that right now — try again in a minute.', true);
        }
      });
      list.append(b);
    }
  });
  panel(aBox, 'Track an EA club', 'Play for a club that isn\'t tracked? Find it: its games '
    + 'count on your card from then on. Nothing gets posted anywhere.', form, msg, list);
}

const DATE = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

async function drawGames() {
  let log;
  // Space held while the games load (Dec 8, "jumpy"): ten blank rows, so the
  // box under the card keeps its height when the real ones arrive.
  $('log').innerHTML = '<tbody class="home-skel">' + '<tr><td class="l">&nbsp;</td><td></td><td></td><td></td><td></td></tr>'.repeat(10)
    + '</tbody>';
  try {
    const r = await fetch(`${API}/me/games`, { credentials: 'include', signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    log = await r.json();
  } catch {
    $('log').innerHTML = '';
    $('log-msg').textContent = 'Your games can\'t be reached right now — try again in a minute.';
    return;
  }
  const rows = (log.rows ?? []).slice(0, 10);
  if (!rows.length) {
    $('log').innerHTML = '';
    $('log-msg').textContent = 'No games yet this season. Your next one shows up here a few minutes after it ends.';
    return;
  }
  const head = '<thead><tr><th class="l">Date</th><th class="l">Opponent</th><th>Result</th>'
    + '<th title="Goals-assists, or saves in net">Line</th><th title="Game rating">RTG</th></tr></thead>';
  const body = rows.map((g) => {
    // A league game says League, its league on hover (Nov 12).
    const kind = g.league ? `<span title="${esc(g.league)}">League</span>`
      : g.private ? 'Private' : (g.threes ? '3s' : '6s');
    const res = { W: 'w', L: 'x', OTL: 'o' }[g.result] ?? '';
    const line = g.goalie
      ? `${g.saves ?? 0} SV`
      : `${g.goals ?? 0}G ${g.assists ?? 0}A`;
    const rtg = g.rating == null ? '—' : Number(g.rating).toFixed(1);
    // A game opens its box score (Nov 6): the row, the result a real link.
    const href = g.matchId ? `/leaderboards/?game=${encodeURIComponent(g.matchId)}${apiQ('&')}` : null;
    const result = `${esc(g.result)} ${esc(g.score)}`;
    return `<tr${href ? ` class="go" data-href="${esc(href)}"` : ''}>`
      + `<td class="l dim">${esc(DATE.format(new Date(g.ts * 1000)))}</td>`
      + `<td class="l opp">${esc(g.opp)} <span class="dim">· ${kind}</span></td>`
      + `<td class="${res}">${href ? `<a href="${esc(href)}">${result}</a>` : result}</td>`
      + `<td>${esc(line)}</td><td>${esc(rtg)}</td></tr>`;
  }).join('');
  $('log').innerHTML = head + `<tbody>${body}</tbody>`;
}

$('log').addEventListener('click', (e) => {
  if (e.target.closest('a')) return;
  const row = e.target.closest('tr.go');
  if (row) location.href = row.dataset.href;
});

// ── which page: last, once every declaration above exists ─────────────
me = await mountAuth();
if (!me.signedIn && ACTIVITY) {
  ACTIVITY.failed(); // in Discord nobody signs in here: the server didn't answer
} else if (!me.signedIn) {
  show('out');
} else if (!me.gamertag) {
  show('link');
  drawLink();
} else {
  show('mine');
  drawMine();
}
