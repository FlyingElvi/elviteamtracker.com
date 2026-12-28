// The Discord Activity shell: who is here, in which server, and what they came
// for: the server setup, its tournament, or one team's weeks and lineups (the Manage page).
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
    }).then(function (opened) { session = opened.session; files = '/id/files/' + opened.files; });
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
      return signIn().then(function () { return signedIn('GET', base + 'start'); }).then(function (who) {
        // What they clicked in Discord, else what this page showed before a
        // refresh, else the setup, or their team when they only run one.
        var kept = /^#team=(\d+)$/.exec(location.hash);
        var wanted = who.asked ? who.asked.team : kept ? Number(kept[1]) : location.hash === '#tournament' ? TOURNAMENT : 0;
        var team = who.teams.filter(function (t) { return t.team === wanted; })[0];
        if (!team && !who.manager && who.teams.length === 1) team = who.teams[0];
        var tournament = who.manager && wanted === TOURNAMENT;
        watch(base, who.asked ? who.asked.at : 0, team ? team.team : tournament ? TOURNAMENT : 0);
        if (team) return manage(base, team);
        if (location.hash) clean();
        if (tournament) history.replaceState(null, '', '#tournament');
        if (!who.manager && who.teams.length) return pickTeam(base, who.teams);
        return ServerPanel.mount(root, {
          crest: function (clubId) { return files + '/crest/' + clubId + '?server=' + sdk.guildId; },
          setup: function () { return signedIn('GET', base + (tournament ? 'tournament' : 'setup')); },
          members: function (name) { return signedIn('GET', base + 'members?name=' + encodeURIComponent(name)); },
          search: function (name) { return signedIn('GET', base + 'search?name=' + encodeURIComponent(name)); },
          send: function (action, body) { return signedIn('POST', base + action, body); }
        }, tournament);
      });
    }).catch(function (err) {
      if (err && err.status === 403) message('For managers', err.message);
      else message('Couldn’t open this', String(err && err.message || err), true);
    });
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
        location.reload();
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
      b.onclick = function () { location.hash = 'team=' + t.team; location.reload(); };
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
    css.href = 'seasons.css?v=42';
    var deck = document.createElement('div');
    var host = window.SeasonsHost = { root: deck, call: window.ManageHost.call };
    return new Promise(function (done, failed) {
      css.onerror = failed;
      css.onload = function () {
        var app = document.createElement('script');
        app.type = 'module';
        app.src = 'seasons.js?v=42';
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
  var playbook = null;
  function openPlaybook(link) {
    if (playbook) {
      playbook.hidden = false;
      if (playbook.contentWindow.shown) playbook.contentWindow.shown();
    } else {
      var query = new URL(link.getAttribute('href'), location.href).search;
      window.PlaybookHost = {
        call: window.ManageHost.call,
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
