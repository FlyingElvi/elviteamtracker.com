// The Activity hello-world (Dec 24 2026): proves the pipe, nothing else.
// Page -> Discord's proxy -> our site (these files) and our API (/api).
// The Discord kit (discord-sdk.js) is @discord/embedded-app-sdk 2.5.0
// bundled into one file: Discord blocks outside CDNs inside an Activity.
(function () {
  'use strict';

  var CLIENT_ID = '1586023303641038900';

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
    return;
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
    document.getElementById('foot').textContent =
        'Next: who am I (the sign-in through Discord). Not wired yet.';
  });
})();
