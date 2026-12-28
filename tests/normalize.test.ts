import test from "node:test";
import assert from "node:assert/strict";
import { aggregateTitles, loadSnapshot } from "../src/buildertaste.js";
import { canonicalTitle, cleanTitle, isExcludedTitle } from "../src/normalize.js";

test("strips HTML and stray whitespace from titles", () => {
  assert.equal(cleanTitle("  <b>Pobres criaturas</b>  "), "Pobres criaturas");
  assert.equal(cleanTitle("La casa en flames"), "La casa en flames");
});

test("normalizes known BuilderTaste duplicate spellings", () => {
  assert.equal(canonicalTitle("Dune 2"), "Dune: Part Two");
  assert.equal(canonicalTitle("Dune II"), "Dune: Part Two");
  assert.equal(canonicalTitle("Dune: Part Two"), "Dune: Part Two");
  assert.equal(canonicalTitle("Dune (latest film)"), "Dune");
  assert.equal(canonicalTitle("Breakpoint"), "Break Point");
  assert.equal(canonicalTitle("Drive to Survive"), "Formula 1: Drive to Survive");
  assert.equal(canonicalTitle("Formula One"), "Formula 1: Drive to Survive");
  assert.equal(canonicalTitle("The Formula 1 movie"), "F1");
  assert.equal(canonicalTitle("The Office (US)"), "The Office");
  assert.equal(canonicalTitle("Yellowstone (and Taylor Sheridan universe)"), "Yellowstone");
});

test("excludes generic and non-film BuilderTaste entries", () => {
  for (const title of [
    "K-dramas (Korean dramas)",
    "Adam Curtis documentaries",
    "Expedition 33",
    "Kurzgesagt",
    "Dreaming Spanish (YouTube channel)",
    "YouTube (AI learning, e.g. Andrej Karpathy seminars)",
  ]) {
    assert.equal(isExcludedTitle(title), true, title);
  }
  assert.equal(isExcludedTitle("Severance"), false);
});

test("aggregates snapshot titles after dedupe and exclusion", () => {
  const titles = aggregateTitles(loadSnapshot());
  const names = titles.map((title) => title.canonicalTitle);
  assert.ok(titles.length < 223);
  assert.ok(titles.length > 180);
  assert.equal(names.includes("Dune 2"), false);
  assert.equal(names.includes("Dune: Part Two"), true);
  assert.equal(names.includes("Expedition 33"), false);
  const duneTwo = titles.find((title) => title.canonicalTitle === "Dune: Part Two");
  assert.ok(duneTwo);
  assert.ok(duneTwo!.recommendationCount >= 4);
  const severance = titles.find((title) => title.canonicalTitle === "Severance");
  assert.equal(severance?.recommendationCount, 9);
});
