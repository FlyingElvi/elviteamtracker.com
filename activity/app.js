// The Discord Activity shell: who is here, in which server, and what they came
// for: their own page (the site's Overview), the server setup, its tournament, or one
// team's weeks and lineups (the Manage page).
// Page -> Discord's proxy -> our site (these files) and our server (/id). The
// page never says who it is: Discord gives it a one-time code, our server
// checks that code and answers with a session.
// The Discord kit (discord-sdk.js) is @discord/embedded-app-sdk 2.5.0 bundled
// into one file: Discord blocks outside CDNs inside an Activity.
(function () {
  'use strict';

  var root = document.getElementById('app');
  // Inside Discord the host is <application id>.discordsays.com, so the same
  // page serves the dev bot and the real one.
  var CLIENT_ID = (/^(\d+)\.discordsays\.com$/.exec(location.hostname) || [])[1];
  var TOURNAMENT = -1;              // asked for in a team's place (the bot's ActivityTeams)
  var HOME = -2;                    // and so is the person's own page
  // Discord may still open this folder as its root (the portal's URL Mappings): the site is out of reach then.
  var SITE = /^\/activity\//.test(location.pathname);
  var sdk = null;
  var session = null;
  // Discord's own strip covers the top of the page on a phone only (base.css).
  if (/[?&]platform=mobile(&|$)/.test(location.search)) document.documentElement.classList.add('phone');
  var files = null;                 // where the Manage page's own files are, for this person

  function message(title, text, retry) {
    var box = document.createElement('main');
    box.className = 'sp-center';
    var h = document.createElement('h1');
    h.textContent = title;
    var p = document.createElement('p');
    p.textContent = text;
    box.append(h, p);
    if (retry) {
      var b = document.createElement('button');
      b.className = 'btn go';
      b.textContent = 'Try again';
      b.onclick = start;
      box.append(b);
    }
    root.replaceChildren(box);
  }

  function timeout(promise, ms) {
    return Promise.race([promise, new Promise(function (_, reject) {
      setTimeout(function () { reject(new Error('That took too long. Try again.')); }, ms);
    })]);
  }

  function call(method, path, body) {
    var headers = {};
    if (session) headers.Authorization = 'Bearer ' + session;
    if (body) headers['Content-Type'] = 'application/json';
    return timeout(fetch('/id' + path, { method: method, headers: headers, cache: 'no-store',
      body: body ? JSON.stringify(body) : undefined }), 30000).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (out) {
        if (res.ok) return out;
        var err = new Error(out.error || 'Something went wrong. Try again in a moment.');
        err.status = res.status;
        throw err;
      });
    });
  }

  // Discord asks the person once; our server turns the code into a session.
  function signIn() {
    session = null;
    return sdk.commands.authorize({
      client_id: CLIENT_ID, response_type: 'code', state: '', prompt: 'none', scope: ['identify']
    }).then(function (answer) {
      return call('POST', '/session', { code: answer.code });
    }).then(function (opened) { session = opened.session; files = '/id/files/' + opened.files; }, function (err) {
      if (err.status === 401) err.message = 'Discord is slow to sign you in right now. Try again in a minute.';
      throw err;
    });
  }

  // Discord takes some five sign-ins a minute, then refuses (Jan 1, 2027): a page that starts itself
  // over hands its session to the next. Once only, so that opening the Activity always asks who is here.
  function keep() {
    try { if (session) sessionStorage.setItem('kept', JSON.stringify([session, files])); } catch (err) { /* asks again */ }
  }
  function kept() {
    try {
      var was = JSON.parse(sessionStorage.getItem('kept'));
      sessionStorage.removeItem('kept');
      if (was) { session = was[0]; files = was[1]; }
      return !!was;
    } catch (err) { return false; }
  }

  // A session lasts an hour: past it, sign in again and repeat, once.
  function signedIn(method, path, body) {
    return call(method, path, body).catch(function (err) {
      if (err.status !== 401) throw err;
      return signIn().then(function () { return call(method, path, body); });
    });
  }

  function start() {
    message('Loading…', '');
    if (!CLIENT_ID || !/[?&]frame_id=/.test(location.search)) {
      message('Open this in Discord', 'This page runs inside Discord, from the bot’s own buttons.');
      return;
    }
    try {
      sdk = sdk || new DiscordKit.DiscordSDK(CLIENT_ID);
    } catch (err) {
      message('Discord didn’t answer', String(err && err.message || err), true);
      return;
    }
    timeout(sdk.ready(), 15000).then(function () {
      if (!sdk.guildId) {
        message('Open this in a server', 'The setup is for one Discord server: open it from a channel there.');
        return null;
      }
      var base = '/servers/' + sdk.guildId + '/';
      return (kept() ? Promise.resolve() : signIn()).then(function () { return signedIn('GET', base + 'start'); }).then(function (who) {
        // What they clicked in Discord, else what this page showed before a
        // refresh, else the setup, or their team when they only run one.
        var last = who.asked ? who.asked.at : 0;   // already answered or not, that click is not news to watch()
        who.asked = fresh(who.asked);
        var inHash = /^#team=(\d+)$/.exec(location.hash);
        who.home = who.home && SITE;
        var wanted = who.asked ? who.asked.team : inHash ? Number(inHash[1]) : location.hash === '#tournament' ? TOURNAMENT
          : location.hash === '#setup' || !who.home ? 0 : HOME;
        if (wanted === HOME && !who.home) wanted = 0;
        var team = who.teams.filter(function (t) { return t.team === wanted; })[0];
        if (!team && wanted !== HOME && !who.manager && who.teams.length === 1) team = who.teams[0];
        var tournament = who.manager && wanted === TOURNAMENT;
        watch(base, last, team ? team.team : tournament || wanted === HOME ? wanted : 0);
        if (who.home) host(base, who, team ? team.team : wanted);
        if (wanted === HOME) return site();
        if (who.home) header();
        if (team) return manage(base, team);
        if (location.hash) clean();
        if (tournament) history.replaceState(null, '', '#tournament');
        else if (who.home) history.replaceState(null, '', '#setup');
        if (!who.manager && who.teams.length) return pickTeam(base, who.teams);
        return ServerPanel.mount(root, {
          crest: function (clubId) { return files + '/crest/' + clubId + '?server=' + sdk.guildId; },
          setup: function () { return signedIn('GET', base + (tournament ? 'tournament' : 'setup')); },
          members: function (name) { return signedIn('GET', base + 'members?name=' + encodeURIComponent(name)); },
          search: function (name) { return signedIn('GET', base + 'search?name=' + encodeURIComponent(name)); },
          logos: function () { return signedIn('GET', base + 'logos'); },
          send: function (action, body) { return signedIn('POST', base + action, body); }
        }, tournament);
      });
    }).catch(function (err) {
      if (err && err.status === 403) message('For managers', err.message);
      else message('Couldn’t open this', String(err && err.message || err), true);
    });
  }

  // What the site's own pages (their auth.js) find here, in a frame: the person's session, the way
  // out to the browser, and for who runs something here, the header's Manage: this server's teams, its setup.
  function host(base, who, on) {
    var opened = null;
    // A club in no league has no week to manage: it gets its league in the setup (elvis, Jan 1, 2027).
    var run = who.teams.filter(function (t) { return t.league !== false; }).map(function (t) { return { team: t.team, label: t.name, on: t.team === on, hash: '#team=' + t.team }; });
    if (who.manager) run.push({ team: 0, label: 'Server setup', on: on === 0 || on === TOURNAMENT, hash: '#setup' });
    window.SiteHost = {
      api: location.origin + '/api',
      phone: document.documentElement.classList.contains('phone'),
      session: function () {
        if (!opened || opened.until < Date.now()) {
          var mine = opened = { until: Date.now() + 60000 };
          mine.answer = signedIn('GET', base + 'site').then(function (got) {
            mine.until = got.expiresAt * 1000 - 600000;
            return got.session;
          });
          mine.answer.catch(function () { if (opened === mine) opened = null; });
        }
        return opened.answer;
      },
      files: files,
      call: siteCall,
      playbook: function (query) {
        playbookOver(query, function (method, path, body) {
          return siteCall(method, path + '?club=' + encodeURIComponent(new URLSearchParams(query).get('club') || ''), body);
        }, 'My leagues');
      },
      open: function (url) { sdk.commands.openExternalLink({ url: url }).catch(function () { /* they said no */ }); },
      failed: function () { message('The stat server didn’t answer', 'Try again in a moment.', true); },
      run: run,
      manage: function (i) { to(run[i].hash); },
      page: function (path) { to('#home=' + path); },
      bar: function (height, open) {
        document.documentElement.style.setProperty('--bar', height + 'px');
        var bar = document.getElementById('bar');
        if (bar) bar.classList.toggle('open', open);
      }
    };
  }

  // The site's API, for this person: what its pages would ask with their cookie.
  function siteCall(method, path, body) {
    return window.SiteHost.session().then(function (key) {
      var headers = { Authorization: 'Bearer ' + key };
      if (body) { headers['Content-Type'] = 'application/json'; headers['X-ETT'] = '1'; }
      return timeout(fetch('/api' + path, { method: method, headers: headers, cache: 'no-store', credentials: 'omit',
        body: body ? JSON.stringify(body) : undefined }), 30000);
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (out) {
        if (res.ok) return out;
        throw Object.assign(new Error(out.error || 'HTTP ' + res.status), { status: res.status });
      });
    });
  }

  // Another page of the Activity: this one starts over on it.
  function to(hash) {
    clean();
    history.replaceState(null, '', hash);
    again();
  }

  // The site itself, on the page asked from the header over one of ours, else the Overview.
  function site() {
    var page = new URL((/^#home=(\/.*)$/.exec(location.hash) || [0, '/'])[1], location.origin);
    history.replaceState(null, '', '#home');
    return window.SiteHost.session().then(function () {
      root.replaceChildren(frame('site', 'Elvi’s Team Tracker',
        page.origin === location.origin ? page.pathname + page.search + page.hash : '/'));
    });
  }

  function frame(name, title, src) {
    var f = document.createElement('iframe');
    f.className = name;
    f.title = title;
    f.src = src;
    return f;
  }

  // The same header over our own pages.
  function header() {
    if (document.getElementById('bar')) return;
    var bar = document.createElement('div');
    bar.id = 'bar';
    bar.append(frame('bar', 'Menu', 'bar.html?v=3'));
    document.documentElement.classList.add('barred');
    document.body.prepend(bar);
  }

  // A click in Discord counts once: after it, the page goes where its own tabs say.
  function fresh(asked) {
    var seen = 0;
    try {
      seen = Number(sessionStorage.getItem('asked') || 0);
      if (asked) sessionStorage.setItem('asked', asked.at);
    } catch (err) { /* no storage here: as before */ }
    return asked && asked.at > seen ? asked : null;
  }

  // Starts this page over. Discord's kit talks to the page named as the referrer, and a plain
  // reload names this one: without a referrer it talks to whoever holds the frame, Discord.
  function again() {
    var meta = document.createElement('meta');
    meta.name = 'referrer';
    meta.content = 'no-referrer';
    document.head.append(meta);
    keep();
    location.reload();
  }

  // The address without what the Manage page keeps in it. The rest is Discord's.
  function clean() {
    var url = new URL(location.href);
    url.searchParams.delete('view');
    url.hash = '';
    history.replaceState(null, '', url);
  }

  // A click on another button in Discord brings this page back as it was: when
  // it asks for something else, start over on that.
  var watching = null;
  function watch(base, at, team) {
    clearInterval(watching);
    watching = setInterval(function () {
      if (document.hidden) return;
      signedIn('GET', base + 'asked').then(function (now) {
        if (!now.asked || now.asked.at <= at) return;
        at = now.asked.at;
        if (now.asked.team === team) return;
        clean();
        again();
      }, function () { /* next time */ });
    }, 4000);
  }

  // Runs several teams, not the server.
  function pickTeam(base, teams) {
    message('Which team?', '');
    var box = root.firstChild;
    box.lastChild.remove();
    teams.forEach(function (t) {
      var b = document.createElement('button');
      b.className = 'btn big';
      b.textContent = t.name;
      b.onclick = function () { location.hash = 'team=' + t.team; again(); };
      box.append(b);
    });
  }

  // The site's Manage page (served by our server, for this person), on one team.
  function manage(base, team) {
    history.replaceState(null, '', '#team=' + team.team);
    var frame = document.createElement('main');
    frame.id = 'members';
    var wrap = document.createElement('div');
    wrap.className = 'wrap';
    var wait = document.createElement('p');
    wait.className = 'members-wait';
    wait.textContent = 'Loading…';
    wrap.append(wait);
    frame.append(wrap);
    root.replaceChildren(frame);
    window.ManageHost = {
      files: files,
      call: function (method, path, body) {
        return signedIn(method, base + 'manage/' + team.team + '/' + path.replace(/^\/(manage\/)?/, ''), body);
      },
      seasons: seasons
    };
    // Its look takes the setup's place: both name things .btn and .in.
    var css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = files + '/manage/app.css';
    // Dark like the rest of the Activity (base.css), whatever the phone is set to.
    css.onload = function () {
      for (var i = css.sheet.cssRules.length - 1; i >= 0; i--) {
        var rule = css.sheet.cssRules[i];
        if (rule.media && /prefers-color-scheme: *light/.test(rule.media.mediaText)) css.sheet.deleteRule(i);
      }
    };
    document.getElementById('panel-css').replaceWith(css);
    return new Promise(function (done, failed) {
      var app = document.createElement('script');
      app.type = 'module';
      app.src = files + '/manage/app.js';
      app.onload = done;
      app.onerror = function () { failed(new Error('The page didn’t load. Try again in a moment.')); };
      document.body.append(app);
    });
  }

  // The Manage page's My seasons tab: the site's My leagues deck (seasons.js), in a
  // tree of its own, so neither page's look or clicks reach the other.
  function seasons(box) {
    var tree = box.attachShadow({ mode: 'open' });
    var css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'seasons.css?v=44';
    var deck = document.createElement('div');
    var host = window.SeasonsHost = { root: deck, call: window.ManageHost.call };
    return new Promise(function (done, failed) {
      css.onerror = failed;
      css.onload = function () {
        var app = document.createElement('script');
        app.type = 'module';
        app.src = 'seasons.js?v=44';
        app.onload = function () { done(host); };
        app.onerror = failed;
        document.body.append(app);
      };
      tree.append(css, deck);
    });
  }

  // The team's Playbook, over everything: a page of its own in a frame, so its
  // keys, names and look stay its own. Closing only hides it: what was being
  // drawn is still there.
  var playbook = null, drawn = null;
  function openPlaybook(link) { playbookOver(new URL(link.getAttribute('href'), location.href).search, window.ManageHost.call, 'My seasons'); }
  function playbookOver(query, call, from) {
    if (playbook && drawn !== query) { playbook.remove(); playbook = null; }   // another team's
    drawn = query;
    if (playbook) {
      playbook.hidden = false;
      if (playbook.contentWindow.shown) playbook.contentWindow.shown();
    } else {
      window.PlaybookHost = {
        call: call,
        from: from,
        close: function () { playbook.hidden = true; document.body.classList.remove('in-playbook'); },
        browser: function (play) {
          sdk.commands.openExternalLink({ url: 'https://elviteamtracker.com/playbook/' + query + '&play=' + play })
            .catch(function () { /* they said no */ });
        }
      };
      playbook = document.createElement('iframe');
      playbook.className = 'playbook';
      playbook.title = 'Playbook';
      playbook.src = 'playbook.html' + query;
      document.body.append(playbook);
    }
    document.body.classList.add('in-playbook');
    playbook.focus();
  }

  // Discord keeps an Activity on its own page: a link goes to the person's browser.
  document.addEventListener('click', function (e) {
    var on = e.composedPath()[0];     // the link itself, inside the deck's own tree too
    var p = on.closest && on.closest('a[data-playbook]');
    if (p) { e.preventDefault(); openPlaybook(p); return; }
    var a = on.closest && on.closest('a[target=_blank]');
    if (!a || !sdk) return;
    e.preventDefault();
    sdk.commands.openExternalLink({ url: new URL(a.getAttribute('href'), 'https://elviteamtracker.com').href })
      .catch(function () { /* they said no */ });
  });

  start();
})();
