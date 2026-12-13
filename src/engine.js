import { formatOf } from './sports.js';

export function validateSetup(event) {
  const { doubles, pickleball } = formatOf(event);
  if (!event.name?.trim()) throw new Error('Enter a tournament name.');
  if (![1, 3].includes(event.bestOf)) {
    throw new Error(pickleball ? 'Choose one game or best of three games.' : 'Choose one set or best of three sets.');
  }
  if (!event.groups?.length) throw new Error('Add at least one group.');
  if (!Number.isInteger(event.advance) || event.advance < 1) {
    throw new Error('Choose a whole number of qualifiers per group.');
  }
  const entrant = doubles ? 'team' : 'player';
  const names = new Set();
  for (const [index, group] of event.groups.entries()) {
    const label = group.name || `Group ${index + 1}`;
    if (group.players.length < 2) throw new Error(`${label} needs at least two ${entrant}s.`);
    if (event.advance > group.players.length) {
      throw new Error(`${label} has fewer ${entrant}s than qualifying places.`);
    }
    for (const player of group.players) {
      const name = player.trim().toLowerCase();
      if (!name) throw new Error(`Enter a name for every ${entrant} in ${label}.`);
      if (names.has(name)) throw new Error(`Each ${entrant} needs a unique name. Check “${player.trim()}”.`);
      names.add(name);
    }
  }
  if (event.advance * event.groups.length < 2) throw new Error(`At least two ${entrant}s must qualify.`);
}

function match(event, id, a, b, group, round) {
  const result = event.results?.[id];
  let sets = [];
  if (result && a && b) {
    if (result.a === a && result.b === b) sets = result.sets;
    if (result.a === b && result.b === a) sets = result.sets.map(([left, right]) => [right, left]);
  }
  let winner = null;
  if (sets.length) {
    const wonByA = sets.filter(([left, right]) => left > right).length;
    winner = wonByA > sets.length / 2 ? a : b;
  }
  return { id, a, b, group, round, sets, winner };
}

function groupMatches(event, index) {
  const { name, players } = event.groups[index];
  const pairings = [];
  for (let a = 0; a < players.length; a++) {
    for (let b = a + 1; b < players.length; b++) {
      pairings.push(match(event, `g-${index}-${a}-${b}`, players[a], players[b], index, name));
    }
  }
  return pairings;
}

const roundNames = { 2: 'Final', 4: 'Semifinals', 8: 'Quarterfinals' };

export function matches(event) {
  const all = event.groups.flatMap((_, index) => groupMatches(event, index));
  const count = event.groups.length * event.advance;
  if (!Number.isInteger(event.advance) || count < 2 || event.groups.some(g => g.players.length < event.advance)) return all;
  const ranked = [];
  if (event.started && all.length && all.every(m => m.winner)) {
    const tables = event.groups.map((_, index) => standings(event, index));
    for (let place = 0; place < event.advance; place++) {
      for (const table of tables) ranked.push(table[place].name);
    }
  }
  // Mirror each half draw when doubling its size so the highest seeds get the byes.
  let seedOrder = [1, 2];
  while (seedOrder.length < count) {
    const size = seedOrder.length * 2;
    seedOrder = seedOrder.flatMap(seed => [seed, size + 1 - seed]);
  }
  let players = seedOrder.map(seed => ranked[seed - 1] ?? null);
  for (let round = 0; players.length >= 2; round++) {
    const label = roundNames[players.length] || `Round of ${players.length}`;
    const winners = [];
    for (let i = 0; i < players.length; i += 2) {
      const [a, b] = [players[i], players[i + 1]];
      const pairing = match(event, `k-${round}-${i / 2}`, a, b, null, label);
      if (round === 0 && a && !b) pairing.winner = a;
      all.push(pairing);
      winners.push(pairing.winner);
    }
    players = winners;
  }
  return all;
}

// In pickleball the same score pairs represent points per game, so setDiff
// counts games and gameDiff counts points. The ranking order stays the same.
export function standings(event, index) {
  const rows = new Map(event.groups[index].players.map(name => [
    name, { name, wins: 0, losses: 0, setDiff: 0, gameDiff: 0 }
  ]));
  for (const { a, b, sets, winner } of groupMatches(event, index)) {
    if (!winner) continue;
    rows.get(winner).wins++;
    rows.get(winner === a ? b : a).losses++;
    for (const [left, right] of sets) {
      const setDiff = left > right ? 1 : -1;
      rows.get(a).setDiff += setDiff;
      rows.get(b).setDiff -= setDiff;
      rows.get(a).gameDiff += left - right;
      rows.get(b).gameDiff += right - left;
    }
  }
  // Map insertion order and stable sort preserve roster order for an exact tie.
  return [...rows.values()].sort((a, b) =>
    b.wins - a.wins || b.setDiff - a.setDiff || b.gameDiff - a.gameDiff
  );
}

export function validateScore(sets, bestOf, format = {}) {
  const { pickleball, pointsToWin } = formatOf(format);
  const target = bestOf === 3 ? 2 : 1;
  const unit = pickleball ? 'game' : 'set';
  if (!Array.isArray(sets) || !sets.length) throw new Error(`Enter the completed ${unit} scores.`);
  const wins = [0, 0];
  for (const pair of sets) {
    if (wins.includes(target)) throw new Error(`Remove any ${unit}s entered after the match was won.`);
    if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(Number.isSafeInteger)) {
      throw new Error(pickleball ? 'Enter two whole point scores for each game.' : 'Enter two whole game scores for each set.');
    }
    const high = Math.max(...pair);
    const low = Math.min(...pair);
    if (pickleball) {
      // The game ends at the first two-point lead at or above the target.
      if (low < 0 || high !== Math.max(pointsToWin, low + 2)) {
        throw new Error(`Play to ${pointsToWin} points, win by two.`);
      }
    } else if (!((high === 6 && low >= 0 && low <= 4) || (high === 7 && (low === 5 || low === 6)))) {
      throw new Error('A set must end 6–0 through 6–4, 7–5 or 7–6.');
    }
    wins[pair[0] > pair[1] ? 0 : 1]++;
  }
  if (!wins.includes(target)) {
    const required = target === 1 ? `one ${unit}` : `two ${unit}s`;
    throw new Error(`Win ${required} to finish the match.`);
  }
}

export function updateScore(event, id, sets) {
  if (!event.started) throw new Error('Start the tournament before recording a score.');
  const pairing = matches(event).find(m => m.id === id);
  if (!pairing?.a || !pairing.b) throw new Error('This match needs two confirmed opponents.');
  validateScore(sets, event.bestOf, event);
  const result = { a: pairing.a, b: pairing.b, sets: sets.map(pair => [...pair]), at: new Date().toISOString() };
  const updated = { ...event, results: { ...event.results, [id]: result } };
  const cleared = [];
  for (const match of matches(updated)) {
    const saved = updated.results[match.id];
    if (!saved || (saved.a === match.a && saved.b === match.b)) continue;
    if (match.sets.length) {
      updated.results[match.id] = { ...saved, a: match.a, b: match.b, sets: match.sets };
    } else {
      delete updated.results[match.id];
      cleared.push(match.id);
    }
  }
  return { event: updated, cleared };
}
