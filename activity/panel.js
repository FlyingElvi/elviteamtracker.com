// The server setup panel (Dec 25). It does not know where it runs: the shell
// (the Discord Activity today, the site or the app later) hands it an element
// and an `api` with setup(), search(name) and send(action, body). Every send
// answers the fresh setup, so the page always shows what the server has.
//
// Guided on purpose (elvis, Dec 25): the home asks what you want to do, then
// one question per screen. Never a page of settings.
(function () {
  'use strict';

  var GAMES = { all: 'Every game', private: 'Private games only', league: 'League games only' };
  var GAMES_TEXT = { all: 'League, private, pubs and club finals.', private: 'No pubs, no club finals.',
    league: 'Only the games of its leagues.' };
  var GAMES_OF = { all: 'all', private_only: 'private', league_only: 'league' };
  var KINDS = [
    { id: 'primary', title: 'Our team', text: 'One of this server’s own clubs. Its games get posted.' },
    { id: 'affiliate', title: 'An affiliate', text: 'Another club some of our players also play for. Only the games they play in get posted.' },
    { id: 'scout', title: 'A rival', text: 'An opponent to keep an eye on. Its games against our other rivals get posted.' }
  ];

  // el('div.row', { onclick: f }, child, 'text'): text is never read as HTML.
  function el(tag, props) {
    var parts = tag.split('.');
    var node = document.createElement(parts[0]);
    if (parts.length > 1) node.className = parts.slice(1).join(' ');
    Object.keys(props || {}).forEach(function (key) {
      if (key.slice(0, 2) === 'on') node.addEventListener(key.slice(2), props[key]);
      else if (key in node && typeof props[key] !== 'string') node[key] = props[key];
      else node.setAttribute(key, props[key]);
    });
    Array.prototype.slice.call(arguments, 2).flat(9).forEach(function (child) {
      if (child != null && child !== false) node.append(child);
    });
    return node;
  }

  function initials(name) {
    var words = name.replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean);
    return ((words[0] || '?')[0] + (words[1] || '').slice(0, 1)).toUpperCase();
  }

  // "Test › #scores", the way Discord's own channel list reads.
  function path(category, name) { return (category ? category + ' › ' : '') + '#' + name; }

  function ago(seconds) {
    if (!seconds) return 'Nothing posted yet';
    var min = Math.max(0, Math.round((Date.now() / 1000 - seconds) / 60));
    function n(value, unit) { return 'Last post ' + value + ' ' + unit + (value === 1 ? '' : 's') + ' ago'; }
    if (min < 60) return min < 2 ? 'Last post just now' : n(min, 'minute');
    if (min < 1440) return n(Math.round(min / 60), 'hour');
    if (min < 10080) return n(Math.round(min / 1440), 'day');
    var d = new Date(seconds * 1000);
    var opts = { month: 'short', day: 'numeric' };
    if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
    return 'Last post ' + d.toLocaleDateString('en-US', opts);
  }

  // `tournament`: the server's tournament instead of its setup (tournament.js),
  // on the same pieces. Its api.setup() answers the tournament.
  function mount(root, api, tournament) {
    var data = null;
    var stack = [{ name: 'home' }];   // the screens, the last one shows
    var busy = false;
    var problem = null;               // what went wrong, on the current screen
    var note = null;                  // a small "done" line on the home
    var searchTimer = null;
    var searchSeq = 0, searching = false;

    function top() { return stack[stack.length - 1]; }
    function channel(id) { return data.channels.filter(function (c) { return c.id === id; })[0]; }
    function channelPath(id) { var c = channel(id); return c ? path(c.category, c.name) : ''; }
    function teams() { return data.clubs.filter(function (c) { return c.kind === 'primary'; }); }
    function clubOf(screen) {
      return data.clubs.filter(function (c) {
        return c.clubId === screen.club.clubId && c.platform === screen.club.platform;
      })[0];
    }

    // --------------------------------------------------------- moving about

    function go(screen) { stack.push(screen); problem = note = null; draw(true); }
    function back() { stack.pop(); problem = note = null; draw(true); }
    function show(screens, text) { stack = screens; problem = null; note = text || null; draw(true); }
    function home(text) { stack = [{ name: 'home' }]; problem = null; note = text || null; draw(true); }

    // Sends, then hands over to `then`; a failure stays on the screen, with
    // the server's setup read again (a permission may have moved meanwhile).
    function run(action, body, then) {
      if (busy) return;
      busy = true;
      problem = null;
      draw();
      api.send(action, body).then(function (next) {
        data = next;
        busy = false;
        then();
      }, function (err) {
        return api.setup().then(function (next) { data = next; }, function () {}).then(function () {
          busy = false;
          problem = err.message;
          draw();
        });
      });
    }

    // Permissions are changed in Discord, beside the panel: read them again.
    function recheck() {
      if (busy) return;
      busy = true;
      problem = null;
      draw();
      api.setup().then(function (next) { data = next; }, function (err) { problem = err.message; })
        .then(function () { busy = false; draw(); });
    }

    // -------------------------------------------------------------- pieces

    function button(text, look, onclick, disabled) {
      return el('button.btn' + (look ? '.' + look : ''),
        { type: 'button', onclick: onclick, disabled: !!(disabled || busy) }, text);
    }

    // Its image; its initials until it loads, or when it has none. One already
    // seen shows at once: a screen is drawn again at every step.
    var seen = {};
    function badge(name, src) {
      var box = el('span.badge', { 'aria-hidden': 'true' }, initials(name));
      if (!src) return box;
      var img = el('img', { src: src, alt: '' });
      function show() { box.className = 'badge logo'; box.replaceChildren(img); }
      if (seen[src]) show();
      else img.onload = function () { seen[src] = true; show(); };
      return box;
    }
    // A logo just picked shows at once: the bot's own copy of it takes up to a minute.
    var picked = {};
    function crest(club) {
      var now = picked[club.clubId] || {};
      if (now.text) return el('span.badge.logo.emoji', { 'aria-hidden': 'true' }, now.text);
      return badge(club.name, now.src || api.crest && api.crest(club.clubId) + (now.at ? '&at=' + now.at : ''));
    }
    function crested(club) { return el('span.crested', {}, crest(club), club.name); }

    function choice(title, text, onclick, more) {
      more = more || {};
      return el('button.choice' + (more.look ? '.' + more.look : ''),
        { type: 'button', onclick: onclick, disabled: !!(more.disabled || busy) },
        more.badge, el('span.choice-main', {}, el('strong', {}, title), text && el('small', {}, text), more.extra),
        more.tag ? el('span.tag', {}, more.tag) : el('span.arrow', { 'aria-hidden': 'true' }));
    }

    function screen(title, text) {
      return el('main.sp', {},
        stack.length > 1 && el('button.back', { type: 'button', onclick: back, disabled: busy }, '‹ Back'),
        el('header', {}, el('h1', { tabindex: '-1' }, title), text && el('p.lead', {}, text)),
        Array.prototype.slice.call(arguments, 2),
        problem && el('p.problem', { role: 'alert' }, problem));
    }

    // Where something posts, its light right beside it.
    function where(post, label) {
      var text = post.channelId == null ? 'No channel, nothing gets posted'
        : post.unseen ? 'A private channel the bot can’t see'
        : post.hidden ? 'A channel you can’t see'
        : post.channel ? path(post.category, post.channel) : 'Its channel was deleted';
      var ok = post.channelId != null && post.check.ok;
      return el('span.where.' + (ok ? 'ok' : 'no'), {},
        label && post.channel && el('span.label', {}, 'Channel: '), el('span.path', {}, text),
        el('span.sr', {}, ok ? ', the bot can post there' : ', the bot can’t post there'));
    }

    function fix(check, name) {
      return el('div.fix', {},
        el('b', {}, name ? 'The bot can’t post in ' + name : 'The bot can’t post there'),
        el('ul', {}, check.why.map(function (line) { return el('li', {}, line); })),
        el('p', {}, el('strong', {}, 'To fix it: '), check.fix),
        button(busy ? 'Checking…' : 'I fixed it, check again', '', recheck));
    }

    // ---------------------------------------------------------------- home

    function clubRow(club) {
      var target = { clubId: club.clubId, platform: club.platform };
      var blocked = club.channelId == null || !club.check.ok;
      return el('li.club', {},
        crest(club),
        el('div.club-main', {}, el('strong', {}, club.name), where(club, true),
          el('small', {}, ago(club.lastPostedAt) + (club.games === 'all' ? ''
            : ' · ' + GAMES[GAMES_OF[club.games]].toLowerCase()))),
        el('div.club-acts', {},
          blocked && club.channelId != null
            && button('Fix', 'go', function () { go({ name: 'fix', club: target }); }),
          button('Edit', '', function () { go({ name: 'edit', club: target, draft: draftOf(club) }); }),
          button('Remove', 'stop', function () { go({ name: 'remove', club: target }); })));
    }

    // Teams always show. Rivals start folded; a long list of affiliates too,
    // unless one of them needs a hand.
    function clubGroup(title, kind) {
      var list = data.clubs.filter(function (c) { return c.kind === kind; });
      if (!list.length) return null;
      var rows = el('ul.clubs', {}, list.map(clubRow));
      if (kind === 'primary' || (kind !== 'scout' && list.length < 4)) return el('div', {}, el('h3', {}, title), rows);
      var blocked = list.filter(function (c) { return c.channelId == null || !c.check.ok; }).length;
      var state = stack[0];
      var isOpen = state[kind] === undefined ? kind !== 'scout' && blocked > 0 : state[kind];
      return el('details.group', { open: isOpen, ontoggle: function (e) { state[kind] = e.target.open; } },
        el('summary', {}, title + ' (' + list.length + ')',
          blocked > 0 && el('span.tag.bad', {}, blocked + ' can’t post')), rows);
    }

    function post(id) { return data.posts.filter(function (p) { return p.id === id; })[0]; }

    // What the bot posts for the whole server. One without a channel of its own
    // can go with another (`follows`), and go back to it (`fallback`).
    function postRow(p) {
      var on = p.channelId != null;
      function pick() { go({ name: 'post', post: p.id, filter: '' }); }
      return el('li.club', {},
        el('div.club-main', {}, el('strong', {}, p.title), el('small', {}, p.text),
          on ? where(p, true) : el('span.where.off', {}, 'Off'),
          p.follows && el('small', {}, 'Goes with ' + p.follows + '.')),
        el('div.club-acts', {},
          on && !p.check.ok && button('Fix', 'go', function () { go({ name: 'fix', post: p.id }); }),
          on ? button('Change channel', '', pick) : button('Turn on', 'go', pick),
          on && !p.follows && button(busy ? 'Saving…' : p.fallback ? 'Put with ' + p.fallback : 'Turn off',
            p.fallback ? '' : 'stop', function () {
              run('post', { post: p.id, channelId: null }, function () {
                home(p.fallback ? p.title + ' go with ' + p.fallback + '.' : p.title + ' are off.');
              });
            })));
    }

    function homeScreen() {
      var home = homeRows();
      // The bot's own Discord, where people ask (elvis, Dec 31). app.js opens it outside the Activity.
      home.querySelector('header').append(el('a.btn.help', { href: 'https://discord.gg/xJgUDyUhtP', target: '_blank', rel: 'noopener' }, 'Need help?'));
      return home;
    }

    function homeRows() {
      return screen('What do you want to do?', data.name,
        note && el('p.done', { role: 'status' }, note),
        choice('Add a club', data.clubs.length ? 'A team, an affiliate or a rival.'
          : 'Start with your team: its scores get posted here, on their own.',
          function () { go({ name: 'which', text: '', found: null, note: '' }); }, { look: 'main' }),
        data.clubs.length > 0 && el('section', {}, el('h2', {}, 'Your current clubs'),
          clubGroup('Teams', 'primary'), clubGroup('Affiliates', 'affiliate'), clubGroup('Rivals', 'scout')),
        leagueScreens.homeSection(),
        el('section', {}, el('h2', {}, 'Community posts'), el('ul.clubs', {}, data.posts.map(postRow))),
        lobbyScreens.homeSection(),
        frenzyScreens.homeSection());
    }

    // ----------------------------------------------------- picking a channel

    // The server's channels as Discord lists them. A channel the bot can't
    // post in says so, and opens its fix instead of being picked.
    // The lobbies need one permission more than a post does.
    function channelList(state, current, onpick, need) {
      var box = el('div.channels');
      function checkOf(c) { return need === 'lobby' && c.lobbyCheck || c.check; }
      function fill() {
        var wanted = state.filter.trim().toLowerCase().replace(/^#/, '');
        var shown = data.channels.filter(function (c) {
          return !wanted || (c.category + ' ' + c.name).toLowerCase().indexOf(wanted) >= 0;
        });
        var category = null;
        var rows = [];
        shown.forEach(function (c) {
          if (c.category !== category) {
            category = c.category;
            if (category) rows.push(el('h3', {}, category));
          }
          var here = c.id === current;
          var check = checkOf(c);
          rows.push(choice('#' + c.name, here ? 'Posts there now' : check.ok ? null : 'The bot can’t post here yet',
            function () {
              if (check.ok) { onpick(c.id); return; }
              state.blocked = state.blocked === c.id ? null : c.id;
              fill();
            }, { disabled: here, look: check.ok ? '' : 'blocked' }));
          if (state.blocked === c.id && !check.ok) rows.push(fix(check, '#' + c.name));
        });
        if (!shown.length) rows.push(el('p.lead', {}, 'No channel with that name.'));
        box.replaceChildren.apply(box, rows);
      }
      fill();
      return el('div', {},
        data.channels.length > 12 && el('input.in', { id: 'filter', type: 'text', placeholder: 'Find a channel',
          'aria-label': 'Find a channel', autocomplete: 'off', value: state.filter,
          oninput: function (e) { state.filter = e.target.value; fill(); } }),
        box,
        data.unseen > 0 && el('details.group', { open: !!state.more,
          ontoggle: function (e) { state.more = e.target.open; } },
          el('summary', {}, 'I don’t see my channel'),
          el('div.fix.plain', {}, el('p', {}, 'The bot can’t see ' + (data.unseen === 1 ? 'one private channel'
            : data.unseen + ' private channels') + ' here. To use one: edit that channel in Discord > Permissions, '
            + 'add the role ' + data.bot.role + ', and allow View Channel, Send Messages, Embed Links'
            + (need === 'lobby' ? ', Attach Files and Read Message History.' : ' and Attach Files.')),
            button(busy ? 'Checking…' : 'I did it, check again', '', recheck))));
    }

    // Roles to tick, `max` at most (one at a time when it is 1).
    // A long list has its button (`on`) at the top too.
    function roleList(state, roles, picked, max, changed, on) {
      var twin = roles.length > 12 && button(on.textContent, 'go.big', function () { on.click(); });
      var box = el('fieldset.radios', { disabled: busy });
      function fill() {
        var wanted = state.filter.trim().toLowerCase().replace(/^@/, '');
        box.replaceChildren.apply(box, [el('legend.sr', {}, 'Roles')].concat(roles.filter(function (r) {
          return !wanted || r.name.toLowerCase().indexOf(wanted) >= 0;
        }).map(function (r) {
          var has = picked.indexOf(r.id) >= 0;
          return el('label.radio', {}, el('input', { type: 'checkbox', checked: has,
            disabled: !has && max > 1 && picked.length >= max,
            onchange: function (e) {
              picked = (max === 1 ? [] : picked.filter(function (id) { return id !== r.id; }))
                .concat(e.target.checked ? [r.id] : []);
              if (max === 1 || picked.length >= max - 1) fill();
              changed(picked);
              if (twin) twin.textContent = on.textContent;
            } }), el('strong', {}, '@' + r.name));
        })));
      }
      fill();
      return [twin, roles.length > 12 && el('input.in', { type: 'text', placeholder: 'Find a role', 'aria-label': 'Find a role',
        autocomplete: 'off', value: state.filter, oninput: function (e) { state.filter = e.target.value; fill(); } }),
        roles.length ? box : el('p.lead', {}, 'This server has no roles yet.')];
    }

    // ----------------------------------------------------------- add a club

    // Only the results are redrawn while typing: the field keeps its focus.
    function results(state) {
      var box = document.getElementById('found');
      if (!box || top() !== state) return;
      box.replaceChildren.apply(box, (state.found || []).map(function (club) {
        var here = !state.onpick && data.clubs.some(function (c) { return String(c.clubId) === String(club.clubId); });
        return choice(club.name, 'Club ID ' + club.clubId, function () {
          if (state.onpick) state.onpick(club);
          else go({ name: 'kind', add: { club: club, games: 'all' } });
        }, { badge: crest(club), disabled: here, tag: here ? 'Already here' : null });
      }));
      document.getElementById('found-note').textContent = state.note;
    }

    // Every search is a question to EA. So: once they stop typing, one at a
    // time, and never again for a name (or a longer one) that found nothing.
    var NONE = 'No club starts with that. Try the start of its name, often the league’s prefix.';
    var nothing = [];

    function type(state, value) {
      state.text = value;
      state.found = null;
      clearTimeout(searchTimer);
      searchSeq++;
      var name = value.trim();
      state.note = name.length < 2 ? '' : 'Searching EA…';
      if (name.length >= 2) searchTimer = setTimeout(function () { ask(state); }, name.length < 3 ? 1500 : 800);
      results(state);
      lens(state);
    }

    function ask(state) {
      var name = state.text.trim().toLowerCase();
      clearTimeout(searchTimer);
      if (name.length < 2 || top() !== state) return;
      if (nothing.some(function (none) { return name.indexOf(none) === 0; })) {
        state.found = [];
        state.note = NONE;
        results(state);
        lens(state);
        return;
      }
      if (searching) { searchTimer = setTimeout(function () { ask(state); }, 200); return; }
      searching = true;
      state.note = 'Searching EA…';
      results(state);
      lens(state);
      var mine = searchSeq;
      api.search(name).then(function (found) {
        if (found.answered !== false && !found.clubs.length) nothing.push(name);
        if (mine !== searchSeq) return;
        state.found = found.clubs;
        state.note = found.answered === false
          ? 'EA did not answer. ' + (found.clubs.length ? 'These are the clubs the bot already knows.' : 'Try again in a moment.')
          : found.clubs.length ? '' : NONE;
        // Only a search that went wrong is worth another click.
        state.asked = found.answered === false ? null : name;
      }, function (err) { if (mine === searchSeq) state.note = err.message; }).then(function () {
        if (mine === searchSeq) results(state);
        setTimeout(function () { searching = false; lens(state); }, 1000);
      });
    }

    // The magnifier: for whoever is not sure the typing searched.
    function lens(state) {
      var button = document.getElementById('lens');
      if (!button || top() !== state) return;
      var name = state.text.trim().toLowerCase();
      button.disabled = searching || name.length < 2 || state.asked === name
        || nothing.some(function (none) { return name.indexOf(none) === 0; });
    }

    function whichScreen(state) {
      setTimeout(function () { lens(state); });
      return screen(state.title || 'Which club?', 'Type the start of its name, as it is in the game.',
        el('form.search', { onsubmit: function (e) { e.preventDefault(); if (!document.getElementById('lens').disabled) ask(state); } },
          el('input.in', { id: 'name', type: 'text', maxlength: '40', autocomplete: 'off', spellcheck: false, enterkeyhint: 'search',
            'aria-label': 'Club name', value: state.text, oninput: function (e) { type(state, e.target.value); } }),
          el('button.lens', { id: 'lens', type: 'submit', 'aria-label': 'Search' })),
        el('p.lead', { id: 'found-note', role: 'status' }), el('div.list', { id: 'found' }));
    }

    function kindScreen(state) {
      var add = state.add;
      return screen('What is ' + add.club.name + ' to this server?', null, el('div.list', {}, KINDS.map(function (k) {
        var lone = k.id === 'scout' && !teams().length;
        return choice(k.title, lone ? 'Add your own team first, a rival is always a rival of a team.' : k.text, function () {
          add.kind = k.id;
          // A rival is watched for its private matchups, the others for everything.
          add.games = k.id === 'scout' ? 'private' : 'all';
          add.scoutOf = k.id === 'scout' && teams().length === 1 ? teams()[0].clubId : null;
          go({ name: k.id === 'scout' && !add.scoutOf ? 'rivalOf' : 'place', add: add, filter: '' });
        }, { disabled: lone });
      })));
    }

    function rivalOfScreen(state) {
      return screen('A rival of which team?', null, el('div.list', {}, teams().map(function (t) {
        return choice(t.name, null, function () {
          state.add.scoutOf = t.clubId;
          go({ name: 'place', add: state.add, filter: '' });
        });
      })));
    }

    function placeScreen(state) {
      var add = state.add;
      function use(id) { add.channelId = id; go({ name: 'ready', add: add }); }
      // Adding several clubs to one channel: the last one used comes first.
      var last = data.clubs.slice().sort(function (a, b) { return b.addedAt - a.addedAt; })
        .filter(function (c) { return channel(c.channelId) && channel(c.channelId).check.ok; })[0];
      return screen('Where do its scores go?', 'Pick a channel. The bot posts the score, the 3 stars and the player cards there.',
        last && choice(channelPath(last.channelId), 'Same place as ' + last.name,
          function () { use(last.channelId); }, { look: 'main' }),
        channelList(state, null, use));
    }

    // One answer among a few, all in sight. An option: { id, title, text, off }.
    function radios(name, ask, options, value, onpick) {
      return el('fieldset.radios', { disabled: busy }, el('legend', {}, ask), options.map(function (o) {
        return el('label.radio' + (o.off ? '.off' : ''), {},
          el('input', { type: 'radio', name: name, value: o.id, checked: value === o.id, disabled: !!o.off,
            onchange: function () { onpick(o.id); } }),
          el('span', {}, el('strong', {}, o.title), (o.off || o.text) && el('small', {}, o.off || o.text)));
      }));
    }
    function gamesPicker(it, changed) {
      return radios('games', 'Which games get posted?', Object.keys(GAMES).map(function (g) {
        return { id: g, title: GAMES[g], text: GAMES_TEXT[g] };
      }), it.games, function (g) { it.games = g; changed(); });
    }

    function readyScreen(state) {
      var add = state.add;
      var c = channel(add.channelId);
      var kind = KINDS.filter(function (k) { return k.id === add.kind; })[0].title;
      var rival = add.kind === 'scout' && teams().filter(function (t) { return t.clubId === add.scoutOf; })[0];
      return screen('All good?', null,
        el('dl.sum', {},
          el('div', {}, el('dt', {}, 'Club'), el('dd', {}, crested(add.club))),
          el('div', {}, el('dt', {}, 'It is'), el('dd', {}, rival ? 'A rival of ' + rival.name : kind)),
          el('div', {}, el('dt', {}, 'Posts in'), el('dd', {}, where({ channelId: add.channelId, channel: c && c.name,
            category: c && c.category, check: c ? c.check : { ok: false } })))),
        gamesPicker(add, function () {}),
        c && !c.check.ok && fix(c.check, '#' + c.name),
        button(busy ? 'Adding…' : 'Add ' + add.club.name, 'go.big', function () {
          run('add', { clubId: Number(add.club.clubId), channelId: add.channelId, kind: add.kind,
            games: add.games, scoutOf: add.scoutOf }, function () {
            stack = [{ name: 'home' }, { name: 'added', club: add.club.name, at: channelPath(add.channelId) }];
            draw(true);
          });
        }, !c || !c.check.ok));
    }

    function addedScreen(state) {
      return screen(state.club + ' is in', 'Its next game gets posted in ' + state.at + '. Nothing else to do.',
        button('Add another club', 'big', function () {
          stack = [{ name: 'home' }];
          go({ name: 'which', text: '', found: null, note: '' });
        }),
        button('I’m done', 'go.big', function () { home(); }));
    }

    // ------------------------------------------------ edit, remove, fix, on

    function draftOf(club) { return { channelId: club.channelId, kind: club.kind, games: GAMES_OF[club.games],
      scoutOf: club.scoutGroup }; }

    // A team takes its league life along when it goes: all of it is said first.
    function losing(club) {
      var team = club.kind === 'primary' && ((data.leagues || {}).teams || []).filter(function (t) {
        return t.clubId === club.clubId && t.platform === club.platform;
      })[0];
      var going = team && team.leaving || {};
      function some(n, one) { return n + ' ' + one + (n === 1 ? '' : 's'); }
      var lost = [
        going.season && 'Its season here' + (going.weeks ? ': ' + some(going.weeks, 'week')
          + ', with the answers and the lineups' : ''),
        going.season && 'Its sign-ups and lineups still to come in Discord',
        team && team.league && 'Its ' + team.league + ' setup, its managers and its management panel',
        going.rivals && (going.rivals === 1 ? 'The rival' : 'The ' + going.rivals + ' rivals') + ' tracked for it'
      ].filter(Boolean);
      return { season: going.season, box: lost.length > 0 && el('div.fix', {}, el('b', {}, 'This goes away too'),
        el('ul', {}, lost.map(function (line) { return el('li', {}, line); }))) };
    }

    // Everything about a tracked club on one screen. A rival is always one of a team here.
    function editScreen(state) {
      var club = clubOf(state);
      if (!club) return gone();
      var draft = state.draft;
      var now = draftOf(club);
      var c = channel(draft.channelId);
      var others = teams().filter(function (t) { return t.clubId !== club.clubId; });
      var end = el('div', {});
      var whose = el('div', {});
      function fill() {
        var rival = draft.kind === 'scout';
        whose.replaceChildren.apply(whose, rival && others.length ? [radios('scoutOf', 'A rival of which team?',
          others.map(function (t) { return { id: t.clubId, title: t.name }; }), draft.scoutOf,
          function (id) { draft.scoutOf = id; fill(); })] : []);
        var leaves = now.kind === 'primary' && draft.kind !== 'primary' ? losing(club) : {};
        var same = Object.keys(now).every(function (key) { return now[key] === draft[key] || (key === 'scoutOf' && !rival); });
        end.replaceChildren.apply(end, [leaves.season && el('p.lead', {}, club.name + ' is playing ' + leaves.season + '.'),
          leaves.box, button(busy ? 'Saving…' : leaves.season ? 'End the season and save' : 'Save', 'go.big', function () {
            run('edit', { clubId: club.clubId, platform: club.platform, channelId: draft.channelId, kind: draft.kind,
              games: draft.games, scoutOf: rival ? draft.scoutOf : null, endSeason: !!leaves.season },
              function () { home(club.name + ' is updated.'); });
          }, same || draft.channelId == null || (rival && draft.scoutOf == null))].filter(Boolean));
      }
      fill();
      return screen('Edit ' + club.name, 'It counts from the next game. What is already posted stays where it is.',
        choice('Channel', null, function () { go({ name: 'editChannel', club: state.club, draft: draft, filter: '' }); },
          { extra: draft.channelId === club.channelId || !c ? where(club)
            : where({ channelId: c.id, channel: c.name, category: c.category, check: c.check }) }),
        data.logos && api.logos && choice('Logo', (picked[club.clubId] || {}).soon ? 'On its way, it takes about a minute.'
          : club.logo ? 'Shows with its scores and on its players’ cards.' : 'This server’s icon, or an emoji.',
          function () { go({ name: 'logo', club: state.club, draft: draft, filter: '', text: '', have: null }); },
          { badge: crest(club) }),
        radios('kind', 'What is it to this server?', KINDS.map(function (k) {
          return { id: k.id, title: k.title, text: k.text, off: k.id !== 'primary' && k.id !== club.kind && !others.length
            && (club.kind === 'primary' ? 'It is your only team, and ' + (k.id === 'scout' ? 'a rival' : 'an affiliate')
              + ' needs one.' : 'Add one of your own teams first.') };
        }), draft.kind, function (kind) {
          draft.kind = kind;
          draft.scoutOf = kind !== 'scout' ? now.scoutOf : now.scoutOf || (others.length === 1 ? others[0].clubId : null);
          fill();
        }), whose,
        gamesPicker(draft, fill), end);
    }

    function editChannelScreen(state) {
      var club = clubOf(state);
      if (!club) return gone();
      return screen('Where should ' + club.name + ' post?', null, channelList(state, club.channelId, function (id) {
        state.draft.channelId = id;
        show([stack[0], { name: 'edit', club: state.club, draft: state.draft }]);
      }));
    }

    // Its logo in this server: the server's icon, one of its emojis, or any other.
    function logoScreen(state) {
      var club = clubOf(state);
      if (!club) return gone();
      function use(body, look) {
        run('logo', Object.assign({ clubId: club.clubId, platform: club.platform }, body), function () {
          picked[club.clubId] = look;
          show([stack[0], { name: 'edit', club: state.club, draft: state.draft }]);
        });
      }
      function emojiUrl(id) { return 'https://cdn.discordapp.com/emojis/' + id + '.png?size=64'; }
      if (!state.have && !state.asked) {
        state.asked = true;
        api.logos().then(function (got) { state.have = got; }, function (err) { state.asked = false; problem = err.message; })
          .then(function () { if (top() === state) draw(); });
      }
      var have = state.have, all = have ? have.emojis : [];
      var grid = el('div.emojis', {});
      function fill() {
        var wanted = state.filter.trim().toLowerCase().replace(/:/g, '');
        grid.replaceChildren.apply(grid, all.filter(function (e) { return !wanted || e.name.toLowerCase().indexOf(wanted) >= 0; })
          .map(function (e) {
            return el('button.emoji-pick', { type: 'button', title: ':' + e.name + ':', 'aria-label': e.name, disabled: busy,
              onclick: function () { use({ from: 'emoji', emoji: e.id }, { src: emojiUrl(e.id), soon: true }); } },
              el('img', { src: emojiUrl(e.id), alt: '', loading: 'lazy' }));
          }));
      }
      fill();
      function typed() {
        var text = state.text.trim();
        var id = (/(\d{15,22})/.exec(text) || [])[1];
        var named = all.filter(function (e) { return e.name.toLowerCase() === text.toLowerCase().replace(/:/g, ''); })[0];
        use({ from: 'emoji', emoji: text }, id || named ? { src: emojiUrl(id || named.id), soon: true } : { text: text, soon: true });
      }
      var ok = el('button.btn.go', { type: 'submit', disabled: busy || !state.text.trim() }, 'Use');
      return screen('A logo for ' + club.name, 'It shows with its scores and on its players’ cards.',
        !have && state.asked && el('p.lead', {}, 'Loading…'),
        club.logo && choice('Keep the current logo', null, back, { badge: crest(club) }),
        have && choice('Use this server’s icon', have.icon ? null : 'This server has no icon yet.', function () {
          use({ from: 'server' }, { src: have.icon, soon: true });
        }, { badge: badge(data.name, have.icon), disabled: !have.icon }),
        all.length > 0 && el('section', {}, el('h2', {}, 'This server’s emojis'),
          all.length > 24 && el('input.in', { type: 'text', placeholder: 'Find an emoji', 'aria-label': 'Find an emoji', autocomplete: 'off',
            value: state.filter, oninput: function (e) { state.filter = e.target.value; fill(); } }), grid),
        have && el('section', {}, el('h2', {}, all.length ? 'Another emoji' : 'An emoji'),
          el('form.paste', { onsubmit: function (e) { e.preventDefault(); if (!busy && state.text.trim()) typed(); } },
            el('input.in', { type: 'text', 'aria-label': 'An emoji, or its link', placeholder: 'An emoji, or its link', autocomplete: 'off',
              maxLength: 200, value: state.text, disabled: busy, oninput: function (e) { state.text = e.target.value; ok.disabled = !state.text.trim(); } }), ok),
          el('p.hint', {}, 'From another server: right-click the emoji in Discord, then Copy Media Link.')),
        club.logo && button('Remove its logo', 'stop.big', function () {
          use({ from: 'none' }, { at: Date.now() });
        }));
    }

    function removeScreen(state) {
      var club = clubOf(state);
      if (!club) return gone();
      var leaves = losing(club);
      return screen(leaves.season ? 'Are you sure?' : 'Remove ' + club.name + '?',
        (leaves.season ? club.name + ' is playing ' + leaves.season + '. ' : '') + 'Its posts stop in this server. '
        + 'Its games and stats are kept, and you can add it back any time.', leaves.box,
        button(busy ? 'Removing…' : leaves.season ? 'End the season and remove it' : 'Remove ' + club.name, 'stop.big', function () {
          run('remove', { clubId: club.clubId, platform: club.platform, endSeason: !!leaves.season },
            function () { home(club.name + ' is removed.'); });
        }));
    }

    // What isn't getting posted, and the screen that gives it another channel.
    function fixing(state) {
      if (state.lobby) return lobbyScreens.fixing(state.lobby);
      if (state.frenzy) return frenzyScreens.fixing(state.frenzy);
      var it = state.post ? post(state.post) : clubOf(state);
      if (!it) return null;
      return state.post ? { post: it, change: { name: 'post', post: it.id, filter: '' }, ok: it.title + ' go in ',
        broken: it.title + ' aren’t getting posted' }
        : { post: it, change: { name: 'editChannel', club: state.club, draft: draftOf(it), filter: '' }, ok: it.name + ' posts in ',
          broken: it.name + ': its scores aren’t getting posted' };
    }

    function fixScreen(state) {
      var it = fixing(state);
      if (!it) return gone();
      if (it.post.check && it.post.check.ok) {
        return screen('Fixed', it.ok + path(it.post.category, it.post.channel) + '.',
          button('Back to the start', 'go.big', function () { home(); }));
      }
      return screen(it.broken, null,
        it.post.check && fix(it.post.check, it.post.channel && '#' + it.post.channel),
        choice('Use another channel', null, function () { go(it.change); }));
    }

    function postScreen(state) {
      var p = post(state.post);
      if (!p) return gone();
      return screen(p.ask, 'Often the channel your scores go to, or a busy one.',
        channelList(state, p.follows ? null : p.channelId, function (id) {
          run('post', { post: p.id, channelId: id }, function () {
            home(p.title + ' get posted in ' + channelPath(id) + '.');
          });
        }));
    }

    function gone() {
      return screen('That isn’t here any more', 'Somebody removed it in the meantime.',
        button('Back to the start', 'go.big', function () { home(); }));
    }

    // ---------------------------------------------------------------- draw

    var SCREENS = { home: homeScreen, which: whichScreen, kind: kindScreen, rivalOf: rivalOfScreen, place: placeScreen,
      ready: readyScreen, added: addedScreen, edit: editScreen, logo: logoScreen, editChannel: editChannelScreen, remove: removeScreen, fix: fixScreen,
      post: postScreen };
    var kit = { radios: radios, note: function () { return note; }, homeState: function () { return stack[0]; }, el: el, badge: badge, crest: crest, crested: crested, choice: choice, button: button, screen: screen,
      go: go, back: back, show: show, home: home, run: run, draw: draw, channel: channel, channelPath: channelPath,
      channelList: channelList, roleList: roleList, where: where, recheck: recheck,
      data: function () { return data; }, busy: function () { return busy; } };
    var leagueScreens, lobbyScreens, frenzyScreens;
    if (tournament) {
      var play = TournamentScreens(kit, api);
      Object.assign(SCREENS, play.screens);
      look();
    } else {
      leagueScreens = LeagueScreens(kit);
      lobbyScreens = LobbyScreens(kit);
      frenzyScreens = FrenzyScreens(kit);
      Object.assign(SCREENS, leagueScreens.screens, lobbyScreens.screens, frenzyScreens.screens);
    }

    // A tournament moves on without this page (sign-ups, picks, scores): its
    // home reads it again, and is only drawn again when something changed.
    function look() {
      setTimeout(function () {
        if (busy || document.hidden || !data || top().name !== 'home') { look(); return; }
        var was = data;
        api.setup().then(function (next) {
          if (busy || data !== was) return;
          var same = JSON.stringify(Object.assign({}, was, { done: null, log: null })) === JSON.stringify(Object.assign({}, next, { done: null, log: null }));
          if (same) return;
          data = next;
          if (top().name === 'home') { note = null; draw(); }
        }, function () { /* next time */ }).then(look);
      }, data ? play.every() : 5000);
    }

    function draw(moved) {
      var state = top();
      var scroll = document.scrollingElement.scrollTop;
      root.replaceChildren(SCREENS[state.name](state));
      if (state.name === 'which') {
        results(state);
        document.getElementById('name').focus();
      } else if (moved) {
        (root.querySelector('[data-focus]') || root.querySelector('h1')).focus({ preventScroll: true });
      }
      document.scrollingElement.scrollTop = moved ? 0 : scroll;
    }

    return api.setup().then(function (first) { data = first; draw(true); });
  }

  window.ServerPanel = { mount: mount };
})();
