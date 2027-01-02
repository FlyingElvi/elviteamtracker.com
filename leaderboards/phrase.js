// My player's phrase bar (elvis, Dec 31): the pills written as a sentence, and a
// sentence read back into pills. Only the words the pills stand for are read here,
// at once and without the server; whatever is left over ("with Turtle", "by month")
// goes to the bot's stats engine (POST /me/ask).
//
// A reading: { mode, pos, club, from, to } -- mode a lens ('all', '6s', 'lgp', 'lg23'),
// pos 'G', a list of skater slots or null (not said), club an id or null, the dates
// 'yyyy-mm-dd' (or a moment) or null.

export const SKATER = ['C', 'LW', 'RW', 'LD', 'RD'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pad = (n) => String(n).padStart(2, '0');
const day = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const at = (s) => (s && s.length === 10 ? `${s}T00:00` : s);

const MODE_WORDS = {
  '6s': 'in public 6s', '3s': 'in public 3s', p6: 'in private 6s', lg: 'in league', lgr: 'in league regular season', lgp: 'in league playoffs',
};

function backDays(aNow, n) {
  const d = new Date(aNow);
  d.setDate(d.getDate() - n);
  return d;
}

/** The dates in words: "last 30 days", "since Update 5", "from Nov 3 to Dec 1"; '' for the whole season. */
export function writeDates(aFrom, aTo, aCtx) {
  if (!aFrom && !aTo) return '';
  const now = aCtx.now ?? new Date();
  const today = day(now);
  if (aTo === today && aFrom === today) return 'today';
  for (const n of [7, 30]) if (aTo === today && aFrom === day(backDays(now, n - 1))) return `last ${n} days`;
  if (aTo === today && aFrom === day(new Date(now.getFullYear(), now.getMonth(), 1))) return 'this month';
  if (aFrom === day(new Date(now.getFullYear(), now.getMonth() - 1, 1))
    && aTo === day(new Date(now.getFullYear(), now.getMonth(), 0))) return 'last month';
  const periods = aCtx.periods ?? [];
  const whole = periods.find((p) => p.from === aFrom && p.to === aTo);
  if (whole) return `during ${whole.label}`;
  const word = (v) => periods.find((p) => at(p.from) === at(v))?.label
    ?? (v.startsWith(String(now.getFullYear())) ? '' : `${v.slice(0, 4)}-`)
      + (v.startsWith(String(now.getFullYear())) ? `${MONTHS[Number(v.slice(5, 7)) - 1].replace(/^./, (c) => c.toUpperCase())} ${Number(v.slice(8, 10))}` : v.slice(5, 10));
  if (!aTo || aTo === today) return `since ${word(aFrom)}`;
  if (!aFrom) return `until ${word(aTo)}`;
  return `from ${word(aFrom)} to ${word(aTo)}`;
}

function writeMode(aMode, aCtx) {
  if (!aMode || aMode === 'all') return '';
  const season = /^lg[rp]?\d+$/.test(aMode) ? (aCtx.seasons ?? []).find((s) => s.mode === `lg${aMode.replace(/\D/g, '')}`) : null;
  if (season) return `in ${season.label}${aMode.startsWith('lgp') ? ' playoffs' : aMode.startsWith('lgr') ? ' regular season' : ''}`;
  return MODE_WORDS[aMode] ?? MODE_WORDS[aMode.replace(/l?\d+$/, '')] ?? '';
}

function writePos(aPos) {
  if (!aPos) return '';
  if (aPos === 'G') return 'as a goalie';
  if (aPos.length === SKATER.length) return 'as a skater';
  const key = SKATER.filter((p) => aPos.includes(p)).join(',');
  if (key === 'C,LW,RW') return 'as a forward';
  if (key === 'LD,RD') return 'on defense';
  return `at ${key.split(',').join(' and ')}`;
}

/** The filters as a sentence; aExtra = the words the pills cannot hold ("with TURTLE_R18"). */
export function writePhrase(s, aCtx, aExtra = []) {
  if (s.mode === 'ea') return 'My EA career stats';
  const club = s.club ? (aCtx.clubs ?? []).find((c) => String(c.clubId) === String(s.club)) : null;
  const dates = writeDates(s.from, s.to, aCtx);
  return ['My stats', writePos(s.pos), writeMode(s.mode, aCtx), club ? `for ${club.name}` : '', ...aExtra].filter(Boolean).join(' ')
    + (dates ? `, ${dates}` : '');
}

/** Compare's sides as a sentence: "Compare public 6s vs league, as a goalie". */
export function writeCompare(aSides, aPos, aCtx) {
  const side = (s) => {
    const club = s.club ? (aCtx.clubs ?? []).find((c) => String(c.clubId) === String(s.club)) : null;
    const words = [writeMode(s.mode, aCtx).replace(/^in /, ''), club ? `for ${club.name}` : '', s.era26 ? 'NHL 26' : writeDates(s.from, s.to, aCtx)]
      .filter(Boolean).join(' ');
    return words.replace(/^during /, '') || 'all games'; // "vs Update 5", not "vs during Update 5"
  };
  const pos = writePos(aPos);
  return `Compare ${aSides.map(side).join(' vs ')}${pos ? `, ${pos}` : ''}`;
}

// Words that say nothing the pills don't: gone before asking whether anything is left.
const FILLER = new Set(('my me i im i\'m show give get see pull up stats stat statistics numbers line what whats what\'s how are is was were am do did doing '
  + 'the a an all any every only just and in of for as at on game games played playing play when while please pls season this so far overall total totals '
  + 'everything record career').split(' '));

/** A day said: "Nov 3", "November 3rd", "2026-11-03"; or a named period's start. Null when neither. */
function readDay(aText, aCtx) {
  const t = aText.trim().toLowerCase();
  const p = (aCtx.periods ?? []).find((x) => x.label.toLowerCase() === t);
  if (p) return p.from;
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const now = aCtx.now ?? new Date();
  const m = t.match(/^([a-z]{3,9})\.? (\d{1,2})(?:st|nd|rd|th)?$/);
  const month = m ? MONTHS.indexOf(m[1].slice(0, 3)) : -1;
  if (month < 0 || Number(m[2]) < 1 || Number(m[2]) > 31) return null;
  // Said without a year: the last one gone by.
  const year = new Date(now.getFullYear(), month, Number(m[2])) > now ? now.getFullYear() - 1 : now.getFullYear();
  return `${year}-${pad(month + 1)}-${pad(Number(m[2]))}`;
}

/**
 * Reads the words the pills stand for.
 *
 * @returns { said: {mode?, pos?, club?, from?, to?}, rest: 'what is left' } -- a key is there only
 *          when the text says it; rest is '' when the pills say it all.
 */
export function readPhrase(aText, aCtx) {
  const now = aCtx.now ?? new Date();
  const today = day(now);
  const said = {};
  let t = ` ${aText.replace(/[?!]+/g, ' ').replace(/\s+/g, ' ').trim()} `;
  const take = (re, on) => {
    const m = t.match(re);
    if (!m || on(m) === false) return false;
    t = `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ');
    return true;
  };
  // Names first, the longest first: "Update 5", a club, a league season.
  const periods = [...(aCtx.periods ?? [])].sort((a, b) => b.label.length - a.label.length);
  const dayWord = `(?:${[...periods.map((p) => reEsc(p.label)), '\\d{4}-\\d{2}-\\d{2}',
    `(?:${MONTHS.join('|')})[a-z]*\\.? \\d{1,2}(?:st|nd|rd|th)?`].join('|')})`;
  const dates = (f, to) => { said.from = f; said.to = to; };
  take(new RegExp(`,? from (${dayWord}) (?:to|until|till) (${dayWord})(?=[ ,.])`, 'i'), (m) => {
    const a = readDay(m[1], aCtx);
    const b = readDay(m[2], aCtx);
    if (!a || !b) return false;
    dates(a, b);
    return true;
  });
  if (!('from' in said)) {
    take(new RegExp(`,? since (${dayWord})(?=[ ,.])`, 'i'), (m) => { const a = readDay(m[1], aCtx); if (!a) return false; dates(a, null); return true; })
    || take(new RegExp(`,? until (${dayWord})(?=[ ,.])`, 'i'), (m) => { const a = readDay(m[1], aCtx); if (!a) return false; dates(null, a); return true; })
    || take(/,? (?:in |over |during )?(?:the )?(?:last|past) (\d{1,3}) days(?=[ ,.])/i, (m) => dates(day(backDays(now, Math.max(1, Number(m[1])) - 1)), today))
    || take(/,? (?:in |during )?this month(?=[ ,.])/i, () => dates(day(new Date(now.getFullYear(), now.getMonth(), 1)), today))
    || take(/,? (?:in |during )?last month(?=[ ,.])/i, () => dates(day(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      day(new Date(now.getFullYear(), now.getMonth(), 0))))
    || take(/,? today(?=[ ,.])/i, () => dates(today, today))
    || take(/,? yesterday(?=[ ,.])/i, () => dates(day(backDays(now, 1)), day(backDays(now, 1))));
    if (!('from' in said)) {
      for (const p of periods) {
        if (take(new RegExp(`,? (?:during |in |on )?(?:the )?${reEsc(p.label)}(?=[ ,.])`, 'i'), () => dates(p.from, p.to))) break;
      }
    }
  }
  for (const s of [...(aCtx.seasons ?? [])].sort((a, b) => b.label.length - a.label.length)) {
    if (take(new RegExp(` (?:in |on )?(?:the )?(?:(playoffs?|regular season) (?:in |of )?)?${reEsc(s.label)}(?: (playoffs?|regular season))?(?=[ ,.])`, 'i'), (m) => {
      const phase = m[1] ?? m[2];
      said.mode = `lg${phase ? (/^p/i.test(phase) ? 'p' : 'r') : ''}${s.mode.slice(2)}`;
    })) break;
  }
  // A club you played for -- unless it is the one across ("against ...").
  for (const c of [...(aCtx.clubs ?? [])].sort((a, b) => b.name.length - a.name.length)) {
    const name = c.name.trim();
    if (name.length < 3) continue;
    const m = t.match(new RegExp(` ((?:for|at|in|with|on|playing for) (?:the )?)?${reEsc(name)}(?=[ ,.])`, 'i'));
    if (!m) continue;
    if (/(?:against|vs\.?|versus|and|or) $/i.test(t.slice(0, m.index + 1)) || (!m[1] && name.length < 5)) continue;
    said.club = c.clubId;
    t = `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`;
    break;
  }
  if (!('mode' in said)) {
    const mode = (id) => () => { said.mode = id; };
    take(/ (?:in |on )?(?:the )?(?:public|pubs?) (?:6s|6v6|sixes|6 on 6)(?: games?)?(?=[ ,.])| (?:in )?(?:6s|6v6) pubs?(?=[ ,.])/i, mode('6s'))
    || take(/ (?:in )?(?:(?:public|pubs?) )?(?:3s|3v3|threes|3 on 3)(?: pubs?| games?)?(?=[ ,.])/i, mode('3s'))
    || take(/ (?:in )?privates? (?:6s|6v6|sixes)(?: games?)?(?=[ ,.])/i, mode('p6'))
    || take(/ (?:in )?(?:the )?league (?:games? )?(?:in )?(?:the )?playoffs?(?=[ ,.])| (?:in )?(?:the )?playoffs?(?: games?)?(?=[ ,.])/i, mode('lgp'))
    || take(/ (?:in )?(?:the )?league regular season(?=[ ,.])| (?:in )?(?:the )?regular season(?=[ ,.])/i, mode('lgr'))
    || take(/ (?:in )?(?:the )?leagues?(?: games?)?(?=[ ,.])/i, mode('lg'))
    || take(/ (?:my )?ea (?:career|numbers|stats)(?: stats)?(?=[ ,.])/i, mode('ea'));
  }
  const pos = (list) => () => { said.pos = list; };
  // "With goalie X", "best D partner" speak of someone else: only "as", "at", "in", "on" and the bare slots are his own.
  take(/ (?:as (?:a )?|when i(?:'m| am| play)? (?:a |in |as a )?|playing )(?:goalies?|goaltender|goaler|g|net)(?=[ ,.])| in (?:net|goal)(?=[ ,.])| my goalie(?= stats)/i, pos('G'))
  || take(/ my (lw|rw|ld|rd|c|g)(?= (?:stats|numbers|games))/i, (m) => { said.pos = m[1].toLowerCase() === 'g' ? 'G' : [m[1].toUpperCase()]; })
  || take(/ as (?:a )?skater(?=[ ,.])| my skater(?= stats)/i, pos([...SKATER]))
  || take(/ (?:as (?:a )?|at |on )(?:forward|fwd)s?(?=[ ,.])| up front(?=[ ,.])/i, pos(['C', 'LW', 'RW']))
  || take(/ (?:as (?:a )?|at |on )(?:winger|wing)s?(?=[ ,.])/i, pos(['LW', 'RW']))
  || take(/ (?:as (?:a )?|at |on )(?:defen[cs]e(?:m[ae]n)?|d|d-?m[ae]n|blue ?line)(?=[ ,.])/i, pos(['LD', 'RD']))
  || take(/ (?:as (?:a )?|at |on )?((?:(?:lw|rw|ld|rd|left wing|right wing|cent(?:er|re))|(?:(?<=(?:as|as a|at|on|and|or|,) )c))(?:(?:,| and| or|,? &)? ?(?:lw|rw|ld|rd|c|cent(?:er|re)|left wing|right wing))*)(?=[ ,.])/i, (m) => {
    const words = m[1].toLowerCase().replace(/left wing/g, 'lw').replace(/right wing/g, 'rw').replace(/cent(?:er|re)/g, 'c').match(/lw|rw|ld|rd|c/g) ?? [];
    said.pos = SKATER.filter((p) => words.includes(p.toLowerCase()));
    return said.pos.length > 0;
  });
  const rest = t.replace(/[.,;:]+(?= |$)/g, ' ').trim().split(/\s+/).filter((w) => w && !FILLER.has(w.toLowerCase()));
  return { said, rest: rest.join(' ') };
}

/** "Compare public 6s vs league as a goalie": Compare's sides when the pills can hold every one of them, else null. */
export function readCompare(aText, aCtx) {
  const m = aText.trim().replace(/[?!.]+$/, '').match(/^(?:can you )?compare (?:my |me |stats |games )*(.+)$/i);
  if (!m) return null;
  // "vs" first: "from Nov 3 to Dec 20" holds a "to" of its own.
  const vs = m[1].split(/ (?:vs\.?|versus) /i);
  const parts = vs.length > 1 ? vs : m[1].split(/ (?:with|to|against) /i);
  if (parts.length < 2 || parts.length > 4) return null;
  let pos = null;
  const sides = [];
  for (const p of parts) {
    const { said, rest } = readPhrase(p, aCtx);
    const era26 = /^nhl ?26$/i.test(rest);
    if (rest && !era26) return null;
    if (said.pos) {
      if (pos && String(pos) !== String(said.pos)) return null;
      pos = said.pos;
    }
    if (said.mode === 'ea') return null;
    if (!era26 && said.mode == null && said.club == null && !('from' in said) && !/\ball\b/i.test(p)) return null;
    sides.push({ mode: said.mode ?? 'all', club: said.club ?? null, from: said.from ?? null, to: said.to ?? null, era26 });
  }
  return { sides, pos };
}
