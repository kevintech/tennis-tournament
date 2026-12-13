import test from 'node:test';
import assert from 'node:assert/strict';
import * as engine from '../src/engine.js';

function event(overrides = {}) {
  return {
    id: 'test-event', name: 'Club open', venue: '', date: '2026-12-12',
    started: true, bestOf: 1, advance: 2,
    groups: [
      { name: 'Group A', players: ['Alex', 'Blair'] },
      { name: 'Group B', players: ['Casey', 'Devon'] }
    ],
    results: {}, version: 1, ...overrides
  };
}

test('validates the roster, format and total number of qualifiers before starting', () => {
  assert.doesNotThrow(() => engine.validateSetup(event()));
  const invalid = [
    { name: '  ' }, { groups: [] }, { bestOf: 5 }, { advance: 0 },
    { advance: 1.5 }, { advance: 3 },
    { groups: [{ name: 'A', players: ['Alex', 'Blair'] }], advance: 1 },
    { groups: [{ name: 'A', players: ['Solo'] }] },
    { groups: [{ name: 'A', players: ['Alex', '  '] }] },
    { groups: [{ name: 'A', players: ['Alex', 'Blair'] }, { name: 'B', players: [' alex ', 'Casey'] }] }
  ];
  for (const overrides of invalid) {
    assert.throws(() => engine.validateSetup(event(overrides)), Error);
  }
});

test('generates each group pairing exactly once and leaves the unseeded bracket empty', () => {
  const all = engine.matches(event({
    groups: [{ name: 'A', players: ['W', 'X', 'Y', 'Z'] }, { name: 'B', players: ['M', 'N'] }]
  }));
  const pairings = all.filter(m => m.group !== null);
  assert.deepEqual(pairings.map(m => [m.group, m.a, m.b]), [
    [0, 'W', 'X'], [0, 'W', 'Y'], [0, 'W', 'Z'], [0, 'X', 'Y'], [0, 'X', 'Z'],
    [0, 'Y', 'Z'], [1, 'M', 'N']
  ]);
  assert.equal(new Set(all.map(m => m.id)).size, all.length);
  assert.deepEqual(all.filter(m => m.group === null).map(m => [m.round, m.a, m.b, m.winner]), [
    ['Semifinals', null, null, null], ['Semifinals', null, null, null], ['Final', null, null, null]
  ]);
});

function score(tournament, id, sets) {
  return engine.updateScore(tournament, id, sets).event;
}

