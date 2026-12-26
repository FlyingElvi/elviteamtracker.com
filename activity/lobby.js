// The Lobby Simulator Killer's settings (Dec 25), a page of the server setup
// panel (panel.js hands it its pieces), for the servers that have it: the
// control panel's channel, where the requests for players go, and the roles a
// private lobby can be opened to. The first setup asks them one by one; after
// that each has its own line on the home.
(function () {
  'use strict';

  var NAME = 'Lobby Simulator Killer';
  var MAX_ROLES = 10;

  window.LobbyScreens = function (kit) {
    var el = kit.el;
    var choice = kit.choice;
    var screen = kit.screen;
    var button = kit.button;
    function lobby() { return kit.data().lobby; }
    function role(id) { return lobby().roles.filter(function (r) { return r.id === id; })[0]; }
    function at(names) {
      var all = names.map(function (n) { return '@' + n; });
      return all.length < 2 ? all.join('') : all.slice(0, -1).join(', ') + ' and ' + all[all.length - 1];
    }

    // --------------------------------------------------------------- home

    function homeSection() {
      if (!lobby()) return null;
      if (lobby().panel.channelId == null) {
        return el('section', {}, el('h2', {}, NAME), choice('Set up the lobbies',
          'Players open a lobby, find teammates and get their own voice channel.', function () {
            kit.go({ name: 'lobbyPanel', s: { panel: null, requests: null, roles: roleIds() }, filter: '' });
          }));
      }
      var panel = lobby().panel;
      var requests = lobby().requests;
      return el('section', {}, el('h2', {}, NAME), el('ul.clubs', {},
        place('Control panel', 'Players open a lobby from it.', panel, 'panel',
          button(kit.busy() ? 'Posting…' : 'Post it again', '', function () {
            kit.run('lobby-panel', {}, function () { kit.home('The control panel is posted again within a minute.'); });
          }, !panel.check.ok)),
        place('Requests', 'When a lobby needs players, the bot asks there.', requests, 'requests'),
        el('li.club', {},
          el('div.club-main', {}, el('strong', {}, 'Private lobbies'),
            el('small', {}, 'Only for the people of a role.'),
            lobby().roles.length ? el('span.where', {}, lobby().roles.map(function (r) { return '@' + r.name; }).join(', '))
              : el('span.where.off', {}, 'Any role'),
            troubles().map(function (t) { return el('span.where.no', {}, t); })),
          el('div.club-acts', {}, button('Change', '', function () {
            kit.go(lobby().roles.length ? { name: 'lobbyRoles' } : pickRoles());
          })))));
    }

    function place(title, text, post, id, more) {
      return el('li.club', {},
        el('div.club-main', {}, el('strong', {}, title), el('small', {}, text), kit.where(post, true)),
        el('div.club-acts', {},
          !post.check.ok && button('Fix', 'go', function () { kit.go({ name: 'fix', lobby: id }); }),
          more, button('Change channel', '', function () { kit.go(change(id)); })));
    }

    // What the Fix screen shows for one of these places.
    function fixing(id) {
      var isRole = id !== 'panel' && id !== 'requests';
      var post = isRole ? role(id) : lobby()[id];
      if (!post) return null;
      return { post: post, change: change(id),
        ok: (isRole ? 'Requests for @' + post.name + ' go' : id === 'panel' ? 'The control panel goes' : 'Requests go') + ' in ',
        broken: isRole ? 'Requests for @' + post.name + ' aren’t getting posted'
          : id === 'panel' ? 'The control panel can’t be posted' : 'Requests aren’t getting posted' };
    }

    function change(id) {
      return id === 'panel' ? { name: 'lobbyPanel', filter: '' } : id === 'requests' ? { name: 'lobbyRequests', filter: '' }
        : { name: 'lobbyRoleChannel', role: id, filter: '' };
    }

    // ------------------------- the three questions, `s` on the first setup

    function lobbyPanelScreen(state) {
      return screen('Where does the control panel go?', 'Players open a lobby from it. Best in a channel where only '
        + 'the bot writes.', kit.channelList(state, state.s ? null : lobby().panel.channelId, function (id) {
        if (state.s) {
          state.s.panel = id;
          kit.go({ name: 'lobbyRequests', s: state.s, filter: '' });
          return;
        }
        kit.run('lobby', { panelChannelId: id }, function () {
          kit.home('The control panel gets posted in ' + kit.channelPath(id) + ' within a minute.');
        });
      }, 'lobby'));
    }

    function lobbyRequestsScreen(state) {
      return screen('Where do requests for players go?', 'When a lobby needs players, the bot asks there. Best in a '
        + 'channel people read.', kit.channelList(state, state.s ? null : lobby().requests.channelId, function (id) {
        if (state.s) {
          state.s.requests = id;
          kit.go(pickRoles(state.s));
          return;
        }
        kit.run('lobby', { requestsChannelId: id }, function () {
          kit.home('Requests for players go in ' + kit.channelPath(id) + '.');
        });
      }, 'lobby'));
    }

    function roleIds() { return lobby().roles.filter(function (r) { return !r.gone; }).map(function (r) { return r.id; }); }
    function pickRoles(s) { return { name: 'lobbyPickRoles', s: s, picked: s ? s.roles : roleIds(), filter: '' }; }

    // The server's roles, and the ones already used here that Discord manages.
    function known() {
      return kit.data().roles.concat(lobby().roles.filter(function (r) {
        return !r.gone && !kit.data().roles.some(function (x) { return x.id === r.id; });
      }));
    }

    function lobbyPickRolesScreen(state) {
      var s = state.s;
      function label() { return s ? (state.picked.length ? 'Continue' : 'Any role') : kit.busy() ? 'Saving…' : 'Save'; }
      var on = button(label(), 'go.big', function () {
        if (s) { s.roles = state.picked; kit.go({ name: 'lobbyReady', s: s }); return; }
        kit.run('lobby', { roleIds: state.picked }, function () {
          if (state.picked.length) kit.show([{ name: 'home' }, { name: 'lobbyRoles' }]);
          else kit.home('A private lobby can be opened to any role.');
        });
      });
      return screen('Which roles can have private lobbies?', 'A private lobby is only for the people of its roles. '
        + 'Players see the roles they have themselves. Pick up to ' + MAX_ROLES + ', or none for any role.',
        kit.roleList(state, known(), state.picked, MAX_ROLES, function (ids) {
          state.picked = ids;
          on.textContent = label();
        }, on), on);
    }

    function lobbyReadyScreen(state) {
      var s = state.s;
      function fact(name, value) { return el('div', {}, el('dt', {}, name), el('dd', {}, value)); }
      return screen('All good?', null, el('dl.sum', {},
        fact('Control panel', kit.channelPath(s.panel)), fact('Requests', kit.channelPath(s.requests)),
        fact('Private', s.roles.length ? at(known().filter(function (r) { return s.roles.indexOf(r.id) >= 0; })
          .map(function (r) { return r.name; })) : 'Any role')),
        button(kit.busy() ? 'Saving…' : 'Set it up', 'go.big', function () {
          kit.run('lobby', { panelChannelId: s.panel, requestsChannelId: s.requests, roleIds: s.roles }, function () {
            kit.home('The lobbies are set. The control panel gets posted in ' + kit.channelPath(s.panel) + ' within a minute.');
          });
        }));
    }

    // ------------------------------------------------- the roles, one by one

    function trouble(r) {
      return r.gone ? 'A role was deleted, pick the roles again'
        : r.channelId != null && !r.check.ok ? 'Requests for @' + r.name + ' can’t be posted'
        : !r.pings ? 'Requests don’t ping @' + r.name : null;
    }
    // On the home, one line when several roles have something wrong.
    function troubles() {
      var all = lobby().roles.filter(trouble);
      return all.length > 1 ? [all.length + ' of these roles need a fix'] : all.map(trouble);
    }
    function first(r) { return r.channelId != null ? kit.where(r) : 'With all the others'; }
    function openers(r) { return 'People with ' + at([r.name].concat(r.unlockedByName || [])); }

    function lobbyRolesScreen() {
      return screen('Private lobbies', 'What do you want to change?',
        el('div.list', {}, lobby().roles.filter(function (r) { return !r.gone; }).map(function (r) {
          return choice('@' + r.name, trouble(r) ? null : 'Its requests and who can open one.',
            function () { kit.go({ name: 'lobbyRole', role: r.id }); },
            { extra: trouble(r) && el('span.where.no', {}, trouble(r)) });
        })),
        choice('Add or remove roles', null, function () { kit.go(pickRoles()); }, { look: 'other' }));
    }

    function gone() {
      return screen('That role isn’t here any more', 'Somebody removed it in the meantime.',
        button('Back to the start', 'go.big', function () { kit.home(); }));
    }

    function lobbyRoleScreen(state) {
      var r = role(state.role);
      if (!r || r.gone) return gone();
      var bad = r.channelId != null && !r.check.ok;
      return screen('Lobbies for @' + r.name, null,
        el('div.list', {},
          choice('Where its requests go first', r.channelId == null ? first(r) : null, function () { kit.go(change(r.id)); },
            { extra: r.channelId != null && first(r) }),
          choice('Who can open one', openers(r) + '.', function () {
            kit.go({ name: 'lobbyRoleUnlock', role: r.id, picked: r.unlockedBy ? [r.unlockedBy] : [], filter: '' });
          })),
        bad && button('Fix its channel', 'go.big', function () { kit.go({ name: 'fix', lobby: r.id }); }),
        !bad && !r.pings && el('div.fix', {}, el('b', {}, 'Requests don’t ping @' + r.name),
          el('ul', {}, el('li', {}, 'Discord doesn’t let the bot mention that role.')),
          el('p', {}, el('strong', {}, 'To fix it: '), 'Server Settings > Roles > ' + r.name
            + ', and turn on “Allow anyone to @mention this role”.'),
          button(kit.busy() ? 'Checking…' : 'I fixed it, check again', '', kit.recheck)));
    }

    function lobbyRoleChannelScreen(state) {
      var r = role(state.role);
      if (!r || r.gone) return gone();
      function save(id) { kit.run('lobby-role', { roleId: r.id, channelId: id }, function () { kit.back(); }); }
      return screen('Where do requests for @' + r.name + ' go first?', 'Only its people see the request there. '
        + 'The lobby can open it to everyone after.',
        r.channelId != null && choice('With all the others', null, function () { save(null); }),
        kit.channelList(state, r.channelId, save, 'lobby'));
    }

    function lobbyRoleUnlockScreen(state) {
      var r = role(state.role);
      if (!r || r.gone) return gone();
      var others = kit.data().roles.filter(function (x) { return x.id !== r.id; });
      function label() { return kit.busy() ? 'Saving…' : state.picked.length ? 'Save' : 'Only @' + r.name; }
      var on = button(label(), 'go.big', function () {
        kit.run('lobby-role', { roleId: r.id, unlockedBy: state.picked[0] || null }, function () { kit.back(); });
      });
      return screen('Who else can open a lobby to @' + r.name + '?', 'People with that role always can. Pick another '
        + 'role to let its people do it too.', kit.roleList(state, others, state.picked, 1, function (ids) {
        state.picked = ids;
        on.textContent = label();
      }, on), on);
    }

    return { homeSection: homeSection, fixing: fixing, screens: { lobbyPanel: lobbyPanelScreen,
      lobbyRequests: lobbyRequestsScreen, lobbyPickRoles: lobbyPickRolesScreen, lobbyReady: lobbyReadyScreen,
      lobbyRoles: lobbyRolesScreen, lobbyRole: lobbyRoleScreen, lobbyRoleChannel: lobbyRoleChannelScreen,
      lobbyRoleUnlock: lobbyRoleUnlockScreen } };
  };
})();
