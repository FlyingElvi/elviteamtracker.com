// The player card, drawn in SVG from the exported JSON.
//
// A port of PlayerCard.java, coordinate for coordinate: same 600x840 canvas,
// same fonts (DejaVu), and SVG <text> y is the baseline exactly like Java2D's
// drawString, so every number below is the Java one. Colours and tiers come
// from theme.json, which the exporter reads out of the Java constants -- when
// the card changes on Discord, port the change here at the same coordinates.

import awards from './faces/awards.js?v=f4389ed631';
import quests from './faces/quests.js?v=f4389ed631';
import streaks from './faces/streaks.js?v=f4389ed631';
import frenzy from './faces/frenzy.js?v=f4389ed631';
import milestones from './faces/milestones.js?v=f4389ed631';
import bets from './faces/bets.js?v=f4389ed631';
import clubs from './faces/clubs.js?v=f4389ed631';
import duels from './faces/duels.js?v=f4389ed631';

const FONT = 'EASSCard';
const measureCtx = document.createElement('canvas').getContext('2d');

/** Text width in px, with the card font (must be loaded first). */
export function measure(aText, aSize, aBold) {
  measureCtx.font = `${aBold ? 'bold ' : ''}${aSize}px ${FONT}`;
  return measureCtx.measureText(aText).width;
}

/** Java's shrink loop: step the size down until the text fits. */
function fit(aText, aStart, aMin, aMax) {
  let size = aStart;
  while (measure(aText, size, true) > aMax && size > aMin) size -= 2;
  return size;
}

/** Java's trim(): cut with an ellipsis until it fits. */
function trim(aText, aSize, aBold, aMax) {
  let out = aText ?? '';
  while (measure(out, aSize, aBold) > aMax && out.length > 2) {
    out = out.slice(0, -2).trim() + '…';
  }
  return out;
}

const esc = (s) => String(s ?? '').replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** A Java alpha (0-255) as a CSS one. */
const al = (n) => +(n / 255).toFixed(3);

/** Java RoundRectangle2D (arc = diameter) as a path. */
function rr(x, y, w, h, rx, ry = rx) {
  return `M${x + rx},${y}H${x + w - rx}A${rx},${ry} 0 0 1 ${x + w},${y + ry}`
    + `V${y + h - ry}A${rx},${ry} 0 0 1 ${x + w - rx},${y + h}H${x + rx}`
    + `A${rx},${ry} 0 0 1 ${x},${y + h - ry}V${y + ry}A${rx},${ry} 0 0 1 ${x + rx},${y}Z`;
}

let uid = 0;

// The autograph's box and its place on the front (Dec 3): Signature.java's
// numbers -- a 1000x300 box, 500 px wide on the card, centred at (300, 623)
// where the name banner was, tilted -2.5 degrees; the shadow 6,7 box units
// off; a drawn pen of 13; silver's dark outline 5 wide, under the ink.
export const SIG = { w: 1000, h: 300, cx: 300, cy: 623, cardW: 500, tilt: -2.5, dx: 6, dy: 7, pen: 13, outline: 5 };

/**
 * A signature as SVG: {mode: fill|stroke, color, shadow, outline?, d} in box
 * units, placed on the card front -- or, with aBare, in its own box (the picker).
 */
export function signature(s, aBare) {
  const paint = (aColor) => (s.mode === 'stroke'
    ? `fill="none" stroke="${esc(aColor)}" stroke-width="${SIG.pen}" stroke-linecap="round" stroke-linejoin="round"`
    : `fill="${esc(aColor)}"`);
  const d = esc(s.d);
  // The outline (Dec 3): the same path stroked wider underneath.
  const outline = s.outline
    ? `<path d="${d}" fill="none" stroke="${esc(s.outline)}" stroke-width="${s.mode === 'stroke' ? SIG.pen + SIG.outline : SIG.outline}"`
      + ' stroke-linecap="round" stroke-linejoin="round"/>'
    : '';
  const body = `<path d="${d}" transform="translate(${SIG.dx} ${SIG.dy})" ${paint(s.shadow)}/>`
    + outline + `<path d="${d}" ${paint(s.color)}/>`;
  if (aBare) return body;
  const k = SIG.cardW / SIG.w;
  return `<g transform="translate(${SIG.cx} ${SIG.cy}) rotate(${SIG.tilt}) scale(${k}) `
    + `translate(${-SIG.w / 2} ${-SIG.h / 2})">${body}</g>`;
}