test('records every legal tiebreak set from either side in fixed player order', () => {
  const original = event();
  for (const [high, low] of [[6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [7, 5], [7, 6]]) {
    for (const pair of [[high, low], [low, high]]) {
      const sets = [pair];
      const updated = score(original, 'g-0-0-1', sets);
      assert.deepEqual(original.results, {});
      const result = updated.results['g-0-0-1'];
      assert.deepEqual([result.a, result.b, result.sets], ['Alex', 'Blair', sets]);
      assert.ok(Number.isFinite(Date.parse(result.at)));
      const played = engine.matches(updated)[0];
      assert.deepEqual(played.sets, sets);
      assert.equal(played.winner, pair[0] > pair[1] ? 'Alex' : 'Blair');
    }
  }
});

test('rejects illegal set scores, unfinished matches and extra sets after a winner', () => {
  for (const sets of [[], null, [[6.5, 3]], [[6, -1]], [[5, 0]], [[6, 5]], [[7, 4]], [[8, 6]],
    [[7, 7]], [['6', 2]], [[6]], [[6, 2, 0]], [[6, 0], [6, 0]]]) {
    assert.throws(() => score(event(), 'g-0-0-1', sets));
  }
  const bestOfThree = event({ bestOf: 3 });
  for (const sets of [[[6, 3]], [[6, 0], [0, 6]], [[6, 0], [6, 0], [0, 6]]]) {
    assert.throws(() => score(bestOfThree, 'g-0-0-1', sets));
  }
  const decided = score(bestOfThree, 'g-0-0-1', [[6, 0], [5, 7], [6, 7]]);
  assert.equal(engine.matches(decided)[0].winner, 'Blair');
});

test('requires a started tournament and a scheduled match with two known players', () => {
  for (const [tournament, id] of [[event({ started: false }), 'g-0-0-1'], [event(), 'missing'], [event(), 'k-0-0']]) {
    assert.throws(() => score(tournament, id, [[6, 1]]));
  }
});

function roundRobin(bestOf) {
  return event({ bestOf, groups: [{ name: 'A', players: ['Alex', 'Blair', 'Casey'] }] });
}

test('orders standings by match wins, then set differential, counting sets from both sides', () => {
  let tournament = score(roundRobin(3), 'g-0-0-1', [[6, 0], [6, 0]]);
  assert.deepEqual(engine.standings(tournament, 0).map(p => p.name), ['Alex', 'Casey', 'Blair']);
  tournament = score(tournament, 'g-0-1-2', [[6, 4], [0, 6], [6, 4]]);
  tournament = score(tournament, 'g-0-0-2', [[0, 6], [0, 6]]);
  assert.deepEqual(engine.standings(tournament, 0), [
    { name: 'Casey', wins: 1, losses: 1, setDiff: 1, gameDiff: 14 },
    { name: 'Alex', wins: 1, losses: 1, setDiff: 0, gameDiff: 0 },
    { name: 'Blair', wins: 1, losses: 1, setDiff: -1, gameDiff: -14 }
  ]);
});

test('breaks equal set differentials by games and exact ties by original roster order', () => {
  let tournament = score(roundRobin(1), 'g-0-0-1', [[6, 2]]);
  tournament = score(tournament, 'g-0-0-2', [[4, 6]]);
  tournament = score(tournament, 'g-0-1-2', [[6, 0]]);
  assert.deepEqual(engine.standings(tournament, 0).map(p => [p.name, p.gameDiff]), [
    ['Alex', 2], ['Blair', 2], ['Casey', -4]
  ]);
  tournament = score(tournament, 'g-0-0-1', [[6, 3]]);
  assert.deepEqual(engine.standings(tournament, 0).map(p => p.name), ['Blair', 'Alex', 'Casey']);
});

function qualifiedEvent() {
  const tournament = event({ groups: [
    { name: 'A', players: ['A1', 'A2'] }, { name: 'B', players: ['B1', 'B2'] },
    { name: 'C', players: ['C1', 'C2'] }
  ] });
  const partial = score(score(tournament, 'g-0-0-1', [[6, 3]]), 'g-1-0-1', [[6, 3]]);
  return score(partial, 'g-2-0-1', [[6, 3]]);
}

test('seeds by finishing place then group order after all groups finish, giving top seeds byes', () => {
  const tournament = qualifiedEvent();
  const draw = engine.matches(tournament).filter(m => m.group === null);
  assert.deepEqual(draw.map(m => [m.round, m.a, m.b, m.winner]), [
    ['Quarterfinals', 'A1', null, 'A1'], ['Quarterfinals', 'A2', 'B2', null],
    ['Quarterfinals', 'B1', null, 'B1'], ['Quarterfinals', 'C1', 'C2', null],
    ['Semifinals', 'A1', null, null], ['Semifinals', 'B1', null, null], ['Final', null, null, null]
  ]);
  assert.throws(() => score(tournament, 'k-0-0', [[6, 0]]));
  const partial = { ...tournament, results: { ...tournament.results } };
  delete partial.results['g-2-0-1'];
  assert.ok(engine.matches(partial).filter(m => m.group === null).every(m => !m.a && !m.b && !m.winner));
});

function finishedEvent() {
  let tournament = qualifiedEvent();
  for (const id of ['k-0-1', 'k-0-3', 'k-1-0', 'k-1-1', 'k-2-0']) {
    tournament = score(tournament, id, [[6, 3]]);
  }
  return tournament;
}

test('propagates knockout winners and replaces the champion when the final is corrected', () => {
  const tournament = finishedEvent();
  assert.deepEqual(engine.matches(tournament).slice(-3).map(m => [m.a, m.b, m.winner]), [
    ['A1', 'A2', 'A1'], ['B1', 'C1', 'B1'], ['A1', 'B1', 'A1']
  ]);
  const change = engine.updateScore(tournament, 'k-2-0', [[3, 6]]);
  assert.equal(engine.matches(change.event).at(-1).winner, 'B1');
  assert.deepEqual(change.cleared, []);
});

test('clears only dependent results when a changed winner advances into the draw', () => {
  const tournament = finishedEvent();
  const change = engine.updateScore(tournament, 'k-0-1', [[3, 6]]);
  assert.deepEqual(change.cleared, ['k-1-0', 'k-2-0']);
  assert.deepEqual(engine.matches(change.event).slice(-3).map(m => [m.a, m.b, m.winner]), [
    ['A1', 'B2', null], ['B1', 'C1', 'B1'], [null, 'B1', null]
  ]);
  assert.equal(change.event.results['k-1-1'], tournament.results['k-1-1']);
  assert.equal(change.event.results['k-1-0'], undefined);
  assert.equal(change.event.results['k-2-0'], undefined);
  assert.equal(engine.matches(tournament).at(-1).winner, 'A1');
});

test('keeps subsequent results when a correction preserves the same winner and pairings', () => {
  const tournament = finishedEvent();
  for (const id of ['k-0-1', 'g-0-0-1']) {
    const change = engine.updateScore(tournament, id, [[7, 5]]);
    assert.deepEqual(change.cleared, []);
    assert.equal(change.event.results['k-2-0'], tournament.results['k-2-0']);
    assert.equal(engine.matches(change.event).at(-1).winner, 'A1');
  }
});

test('reseeds corrected group finishes and invalidates only changed knockout branches', () => {
  const tournament = finishedEvent();
  const change = engine.updateScore(tournament, 'g-0-0-1', [[3, 6]]);
  assert.deepEqual(change.cleared, ['k-0-1', 'k-1-0', 'k-2-0']);
  const draw = engine.matches(change.event).filter(m => m.group === null);
  assert.deepEqual(draw[1], { id: 'k-0-1', a: 'A1', b: 'B2', group: null, round: 'Quarterfinals', sets: [], winner: null });
  assert.equal(draw[4].a, 'A2');
  assert.equal(draw[5].winner, 'B1');
  assert.equal(draw[6].winner, null);
});

test('preserves the played final if reseeding only reverses its two players', () => {
  let tournament = event({ groups: [{ name: 'A', players: ['Alex', 'Blair'] }] });
  tournament = score(tournament, 'g-0-0-1', [[6, 4]]);
  tournament = score(tournament, 'k-0-0', [[2, 6]]);
  const original = tournament.results['k-0-0'];
  const change = engine.updateScore(tournament, 'g-0-0-1', [[4, 6]]);
  assert.deepEqual(change.cleared, []);
  assert.deepEqual(change.event.results['k-0-0'], {
    a: 'Blair', b: 'Alex', sets: [[6, 2]], at: original.at
  });
  assert.equal(engine.matches(change.event).at(-1).winner, 'Blair');
});

test('pickleball games end on the first two-point lead at or above the target', () => {
  for (const target of [11, 15, 21]) {
    const tournament = event({ sport: 'pickleball', discipline: 'singles', pointsToWin: target });
    for (const pair of [[target, 0], [target - 2, target], [target + 1, target - 1], [32, 34]]) {
      const played = score(tournament, 'g-0-0-1', [pair]);
      assert.equal(engine.matches(played)[0].winner, pair[0] > pair[1] ? 'Alex' : 'Blair');
    }
    for (const pair of [[6, 0], [target, -1], [target - 1, 0], [target, target - 1],
      [target, target], [target + 1, target - 2], [target, 0.5]]) {
      assert.throws(() => score(tournament, 'g-0-0-1', [pair]));
    }
  }
});

test('pickleball doubles rank by games then points and reseed the final on correction', () => {
  let tournament = event({
    sport: 'pickleball', discipline: 'doubles', pointsToWin: 11, bestOf: 3,
    groups: [{ name: 'A', players: ['Alex / Sam', 'Lee / Jo', 'Ada / Bea'] }]
  });
  for (const sets of [[[11, 0]], [[11, 0], [9, 11]], [[11, 3], [11, 1], [11, 0]]]) {
    assert.throws(() => score(tournament, 'g-0-0-1', sets));
  }
  tournament = score(tournament, 'g-0-0-1', [[11, 9], [12, 10]]);
  tournament = score(tournament, 'g-0-1-2', [[11, 0], [11, 0]]);
  tournament = score(tournament, 'g-0-0-2', [[0, 11], [11, 9], [11, 13]]);
  assert.deepEqual(engine.standings(tournament, 0).map(r => [r.name, r.setDiff, r.gameDiff]), [
    ['Alex / Sam', 1, -7], ['Lee / Jo', 0, 18], ['Ada / Bea', -1, -11]
  ]);
  tournament = score(tournament, 'k-0-0', [[11, 7], [11, 5]]);
  assert.equal(engine.matches(tournament).at(-1).winner, 'Alex / Sam');
  const correction = engine.updateScore(tournament, 'g-0-0-2', [[0, 11], [0, 11]]);
  assert.deepEqual(correction.cleared, ['k-0-0']);
  assert.deepEqual(engine.standings(correction.event, 0).map(r => r.name), ['Lee / Jo', 'Ada / Bea', 'Alex / Sam']);
});

test('padel and tennis doubles advance fixed teams using tiebreak sets', () => {
  for (const sport of ['padel', 'tennis']) {
    let tournament = event({ sport, discipline: 'doubles', advance: 1, groups: [
      { name: 'A', players: ['A / B', 'C / D'] }, { name: 'B', players: ['E / F', 'G / H'] }
    ] });
    engine.validateSetup(tournament);
    assert.throws(() => score(tournament, 'g-0-0-1', [[11, 5]]));
    tournament = score(tournament, 'g-0-0-1', [[6, 7]]);
    tournament = score(tournament, 'g-1-0-1', [[7, 5]]);
    tournament = score(tournament, 'k-0-0', [[6, 3]]);
    assert.equal(engine.matches(tournament).at(-1).winner, 'C / D');
  }
});
