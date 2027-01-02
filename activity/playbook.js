'use strict';
// Playbook (Beta): draw a hockey play step by step, watch it, export it.
// One file, two places (Dec 26): /playbook/ on the site, and a frame of the
// Discord Activity, which can only load what is in its own folder and runs no
// script written in a page. There the page around it (app.js) signs the calls
// and leaves window.PlaybookHost = {call(method, path, body), close(), browser(playId), from: the page behind it}.
const HOST = (() => { try { return window.parent !== window && window.parent.PlaybookHost || null; } catch (e) { return null; } })();
document.body.insertAdjacentHTML('afterbegin', `<div class="app">
  <main class="stage">
    <canvas id="cv" width="1080" height="1330"></canvas>
    <div class="pad" id="pad">
      <span id="padName" class="mute">No piece selected</span>
      <button class="nudge" data-dx="-1" data-dy="0" aria-label="Move left">&#9664;</button>
      <button class="nudge" data-dx="0" data-dy="-1" aria-label="Move up">&#9650;</button>
      <button class="nudge" data-dx="0" data-dy="1" aria-label="Move down">&#9660;</button>
      <button class="nudge" data-dx="1" data-dy="0" aria-label="Move right">&#9654;</button>
      <button id="btnCurve" title="The arrows bend the path of this step instead of moving the piece">Curve</button>
      <button id="btnDone" title="Let go of the selected piece">Done</button>
    </div>
    <div class="timeline">
      <button id="btnPlay" class="primary">&#9654; Play</button>
      <div id="chips" class="chips"></div>
      <button id="btnAddStep">+ Step</button>
      <button id="btnAddPause" title="The picture holds for a few seconds, with a note in big on the screen">+ Pause</button>
      <button id="btnAddRewind" title="The play runs backwards to an earlier step; the steps you add after it show another way it can go">+ Rewind</button>
      <button id="btnDelStep">Delete step</button>
      <button id="btnUndo" title="Ctrl+Z">Undo</button>
    </div>
    <div id="stepOpts" class="row stepopts" hidden>
      <span id="optLabel" class="mute"></span>
      <select id="pauseSecs" hidden>
        <option value="2">2 seconds</option><option value="3">3 seconds</option><option value="4">4 seconds</option>
        <option value="5">5 seconds</option><option value="6">6 seconds</option><option value="8">8 seconds</option><option value="10">10 seconds</option>
      </select>
      <select id="rewTo" hidden></select>
    </div>
    <input type="text" id="note" maxlength="300" placeholder="Note for this step (shown under the rink and in the video)">
    <div id="hint" class="hint"></div>
  </main>

  <aside class="panel">
    <h1><a id="back" class="back" href="/myleagues/" hidden>&#8592; My leagues</a><button id="btnTour" class="howto">&#9654; How it works</button>Playbook <small>(Beta)</small><span id="team" class="team" hidden></span></h1>

    <div class="box">
      <h2>Play</h2>
      <input type="text" id="name" placeholder="Play name" maxlength="60">
      <div class="row">
        <select id="lib"></select>
        <button id="btnSave">Save</button>
      </div>
      <div id="whose" class="whose" hidden>
        <span id="whoseText"></span>
        <select id="share" hidden title="What your team may do with your play">
          <option value="view">view it</option>
          <option value="edit">view and edit it</option>
        </select>
      </div>
      <div class="row">
        <button id="btnNew">New</button>
        <button id="btnDemo">Demo</button>
        <button id="btnClone" title="A copy of this play under your name, yours to change">Clone</button>
        <button id="btnDelPlay">Delete saved</button>
      </div>
      <div id="delWarn" class="warn" role="alert" hidden>
        <b>&#9888; This is not your play</b>
        <span id="delWarnText"></span>
        <div class="row">
          <button id="btnDelSure" class="danger"></button>
          <button id="btnDelKeep">Keep it</button>
        </div>
      </div>
      <div id="saved" class="beta" role="status"></div>
      <div class="beta" id="where"></div>
      <button id="btnMove" hidden></button>
    </div>

    <div class="box">
      <h2>Zone</h2>
      <div class="seg">
        <button id="zOff">&#9650; Offensive</button>
        <button id="zDef">&#9660; Defensive</button>
      </div>
    </div>

    <div class="box">
      <h2>View</h2>
      <div class="seg">
        <button id="vBoard">Board</button>
        <button id="vTable">Table hockey</button>
      </div>
    </div>

    <div class="box near">
      <h2>Pieces</h2>
      <div class="row" id="palette"></div>
      <div class="row">
        <button id="btn5v5">5v5 setup</button>
      </div>
    </div>

    <div class="box near">
      <h2>Selection</h2>
      <div id="selName" class="mute">Nothing selected</div>
      <input type="text" id="labText" maxlength="24" placeholder="The label's word" hidden>
      <div class="row">
        <button id="btnClearMove">Clear this step's move</button>
        <button id="btnClearLab" hidden title="The label stops showing from this step on">Clear label</button>
        <button id="btnKeepLab" hidden title="The label shows to the end of the play again">Keep to the end</button>
        <button id="btnRemove">Remove</button>
      </div>
    </div>

    <div class="box">
      <h2>Playback</h2>
      <div class="row">
        <span class="mute">Speed</span>
        <select id="speed">
          <option value="2">Slow</option>
          <option value="1.4">Normal</option>
          <option value="0.9">Fast</option>
        </select>
      </div>
      <label class="chk"><input type="checkbox" id="loop"> Loop</label>
      <label class="chk"><input type="checkbox" id="arrows" checked> Show arrows while playing</label>
      <label class="chk" title="Players with no move in a step react to the puck on their own: everybody looks at it, the X's drift toward it, goalies follow it"><input type="checkbox" id="auto" checked> Auto defenders</label>
      <div class="row" style="margin-top:6px">
        <span class="mute">Camera</span>
        <select id="follow" title="How the camera follows the puck in the Table hockey view">
          <option value="dome" selected>Dome (arc over the zone)</option>
          <option value="dolly">Dolly + tilt</option>
          <option value="off">Fixed</option>
        </select>
      </div>
    </div>

    <div class="box">
      <h2>Export</h2>
      <div class="row">
        <button id="btnVideo" class="primary">Video</button>
        <button id="btnPng">PNG of this step</button>
      </div>
      <div id="status"></div>
    </div>
  </aside>
</div>
<div id="ghost" hidden></div>
<div id="tourBar" hidden>
  <span id="tourN"></span><span id="tourText"></span>
  <button data-tour="mouse">Mouse</button><button data-tour="touch">Touch</button><button id="tourStop">Close</button>
</div>
`);

// ---------------------------------------------------------------- constants
// Everything on the ice is in FEET, in a half rink 85 wide x 100 long.
// The net end is at the top for the offensive zone; the defensive zone is
// the same drawing flipped, so we always attack "up".
const FT = 12, M = 30, RINK_W = 85, RINK_H = 100, STRIP = 70;
const TOK_R = 2.6;
const PUCK_U = 0.55;                 // a pass or a shot lands at 55% of the step
const PUCK_OFF = { x: 2.0, y: -1.8 }; // where a carried puck sits next to its player
const LEAD = 0.8, GAP = 0.25, TAIL = 1.3; // seconds: before, between steps, after

// On the site the page opens from a team's league card: ?club=<id>&team=<name>.
// The plays are the team's, on the server (Dec 26); without a sign-in, or a
// club, they stay in this browser. Signing in comes back without the query.
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
if (!HOST && !location.search) {
  try {
    const back = sessionStorage.getItem('playbook.back');
    if (back) history.replaceState(null, '', back);
    sessionStorage.removeItem('playbook.back');
  } catch (e) {}
}
const QS = new URLSearchParams(location.search);
const API = (LOCAL && QS.get('api')) || 'https://api.elviteamtracker.com';
const CLUB = (QS.get('club') || '').replace(/[^0-9A-Za-z_-]/g, '').slice(0, 24);
const TEAM = (QS.get('team') || '').trim().slice(0, 60);
const KEY = n => 'playbook.' + n + (CLUB ? '.' + CLUB : '');

// EA position colours (same as POS_COLOR in the EASSS site).
const KINDS = {
  LW: { color: '#35C759', unique: true },
  C:  { color: '#E5352B', unique: true },
  RW: { color: '#2F7CF6', unique: true },
  LD: { color: '#19BDC2', unique: true },
  RD: { color: '#F2C21B', unique: true, line: '#c79a00', text: '#3a2c00' },
  G:  { color: '#9B4DE0', unique: true },
  O:  { color: '#1d3557' },
  X:  { color: '#5f6b7a' },
};
const PALETTE = ['LW', 'C', 'RW', 'LD', 'RD', 'G', 'O', 'X', 'PUCK', 'LABEL'];

const $ = id => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d');
let W = cv.width, H = cv.height;

// ---------------------------------------------------------------- state
// play.steps[0] is the setup. A later step only stores what CHANGES in it:
//   moves[id] = {x, y, bx?, by?}  where the player ends up (b = bend of the path)
//   puck      = {c: id} carried by a player, or {x, y} loose on the ice
let play, cur = 0, sel = null, armed = null, drag = null, palDrag = null, anim = null;
let undo = [], lastSnap = '';
let view = 'board';   // 'board' = top-down editor, 'table' = table hockey camera (watch + export)
let tour = null;      // "How it works" is running: the page is working a scratch play by itself

function newPlay() {
  return { name: 'New play', zone: 'off', speed: 1.4, nextId: 1, tokens: [], steps: [{ moves: {}, note: '' }], labels: [] };
}

function demoPlay() {
  const p = newPlay();
  p.name = 'PP: D to D, back door';
  const add = (kind, x, y) => { const id = 't' + p.nextId++; p.tokens.push({ id, kind }); p.steps[0].moves[id] = { x, y }; return id; };
  const lw = add('LW', 12, 40), c = add('C', 40, 34), rw = add('RW', 72, 42), ld = add('LD', 24, 68), rd = add('RD', 60, 68);
  add('X', 30, 24); add('X', 54, 24);
  const x3 = add('X', 26, 44), x4 = add('X', 56, 46), xg = add('X', 42.5, 14);
  p.steps[0].puck = { c: lw };
  p.steps[0].note = 'LW has it on the half wall';
  p.steps.push({ note: 'Up to the point, C goes to the net', puck: { c: ld },
    moves: { [c]: { x: 42.5, y: 20 }, [x3]: { x: 26, y: 56 } } });
  p.steps.push({ note: 'D to D, RW sneaks back door', puck: { c: rd },
    moves: { [rd]: { x: 50, y: 62 }, [rw]: { x: 58, y: 17, bx: 6, by: -1 }, [x4]: { x: 54, y: 54 } } });
  p.steps.push({ note: 'Seam pass', puck: { c: rw }, moves: { [xg]: { x: 44.5, y: 14 } } });
  p.steps.push({ note: 'One-timer', puck: { x: 43.5, y: 9.4 }, moves: {} });
  return p;
}

// ---------------------------------------------------------------- geometry
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const clampPt = p => ({ x: Math.max(1.5, Math.min(RINK_W - 1.5, p.x)), y: Math.max(1.5, Math.min(RINK_H - 1.5, p.y)) });

// A step is one of three things (Dec 27). The usual one holds moves. A PAUSE
// ({pause: seconds}) holds the picture, its note in big on the screen. A REWIND
// ({rewind: k}) runs the play backwards to the end of step k (0 = the setup),
// and the steps after it start again from there: another way the same play
// can go. Neither has moves of its own.
const isPause = s => !!s && s.pause != null, isRewind = s => !!s && s.rewind != null;
const special = k => isPause(play.steps[k]) || isRewind(play.steps[k]);
const pauseSecs = s => Math.max(0.5, Math.min(15, +s.pause || 3));
// The steps, in order, that make the picture at the end of step k: after a
// rewind to step 1, steps 2 and 3 no longer count. A rewind that names a step
// its own take does not have goes back to the nearest one before it.
function chainOf(k) { return lineOf(k).filter(j => !special(j)); }
// The same with the pauses and the rewinds in it: every step still standing
// at the end of step k. A rewind takes out what came after the step it goes
// back to, and stands in the line itself.
function lineOf(k) {
  let c = [0];
  for (let j = 1; j <= k && j < play.steps.length; j++) {
    if (isRewind(play.steps[j])) {
      let i = c.length - 1; while (i > 0 && (c[i] > play.steps[j].rewind || special(c[i]))) i--;
      c = c.slice(0, i + 1);
    }
    c.push(j);
  }
  return c;
}
// LABELS (Dec 28): a word pinned to a spot of the ice ("Cut", "Screen"), kept
// in play.labels as {id, text, x, y, from, to?}. It shows from the step it was
// put down in (from) until a later step clears it (to), and it goes with those
// steps when a rewind takes them back.
const isLab = id => typeof id === 'string' && id[0] === 'L';
const labsOf = () => { const l = (play.whole || play).labels; return Array.isArray(l) ? l : []; };
const labOf = id => labsOf().find(l => l && l.id === id) || null;
const labText = l => String(l.text == null ? '' : l.text).trim().slice(0, 24) || 'Label';
// The labels that show once the steps for which on(step) is true have been played.
function labsWhen(on) {
  return labsOf().filter(l => l && Number.isFinite(l.x) && Number.isFinite(l.y) && on(l.from) && !(l.to != null && on(l.to)));
}
function labsAt(k) { const line = lineOf(k); return labsWhen(j => line.includes(j)); }
// A take (see buildShow) is one straight run of steps: only the play as it is
// edited can branch.
const branchy = () => !play.lin && play.steps.some(isRewind);
// Steps are numbered for the people who read them: a pause and a rewind have no number.
function stepNo(k) { let n = 0; for (let j = 1; j <= k && j < play.steps.length; j++) if (!special(j)) n++; return n; }
function stepName(k) { return k === 0 ? 'Setup' : isPause(play.steps[k]) ? 'a pause' : isRewind(play.steps[k]) ? 'a rewind' : 'step ' + stepNo(k); }
function rewName(k) { const c = chainOf(k), t = c[c.length - 1]; return t ? 'step ' + stepNo(t) : 'the start'; }
function pos(id, k) {
  k = Math.min(k, play.steps.length - 1);
  if (branchy()) { const c = chainOf(k); for (let i = c.length - 1; i >= 0; i--) { const m = play.steps[c[i]].moves[id]; if (m) return m; } return null; }
  for (let j = k; j >= 0; j--) { const m = play.steps[j].moves[id]; if (m) return m; }
  return null;
}
function puckState(k) {
  k = Math.min(k, play.steps.length - 1);
  if (branchy()) { const c = chainOf(k); for (let i = c.length - 1; i >= 0; i--) { const p = play.steps[c[i]].puck; if (p) return p; } return null; }
  for (let j = k; j >= 0; j--) { const p = play.steps[j].puck; if (p) return p; }
  return null;
}
// The path a player skates in step k: quadratic curve through a handle h.
function moveGeom(id, k) {
  if (k < 1) return null;
  const m = play.steps[k].moves[id]; if (!m) return null;
  const p0 = pos(id, k - 1); if (!p0) return null;
  const mx = (p0.x + m.x) / 2, my = (p0.y + m.y) / 2;
  const h = { x: mx + (m.bx || 0), y: my + (m.by || 0) };
  return { p0, p1: m, h, c: { x: 2 * h.x - mx, y: 2 * h.y - my } };
}
function bez(g, t) {
  const u = 1 - t;
  return { x: u * u * g.p0.x + 2 * u * t * g.c.x + t * t * g.p1.x, y: u * u * g.p0.y + 2 * u * t * g.c.y + t * t * g.p1.y };
}
function playerAt(id, k, e) { const g = moveGeom(id, k); return g ? bez(g, e) : pos(id, k); }
// Which way a player looks (+1 right, -1 left): the direction of his last
// sideways move, or toward the middle of the ice if he has not moved yet.
// A goalie: the G piece, or an X / O that starts the play standing in the crease.
function isGoalie(id) {
  const tok = play.tokens.find(t => t.id === id); if (!tok) return false;
  if (tok.kind === 'G') return true;
  if (tok.kind !== 'X' && tok.kind !== 'O') return false;
  const p = pos(id, 0), gl = play.zone === 'def' ? RINK_H - 11 : 11;   // goal line
  return !!p && Math.abs(p.x - RINK_W / 2) < 4.6 && Math.abs(p.y - gl) < 6.5;
}
function facing(id, k) {
  if (isGoalie(id)) return 1;   // a goalie is drawn square to the play, he never turns around
  k = Math.min(k, play.steps.length - 1);
  const c = branchy() ? chainOf(k) : null;
  for (let i = c ? c.length - 1 : k; i >= 1; i--) {
    const j = c ? c[i] : i, m = play.steps[j].moves[id];
    if (m) { const p0 = pos(id, j - 1); if (p0 && Math.abs(m.x - p0.x) > 1.5) return m.x > p0.x ? 1 : -1; }
  }
  const p = pos(id, 0);
  return p && p.x > RINK_W / 2 ? -1 : 1;
}
// Table view only. A figure spins on its rod like on a table hockey game: its
// heading is an angle on the ice (0 = stick to the right, PI = to the left,
// PI/2 = toward the camera), and a flat figure shows cos(heading) of its width.
const REL_T = 0.16;                                   // a pass or shot leaves the blade at 16% of the step
const relT = () => view === 'table' ? REL_T : 0;      // the board view releases right away
const wrapAngle = a => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
const smooth = f => f * f * (3 - 2 * f);
// Who lets the puck go in step k, and toward what (a teammate or a spot).
function shotInfo(k) {
  if (k < 1) return null;
  const B = play.steps[k].puck; if (!B) return null;
  const A = puckState(k - 1); if (!A || !A.c || B.c === A.c) return null;
  return { id: A.c, shot: !B.c, to: B.c ? playerAt(B.c, k, ease(PUCK_U)) : { x: B.x, y: B.y } };
}
function headingAt(id, k, t) {
  const h1 = facing(id, k) > 0 ? 0 : Math.PI; if (k < 1) return h1;
  const h0 = facing(id, k - 1) > 0 ? 0 : Math.PI;
  const si = shotInfo(k);
  if (si && si.id === id) {
    // Twist of the rod: wind up away from the target, whip through it (the
    // puck leaves when the blade points at it), follow through, come back.
    const p = playerAt(id, k, ease(REL_T));
    const d = wrapAngle(Math.atan2(si.to.y - p.y, si.to.x - p.x) - h0), s = d < 0 ? -1 : 1, deg = Math.PI / 180;
    const hw = h0 - s * (si.shot ? 75 : 55) * deg, hr = h0 + d, hf = hr + s * (si.shot ? 80 : 40) * deg;
    if (t < 0.10) { const f = t / 0.10; return h0 + (hw - h0) * f * (2 - f); }
    if (t < REL_T) return hw + (hr - hw) * (t - 0.10) / (REL_T - 0.10);
    if (t < 0.22) return hr + (hf - hr) * (t - REL_T) / (0.22 - REL_T);
    if (t < 0.55) return hf + wrapAngle(h1 - hf) * smooth((t - 0.22) / 0.33);
    return h1;
  }
  if (h0 === h1) return h1;
  return h0 + (h1 - h0) * smooth(Math.min(1, t / 0.3));   // turning around
}
// Board view: the puck sits beside its carrier. Table view: on his stick blade,
// which goes around him as he spins.
const FIG_S = 0.82;   // table figures: 11 ft drawing scaled to about 9 ft
function puckOff(id, k, t) {
  if (view !== 'table') return PUCK_OFF;
  const h = headingAt(id, k, t), L = (isGoalie(id) ? 3.3 : 5.3) * FIG_S;
  return { x: L * Math.cos(h), y: L * Math.sin(h) + 0.6 };
}
function carrierPos(id, k, t) { const p = playerAt(id, k, ease(t)), o = puckOff(id, k, t); return { x: p.x + o.x, y: p.y + o.y }; }
function puckRest(k) {
  const s = puckState(k); if (!s) return null;
  if (s.c) { const p = pos(s.c, k); if (!p) return null; const o = puckOff(s.c, k, 1); return { x: p.x + o.x, y: p.y + o.y }; }
  return { x: s.x, y: s.y };
}
// What the puck does on its own in step k: a pass (to a player) or a shot (to a spot).
// A puck has its own speed: a short pass gets there sooner than a long one,
// and a shot goes twice as fast as a pass. PASS_V / SHOT_V are feet per second
// at Normal speed (the play's speed setting slows or hurries them with the
// rest); a very long one still lands by PUCK_U, as every puck did before.
const PASS_V = 70, SHOT_V = 110, PUCK_MIN = 0.07, NORMAL = 1.4;
const flight = (kind, d, r) => Math.min(PUCK_U - r, Math.max(PUCK_MIN, d / ((kind === 'shot' ? SHOT_V : PASS_V) * NORMAL)));
// The net of the half rink, and what counts as a shot at it: a spot inside
// the net is a goal, a spot in the crease is a shot the goalie stops.
function netGeo() {
  const def = play.zone === 'def';
  return { gx: RINK_W / 2, gy: def ? RINK_H - 11 : 11, out: def ? -1 : 1 };
}
function inNet(p) { const n = netGeo(); return Math.abs(p.x - n.gx) < 3.5 && (p.y - n.gy) * n.out < 1 && (p.y - n.gy) * n.out > -4.5; }
function onNet(p) { const n = netGeo(), d = (p.y - n.gy) * n.out; return Math.abs(p.x - n.gx) < 4.5 && d > -4.5 && d < 6.5; }
// During playback the play does not change: what a step's puck does is worked
// out once (it is asked for many times per frame).
// What is worked out once lives on the take being played.
const memo = () => anim && play.lin ? play.memo : null;
function puckMove(k) {
  const m = memo(); if (!m) return puckMove0(k);
  const c = m.pm || (m.pm = {});
  return k in c ? c[k] : (c[k] = puckMove0(k));
}
// r = when it leaves the blade, u = when it gets there (both in step time, 0..1).
function puckMove0(k) {
  if (k < 1) return null;
  const B = play.steps[k].puck; if (!B) return null;
  const A = puckState(k - 1); if (!A) return null;
  // "by" = the player who lets it go; it leaves from where his blade is then.
  const by = A.c || null, r = by ? relT() : 0, from = by ? carrierPos(by, k, r) : puckRest(k - 1);
  if (B.c) {
    if (A.c === B.c) return null;
    // The receiver skates while it comes: where he is when it lands depends on
    // how long it takes, which depends on where he is. Three rounds settle it.
    let u = PUCK_U, to = carrierPos(B.c, k, u);
    for (let i = 0; i < 3; i++) { u = r + flight('pass', dist(from, to), r); to = carrierPos(B.c, k, u); }
    return { kind: 'pass', by, from, to, r, u };
  }
  if (!A.c && A.x === B.x && A.y === B.y) return null;
  const to = { x: B.x, y: B.y };
  return { kind: 'shot', by, from, to, r, u: r + flight('shot', dist(from, to), r), goal: inNet(to), net: onNet(to) };
}
function puckAt(k, t) {
  const S = puckState(k); if (!S) return null;
  if (k < 1) return puckRest(0);
  const pm = puckMove(k);
  if (!pm) return S.c ? carrierPos(S.c, k, t) : { x: S.x, y: S.y };
  if (t >= pm.u) return pm.kind === 'pass' ? carrierPos(S.c, k, t) : pm.to;
  if (t < pm.r) return carrierPos(pm.by, k, t);   // still on the blade during the wind-up
  const f = (t - pm.r) / (pm.u - pm.r);
  // a pass slows a little on the ice; a shot does not have the time to
  return lerp(pm.from, pm.to, pm.kind === 'shot' ? f : 0.5 * f + 0.5 * f * (2 - f));
}
// How high the puck is (feet). A shot at the net leaves the ice: it climbs to
// the top half of the net for a goal, to the goalie's pads for a save, then
// drops. Everything else stays on the ice.
const SHOT_Z = 2.7, SAVE_Z = 1.4, DROP_S = 0.22;
function puckZ(k, t) {
  if (k < 1) return 0;
  const pm = puckMove(k); if (!pm || pm.kind !== 'shot' || !pm.net || t < pm.r) return 0;
  const top = pm.goal ? SHOT_Z : SAVE_Z;
  if (t < pm.u) return top * Math.pow((t - pm.r) / (pm.u - pm.r), 0.8);
  const d = (t - pm.u) * play.speed / DROP_S;
  return d >= 1 ? 0 : top * (1 - d * d);
}
function nearestToken(p, k, r) {
  let best = null, bd = r;
  for (const tok of play.tokens) { const q = pos(tok.id, k); const d = dist(p, q); if (d < bd) { bd = d; best = tok.id; } }
  return best;
}

