// The tournaments' settings (Dec 28), a section of the server setup (panel.js
// hands it its pieces), for the servers that have them: the management panel,
// the channels and the roles. Set once; running one is tournament.js.
(function () {
  'use strict';

  window.FrenzyScreens = function (kit) {
    var el = kit.el;
    var choice = kit.choice;
    var screen = kit.screen;
    var button = kit.button;
    function set() { return kit.data().frenzy; }
    function place(id) { return set().places.filter(function (p) { return p.id === id; })[0]; }
    function role(id) { return set().roles.filter(function (r) { return r.id === id; })[0]; }
    function send(body, then) { kit.run('frenzy', body, then); }

    // --------------------------------------------------------------- home

    function homeSection() {
      if (!set()) return null;
      var panel = set().panel;
      var posted = panel.channelId != null;
      return el('section', {}, el('h2', {}, 'Furball Frenzy'), el('ul.clubs', {},
        row('Management panel', 'The button that opens the tournament, for this server’s managers.',
          posted ? kit.where(panel, true) : el('span.where.off', {}, 'Not posted yet'),
          [posted && !panel.check.ok && button('Fix', 'go', function () { kit.go({ name: 'fix', frenzy: 'panel' }); }),
            posted && button(kit.busy() ? 'Posting…' : 'Post it again', '', function () {
              send({ action: 'panel' }, function () { kit.home('The management panel is posted again.'); });
            }, !panel.check.ok),
            button(posted ? 'Change channel' : 'Post the panel', posted ? '' : 'go', function () { kit.go({ name: 'frenzyPanel', filter: '' }); })]),
        row('Channels', 'Where the sign-ups, the draft, the schedule and the scores go.', channels(),
          button(set().places.some(function (p) { return p.channelId != null; }) ? 'Change' : 'Pick them', '', function () { kit.go({ name: 'frenzyPlaces' }); })),
        row('Roles', 'What the players, the captains and each team get.', roles(),
          button('Change', '', function () { kit.go({ name: 'frenzyRoles' }); }))));
    }
    function row(title, text, now, acts) {
      return el('li.club', {}, el('div.club-main', {}, el('strong', {}, title), el('small', {}, text), now), el('div.club-acts', {}, acts));
    }

    function channels() {
      var on = set().places.filter(function (p) { return p.channel; }).map(function (p) { return '#' + p.channel; });
      var off = set().places.filter(function (p) { return p.channelId == null; });
      var bad = set().places.filter(function (p) { return p.channelId != null && !p.check.ok; }).length;
      return [on.length > 0 && el('span.where', {}, on.filter(function (n, i) { return on.indexOf(n) === i; }).join(', ')),
        off.length === set().places.length ? el('span.where.off', {}, 'No channel yet')
          : off.length > 0 && el('span.where.no', {}, 'Not set: ' + off.map(function (p) { return p.title.toLowerCase(); }).join(', ')),
        bad > 0 && el('span.where.no', {}, bad === 1 ? 'One of them needs a fix' : bad + ' of them need a fix')];
    }

    function roles() {
      var on = set().roles.filter(function (r) { return r.name; }).map(function (r) { return '@' + r.name; });
      var bad = set().roles.filter(trouble).length;
      return [on.length ? el('span.where', {}, on.join(', ')) : el('span.where.off', {}, 'No role yet'),
        bad > 0 && el('span.where.no', {}, bad === 1 ? 'One of these roles needs a fix' : bad + ' of these roles need a fix')];
    }
    function trouble(r) { return r.gone ? 'Its role was deleted' : r.problem; }

    // -------------------------------------------------------- the channels

    function panelScreen(state) {
      return screen('Where does the management panel go?', 'Best in a channel for your managers. Only people with Manage Server can open it.',
        kit.channelList(state, set().panel.channelId, function (id) {
          send({ action: 'panel', channelId: id }, function () { kit.home('The management panel is posted in ' + kit.channelPath(id) + '.'); });
        }));
    }

    function placesScreen() {
      return screen('Which channel do you want to change?', 'Every tournament uses them.',
        kit.note() && el('p.done', { role: 'status' }, kit.note()),
        el('div.list', {}, set().places.map(function (p) {
          return choice(p.title, p.text, function () {
            kit.go(p.channelId != null && !p.check.ok ? { name: 'fix', frenzy: p.id } : { name: 'frenzyPlace', place: p.id, filter: '' });
          }, { extra: p.channelId == null ? el('span.where.off', {}, 'No channel') : kit.where(p) });
        })));
    }

    function placeScreen(state) {
      var p = place(state.place);
      return screen(p.ask, p.text, kit.channelList(state, p.channelId, function (id) {
        send({ action: 'channel', kind: p.id, channelId: id }, function () {
          kit.show([{ name: 'home' }, { name: 'frenzyPlaces' }], p.title + ' go in ' + kit.channelPath(id) + '.');
        });
      }));
    }

    // What the Fix screen shows for one of these places.
    function fixing(id) {
      var isPanel = id === 'panel';
      var p = isPanel ? set().panel : place(id);
      return { post: p, change: isPanel ? { name: 'frenzyPanel', filter: '' } : { name: 'frenzyPlace', place: id, filter: '' },
        ok: isPanel ? 'The management panel is in ' : p.title + ' go in ',
        broken: isPanel ? 'The management panel can’t be posted' : p.title + ' can’t be posted' };
    }

    // ----------------------------------------------------------- the roles

    function rolesScreen() {
      function list(team) {
        return el('div.list', {}, set().roles.filter(function (r) { return !!r.team === team; }).map(function (r) {
          return choice(r.title, r.text, function () {
            kit.go({ name: 'frenzyRole', role: r.id, picked: r.roleId && !r.named ? [r.roleId] : [], filter: '' });
          }, { extra: [r.name ? el('span.where', {}, '@' + r.name) : el('span.where.off', {}, team ? 'The bot makes one at the draw' : 'No role'),
            trouble(r) && el('span.where.no', {}, trouble(r))] });
        }));
      }
      return screen('Which role do you want to change?', null,
        kit.note() && el('p.done', { role: 'status' }, kit.note()),
        list(false),
        el('section', {}, el('h2', {}, 'Teams'), el('p.lead.under', {}, 'A team’s role opens its own text and voice channels.'
          + (set().drawn ? ' The teams already drawn keep the roles they have: a change is for the next draw.' : '')), list(true)));
    }

    function roleScreen(state) {
      var r = role(state.role);
      var none = r.team ? 'Go by the name @' + r.title : 'No role';
      function label() { return kit.busy() ? 'Saving…' : state.picked.length ? 'Save' : none; }
      var on = button(label(), 'go.big', function () {
        send({ action: 'role', which: r.id, roleId: state.picked[0] || null }, function () {
          var now = role(r.id);
          kit.show([{ name: 'home' }, { name: 'frenzyRoles' }], r.title + (now.name ? (r.team ? ' gets @' : ' get @') + now.name
            : r.team ? ' gets a role made at the draw' : ' get no role') + '.');
        });
      });
      return screen(r.team ? 'Which role does ' + r.title + ' get?' : 'Which role do the ' + r.title.toLowerCase() + ' get?',
        r.team ? 'Its players get it as they are picked, and it opens the team’s channels. Without one, the bot uses the role named '
          + r.title + ', or makes it.' : r.text,
        trouble(r) && el('div.fix.plain', {}, el('p.last', {}, trouble(r))),
        kit.roleList(state, kit.data().roles, state.picked, 1, function (ids) { state.picked = ids; on.textContent = label(); }, on), on);
    }

    return { homeSection: homeSection, fixing: fixing, screens: { frenzyPanel: panelScreen, frenzyPlaces: placesScreen,
      frenzyPlace: placeScreen, frenzyRoles: rolesScreen, frenzyRole: roleScreen } };
  };
})();
