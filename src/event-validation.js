import { formatOf } from "./sports.js";
import { matches, validateScore, validateSetup } from "./engine.js";

const isObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const hasOnly = (object, keys) =>
  isObject(object) && Object.keys(object).every((key) => keys.includes(key));
const isName = (value) => typeof value === "string" && value.trim().length > 0;

export function validateEvent(event) {
  if (
    !hasOnly(event, [
      "id",
      "name",
      "venue",
      "date",
      "started",
      "version",
      "sport",
      "discipline",
      "pointsToWin",
      "bestOf",
      "advance",
      "groups",
      "results",
    ]) ||
    !isName(event.name) ||
    typeof event.started !== "boolean" ||
    !Number.isSafeInteger(event.version) ||
    event.version < 0 ||
    ![1, 3].includes(event.bestOf) ||
    !Number.isSafeInteger(event.advance) ||
    event.advance < 1 ||
    !isObject(event.results) ||
    !Array.isArray(event.groups) ||
    typeof event.venue !== "string" ||
    typeof event.date !== "string"
  ) {
    throw new Error("Invalid tournament details.");
  }
  const { doubles } = formatOf(event);
  let players = 0;
  for (const group of event.groups) {
    if (
      !hasOnly(group, ["name", "players"]) ||
      !isName(group.name) ||
      !Array.isArray(group.players) ||
      !group.players.every(isName)
    ) {
      throw new Error("Each group needs a name and a list of entries.");
    }
    players += group.players.length;
  }
  if (players > 128)
    throw new Error(doubles ? "A tournament supports up to 128 teams." : "A tournament supports up to 128 players.");
  const scores = Object.entries(event.results);
  if (!event.started) {
    if (scores.length) throw new Error("Start play before recording results.");
    return;
  }
  validateSetup(event);
  for (const [, score] of scores) {
    if (
      !hasOnly(score, ["a", "b", "sets", "at"]) ||
      !isName(score.a) ||
      !isName(score.b) ||
      typeof score.at !== "string" ||
      !Number.isFinite(Date.parse(score.at))
    ) {
      throw new Error("Invalid match result.");
    }
    validateScore(score.sets, event.bestOf, event);
  }
  const draw = new Map(matches(event).map((match) => [match.id, match]));
  for (const [id, score] of scores) {
    const match = draw.get(id);
    if (!match || match.a !== score.a || match.b !== score.b) {
      throw new Error("A saved result must match the entries in the draw.");
    }
  }
}
