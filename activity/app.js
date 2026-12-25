// The Activity hello-world (Dec 24 2026): proves the pipe, nothing else.
// Page -> Discord's proxy -> our site (these files), our API (/api) and the
// identity server (/id). The page never says who it is: Discord gives it a
// one-time code, our server checks that code and answers.
// The Discord kit (discord-sdk.js) is @discord/embedded-app-sdk 2.5.0
// bundled into one file: Discord blocks outside CDNs inside an Activity.
(function () {
  'use strict';

  // Inside Discord the host is <application id>.discordsays.com, so the same
  // page serves the dev bot and the real one.
  var CLIENT_ID = (/^(\d+)\.discordsays\.com$/.exec(location.hostname) || [])[1];

  function set(id, state, text) {
    var li = document.getElementById(id);
    li.className = state;
    li.querySelector('span').textContent = text || '';
  }

  function timeout(promise, ms, what) {
    return Promise.race([promise, new Promise(function (_, reject) {
      setTimeout(function () { reject(new Error(what + ' timed out after ' + (ms / 1000) + ' s')); }, ms);
    })]);
  }

  // One GET, a short answer either way: status + the first bytes of the body.
  function probe(path) {
    return timeout(fetch(path, { cache: 'no-store' }), 8000, path).then(function (res) {
      return res.text().then(function (body) {
        return { path: path, ok: res.ok && body.indexOf('"ok"') >= 0, status: res.status,
                 body: body.slice(0, 60) };
      });
    }, function (err) {
      return { path: path, ok: false, status: 0, body: String(err && err.message || err) };
    });
  }

  set('s-page', 'ok', location.host);

  var inDiscord = /[?&]frame_id=/.test(location.search);
  if (!inDiscord) {
    set('s-sdk', 'bad', 'Not inside Discord. Open this from the Launch command of the bot.');
    set('s-where', 'wait', 'skipped');
    set('s-api', 'wait', 'skipped');
    set('s-me', 'wait', 'skipped');
    set('s-mgr', 'wait', 'skipped');
    return;
  }

  // JSON in, JSON out; an error answer becomes a readable Error.
  function call(path, options) {
    return timeout(fetch(path, options), 15000, path).then(function (res) {
      return res.json().then(function (body) {
        if (!res.ok) throw new Error(path + ' -> ' + res.status + ' ' + (body.error || ''));
        return body;
      }, function () { throw new Error(path + ' -> ' + res.status + ', not JSON'); });
    });
  }

  // Discord asks the person once; our server turns the code into a session.
  function signIn() {
    return sdk.commands.authorize({
      client_id: CLIENT_ID, response_type: 'code', state: '', prompt: 'none', scope: ['identify']
    }).then(function (answer) {
      return call('/id/session', { method: 'POST', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: answer.code }) });
    }).then(function (opened) {
      return call('/id/me', { cache: 'no-store', headers: { Authorization: 'Bearer ' + opened.session } });
    });
  }

  var sdk;
  try {
    sdk = new DiscordKit.DiscordSDK(CLIENT_ID);
  } catch (err) {
    set('s-sdk', 'bad', String(err && err.message || err));
    return;
  }

  timeout(sdk.ready(), 15000, 'ready()').then(function () {
    set('s-sdk', 'ok', 'kit 2.5.0, platform ' + (sdk.platform || '?'));
    set('s-where', sdk.guildId ? 'ok' : 'bad',
        'server ' + (sdk.guildId || 'none') + ', channel ' + (sdk.channelId || 'none'));
  }, function (err) {
    set('s-sdk', 'bad', String(err && err.message || err));
    set('s-where', 'wait', 'skipped');
  }).then(function () {
    // The mapping /api -> api.elviteamtracker.com, with and without the
    // /.proxy prefix: the docs show both, this tells which one is real.
    return Promise.all([probe('/api/health'), probe('/.proxy/api/health')]);
  }).then(function (results) {
    var good = results.filter(function (r) { return r.ok; });
    var text = results.map(function (r) {
      return r.path + ' -> ' + (r.status || 'no answer') + ' ' + r.body;
    }).join('  |  ');
    set('s-api', good.length ? 'ok' : 'bad', text);
    return signIn();
  }).then(function (me) {
    set('s-me', 'ok', 'Hello ' + me.name);
    var here = me.servers.filter(function (g) { return g.id === sdk.guildId; })[0];
    set('s-mgr', here ? 'ok' : 'bad', !here ? 'The bot does not see you in this server.'
        : (here.manager ? 'Yes, you manage ' : 'No, you are a member of ') + here.name);
  }).catch(function (err) {
    set('s-me', 'bad', String(err && err.message || err));
    set('s-mgr', 'wait', 'skipped');
  });
})();
