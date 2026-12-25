// The server setup panel (Dec 25). It does not know where it runs: the shell
// (the Discord Activity today, the site or the app later) hands it an element
// and an `api` with setup(), search(name) and send(action, body). Every send
// answers the fresh setup, so the page always shows what the server has.
(function () {
  'use strict';

  var KINDS = { primary: 'Your team', affiliate: 'Affiliate', scout: 'Scouted rival' };
  var GAMES = { all: 'every game', private_only: 'private games only', league_only: 'league games only' };

  // el('div.sp-row', { onclick: f }, child, 'text'): text is never read as HTML.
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

  function mount(root, api) {
    var data = null;
    var open = null;       // { form: 'add' | 'move' | 'remove' | 'challenges', key }
    var add = null;        // what the Add a club form holds
    var pick = null;       // the channel picked in Move or Challenge posts
    var busy = false;
    var said = null;       // { text, bad }
    var more = false;      // "My channel isn't in the list" is open
    var searchTimer = null;
    var searchSeq = 0;

    function keyOf(club) { return club.clubId + '|' + club.platform; }
    function isOpen(form, key) { return open && open.form === form && open.key === key; }
    function channel(id) { return data.channels.filter(function (c) { return c.id === id; })[0]; }

    function show(form, key, channelId) {
      open = form ? { form: form, key: key } : null;
      pick = channelId || null;
      add = null;
      said = null;
      if (form === 'add') {
        // Adding several clubs to one channel is then just the club, again.
        var last = data.clubs.slice().sort(function (a, b) { return b.addedAt - a.addedAt; })
          .filter(function (c) { return channel(c.channelId); })[0];
        add = { name: '', found: null, note: '', club: null, kind: 'primary', games: 'all',
                scoutOf: null, channelId: last ? last.channelId : null };
      }
      draw();
      if (form === 'add') document.getElementById('sp-name').focus();
    }

    function fresh(next) { data = next; }

    function run(action, body) {
      if (busy) return;
      busy = true;
      said = null;
      draw();
      api.send(action, body).then(function (next) {
        fresh(next);
        open = add = pick = null;
        said = { text: next.done + '.' };
      }, function (err) {
        said = { text: err.message, bad: true };
        // The permissions moved since the page was read: show why, right here.
        return api.setup().then(fresh, function () {});
      }).then(function () { busy = false; draw(); });
    }

    // Permissions are changed in Discord, beside the panel: read them again.
    function recheck() {
      if (busy) return;
      busy = true;
      draw();
      api.setup().then(function (next) { fresh(next); said = null; }, function (err) {
        said = { text: err.message, bad: true };
      }).then(function () { busy = false; draw(); });
    }

    // ------------------------------------------------------------ pieces

    function button(text, look, onclick, disabled) {
      return el('button.sp-btn' + (look ? '.' + look : ''),
        { type: 'button', onclick: onclick, disabled: !!(disabled || busy) }, text);
    }

    // The verdict on a channel: one green line, or what to fix and where.
    function verdict(check, name) {
      if (!check) return null;
      if (check.ok) return el('div.sp-can.ok', {}, 'The bot can post here');
      return el('div.sp-diag', { role: 'status' },
        el('b', {}, name ? 'The bot can’t post in #' + name : 'The bot can’t post there'),
        el('ul', {}, check.why.map(function (line) { return el('li', {}, line); })),
        el('p', {}, el('strong', {}, 'To fix it: '), check.fix),
        button(busy ? 'Checking…' : 'Check again', '', recheck));
    }

    function channelPicker(id, current, onpick) {
      var select = el('select.sp-in', { id: id, disabled: busy,
        onchange: function () { onpick(select.value || null); draw(); } },
        el('option', { value: '' }, 'Pick a channel'));
      var group = null;
      data.channels.forEach(function (c) {
        if (!group || group.label !== (c.category || 'No category')) {
          group = el('optgroup', { label: c.category || 'No category' });
          select.append(group);
        }
        group.append(el('option', { value: c.id }, '#' + c.name + (c.check.ok ? '' : ' (bot blocked)')));
      });
      select.value = current && channel(current) ? current : '';
      var picked = channel(select.value);
      return el('div', {}, el('label', { 'for': id }, 'Where to post'), select,
        picked && verdict(picked.check, picked.name),
        data.unseen > 0 && el('details.sp-more', { open: more, ontoggle: function (e) { more = e.target.open; } }, el('summary', {}, 'My channel isn’t in the list'),
          el('p', {}, 'The bot can’t see ' + (data.unseen === 1 ? 'one private channel' : data.unseen + ' private channels')
            + ' of this server. To use one, edit it in Discord > Permissions, add the role ' + data.bot.role
            + ', and allow View Channel, Send Messages, Embed Links, Attach Files.'),
          button(busy ? 'Checking…' : 'Check again', '', recheck)));
    }

    function canPost(id) { return !!(id && channel(id) && channel(id).check.ok); }

    function segments(label, options, current, onpick) {
      return el('div', {}, el('span.sp-lab', {}, label),
        el('div.sp-seg', { role: 'group', 'aria-label': label }, options.map(function (o) {
          return el('button', { type: 'button', 'aria-pressed': String(o[0] === current), disabled: busy,
            onclick: function () { onpick(o[0]); draw(); } }, o[1]);
        })));
    }

    // -------------------------------------------------------- add a club

    // Only the results are redrawn while typing: the field keeps its focus.
    function results() {
      var box = document.getElementById('sp-found');
      if (!box) return;
      var tracked = data.clubs.map(function (c) { return String(c.clubId); });
      box.replaceChildren.apply(box, (add.found || []).map(function (club) {
        var here = tracked.indexOf(String(club.clubId)) >= 0;
        return el('button.sp-opt', { type: 'button', disabled: here || busy,
          'aria-pressed': String(!!add.club && add.club.clubId === club.clubId),
          onclick: function () { add.club = club; draw(); } },
          club.name, el('span', {}, here ? 'Already here' : 'ID ' + club.clubId));
      }));
      document.getElementById('sp-note').textContent = add.note;
    }

    function type(value) {
      add.name = value;
      add.club = null;
      add.found = null;
      clearTimeout(searchTimer);
      var mine = ++searchSeq;
      var name = value.trim();
      add.note = name.length < 2 ? '' : 'Searching EA…';
      results();
      var addBtn = document.getElementById('sp-add');
      if (addBtn) addBtn.disabled = true;
      if (name.length < 2) return;
      searchTimer = setTimeout(function () {
        api.search(name).then(function (found) {
          if (mine !== searchSeq || !add) return;
          add.found = found.clubs;
          add.note = found.clubs.length ? 'Pick your club. Same name twice? The ID tells them apart.'
            : 'No club starts with that. Try the start of its name, often the league’s prefix.';
          results();
        }, function (err) {
          if (mine !== searchSeq || !add) return;
          add.note = err.message;
          results();
        });
      }, 500);
    }

    function addForm() {
      var teams = data.clubs.filter(function (c) { return c.kind === 'primary'; });
      var ready = add.club && canPost(add.channelId) && (add.kind !== 'scout' || add.scoutOf);
      var kinds = [['primary', 'Your team'], ['affiliate', 'Affiliate']];
      if (teams.length) kinds.push(['scout', 'Rival']);
      return el('div.sp-card', {}, el('div.sp-form', {},
        el('div', {}, el('label', { 'for': 'sp-name' }, 'Club name, the start is enough'),
          el('input.sp-in', { id: 'sp-name', type: 'text', maxlength: '40', autocomplete: 'off', spellcheck: false,
            value: add.name, disabled: busy, oninput: function (e) { type(e.target.value); } }),
          el('div.sp-opts', { id: 'sp-found' }), el('p.sp-hint', { id: 'sp-note', role: 'status' })),
        channelPicker('sp-add-ch', add.channelId, function (id) { add.channelId = id; }),
        segments('This club is', kinds, add.kind, function (k) {
          add.kind = k;
          // A rival is watched for its private matchups, the others for everything.
          add.games = k === 'scout' ? 'private' : 'all';
          add.scoutOf = k === 'scout' && teams.length === 1 ? teams[0].clubId : null;
        }),
        add.kind === 'scout' && teams.length > 1 && segments('A rival of', teams.map(function (t) {
          return [t.clubId, t.name];
        }), add.scoutOf, function (id) { add.scoutOf = id; }),
        segments('Post', [['all', 'Every game'], ['private', 'Private'], ['league', 'League']], add.games,
          function (g) { add.games = g; }),
        el('div.sp-foot', {}, button('Cancel', '', function () { show(null); }),
          (function () {
            var b = button(busy ? 'Adding…' : add.club ? 'Add ' + add.club.name : 'Add the club', 'go', function () {
              run('add', { clubId: Number(add.club.clubId), channelId: add.channelId, kind: add.kind,
                games: add.games, scoutOf: add.scoutOf });
            }, !ready);
            b.id = 'sp-add';
            return b;
          })())));
    }

    // ------------------------------------------------------------- clubs

    function clubCard(club) {
      var key = keyOf(club);
      var where = club.channelId == null ? 'No channel, nothing is posted'
        : club.unseen ? 'Its channel is private, the bot can’t see it'
        : club.hidden ? 'Posts in a channel you can’t see'
        : club.channel ? 'Posts ' + GAMES[club.games] + ' in #' + club.channel : 'Its channel was deleted';
      var kind = KINDS[club.kind] || club.kind;
      if (club.kind === 'scout') {
        var of = data.clubs.filter(function (c) { return c.clubId === club.scoutGroup; })[0];
        if (of) kind += ' of ' + of.name;
      }
      var body = { clubId: club.clubId, platform: club.platform };
      var moving = isOpen('move', key);
      return el('div.sp-card', {},
        el('div.sp-row.club', {}, el('div.sp-badge', { 'aria-hidden': 'true' }, initials(club.name)),
          el('div.sp-main', {}, el('div.sp-name', {}, club.name), el('div.sp-meta', {}, kind + ' · ' + where)),
          el('div.sp-acts', {},
            button('Move posts', '', function () { show(moving ? null : 'move', key, club.channelId); }),
            button('Remove', 'stop', function () { show(isOpen('remove', key) ? null : 'remove', key); }))),
        !moving && club.channelId != null && verdict(club.check, club.channel),
        moving && el('div.sp-form', { style: 'margin-top:14px' },
          channelPicker('sp-move-ch', pick, function (id) { pick = id; }),
          el('p.sp-hint', { style: 'margin:0' }, 'Only the next games go there. Past posts stay where they are.'),
          el('div.sp-foot', {}, button('Cancel', '', function () { show(null); }),
            button(busy ? 'Moving…' : 'Move posts', 'go', function () {
              run('move', { clubId: club.clubId, platform: club.platform, channelId: pick });
            }, !canPost(pick) || pick === club.channelId))),
        isOpen('remove', key) && el('div.sp-form', { style: 'margin-top:14px' },
          el('p', { style: 'margin:0' }, 'Remove ' + club.name + ' from this server? Its posts stop here. '
            + 'Its games and stats are kept.'),
          el('div.sp-foot', {}, button('Cancel', '', function () { show(null); }),
            button(busy ? 'Removing…' : 'Remove ' + club.name, 'stop', function () { run('remove', body); }))));
    }

    // --------------------------------------------------- challenge posts

    function challengeCard() {
      var ch = data.challenges;
      var on = ch.channelId != null;
      var picking = isOpen('challenges');
      var team = data.clubs.filter(function (c) { return canPost(c.channelId); })[0];
      return el('div.sp-card', {},
        el('div.sp-row', {},
          el('div.sp-main', {}, el('div.sp-name', { id: 'sp-ch-name' }, 'Challenge posts'),
            el('div.sp-meta', {}, !on ? 'Off. Completed challenges aren’t posted here.'
              : ch.unseen ? 'On, but its channel is private and the bot can’t see it'
              : ch.hidden ? 'On, in a channel you can’t see'
              : ch.channel ? 'On, completed challenges go in #' + ch.channel : 'On, but its channel was deleted')),
          on && button('Move', '', function () { show(picking ? null : 'challenges', undefined, ch.channelId); }),
          el('button.sp-switch', { type: 'button', role: 'switch', 'aria-checked': String(on),
            'aria-labelledby': 'sp-ch-name', disabled: busy, onclick: function () {
              if (on) run('challenges', { channelId: null });
              else show(picking ? null : 'challenges', undefined, team && team.channelId);
            } })),
        on && !picking && verdict(ch.check, ch.channel),
        picking && el('div.sp-form', { style: 'margin-top:14px' },
          channelPicker('sp-ch-ch', pick, function (id) { pick = id; }),
          el('div.sp-foot', {}, button('Cancel', '', function () { show(null); }),
            button(busy ? 'Saving…' : on ? 'Move them' : 'Turn on', 'go', function () {
              run('challenges', { channelId: pick });
            }, !canPost(pick) || pick === ch.channelId))));
    }

    // -------------------------------------------------------------- page

    function draw() {
      var adding = open && open.form === 'add';
      var focus = document.activeElement && document.activeElement.id;
      var top = document.scrollingElement.scrollTop;
      root.replaceChildren(el('main.sp', {},
        el('header.sp-head', {}, el('div', {}, el('h1', {}, data.name), el('p', {}, 'Server setup'))),
        el('section.sp-sec', {},
          el('div.sp-sec-head', {}, el('h2', {}, 'Clubs'),
            !adding && button('Add a club', 'go', function () { show('add'); })),
          adding && addForm(),
          data.clubs.map(clubCard),
          !data.clubs.length && !adding && el('div.sp-card.sp-empty', {},
            'No club yet. Add your team: its scores, its 3 stars and its cards get posted in the channel you pick.')),
        el('section.sp-sec', {}, el('div.sp-sec-head', {}, el('h2', {}, 'Community posts')), challengeCard()),
        said && el('div.sp-say' + (said.bad ? '.bad' : ''), { role: 'status' }, said.text)));
      if (adding) results();
      if (focus && document.getElementById(focus)) document.getElementById(focus).focus();
      document.scrollingElement.scrollTop = top;
    }

    return api.setup().then(function (first) { fresh(first); draw(); });
  }

  window.ServerPanel = { mount: mount };
})();
