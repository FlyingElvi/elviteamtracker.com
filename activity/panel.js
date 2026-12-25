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
    Array.prototype.slice.call(arguments, 2).flat().forEach(function (child) {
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

  function mount(root, api) {
    var data = null;
    var stack = [{ name: 'home' }];   // the screens, the last one shows
    var busy = false;
    var problem = null;               // what went wrong, on the current screen
    var note = null;                  // a small "done" line on the home
    var searchTimer = null;
    var searchSeq = 0;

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
    function show(screens) { stack = screens; problem = note = null; draw(true); }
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

    function choice(title, text, onclick, more) {
      more = more || {};
      return el('button.choice' + (more.look ? '.' + more.look : ''),
        { type: 'button', onclick: onclick, disabled: !!(more.disabled || busy) },
        more.badge, el('span.choice-main', {}, el('strong', {}, title), text && el('small', {}, text)),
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
        el('span.badge', { 'aria-hidden': 'true' }, initials(club.name)),
        el('div.club-main', {}, el('strong', {}, club.name), where(club, true),
          el('small', {}, ago(club.lastPostedAt) + (club.games === 'all' ? ''
            : ' · ' + GAMES[GAMES_OF[club.games]].toLowerCase()))),
        el('div.club-acts', {},
          blocked && club.channelId != null
            && button('Fix', 'go', function () { go({ name: 'fix', club: target }); }),
          button('Move', '', function () { go({ name: 'move', club: target, channelId: null, filter: '' }); }),
          button('Remove', 'stop', function () { go({ name: 'remove', club: target }); })));
    }

    // Teams always show; long lists of affiliates and rivals fold, unless one
    // of them needs a hand.
    function clubGroup(title, kind) {
      var list = data.clubs.filter(function (c) { return c.kind === kind; });
      if (!list.length) return null;
      var rows = el('ul.clubs', {}, list.map(clubRow));
      if (kind === 'primary' || list.length < 4) return el('div', {}, el('h3', {}, title), rows);
      var blocked = list.filter(function (c) { return c.channelId == null || !c.check.ok; }).length;
      var state = stack[0];
      var isOpen = state[kind] === undefined ? blocked > 0 : state[kind];
      return el('details.group', { open: isOpen, ontoggle: function (e) { state[kind] = e.target.open; } },
        el('summary', {}, title + ' (' + list.length + ')',
          blocked > 0 && el('span.tag.bad', {}, blocked + ' can’t post')), rows);
    }

    function homeScreen() {
      var ch = data.challenges;
      var on = ch.channelId != null;
      return screen('What do you want to do?', data.name,
        note && el('p.done', { role: 'status' }, note),
        choice('Add a club', data.clubs.length ? 'A team, an affiliate or a rival.'
          : 'Start with your team: its scores get posted here, on their own.',
          function () { go({ name: 'which', text: '', found: null, note: '' }); }, { look: 'main' }),
        data.clubs.length > 0 && el('section', {}, el('h2', {}, 'Your current clubs'),
          clubGroup('Teams', 'primary'), clubGroup('Affiliates', 'affiliate'), clubGroup('Rivals', 'scout')),
        el('section', {}, el('h2', {}, 'Community posts'),
          el('ul.clubs', {}, el('li.club', {},
            el('div.club-main', {}, el('strong', {}, 'Challenges'),
              el('small', {}, 'When a member completes a challenge, the bot posts it for everyone to see.'),
              on ? where(ch, true) : el('span.where.off', {}, 'Off')),
            el('div.club-acts', {},
              on && !ch.check.ok && button('Fix', 'go', function () { go({ name: 'fix', challenges: true }); }),
              on && button('Move', '', function () { go({ name: 'challenges', channelId: null, filter: '' }); }),
              on ? button(busy ? 'Saving…' : 'Turn off', 'stop', function () {
                run('challenges', { channelId: null }, function () { home('Challenge posts are off.'); });
              }) : button('Turn on', 'go', function () {
                go({ name: 'challenges', channelId: null, filter: '' });
              }))))),
        el('section', {}, el('h2', {}, 'Leagues'),
          choice('Set up this server’s leagues', data.leagues.mine.length
            ? data.leagues.mine.slice(0, 4).map(function (l) { return l.name; }).join(', ')
              + (data.leagues.mine.length > 4 ? ' and ' + (data.leagues.mine.length - 4) + ' more' : '')
            : 'Which leagues your teams play in.', function () { go({ name: 'leagues' }); }),
          choice('Set up your league teams', 'Rosters, managers and schedules.', null, { disabled: true, tag: 'Soon' })));
    }

    // ----------------------------------------------------- picking a channel

    // The server's channels as Discord lists them. A channel the bot can't
    // post in says so, and opens its fix instead of being picked.
    function channelList(state, current, onpick) {
      var box = el('div.channels');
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
          rows.push(choice('#' + c.name, here ? 'Posts there now' : c.check.ok ? null : 'The bot can’t post here yet',
            function () {
              if (c.check.ok) { onpick(c.id); return; }
              state.blocked = state.blocked === c.id ? null : c.id;
              fill();
            }, { disabled: here, look: c.check.ok ? '' : 'blocked' }));
          if (state.blocked === c.id && !c.check.ok) rows.push(fix(c.check, '#' + c.name));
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
            + 'add the role ' + data.bot.role + ', and allow View Channel, Send Messages, Embed Links and Attach Files.'),
            button(busy ? 'Checking…' : 'I did it, check again', '', recheck))));
    }

    // ----------------------------------------------------------- add a club

    // Only the results are redrawn while typing: the field keeps its focus.
    function results(state) {
      var box = document.getElementById('found');
      if (!box || top() !== state) return;
      box.replaceChildren.apply(box, (state.found || []).map(function (club) {
        var here = data.clubs.some(function (c) { return String(c.clubId) === String(club.clubId); });
        return choice(club.name, 'Club ID ' + club.clubId, function () {
          go({ name: 'kind', add: { club: club, games: 'all' } });
        }, here ? { disabled: true, tag: 'Already here' } : null);
      }));
      document.getElementById('found-note').textContent = state.note;
    }

    function type(state, value) {
      state.text = value;
      state.found = null;
      clearTimeout(searchTimer);
      var mine = ++searchSeq;
      var name = value.trim();
      state.note = name.length < 2 ? '' : 'Searching EA…';
      results(state);
      if (name.length < 2) return;
      searchTimer = setTimeout(function () {
        api.search(name).then(function (found) {
          state.found = found.clubs;
          state.note = found.clubs.length ? '' : 'No club starts with that. Try the start of its name, '
            + 'often the league’s prefix.';
        }, function (err) { state.note = err.message; }).then(function () {
          if (mine === searchSeq) results(state);
        });
      }, 500);
    }

    function whichScreen(state) {
      return screen('Which club?', 'Type the start of its name, as it is in the game.',
        el('input.in', { id: 'name', type: 'text', maxlength: '40', autocomplete: 'off', spellcheck: false,
          'aria-label': 'Club name', value: state.text, oninput: function (e) { type(state, e.target.value); } }),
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

    function readyScreen(state) {
      var add = state.add;
      var c = channel(add.channelId);
      var kind = KINDS.filter(function (k) { return k.id === add.kind; })[0].title;
      var rival = add.kind === 'scout' && teams().filter(function (t) { return t.clubId === add.scoutOf; })[0];
      return screen('All good?', null,
        el('dl.sum', {},
          el('div', {}, el('dt', {}, 'Club'), el('dd', {}, add.club.name)),
          el('div', {}, el('dt', {}, 'It is'), el('dd', {}, rival ? 'A rival of ' + rival.name : kind)),
          el('div', {}, el('dt', {}, 'Posts in'), el('dd', {}, where({ channelId: add.channelId, channel: c && c.name,
            category: c && c.category, check: c ? c.check : { ok: false } })))),
        el('fieldset.radios', { disabled: busy }, el('legend', {}, 'Which games get posted?'),
          Object.keys(GAMES).map(function (g) {
            return el('label.radio', {},
              el('input', { type: 'radio', name: 'games', value: g, checked: add.games === g,
                onchange: function () { add.games = g; } }),
              el('span', {}, el('strong', {}, GAMES[g]), el('small', {}, GAMES_TEXT[g])));
          })),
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

    // ------------------------------------------------ move, remove, fix, on

    function moveScreen(state) {
      var club = clubOf(state);
      if (!club) return gone();
      if (!state.channelId) {
        return screen('Where should ' + club.name + ' post?', 'Only its next games. What is already posted stays where it is.',
          channelList(state, club.channelId, function (id) {
            go({ name: 'move', club: state.club, channelId: id, filter: '' });
          }));
      }
      var to = channelPath(state.channelId);
      return screen('Move ' + club.name + '?', 'Its next games get posted in ' + to + '.',
        button(busy ? 'Moving…' : 'Move its posts', 'go.big', function () {
          run('move', { clubId: club.clubId, platform: club.platform, channelId: state.channelId },
            function () { home(club.name + ' now posts in ' + to + '.'); });
        }));
    }

    function removeScreen(state) {
      var club = clubOf(state);
      if (!club) return gone();
      return screen('Remove ' + club.name + '?', 'Its posts stop in this server. Its games and stats are kept, '
        + 'and you can add it back any time.',
        button(busy ? 'Removing…' : 'Remove ' + club.name, 'stop.big', function () {
          run('remove', { clubId: club.clubId, platform: club.platform },
            function () { home(club.name + ' is removed.'); });
        }));
    }

    function fixScreen(state) {
      var post = state.challenges ? data.challenges : clubOf(state);
      if (!post) return gone();
      var name = state.challenges ? 'Challenge posts' : post.name;
      var move = state.challenges ? { name: 'challenges', channelId: null, filter: '' }
        : { name: 'move', club: state.club, channelId: null, filter: '' };
      if (post.check && post.check.ok) {
        return screen('Fixed', name + (state.challenges ? ' go in ' : ' posts in ') + path(post.category, post.channel) + '.',
          button('Back to the start', 'go.big', function () { home(); }));
      }
      return screen(state.challenges ? 'Challenges aren’t getting posted' : name + ': its scores aren’t getting posted', null,
        post.check && fix(post.check, post.channel && '#' + post.channel),
        choice('Use another channel', null, function () { go(move); }));
    }

    function challengesScreen(state) {
      return screen('Where do completed challenges go?', 'Often the channel your scores go to, or a busy one.',
        channelList(state, data.challenges.channelId, function (id) {
          run('challenges', { channelId: id }, function () {
            home('Completed challenges get posted in ' + channelPath(id) + '.');
          });
        }));
    }

    function gone() {
      return screen('That club isn’t here any more', 'Somebody removed it in the meantime.',
        button('Back to the start', 'go.big', function () { home(); }));
    }

    // ---------------------------------------------------------------- draw

    var SCREENS = { home: homeScreen, which: whichScreen, kind: kindScreen, rivalOf: rivalOfScreen, place: placeScreen,
      ready: readyScreen, added: addedScreen, move: moveScreen, remove: removeScreen, fix: fixScreen,
      challenges: challengesScreen };
    Object.assign(SCREENS, LeagueScreens({ el: el, initials: initials, choice: choice, button: button, screen: screen,
      go: go, show: show, home: home, run: run, draw: draw,
      data: function () { return data; }, busy: function () { return busy; } }));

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