// ---------------------------------------------------------------- drawing
function drawRink() {
  const RED = '#d63a3a', BLUE = '#2a63c9';
  ctx.save();
  if (play.zone === 'def') { ctx.translate(0, RINK_H); ctx.scale(1, -1); }
  const b = new Path2D();
  b.moveTo(0, 100); b.lineTo(0, 28); b.arc(28, 28, 28, Math.PI, 1.5 * Math.PI);
  b.lineTo(57, 0); b.arc(57, 28, 28, 1.5 * Math.PI, 2 * Math.PI); b.lineTo(85, 100);
  ctx.fillStyle = '#f4f9fc'; ctx.fill(b);
  ctx.save(); ctx.clip(b);
  // centre circle and red line (the bottom edge of the half rink)
  ctx.strokeStyle = BLUE; ctx.lineWidth = 0.3; ctx.beginPath(); ctx.arc(42.5, 100, 15, 0, 2 * Math.PI); ctx.stroke();
  ctx.fillStyle = RED; ctx.fillRect(0, 99.3, 85, 0.7);
  // blue line, goal line
  ctx.fillStyle = BLUE; ctx.fillRect(0, 74.5, 85, 1);
  ctx.fillStyle = RED; ctx.fillRect(0, 10.9, 85, 0.2);
  // trapezoid
  ctx.strokeStyle = RED; ctx.lineWidth = 0.2;
  ctx.beginPath(); ctx.moveTo(31.5, 11); ctx.lineTo(28.5, 0); ctx.moveTo(53.5, 11); ctx.lineTo(56.5, 0); ctx.stroke();
  // faceoff circles and dots
  for (const cx of [20.5, 64.5]) {
    ctx.strokeStyle = RED; ctx.lineWidth = 0.3; ctx.beginPath(); ctx.arc(cx, 31, 15, 0, 2 * Math.PI); ctx.stroke();
    ctx.fillStyle = RED;
    ctx.beginPath(); ctx.arc(cx, 31, 1, 0, 2 * Math.PI); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, 80, 1, 0, 2 * Math.PI); ctx.fill();
  }
  // crease
  ctx.beginPath(); ctx.moveTo(38.5, 11); ctx.lineTo(38.5, 15.5);
  ctx.arc(42.5, 11, 6, Math.atan2(4.5, -4), Math.atan2(4.5, 4), true);
  ctx.lineTo(46.5, 11); ctx.closePath();
  ctx.fillStyle = '#bfe0f7'; ctx.fill(); ctx.strokeStyle = RED; ctx.lineWidth = 0.2; ctx.stroke();
  // net
  ctx.fillStyle = '#e3e9ee'; ctx.strokeStyle = '#a8323a'; ctx.lineWidth = 0.3;
  ctx.beginPath(); ctx.rect(39.5, 7.7, 6, 3.3); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#4b6480'; ctx.lineWidth = 0.6; ctx.stroke(b);
  ctx.restore();
}

function label(str, p, px, color) {
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = '700 ' + px + 'px system-ui, "Segoe UI", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
  ctx.fillText(str, M + p.x * FT, M + p.y * FT + 1);
  ctx.restore();
}
function drawToken(tok, p, alpha) {
  const K = KINDS[tok.kind];
  ctx.save(); ctx.globalAlpha = alpha;
  if (tok.kind === 'X') {
    const r = 1.8, cross = () => { ctx.beginPath(); ctx.moveTo(p.x - r, p.y - r); ctx.lineTo(p.x + r, p.y + r); ctx.moveTo(p.x + r, p.y - r); ctx.lineTo(p.x - r, p.y + r); ctx.stroke(); };
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; cross();
    ctx.strokeStyle = K.color; ctx.lineWidth = 0.85; cross();
  } else if (tok.kind === 'O') {
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.1, 0, 2 * Math.PI);
    ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = K.color; ctx.lineWidth = 0.8; ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(p.x, p.y, TOK_R, 0, 2 * Math.PI);
    ctx.fillStyle = K.color; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 0.25; ctx.stroke();
    label(tok.kind, p, tok.kind.length > 1 ? 25 : 29, K.text || '#fff');
  }
  ctx.restore();
}
function drawPuck(p, alpha) {
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.beginPath(); ctx.arc(p.x, p.y, 0.95, 0, 2 * Math.PI);
  ctx.fillStyle = '#111'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.2; ctx.stroke();
  ctx.restore();
}

