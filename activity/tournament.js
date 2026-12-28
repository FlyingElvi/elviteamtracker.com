// Running a server's tournament (Dec 28), on the server panel's own pieces
// (panel.js hands them over). The home follows the evening: where it stands
// (the breadcrumbs), the one next step, then what else that phase allows. What
// a phase offers is what the Discord panel offered in it; the server refuses
// the rest and says why.
(function () {
  'use strict';

  var POSITIONS = { LW: 'Left wing', C: 'Center', RW: 'Right wing', LD: 'Left defense', RD: 'Right defense',
    G: 'Goalie', W: 'Wing', D: 'Defense', ECU: 'Backup' };

  window.TournamentScreens = function (kit, api) {
    var el = kit.el;
    var choice = kit.choice;
    var screen = kit.screen;
    var button = kit.button;
    var undo = null;                  // the round whose picks were just locked

    function state() { return kit.data(); }
    function all() { return state().tournament; }
    function t() { return all().tournament; }
    function phase() { return state().phase; }
    function some(n, one) { return n + ' ' + one + (n === 1 ? '' : 's'); }
    function place(id) { return state().places.filter(function (p) { return p.id === id; })[0]; }
    function team(id) { return all().teams.filter(function (x) { return x.teamId === id; })[0]; }
    function teamName(x) { return x.clubName ? x.clubName + ' (Team ' + x.label + ')' : 'Team ' + x.label; }
    function fixture(id) { return all().fixtures.filter(function (f) { return f.fixtureId === id; })[0]; }
    function position(p) { return POSITIONS[p] || p; }
    // Backups last: they signed up to cover, not to play.
    function free() {
      // A captain is only on his team's roster once the draft opens.
      var captains = all().teams.map(function (x) { return x.captainUserId; });
      return all().signups.filter(function (s) { return s.teamId == null && captains.indexOf(s.userId) < 0; })
        .sort(function (a, b) { return (a.position === 'ECU') - (b.position === 'ECU'); });
    }
    // The teams can change once the draft is over, until the last game.
    function open() { return ['ready', 'rr', 'playoffs'].indexOf(phase()) >= 0; }

    // Everything goes through one address; the answer says what was done.
    function send(action, body, then) {
      undo = null;
      kit.run('tournament', Object.assign({ action: action, tournamentId: all() ? t().tournamentId : 0 }, body),
        then || function () { kit.home(state().done); });
    }

    // ------------------------------------------------------- the progression

    function crumbs() {
      var list = state().phases;
      var now = list.filter(function (p) { return p.state === 'now'; })[0];
      return el('div.phase', {},
        el('ol.crumbs', { 'aria-label': 'The tournament, step by step' }, list.map(function (p) {
          return el('li.' + p.state, p.state === 'now' ? { 'aria-current': 'step' } : {}, el('b', {}, p.title),
            p.state === 'past' && el('span.sr', {}, ', done'));
        })),
        now && el('p', {}, now.text));
    }

    // ---------------------------------------------------------------- home

    function homeScreen() {
      var on = all();
      var facts = on ? [t().date, t().time, t().mode === '3s' ? '3 on 3' : '6 on 6'].filter(Boolean).join(' · ') : state().name;
      var undoing = undo;
      return screen(on ? t().title : 'Run a tournament', facts, crumbs(),
        kit.note() && el('p.done', { role: 'status' }, kit.note(),
          undoing && el('span.undo', {}, button('Undo', '', function () { send('betundo:' + undoing); }))),
        on && phase() !== 'done' && unset(),
        on ? HOMES[phase()]() : noneHome(),
        on && rosters(),
        on && more());
    }

    function noneHome() {
      return [choice('Create a tournament', 'The bot posts the sign-up sheet, players register on it.', create, { look: 'main' }), unset()];
    }

    var HOMES = {
      signup: function () {
        var ready = all().possibleTeams >= 2;
        // What the next team still takes, once some of it is there.
        var need = [all().needPlayers > 0 && some(all().needPlayers, 'more player'),
          all().needCaptains > 0 && some(all().needCaptains, 'more captain')].filter(Boolean).join(' and ');
        return [counts([[all().registered, 'player'], [all().captains, 'captain'], [all().backups, 'backup']]),
          need && el('p.lead', {}, 'For ' + all().nextTeams + ' teams: ' + need + '.'),
          choice('Close sign-ups and draw the teams', ready ? 'Enough players and captains for ' + all().possibleTeams + ' teams.'
            : 'It takes ' + t().rosterSize * 2 + ' players and 2 captains, for 2 teams.', lock, { look: 'main', disabled: !ready }),
          el('section', {}, el('h2', {}, 'Who signed up'), people(all().signups, false))];
      },
      teams: function () {
        return [choice('Open the draft', 'The captains pick their players in turn, in ' + going('draft') + '.',
          function () { need('draft', function () { send('draft'); }); }, { look: 'main' }), summary()];
      },
      draft: function () {
        var d = all().draft;
        var on = d.onClock;
        return [el('div.clock', { role: 'status' }, el('strong', {}, 'Team ' + on.label + ' is picking'),
            el('span', {}, (on.captainName ? on.captainName + ' · ' : '')
              + (d.subsPhase ? 'Sub round' : 'Pick ' + Math.min(d.pickNo + 1, d.totalPicks) + ' of ' + d.totalPicks))),
          el('p.hint', {}, 'This page follows the draft on its own.'),
          d.subsPhase && choice('End the sub round', 'The players nobody picked stay without a team.',
            function () { send('enddraft'); })];
      },
      ready: function () {
        var bare = all().teams.filter(function (x) { return x.clubId == null; }).length;
        return [bare > 0 && el('div.fix.plain', {}, el('p.last', {}, (bare === all().teams.length ? 'No team has its EA club yet. '
            : some(bare, 'team') + ' without an EA club. ') + 'The bot scores a team’s games from its club: open a team below to link it.')),
          choice('Start the tournament', 'From now on the bot looks for its games.', function () { send('start'); }, { look: 'main' }),
          picks()];
      },
      rr: running,
      playoffs: running,
      done: function () {
        var c = all().champion;
        return [c && el('div.clock', {}, el('strong', {}, teamName(c)), el('span', {}, 'Champion')),
          t().reconciling && choice('Close the scoring', 'EA is still asked for its games for up to 12 hours. This makes every score final now.',
            function () { send('closescore'); }),
          choice('Create a tournament', 'A new one, on the same channels.', create, { look: 'main' }), games()];
      }
    };

    // A lagged game holds the playoffs back: the answer to it comes first.
    function running() {
      var lagged = all().fixtures.filter(function (f) { return f.status === 'partial'; }).length;
      return [lagged > 0 && el('div.fix', {}, el('b', {}, lagged === 1 ? 'A game lagged out' : lagged + ' games lagged out'),
          el('p', {}, 'The playoffs wait for it. If they play it again, leave it: the bot finds the rest on its own. '
            + 'If they don’t, make the score final.'),
          button(kit.busy() ? 'Saving…' : 'Make the score final', '', function () { send('settle'); })),
        picks(), games()];
    }

    function counts(list) {
      return el('div.counts', {}, list.map(function (c) {
        return el('div', {}, el('strong', {}, String(c[0])), el('span', {}, c[1] + (c[0] === 1 ? '' : 's')));
      }));
    }

    function going(id) {
      var p = place(id);
      return p.channel ? '#' + p.channel : 'a channel you pick next';
    }

    function picks() {
      var p = all().picks;
      if (!p) return null;
      return choice(p.title, p.text, function () {
        var key = p.action.indexOf('betlock:') === 0 ? p.action.slice(8) : null;
        send(p.action, {}, function () { undo = key; kit.home(state().done); });
      });
    }

    // How it was drawn, as it can't change any more.
    function summary() {
      var b = t().bracketSize;
      return el('p.hint', {}, [some(t().gamesPerTeam, 'game') + ' per team', b ? b === 2 ? 'a final' : 'top ' + b + ' in the playoffs' : 'no playoffs',
        b && t().finalGames > 1 && 'final: ' + finalName(t().finalGames).toLowerCase(), t().scoring === 'classic' ? 'classic points' : '7-point scoring', t().draftSubs ? 'leftover players drafted as subs' : null]
        .filter(Boolean).join(' · '));
    }

    // -------------------------------------------------------------- the teams

    function rosters() {
      if (!all().teams.length) return null;
      var left = free();
      return el('section', {}, el('h2', {}, 'Teams'),
        open() && el('p.lead.under', {}, 'Open a team to move, add or remove a player.'),
        el('div.list', {}, all().teams.map(function (x) {
          return choice(teamName(x), x.roster.map(function (p) { return p.userName; }).join(', ') || x.captainName,
            function () { kit.go({ name: 'team', team: x.teamId }); },
            { extra: open() && x.clubId == null && el('span.where.no', {}, 'No EA club') });
        })),
        left.length > 0 && el('details.group', { open: !!kit.homeState().free,
          ontoggle: function (e) { kit.homeState().free = e.target.open; } },
          el('summary', {}, 'Without a team (' + left.length + ')'), people(left, phase() === 'teams' || phase() === 'draft')));
    }

    function people(list, out) {
      if (!list.length) return el('p.lead', {}, 'Nobody yet.');
      return el('ul.clubs.people', {}, list.map(function (s) {
        return el('li.club', {}, el('div.club-main', {}, el('strong', {}, s.userName),
          el('small', {}, position(s.position) + (s.captain ? ' · wants to be captain' : ''))),
          out && el('div.club-acts', {}, button('Take out', 'stop', function () { kit.go({ name: 'out', who: s.userId }); })));
      }));
    }

    function outScreen(at) {
      var s = free().filter(function (x) { return x.userId === at.who; })[0];
      if (!s) return gone();
      return screen('Take ' + s.userName + ' out?', 'They leave the tournament, and no captain can pick them.',
        button(kit.busy() ? 'Saving…' : 'Take ' + s.userName + ' out', 'stop.big', function () { send('out', { userId: s.userId }); }));
    }

    function teamScreen(at) {
      var x = team(at.team);
      if (!x) return gone();
      return screen(teamName(x), x.captainName ? 'Captain: ' + x.captainName : null,
        kit.note() && el('p.done', { role: 'status' }, kit.note()),
        phase() !== 'done' && choice('EA club', x.clubId == null ? 'None yet. Its games can’t be scored without it.' : null,
          function () { kit.go(x.clubId == null ? find(x) : { name: 'club', team: x.teamId }); },
          { badge: x.clubId != null && kit.crest({ clubId: x.clubId, name: x.clubName }), extra: x.clubId != null && el('span.where', {}, x.clubName) }),
        (x.roster.length > 0 || open()) && el('section', {}, el('h2', {}, 'Players'), el('div.list', {}, x.roster.map(function (p) {
          return open() ? choice(p.userName, role(p), function () { kit.go({ name: 'player', team: x.teamId, who: p.userId }); })
            : el('div.choice.flat', {}, el('span.choice-main', {}, el('strong', {}, p.userName), el('small', {}, role(p))));
        })), open() && choice('Add a player', null, function () { kit.go({ name: 'add', team: x.teamId, text: '', found: null, note: '' }); },
          { look: 'other' })),
        (phase() === 'teams' || phase() === 'draft') && all().teams.length > 2
          && el('section', {}, choice('Drop this team', 'It leaves the tournament and the schedule is made again.',
            function () { kit.go({ name: 'drop', team: x.teamId }); }, { look: 'other' })));
    }
    function role(p) {
      return [position(p.position), p.captain ? 'Captain' : null, p.sub ? 'Sub' : null,
        p.gamertag && p.gamertag !== p.userName ? p.gamertag : null].filter(Boolean).join(' · ');
    }

    function dropScreen(at) {
      var x = team(at.team);
      if (!x) return gone();
      return screen('Drop ' + teamName(x) + '?', 'Its players stay signed up, without a team. The schedule is made again for the '
        + (all().teams.length - 1) + ' others.',
        button(kit.busy() ? 'Saving…' : 'Drop the team', 'stop.big', function () { send('drop', { teamId: x.teamId }); }));
    }

    // -------------------------------------------- a player on, off or across

    function player(at) {
      var x = team(at.team);
      return x && x.roster.filter(function (p) { return p.userId === at.who; })[0];
    }
    // Back on the team that changed, with what was done.
    function changed(teamId) { return function () { kit.show([{ name: 'home' }, { name: 'team', team: teamId }], state().done); }; }

    function playerScreen(at) {
      var p = player(at);
      if (!p) return gone();
      return screen(p.userName, teamName(team(at.team)) + ' · ' + role(p), el('div.list', {},
        choice('Move to another team', null, function () { kit.go({ name: 'move', team: at.team, who: at.who }); }),
        !p.captain && choice('Make captain', 'Takes over from ' + (team(at.team).captainName || 'nobody') + '.', function () {
          send('roster', { change: 'captain', userId: p.userId }, changed(at.team));
        }),
        choice('Take off the team', 'Stays signed up, without a team.', function () {
          kit.go(p.captain ? { name: 'heir', team: at.team, who: at.who } : { name: 'off', team: at.team, who: at.who });
        })));
    }

    function moveScreen(at) {
      var p = player(at);
      if (!p) return gone();
      return screen('Move ' + p.userName + ' to which team?', 'Now on ' + teamName(team(at.team)) + '. Games already played don’t change.',
        el('div.list', {}, all().teams.filter(function (x) { return x.teamId !== at.team; }).map(function (x) {
          return choice(teamName(x), some(x.roster.length, 'player'), function () {
            if (p.captain) { kit.go({ name: 'heir', team: at.team, who: at.who, to: x.teamId }); return; }
            send('roster', { change: 'move', userId: p.userId, teamId: x.teamId }, changed(x.teamId));
          });
        })));
    }

    // A team never stays without a captain: `to` is where the old one goes, off the teams without it.
    function heirScreen(at) {
      var p = player(at);
      if (!p) return gone();
      var others = team(at.team).roster.filter(function (o) { return o.userId !== at.who; });
      return screen('Who takes over as captain?', p.userName + ' is the captain of ' + teamName(team(at.team)) + '.',
        others.length ? el('div.list', {}, others.map(function (o) {
          return choice(o.userName, role(o), function () {
            send('roster', { change: at.to ? 'move' : 'remove', userId: p.userId, teamId: at.to, newCaptainId: o.userId },
              changed(at.to || at.team));
          });
        })) : el('p.lead', {}, 'There is nobody else on the team. Add a player first.'));
    }

    function offScreen(at) {
      var p = player(at);
      if (!p) return gone();
      return screen('Take ' + p.userName + ' off ' + teamName(team(at.team)) + '?', 'They stay signed up, and you can put them on a team again.',
        button(kit.busy() ? 'Saving…' : 'Take ' + p.userName + ' off', 'stop.big', function () {
          send('roster', { change: 'remove', userId: p.userId }, changed(at.team));
        }));
    }

    // Those who signed up first, then anybody in the server.
    var searchTimer = null, searchSeq = 0;
    function addScreen(at) {
      var x = team(at.team);
      if (!x) return gone();
      var left = free();
      setTimeout(function () { members(at); });
      return screen('Who joins ' + teamName(x) + '?', null,
        left.length > 0 && el('div.list', {}, el('h3', {}, 'Signed up, without a team'), left.map(function (s) {
          return choice(s.userName, position(s.position), function () { where(at, s.userId, s.userName, s.position); });
        })),
        el('div', {}, el('h3', {}, left.length ? 'Somebody else in the server' : 'Anybody in the server'),
          el('input.in', { type: 'text', maxlength: '32', autocomplete: 'off', spellcheck: false, placeholder: 'The start of their name',
            'aria-label': 'The start of their name', value: at.text, oninput: function (e) { type(at, e.target.value); } }),
          el('p.lead', { id: 'member-note', role: 'status' }), el('div.list', { id: 'members-found' })));
    }
    function type(at, value) {
      at.text = value;
      at.found = null;
      clearTimeout(searchTimer);
      var mine = ++searchSeq;
      var name = value.trim();
      at.note = name.length < 2 ? '' : 'Searching…';
      if (name.length >= 2) searchTimer = setTimeout(function () {
        api.members(name).then(function (out) {
          if (mine !== searchSeq) return;
          at.found = out.members;
          at.note = out.members.length ? '' : 'Nobody here has a name that starts with that.';
          members(at);
        }, function (err) { if (mine === searchSeq) { at.note = err.message; members(at); } });
      }, 600);
      members(at);
    }
    function members(at) {
      var box = document.getElementById('members-found');
      if (!box) return;
      box.replaceChildren.apply(box, (at.found || []).map(function (m) {
        var s = all().signups.filter(function (o) { return o.userId === m.userId; })[0];
        var on = s && s.teamId != null && team(s.teamId);
        return choice(m.userName, m.account === m.userName ? null : m.account, function () { where(at, m.userId, m.userName, s && s.position); },
          { disabled: !!on, tag: on ? 'Team ' + on.label : null });
      }));
      document.getElementById('member-note').textContent = at.note;
    }
    function where(at, who, name, usual) {
      kit.go({ name: 'position', team: at.team, who: who, called: name, usual: usual });
    }

    function positionScreen(at) {
      var x = team(at.team);
      if (!x) return gone();
      return screen('What position does ' + at.called + ' play?', 'On ' + teamName(x) + '.', el('div.list', {}, t().positions.filter(function (p) {
        return p !== 'ECU';
      }).map(function (p) {
        return choice(position(p), p === at.usual ? 'The one they signed up for.' : null, function () {
          send('roster', { change: 'add', userId: at.who, teamId: at.team, position: p }, changed(at.team));
        });
      })));
    }

    // ------------------------------------------------------- a team's EA club

    function find(x) {
      return { name: 'which', text: '', found: null, note: '', title: 'Which club is Team ' + x.label + '?', onpick: function (club) {
        send('club', { teamId: x.teamId, clubId: Number(club.clubId), clubName: club.name }, changed(x.teamId));
      } };
    }

    function clubScreen(at) {
      var x = team(at.team);
      if (!x || x.clubId == null) return gone();
      return screen('The club of Team ' + x.label, 'Now ' + x.clubName + '. Scores already in stay.', el('div.list', {},
        choice('Another club', null, function () { kit.go(find(x)); }),
        choice('No club', 'Its next games won’t be scored.', function () { send('club', { teamId: x.teamId, clubId: 0 }, changed(x.teamId)); })));
    }

    // --------------------------------------------------------------- the games

    function side(f, which) { return f[which + 'Club'] || (f[which + 'Label'] ? 'Team ' + f[which + 'Label'] : 'To be decided'); }
    function known(f) { return f.homeTeamId != null && f.awayTeamId != null; }
    function result(f) {
      if (f.homeGoals == null || f.awayGoals == null) return null;
      return f.homeGoals + ' - ' + f.awayGoals + (f.ot ? ' OT' : '');
    }
    function status(f) {
      return f.status === 'partial' ? 'Lagged out, not final' : f.status === 'provisional' ? 'Typed in, waiting for EA'
        : f.ruledBy ? 'Ruled a forfeit' : f.locked ? 'Typed in, final' : f.status === 'played' ? 'Final' : known(f) ? 'Not played yet' : null;
    }
    function rounds() {
      var list = all().fixtures;
      var last = Math.max.apply(null, list.filter(function (f) { return f.stage !== 'rr'; }).map(function (f) { return f.round; }));
      var out = [];
      list.forEach(function (f) {
        var left = last - f.round;
        var name = f.stage === 'rr' ? 'Round ' + f.round : left === 0 ? 'Final' : left === 1 ? 'Semifinals' : left === 2 ? 'Quarterfinals' : 'Playoffs';
        var r = out.filter(function (o) { return o.name === name; })[0];
        if (!r) out.push(r = { name: name, rr: f.stage === 'rr', games: [] });
        r.games.push(f);
      });
      return out;
    }

    function finalGames() {
      var list = all().fixtures.filter(function (f) { return f.stage !== 'rr'; });
      var last = Math.max.apply(null, list.map(function (f) { return f.round; }));
      return list.filter(function (f) { return f.round === last; });
    }
    function finalOn() { return phase() === 'done' || finalGames().some(function (f) { return f.status !== 'pending'; }); }
    // Where a final of several games stands.
    function series() {
      var list = finalGames();
      // Home ice alternates: counted by team, not by side.
      function won(team) {
        return list.filter(function (f) {
          return f.homeGoals != null && f.homeGoals !== f.awayGoals && f.status !== 'partial'
            && (f.homeGoals > f.awayGoals ? f.homeTeamId : f.awayTeamId) === team;
        }).length;
      }
      var h = won(list[0].homeTeamId);
      var a = won(list[0].awayTeamId);
      if (!h && !a) return null;
      if (h === a) return 'Tied ' + h + ' - ' + a;
      return side(list[0], h > a ? 'home' : 'away') + (Math.max(h, a) > t().finalGames / 2 ? ' won ' : ' leads ') + Math.max(h, a) + ' - ' + Math.min(h, a);
    }

    function games() {
      var all = rounds();
      if (!all.length) return null;
      // Once the playoffs are on, their games come first.
      var late = all.some(function (r) { return !r.rr; }) && (phase() === 'playoffs' || phase() === 'done');
      return el('section', {}, el('h2', {}, 'Games'),
        phase() !== 'done' && el('p.lead.under', {}, 'Scores come in on their own. Open a game to type one in or give a forfeit.'),
        late ? all.filter(function (r) { return !r.rr; }).map(round) : all.map(round),
        late && el('details.group', { open: !!kit.homeState().rr, ontoggle: function (e) { kit.homeState().rr = e.target.open; } },
          el('summary', {}, 'Round robin'), all.filter(function (r) { return r.rr; }).map(round)));
    }
    function round(r) {
      var many = r.name === 'Final' && t().finalGames > 1;
      return el('div', {}, el('h3', {}, many ? [r.name, finalName(t().finalGames), series()].filter(Boolean).join(' · ') : r.name), el('div.list', {}, r.games.map(function (f) {
        var can = phase() !== 'done' && known(f);
        var inside = [el('span.choice-main', {}, el('strong', {}, f.homeTeamId == null && f.awayTeamId == null ? 'To be decided'
          : side(f, 'home') + ' vs ' + side(f, 'away')),
          (many || status(f)) && el('small', {}, [many && 'Game ' + f.seriesGame, many && known(f) && side(f, 'home') + ' at home', status(f)].filter(Boolean).join(' · '))), result(f) && el('b.score', {}, result(f))];
        return can ? el('button.choice' + (f.status === 'partial' ? '.blocked' : ''), { type: 'button', disabled: kit.busy(),
          onclick: function () { kit.go({ name: 'game', game: f.fixtureId }); } }, inside, el('span.arrow', { 'aria-hidden': 'true' }))
          : el('div.choice.flat', {}, inside);
      })));
    }

    function gameScreen(at) {
      var f = fixture(at.game);
      if (!f) return gone();
      return screen(side(f, 'home') + ' vs ' + side(f, 'away'), [status(f), result(f)].filter(Boolean).join(' · '), el('div.list', {},
        choice(f.hasMatch ? 'Correct the score' : 'Type in the score', f.hasMatch ? 'Yours replaces what EA says.'
          : 'It counts right away. EA’s replaces it when the game comes in.', function () {
          kit.go({ name: 'score', game: f.fixtureId, home: f.homeGoals == null ? '' : String(f.homeGoals),
            away: f.awayGoals == null ? '' : String(f.awayGoals), ot: !!f.ot });
        }),
        !f.hasMatch && choice('Forfeit', 'One of the teams didn’t show up.', function () { kit.go({ name: 'forfeit', game: f.fixtureId }); }),
        (f.locked || f.status === 'provisional') && choice('Take the score back', f.hasMatch ? 'Back to EA’s score.' : 'The game is to be played again.',
          function () { send('score', { fixtureId: f.fixtureId, clear: true }); })));
    }

    function scoreScreen(at) {
      var f = fixture(at.game);
      if (!f) return gone();
      function ok() { return /^\d{1,2}$/.test(at.home) && /^\d{1,2}$/.test(at.away); }
      var save = button(kit.busy() ? 'Saving…' : 'Save the score', 'go.big', function () {
        send('score', { fixtureId: f.fixtureId, home: Number(at.home), away: Number(at.away), ot: at.ot });
      }, !ok());
      function goals(which) {
        return el('label.field.goals', {}, side(f, which), el('input.in', { type: 'text', inputmode: 'numeric', maxlength: '2', autocomplete: 'off',
          value: at[which], oninput: function (e) { at[which] = e.target.value.trim(); save.disabled = !ok(); } }));
      }
      return screen('What’s the score?', null, el('div.versus', {}, goals('home'), goals('away')),
        kit.radios('ot', 'How did it end?', [{ id: false, title: 'In regulation' }, { id: true, title: 'In overtime' }], at.ot,
          function (v) { at.ot = v; }), save);
    }

    function forfeitScreen(at) {
      var f = fixture(at.game);
      if (!f) return gone();
      return screen('Who gets the win?', 'The team that showed up wins 1 - 0, and the score is final.', el('div.list', {}, ['home', 'away'].map(function (which) {
        return choice(side(f, which), null, function () { send('score', { fixtureId: f.fixtureId, forfeit: which }); });
      })));
    }

    // ----------------------------------------------------- creating, drawing

    // A step that posts somewhere asks for its channel first, when it has none.
    function need(id, then) {
      if (place(id).channelId != null && place(id).check.ok) { then(); return; }
      kit.go({ name: 'where', place: id, filter: '', then: then });
    }

    function create() { need('signup', function () { kit.go({ name: 'what', s: { title: '', day: null, hour: 9, minute: 0, half: 'PM', zone: 'America/Toronto', mode: '6s', rules: '' } }); }); }

    function text(s, key, label, hint, max, changed) {
      return el('label.field', {}, label, el('input.in', { type: 'text', maxlength: String(max), autocomplete: 'off', placeholder: hint || '',
        value: s[key], oninput: function (e) { s[key] = e.target.value; if (changed) changed(); } }));
    }

    // The sheet shows both as words: Friday Jan 8, 9:00 PM EST.
    function dateText(s) {
      return s.day ? s.day.toLocaleDateString('en-US', { weekday: 'long' }) + ' ' + s.day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
    }
    function timeText(s) {
      var zone = new Intl.DateTimeFormat('en-US', { timeZone: s.zone, timeZoneName: 'short' }).formatToParts(s.day || new Date())
        .filter(function (p) { return p.type === 'timeZoneName'; })[0];
      return s.hour + ':' + two(s.minute) + ' ' + s.half + (zone ? ' ' + zone.value : '');
    }
    function two(n) { return n < 10 ? '0' + n : String(n); }

    // A month at a time, open until a day is picked. Noon, so no clock change moves a day.
    function dateField(s, changed) {
      var now = new Date();
      var today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
      var shown = new Date((s.day || today).getFullYear(), (s.day || today).getMonth(), 1, 12);
      var title = el('strong', { 'aria-live': 'polite' });
      var days = el('div.days');
      var before = el('button.turn', { type: 'button', 'aria-label': 'Month before', onclick: function () { turn(-1); } }, '‹');
      var after = el('button.turn', { type: 'button', 'aria-label': 'Next month', onclick: function () { turn(1); } }, '›');
      var month = el('div.cal', {}, el('div.month', {}, before, title, after), days);
      var field = el('button.in.date', { type: 'button', onclick: function () { open(month.hidden); } });
      function open(yes) { month.hidden = !yes; field.setAttribute('aria-expanded', String(yes)); }
      function turn(by) { shown = new Date(shown.getFullYear(), shown.getMonth() + by, 1, 12); draw(); }
      function draw() {
        field.textContent = dateText(s) || 'Pick a day';
        field.classList.toggle('empty', !s.day);
        title.textContent = shown.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
        before.disabled = shown <= today;
        days.replaceChildren();
        ['S', 'M', 'T', 'W', 'T', 'F', 'S'].forEach(function (d) { days.append(el('span', { 'aria-hidden': 'true' }, d)); });
        var last = new Date(shown.getFullYear(), shown.getMonth() + 1, 0).getDate();
        for (var n = 1; n <= last; n++) days.append(day(new Date(shown.getFullYear(), shown.getMonth(), n, 12)));
      }
      function day(d) {
        var picked = !!s.day && s.day.getTime() === d.getTime();
        var b = el('button.day', { type: 'button', 'aria-pressed': String(picked),
          'aria-label': d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }),
          onclick: function () { s.day = d; draw(); open(false); field.focus(); changed(); } }, String(d.getDate()));
        b.disabled = d < today;
        if (d.getTime() === today.getTime()) b.classList.add('today');
        if (d.getDate() === 1) b.style.gridColumnStart = d.getDay() + 1;
        return b;
      }
      draw();
      open(!s.day);
      return el('div.field', { role: 'group', 'aria-label': 'Date' }, 'Date', field, month);
    }

    function timeField(s) {
      function pick(key, label, options) {
        return el('select.in', { 'aria-label': label, onchange: function (e) { s[key] = typeof s[key] === 'number' ? Number(e.target.value) : e.target.value; } },
          options.map(function (o) { return el('option', { value: String(o[0]), selected: o[0] === s[key] }, o[1]); }));
      }
      var hours = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(function (h) { return [h, String(h)]; });
      var minutes = [];
      for (var m = 0; m < 60; m += 5) minutes.push([m, two(m)]);
      return el('div.field', { role: 'group', 'aria-label': 'Time' }, 'Time', el('div.hours', {}, pick('hour', 'Hour', hours),
        pick('minute', 'Minutes', minutes), pick('half', 'AM or PM', [['AM', 'AM'], ['PM', 'PM']]), pick('zone', 'Time zone', TIME_ZONES)));
    }

    function whatScreen(at) {
      var s = at.s;
      function ready() { next.disabled = !s.title.trim() || !s.day; }
      var next = button('Continue', 'go.big', function () { kit.go({ name: 'rules', s: s }); }, !s.title.trim() || !s.day);
      return screen('What’s it called, and when is it?', 'It goes at the top of the sign-up sheet.',
        text(s, 'title', 'Name', 'Friday Frenzy', 80, ready), dateField(s, ready), timeField(s), next);
    }

    function rulesScreen(at) {
      var s = at.s;
      return screen('How do they play?', null,
        kit.radios('mode', 'Format', [{ id: '6s', title: '6 on 6' }, { id: '3s', title: '3 on 3' }], s.mode, function (v) { s.mode = v; }),
        text(s, 'rules', 'Restrictions, if any', 'No perks', 300),
        button('Continue', 'go.big', function () { kit.go({ name: 'readyNew', s: s }); }));
    }

    function facts(list) {
      return el('dl.sum', {}, list.filter(function (f) { return f[1]; }).map(function (f) {
        return el('div', {}, el('dt', {}, f[0]), el('dd', {}, f[1]));
      }));
    }

    function readyNewScreen(at) {
      var s = at.s;
      return screen('All good?', null, facts([['Name', s.title.trim()], ['When', dateText(s) + ', ' + timeText(s)],
        ['Format', s.mode === '3s' ? '3 on 3' : '6 on 6'], ['Restrictions', s.rules.trim()], ['Sign-ups', kit.where(place('signup'))]]),
        button(kit.busy() ? 'Creating…' : 'Create it and open the sign-ups', 'go.big', function () {
          send('create', { title: s.title, date: dateText(s), time: timeText(s), mode: s.mode, rules: s.rules });
        }));
    }

    // The same sums as the server's: an odd number of teams plays an even number of games.
    function gamesOptions(teams) {
      var out = [];
      for (var g = 1; g < teams; g++) if (teams % 2 === 0 || g % 2 === 0) out.push(g);
      return out;
    }
    function lock() {
      var max = all().possibleTeams;
      if (max === 2) toGames({ teams: 2 }); else kit.go({ name: 'howMany', max: max });
    }
    function toGames(s) {
      var options = gamesOptions(s.teams);
      if (options.length === 1) { s.games = options[0]; kit.go({ name: 'playoffs', s: s }); } else kit.go({ name: 'howLong', s: s, options: options });
    }

    function howManyScreen(at) {
      var options = [];
      for (var n = at.max; n >= 2; n--) options.push(n);
      return screen('How many teams?', some(all().registered, 'player') + ', ' + some(all().captains, 'captain') + '. One captain is drawn per team.',
        el('div.list', {}, options.map(function (n) {
          var left = all().registered - n * t().rosterSize;
          return choice(n + ' teams', left > 0 ? some(left, 'player') + ' left over' : 'Everybody plays', function () { toGames({ teams: n }); });
        })));
    }

    function howLongScreen(at) {
      return screen('How many games does each team play?', 'Before the playoffs.', el('div.list', {}, at.options.map(function (g) {
        return choice(some(g, 'game'), (g === at.s.teams - 1 ? 'Every team plays every other. ' : '') + g * at.s.teams / 2 + ' games in all.',
          function () { kit.go({ name: 'playoffs', s: Object.assign({}, at.s, { games: g }) }); });
      })));
    }

    function playoffsScreen(at) {
      var sizes = [8, 4, 2].filter(function (n) { return n <= at.s.teams; });
      function pick(n) { kit.go({ name: n ? 'final' : 'points', s: Object.assign({}, at.s, { bracket: n, final: 1 }) }); }
      return screen('Which teams make the playoffs?', null, el('div.list', {}, sizes.map(function (n) {
        return choice(n === 2 ? 'The top 2 play a final' : n === at.s.teams ? 'All ' + n + ' teams' : 'The top ' + n,
          n === 8 ? 'Quarterfinals, semifinals and a final.' : n === 4 ? 'Semifinals and a final.' : null, function () { pick(n); });
      }), choice('No playoffs', 'The best record wins.', function () { pick(0); })));
    }

    var FINALS = [[1, 'Win 1', 'One game for the title.'], [3, 'Best 2 of 3', 'The first team to win 2 games takes the title.'],
      [5, 'Best 3 of 5', 'The first team to win 3 games takes the title.']];
    function finalName(n) { return FINALS.filter(function (x) { return x[0] === n; })[0][1]; }
    // Asked in the draw, or changed later until the final has a score.
    function finalScreen(at) {
      return screen('Final type', 'How the title is won. Extra games are added only if they’re needed. Home ice alternates, and the better seed starts at home.', el('div.list', {}, FINALS.map(function (x) {
        return choice(x[1], x[2], function () {
          if (at.s) kit.go({ name: 'points', s: Object.assign({}, at.s, { final: x[0] }) }); else send('final', { games: x[0] });
        }, { extra: !at.s && t().finalGames === x[0] && el('span.where', {}, 'Now') });
      })));
    }

    function pointsScreen(at) {
      // Nobody left over, nothing to ask about them.
      function pick(v) {
        kit.go({ name: all().registered > at.s.teams * t().rosterSize ? 'leftover' : 'readyLock',
          s: Object.assign({}, at.s, { scoring: v, subs: false }) });
      }
      return screen('How do teams get points?', null, el('div.list', {},
        choice('7-point', 'A win is worth 2 plus the goal difference, up to 7.', function () { pick('bonus7'); }),
        choice('Classic', '2 for a win, 1 for an overtime loss.', function () { pick('classic'); })));
    }

    function leftoverScreen(at) {
      function pick(v) { kit.go({ name: 'readyLock', s: Object.assign({}, at.s, { subs: v }) }); }
      return screen('What about the players left over?', 'Once every team has its ' + t().rosterSize + ' players.', el('div.list', {},
        choice('They sit out', 'You can still add them to a team later.', function () { pick(false); }),
        choice('Draft them as subs', 'The captains keep picking until nobody is left, or they pass.', function () { pick(true); })));
    }

    function readyLockScreen(at) {
      var s = at.s;
      return screen('All good?', 'Nobody can sign up after this. You can still re-open the sign-ups until the draft starts.',
        facts([['Teams', String(s.teams)], ['Games', s.games + ' per team'], ['Playoffs', s.bracket ? s.bracket === 2 ? 'A final' : 'Top ' + s.bracket : 'None'],
          s.bracket ? ['Final', finalName(s.final)] : null, ['Points', s.scoring === 'classic' ? 'Classic' : '7-point'], ['Left over', s.subs ? 'Drafted as subs' : 'Sit out']].filter(Boolean)),
        button(kit.busy() ? 'Drawing…' : 'Close sign-ups and draw the teams', 'go.big', function () { send('lock', s); }));
    }

    // ------------------------------------------------- what else there is to do

    function more() {
      var p = phase();
      var before = p === 'signup' || p === 'teams' || p === 'draft' || p === 'ready';
      var epo = t().everyPositionOnce;
      return [el('section', {}, el('h2', {}, 'More'), el('div.list', {},
        p === 'teams' && choice('Re-open the sign-ups', 'The draw and the schedule are undone.', function () { kit.go({ name: 'reopen' }); }),
        (p === 'rr' || p === 'playoffs') && choice('Look for games now', 'The bot does it on its own every few minutes.', function () { send('scan'); }),
        p !== 'signup' && p !== 'done' && choice('Post something again', 'The schedule, the rosters or the standings.', function () { kit.go({ name: 'repost' }); }),
        before && choice(epo ? 'Every position once: on' : 'Every position once: off', 'Nobody plays the same position twice in '
          + (t().mode === '3s' ? 4 : 6) + ' games, or their team forfeits.', function () { send('epo'); }),
        t().bracketSize && all().fixtures.length > 0 && !finalOn() && choice('Final type: ' + finalName(t().finalGames), 'You can change it until the final has a score.',
          function () { kit.go({ name: 'final' }); }),
        choice('Sign-up history', 'Who joined, left or changed teams, and when.', function () {
          send('log', {}, function () { kit.go({ name: 'log', lines: state().log }); });
        }))),
        p !== 'done' && el('section', {}, choice('Delete the tournament', 'To cancel it. A finished one closes on its own.',
          function () { kit.go({ name: 'del' }); }, { look: 'other' }))];
    }

    function reopenScreen() {
      return screen('Re-open the sign-ups?', 'The teams and the schedule are undone, and drawn again when you close them.',
        button(kit.busy() ? 'Saving…' : 'Re-open the sign-ups', 'go.big', function () { send('unlock'); }));
    }

    function repostScreen() {
      var p = phase();
      return screen('What do you want to post again?', 'They also stay up to date on their own.', el('div.list', {},
        choice('The schedule', 'In ' + going('schedule') + '.', function () { need('schedule', function () { send('schedule'); }); }),
        open() && choice('The rosters', t().rostersMessageId ? 'The posts are updated, nobody is pinged again.' : 'One picture per team, and its players are pinged.', function () { send('rosters'); }),
        (p === 'rr' || p === 'playoffs') && choice('The standings', 'In ' + going('scoring') + '.', function () {
          need('scoring', function () { send('standings'); });
        })));
    }

    function logScreen(at) {
      return screen('Sign-up history', null, at.lines.length ? el('ul.clubs', {}, at.lines.map(function (l) {
        return el('li.club', {}, el('div.club-main', {}, el('strong', {}, l.who), el('small', {}, l.text)),
          el('span.tag', {}, new Date(l.at * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })));
      })) : el('p.lead', {}, 'Nothing yet.'));
    }

    function delScreen() {
      return screen('Delete ' + t().title + '?', 'Its sign-ups, teams and schedule are gone for good, and its roles are taken back. The posts stay in Discord.',
        button(kit.busy() ? 'Deleting…' : 'Delete the tournament', 'stop.big', function () { send('delete'); }));
    }

    // ------------------------------------------------------------ channels

    // They are set in the server setup, not here: this only says what is missing.
    function unset() {
      var bad = state().places.filter(function (p) { return p.channelId == null || !p.check.ok; });
      if (!bad.length) return null;
      return el('div.fix.plain', {}, el('p.last', {}, 'The bot has nowhere to post: ' + bad.map(function (p) { return p.title.toLowerCase(); }).join(', ')
        + '. Set it in the server setup, /elvisetup, under Furball Frenzy.'));
    }

    // A step that posts somewhere asks for its channel on the way, when it has none.
    function whereScreen(at) {
      var p = place(at.place);
      return screen(p.ask, p.text, kit.channelList(at, p.channelId, function (id) {
        send('channel', { kind: p.id, channelId: id }, function () { kit.back(); at.then(); });
      }));
    }

    function gone() {
      return screen('That isn’t here any more', 'The tournament changed in the meantime.',
        button('Back to the tournament', 'go.big', function () { kit.home(); }));
    }

    // A screen about a tournament that was deleted meanwhile has nothing to show.
    function guarded(show) { return function (at) { return all() ? show(at) : gone(); }; }
    var screens = { team: teamScreen, player: playerScreen, move: moveScreen, heir: heirScreen, off: offScreen, add: addScreen,
      position: positionScreen, club: clubScreen, drop: dropScreen, out: outScreen, game: gameScreen, score: scoreScreen, forfeit: forfeitScreen,
      howMany: howManyScreen, howLong: howLongScreen, playoffs: playoffsScreen, final: finalScreen, points: pointsScreen, leftover: leftoverScreen,
      readyLock: readyLockScreen, reopen: reopenScreen, repost: repostScreen, log: logScreen, del: delScreen };
    Object.keys(screens).forEach(function (k) { screens[k] = guarded(screens[k]); });
    return { screens: Object.assign(screens, { home: homeScreen, what: whatScreen, rules: rulesScreen, readyNew: readyNewScreen,
      where: whereScreen }),
      // How long the home waits before it looks again: a draft moves by the minute.
      every: function () { return phase() === 'draft' ? 5000 : 15000; } };
  };
})();
