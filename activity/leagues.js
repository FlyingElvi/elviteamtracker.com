// The server's leagues (Dec 25), a page of the server setup panel (panel.js
// hands it its pieces). Two questions: which league, then which one of it when
// it has several (ITHL NA > Sweat). What we know of a league is never asked.
// A league we don't know gets created here, and we hear about it.
(function () {
  'use strict';

  var DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  var ZONES = [['America/Halifax', 'Atlantic'], ['America/Toronto', 'Eastern'], ['America/Chicago', 'Central'],
    ['America/Denver', 'Mountain'], ['America/Los_Angeles', 'Pacific'], ['Europe/London', 'UK'],
    ['Europe/Paris', 'Central Europe'], ['Europe/Helsinki', 'Eastern Europe']];
  var AGREE = 'The two teams agree on the night';

  function clock(hhmm) {
    var h = Number(hhmm.slice(0, 2));
    return (h % 12 || 12) + hhmm.slice(2) + (h < 12 ? ' AM' : ' PM');
  }
  function zoneName(id) {
    var z = ZONES.filter(function (x) { return x[0] === id; })[0];
    return z ? z[1] : id;
  }
  function nightsText(league) {
    if (league.scheduleMode === 'negotiated') return AGREE;
    var days = league.nights ? league.nights.split(',') : [];
    return days.map(function (d) { return days.length > 2 ? DAYS[d - 1].slice(0, 3) : DAYS[d - 1]; }).join(', ');
  }

  window.LeagueScreens = function (kit) {
    var el = kit.el;
    var choice = kit.choice;
    var screen = kit.screen;
    var button = kit.button;
    function mine() { return kit.data().leagues.mine; }
    function isMine(league) { return mine().some(function (l) { return l.leagueId === league.leagueId; }); }

    // Its logo; its initials when it has none, or when the image won't load.
    function logo(league, name) {
      var box = el('span.badge', { 'aria-hidden': 'true' }, kit.initials(name));
      if (league.icon) {
        var img = el('img', { src: league.icon, alt: '' });
        img.onload = function () { box.className = 'badge logo'; box.replaceChildren(img); };
      }
      return box;
    }

    // The leagues as people name them: the sub-leagues of one are one answer.
    function groups() {
      var out = [];
      kit.data().leagues.known.forEach(function (l) {
        var name = l.group || l.name;
        var g = out.filter(function (x) { return x.name === name; })[0];
        if (!g) out.push(g = { name: name, items: [] });
        g.items.push(l);
      });
      return out;
    }

    function leaguesScreen(state) {
      var list = mine();
      return screen('Your server’s leagues', list.length ? null : 'None yet. Add the one your teams play in.',
        state.note && el('p.done', { role: 'status' }, state.note),
        choice('Add a league', list.length ? null : 'Pick it from the list, we know how most of them run.',
          function () { kit.go({ name: 'whichLeague' }); }, { look: 'main' }),
        list.length > 0 && el('ul.clubs', {}, list.map(function (l) {
          return el('li.club', {}, logo(l, l.name),
            el('div.club-main', {}, el('strong', {}, l.name), el('small', {}, nightsText(l)),
              l.waiting && el('small', {}, 'Created here, we’re looking at it')),
            !l.inUse && el('div.club-acts', {}, button('Remove', 'stop', function () {
              kit.go({ name: 'removeLeague', league: l });
            })));
        })));
    }

    function whichLeagueScreen() {
      return screen('Which league?', null,
        el('div.list', {}, groups().map(function (g) {
          var one = g.items.length === 1;
          // A league with several always opens: the answer is on the next screen.
          var here = one && isMine(g.items[0]);
          return choice(g.name, one ? nightsText(g.items[0]) : g.items.map(function (l) { return l.shortName; }).join(', '),
            function () { kit.go(one ? { name: 'leagueReady', league: g.items[0] } : { name: 'whichOne', group: g.name }); },
            { badge: logo(g.items[0], g.name), disabled: here, tag: here ? 'Already here' : null });
        })),
        choice('My league isn’t here', 'Create it, it takes a minute.', function () {
          kit.go({ name: 'newName', add: { name: '', mode: null, nights: [], times: [''], zone: 'America/Toronto', site: '' } });
        }, { look: 'other' }));
    }

    function whichOneScreen(state) {
      var g = groups().filter(function (x) { return x.name === state.group; })[0];
      return screen('Which one in ' + state.group + '?', 'If your teams play in several, add them one at a time.',
        el('div.list', {}, g.items.map(function (l) {
          var here = isMine(l);
          return choice(l.shortName, null, function () { kit.go({ name: 'leagueReady', league: l }); },
            { badge: logo(l, l.shortName), disabled: here, tag: here ? 'Already here' : null });
        })));
    }

    function facts(rows) {
      return el('dl.sum', {}, rows.filter(function (r) { return r[1]; }).map(function (r) {
        return el('div', {}, el('dt', {}, r[0]), el('dd', {}, r[1]));
      }));
    }

    function added(name, created) {
      kit.show([{ name: 'home' }, { name: 'leagues' }, { name: 'leagueAdded', league: name, created: created }]);
    }

    function leagueReadyScreen(state) {
      var l = state.league;
      return screen('All good?', 'This is what we know of it. Nothing else to fill in.',
        facts([['League', l.name], ['Nights', nightsText(l)],
          ['Times', l.gameTimes && l.gameTimes + ' (' + zoneName(l.timezone || 'America/Toronto') + ')']]),
        button(kit.busy() ? 'Adding…' : 'Add ' + l.name, 'go.big', function () {
          kit.run('league-add', { leagueId: l.leagueId }, function () { added(l.name); });
        }));
    }

    function leagueAddedScreen(state) {
      return screen(state.league + ' is in', state.created
        ? 'It works for your server right away. We got the news too: we check it, then every server can pick it.' : null,
        button('Add another league', 'big', function () {
          kit.show([{ name: 'home' }, { name: 'leagues' }, { name: 'whichLeague' }]);
        }),
        button('I’m done', 'go.big', function () { kit.home(); }));
    }

    function removeLeagueScreen(state) {
      var l = state.league;
      return screen('Remove ' + l.name + '?', 'Only from this server’s list. You can add it back any time.',
        button(kit.busy() ? 'Removing…' : 'Remove ' + l.name, 'stop.big', function () {
          kit.run('league-remove', { leagueId: l.leagueId }, function () {
            kit.show([{ name: 'home' }, { name: 'leagues', note: l.name + ' is removed.' }]);
          });
        }));
    }

    // -------------------------------------------------- one we don't know

    function newNameScreen(state) {
      var add = state.add;
      function known() {
        var wanted = add.name.trim().toLowerCase().replace(/\s+/g, ' ');
        return kit.data().leagues.known.filter(function (l) {
          return l.name.toLowerCase() === wanted || (l.group || '').toLowerCase() === wanted;
        })[0];
      }
      function next() {
        var name = add.name.trim();
        var hit = known();
        if (hit) {
          kit.go(hit.name.toLowerCase() === name.toLowerCase() ? { name: 'leagueReady', league: hit }
            : { name: 'whichOne', group: hit.group });
        } else if (name.length >= 2) kit.go({ name: 'newHow', add: add });
      }
      var on = button('Continue', 'go.big', next, add.name.trim().length < 2);
      return screen('What is your league called?', 'The way your players write it.',
        el('input.in', { id: 'league-name', type: 'text', maxlength: '40', autocomplete: 'off', spellcheck: false,
          'aria-label': 'League name', value: add.name, 'data-focus': '',
          oninput: function (e) { add.name = e.target.value; on.disabled = add.name.trim().length < 2; },
          onkeydown: function (e) { if (e.key === 'Enter') next(); } }), on);
    }

    function newHowScreen(state) {
      var add = state.add;
      return screen('Who decides when a game is played?', null, el('div.list', {},
        choice('The league', 'It gives the night, the time and the opponent.', function () {
          add.mode = 'fixed';
          kit.go({ name: 'newNights', add: add });
        }),
        choice('The two teams', 'The league gives the opponent, the teams agree on a night.', function () {
          add.mode = 'negotiated';
          add.nights = [];
          kit.go({ name: 'newTimes', add: add });
        })));
    }

    function newNightsScreen(state) {
      var add = state.add;
      var on = button('Continue', 'go.big', function () { kit.go({ name: 'newTimes', add: add }); }, !add.nights.length);
      return screen('Which nights does it play?', 'Pick every night it can have games.',
        el('fieldset.radios', {}, el('legend.sr', {}, 'Nights'), DAYS.map(function (day, i) {
          return el('label.radio', {}, el('input', { type: 'checkbox', checked: add.nights.indexOf(i + 1) >= 0,
            onchange: function (e) {
              add.nights = add.nights.filter(function (d) { return d !== i + 1; }).concat(e.target.checked ? [i + 1] : []);
              add.nights.sort();
              on.disabled = !add.nights.length;
            } }), el('strong', {}, day));
        })), on);
    }

    // The next time to propose: the same gap as the two before, else 35 minutes.
    function nextTime(times) {
      function min(t) { return Number(t.slice(0, 2)) * 60 + Number(t.slice(3)); }
      var last = times[times.length - 1];
      if (!last) return '';
      var before = times[times.length - 2];
      var at = (min(last) + (before && min(last) > min(before) ? min(last) - min(before) : 35)) % 1440;
      return String(Math.floor(at / 60)).padStart(2, '0') + ':' + String(at % 60).padStart(2, '0');
    }

    function newTimesScreen(state) {
      var add = state.add;
      function next(times) { add.times = times; kit.go({ name: 'newSite', add: add }); }
      function some() { return add.times.filter(Boolean); }
      var on = button('Continue', 'go.big', function () { next(some()); }, !some().length);
      return screen('What time are the games?', add.mode === 'fixed' ? 'Every start time of a night, one by one.'
        : 'The start times a team can pick from.',
        el('div.times', {}, add.times.map(function (t, i) {
          return el('div.time', {}, el('input.in', { type: 'time', value: t, 'aria-label': 'Start time ' + (i + 1),
            oninput: function (e) { add.times[i] = e.target.value; on.disabled = !some().length; } }),
            add.times.length > 1 && button('Remove', 'stop', function () { add.times.splice(i, 1); kit.draw(); }));
        }), add.times.length < 12 && button('Add another time', '', function () {
          add.times.push(nextTime(add.times));
          kit.draw();
        })),
        el('label.field', {}, 'Time zone', el('select.in', { onchange: function (e) { add.zone = e.target.value; } },
          ZONES.map(function (z) { return el('option', { value: z[0], selected: z[0] === add.zone }, z[1]); }))),
        on, button('I don’t know yet', 'big', function () { next([]); }));
    }

    function newSiteScreen(state) {
      var add = state.add;
      function next() {
        add.site = add.site.trim();
        if (add.site && !/^https?:/i.test(add.site)) add.site = 'https://' + add.site;
        kit.go({ name: 'newReady', add: add });
      }
      return screen('Does it have a site?', 'With its schedule or its standings. It helps us add it for good.',
        el('input.in', { id: 'league-site', type: 'url', maxlength: '200', autocomplete: 'off', placeholder: 'https://',
          'aria-label': 'League site', value: add.site, 'data-focus': '',
          oninput: function (e) { add.site = e.target.value; },
          onkeydown: function (e) { if (e.key === 'Enter') next(); } }),
        button('Continue', 'go.big', next),
        button('It has none', 'big', function () { add.site = ''; next(); }));
    }

    function newReadyScreen(state) {
      var add = state.add;
      var name = add.name.trim();
      return screen('All good?', null,
        facts([['League', name],
          ['Nights', nightsText({ scheduleMode: add.mode, nights: add.nights.join(',') })],
          ['Times', add.times.length ? add.times.map(clock).join(', ') + ' (' + zoneName(add.zone) + ')' : 'Not known yet'],
          ['Site', add.site || 'None']]),
        button(kit.busy() ? 'Creating…' : 'Create ' + name, 'go.big', function () {
          kit.run('league-new', { name: name, scheduleMode: add.mode, nights: add.nights, times: add.times,
            timezone: add.zone, site: add.site }, function () { added(name, true); });
        }));
    }

    return { leagues: leaguesScreen, whichLeague: whichLeagueScreen, whichOne: whichOneScreen,
      leagueReady: leagueReadyScreen, leagueAdded: leagueAddedScreen, removeLeague: removeLeagueScreen,
      newName: newNameScreen, newHow: newHowScreen, newNights: newNightsScreen, newTimes: newTimesScreen,
      newSite: newSiteScreen, newReady: newReadyScreen };
  };
})();