function strokePts(pts) {
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
}
function arrowHead(a, b, size, color) {
  ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
  ctx.fillStyle = color; ctx.beginPath();
  ctx.moveTo(size * 0.9, 0); ctx.lineTo(-size * 0.5, size * 0.6); ctx.lineTo(-size * 0.5, -size * 0.6);
  ctx.closePath(); ctx.fill(); ctx.restore();
}
function trimEnd(pts, d) {
  const out = pts.slice();
  while (out.length > 1) {
    const a = out[out.length - 2], b = out[out.length - 1], l = dist(a, b);
    if (l > d) { out[out.length - 1] = lerp(a, b, (l - d) / l); return out; }
    d -= l; out.pop();
  }
  return out;
}
function resample(pts, step) {
  const out = [pts[0]]; let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1]; const b = pts[i]; let d = dist(a, b);
    while (d > 0 && acc + d >= step) { a = lerp(a, b, (step - acc) / d); out.push(a); d = dist(a, b); acc = 0; }
    acc += d;
  }
  return out;
}
// Coaching notation: a wavy line = skating WITH the puck.
function wavy(pts) {
  const S = 0.25, r = resample(pts, S), L = (r.length - 1) * S;
  return r.map((p, i) => {
    const a = r[Math.max(0, i - 1)], b = r[Math.min(r.length - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, n = Math.hypot(dx, dy) || 1, s = i * S;
    const taper = Math.max(0, Math.min(1, s / 1.2, (L - s) / 1.2));
    const o = 0.75 * Math.sin(s * 2 * Math.PI / 3.2) * taper;
    return { x: p.x - dy / n * o, y: p.y + dx / n * o };
  });
}
// Solid = skate, wavy = carry the puck, dashed = pass, double = shot.
function drawArrows(k, alpha) {
  if (k < 1) return;
  ctx.save(); ctx.globalAlpha = alpha; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const A = puckState(k - 1), B = puckState(k);
  for (const tok of play.tokens) {
    const g = moveGeom(tok.id, k); if (!g || dist(g.p0, g.p1) < 0.3) continue;
    const col = KINDS[tok.kind].line || KINDS[tok.kind].color;
    let pts = []; for (let i = 0; i <= 48; i++) pts.push(bez(g, i / 48));
    pts = trimEnd(pts, TOK_R + 1.4); if (pts.length < 2) continue;
    const carrying = !!(A && B && A.c === tok.id && B.c === tok.id);
    ctx.strokeStyle = col; ctx.lineWidth = 0.45;
    strokePts(carrying ? wavy(pts) : pts);
    arrowHead(pts[Math.max(0, pts.length - 3)], pts[pts.length - 1], 1.6, col);
  }
  const pm = puckMove(k);
  if (pm && dist(pm.from, pm.to) > 3.5) {
    const pts = trimEnd([pm.from, pm.to], 2.3);
    ctx.strokeStyle = '#111';
    if (pm.kind === 'pass') {
      ctx.lineWidth = 0.35; ctx.setLineDash([1.2, 0.9]); strokePts(pts); ctx.setLineDash([]);
    } else {
      const dx = pts[1].x - pts[0].x, dy = pts[1].y - pts[0].y, n = Math.hypot(dx, dy) || 1;
      ctx.lineWidth = 0.25;
      for (const s of [-1, 1]) strokePts(pts.map(p => ({ x: p.x - dy / n * 0.32 * s, y: p.y + dx / n * 0.32 * s })));
    }
    arrowHead(pts[0], pts[1], 1.4, '#111');
  }
  ctx.restore();
}
// A label on the board: a ring on its spot, its word in a pill next to it
// (above, or below near the top boards). labBox = that pill, in feet.
const LAB_FONT = '700 26px system-ui, "Segoe UI", sans-serif';
function rrect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function labBox(l) {
  ctx.save(); ctx.font = LAB_FONT; const w = ctx.measureText(labText(l)).width; ctx.restore();
  const hw = (w / 2 + 12) / FT, hh = 20 / FT, up = l.y > 9 ? -1 : 1;
  return { x: Math.max(hw + 0.5, Math.min(RINK_W - hw - 0.5, l.x)), y: l.y + up * (hh + 1.8), hw, hh };
}
function drawLabel(l, alpha) {
  const b = labBox(l), X = v => M + v * FT;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = alpha;
  ctx.beginPath(); ctx.arc(X(l.x), X(l.y), 9, 0, 2 * Math.PI);
  ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#ff9f1c'; ctx.stroke();
  rrect(X(b.x - b.hw), X(b.y - b.hh), 2 * b.hw * FT, 2 * b.hh * FT, 9);
  ctx.fillStyle = '#16212e'; ctx.fill(); ctx.lineWidth = 2.5; ctx.stroke();
  ctx.font = LAB_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
  ctx.fillText(labText(l), X(b.x), X(b.y) + 1);
  ctx.restore();
}
// The label under a click or a tap, among those showing at the current step.
function labelHit(p, grow) {
  const ls = labsAt(cur);
  for (let i = ls.length - 1; i >= 0; i--) {
    const l = ls[i], b = labBox(l);
    if (dist(p, l) < 1.5 + grow || (Math.abs(p.x - b.x) < b.hw + grow / 2 && Math.abs(p.y - b.y) < b.hh + grow / 2)) return l;
  }
  return null;
}
// On the table the word is painted on the ice, lying flat: through the camera
// it leans back like the face-off circles do. Over the few feet of a word the
// perspective is as good as a plain skew, which a canvas can draw.
function drawTableLabels(labs) {
  for (const { l, a } of labs) {
    const O = proj(l.x, l.y, 0); if (!(O.zc > 5)) continue;
    const E = proj(l.x + 1, l.y, 0), U = proj(l.x, l.y - 1, 0);   // one foot to the right, one foot up ice
    ctx.save(); ctx.globalAlpha = a;
    ctx.setTransform(E.x - O.x, E.y - O.y, O.x - U.x, O.y - U.y, O.x, O.y);
    ctx.beginPath(); ctx.arc(0, 0, 1.1, 0, 2 * Math.PI);
    ctx.fillStyle = 'rgba(255,159,28,.25)'; ctx.fill(); ctx.lineWidth = 0.4; ctx.strokeStyle = '#ff9f1c'; ctx.stroke();
    ctx.scale(0.1, 0.1);                                          // tenths of a foot: a 4 ft word is a 40 px font
    ctx.font = '800 40px system-ui, "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    const below = l.y <= 9;                                       // by the far boards the word goes on the near side
    ctx.textBaseline = below ? 'top' : 'alphabetic';
    const y = below ? 20 : -20;
    ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.strokeText(labText(l), 0, y);
    ctx.fillStyle = '#12202f'; ctx.fillText(labText(l), 0, y);
    ctx.restore();
  }
}
function drawSelection(k) {
  if (!sel) return;
  ctx.save(); ctx.strokeStyle = '#ff9f1c'; ctx.lineWidth = 0.3; ctx.setLineDash([0.9, 0.7]);
  if (isLab(sel)) {
    const l = labsAt(k).find(x => x.id === sel);
    if (l) { const b = labBox(l); ctx.strokeRect(b.x - b.hw - 0.6, b.y - b.hh - 0.6, 2 * b.hw + 1.2, 2 * b.hh + 1.2); }
  } else if (sel === 'puck') {
    const p = puckRest(k); if (p) { ctx.beginPath(); ctx.arc(p.x, p.y, 1.9, 0, 2 * Math.PI); ctx.stroke(); }
  } else {
    const p = pos(sel, k); if (p) { ctx.beginPath(); ctx.arc(p.x, p.y, TOK_R + 1, 0, 2 * Math.PI); ctx.stroke(); }
    const g = moveGeom(sel, k);
    if (g && dist(g.p0, g.p1) > 4) {
      ctx.setLineDash([]); ctx.beginPath(); ctx.arc(g.h.x, g.h.y, 0.9, 0, 2 * Math.PI);
      ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke();
    }
  }
  ctx.restore();
}
// What the strip says about step k of the play.
function stripFor(k) {
  const s = play.steps[k];
  if (k === 0) return { label: 'Setup', note: s.note || '' };
  if (isPause(s)) return { label: 'Pause', note: s.note || '' };
  if (isRewind(s)) return { label: 'Rewind', note: s.note || 'Back to ' + rewName(k) };
  return { label: 'Step ' + stepNo(k) + ' / ' + stepNo(play.steps.length - 1), note: s.note || '' };
}
function drawStrip(o) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const y = H - STRIP, st = o.strip || stripFor(o.k), font = 'px system-ui, "Segoe UI", sans-serif';
  ctx.fillStyle = '#111a24'; ctx.fillRect(0, y, W, STRIP);
  if (o.progress != null) { ctx.fillStyle = '#ff9f1c'; ctx.fillRect(0, y, W * o.progress, 4); }
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left'; ctx.fillStyle = '#e6edf3'; ctx.font = '700 26' + font;
  ctx.fillText(play.name || '', M, y + 32, W - 2 * M - 200);
  ctx.fillStyle = '#9fb0c3'; ctx.font = '21' + font;
  ctx.fillText(st.note, M, y + 59, W - 2 * M - 220);
  ctx.textAlign = 'right'; ctx.fillStyle = '#ff9f1c'; ctx.font = '600 22' + font;
  ctx.fillText(st.label, W - M, y + 32);
  ctx.fillStyle = '#5f7186'; ctx.font = '600 15' + font;
  ctx.fillText(play.zone === 'off' ? 'OFFENSIVE ZONE' : 'DEFENSIVE ZONE', W - M, y + 58);
}

// ---------------------------------------------------------------- auto players
// While it plays, the players you gave nothing to do in a step react to the
// puck on their own, so a play does not need a move for all 12 of them:
// - everybody turns to look at the puck (table view);
// - an opponent (X) drifts toward the puck, held to his spot by an elastic;
// - a goalie slides across his crease to stay between the puck and the net.
// A player is "yours" in a step, and left alone, when you gave him a move in it
// or when he has, gets or gives the puck. Everything here depends on the time
// only (never on the previous frame), so the export shows the same thing.
const AUTO_DELAY = 0.25, GOALIE_DELAY = 0.1;   // seconds they react late: the pass beats them
const AUTO_LEASH = 6.5, AUTO_REACH = 25;       // most feet an X drifts; he drifts all of it when the puck is that far
const AUTO_KEEP = 6;                           // feet he stays away from the puck (he does not press the carrier)
const AUTO_LANE = 4.5, AUTO_ROOM = 5;          // feet he stays off a pass or shot line, and off your players
const AUTO_CLEAR = 1;                          // seconds before a pass that he starts clearing its line
const AUTO_TURN = 45 * Math.PI / 180;          // how far a figure turns toward the puck (more would show it edge-on)
const AUTO_N = 20, AUTO_DT = 0.0175;           // smoothing: 41 samples, +-0.35 s around the frame
const AUTO_FADE = 0.35;                        // seconds to hand a player back to you before a step where he is yours
const NO_SHIFT = { x: 0, y: 0 };
function busy(id, k) {
  if (k >= 1 && play.steps[k].moves[id]) return true;
  const S = puckState(k), S0 = k >= 1 ? puckState(k - 1) : null;
  return !!((S && S.c === id) || (S0 && S0.c === id));
}
// How much a player is on his own at time s: 1 = fully, 0 = yours. It goes
// down to 0 just before a step where he is yours and comes back just after.
function autoFree(id, s) {
  let d = Infinity;
  for (let k = 0; k < play.steps.length && d > 0; k++) if (busy(id, k)) {
    const a = k ? LEAD + (k - 1) * (play.speed + GAP) : 0, b = k ? a + play.speed + GAP : LEAD;
    d = Math.min(d, s < a ? a - s : s > b ? s - b : 0);
  }
  return d >= AUTO_FADE ? 1 : smooth(d / AUTO_FADE);
}
function distSeg(p, a, b) {
  const vx = b.x - a.x, vy = b.y - a.y, L = vx * vx + vy * vy;
  const u = L ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / L)) : 0;
  return Math.hypot(p.x - a.x - u * vx, p.y - a.y - u * vy);
}
// Where the puck pulls a goalie at time s, as an offset from his spot: on the
// line from the middle of the goal to the puck, as far out as you placed him.
function goalieShift(home, s) {
  const { gx, gy, out } = netGeo();
  const r = Math.max(2.5, Math.min(6, Math.hypot(home.x - gx, home.y - gy))), lim = 70 * Math.PI / 180;
  const spot = pk => {
    const a = Math.max(-lim, Math.min(lim, Math.atan2(pk.x - gx, Math.max(1, (pk.y - gy) * out))));
    return { x: gx + Math.max(-3.6, Math.min(3.6, r * Math.sin(a))), y: gy + out * r * Math.cos(a) };
  };
  // A shot at the net: from where he stood for the shooter, he pushes across
  // to the line of the shot. On a save he gets there; a goal beats him, he
  // only gets part of the way. He holds that until the puck is played again.
  let sh = null;
  for (const q of netShots()) if (s >= q.tr + GOALIE_DELAY) sh = q;
  if (sh) { const k = frameAt(s).k; for (let j = sh.k + 1; j <= k && sh; j++) if (puckMove(j)) sh = null; }
  if (sh) {
    const a = spot(sh.pm.from), f = sh.pm.from, t = sh.pm.to;
    const u = Math.abs(t.y - f.y) > 0.5 ? Math.max(0, Math.min(1, (a.y - f.y) / (t.y - f.y))) : 1;
    const xi = Math.max(gx - 3.6, Math.min(gx + 3.6, f.x + (t.x - f.x) * u));
    const m = (sh.pm.goal ? GOALIE_BEATEN : 1) * smooth(Math.min(1, (s - sh.tr - GOALIE_DELAY) / GOALIE_PUSH));
    return { x: a.x + (xi - a.x) * m - home.x, y: a.y - home.y };
  }
  let pk = puckAtTime(s - GOALIE_DELAY);
  // Beaten: he stays where the shot left him, he does not chase the puck into his net.
  for (let b = 1; b <= 30 && pk && inNet(pk); b++) pk = puckAtTime(s - GOALIE_DELAY - 0.1 * b);
  if (!pk || inNet(pk)) return NO_SHIFT;
  const p = spot(pk);
  return { x: p.x - home.x, y: p.y - home.y };
}
// The shots at the net of the play, with their times in seconds: tr = off the
// blade, ta = at the net.
function netShots() {
  const m = memo(); if (m && m.shots) return m.shots;
  const out = [];
  for (let k = 1; k < play.steps.length; k++) {
    const pm = puckMove(k);
    if (pm && pm.kind === 'shot' && pm.net) out.push({ k, pm, tr: stepStart(k) + pm.r * play.speed, ta: stepStart(k) + pm.u * play.speed });
  }
  if (m) m.shots = out;
  return out;
}
// How far down a goalie is at time tau: 0 = in his stance, 1 = in the
// butterfly, pads flat on the ice. He goes down as the shot leaves the blade
// (a quick one beats him to it), stays down a second, and gets back up if the
// play goes on.
const GOALIE_BEATEN = 0.55, GOALIE_PUSH = 0.2;
const DROP_REACT = 0.05, DROP_IN = 0.18, DROP_HOLD = 1.0, DROP_UP = 0.45;
function goalieDrop(tau) {
  let d = 0;
  for (const s of netShots()) {
    const a = (tau - s.tr - DROP_REACT) / DROP_IN; if (a <= 0) continue;
    const b = Math.max(0, Math.min(1, (tau - s.ta - DROP_HOLD) / DROP_UP));
    d = Math.max(d, smooth(Math.min(1, a)) * (1 - smooth(b)));
  }
  return d;
}
// The last goal scored by time tau: where it went in and how long ago.
function goalAt(tau) {
  let g = null;
  for (const s of netShots()) if (s.pm.goal && tau >= s.ta) g = { dt: tau - s.ta, x: s.pm.to.x };
  return g;
}
// Same for an opponent: toward the puck, but never onto a pass or shot line
// that is about to be used (lanes), and never onto one of your players.
function skaterShift(id, home, k, t, s, lanes) {
  const pk = puckAtTime(s - AUTO_DELAY); if (!pk) return NO_SHIFT;
  const vx = pk.x - home.x, vy = pk.y - home.y, d = Math.hypot(vx, vy); if (d < 0.01) return NO_SHIFT;
  const m = Math.min(AUTO_LEASH * Math.min(1, d / AUTO_REACH), Math.max(0, d - AUTO_KEEP)); if (m <= 0) return NO_SHIFT;
  const others = [], e = ease(t);
  for (const tok of play.tokens) if (tok.id !== id && tok.kind !== 'X') { const q = playerAt(tok.id, k, e); if (q) others.push(q); }
  // He goes along that line until something is in the way, and stops there
  // (he does not hop over a pass line to the other side of it).
  // A pass line counts from a second before its pass (he clears it in time) to
  // a little after; the rest of the play he may stand on it.
  const laneMin = lanes.map(L => {
    const a = LEAD + (L.k - 1) * (play.speed + GAP), b = a + play.speed;
    const live = s < a ? 1 - (a - s) / AUTO_CLEAR : s > b ? 1 - (s - b) / 0.4 : 1;
    return live <= 0 ? 0 : smooth(live) * Math.min(AUTO_LANE, distSeg(home, L.from, L.to));
  });
  const roomMin = others.map(q => Math.min(AUTO_ROOM, dist(home, q)));
  let ok = 0;
  for (let i = 1; i <= 20; i++) {
    const p = { x: home.x + vx / d * m * i / 20, y: home.y + vy / d * m * i / 20 };
    if (!lanes.every((L, j) => distSeg(p, L.from, L.to) >= laneMin[j]) || !others.every((q, j) => dist(p, q) >= roomMin[j])) break;
    ok = i;
  }
  return ok ? { x: vx / d * m * ok / 20, y: vy / d * m * ok / 20 } : NO_SHIFT;
}
// What a player does on his own at time tau: {x, y} = how far he is from his
// spot, look = the heading that faces the puck, w = how much of it applies
// (1 = left alone, 0 = yours; in between around the start or end of a step).
function autoAt(tok, tau) {
  const goalie = isGoalie(tok.id), shifts = goalie || tok.kind === 'X';
  let x = 0, y = 0, w = 0, hx = 0, hy = 0, sum = 0;
  const lanes = [];
  if (shifts && !goalie) for (let k = 1; k < play.steps.length; k++) { const pm = puckMove(k); if (pm) lanes.push({ k, from: pm.from, to: pm.to }); }
  for (let i = -AUTO_N; i <= AUTO_N; i++) {
    const s = tau + i * AUTO_DT, f = frameAt(s), wi = AUTO_N + 1 - Math.abs(i);
    sum += wi;
    const p = playerAt(tok.id, f.k, ease(f.t)), pk = puckAtTime(s - AUTO_DELAY);
    if (p && pk && dist(p, pk) > 1) {
      // Toward the puck, but no more than AUTO_TURN off his side-on pose, on
      // the side the puck is. When the puck crosses over to his other side the
      // pose flips, and the smoothing turns that into a quick spin on the rod.
      const dx = pk.x - p.x || 1e-6, cap = Math.tan(AUTO_TURN) * Math.abs(dx);
      const a = Math.atan2(Math.max(-cap, Math.min(cap, pk.y - p.y)), dx);
      hx += wi * Math.cos(a); hy += wi * Math.sin(a);
    }
    const free = autoFree(tok.id, s); if (!free) continue;
    w += wi * free;
    if (!shifts) continue;
    const home = pos(tok.id, f.k); if (!home) continue;
    const o = goalie ? goalieShift(home, s) : skaterShift(tok.id, home, f.k, f.t, s, lanes);
    x += wi * free * o.x; y += wi * free * o.y;
  }
  // The play opens on the setup exactly as it was placed: nobody has reacted
  // yet, and nobody moves during the lead-in. They get going with step 1, at
  // the same time and with the same ease as the players it moves.
  const g = play.steps.length > 1 ? ease(Math.max(0, Math.min(1, (tau - LEAD) / play.speed))) / sum : 0;
  return { x: x * g, y: y * g, w: w * g, look: goalie || (!hx && !hy) ? null : Math.atan2(hy, hx) };
}
const autoOn = o => !o.editor && o.tau != null && $('auto').checked;

