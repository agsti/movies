import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { extractFlightPayload, parseBuilderTastePayload } from "../src/rsc.js";
import { SNAPSHOT_PATH } from "../src/paths.js";
import type { BuilderTasteProps } from "../src/types.js";

function wrapFlight(props: BuilderTasteProps): string {
  const flight = `1:["$","div",null,${JSON.stringify(props)}]`;
  const payload = JSON.stringify([1, flight]);
  return `<html><script>self.__next_f.push(${payload})</script></html>`;
}

test("extracts Next.js RSC flight chunks from HTML", () => {
  const html = `<script>self.__next_f.push([1,"hello "])</script><script>self.__next_f.push([1,"world"])</script>`;
  assert.equal(extractFlightPayload(html), "hello world");
});

test("parses allMovies from a wrapped snapshot payload", () => {
  const snapshot = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf8")) as BuilderTasteProps;
  const parsed = parseBuilderTastePayload(wrapFlight(snapshot));
  assert.equal(parsed.allMovies.length, snapshot.allMovies.length);
  assert.ok(parsed.allMovies.length >= 300);
  assert.equal(new Set(parsed.allMovies.map((row) => row.title)).size, 223);
  assert.ok(parsed.images?.movies?.Severance || parsed.images?.movies?.["1883"]);
});

test("rejects payloads with implausible counts", () => {
  const tiny = wrapFlight({
    allMovies: [
      {
        guest_id: "a",
        guest_name: "A",
        date: "2024-01-01",
        title: "Severance",
        type: "TV",
      },
    ],
  });
  assert.throws(() => parseBuilderTastePayload(tiny), /Unexpected allMovies count/);
});
