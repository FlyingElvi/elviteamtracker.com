// Putting a team in a league (Dec 25), a page of the server setup panel
// (panel.js hands it its pieces). In elvis's order: which club (only when the
// server has several teams), which league, which one of it when it has several
// (ITHL NA > Sweat), its three channels, its management roles. What we know of
// a league is never asked. One we don't know gets created on the way, then the
// setup goes on with it.
//
// The answers travel from screen to screen in one object, `s`: { team, league,
// channels: { availability, lineups, management }, roles }.
(function () {
  'use strict';

  var DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  var ZONES = [['America/Halifax', 'Atlantic'], ['America/Toronto', 'Eastern'], ['America/Chicago', 'Central'],
    ['America/Denver', 'Mountain'], ['America/Los_Angeles', 'Pacific'], ['Europe/London', 'UK'],
    ['Europe/Paris', 'Central Europe'], ['Europe/Helsinki', 'Eastern Europe']];
  var AGREE = 'Negotiated, the two teams agree on the night';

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
    function leagues() { return kit.data().leagues.leagues; }
    // The server's own teams, under the names the home shows.
    function teams() {
      return kit.data().leagues.teams.map(function (t) {
        var club = kit.data().clubs.filter(function (c) { return c.clubId === t.clubId && c.platform === t.platform; })[0];
        return Object.assign({ name: club ? club.name : 'Club ' + t.clubId }, t);
      });
    }

    // Its logo; its initials when it has none, or when the image won't load.
    function logo(league, name) { return kit.badge(name, league.icon); }

    // The leagues as people name them: the sub-leagues of one are one answer.
    function groups() {
      var out = [];
      leagues().forEach(function (l) {
        var name = l.group || l.name;
        var g = out.filter(function (x) { return x.name === name; })[0];
        if (!g) out.push(g = { name: name, items: [] });
        g.items.push(l);
      });
      return out;
    }

    // --------------------------------------------------------------- home

    function homeSection() {
      var all = teams();
      var set = all.filter(function (t) { return configured(t) || auto(t); });
      return el('section', {}, el('h2', {}, 'Leagues'),
        (!all.length || waiting().length > 0) && choice(set.length ? 'Set up another team' : 'Play in a league',
          !all.length ? 'Add your own team first, then pick its league.'
            : 'Weekly availability, lineups and a management panel for your team.',
          another, { disabled: !all.length }),
        set.length > 0 && el('ul.clubs', {}, set.map(function (t) {
          // A team we know the league of, not set up here (Dec 28): its card, its Night Report,
          // and the panel waiting for the setup.
          if (!configured(t)) {
            return el('li.club', {}, logo({ icon: t.knownIcon }, t.knownLeague),
              el('div.club-main', {}, el('strong', {}, t.name), el('small', {}, t.knownLeague),
                el('small', {}, 'Availability and lineups not set up')),
              el('div.club-acts', {},
                el('div.acts-row', {}, button('Post Management Panel', '', null, true)),
                el('div.acts-row', {}, nightButton(t), button('Set up', 'go', function () { start(t); }))));
          }
          return el('li.club', {}, logo(t, t.league || t.name),
            el('div.club-main', {}, el('strong', {}, t.name), el('small', {}, t.league || 'No league picked yet'), managedBy(t),
              !ready(from(t)) && el('span.where.no', {}, 'A channel is missing')),
            el('div.club-acts', {},
              usable(t.managementChannelId) && el('div.acts-row', {},
                button('Post Management Panel', '', function () { postPanel(t); })),
              el('div.acts-row', {}, t.leagueId && nightButton(t), button('Change', '', function () { start(t); }))));
        })),
        set.some(function (t) { return t.leagueId || auto(t); }) && el('p.hint', {}, NIGHT_TEXT));
    }

    // In a league we know (its team in the league's list), and its scores get posted here.
    function auto(t) { return !configured(t) && !!t.knownLeagueId && !!t.scoresPosted; }

    var NIGHT_TEXT = 'Night Report: after each league night, the bot tells its league games where your scores go. '
      + 'When someone live-streams the night with the app, it’s a more detailed report: '
      + 'goal by goal, the turning points, the comebacks.';

    // The League Night Report (Dec 28): the night's league games told and read aloud where the
    // scores go, after a streamed league night. On unless the team turns it off here.
    function nightButton(team) {
      var on = team.nightReport !== false;
      var b = button('Night Report: ' + (on ? 'On' : 'Off'), on ? 'on' : '', function () {
        kit.run('night-report', { clubId: team.clubId, platform: team.platform, on: !on }, function () {
          kit.home('League Night Report ' + (on ? 'off' : 'on') + ' for ' + team.name + '.');
        });
      });
      b.title = 'After a streamed league night, a report of its league games, read aloud by an AI voice, '
        + 'posted where the scores go.';
      return b;
    }

    // Its management roles, on one line: the names cut short show whole on hover.
    function managedBy(team) {
      var names = kit.data().roles.filter(function (r) { return team.roleIds.indexOf(r.id) >= 0; })
        .map(function (r) { return '@' + r.name; });
      var text = 'Managed by ' + (names.length ? names.join(', ') : 'the server’s managers');
      return el('small.cut', { title: text }, text);
    }

    // Set up before this page existed, a team can have its channels and no league.
    function configured(t) {
      return !!(t.leagueId || t.availabilityChannelId || t.lineupChannelId || t.managementChannelId);
    }
    function waiting() { return teams().filter(function (t) { return !configured(t); }); }

    // The team's one message in Discord: its button opens the weeks and lineups.
    function postPanel(team) {
      var at = kit.channelPath(from(team).channels.management);
      kit.run('panel', { clubId: team.clubId, platform: team.platform }, function () {
        kit.home(team.name + '’s management panel is in ' + at + '.');
      });
    }
    function another() {
      if (waiting().length === 1) start(waiting()[0]);
      else kit.go({ name: 'whichTeam' });
    }

    // What a team already has: only what is still there in Discord.
    function from(team) {
      function kept(id) { return kit.channel(id) ? id : null; }
      return { team: team,
        league: leagues().filter(function (l) { return l.leagueId === (team.leagueId || team.knownLeagueId); })[0] || null,
        channels: { availability: kept(team.availabilityChannelId), lineups: kept(team.lineupChannelId),
          management: kept(team.managementChannelId) },
        roles: team.roleIds.filter(function (id) { return kit.data().roles.some(function (r) { return r.id === id; }); }) };
    }

    // A team already in a league: its channels and roles, or its league.
    function start(team) {
      var s = from(team);
      kit.go(s.league ? { name: 'teamLeague', s: s } : { name: 'whichLeague', s: s });
    }

    // ---------------------------------------------------- 1. which club

    function whichTeamScreen() {
      return screen('Which club?', null, el('div.list', {}, waiting().map(function (t) {
        return choice(t.name, null, function () { start(t); }, { badge: kit.crest(t) });
      })));
    }

    function teamLeagueScreen(state) {
      var s = state.s;
      return screen(s.team.name + ' plays in ' + s.league.name, 'What do you want to change?', el('div.list', {},
        choice('Its channels and managers', null, function () { kit.go({ name: 'teamChannels', s: s }); }),
        choice('Its league', s.team.running ? 'Its ' + s.team.running + ' season is on. Changing league ends it.'
          : 'A team plays in one league at a time.', function () { kit.go({ name: 'whichLeague', s: s }); })));
    }

    // ----------------------------------------- 2 and 3. which league, which one

    function pick(s, league) { s.league = league; kit.go({ name: 'teamChannels', s: s }); }

    function whichLeagueScreen(state) {
      var s = state.s;
      return screen('Which league does ' + s.team.name + ' play in?', null,
        el('div.list', {}, groups().map(function (g) {
          var one = g.items.length === 1;
          return choice(g.name, one ? nightsText(g.items[0]) : g.items.map(function (l) { return l.shortName; }).join(', '),
            function () { if (one) pick(s, g.items[0]); else kit.go({ name: 'whichOne', group: g.name, s: s }); },
            { badge: logo({ icon: g.items[0].groupIcon }, g.name) });
        })),
        choice('My league isn’t here', 'Create it, it takes a minute.', function () {
          kit.go({ name: 'newName', add: { s: s, name: '', mode: null, nights: [], times: ['21:00'], zone: 'America/Toronto',
            site: '' } });
        }, { look: 'other' }));
    }

    function whichOneScreen(state) {
      var g = groups().filter(function (x) { return x.name === state.group; })[0];
      return screen('Which one in ' + state.group + '?', null,
        el('div.list', {}, g.items.map(function (l) {
          return choice(l.shortName, null, function () { pick(state.s, l); }, { badge: logo(l, l.shortName) });
        })));
    }

    // ------------------------------------------------------- 4. the channels

    var PLACES = [
      { id: 'availability', title: 'Availability', text: 'Where players say which nights they can play.' },
      { id: 'lineups', title: 'Lineups', text: 'Where the lineup of each game gets posted.' },
      { id: 'management', title: 'Management', text: 'Where your managers run the week. Best in a private channel.' }
    ];

    function usable(id) { var c = id && kit.channel(id); return !!c && c.check.ok; }
    function ready(s) { return PLACES.every(function (p) { return usable(s.channels[p.id]); }); }

    function where(id) {
      var c = kit.channel(id);
      return kit.where({ channelId: id, channel: c && c.name, category: c && c.category, check: c ? c.check : { ok: false } });
    }

    function teamChannelsScreen(state) {
      var s = state.s;
      return screen('Where does it all go?', 'Three channels run ' + s.team.name + '’s season. Two can be the same.',
        state.note && el('p.done', { role: 'status' }, state.note),
        el('div.list', {}, PLACES.map(function (p) {
          return choice(p.title, p.text, function () { kit.go({ name: 'teamChannel', s: s, place: p, filter: '' }); },
            { extra: s.channels[p.id] ? where(s.channels[p.id]) : el('span.pick', {}, 'Choose a channel') });
        })),
        button('Continue', 'go.big', function () { kit.go({ name: 'teamRoles', s: s, filter: '' }); }, !ready(s)));
    }

    function teamChannelScreen(state) {
      return screen(state.place.title, state.place.text, kit.channelList(state, null, function (id) {
        state.s.channels[state.place.id] = id;
        kit.back();
      }));
    }

    // ---------------------------------------------------------- 5. the roles

    var MAX_ROLES = 5;

    function teamRolesScreen(state) {
      var s = state.s;
      var on = button('Continue', 'go.big', function () { kit.go({ name: 'teamReady', s: s }); });
      function label() { on.textContent = s.roles.length ? 'Continue' : 'Only the server’s managers'; }
      label();
      return screen('Who runs ' + s.team.name + '?', 'These roles can use the management panel and make the lineups. '
        + 'People with Manage Server always can. Pick up to ' + MAX_ROLES + '.',
        kit.roleList(state, kit.data().roles, s.roles, MAX_ROLES, function (ids) { s.roles = ids; label(); }, on), on);
    }

    // --------------------------------------------------------- the one save

    function teamReadyScreen(state) {
      var s = state.s;
      var l = s.league;
      var ends = !!s.team.running && s.team.running !== l.name;
      return screen('All good?', null,
        facts([['Club', kit.crested(s.team)], ['League', l.name], ['Nights', nightsText(l)],
          ['Times', l.gameTimes && l.gameTimes + ' (' + zoneName(l.timezone || 'America/Toronto') + ')']]
          .concat(PLACES.map(function (p) { return [p.title, where(s.channels[p.id])]; }))
          .concat([['Run by', s.roles.length ? s.roles.map(function (id) {
            return '@' + kit.data().roles.filter(function (r) { return r.id === id; })[0].name;
          }).join(', ') : 'The server’s managers']])
          .concat([['Night Report', nightSwitch(s)]])),
        el('p.hint', {}, NIGHT_TEXT),
        ends && el('p.fix', {}, 'This ends the ' + s.team.running + ' season: its weeks, answers and lineups go away. '
          + 'The games and their stats stay.'),
        button(kit.busy() ? 'Saving…' : ends ? 'End it and set up ' + l.name : 'Set it up', 'go.big', function () {
          kit.run('league-team', { clubId: s.team.clubId, platform: s.team.platform, leagueId: l.leagueId,
            availabilityChannelId: s.channels.availability, lineupChannelId: s.channels.lineups,
            managementChannelId: s.channels.management, roleIds: s.roles, endSeason: ends,
            nightReport: nightOn(s) }, function () {
            kit.show([{ name: 'home' }, { name: 'teamSet', s: s, posted: kit.data().panelPosted }]);
          });
        }, !ready(s)));
    }

    function teamSetScreen(state) {
      var s = state.s;
      var team = teams().filter(function (t) { return t.clubId === s.team.clubId && t.platform === s.team.platform; })[0];
      return screen(s.team.name + ' is set for ' + s.league.name, 'Its managers open the weeks and the lineups from '
        + 'a panel in ' + kit.channelPath(s.channels.management) + '.',
        !state.posted && button(kit.busy() ? 'Posting…' : 'Post Management Panel', 'go.big', function () { postPanel(team); }),
        waiting().length > 0 && button('Set up another team', 'big', function () { kit.home(); another(); }),
        button('I’m done', 'big', function () { kit.home(); }));
    }

    // The Night Report on the setup's last screen (Dec 28): on unless the team said off.
    function nightOn(s) {
      return s.nightReport !== undefined ? s.nightReport : s.team.nightReport !== false;
    }

    function nightSwitch(s) {
      var b = button(nightOn(s) ? 'On' : 'Off', nightOn(s) ? 'on' : '', function () {
        s.nightReport = !nightOn(s);
        b.textContent = nightOn(s) ? 'On' : 'Off';
        b.classList.toggle('on', nightOn(s));
      });
      return b;
    }

    function facts(rows) {
      return el('dl.sum', {}, rows.filter(function (r) { return r[1]; }).map(function (r) {
        return el('div', {}, el('dt', {}, r[0]), el('dd', {}, r[1]));
      }));
    }

    // -------------------------------------------------- one we don't know

    function newNameScreen(state) {
      var add = state.add;
      function known() {
        var wanted = add.name.trim().toLowerCase().replace(/\s+/g, ' ');
        return leagues().filter(function (l) {
          return l.name.toLowerCase() === wanted || (l.group || '').toLowerCase() === wanted;
        })[0];
      }
      function next() {
        var name = add.name.trim();
        var hit = known();
        if (hit) {
          if (hit.name.toLowerCase() === name.toLowerCase()) pick(add.s, hit);
          else kit.go({ name: 'whichOne', group: hit.group, s: add.s });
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
      return screen('How are the games scheduled?', null, el('div.list', {},
        choice('Fixed Schedule', 'The league gives the night, the time and the opponent.', function () {
          add.mode = 'fixed';
          kit.go({ name: 'newNights', add: add });
        }),
        choice('Negotiated', 'The league gives the opponent, the teams agree on a night.', function () {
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
      var before = times[times.length - 2];
      var at = (min(last) + (before && min(last) > min(before) ? min(last) - min(before) : 35)) % 1440;
      return String(Math.floor(at / 60)).padStart(2, '0') + ':' + String(at % 60).padStart(2, '0');
    }

    // Two short lists, "9 PM" then ":35": the hours from noon on, the way an
    // evening reads, and the minutes by five.
    function timePicker(value, label, onpick) {
      var hour = value.slice(0, 2);
      var minute = value.slice(3);
      function two(n) { return String(n).padStart(2, '0'); }
      function list(what, values, picked, text, set) {
        return el('select.in', { 'aria-label': label + ', ' + what,
          onchange: function (e) { set(e.target.value); onpick(hour + ':' + minute); } },
          values.map(function (v) { return el('option', { value: v, selected: v === picked }, text(v)); }));
      }
      return [list('hour', Array.from({ length: 24 }, function (_, i) { return two((i + 12) % 24); }), hour,
          function (h) { return (h % 12 || 12) + (h < 12 ? ' AM' : ' PM'); }, function (v) { hour = v; }),
        list('minutes', Array.from({ length: 12 }, function (_, i) { return two(i * 5); }), minute,
          function (m) { return ':' + m; }, function (v) { minute = v; })];
    }

    function newTimesScreen(state) {
      var add = state.add;
      function next(times) { add.times = times; kit.go({ name: 'newSite', add: add }); }
      if (!add.times.length) add.times = ['21:00'];
      return screen('What time are the games?', add.mode === 'fixed' ? 'Every start time of a night, one by one.'
        : 'The start times a team can pick from.',
        el('div.times', {}, add.times.map(function (t, i) {
          return el('div.time', {}, timePicker(t, 'Start time ' + (i + 1), function (v) { add.times[i] = v; }),
            add.times.length > 1 && button('Remove', 'stop', function () { add.times.splice(i, 1); kit.draw(); }));
        }), add.times.length < 12 && button('Add another time', '', function () {
          add.times.push(nextTime(add.times));
          kit.draw();
        })),
        el('label.field', {}, 'Time zone', el('select.in', { onchange: function (e) { add.zone = e.target.value; } },
          ZONES.map(function (z) { return el('option', { value: z[0], selected: z[0] === add.zone }, z[1]); }))),
        button('Continue', 'go.big', function () { next(add.times); }), button('I don’t know yet', 'big', function () { next([]); }));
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
            timezone: add.zone, site: add.site }, function () {
            // On with the setup, the new league picked.
            add.s.league = leagues().filter(function (l) { return l.name.toLowerCase() === name.replace(/\s+/g, ' ').toLowerCase(); })[0];
            kit.show([{ name: 'home' }, { name: 'whichLeague', s: add.s }, { name: 'teamChannels', s: add.s,
              note: name + ' is created, it works for your server right away. We got the news too.' }]);
          });
        }));
    }

    return { homeSection: homeSection, screens: { whichTeam: whichTeamScreen, teamLeague: teamLeagueScreen,
      whichLeague: whichLeagueScreen, whichOne: whichOneScreen, teamChannels: teamChannelsScreen,
      teamChannel: teamChannelScreen, teamRoles: teamRolesScreen, teamReady: teamReadyScreen, teamSet: teamSetScreen,
      newName: newNameScreen, newHow: newHowScreen, newNights: newNightsScreen, newTimes: newTimesScreen,
      newSite: newSiteScreen, newReady: newReadyScreen } };
  };
})();