// ---------------------------------------------------------------- table view
// The same play drawn like a table hockey game: a camera behind our end,
// looking up ice, and flat tin players standing on the ice. The ground uses
// the board coordinates (feet), z is the height above the ice.
// Where the camera stands and looks when it is at rest. In camera words:
// PITCH = the tilt (bigger = looks further down, flatter = smaller),
// CAM_BACK = the dolly (smaller = closer to the play), CAM_UP = the boom (height).
const PITCH = 32 * Math.PI / 180;
const CAM_BACK = 46;                // feet behind the nearest ice it shows
const CAM_UP = 54;                  // feet above the ice
// The camera: a position, a lens (F, cx, cy) and where it points. yaw = turned
// left/right (a pan), pitch = how far down it looks (a tilt). r, f, u are its
// right / forward / up directions on the rink.
const CAM = { x: RINK_W / 2, y: 136, z: CAM_UP, F: 900, cx: 640, cy: 260, yaw: 0, pitch: PITCH, r: null, f: null, u: null };
function aimCamera(yaw, pitch) {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  CAM.yaw = yaw; CAM.pitch = pitch;
  CAM.r = [cy, sy, 0]; CAM.f = [sy * cp, -cy * cp, -sp]; CAM.u = [sy * sp, -cy * sp, cp];
}
aimCamera(0, PITCH);
const WALL_H = 3.8, FIG_SKIN = '#f0c9a4';
// Frame the part of the ice the play uses, once for the whole play: this is
// the straight-on shot, and where the camera stands. O zone: always down to the end boards, and up
// to the blue line or the lowest player. D zone: always our end boards, and as
// far up ice as the highest player.
function frameCamera() {
  // Every take of a play is shot from the same spot: the frame is the whole play's.
  const all = (play.whole || play).steps;
  let lo = RINK_H, hi = 0;
  for (const s of all) for (const id in s.moves) { const p = s.moves[id]; lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); }
  if (lo > hi) { lo = 0; hi = RINK_H; }
  const off = play.zone === 'off';
  const far = off ? 0 : Math.max(0, Math.min(22, lo - 6));
  const near = off ? Math.min(RINK_H, Math.max(80, hi + 8)) : RINK_H;
  CAM.y = near + CAM_BACK; CAM.z = CAM_UP;
  aimCamera(0, PITCH);
  const ratio = (y, z) => { const dy = y - CAM.y, dz = z - CAM.z, zc = dy * CAM.f[1] + dz * CAM.f[2]; return { a: (dy * CAM.u[1] + dz * CAM.u[2]) / zc, zc }; };
  const top = ratio(far, 12), bot = ratio(near, 0), y0 = 22, y1 = H - STRIP - 8;
  // Zoom: as much as the height allows, as long as every spot a player or the
  // puck goes to stays in the frame. Like the game's camera, the corners of
  // the ice nearest to it may fall outside. An empty rink shows all its boards.
  let F = (y1 - y0) / (top.a - bot.a);
  const keep = (x, y, pad) => { F = Math.min(F, (W / 2 - 16) * ratio(y, 0).zc / (Math.abs(x - CAM.x) + pad)); };
  if (play.tokens.length) {
    for (const s of all) {
      for (const id in s.moves) keep(s.moves[id].x, s.moves[id].y, 7);
      const pk = s.puck; if (pk && !pk.c) keep(pk.x, pk.y, 4);
    }
    for (const l of labsOf()) if (l && Number.isFinite(l.x) && Number.isFinite(l.y)) keep(l.x, l.y, 6);
  } else {
    if (off) keep(0, near, 0);
    for (const p of boardOutline()) { const y = ry(p[1]); if (y >= far && y <= near) keep(p[0], y, 0); }
  }
  // The nearest ice sits at the bottom of the frame; what is left on top is the arena.
  CAM.F = F; CAM.cx = W / 2; CAM.cy = y1 + F * bot.a;
  CAM.far = far; CAM.top = y0;   // the far end of the shot, and the row of the frame it sits on
}
// While it plays, the camera follows the puck. Two ways to do it, picked in the
// Camera menu. Both use the puck position averaged over +-0.85 s, both are on
// the puck from the first frame to the last, and neither pans left/right or
// zooms. A still step is shown from the same spot (aimAtPuck).
//
// "Dome": picture a dome over the zone, centred on the spot of the ice the
// resting camera looks at, with the camera sitting on it. The camera slides up
// the dome's middle rib and always looks at the centre (so it stays square to
// the dome): as the puck goes deep it moves forward AND up, and looks further
// down. One number drives it, how far up the dome it is.
// It starts climbing once the puck is DOME_FREE feet deep, DOME per foot after
// that, DOME_MAX at most: with the puck by the net it is high over the slot,
// looking down at about 65 degrees.
const DOME = 1.0 * Math.PI / 180, DOME_FREE = 30, DOME_MAX = 33 * Math.PI / 180;
// The dome itself also rolls forward with the puck (a dolly), so the camera
// gets closer to a deep puck; the players left behind near the blue line then
// drop out of the bottom of the frame. Share of the depth, feet ignored, most feet.
const DOME_ROLL = 0.45, DOME_ROLL_FREE = 14, DOME_ROLL_MAX = 22;
// And the dome is not a perfect ball: it is lower toward the far end, so the
// camera also gets closer to the play as it climbs, up to DOME_IN closer at the
// top of its climb. Kept small enough that the camera always ends up HIGHER
// than it started: getting closer has to come with the climb and the tilt,
// otherwise it reads as a plain zoom.
const DOME_IN = 0.25;
function domeCamera(depth) {
  const roll = Math.max(0, Math.min(DOME_ROLL_MAX, DOME_ROLL * (depth - DOME_ROLL_FREE)));
  const climb = Math.max(0, Math.min(DOME_MAX, DOME * (depth - DOME_FREE)));
  const yc = CAM.y - CAM.z / Math.tan(PITCH) - roll;                           // the dome's centre, on the ice
  const rad = CAM.z / Math.sin(PITCH) * (1 - DOME_IN * smooth(climb / DOME_MAX)), phi = PITCH + climb;
  CAM.y = yc + rad * Math.cos(phi); CAM.z = rad * Math.sin(phi);
  aimCamera(0, phi);
  // Seen from higher, the far end rises in the frame: slide the picture down
  // just enough to keep it in (a lens shift, the camera itself does not turn).
  const top = proj(CAM.x, CAM.far, 12).y;
  if (top < CAM.top) CAM.cy += CAM.top - top;
}
// "Dolly + tilt": the camera keeps its height and follows two ways, both up
// and down the ice only:
// - a DOLLY: when the puck goes deep, away from the camera, the camera rolls
//   forward to stay close to it, and rolls back when the puck comes back;
// - a TILT: from where it stands, it pivots up or down toward the puck.
// Each only goes part of the way and never past the limits below, so the rest
// of the play stays in the picture.
// It never tilts up far enough to push the far end of the ice more than
// SKY_MAX of the frame down from where it rests: above it there is only arena.
// So once it has rolled forward, it looks a little further down than at rest.
const FOLLOW = 0.7, TILT_DOWN = 9 * Math.PI / 180, SKY_MAX = 0.06;
const DOLLY = 0.45, DOLLY_FREE = 14, DOLLY_MAX = 22;   // share of the puck's depth it covers, feet it ignores, most feet it rolls
function puckAtTime(tau) {
  const f = frameAt(Math.max(0, Math.min(totalTime(), tau)));
  return puckAt(f.k, f.t);
}
// The camera of a playback frame: on the puck, from the first frame to the last.
function followCamera(tau) {
  let sx = 0, sy = 0, sw = 0;
  for (let i = -6; i <= 6; i++) {
    const p = puckAtTime(tau + i * 0.14); if (!p) return;
    const w = 7 - Math.abs(i); sx += p.x * w; sy += p.y * w; sw += w;
  }
  const f = frameAt(Math.max(0, Math.min(totalTime(), tau))), e = ease(f.t);
  aimAtPuck(focusFor({ x: sx / sw, y: sy / sw }, tau, id => playerAt(id, f.k, e)));
}
// The camera follows the puck, but the picture belongs to the action of the
// step: the players who skate in it, and the one a pass is going to, have to be
// in it too. actorsAt says how much each one counts at a given time: fully
// during his step, coming in over ACT_RAMP seconds before it and going out as
// long after it, so the camera never jumps when the step changes. The players
// of step 1 count from the very first frame (the opening shot is already the
// right one) and those of the last step until the end.
const ACT_RAMP = 1.0;
function stepStart(j) { return LEAD + (j - 1) * (play.speed + GAP); }
function actorsAt(tau) {
  const w = {}, n = play.steps.length - 1;
  for (let j = 1; j <= n; j++) {
    const a = j === 1 ? -1e9 : stepStart(j), b = j === n ? 1e9 : stepStart(j) + play.speed;
    const x = tau < a ? 1 - (a - tau) / ACT_RAMP : tau > b ? 1 - (tau - b) / ACT_RAMP : 1;
    if (x <= 0) continue;
    const wj = smooth(x), st = play.steps[j], add = id => { w[id] = Math.max(w[id] || 0, wj); };
    for (const id in st.moves) { const g = moveGeom(id, j); if (g && dist(g.p0, g.p1) > 0.5) add(id); }
    const pm = puckMove(j); if (pm && pm.kind === 'pass') add(st.puck.c);
  }
  return w;
}
// Where to aim for a puck at p so that those players are in the frame: at the
// puck if they already are, otherwise as little toward the camera as it takes
// (that backs the camera off and brings it down the dome). at(id) = where a
// player stands. ACT_ROOM feet of ice show under his skates, ACT_SIDE pixels
// beside him.
const ACT_ROOM = 4, ACT_SIDE = 40;
function focusFor(p, tau, at) {
  const w = actorsAt(tau), rest = { y: CAM.y, z: CAM.z, cy: CAM.cy }, near = rest.y - CAM_BACK;
  const reset = () => { CAM.y = rest.y; CAM.z = rest.z; CAM.cy = rest.cy; };
  const dMax = Math.max(0, near - p.y);   // aimed at the nearest ice, the camera is back at rest
  let d = 0;
  for (const id in w) {
    const a = at(id); if (!a) continue;
    const fits = dd => {
      reset(); aimAtPuck({ x: p.x, y: p.y + dd });
      const s = proj(a.x, Math.min(a.y + ACT_ROOM, near), 0);
      return s.zc > 0 && s.y <= H - STRIP && s.x >= ACT_SIDE && s.x <= W - ACT_SIDE;
    };
    if (fits(0)) continue;
    let lo = 0, hi = dMax;
    for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
    d = Math.max(d, w[id] * hi);
  }
  reset(); aimCamera(0, PITCH);
  return { x: p.x, y: p.y + d };
}
// The time a still step stands for: the end of that step (the setup: the start).
function stillTime(k) { return k < 1 ? 0 : stepStart(k) + play.speed; }
// Put the camera where it belongs for a puck at p. Also used for a still step,
// so the picture you see before pressing Play is the one the playback shows.
function aimAtPuck(p) {
  // How deep the puck is past the nearest ice of the resting shot.
  const depth = CAM.y - CAM_BACK - p.y;
  if ($('follow').value === 'dome') return domeCamera(depth);
  // Dolly.
  CAM.y -= Math.max(0, Math.min(DOLLY_MAX, DOLLY * (depth - DOLLY_FREE)));
  // Tilt: how far down the camera must look to see the puck, against how far
  // down it looks at a spot a bit below the middle of the frame when straight on.
  const downP = Math.atan2(CAM.z, Math.hypot(p.x - CAM.x, p.y - CAM.y));
  const downT = PITCH - Math.atan((CAM.cy - (H - STRIP) * 0.6) / CAM.F);
  // The highest it may look: the top of the far end stays near the top of the frame.
  const downFar = Math.atan2(CAM.z - 12, CAM.y - CAM.far);
  const pitchMin = downFar - Math.atan((CAM.top + SKY_MAX * (H - STRIP) - CAM.cy) / CAM.F);
  aimCamera(0, Math.max(pitchMin, PITCH + Math.min(TILT_DOWN, FOLLOW * (downP - downT))));
}
function proj(x, y, z) {
  const dx = x - CAM.x, dy = y - CAM.y, dz = (z || 0) - CAM.z, r = CAM.r, f = CAM.f, u = CAM.u;
  const zc = dx * f[0] + dy * f[1] + dz * f[2], s = CAM.F / zc;
  return { x: CAM.cx + (dx * r[0] + dy * r[1]) * s, y: CAM.cy - (dx * u[0] + dy * u[1] + dz * u[2]) * s, s, zc };
}
const ry = y => play.zone === 'def' ? RINK_H - y : y;   // the rink art is flipped for the D zone
const R = (x, y, z) => proj(x, ry(y), z);
const lwAt = (x, y, ft) => Math.max(1.2, R(x, y, 0).s * ft);
function poly(pts, fill, stroke, lw, open) {
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  if (!open) ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
}
function arcPts(f, cx, cy, r, a0, a1, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push(f(cx + r * Math.cos(a), cy + r * Math.sin(a), 0)); }
  return pts;
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  return 'rgb(' + [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * f)))).join(',') + ')';
}
function boardOutline() {
  const pts = [[0, 100], [0, 28]], rad = Math.PI / 180;
  for (let a = 186; a <= 270; a += 6) pts.push([28 + 28 * Math.cos(a * rad), 28 + 28 * Math.sin(a * rad)]);
  for (let a = 270; a <= 354; a += 6) pts.push([57 + 28 * Math.cos(a * rad), 28 + 28 * Math.sin(a * rad)]);
  pts.push([85, 28], [85, 100]);
  return pts;
}
function drawTableRink() {
  const RED = '#d63a3a', BLUE = '#2a63c9', TAU = 2 * Math.PI;
  // the sheet is a touch bluer far from the camera and brighter close to it, like lit ice
  const far = proj(42.5, 0, 0).y, near = proj(42.5, 100, 0).y, ice = ctx.createLinearGradient(0, far, 0, Math.max(far + 1, near));
  ice.addColorStop(0, '#e4eef6'); ice.addColorStop(0.55, '#f1f7fb'); ice.addColorStop(1, '#fbfdfe');
  poly(boardOutline().map(p => R(p[0], p[1], 0)), ice);
  poly([R(0, 99.3), R(85, 99.3), R(85, 100), R(0, 100)], RED);
  poly(arcPts(R, 42.5, 100, 15, Math.PI, TAU, 40), null, BLUE, lwAt(42.5, 88, 0.3), true);
  poly([R(0, 74.5), R(85, 74.5), R(85, 75.5), R(0, 75.5)], BLUE);
  poly([R(5.8, 10.85), R(79.2, 10.85), R(79.2, 11.15), R(5.8, 11.15)], RED);
  poly([R(31.5, 11), R(28.5, 0)], null, RED, lwAt(30, 5, 0.2), true);
  poly([R(53.5, 11), R(56.5, 0)], null, RED, lwAt(55, 5, 0.2), true);
  for (const cx of [20.5, 64.5]) {
    poly(arcPts(R, cx, 31, 15, 0, TAU, 48), null, RED, lwAt(cx, 31, 0.3));
    poly(arcPts(R, cx, 31, 1, 0, TAU, 14), RED);
    poly(arcPts(R, cx, 80, 1, 0, TAU, 14), RED);
  }
  const crease = [R(38.5, 11), R(38.5, 15.5)].concat(arcPts(R, 42.5, 11, 6, Math.atan2(4.5, -4), Math.atan2(4.5, 4), 12), [R(46.5, 11)]);
  poly(crease, '#bfe0f7', RED, lwAt(42.5, 13, 0.2));
}
// Boards. A wall whose inside face looks at the camera is behind the play;
// the others (our own end boards in the D zone) are drawn last, over it.
function drawWalls(near) {
  const out = boardOutline().map(p => [p[0], ry(p[1])]);
  for (let i = 0; i < out.length - 1; i++) {
    const a = out[i], b = out[i + 1], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    let nx = -(b[1] - a[1]), ny = b[0] - a[0];
    if (nx * (RINK_W / 2 - mx) + ny * (RINK_H / 2 - my) < 0) { nx = -nx; ny = -ny; }
    const inside = nx * (CAM.x - mx) + ny * (CAM.y - my) > 0;
    if (inside === near) continue;
    const q = (h0, h1) => [proj(a[0], a[1], h0), proj(b[0], b[1], h0), proj(b[0], b[1], h1), proj(a[0], a[1], h1)];
    if (near) {
      poly(q(0, WALL_H), 'rgba(150,163,178,.55)');
    } else {
      const g = Math.round(255 * (0.84 + 0.13 * Math.abs(ny) / Math.hypot(nx, ny))), col = 'rgb(' + g + ',' + (g + 3) + ',' + (g + 6) + ')';
      poly(q(WALL_H, WALL_H + 5), 'rgba(150,195,235,.10)', 'rgba(255,255,255,.10)', 1);   // glass
      poly(q(0, WALL_H), col, col, 1);
      poly(q(0, 0.7), '#e8c531', '#e8c531', 1);
    }
    poly([proj(a[0], a[1], WALL_H), proj(b[0], b[1], WALL_H)], null, '#33455c', 2.5, true);
  }
}
// goal = {dt, x}: a puck went in at x, dt seconds ago. The back of the net
// gives where it hit, swings a couple of times and settles.
const NET_GIVE = 1.5, NET_DAMP = 0.3, NET_SWING = 15;   // feet, seconds, radians per second
function drawTableNet(goal) {
  const x0 = 38.5, x1 = 46.5, gl = 11, bk = 7.2, zf = 6, zb = 3.6, mesh = 'rgba(255,255,255,.3)', wire = 'rgba(255,255,255,.85)';
  const give = goal ? NET_GIVE * Math.exp(-goal.dt / NET_DAMP) * Math.cos(goal.dt * NET_SWING) : 0, N = 10;
  // the back panel at height z, pushed back around the puck (nothing at the posts)
  const row = (z, share) => {
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const x = x0 + (x1 - x0) * i / N, e = 2 * i / N - 1;
      const b = goal ? give * share * Math.exp(-Math.pow((x - goal.x) / 2, 2)) * (1 - e * e * e * e) : 0;
      pts.push(R(x, bk - b, z));
    }
    return pts;
  };
  const foot = row(0, 0.6), mid = row(zb * 0.5, 1), top = row(zb, 0.5);
  poly(foot.concat(mid.slice().reverse()), mesh); poly(mid.concat(top.slice().reverse()), mesh);
  poly(foot, null, wire, 1, true); poly(top, null, wire, 1, true);
  poly([foot[0], mid[0], top[0]], null, wire, 1, true); poly([foot[N], mid[N], top[N]], null, wire, 1, true);
  if (Math.abs(give) > 0.03) poly(mid, null, 'rgba(255,255,255,.55)', 1, true);
  poly([R(x0, gl, 0), R(x0, gl, zf), R(x0, bk, zb), R(x0, bk, 0)], mesh, wire, 1);
  poly([R(x1, gl, 0), R(x1, gl, zf), R(x1, bk, zb), R(x1, bk, 0)], mesh, wire, 1);
  poly([R(x0, gl, zf), R(x1, gl, zf)].concat(top.slice().reverse()), mesh, wire, 1);
  ctx.lineCap = 'round';
  poly([R(x0, gl, 0), R(x0, gl, zf), R(x1, gl, zf), R(x1, gl, 0)], null, '#d22f37', Math.max(2.5, R(42.5, gl, 0).s * 0.4), true);
}
// One flat tin player, drawn facing right, feet at the origin, about 11 ft
// tall (table hockey figures are oversized). Three passes: grey edge, white
// tin border, then the colours.
function figureBody(pass, jersey, dark, trim) {
  const edge = pass === 0 ? '#5d6b7d' : pass === 1 ? '#fff' : null, extra = pass === 0 ? 1.3 : pass === 1 ? 0.85 : 0;
  const trace = pts => { ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); };
  const line = (pts, lw, col) => { trace(pts); ctx.lineWidth = lw + extra; ctx.strokeStyle = edge || col; ctx.stroke(); };
  const area = (pts, col) => { trace(pts); ctx.closePath(); ctx.fillStyle = edge || col; ctx.fill(); if (edge) { ctx.lineWidth = extra; ctx.strokeStyle = edge; ctx.stroke(); } };
  const disc = (x, y, r, col) => { ctx.beginPath(); ctx.arc(x, y, r + extra / 2, 0, 2 * Math.PI); ctx.fillStyle = edge || col; ctx.fill(); };
  line([[-0.7, -4.0], [-1.5, -2.3], [-1.9, -0.9]], 1.3, jersey);            // back leg
  line([[0.7, -4.0], [1.5, -2.4], [1.2, -0.9]], 1.4, jersey);               // front leg
  area([[-2.7, -0.25], [-1.2, -0.25], [-1.3, -1.25], [-2.4, -1.25]], '#16181c');   // skates
  area([[0.6, -0.25], [2.4, -0.25], [1.8, -1.25], [0.7, -1.25]], '#16181c');
  line([[-3.0, -0.05], [-1.0, -0.05]], 0.18, '#9aa4ae');
  line([[0.4, -0.05], [2.7, -0.05]], 0.18, '#9aa4ae');
  area([[-1.5, -5.6], [1.5, -5.6], [1.7, -3.7], [0.1, -3.5], [-0.2, -3.9], [-1.7, -3.5]], dark);   // pants
  area([[-1.9, -8.9], [1.9, -8.9], [1.6, -5.4], [-1.6, -5.4]], jersey);     // sweater
  if (pass === 2) line([[-1.65, -6.1], [1.65, -6.1]], 0.4, trim);
  line([[1.6, -8.4], [2.6, -7.0], [2.4, -5.7]], 1.1, jersey);               // far arm
  line([[-0.4, -7.0], [2.4, -5.7], [5.0, -0.35]], 0.32, '#d9a441');         // stick
  line([[5.0, -0.35], [6.4, -0.2]], 0.5, '#2b2f36');
  line([[-1.6, -8.4], [-1.9, -6.9], [-0.4, -7.0]], 1.1, jersey);            // near arm
  disc(2.4, -5.7, 0.6, dark); disc(-0.4, -7.0, 0.6, dark);                  // gloves
  disc(0.2, -10.0, 0.95, FIG_SKIN);                                         // head
  if (pass === 2) { ctx.beginPath(); ctx.arc(0.2, -10.05, 1.03, Math.PI * 1.05, Math.PI * 2.05); ctx.closePath(); ctx.fillStyle = dark; ctx.fill(); }
}
// The goalie: same tin style, but square to the play in his stance, with leg
// pads, blocker and stick on one side, catching glove on the other. "back" =
// we see him from behind (our own goalie in the D zone): no cage on the mask.
// "drop" (0..1) takes him down into the butterfly: the pads go from standing
// to flat on the ice, toes out, and everything above them comes down with him.
const GOALIE_DOWN = 2.9;   // feet (of the drawing) his body comes down
function figureGoalie(pass, jersey, dark, trim, back, drop) {
  const edge = pass === 0 ? '#5d6b7d' : pass === 1 ? '#fff' : null, extra = pass === 0 ? 1.3 : pass === 1 ? 0.85 : 0;
  const PAD = '#e6ebf0', d = drop || 0, dn = GOALIE_DOWN * d;
  const trace = pts => { ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); };
  const line = (pts, lw, col) => { trace(pts); ctx.lineWidth = lw + extra; ctx.strokeStyle = edge || col; ctx.stroke(); };
  const area = (pts, col) => { trace(pts); ctx.closePath(); ctx.fillStyle = edge || col; ctx.fill(); if (edge) { ctx.lineWidth = extra; ctx.strokeStyle = edge; ctx.stroke(); } };
  const disc = (x, y, r, col) => { ctx.beginPath(); ctx.arc(x, y, r + extra / 2, 0, 2 * Math.PI); ctx.fillStyle = edge || col; ctx.fill(); };
  const mix = (a, b) => a.map((q, i) => [q[0] + (b[i][0] - q[0]) * d, q[1] + (b[i][1] - q[1]) * d]);   // standing -> down
  const low = pts => pts.map(q => [q[0], q[1] + dn]);
  area(low([[-1.9, -6.2], [1.9, -6.2], [2.1, -4.0], [-2.1, -4.0]]), dark);                   // pants
  area(mix([[-2.7, -0.1], [-0.25, -0.1], [-0.2, -4.6], [-2.3, -4.9]], [[-5.6, -0.1], [-0.3, -0.1], [-0.3, -2.0], [-5.4, -2.2]]), PAD);   // leg pads
  area(mix([[0.25, -0.1], [2.7, -0.1], [2.3, -4.9], [0.2, -4.6]], [[0.3, -0.1], [5.6, -0.1], [5.4, -2.2], [0.3, -2.0]]), PAD);
  if (pass === 2) {
    line(mix([[-2.5, -1.7], [-0.3, -1.6]], [[-2.0, -0.3], [-2.0, -2.0]]), 0.35, jersey); line(mix([[0.3, -1.6], [2.5, -1.7]], [[2.0, -2.0], [2.0, -0.3]]), 0.35, jersey);
    line(mix([[-2.4, -3.3], [-0.3, -3.2]], [[-3.8, -0.3], [-3.8, -2.1]]), 0.35, jersey); line(mix([[0.3, -3.2], [2.4, -3.3]], [[3.8, -2.1], [3.8, -0.3]]), 0.35, jersey);
  }
  area(low([[-2.5, -9.1], [2.5, -9.1], [2.2, -5.9], [-2.2, -5.9]]), jersey);                 // chest
  if (pass === 2) line(low([[-2.2, -6.5], [2.2, -6.5]]), 0.4, trim);
  line(low([[-2.3, -8.6], [-3.3, -7.0]]), 1.3, jersey);                                      // blocker arm
  line(mix([[2.3, -8.6], [3.5, -7.7]], [[2.3, -8.6 + GOALIE_DOWN], [4.2, -7.3 + GOALIE_DOWN]]), 1.3, jersey);   // glove arm, out when he is down
  const hand = [-3.6, -6.6 + dn], heel = [-2.4 - 0.5 * d, -2.8 + 1.7 * d];                   // the stick stays on the ice
  line([hand, heel], 0.34, '#d9a441');                                                       // stick shaft
  line([heel, [-1.3, -0.6]], 0.85, '#d9a441');                                               // paddle
  line([[-1.3, -0.5], [1.5, -0.3]], 0.7, '#2b2f36');                                         // blade
  area(low([[-4.3, -7.5], [-2.9, -7.5], [-2.9, -5.2], [-4.3, -5.2]]), PAD);                  // blocker
  if (pass === 2) line(low([[-4.1, -6.4], [-3.1, -6.4]]), 0.3, jersey);
  disc(4.1 + 0.7 * d, -8.0 + dn + 0.4 * d, 1.05, dark);                                      // catching glove
  disc(0, -10.1 + dn, 1.05, dark);                                                           // mask
  if (pass === 2 && !back) {
    area(low([[-0.62, -10.55], [0.62, -10.55], [0.5, -9.5], [-0.5, -9.5]]), '#cdd5dd');
    line(low([[-0.55, -10.05], [0.55, -10.05]]), 0.1, '#5d6b7d'); line(low([[0, -10.5], [0, -9.55]]), 0.1, '#5d6b7d');
  }
}
// The ice is a mirror, a dull one: every figure has a faint, squashed copy of
// itself under its skates, toward the camera.
const MIRROR = 0.13, MIRROR_H = 0.5;
function drawFigure(tok, p, face, lean, drop) {
  const K = KINDS[tok.kind], g = proj(p.x, p.y, 0), s = g.s * FIG_S, TAU = 2 * Math.PI;
  const isO = tok.kind === 'O', goalie = isGoalie(tok.id), back = play.zone === 'def';
  const jersey = isO ? '#f5f7fa' : K.color, dark = isO ? '#1d3557' : shade(K.color, 0.6), trim = isO ? '#1d3557' : '#fff';
  const body = pass => { if (goalie) figureGoalie(pass, jersey, dark, trim, back, drop); else figureBody(pass, jersey, dark, trim); };
  const shows = Math.abs(face) > 0.06;
  if (shows) {
    ctx.save(); ctx.translate(g.x, g.y); ctx.scale(s, -s * MIRROR_H); ctx.rotate(lean); ctx.scale(face, 1);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.globalAlpha = MIRROR;
    body(2);
    ctx.restore();
  }
  poly(arcPts(proj, p.x + 0.8, p.y - 0.4, 2.3, 0, TAU, 20), 'rgba(20,30,45,.15)');     // shadow
  // tin base; our players get a ring in their position colour
  poly(arcPts(proj, p.x, p.y, 1.9, 0, TAU, 20), '#eef2f5', K.unique ? K.color : '#a7b2bd', K.unique ? Math.max(2, g.s * 0.3) : 1);
  if (shows) {
    ctx.save(); ctx.translate(g.x, g.y); ctx.scale(s, s); ctx.rotate(lean); ctx.scale(face, 1);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let pass = 0; pass < 3; pass++) body(pass);
    ctx.restore();
  }
  if (K.unique) {   // position tag over the head
    const fs = Math.max(12, s * 1.9), y = g.y - s * (12.7 - (goalie ? GOALIE_DOWN * (drop || 0) : 0));
    ctx.font = '700 ' + fs + 'px system-ui, "Segoe UI", sans-serif';
    const w = ctx.measureText(tok.kind).width + fs * 0.7;
    ctx.beginPath(); ctx.roundRect(g.x - w / 2, y - fs * 0.68, w, fs * 1.3, fs * 0.4);
    ctx.fillStyle = K.color; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = K.text || '#fff';
    ctx.fillText(tok.kind, g.x, y + 1);
  }
}
// z = how high it is: in the air its shadow stays on the ice, lighter and
// further from it.
function drawTablePuck(p, z) {
  const TAU = 2 * Math.PI, h = z || 0;
  poly(arcPts(proj, p.x + 0.35 + 0.3 * h, p.y - 0.2 - 0.15 * h, 1.0, 0, TAU, 16), 'rgba(0,0,0,' + (0.2 / (1 + 0.5 * h)).toFixed(3) + ')');
  poly(arcPts((x, y) => proj(x, y, h), p.x, p.y, 0.9, 0, TAU, 16), '#000');
  poly(arcPts((x, y) => proj(x, y, h + 0.35), p.x, p.y, 0.9, 0, TAU, 16), '#1d1f23', '#4a4f57', 1);
}
// Skate marks: the two blades of every figure cut the ice where it has been
// since the play started. A fresh cut is darker; it dulls in a few seconds but
// stays. Where each one stood is kept per playback (it only depends on time).
const CUT_DT = 1 / 30, CUT_FRESH = 3.5, CUT_HALF = 0.42;
function standsAt(tok, tau, auto) {
  const f = frameAt(tau), p = playerAt(tok.id, f.k, ease(f.t));
  if (!auto || !p) return p;
  const au = autoAt(tok, tau);
  return clampPt({ x: p.x + au.x, y: p.y + au.y });
}
function drawSkateMarks(tau, auto) {
  const mm = memo(); if (!mm) return;
  const c = mm.cuts && mm.cuts.auto === auto ? mm.cuts : (mm.cuts = { auto, pts: {} });
  const n = Math.floor(tau / CUT_DT);
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const tok of play.tokens) {
    const a = c.pts[tok.id] || (c.pts[tok.id] = []);
    for (let i = a.length; i <= n; i++) a.push(standsAt(tok, i * CUT_DT, auto));
    let L = null, Rt = null, band = -1;
    const flush = () => {
      if (L && L.length > 1) {
        const col = 'rgba(96,128,160,' + (0.30 - 0.05 * band).toFixed(2) + ')';
        poly(L, null, col, 1.3, true); poly(Rt, null, col, 1.3, true);
      }
      L = null;
    };
    for (let i = 1; i <= n; i++) {
      const p0 = a[i - 1], p1 = a[i]; if (!p0 || !p1) { flush(); continue; }
      const dx = p1.x - p0.x, dy = p1.y - p0.y, d = Math.hypot(dx, dy);
      if (d < 0.03) { flush(); continue; }
      const b = Math.min(4, Math.floor((tau - i * CUT_DT) / (CUT_FRESH / 4)));
      const nx = -dy / d * CUT_HALF, ny = dx / d * CUT_HALF;
      if (!L || b !== band) { flush(); band = b; L = [proj(p0.x + nx, p0.y + ny, 0)]; Rt = [proj(p0.x - nx, p0.y - ny, 0)]; }
      L.push(proj(p1.x + nx, p1.y + ny, 0)); Rt.push(proj(p1.x - nx, p1.y - ny, 0));
    }
    flush();
  }
  ctx.restore();
}
// The goal light, on the glass behind the net: dark until a goal, then it
// flashes until the end.
function drawGoalLight(goal) {
  const on = goal ? 0.55 + 0.45 * Math.cos(goal.dt * 15) : 0;
  if (play.zone === 'def') {
    // Our own net: its glass is the one the camera looks through, so there is
    // no lamp to show there, only its red on the ice around the net.
    if (on <= 0) return;
    const n = R(42.5, 8, 0), rad = n.s * 15, rg = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, rad);
    rg.addColorStop(0, 'rgba(255,60,50,' + (0.4 * on).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(255,60,50,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(n.x, n.y, rad, 0, 2 * Math.PI); ctx.fill();
    return;
  }
  const zl = WALL_H + 5, c = R(42.5, 0.3, zl); if (c.zc < 5) return;
  const s = c.s;
  if (on > 0) {
    const rg = ctx.createRadialGradient(c.x, c.y - s * 0.8, 0, c.x, c.y - s * 0.8, s * 13);
    rg.addColorStop(0, 'rgba(255,60,50,' + (0.55 * on).toFixed(3) + ')'); rg.addColorStop(1, 'rgba(255,60,50,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(c.x, c.y - s * 0.8, s * 13, 0, 2 * Math.PI); ctx.fill();
  }
  ctx.fillStyle = '#2b3442'; ctx.fillRect(c.x - s * 1.1, c.y - s * 0.5, s * 2.2, s * 0.5);                 // base
  ctx.beginPath(); ctx.arc(c.x, c.y - s * 0.5, s * 0.9, Math.PI, 2 * Math.PI); ctx.closePath();           // lamp
  ctx.fillStyle = on > 0 ? 'rgb(255,' + Math.round(40 + 90 * on) + ',' + Math.round(40 + 60 * on) + ')' : '#6b1a1f';
  ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1; ctx.stroke();
}
// The queued moves of a step, painted on the ice like the slots of the table.
function drawSlots(k, alpha) {
  if (k < 1) return;
  ctx.save(); ctx.globalAlpha = alpha; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const tok of play.tokens) {
    const g = moveGeom(tok.id, k); if (!g || dist(g.p0, g.p1) < 0.3) continue;
    const pts = []; for (let i = 0; i <= 32; i++) { const q = bez(g, i / 32); pts.push(proj(q.x, q.y, 0)); }
    poly(pts, null, KINDS[tok.kind].line || KINDS[tok.kind].color, 4, true);
  }
  const pm = puckMove(k);
  if (pm) { ctx.setLineDash([9, 7]); poly([proj(pm.from.x, pm.from.y, 0), proj(pm.to.x, pm.to.y, 0)], null, '#111', 2.5, true); ctx.setLineDash([]); }
  ctx.restore();
}
function renderTable(o) {
  const k = o.k, t = o.editor ? 1 : o.t, e = ease(t);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  frameCamera();
  if ($('follow').value !== 'off') {
    if (o.editor) { const pr = puckRest(k); if (pr) aimAtPuck(focusFor(pr, stillTime(k), id => pos(id, k))); }
    else if (o.tau != null) followCamera(o.tau);
  }
  const bg = ctx.createRadialGradient(W / 2, H * 0.45, 80, W / 2, H * 0.45, W * 0.75);
  bg.addColorStop(0, '#1c2b44'); bg.addColorStop(1, '#070b12');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const live = !o.editor && o.tau != null, auto = autoOn(o);
  const goal = live ? goalAt(o.tau) : null, drop = live ? goalieDrop(o.tau) : 0, defZone = play.zone === 'def';
  drawTableRink();
  if (live) drawSkateMarks(o.tau, auto);
  drawWalls(false);
  if (!defZone) drawGoalLight(goal);   // behind the net at the far end; in the D zone it is on our own glass, drawn last
  if (o.editor || $('arrows').checked) drawSlots(k, o.editor ? 0.7 : 0.4);
  drawTableLabels(labsShown(o));
  // Everything standing on the ice, far to near (d = distance from the camera).
  const items = [{ d: R(42.5, 11, 0).zc, draw: () => drawTableNet(goal) }];
  for (const tok of play.tokens) {
    // A flat figure shows the part of its width that faces the camera.
    let p = playerAt(tok.id, k, e), h = headingAt(tok.id, k, t);
    if (auto) {
      const au = autoAt(tok, o.tau);
      p = clampPt({ x: p.x + au.x, y: p.y + au.y });
      if (au.look != null) h += au.w * wrapAngle(au.look - h);
    }
    const g = moveGeom(tok.id, k), c = Math.cos(h - CAM.yaw);
    const f = (c < 0 ? -1 : 1) * Math.max(0.1, Math.abs(c));   // edge-on, a tin figure is still a sliver
    const moving = g && t > 0 && t < 1 && dist(g.p0, g.p1) > 0.5;
    const lean = moving ? f * 0.09 * Math.sin(Math.PI * e) + 0.02 * Math.sin(t * 24) : 0;
    items.push({ d: proj(p.x, p.y, 0).zc, draw: () => drawFigure(tok, p, f, lean, drop) });
  }
  const pp = o.editor ? puckRest(k) : puckAt(k, t), pz = o.editor ? 0 : puckZ(k, t);
  if (pp) items.push({ d: proj(pp.x, pp.y, 0).zc - 0.05, draw: () => drawTablePuck(pp, pz) });
  items.sort((a, b) => b.d - a.d).forEach(it => it.draw());
  drawWalls(true);
  if (defZone) drawGoalLight(goal);
  drawStrip(o);
}

// o = {k, editor, clean} for the editor, {k, t, progress} for a playback frame.
function render(o) {
  if (view === 'table') { renderTable(o); return; }
  const k = o.k;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b1118'; ctx.fillRect(0, 0, W, H);
  ctx.setTransform(FT, 0, 0, FT, M, M);
  drawRink();
  if (o.editor) {
    drawArrows(k, 1);
    if (k > 0) {
      for (const tok of play.tokens) { const g = moveGeom(tok.id, k); if (g && dist(g.p0, g.p1) > 0.3) drawToken(tok, g.p0, 0.28); }
      const pm = puckMove(k); if (pm) drawPuck(pm.from, 0.3);
    }
    for (const tok of play.tokens) drawToken(tok, pos(tok.id, k), 1);
    const pr = puckRest(k); if (pr) drawPuck(pr, 1);
    labsShown(o).forEach(x => drawLabel(x.l, x.a));   // a note on the drawing: over the pieces
    if (!o.clean) drawSelection(k);
  } else {
    if ($('arrows').checked) drawArrows(k, 0.4);
    const e = ease(o.t);
    const auto = autoOn(o);
    for (const tok of play.tokens) {
      let p = playerAt(tok.id, k, e);
      if (auto) { const au = autoAt(tok, o.tau); p = clampPt({ x: p.x + au.x, y: p.y + au.y }); }
      drawToken(tok, p, 1);
    }
    const pp = puckAt(k, o.t); if (pp) drawPuck(pp, 1);
    labsShown(o).forEach(x => drawLabel(x.l, x.a));
  }
  drawStrip(o);
}
// The labels of a frame, each with how solid it is (a): the editor shows those
// of its step, a playback frame is told which ones (paint works it out).
const labsShown = o => o.labs || (o.editor ? labsAt(o.k).map(l => ({ l, a: 1 })) : []);
// A pause's note, in big over the picture (screen pixels, any view).
function drawCaption(text, alpha) {
  text = (text || '').trim(); if (!text || alpha <= 0) return;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = Math.min(1, alpha);
  const px = view === 'table' ? 38 : 46, pad = px * 0.65, lh = px * 1.25, maxW = W - 2 * M - 2 * pad - 80;
  ctx.font = '700 ' + px + 'px system-ui, "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const lines = []; let line = '';
  for (const w of text.split(/\s+/)) {
    const t = line ? line + ' ' + w : w;
    if (line && ctx.measureText(t).width > maxW) { lines.push(line); line = w; } else line = t;
  }
  lines.push(line);
  const bw = Math.min(W - 2 * M, Math.max(...lines.map(l => ctx.measureText(l).width)) + 2 * pad), bh = lines.length * lh + pad * 1.3;
  const x = (W - bw) / 2, y = view === 'table' ? H - STRIP - 26 - bh : (H - STRIP) * 0.6 - bh / 2, r = 14;
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + bw, y, x + bw, y + bh, r); ctx.arcTo(x + bw, y + bh, x, y + bh, r);
  ctx.arcTo(x, y + bh, x, y, r); ctx.arcTo(x, y, x + bw, y, r); ctx.closePath();
  ctx.fillStyle = 'rgba(9,14,21,.86)'; ctx.fill(); ctx.strokeStyle = '#ff9f1c'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#fff';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, y + pad * 0.65 + lh * (i + 0.5), bw - pad));
  ctx.restore();
}
// The mark of a tape running backwards, top left.
function drawRewindMark(T) {
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  const px = view === 'table' ? 28 : 36;
  ctx.font = '800 ' + px + 'px system-ui, "Segoe UI", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const text = '\u25C0\u25C0 REWIND', w = ctx.measureText(text).width + px * 1.2, h = px * 1.7, x = M, y = M;
  ctx.fillStyle = 'rgba(9,14,21,.8)'; ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 0.6 + 0.4 * Math.cos(T * 11);
  ctx.fillStyle = '#fff'; ctx.fillText(text, x + px * 0.6, y + h / 2 + 1);
  ctx.restore();
}
function draw() {
  if (anim) return;
  render({ k: cur, editor: true });
  if (isPause(play.steps[cur])) drawCaption(play.steps[cur].note, 1);   // as the playback will show it
}