// The tier badges (Dec 4): Badges.java's crest, same paths in a 100x130 box,
// pinned down the picture's top-right corner, 0.8 scale, 110 px apart.
export const BADGE = { scale: 0.8, colX: 516, topY: 160, step: 110 };
const CREST_OUTER = 'M50 2 C62 14 76 19 90 21 L99 15 L95 38 C96 68 84 94 64 108 '
  + 'L61 125 L50 116 L39 125 L36 108 C16 94 4 68 5 38 L1 15 L10 21 C24 19 38 14 50 2 Z';
const CREST_INNER = 'M50 11 C60 21 73 27 86 29 C87 63 75 88 50 104 C25 88 13 63 14 29 C27 27 40 21 50 11 Z';
const CREST_LENS = 'M50 19 C65 34 73 49 73 61 C73 79 63 91 50 98 C37 91 27 79 27 61 C27 49 35 34 50 19 Z';

/**
 * One crest as SVG in its 100x130 box: {tier, value, word}. aId keeps the
 * gradient ids unique when several cards share a page.
 */
export function crest(b, aId) {
  const fire = b.tier === 'fire-elite';
  const stops = (aList) => aList.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('');
  const text = String(b.value);
  const size = text.length > 1 ? 34 : 50;
  const half = 0.729 * size / 2; // DejaVu Bold digits: the visual centre on y 60, like Java
  return `<defs>`
    + `<linearGradient id="${aId}m" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="125">${stops(fire
      ? [[0, '#FFD67A'], [0.45, '#E8561B'], [1, '#8E1208']] : [[0, '#F4F1EE'], [0.45, '#C8322B'], [1, '#5E0B0B']])}</linearGradient>`
    + `<linearGradient id="${aId}b" gradientUnits="userSpaceOnUse" x1="0" y1="11" x2="0" y2="104">${stops(fire
      ? [[0, '#7A1005'], [1, '#FF9A3C']] : [[0, '#4A0808'], [1, '#E0625A']])}</linearGradient>`
    + `<radialGradient id="${aId}c" gradientUnits="userSpaceOnUse" cx="50" cy="56" r="42">${stops(fire
      ? [[0, '#FFFBE6'], [0.4, '#FFC94A'], [0.75, '#F0651C'], [1, '#B3200C']]
      : [[0, '#FFD9CC'], [0.4, '#E0503F'], [0.75, '#8A1410'], [1, '#4A0606']])}</radialGradient>`
    + `<linearGradient id="${aId}n" gradientUnits="userSpaceOnUse" x1="0" y1="${60 - half}" x2="0" y2="${60 + half}">`
    + `${stops([[0, '#5A5A63'], [0.5, '#1A1A1F'], [1, '#3A3A42']])}</linearGradient></defs>`
    + `<path d="${CREST_OUTER}" transform="translate(3 4)" fill="#000" fill-opacity="${al(105)}"/>`
    + `<path d="${CREST_OUTER}" fill="url(#${aId}m)" stroke="#3A0702" stroke-width="2" stroke-linejoin="round"/>`
    + `<path d="${CREST_INNER}" fill="url(#${aId}b)" stroke="#FFD98A" stroke-width="1.6"/>`
    + `<path d="${CREST_LENS}" fill="url(#${aId}c)" stroke="#FFE7A6" stroke-opacity="${al(200)}" stroke-width="1.2"/>`
    + `<text x="50" y="${(60 + half).toFixed(1)}" text-anchor="middle" font-size="${size}" font-weight="bold"`
    + ` fill="none" stroke="#FFF1C9" stroke-width="5" stroke-linejoin="round">${text}</text>`
    + `<text x="50" y="${(60 + half).toFixed(1)}" text-anchor="middle" font-size="${size}" font-weight="bold"`
    + ` fill="url(#${aId}n)">${text}</text>`
    + `<path d="${rr(8, 93, 84, 19, 3)}" fill="#2A0A06" stroke="#FFD98A" stroke-width="1.3"/>`
    + `<text x="50" y="107.5" text-anchor="middle" font-size="13" font-weight="bold" fill="#fff">${esc(b.word)}</text>`;
}

/** The picked crests on the card front (three at most). */
function badgesOnCard(aList, aId) {
  return (aList ?? []).slice(0, 3).map((b, i) => `<g transform="translate(${BADGE.colX - 50 * BADGE.scale} `
    + `${BADGE.topY + i * BADGE.step}) scale(${BADGE.scale})">${crest(b, `${aId}-bd${i}`)}</g>`).join('');
}

