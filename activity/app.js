// The Discord Activity shell: who is here and in which server, then the panel.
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
  var sdk = null;
  var session = null;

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
      b.className = 'sp-btn go';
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
    }).then(function (opened) { session = opened.session; });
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
      return signIn().then(function () {
        return ServerPanel.mount(root, {
          setup: function () { return signedIn('GET', base + 'setup'); },
          search: function (name) { return signedIn('GET', base + 'search?name=' + encodeURIComponent(name)); },
          send: function (action, body) { return signedIn('POST', base + action, body); }
        });
      });
    }).catch(function (err) {
      if (err && err.status === 403) message('For server managers', err.message);
      else message('Couldn’t open the setup', String(err && err.message || err), true);
    });
  }

  start();
})();