// ---------------------------------------------------------------- playback
function totalTime() { return LEAD + (play.steps.length - 1) * (play.speed + GAP) + TAIL; }
function frameAt(tau) {
  const n = play.steps.length - 1, d = play.speed;
  if (tau < LEAD || n === 0) return { k: 0, t: 0 };
  const x = tau - LEAD, i = Math.floor(x / (d + GAP));
  if (i >= n) return { k: n, t: 1 };
  return { k: i + 1, t: Math.min(1, (x - i * (d + GAP)) / d) };
}
// What gets played is a SHOW: the play cut into takes. A take is one straight
// run of steps, played with the clock above (tau): everything that depends on
// the time (camera, auto players, goalie, skate marks) only ever sees a plain
// play. A play with no rewind is one take. A rewind ends a take: the same take
// runs backwards, fast, to the step it names, and the next take (the steps up
// to that one, then the ones after the rewind) picks up there. A pause holds
// the clock. The show has its own clock, T, in seconds from its first frame.
const REW_RATE = 3, REW_MIN = 0.9, REW_MAX = 3.2;   // a rewind goes 3x as fast, within these seconds
const REW_BEAT = 0.5;                               // seconds a take stands still before it rewinds, and after
const MIX = 0.35;                                   // seconds the last rewound frame dissolves into the new take
const CAP_FADE = 0.25;                              // seconds a pause's note takes to come and to go
function makeTake(chain) {
  return { name: play.name, zone: play.zone, speed: play.speed, tokens: play.tokens, steps: chain.map(i => play.steps[i]),
    lin: true, map: chain, whole: play, memo: {} };
}
function buildShow() {
  const takes = []; let tk = { chain: [0], line: [0], start: 0, marks: [] };
  for (let j = 1; j < play.steps.length; j++) {
    const s = play.steps[j];
    if (isRewind(s)) {
      let i = tk.chain.length - 1; while (i > 0 && tk.chain[i] > s.rewind) i--;
      tk.end = { step: j, to: i }; takes.push(tk);
      tk = { chain: tk.chain.slice(0, i + 1), line: tk.line.filter(e => e <= tk.chain[i]).concat(j), start: i, marks: [], cut: true };
    } else if (isPause(s)) { tk.marks.push({ at: tk.chain.length - 1, step: j }); tk.line.push(j); }
    else { tk.chain.push(j); tk.line.push(j); }
  }
  takes.push(tk);
  const segs = [], d = play.speed, still = i => i < 1 ? 0 : LEAD + (i - 1) * (d + GAP) + d;
  const add = sg => { if (sg.dur > 0) segs.push(sg); };
  for (const t of takes) {
    const take = makeTake(t.chain), m = t.chain.length - 1;
    let a = still(t.start), first = segs.length;
    take.line = t.line; take.markTau = {};   // for the labels: every step of the take, and when each pause comes
    // Picked up in the middle of the play: a beat on the picture before it goes on (from the start, the lead-in is that beat).
    if (t.cut && t.start > 0) add({ take, a, b: a, dur: REW_BEAT });
    for (const mk of t.marks) {
      const b = Math.max(a, still(mk.at));
      add({ take, a, b, dur: b - a });
      add({ take, a: b, b, dur: pauseSecs(play.steps[mk.step]), hold: mk.step });
      take.markTau[mk.step] = b;
      a = b;
    }
    if (t.end) {
      const b = Math.max(a, still(m) + REW_BEAT), back = still(t.end.to);
      add({ take, a, b, dur: b - a });
      add({ take, a: b, b: back, dur: Math.max(REW_MIN, Math.min(REW_MAX, (b - back) / REW_RATE)), rew: t.end.step });
    } else {
      const b = Math.max(a, LEAD + m * (d + GAP) + TAIL);
      add({ take, a, b, dur: b - a });
    }
    if (t.cut && segs[first]) segs[first].cut = true;
  }
  let T = 0;
  for (const sg of segs) { sg.t0 = T; T += sg.dur; }
  return { segs, total: T };
}
const showTime = () => buildShow().total;
// The labels of a playback frame: those whose step has begun by then in the
// take being played (a rewind passes back over them, and they go). One that
// begins in the step being played comes in over the first part of it.
const LAB_IN = 0.2;
function labsInFrame(take, fr, tau) {
  const on = j => j === 0 || (take.line.includes(j) && (
    isRewind(play.steps[j]) ? true
      : isPause(play.steps[j]) ? take.markTau[j] == null || tau >= take.markTau[j] - 1e-6
        : take.map.indexOf(j) <= fr.k));
  return labsWhen(on).map(l => ({ l, a: l.from > 0 && take.map[fr.k] === l.from ? Math.min(1, fr.t / LAB_IN) : 1 }));
}
// The frozen last frame of a rewind, to dissolve into the take that follows.
const mixCv = document.createElement('canvas');
function paint(T) {
  const sh = anim.show, segs = sh.segs;
  T = Math.max(0, Math.min(sh.total, T));
  let i = segs.length - 1; while (i > 0 && T < segs[i].t0) i--;
  const sg = segs[i], f = Math.max(0, Math.min(1, (T - sg.t0) / sg.dur));
  const tau = sg.a + (sg.b - sg.a) * (sg.rew != null ? smooth(f) : f);
  if (i !== anim.seg) {
    anim.mix = !!sg.cut && anim.seg === i - 1;
    if (anim.mix) { mixCv.width = W; mixCv.height = H; mixCv.getContext('2d').drawImage(cv, 0, 0); }
    anim.seg = i;
  }
  const whole = play;
  let k;
  play = sg.take;
  try {
    const fr = frameAt(tau);
    k = sg.hold != null ? sg.hold : sg.rew != null ? sg.rew : sg.take.map[fr.k];
    play = whole; const strip = stripFor(k), labs = labsInFrame(sg.take, fr, tau); play = sg.take;
    render({ k: fr.k, t: fr.t, tau, progress: sh.total ? T / sh.total : 1, strip, labs });
  } finally { play = whole; }
  if (sg.hold != null) drawCaption(play.steps[sg.hold].note, Math.min(T - sg.t0, sg.t0 + sg.dur - T) / CAP_FADE);
  if (sg.rew != null) drawRewindMark(T);
  if (anim.mix && T - sg.t0 < MIX) {
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1 - (T - sg.t0) / MIX;
    ctx.drawImage(mixCv, 0, 0); ctx.restore();
  }
  if (k !== anim.k) { anim.k = k; document.querySelectorAll('.chip').forEach((c, j) => c.classList.toggle('on', j === k)); }
}
function tick(now) {
  if (!anim) return;
  let T = (now - anim.t0) / 1000;
  const end = anim.show.total;
  if (T >= end) {
    if ($('loop').checked && !anim.rec) { anim.t0 = now; T = 0; }
    else { paint(end); stopPlay(); return; }
  }
  paint(T);
  requestAnimationFrame(tick);
}
function startPlay(opts) {
  if (anim) return;
  sel = null; armed = null;
  anim = { t0: performance.now(), k: -1, seg: -1, show: buildShow(), rec: !!(opts && opts.rec), onDone: opts && opts.onDone };
  refreshUI(); paint(0);
  requestAnimationFrame(tick);
}
function stopPlay() {
  if (!anim) return;
  const a = anim; anim = null;
  if (a.onDone) a.onDone();
  refreshUI();
}