/**
 * One face of a card as an SVG string.
 *
 * @param p the player (cards.json)
 * @param aFace 'front' | 'back' | 'last10', or a premium face (PREMIUM_FACES)
 * @param T the theme (theme.json)
 * @param aData a premium face's JSON (the API's /cards/{slug}/face/{side})
 */
export function renderCard(p, aFace, T, aData) {
  const id = `card${++uid}`;
  const C = T.colors;
  const W = T.width;
  const H = T.height;
  const tier = T.tiers.find((t) => t.name === p.tier) ?? T.tiers.find((t) => t.name === 'bronze');
  const defs = [];
  const out = [];

  /** A vertical tier-metal gradient between two y's (Java GradientPaint). */
  let metals = 0;
  const metal = (y1, y2) => {
    const gid = `${id}-m${++metals}`;
    defs.push(`<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" y1="${y1}" x2="0" y2="${y2}">`
      + `<stop offset="0" stop-color="${tier.light}"/><stop offset="1" stop-color="${tier.dark}"/></linearGradient>`);
    return `url(#${gid})`;
  };

  const text = (str, x, y, o) => {
    const halo = o.halo
      ? ` stroke="rgba(0,0,0,${al(165)})" stroke-width="4.5" stroke-linejoin="round" paint-order="stroke"` : '';
    return `<text x="${x}" y="${y}" font-size="${o.size}"${o.bold ? ' font-weight="bold"' : ''}`
      + ` fill="${o.fill}"${o.anchor ? ` text-anchor="${o.anchor}"` : ''}${halo}>${esc(str)}</text>`;
  };

  // ── chrome: the frame PNG is the Java template itself ──────────────
  defs.push(`<clipPath id="${id}-card"><path d="${rr(0, 0, W, H, 17)}"/></clipPath>`);
  // A theme (Dec 29) dresses the seven earned tiers, frame and rink. The
  // champion's frame is awarded: it stays itself.
  const theme = p.theme && tier.name !== 'champ' ? p.theme : null;
  out.push(`<image href="frames/${theme ? `${theme}-${tier.name}.jpg` : `tier-${tier.name}.png`}" width="${W}" height="${H}"`
    + ` preserveAspectRatio="none" clip-path="url(#${id}-card)"/>`);
  const halo = p.halo || !!theme;

  // ── drawTopStats ─────────────────────────────────────────────────────
  const topStats = (aPosition) => {
    if (aPosition) out.push(text('POS', 44, 62, { size: 22, fill: C.soft, halo }));
    out.push(text('OVR', W - 44, 62, { size: 22, fill: C.soft, anchor: 'end', halo }));
    if (aPosition) out.push(text(aPosition, 42, 122, { size: 64, bold: true, fill: '#fff', halo }));
    const big = String(p.ovr);
    const small = `/${p.ovrTracked}`;
    const bigW = measure(big, 64, true);
    const smallW = measure(small, 28, true);
    const ratingX = W - 42 - bigW - smallW - 4;
    out.push(text(big, ratingX, 122, { size: 64, bold: true, fill: '#fff', halo }));
    out.push(text(small, ratingX + bigW + 4, 122, { size: 28, bold: true, fill: C.soft, halo }));
    if (p.trend === 'up' || p.trend === 'down') {
      const up = p.trend === 'up';
      const ax = ratingX - 34;
      const pts = up ? `${ax},100 ${ax + 22},100 ${ax + 11},78` : `${ax},78 ${ax + 22},78 ${ax + 11},100`;
      out.push(`<polygon points="${pts}" fill="${up ? C.trendUp : C.trendDown}"/>`);
    }
  };

  // ── the inner panel ──────────────────────────────────────────────────
  const panel = () => {
    defs.push(`<linearGradient id="${id}-paper" gradientUnits="userSpaceOnUse" x1="0" y1="150" x2="0" y2="716">`
      + `<stop offset="0" stop-color="${C.paper}"/><stop offset="1" stop-color="${C.paperShade}"/></linearGradient>`);
    out.push(`<path d="${rr(34, 150, W - 68, 566, 11)}" fill="url(#${id}-paper)"/>`);
  };

  // ── drawNameBanner ───────────────────────────────────────────────────
  const banner = (aName, aTop) => {
    out.push(`<polygon points="64,${aTop} 536,${aTop - 14} 536,${aTop + 58} 64,${aTop + 72}" fill="${C.ink}"/>`);
    const size = fit(aName, 38, 18, 420);
    out.push(text(aName, W / 2, aTop + 42, { size, bold: true, fill: '#fff', anchor: 'middle' }));
  };

  // ── drawSticker (every inner face) ───────────────────────────────────
  const sticker = (aw) => {
    const lines = aw.line2 ? [aw.line1, aw.line2] : [aw.line1];
    let size = 34;
    let textW;
    for (;;) {
      textW = Math.max(...lines.map((l) => measure(l, size, true)));
      if (textW <= 290 || size <= 20) break;
      size -= 2;
    }
    const lineH = Math.round(size * 1.12);
    const w = Math.round(textW) + 48;
    const h = lines.length * lineH + 26;
    const cx = 42 + Math.floor(w / 2);
    const cy = 84;
    const border = aw.tier ? metal(cy - h / 2, cy + h / 2) : (aw.negative ? C.stickerNeg : C.stickerPos);
    let ty = cy - h / 2 + 13 + Math.round(size);
    const words = lines.map((l) => {
      const t = text(l, cx, ty, { size, bold: true, fill: C.ink, anchor: 'middle' });
      ty += lineH;
      return t;
    }).join('');
    out.push(`<g transform="rotate(-8 ${cx} ${cy})">`
      + `<path d="${rr(cx - w / 2 + 5, cy - h / 2 + 6, w, h, 9)}" fill="rgba(0,0,0,${al(90)})"/>`
      + `<path d="${rr(cx - w / 2, cy - h / 2, w, h, 9)}" fill="${C.stickerFill}" stroke="${border}" stroke-width="5"/>`
      + `${words}</g>`);
  };

  // ── drawBottom ───────────────────────────────────────────────────────
  const bottom = () => {
    const code = p.club.code ?? '?';
    // A theme's frame draws its own ring: stamped again over the panel, which
    // covers its top, and the logo sits inside it.
    const r = theme ? 60 : 70;
    if (theme) {
      defs.push(`<clipPath id="${id}-ring"><circle cx="128" cy="744" r="74"/></clipPath>`);
      out.push(`<image href="frames/${theme}-${tier.name}.jpg" width="${W}" height="${H}" preserveAspectRatio="none"`
        + ` clip-path="url(#${id}-ring)"/>`);
    }
    if (p.club.logo) {
      // White disc, the logo inset 5px and stretched to the box like
      // drawImage(logo, x, y, w, h), clipped to the circle.
      defs.push(`<clipPath id="${id}-logo"><circle cx="128" cy="744" r="${r}"/></clipPath>`);
      out.push(`<circle cx="128" cy="744" r="${r}" fill="#fff"/>`);
      out.push(`<image href="${esc(p.club.logo)}" x="${133 - r}" y="${749 - r}" width="${2 * r - 10}" height="${2 * r - 10}"`
        + ` preserveAspectRatio="none" clip-path="url(#${id}-logo)"/>`);
    } else {
      out.push(`<circle cx="128" cy="744" r="${r}" fill="${C.ink}"/>`);
      out.push(text(code, 128, 744 + (code.length >= 3 ? 14 : 18),
        { size: code.length >= 3 ? 40 : 50, bold: true, fill: '#fff', anchor: 'middle' }));
    }
    if (!theme) out.push(`<circle cx="128" cy="744" r="70" fill="none" stroke="#fff" stroke-width="6"/>`);
    const club = p.club.name ?? 'Free agent';
    out.push(text(club, 216, 762, { size: fit(club, 36, 20, 330), bold: true, fill: '#fff', halo }));
    // The Stats face says "GP 404 tracked · 333 EA" there (Nov 12).
    const gpLine = aFace === 'back' && p.back?.gpLine ? p.back.gpLine : `${p.games} GP`;
    out.push(text(gpLine, 216, 796, { size: 25, fill: C.soft, halo }));
    if (p.games < 10) {
      out.push(text('Awards & rank unlock after 10 games', W - 44, 730,
        { size: 17, fill: C.unlockNote, anchor: 'end', halo }));
    }
    out.push(text("ELVI'S TEAM TRACKER", W - 44, gpLine === `${p.games} GP` ? H - 30 : H - 18,
      { size: 16, fill: `rgba(255,255,255,${al(110)})`, anchor: 'end', halo }));
  };

  /** Inner faces: header + sticker + panel + banner at the top. */
  const innerHead = () => {
    topStats(p.award ? null : p.position);
    if (p.award) sticker(p.award);
    panel();
    banner(p.name, 170);
  };

  if (aFace === 'front') {
    topStats(p.position);
    panel();
    // The rink in broadcast perspective (see render() in PlayerCard.java).
    defs.push(`<clipPath id="${id}-panel"><path d="${rr(34, 150, W - 68, 566, 11)}"/></clipPath>`);
    const glass = rr(6, 218, W - 12, 900, 130, 75);
    const ice = rr(26, 246, W - 52, 900, 115, 65);
    if (theme) {
      out.push(`<image href="frames/${theme}-rink.jpg" x="34" y="150" width="${W - 68}" height="566"`
        + ` preserveAspectRatio="none" clip-path="url(#${id}-panel)"/>`);
    } else out.push(`<g clip-path="url(#${id}-panel)">`
      + `<path d="${rr(34, 150, W - 68, 566, 11)} ${glass}" fill-rule="evenodd" fill="rgba(0,0,0,${al(13)})"/>`
      + `<path d="${glass} ${ice}" fill-rule="evenodd" fill="rgba(255,255,255,${al(155)})"/>`
      + `<path d="${ice}" fill="none" stroke="rgba(232,185,46,${al(130)})" stroke-width="5"/>`
      + [150, 210, 270, 330, 390, 450].map((x) =>
        `<line x1="${x}" y1="219" x2="${x}" y2="245" stroke="rgba(0,0,0,${al(75)})" stroke-width="2.5"/>`).join('')
      + `<rect x="34" y="300" width="${W - 68}" height="5" fill="rgba(200,16,46,${al(60)})"/>`
      + `<rect x="34" y="528" width="${W - 68}" height="9" fill="rgba(46,95,183,${al(60)})"/>`
      + `<ellipse cx="143" cy="356" rx="95" ry="36" fill="none" stroke="rgba(200,16,46,${al(55)})" stroke-width="4"/>`
      + `<ellipse cx="468" cy="354" rx="100" ry="38" fill="none" stroke="rgba(200,16,46,${al(55)})" stroke-width="4"/>`
      + `<ellipse cx="143" cy="356" rx="8" ry="4" fill="rgba(200,16,46,${al(45)})"/>`
      + `<ellipse cx="468" cy="354" rx="8" ry="4" fill="rgba(200,16,46,${al(45)})"/>`
      + `</g>`);

    // Award teaser: the sealed "?" the back's sticker answers.
    if (p.award) {
      const cx = 82;
      const cy = 190;
      out.push(`<g transform="rotate(-8 ${cx} ${cy})">`
        + `<path d="${rr(cx - 26, cy - 25, 60, 60, 8)}" fill="rgba(0,0,0,${al(80)})"/>`
        + `<path d="${rr(cx - 30, cy - 30, 60, 60, 8)}" fill="${C.stickerFill}" stroke="${metal(cy - 30, cy + 30)}" stroke-width="4.5"/>`
        + text('?', cx, cy + 38 * 0.928 / 2 - 4, { size: 38, bold: true, fill: C.ink, anchor: 'middle' })
        + `<line x1="${cx - 18}" y1="${cy - 24}" x2="${cx - 24}" y2="${cy - 16}" stroke="rgba(255,255,255,${al(150)})" stroke-width="3" stroke-linecap="round"/>`
        + `</g>`);
    }

    // Position ring at the feet, avatar, tier ring, front half of the ring.
    const posc = T.positions[p.position] ?? T.positions.C;
    const [acx, acy, ar] = [W / 2, 386, 155];
    const [gcy, grx, gry] = [acy + ar - 26, ar + 28, 54];
    out.push(`<ellipse cx="${acx}" cy="${gcy}" rx="${grx}" ry="${gry}" fill="rgba(0,0,0,${al(22)})"/>`);
    out.push(`<path d="M${acx + grx},${gcy} A${grx},${gry} 0 0 0 ${acx - grx},${gcy}" fill="none"`
      + ` stroke="${posc}" stroke-opacity="${al(120)}" stroke-width="15" stroke-linecap="round"/>`);
    if (p.avatar) {
      defs.push(`<clipPath id="${id}-avatar"><circle cx="${acx}" cy="${acy}" r="${ar}"/></clipPath>`);
      out.push(`<image href="${esc(p.avatar)}" x="${acx - ar}" y="${acy - ar}" width="${ar * 2}"`
        + ` height="${ar * 2}" preserveAspectRatio="none" clip-path="url(#${id}-avatar)"/>`);
    } else {
      out.push(`<circle cx="${acx}" cy="${acy}" r="${ar}" fill="#2B2D31"/>`);
      out.push(text((p.name || '?').charAt(0).toUpperCase(), acx, acy + 52,
        { size: 150, bold: true, fill: '#fff', anchor: 'middle' }));
    }
    out.push(`<circle cx="${acx}" cy="${acy}" r="${ar}" fill="none" stroke="${metal(acy - ar, acy + ar)}" stroke-width="9"/>`);
    out.push(`<path d="M${acx - grx},${gcy} A${grx},${gry} 0 0 0 ${acx + grx},${gcy}" fill="none"`
      + ` stroke="${posc}" stroke-width="15" stroke-linecap="round"/>`);

    // The autograph (Dec 3): it TAKES the banner's place -- the signature is
    // the name (Signature.java, PlayerCard.render). Drawn LAST, after bottom().
    if (!p.signature?.d) banner(p.name, 588);
  } else if (aFace === 'back') {
    innerHead();
    const back = p.back ?? { rows: [], ovrLast10: p.ovr, ovrTracked: p.ovrTracked };
    // A fourth cell = EA's own career line (Nov 11): a third column in a blue
    // of its own behind a rule, beside our numbers and never mixed in -- the
    // bot's card draws it the same way (PlayerCard.renderBack).
    const ea = back.rows.length > 0 && back.rows[0].length > 3;
    const rows = [['OVR', String(back.ovrLast10), String(back.ovrTracked), '—'], ...back.rows];
    const [c1, c2, c3] = ea ? [316, 434, 540] : [380, 540, 0];
    out.push(text('LAST 20', c1, 274, { size: 20, bold: true, fill: C.muted, anchor: 'end' }));
    out.push(text('TRACKED', c2, 274, { size: 20, bold: true, fill: C.muted, anchor: 'end' }));
    if (ea) out.push(text('EA', c3, 274, { size: 20, bold: true, fill: '#2F6FD6', anchor: 'end' }));
    let y = 284;
    const step = rows.length > 11 ? 32 : rows.length > 10 ? 36 : rows.length > 9 ? 38 : 44;
    const rowH = step - 6;
    rows.forEach((row, i) => {
      if (i % 2 === 0) out.push(`<path d="${rr(56, y, W - 112, rowH, 5)}" fill="rgba(0,0,0,${al(10)})"/>`);
      const ty = y + rowH - 10;
      out.push(text(row[0], 78, ty, { size: 23, fill: '#5A5A55' }));
      out.push(text(row[1], c1, ty, { size: 24, bold: true, fill: C.ink, anchor: 'end' }));
      out.push(text(row[2], c2, ty, { size: 24, bold: true, fill: C.ink, anchor: 'end' }));
      if (ea) out.push(text(row[3] ?? '—', c3, ty, { size: 24, bold: true, fill: '#24508F', anchor: 'end' }));
      y += step;
    });
    if (ea) out.push(`<line x1="447" y1="252" x2="447" y2="${y - 6}" stroke="rgba(0,0,0,${al(40)})" stroke-width="2"/>`);
  } else if (DRAWERS[aFace]) {
    // A premium face (Oct 19): its own module draws between the frame and the
    // bottom, with the same pieces the faces above use.
    DRAWERS[aFace]({
      p, T, C, W, H, out, defs, id, tier,
      text, rr, metal, measure, fit, trim, al, esc,
      topStats, panel, banner, sticker, innerHead,
    }, aData ?? {});
  } else if (aFace === 'last10') {
    innerHead();
    const games = (p.last10 ?? []).slice(0, 10);
    out.push(text(`LAST ${games.length} GAMES`, 78, 268, { size: 20, bold: true, fill: C.muted }));
    out.push(text('RTG · most recent first', 540, 268, { size: 15, fill: C.muted, anchor: 'end' }));
    let y = 274;
    games.forEach((g, i) => {
      if (i % 2 === 0) out.push(`<path d="${rr(56, y, W - 112, 34, 5)}" fill="rgba(0,0,0,${al(10)})"/>`);
      const ty = y + 24;
      out.push(text(g.rtg, 66, ty, { size: 26, bold: true,
        fill: g.hot > 0 ? C.win : g.hot < 0 ? C.loss : C.ink }));
      out.push(text(g.result, 118, ty - 1, { size: 18, bold: true,
        fill: g.result === 'W' ? C.win : g.result === 'OTL' ? C.otl : C.loss }));
      out.push(text(trim(`${g.score} vs ${g.opp ?? '?'}`, 20, false, 225), 172, ty, { size: 20, fill: C.ink }));
      out.push(text(g.statLine, 540, ty, { size: 20, bold: true, fill: C.ink, anchor: 'end' }));
      y += 40;
    });
  }

  bottom();

  // The tier badges (Dec 4), under the autograph like on the Discord card.
  if (aFace === 'front' && p.badges?.length) out.push(badgesOnCard(p.badges, id));

  // The autograph, LAST (Dec 3, elvis: "c'est le top Z"): over the card, the
  // club logo included. Fitted to its box, and clipped to the card.
  if (aFace === 'front' && p.signature?.d) {
    out.push(`<g clip-path="url(#${id}-card)">${signature(p.signature)}</g>`);
  }

  return `<svg class="card-svg" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg"`
    + ` font-family="${FONT}, DejaVu Sans, sans-serif" role="img" aria-label="${esc(p.name)} card">`
    + `<defs>${defs.join('')}</defs>${out.join('')}</svg>`;
}

