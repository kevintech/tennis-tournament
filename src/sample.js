import { matches, updateScore } from "./engine.js";

const base = {
  id: "c62c77f4-75eb-409d-a622-e292882e57a1",
  name: "Cedar Park Open",
  venue: "Cedar Park Tennis Club",
  date: "2026-06-20",
  started: true,
  bestOf: 1,
  advance: 2,
  version: 1,
  groups: [
    {
      name: "Group A",
      players: ["Alex Morgan", "Ethan Brooks", "Liam Carter", "Noah Ellis"],
    },
    {
      name: "Group B",
      players: ["Maya Chen", "Sofia Reyes", "Ava Parker", "Isla Reed"],
    },
    {
      name: "Group C",
      players: ["Leo Bennett", "Owen Hayes", "Sam Rivera", "Max Foster"],
    },
    {
      name: "Group D",
      players: ["Zoe Walker", "Ivy Collins", "Mia Patel", "Ella Lane"],
    },
  ],
  results: {},
};
let seed = base;
for (const [index, match] of matches(base)
  .filter((m) => m.group !== null && m.group !== undefined)
  .entries()) {
  if (index % 6 >= 2) continue;
  seed = updateScore(seed, match.id, [[6, index % 2 ? 4 : 2]]).event;
  seed.results[match.id].at = new Date(
    Date.UTC(2026, 5, 20, 10, index),
  ).toISOString();
}
export const sampleEvent = seed;
