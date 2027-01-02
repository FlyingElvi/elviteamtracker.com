// The members' pages /fc/, /myleagues/ and /manage/: neutral shells, filled here for who may see them. A file of its own
// since Jan 1, 2027: inside the Discord Activity no script written in a page runs.
import { mountAuth, ask, ACTIVITY, API_BASE } from '/leaderboards/auth.js?v=39';

// My leagues is a static file of the site, like the cards (the API sends JSON only). It lives in /activity/: the
// Activity's own My seasons tab shows the same deck. Bump its v when seasons.js / seasons.css change (here and in
// activity/app.js): the phones keep files. The other page's code and look come from the API, for this session only.
const SEASONS = '?v=44';
const LEAGUES = location.pathname === '/myleagues/';

const box = document.querySelector('#members .wrap');
const none = (aTitle, aText) => { box.innerHTML = `<div class="members-none"><h1>${aTitle}</h1><p>${aText}</p></div>`; };

/** A file of the API's as an address the page may load: in Discord the session goes in a header, which no tag sends. */
async function file(aName, aType) {
  const r = await fetch(`${API_BASE}${location.pathname}${aName}`, { credentials: 'include', cache: 'no-store' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return URL.createObjectURL(new Blob([await r.text()], { type: aType }));
}

function load(aCss, aJs, aSigned) {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  const app = document.createElement('script');
  app.type = 'module';
  if (aSigned) css.crossOrigin = app.crossOrigin = 'use-credentials';
  css.href = aCss;
  app.src = aJs;
  document.head.append(css);
  document.body.append(app);
}

const me = await mountAuth();
const mine = me.signedIn && (me.links ?? []).some((l) => l.href === location.pathname
  || String(l.href).startsWith(`${location.pathname}?`));
// What the page's own code finds here: where the API is, and a yes/no box that shows in Discord too.
window.ETT = { api: API_BASE, ask, discord: !!ACTIVITY };
// The session couldn't be checked (a slow moment on the server): say so, rather than telling a member the page isn't there.
const slow = () => none('Unavailable right now', 'Try again in a minute. <a href="">Reload</a>');
if (!me.available) slow();
else if (!mine) none('Page not found', '<a href="/">Back to the home page</a>');
else if (LEAGUES) load(`/activity/seasons.css${SEASONS}`, `/activity/seasons.js${SEASONS}`);
else if (!ACTIVITY) load(`${API_BASE}${location.pathname}app.css`, `${API_BASE}${location.pathname}app.js`, true);
else if (location.pathname === '/manage/') {
  // The page of any team he runs, the way the shell holds the ones of this server: its files from there too.
  let lot = null, seen = null;
  window.ManageHost = {
    files: ACTIVITY.files,
    async call(aMethod, aPath, aBody) {
      // No socket through Discord, and the public API has no version alone: the week on screen has it, asked again now and then.
      if (aPath === '/manage/version') {
        if (!lot) return { v: 0 };
        if (!seen || seen.lot !== lot || Date.now() - seen.at > 10000) {
          seen = { lot, at: Date.now(), v: 0 };
          seen.v = (await ACTIVITY.call('GET', `/manage/week?lot=${lot}`)).version || 0;
        }
        return { v: seen.v };
      }
      lot = /^\/manage\/week\?lot=(\d+)/.exec(aPath)?.[1] ?? lot;
      return ACTIVITY.call(aMethod, aPath, aBody);
    },
  };
  load(`${ACTIVITY.files}/manage/app.css`, `${ACTIVITY.files}/manage/app.js`);
} else {
  try {
    load(...await Promise.all([file('app.css', 'text/css'), file('app.js', 'text/javascript')]));
  } catch { slow(); }
}