/**
 * A section icon (Nov 11, elvis): the hand-made art, pre-sized and moire-free
 * (lab/icons/make-icons.py), exported to /playercards/art/face-<art>-48|72.png.
 * 48 px = 24 css px on a 2x screen, 72 = 3x. A missing file falls back to
 * the emoji, so the tab never shows a broken image.
 */
export function faceIcon(aArt, aEmoji, aCss = 'width:1.15em;height:1.15em;vertical-align:-0.2em') {
  const img = document.createElement('img');
  img.src = `/playercards/art/face-${aArt}-48.png`;
  img.srcset = `/playercards/art/face-${aArt}-48.png 2x, /playercards/art/face-${aArt}-72.png 3x`;
  img.alt = '';
  img.decoding = 'async';
  img.style.cssText = aCss;
  img.addEventListener('error', () => {
    const span = document.createElement('span');
    span.textContent = aEmoji;
    img.replaceWith(span);
  }, { once: true });
  return img;
}

// Labels and emoji are Discord's (PlayerCardListener.SIDES).
// art: the section icon drawn instead of the emoji on the web (faceIcon).
export const FACES = [
  { id: 'front', label: 'Card', icon: '🃏', art: 'card' },
  { id: 'back', label: 'Stats', icon: '📊', art: 'player' },
  { id: 'last10', label: 'Last 10', icon: '🗒️' },
];