// ---------------------------------------------------------------- export
function download(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const slug = () => (play.name || 'play').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'play';

function exportVideo() {
  if (anim) return;
  if (!window.MediaRecorder || !cv.captureStream) { $('status').textContent = 'This browser cannot record video.'; return; }
  const mime = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(m => MediaRecorder.isTypeSupported(m));
  if (!mime) { $('status').textContent = 'No video format available in this browser.'; return; }
  const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm';
  // A moving camera changes every pixel of every frame, so the bitrate decides
  // the file size. Aim well under Discord's 10 MB upload limit.
  const rec = new MediaRecorder(cv.captureStream(60), { mimeType: mime, videoBitsPerSecond: Math.max(1e6, Math.min(3e6, 28e6 / showTime())) });
  const chunks = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  rec.onstop = () => {
    const blob = new Blob(chunks, { type: mime.split(';')[0] });
    download(blob, slug() + '.' + ext);
    $('status').textContent = 'Saved ' + slug() + '.' + ext + ' (' + Math.round(blob.size / 1024) + ' KB)';
    offerBrowser();
  };
  $('status').textContent = 'Recording ' + showTime().toFixed(1) + ' s...';
  rec.start();
  startPlay({ rec: true, onDone: () => setTimeout(() => rec.stop(), 200) });
}
// Discord may keep a file from leaving an Activity, and says nothing when it
// does: the same play is one press away on the site, where a download works.
function offerBrowser() {
  if (!HOST) return;
  const p = savedNamed(play.name), b = document.createElement('button');
  b.textContent = 'No file? Open it in your browser';
  b.onclick = () => p ? HOST.browser(p.id) : say('Save the play first, then open it in your browser.', true);
  $('status').append(document.createElement('br'), b);
}
function exportPng() {
  if (anim) return;
  render({ k: cur, editor: true, clean: true });
  if (isPause(play.steps[cur])) drawCaption(play.steps[cur].note, 1);
  cv.toBlob(b => { download(b, slug() + (cur ? '-step' + cur : '-setup') + '.png'); draw(); $('status').textContent = ''; offerBrowser(); }, 'image/png');
}

// ---------------------------------------------------------------- editing
function commit() {
  const s = JSON.stringify(play);
  if (s !== lastSnap) {
    undo.push(lastSnap); if (undo.length > 200) undo.shift();
    lastSnap = s;
    if (!tour) try { localStorage.setItem(KEY('current'), s); } catch (e) {}   // the tour works on a scratch play
  }
  refreshUI();
}
function doUndo() {
  if (anim || !undo.length) return;
  lastSnap = undo.pop(); play = JSON.parse(lastSnap);
  cur = Math.min(cur, play.steps.length - 1); sel = null;
  if (!tour) try { localStorage.setItem(KEY('current'), lastSnap); } catch (e) {}
  refreshUI();
}
function setPlay(p) { play = p; cur = 0; sel = null; armed = null; commit(); }
// The table view is 16:9 (it is a video frame); the board keeps its own size.
function setView(v) {
  if (anim || v === view) return;
  view = v; sel = null; armed = null;
  cv.width = v === 'table' ? 1280 : 1080; cv.height = v === 'table' ? 720 : 1330;
  W = cv.width; H = cv.height;
  refreshUI();
}

function place(kind, p) {
  p = clampPt(p);
  if (kind === 'LABEL') {
    // A label belongs to the step it is put down in: it shows from there on.
    if (!Array.isArray(play.labels)) play.labels = [];
    const id = 'L' + play.nextId++;
    play.labels.push({ id, text: 'Cut', x: p.x, y: p.y, from: cur });
    sel = id; armed = null; commit();
    if (!tour) { $('labText').focus(); $('labText').select(); }   // its word is the next thing to type
    return;
  }
  if (kind === 'PUCK') {
    if (puckState(0)) return;
    const near = nearestToken(p, cur, 3.4);
    play.steps[0].puck = near ? { c: near } : { x: p.x, y: p.y };
    sel = 'puck'; armed = null;
  } else {
    const K = KINDS[kind];
    if (K.unique && play.tokens.some(t => t.kind === kind)) return;
    const id = 't' + play.nextId++;
    play.tokens.push({ id, kind });
    play.steps[0].moves[id] = { x: p.x, y: p.y };
    sel = id; if (K.unique) armed = null;
  }
  commit();
}
function removeSelected() {
  if (!sel || anim) return;
  if (isLab(sel)) play.labels = labsOf().filter(l => l && l.id !== sel);
  else if (sel === 'puck') { play.steps.forEach(s => delete s.puck); }
  else {
    const id = sel;
    play.steps.forEach((s, k) => { if (s.puck && s.puck.c === id) { const p = pos(id, k); s.puck = { x: p.x + PUCK_OFF.x, y: p.y + PUCK_OFF.y }; } });
    play.steps.forEach(s => delete s.moves[id]);
    play.tokens = play.tokens.filter(t => t.id !== id);
  }
  sel = null; commit();
}
function hasMoveHere() {
  if (!sel || cur < 1) return false;
  return sel === 'puck' ? !!play.steps[cur].puck : !!play.steps[cur].moves[sel];
}
function clearMove() {
  if (!hasMoveHere() || anim) return;
  if (sel === 'puck') delete play.steps[cur].puck; else delete play.steps[cur].moves[sel];
  commit();
}
// A label stops showing from the current step on ("Clear label"), or shows to
// the end again. Cleared in the very step it was put down in, it is gone.
function clearLabel() {
  const l = isLab(sel) && labOf(sel); if (!l || anim) return;
  if (cur === l.from) { removeSelected(); return; }
  l.to = cur; sel = null; commit();
}
function keepLabel() {
  const l = isLab(sel) && labOf(sel); if (!l || anim) return;
  delete l.to; commit();
}
function setup5v5() {
  const p = fiveOnFive(play.zone); p.name = play.name; p.speed = play.speed;
  setPlay(p);
}
// A starting layout that still is what the page put there (the demo, or a 5v5
// setup of either zone): nothing of the user's is in it.
const shape = p => JSON.stringify({ t: p.tokens, s: p.steps, l: p.labels || [] });
function untouched() {
  const s = shape(play);
  return s === shape(demoPlay()) || s === shape(fiveOnFive('off')) || s === shape(fiveOnFive('def'));
}
// Changing zone on an untouched layout gives that zone's own layout: the demo
// is an offensive play, and in the D zone it would leave the other team's
// goalie at the blue line and our net empty. A play the user worked on keeps
// its pieces where he put them.
function setZone(z) {
  if (anim || play.zone === z) return;
  if (!untouched()) { play.zone = z; commit(); return; }
  const p = z === 'def' ? fiveOnFive('def') : demoPlay();
  p.speed = play.speed;
  if (play.name !== 'New play' && play.name !== demoPlay().name) p.name = play.name;   // a name he typed stays
  setPlay(p);
}
function fiveOnFive(zone) {
  const p = newPlay(); p.zone = zone;
  const add = (kind, x, y) => { const id = 't' + p.nextId++; p.tokens.push({ id, kind }); p.steps[0].moves[id] = { x, y }; return id; };
  if (p.zone === 'off') {
    const lw = add('LW', 12, 38); add('C', 42.5, 26); add('RW', 73, 38); add('LD', 24, 68); add('RD', 61, 68);
    add('X', 30, 24); add('X', 55, 24); add('X', 28, 44); add('X', 57, 44); add('X', 42.5, 56); add('X', 42.5, 14);
    p.steps[0].puck = { c: lw };
  } else {
    add('G', 42.5, 86.5); add('LD', 33, 79); add('RD', 52, 79); add('C', 42.5, 66); add('LW', 22, 50); add('RW', 63, 50);
    const x1 = add('X', 9, 84); add('X', 44, 74); add('X', 74, 64); add('X', 24, 31); add('X', 61, 31);
    p.steps[0].puck = { c: x1 };
  }
  return p;
}

function evPt(e) {
  const r = cv.getBoundingClientRect();
  return { x: ((e.clientX - r.left) * W / r.width - M) / FT, y: ((e.clientY - r.top) * H / r.height - M) / FT };
}
// Send the selected piece to p in the current step (a tap with a finger, same
// result as dragging it there). The puck sticks to a player it lands on.
function moveSelTo(p) {
  if (!sel || anim) return;
  if (isLab(sel)) { const l = labOf(sel), c = clampPt(p); if (l) { l.x = c.x; l.y = c.y; } commit(); return; }
  if (special(cur)) return;   // a pause and a rewind move nothing
  const st = play.steps[cur], q = clampPt(p);
  if (sel === 'puck') {
    const near = nearestToken(q, cur, 3.4);
    st.puck = near ? { c: near } : { x: q.x, y: q.y };
    if (cur > 0) { const A = puckState(cur - 1); if (A && st.puck.c && A.c === st.puck.c) delete st.puck; }
  } else {
    const old = st.moves[sel];
    st.moves[sel] = old && old.bx != null ? { x: q.x, y: q.y, bx: old.bx, by: old.by } : { x: q.x, y: q.y };
    if (cur > 0) { const p0 = pos(sel, cur - 1); if (p0 && dist(q, p0) < 1) delete st.moves[sel]; }
  }
  commit();
}
// The arrows under the rink: one foot at a time. padMode says what they move,
// the piece itself ('pos') or the curve of its path in this step ('bend').
let padMode = 'pos';
function canBend() {
  if (!sel || sel === 'puck' || cur < 1) return false;
  const g = moveGeom(sel, cur); return !!g && dist(g.p0, g.p1) > 4;
}
function canNudge() {
  if (!sel || anim || view === 'table') return false;
  if (isLab(sel)) return !!labOf(sel);
  if (special(cur)) return false;
  if (sel === 'puck') { const s = puckState(cur); return !!s && !s.c; }   // a carried puck follows its player
  return true;
}
function nudge(dx, dy) {
  if (!canNudge()) return;
  const st = play.steps[cur];
  if (isLab(sel)) {
    const l = labOf(sel), q = clampPt({ x: l.x + dx, y: l.y + dy }); l.x = q.x; l.y = q.y;
  } else if (sel === 'puck') {
    const s = puckState(cur), q = clampPt({ x: s.x + dx, y: s.y + dy });
    st.puck = { x: q.x, y: q.y };
  } else if (padMode === 'bend' && canBend()) {
    const m = st.moves[sel], bx = (m.bx || 0) + dx, by = (m.by || 0) + dy;
    if (Math.hypot(bx, by) < 0.5) { delete m.bx; delete m.by; } else { m.bx = bx; m.by = by; }
  } else {
    const p = pos(sel, cur), q = clampPt({ x: p.x + dx, y: p.y + dy }), old = st.moves[sel];
    st.moves[sel] = old && old.bx != null ? { x: q.x, y: q.y, bx: old.bx, by: old.by } : { x: q.x, y: q.y };
    if (cur > 0) { const p0 = pos(sel, cur - 1); if (p0 && dist(q, p0) < 0.3) delete st.moves[sel]; }   // back where he started
  }
  draw();
}
// Hold an arrow and it repeats, faster after a moment; one undo step per press.
let nudgeTimer = null, nudged = false;
function stopNudge() {
  if (nudgeTimer) { clearTimeout(nudgeTimer); nudgeTimer = null; }
  if (nudged) { nudged = false; commit(); }
}
document.querySelectorAll('.nudge').forEach(b => {
  b.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (!canNudge() || nudgeTimer) return;
    const dx = +b.dataset.dx, dy = +b.dataset.dy; let n = 0;
    const go = () => { const f = n > 12 ? 2 : 1; nudge(dx * f, dy * f); nudged = true; n++; nudgeTimer = setTimeout(go, n === 1 ? 350 : 70); };
    go();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => b.addEventListener(ev, stopNudge));
  b.addEventListener('contextmenu', e => e.preventDefault());   // a long press is a hold, not a menu
});

cv.addEventListener('pointerdown', e => {
  if (anim || view === 'table') return;
  // A finger is less precise than a mouse and hides what it touches: bigger
  // targets, and a tap on the ice sends the selected piece there.
  const p = evPt(e), touch = e.pointerType !== 'mouse', grow = touch ? 1.6 : 0, was = sel;
  if (armed) { place(armed, p); return; }
  const frozen = special(cur);   // a pause or a rewind: no piece moves in it, a label still can
  let d = null;
  if (!frozen && sel && sel !== 'puck' && !isLab(sel)) { const g = moveGeom(sel, cur); if (g && dist(g.p0, g.p1) > 4 && dist(p, g.h) < 1.8 + grow) d = { type: 'handle', id: sel }; }
  const pr = frozen ? null : puckRest(cur), dP = pr ? dist(p, pr) : Infinity;
  let hit = null, dT = Infinity;
  for (let i = frozen ? -1 : play.tokens.length - 1; i >= 0; i--) {
    const q = pos(play.tokens[i].id, cur), dq = dist(p, q);
    if (dq < TOK_R + 0.6 + grow && (touch ? dq < dT : !hit)) { hit = { id: play.tokens[i].id, q }; dT = dq; }
  }
  const onPuck = dP < 1.7 + grow && (!touch || dP <= dT);
  if (!d && touch && was === 'puck' && !onPuck) { moveSelTo(p); return; }   // puck selected: tap a player = pass, tap the ice = shot
  if (!d && onPuck) { sel = 'puck'; d = { type: 'puck' }; }
  if (!d && hit) { sel = hit.id; d = { type: 'tok', id: sel, ox: hit.q.x - p.x, oy: hit.q.y - p.y }; }
  if (!d) { const l = labelHit(p, grow); if (l) { sel = l.id; d = { type: 'lab', id: l.id, ox: l.x - p.x, oy: l.y - p.y }; } }
  if (!d && touch && was && (!frozen || isLab(was))) { moveSelTo(p); return; }
  if (!d) sel = null;
  drag = d; if (d) { d.start = p; d.moved = false; d.touch = touch; d.was = was; try { cv.setPointerCapture(e.pointerId); } catch (err) {} }
  refreshUI();
});
cv.addEventListener('pointermove', e => {
  if (!drag) return;
  const p = evPt(e);
  if (!drag.moved && dist(p, drag.start) < (drag.touch ? 2 : 0.5)) return;
  drag.moved = true;
  const st = play.steps[cur];
  if (drag.type === 'tok') {
    const q = clampPt({ x: p.x + drag.ox, y: p.y + drag.oy }), old = st.moves[drag.id];
    st.moves[drag.id] = old && old.bx != null ? { x: q.x, y: q.y, bx: old.bx, by: old.by } : { x: q.x, y: q.y };
  } else if (drag.type === 'handle') {
    const m = st.moves[drag.id], p0 = pos(drag.id, cur - 1);
    const bx = p.x - (p0.x + m.x) / 2, by = p.y - (p0.y + m.y) / 2;
    if (Math.hypot(bx, by) < 1) { delete m.bx; delete m.by; } else { m.bx = bx; m.by = by; }
  } else if (drag.type === 'puck') {
    const q = clampPt(p), near = nearestToken(q, cur, 3.4);
    st.puck = near ? { c: near } : { x: q.x, y: q.y };
  } else if (drag.type === 'lab') {
    const l = labOf(drag.id), q = clampPt({ x: p.x + drag.ox, y: p.y + drag.oy });
    if (l) { l.x = q.x; l.y = q.y; }
  }
  draw();
});
function endDrag() {
  if (!drag) return;
  const d = drag; drag = null;
  if (d.moved && cur > 0) {
    const st = play.steps[cur];
    if (d.type === 'tok') { // dropped back where it started = no move this step
      const m = st.moves[d.id], p0 = pos(d.id, cur - 1);
      if (m && p0 && dist(m, p0) < 1) delete st.moves[d.id];
    } else if (d.type === 'puck') {
      const A = puckState(cur - 1), B = st.puck;
      if (A && B && B.c && A.c === B.c) delete st.puck;
    }
  }
  if (!d.moved && d.touch && d.type !== 'handle' && d.was === sel) sel = null;   // tap the selected piece again = let go of it
  if (d.moved) commit(); else refreshUI();
}
cv.addEventListener('pointerup', endDrag);
cv.addEventListener('pointercancel', endDrag);