// The premium faces (Oct 19): what Discord shows, for a premium member
// looking at a premium member's card. Each is a port of its
// PlayerCard.render* and draws from the JSON the API sends for it.
// `draw(k, data)`: k = this file's pieces (see renderCard), data = the face's JSON.
const DRAWERS = { awards, quests, streaks, frenzy, milestones, bets, clubs, duels };

export const PREMIUM_FACES = [
  { id: 'awards', label: 'Awards', icon: '🏷️' },
  { id: 'quests', label: 'Challenges', icon: '🗺️' },
  { id: 'streaks', label: 'Streaks', icon: '🔥' },
  // Duels on the web (Nov 5): the Furballs' own face.
  { id: 'duels', label: 'Duels', icon: '⚔️' },
  { id: 'frenzy', label: 'Furball Frenzy', icon: '🏆' },
  { id: 'milestones', label: 'Milestones', icon: '🏁' },
  // Picks on the web, for everyone (Nov 4, elvis) -- Discord keeps Bets.
  // img: the Elvi Coin art instead of the emoji, on the tab (relative to
  // the Cards section).
  { id: 'bets', label: 'Picks', icon: '🪙', img: 'art/coin-art.png?v=2' },
  { id: 'clubs', label: 'Clubs', icon: '🏒', art: 'clubs' },
];

/** Discord's navigation order, the base faces and the premium ones mixed. */
export const FACE_ORDER = ['front', 'back', 'awards', 'last10', 'quests', 'streaks', 'duels', 'frenzy',
  'milestones', 'bets', 'clubs'];