// ---------------------------------------------------------------- saved plays
// The team's plays, from the server: {manager, plays: [{id, name, play, rev, by, mine, share, edit, del, at}]}.
// A play is its author's (Dec 28): the team looks at it, and changes it only
// when he shares it to edit (share). Anyone clones it to make his own. He
// deletes it, and so can a manager (del), after a warning that it isn't his.
// Null when they can't be had, and then `away` says why: 'device' (no club, or
// not signed in: this browser keeps them, as it did before Dec 26), 'signin'
// (the same, and a sign-in would change it), 'wait' or 'error'.
let book = null, away = CLUB || HOST ? 'wait' : 'device', whyNot = '', sending = false, sureT = 0, warn = 0;
// What is on the ice came from this saved play: {name, rev}. Saving over it needs its rev.
let opened = null;
function lib() { try { return JSON.parse(localStorage.getItem(KEY('lib')) || '{}'); } catch (e) { return {}; } }
function setLib(l) { try { localStorage.setItem(KEY('lib'), JSON.stringify(l)); } catch (e) {} }
const onDevice = () => !book && away !== 'wait' && away !== 'error';
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
function savedPlays() {
  if (book) return book.plays;
  return onDevice() ? Object.entries(lib()).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([name, p]) => ({ name, play: p, mine: true, edit: true, del: true })) : [];
}
const savedNamed = n => savedPlays().find(p => same(p.name, n));
function setOpened(p) {
  opened = p && p.rev ? { name: p.name, rev: p.rev } : null;
  if (!tour) try { localStorage.setItem(KEY('opened'), JSON.stringify(opened)); } catch (e) {}
}
function say(text, bad) { $('saved').textContent = text; $('saved').classList.toggle('bad', !!bad); }

async function call(method, path, body) {
  if (HOST) return HOST.call(method, path, body);
  const r = await fetch(API + path + '?club=' + encodeURIComponent(CLUB), {
    method, credentials: 'include', cache: 'no-store',
    ...(body ? { headers: { 'Content-Type': 'application/json', 'X-ETT': '1' }, body: JSON.stringify(body) } : {}),
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(out.error || 'HTTP ' + r.status), { status: r.status });
  return out;
}
async function loadBook() {
  if (!CLUB && !HOST) return;
  try { book = await call('GET', '/me/plays'); }
  catch (e) {
    // a team's list already here stays: one lost call is no reason to take it away
    if (book && e.status !== 401 && e.status !== 403) return;
    book = null;
    away = e.status === 401 ? 'signin' : e.status === 403 ? 'device' : 'error';
    whyNot = e.status === 403 ? e.message : '';
  }
  refreshUI();
}
function openPlay(p) {
  let ok = false;
  const was = play;
  try {                                 // a play this page can't draw leaves what was there
    setPlay(JSON.parse(JSON.stringify(p.play))); ok = true;
  } catch (e) { console.error(e); setPlay(was); }
  if (ok) { setOpened(p); say(''); refreshUI(); } else say('That play can\'t be opened.', true);
}
async function savePlay() {
  if (sending || tour) return;
  const name = (play.name || '').trim() || 'Untitled';
  if (onDevice()) {
    const l = lib(); play.name = name; l[name] = play; setLib(l);
    say('Saved on this device.'); refreshUI(); return;
  }
  sending = true; say('Saving...'); refreshUI();
  try {
    const sent = JSON.parse(JSON.stringify(play)); sent.name = name;
    const out = await call('POST', '/me/plays', { name, play: sent, ...(opened && same(opened.name, name) ? { rev: opened.rev } : {}) });
    book = out; away = '';
    const p = out.plays.find(x => x.id === out.saved);
    if (p) { play.name = p.name; commit(); setOpened(p); }
    say('Saved for the team.');
  } catch (e) { failed(e, 'Not saved'); }
  sending = false; refreshUI();
}
function failed(e, what) {
  if (e.status === 401) { say(what + ': your sign-in has ended. Your play stays on this device.', true); book = null; away = 'signin'; }
  else say(e.status ? e.message : what + ': no answer from the server. Try again in a moment.', true);
  if (e.status === 409 || e.status === 404) loadBook();
}
// The first press asks, the second one does it. Somebody else's play (a
// manager's right) takes more than a second press: a warning that says whose
// it is, and a button of its own (sure = that button).
async function deletePlay(sure) {
  const p = savedNamed(play.name);
  if (!p || !p.del || sending || tour) return;
  if (book && !p.mine) {
    if (sure !== true || warn !== p.id) { warn = p.id; refreshUI(); return; }
    warn = 0;
  } else {
    if (!sureT) { sureT = setTimeout(() => { sureT = 0; refreshUI(); }, 4000); refreshUI(); return; }
    clearTimeout(sureT); sureT = 0;
  }
  if (!book) { const l = lib(); delete l[p.name]; setLib(l); say('Deleted.'); refreshUI(); return; }
  sending = true; refreshUI();
  try { book = await call('POST', '/me/plays/delete', { id: p.id }); setOpened(null); say('Deleted. It is still on the rink until you open another.'); }
  catch (e) { failed(e, 'Not deleted'); }
  sending = false; refreshUI();
}
// Somebody else's play can't be changed, unless he shares it to edit: a clone
// can. What is on the rink takes a name nobody has, and the next Save makes it
// a play of your own.
function clonePlay() {
  if (sending || tour || anim || !savedNamed(play.name)) return;
  const base = ((play.name || '').trim() || 'Untitled').replace(/ \(copy( \d+)?\)$/, '');
  let name, n = 1;
  do { const tail = n === 1 ? ' (copy)' : ' (copy ' + n + ')'; name = base.slice(0, 60 - tail.length).trim() + tail; n++; } while (savedNamed(name));
  play.name = name; setOpened(null); commit();
  say('This copy is yours: change it, then Save.');
}
// The author says what his team may do with his play. The play goes as it
// was saved, not as it stands on the rink: this changes the sharing alone.
async function sharePlay(share) {
  const p = savedNamed(play.name);
  if (!book || !p || !p.mine || sending || tour) return;
  sending = true; refreshUI();
  try {
    const out = await call('POST', '/me/plays', { name: p.name, play: p.play, rev: p.rev, share });
    book = out;
    const q = out.plays.find(x => x.id === out.saved);
    if (q && opened && same(opened.name, q.name)) setOpened(q);   // the next Save goes over this version
    say(share === 'edit' ? 'Your team can now change this play.' : 'Your team can only look at this play now.');
  } catch (e) { failed(e, 'Not changed'); }
  sending = false; refreshUI();
}
// The plays this browser kept before the team had a place for them.
async function moveToTeam() {
  if (sending || tour || !book) return;
  sending = true; refreshUI();
  const l = lib(); let moved = 0, why = '';
  for (const name of Object.keys(l)) {
    try {
      const sent = JSON.parse(JSON.stringify(l[name]));
      book = await call('POST', '/me/plays', { name, play: sent });
      delete l[name]; setLib(l); moved++;
      if (same(name, play.name)) setOpened(book.plays.find(x => x.id === book.saved));   // the one on the ice: Save goes on with it
    } catch (e) {
      why = '"' + name + '": ' + (e.status ? e.message : 'no answer from the server.');
      if (!e.status || e.status === 401) break;
    }
  }
  say((moved ? moved + (moved === 1 ? ' play' : ' plays') + ' added to the team. ' : '') + why, !!why);
  sending = false; refreshUI();
}
function refreshBook() {
  const list = savedPlays(), sel = $('lib'), p = savedNamed(play.name), wait = away === 'wait' && !book;
  sel.replaceChildren(new Option(wait ? 'Loading the plays...' : 'Saved plays (' + list.length + ')', ''),
    ...list.map((x, i) => new Option(x.name + (x.by ? ' (' + x.by + ')' : ''), i)));
  sel.disabled = sending || !!anim;
  const locked = !!book && !!p && !p.edit, who = p && p.by ? p.by : 'Somebody else';   // somebody's play, shared to view
  $('btnSave').disabled = sending || wait || !!anim || locked;
  $('btnSave').textContent = away === 'error' && !book ? 'Try again' : 'Save';
  $('btnSave').title = locked ? who + ' shares this play to view. Clone it to change your own copy.' : '';
  $('btnSave').classList.toggle('primary', !locked && !!opened && !!p && same(opened.name, play.name) && JSON.stringify(p.play) !== JSON.stringify(play));
  $('btnClone').disabled = sending || !p || !!anim;
  $('btnClone').classList.toggle('primary', locked);
  $('btnDelPlay').disabled = sending || !p || !p.del || !!anim;
  $('btnDelPlay').textContent = sureT ? 'Sure? Delete it' : 'Delete saved';
  $('btnDelPlay').title = p && !p.del ? 'Only ' + who + ' or a manager can delete this play' : '';
  $('whose').hidden = !book || !p;
  if (book && p) {
    $('whoseText').textContent = p.mine ? 'Your play. Your team can'
      : who + '\'s play, shared to ' + (p.edit ? 'edit: Save changes it for the team.' : 'view. Clone it to change your own copy.');
    $('share').hidden = !p.mine; $('share').disabled = sending || !!anim;
    if (document.activeElement !== $('share')) $('share').value = p.share === 'edit' ? 'edit' : 'view';
  }
  if (warn && (!book || !p || p.id !== warn || p.mine || !!anim)) warn = 0;
  $('delWarn').hidden = !warn;
  if (warn) {
    $('delWarnText').textContent = who + ' made "' + p.name + '". Deleting it takes it away from ' + who
      + ' and from the whole team, and there is no undo.';
    $('btnDelSure').textContent = 'Delete ' + who + '\'s play'; $('btnDelSure').disabled = sending;
  }
  const w = $('where');
  if (book) w.textContent = 'Beta: these plays are the team\'s. Its players and managers see them.';
  else if (wait) w.textContent = 'Beta';
  else if (away === 'error') w.textContent = 'The team\'s plays didn\'t load.';
  else {
    w.textContent = (whyNot ? whyNot + ' ' : 'Beta: ') + (whyNot ? 'Yours are' : 'your plays are') + ' saved on this device only.';
    if (away === 'signin') {
      const a = document.createElement('a');
      a.href = API + '/auth/login?return=/playbook/'; a.textContent = 'Sign in with Discord';
      a.onclick = () => { try { sessionStorage.setItem('playbook.back', location.pathname + location.search); } catch (e) {} };
      w.append(' ', a, ' to share them with your team.');
    }
  }
  const mine = book ? Object.keys(lib()).length : 0;
  $('btnMove').hidden = !mine; $('btnMove').disabled = sending;
  $('btnMove').textContent = 'Add the ' + (mine === 1 ? 'play' : mine + ' plays') + ' saved on this device to the team';
}

// ---------------------------------------------------------------- UI
function refreshUI() {
  const chips = $('chips'); chips.innerHTML = '';
  const shown = anim ? anim.k : cur;
  play.steps.forEach((s, k) => {
    const b = document.createElement('button');
    b.className = 'chip' + (k === shown ? ' on' : '') + (isPause(s) ? ' pause' : isRewind(s) ? ' rewind' : '');
    b.textContent = k === 0 ? 'Setup' : isPause(s) ? '\u275A\u275A' : isRewind(s) ? '\u25C0\u25C0' : stepNo(k);
    if (isPause(s)) b.title = 'Pause, ' + pauseSecs(s) + ' s' + (s.note ? ': ' + s.note : '');
    if (isRewind(s)) b.title = 'Rewind to ' + rewName(k);
    b.onclick = () => { if (anim) return; cur = k; sel = null; refreshUI(); };
    chips.appendChild(b);
  });
  $('btnPlay').innerHTML = anim ? (anim.rec ? '&#9632; Recording' : '&#9632; Stop') : '&#9654; Play';
  $('btnDelStep').disabled = cur === 0 || !!anim;
  $('btnAddStep').disabled = $('btnAddPause').disabled = $('btnAddRewind').disabled = !!anim;
  // What a pause or a rewind is set to, under the timeline.
  const here = play.steps[cur], pz = isPause(here), rw = isRewind(here);
  $('stepOpts').hidden = !(pz || rw) || !!anim;
  $('pauseSecs').hidden = !pz; $('rewTo').hidden = !rw;
  $('optLabel').textContent = pz ? 'Hold the picture for' : rw ? 'Run the play backwards to' : '';
  if (pz) {
    const v = String(pauseSecs(here)), sl = $('pauseSecs');
    if (![...sl.options].some(o => o.value === v)) sl.add(new Option(v + ' seconds', v));
    sl.value = v;
  }
  if (rw) {
    // Only the steps of the take it ends can be gone back to.
    const c = chainOf(cur - 1), to = chainOf(cur);
    $('rewTo').innerHTML = c.map(j => '<option value="' + j + '">' + (j ? 'the end of step ' + stepNo(j) : 'the start (Setup)') + '</option>').join('');
    $('rewTo').value = String(to[to.length - 1]);
  }
  $('note').placeholder = pz ? 'Note shown in big on the screen during the pause'
    : rw ? 'Note for the rewind (optional)' : 'Note for this step (shown under the rink and in the video)';
  $('btnUndo').disabled = !undo.length || !!anim;
  document.querySelectorAll('.pal').forEach(b => {
    const kind = b.dataset.kind;
    b.disabled = view === 'table' || (kind === 'LABEL' ? false : kind === 'PUCK' ? !!puckState(0) : !!(KINDS[kind].unique && play.tokens.some(t => t.kind === kind)));
    b.classList.toggle('armed', armed === kind);
  });
  $('vBoard').classList.toggle('on', view === 'board');
  $('vTable').classList.toggle('on', view === 'table');
  $('btn5v5').disabled = view === 'table';
  $('zOff').classList.toggle('on', play.zone === 'off');
  $('zDef').classList.toggle('on', play.zone === 'def');
  if (document.activeElement !== $('note')) $('note').value = play.steps[cur].note || '';
  if (document.activeElement !== $('name')) $('name').value = play.name || '';
  $('speed').value = String(play.speed);
  const tok = sel && sel !== 'puck' ? play.tokens.find(t => t.id === sel) : null;
  const lab = isLab(sel) ? labsAt(cur).find(l => l.id === sel) || null : null;
  if (isLab(sel) && !lab) sel = null;   // not showing at this step: nothing to hold on to
  $('selName').textContent = lab ? 'Label, from ' + stepName(lab.from) + (lab.to != null ? ', cleared at ' + stepName(lab.to) : '') : sel === 'puck' ? 'Puck' : tok ? tok.kind : 'Nothing selected';
  $('labText').hidden = !lab; if (lab && document.activeElement !== $('labText')) $('labText').value = lab.text || '';
  $('btnClearMove').hidden = !!lab; $('btnClearLab').hidden = !lab; $('btnKeepLab').hidden = !lab || lab.to == null;
  $('btnClearLab').disabled = !!anim || !lab || lab.from === cur;
  $('btnRemove').disabled = !sel;
  $('btnClearMove').disabled = !hasMoveHere();
  if (!canBend()) padMode = 'pos';
  const nudgeOk = canNudge();
  document.querySelectorAll('.nudge').forEach(b => { b.disabled = !nudgeOk; });
  $('btnCurve').disabled = !canBend() || !!anim; $('btnCurve').classList.toggle('on', padMode === 'bend');
  $('btnDone').disabled = !sel || !!anim;
  $('padName').textContent = !sel ? 'No piece selected' : lab ? 'Label' : sel === 'puck' ? (nudgeOk ? 'Puck' : 'Puck (carried)') : (tok ? tok.kind : '') + (padMode === 'bend' ? ' curve' : '');
  refreshBook();
  let hint;
  const finger = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  if (anim) hint = '';
  else if (view === 'table') hint = 'Table hockey view: watch and export. Switch to Board to move pieces.';
  else if (armed) hint = (finger ? 'Tap' : 'Click') + ' the rink to place ' + (armed === 'LABEL' ? 'a label: it shows from this step on' : armed === 'PUCK' ? 'the puck (on a player = he carries it)' : armed) + (finger ? '.' : '. Esc to cancel.');
  else if (lab) hint = 'Label: ' + (finger ? 'tap the ice to move it' : 'drag it where it goes') + ', type its word in Selection. On a later step, Clear label takes it off from there.';
  else if (!play.tokens.length) hint = finger ? 'Pick a piece below and tap the rink, or hit 5v5 setup.' : 'Pick a piece on the right and click the rink, or hit 5v5 setup.';
  else if (pz) hint = 'Pause: the picture holds and the note below shows in big. Nothing moves in it.';
  else if (rw) hint = 'Rewind: the play runs backwards to ' + rewName(cur) + '. Add steps after it to show another way it can go.';
  else if (finger && sel === 'puck') hint = 'Puck: tap a player to pass it to him, tap the ice for a shot. Tap the puck again to let go.';
  else if (finger && sel) hint = 'Tap the ice to send him there, then the arrows to fine-tune.' + (canBend() ? ' Curve = the arrows bend his path.' : '');
  else if (finger) hint = (cur === 0 ? 'Setup: ' : 'Step ' + stepNo(cur) + ': ') + 'tap a player or the puck to pick it up.';
  else if (cur === 0) hint = 'Setup: drag pieces where the play starts, then + Step to queue the first moves.';
  else hint = 'Step ' + stepNo(cur) + ': drag a player to queue a skate. Drag the puck onto a player for a pass, anywhere else for a shot. White dot = curve the path.';
  $('hint').textContent = hint;
  draw();
}

PALETTE.forEach(kind => {
  const b = document.createElement('button');
  b.className = 'pal'; b.dataset.kind = kind;
  const sw = kind === 'PUCK' ? '#111' : kind === 'O' ? '#fff' : kind === 'LABEL' ? '#ff9f1c' : KINDS[kind].color;
  b.innerHTML = '<i style="background:' + sw + '"></i>' + (kind === 'PUCK' ? 'Puck' : kind === 'LABEL' ? 'Label' : kind);
  if (kind === 'LABEL') b.title = 'A word pinned to a spot of the ice (Cut, Screen...), from the step you put it in';
  b.addEventListener('pointerdown', e => {
    if (b.disabled || anim) return;
    armed = armed === kind ? null : kind;
    palDrag = { kind };
    refreshUI();
  });
  $('palette').appendChild(b);
});
// Dragging a piece from the palette straight onto the rink also works.
window.addEventListener('pointerup', e => {
  if (!palDrag) return;
  const pd = palDrag; palDrag = null;
  if (document.elementFromPoint(e.clientX, e.clientY) === cv) { armed = pd.kind; place(pd.kind, evPt(e)); }
});

$('btnPlay').onclick = () => anim ? stopPlay() : startPlay();
$('btnAddStep').onclick = () => { play.steps.push({ moves: {}, note: '' }); cur = play.steps.length - 1; commit(); };
$('btnAddPause').onclick = () => { play.steps.push({ moves: {}, note: '', pause: 3 }); cur = play.steps.length - 1; commit(); if (!tour) $('note').focus(); };
$('btnAddRewind').onclick = () => { play.steps.push({ moves: {}, note: '', rewind: 0 }); cur = play.steps.length - 1; commit(); };
$('pauseSecs').onchange = e => { if (isPause(play.steps[cur])) { play.steps[cur].pause = +e.target.value; commit(); } };
$('rewTo').onchange = e => { if (isRewind(play.steps[cur])) { play.steps[cur].rewind = +e.target.value; commit(); } };
$('btnDelStep').onclick = () => {
  if (cur < 1) return;
  play.steps.splice(cur, 1);
  // the steps after it moved up one: the rewinds that named them follow
  play.steps.forEach(s => { if (isRewind(s) && s.rewind >= cur) s.rewind = Math.max(0, s.rewind - 1); });
  // a label put down in that step goes with it; the others follow their steps
  play.labels = labsOf().filter(l => l && l.from !== cur);
  play.labels.forEach(l => { if (l.from > cur) l.from--; if (l.to != null && l.to > cur) l.to--; if (l.to != null && l.to >= play.steps.length) delete l.to; });
  cur = Math.min(cur, play.steps.length - 1); commit();
};
$('btnUndo').onclick = doUndo;
$('zOff').onclick = () => setZone('off');
$('zDef').onclick = () => setZone('def');
$('vBoard').onclick = () => setView('board');
$('vTable').onclick = () => setView('table');
$('btn5v5').onclick = setup5v5;
$('btnCurve').onclick = () => { if (canBend()) { padMode = padMode === 'bend' ? 'pos' : 'bend'; refreshUI(); } };
$('btnDone').onclick = () => { sel = null; refreshUI(); };
$('btnRemove').onclick = removeSelected;
$('btnClearMove').onclick = clearMove;
$('btnClearLab').onclick = clearLabel;
$('btnKeepLab').onclick = keepLabel;
$('labText').oninput = e => { const l = labOf(sel); if (l) { l.text = e.target.value; draw(); } };
$('labText').onchange = commit;
$('btnVideo').onclick = exportVideo;
$('btnPng').onclick = exportPng;
$('btnNew').onclick = () => { setOpened(null); say(''); setPlay(newPlay()); };
$('btnDemo').onclick = () => { setOpened(null); say(''); setPlay(demoPlay()); };
$('btnSave').onclick = () => { if (away === 'error' && !book) { away = 'wait'; refreshUI(); loadBook(); } else savePlay(); };
$('btnDelPlay').onclick = () => deletePlay();
$('btnDelSure').onclick = () => deletePlay(true);
$('btnDelKeep').onclick = () => { warn = 0; refreshUI(); };
$('btnClone').onclick = clonePlay;
$('share').onchange = e => { e.target.blur(); sharePlay(e.target.value); };
$('btnMove').onclick = moveToTeam;
$('lib').onchange = e => { const p = savedPlays()[e.target.value]; if (p && e.target.value !== '') openPlay(p); };
$('speed').onchange = e => { play.speed = parseFloat(e.target.value); commit(); };
$('follow').onchange = () => draw();   // a still step is shown from the camera's spot
$('note').oninput = e => { play.steps[cur].note = e.target.value; draw(); };
$('note').onchange = commit;
$('name').oninput = e => { play.name = e.target.value; draw(); };
$('name').onchange = commit;
// back on the page: what the others saved meanwhile
document.addEventListener('visibilitychange', () => { if (!document.hidden && !sending && book) loadBook(); });

window.addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(); }
  else if (e.key === ' ') { e.preventDefault(); anim ? stopPlay() : startPlay(); }
  else if (anim) return;
  else if (e.key === 'Escape') { armed = null; sel = null; refreshUI(); }
  else if (e.key === 'ArrowRight') { cur = Math.min(play.steps.length - 1, cur + 1); sel = null; refreshUI(); }
  else if (e.key === 'ArrowLeft') { cur = Math.max(0, cur - 1); sel = null; refreshUI(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { if (isLab(sel) || cur === 0) removeSelected(); else clearMove(); }
});

// ---------------------------------------------------------------- tour
// "How it works": the page shows itself. A pointer of its own (an arrow for a
// mouse, a fingertip for a phone) works the real controls on a scratch play:
// real pointer events on the rink, real clicks on the buttons, so what it
// shows is what the page does. Your play is put aside when it starts and
// comes back untouched when it ends, whichever way it ends.
const TOUR_STOP = {};
const TOUR_ARROW = '<svg width="24" height="30" viewBox="0 0 24 30"><path d="M2 2 L2 23 L7.5 18 L11.5 27 L15 25.5 L11 16.5 L18.5 16.5 Z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
function tourKit(T) {
  const g = $('ghost'), touch = T.mode === 'touch';
  let gx = innerWidth / 2, gy = innerHeight * 0.55;
  const put = () => { g.style.transform = 'translate(' + gx + 'px,' + gy + 'px)'; };
  const live = () => { if (T.dead) throw TOUR_STOP; };
  const frame = () => new Promise(r => requestAnimationFrame(r));
  const wait = async ms => { const t0 = performance.now(); while (performance.now() - t0 < ms) { await frame(); live(); } };
  const glide = async (x, y, ms, each) => {
    const x0 = gx, y0 = gy, t0 = performance.now();
    for (;;) {
      await frame(); live();
      const f = Math.min(1, (performance.now() - t0) / ms), e = ease(f);
      gx = x0 + (x - x0) * e; gy = y0 + (y - y0) * e; put();
      if (each) each(gx, gy);
      if (f >= 1) return;
    }
  };
  const fire = (type, x, y, el) => (el || cv).dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 77,
    pointerType: touch ? 'touch' : 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
  // Keep what it is about to touch in sight, clear of the bar (a phone scrolls).
  const see = async (y0, y1) => {
    const top = 56, bot = $('tourBar').getBoundingClientRect().top - 10;
    if (y0 >= top && y1 <= bot) return;
    const before = window.scrollY;
    window.scrollBy({ top: (y0 + y1) / 2 - (top + bot) / 2, behavior: 'smooth' });
    await wait(120);
    if (window.scrollY !== before) await wait(420);   // nothing to scroll (a desktop): no wait
  };
  const ice = (x, y) => { const r = cv.getBoundingClientRect(); return { x: r.left + (M + x * FT) * r.width / W, y: r.top + (M + y * FT) * r.height / H }; };
  const mid = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  const go = pt => glide(pt.x, pt.y, Math.max(380, Math.min(900, Math.hypot(pt.x - gx, pt.y - gy) * 1.5)));
  const down = () => g.classList.add('down'), up = () => g.classList.remove('down');
  const elSee = async el => { const r = el.getBoundingClientRect(); await see(r.top, r.bottom); };
  const iceSee = async (x, y) => { const p = ice(x, y); await see(p.y - 70, p.y + 70); return ice(x, y); };
  g.className = T.mode; g.innerHTML = (touch ? '' : TOUR_ARROW) + '<i class="ring"></i>'; g.hidden = false; put();
  return {
    wait,
    say: (n, text) => { $('tourN').textContent = n; $('tourText').textContent = text; },
    // press a control of the page (hold = how long, for an arrow that repeats)
    press: async (el, hold) => {
      await elSee(el); await go(mid(el)); el.classList.add('tour-hot'); await wait(240);
      const c = mid(el); down();
      if (el.classList.contains('nudge')) { fire('pointerdown', c.x, c.y, el); await wait(hold || 140); fire('pointerup', c.x, c.y, el); }
      else { await wait(140); el.click(); }
      up(); await wait(340); el.classList.remove('tour-hot');
    },
    // a piece of the palette: it answers to the press itself, not to a click
    pick: async el => {
      await elSee(el); await go(mid(el)); el.classList.add('tour-hot'); await wait(240);
      const c = mid(el); down(); fire('pointerdown', c.x, c.y, el); await wait(140); fire('pointerup', c.x, c.y, el);
      up(); await wait(340); el.classList.remove('tour-hot');
    },
    // words typed in a field, a letter at a time (no focus: a phone would open its keyboard)
    type: async (el, text) => {
      await elSee(el); await go(mid(el)); el.classList.add('tour-hot'); await wait(260);
      for (let i = 1; i <= text.length; i++) { el.value = text.slice(0, i); el.dispatchEvent(new Event('input', { bubbles: true })); await wait(60); }
      el.dispatchEvent(new Event('change', { bubbles: true })); await wait(650); el.classList.remove('tour-hot');
    },
    // point at a control without pressing it
    show: async (el, ms) => { await elSee(el); await go(mid(el)); el.classList.add('tour-hot'); await wait(ms); el.classList.remove('tour-hot'); },
    // a tap on the ice, at a spot given in feet
    tap: async (x, y) => {
      const p = await iceSee(x, y); await go(p); await wait(170);
      down(); fire('pointerdown', p.x, p.y); await wait(130); fire('pointerup', p.x, p.y); up(); await wait(400);
    },
    // press, drag, let go
    drag: async (x0, y0, x1, y1) => {
      const a = await iceSee(x0, y0); await go(a); await wait(220);
      down(); fire('pointerdown', a.x, a.y); await wait(220);
      const b = ice(x1, y1);
      await glide(b.x, b.y, Math.max(750, Math.hypot(b.x - a.x, b.y - a.y) * 3.2), (x, y) => fire('pointermove', x, y));
      await wait(180); fire('pointerup', b.x, b.y); up(); await wait(440);
    },
    played: async () => { await wait(300); while (anim) { await frame(); live(); } await wait(300); }
  };
}
// The end of both tours: a pause on a note, a rewind and another way to go,
// the whole thing played, then where it is kept. to = the teammate the other
// way passes to; pass = how this pointer makes a pass.
async function tourEnding(k, to, pass) {
  k.say('9/12', '+ Pause: the play holds on a note, in big');
  await k.press($('btnAddPause')); await k.type($('note'), 'If RW is covered:');
  k.say('10/12', '+ Rewind: back to the start, for another way');
  await k.press($('btnAddRewind'));
  k.say('11/12', 'The next step goes on from there');
  await k.press($('btnAddStep')); await pass(puckRest(cur), to);
  k.say('12/12', 'Table hockey, then Play');
  await k.press($('vTable')); await k.press($('btnPlay')); await k.played();
  k.say('', 'Video makes an MP4 of it');
  await k.show($('btnVideo'), 1700);
  k.say('', 'Save keeps the play');
  await k.show($('btnSave'), 1700);
  k.say('', 'Opened from your team, Save shares it: players and managers find it here');
  await k.show($('lib'), 3200);
}
// With a mouse: everything is a drag.
async function tourMouse(T) {
  const k = tourKit(T);
  k.say('1/12', 'Start from a 5v5 setup');
  await k.wait(600); await k.press($('btn5v5'));
  k.say('2/12', 'Drag the pieces where the play starts');
  await k.drag(24, 68, 19, 60);
  k.say('3/12', '+ Step: every step is one move');
  await k.press($('btnAddStep'));
  k.say('4/12', 'Drag a player: he skates there');
  await k.drag(73, 38, 63, 27);
  k.say('5/12', 'Drag the white dot: his path curves');
  await k.drag(68, 32.5, 72.5, 28);
  k.say('6/12', 'Drag the puck onto a teammate: a pass');
  const p1 = puckRest(1); await k.drag(p1.x, p1.y, 63, 27);
  k.say('7/12', 'Label, then a spot: a word on the ice, from this step on');
  await k.pick(document.querySelector('.pal[data-kind="LABEL"]')); await k.tap(76, 21);
  await k.type($('labText'), 'Cut here');
  k.say('8/12', 'New step. Puck into the net: a shot');
  await k.press($('btnAddStep'));
  const p2 = puckRest(2); await k.drag(p2.x, p2.y, 43.5, 9.4);
  await tourEnding(k, { x: 19, y: 60 }, (a, b) => k.drag(a.x, a.y, b.x, b.y));
}
// With a finger: tap what you want, tap where it goes, the arrows fine-tune.
async function tourTouch(T) {
  const k = tourKit(T), arrow = (dx, dy) => document.querySelector('.nudge[data-dx="' + dx + '"][data-dy="' + dy + '"]');
  k.say('1/12', 'Start from a 5v5 setup');
  await k.wait(600); await k.press($('btn5v5'));
  k.say('2/12', '+ Step: every step is one move');
  await k.press($('btnAddStep'));
  k.say('3/12', 'Tap a player, then the ice: he skates there');
  await k.tap(73, 38); await k.tap(63, 29);
  k.say('4/12', 'Arrows fine-tune. Curve bends his path');
  await k.press(arrow(0, -1)); await k.press(arrow(0, -1));
  await k.press($('btnCurve')); await k.press(arrow(1, 0), 520);
  k.say('5/12', 'Done lets go of the piece');
  await k.press($('btnDone'));
  k.say('6/12', 'Tap the puck, then a teammate: a pass');
  const p1 = puckRest(1); await k.tap(p1.x, p1.y); await k.tap(63, 27);
  await k.press($('btnDone'));
  k.say('7/12', 'Label, then a spot: a word on the ice, from this step on');
  await k.pick(document.querySelector('.pal[data-kind="LABEL"]')); await k.tap(76, 21);
  await k.type($('labText'), 'Cut here'); await k.press($('btnDone'));
  k.say('8/12', 'New step. Puck, then the net: a shot');
  await k.press($('btnAddStep'));
  const p2 = puckRest(2); await k.tap(p2.x, p2.y); await k.tap(43.5, 9.4);
  await k.press($('btnDone'));
  await tourEnding(k, { x: 24, y: 68 }, async (a, b) => { await k.tap(a.x, a.y); await k.tap(b.x, b.y); });
}
// Put everything back as it was before the tour.
function endTour(T) {
  if (tour !== T) return;
  T.dead = true;
  if (anim) stopPlay();
  drag = null; palDrag = null; stopNudge();
  document.querySelectorAll('.tour-hot').forEach(e => e.classList.remove('tour-hot'));
  $('ghost').hidden = true; $('tourBar').hidden = true; document.body.classList.remove('tour-touch');
  tour = null;
  const s = T.saved;
  play = s.play; undo = s.undo; lastSnap = s.lastSnap; padMode = 'pos'; sel = null; armed = null;
  $('follow').value = s.follow; $('auto').checked = s.auto; $('loop').checked = s.loop; $('arrows').checked = s.arrows;
  cur = Math.min(s.cur, play.steps.length - 1);
  if (view !== s.view) setView(s.view); else refreshUI();
  window.scrollTo(0, s.scroll);
}
async function startTour(mode) {
  if (anim && anim.rec) return;                 // not over a recording
  if (tour) endTour(tour);                      // Mouse / Touch in the bar: your play is back first, then the tour again, the other way
  if (anim) stopPlay();
  const saved = { play, cur, view, undo, lastSnap, follow: $('follow').value, auto: $('auto').checked, loop: $('loop').checked, arrows: $('arrows').checked, scroll: window.scrollY };
  const T = tour = { mode, dead: false, saved };
  play = newPlay(); play.name = 'How it works'; undo = []; lastSnap = JSON.stringify(play); cur = 0; sel = null; armed = null;
  $('follow').value = 'dome'; $('auto').checked = true; $('loop').checked = false; $('arrows').checked = true;
  document.body.classList.toggle('tour-touch', mode === 'touch');
  document.querySelectorAll('[data-tour]').forEach(b => b.classList.toggle('on', b.dataset.tour === mode));
  $('tourN').textContent = ''; $('tourText').textContent = ''; $('tourBar').hidden = false;
  if (view !== 'board') setView('board'); else refreshUI();
  window.scrollTo(0, 0);
  try { await (mode === 'touch' ? tourTouch(T) : tourMouse(T)); }
  catch (e) { if (e !== TOUR_STOP) console.error(e); }
  finally { endTour(T); }
}
$('btnTour').onclick = () => startTour(window.matchMedia && matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse');
document.querySelectorAll('[data-tour]').forEach(b => { b.onclick = () => startTour(b.dataset.tour); });
$('tourStop').onclick = () => { if (tour) endTour(tour); };
// While it runs, the page listens to the tour's pointer only: yours reaches
// the bar (Mouse, Touch, Close) and nothing else. Esc closes it.
['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart', 'touchend', 'keydown'].forEach(type => {
  window.addEventListener(type, e => {
    if (!tour || !e.isTrusted) return;
    if (type === 'keydown') {
      if (e.key === 'Escape') endTour(tour);
      e.stopImmediatePropagation();
      if (e.key === ' ' || e.key.startsWith('Arrow') || e.key === 'Escape') e.preventDefault();
      return;
    }
    if (e.target.closest && e.target.closest('#tourBar')) return;
    e.stopImmediatePropagation();
    if (type === 'click' || type === 'contextmenu' || type === 'mousedown') e.preventDefault();
  }, true);
});

// ---------------------------------------------------------------- boot
(function boot() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY('current')) || 'null'); } catch (e) {}
  play = saved && saved.steps && saved.tokens ? saved : demoPlay();
  // Kept from before Dec 24: the offensive demo left in the D zone by the zone button.
  if (play.zone === 'def' && shape(play) === shape(demoPlay())) { const s = play.speed; play = fiveOnFive('def'); play.speed = s; }
  lastSnap = JSON.stringify(play);
  // On the site: the way back to the league card it was opened from, and whose playbook it is.
  if (/^https?:$/.test(location.protocol)) $('back').hidden = false;
  if (HOST) {
    $('back').innerHTML = '&#8592; ' + (HOST.from || 'My seasons');
    $('back').onclick = e => { e.preventDefault(); if (tour) endTour(tour); if (anim) stopPlay(); HOST.close(); };
    window.shown = () => { if (book && !sending) loadBook(); };   // opened again: what the others saved meanwhile
  }
  try { opened = JSON.parse(localStorage.getItem(KEY('opened')) || 'null'); } catch (e) {}
  if (TEAM) { $('team').textContent = TEAM; $('team').hidden = false; }
  refreshUI();
  loadBook().then(() => {               // ?play=<id>: the Activity sent him here with that one
    const p = book && QS.get('play') && book.plays.find(x => String(x.id) === QS.get('play'));
    if (p) openPlay(p);
  });
})();
