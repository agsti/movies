import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/server.js";
import { refreshBuilderTaste } from "../src/buildertaste.js";
import type { AddressInfo } from "node:net";

async function withServer(run: (base: string) => Promise<void>) {
  const app = createApp();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
}

test("landing page serves the browse UI and keeps the Stremio install action", async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/`);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /Install in Stremio/);
    assert.match(html, /id="search"/);
    assert.match(html, /id="tabs"/);
    assert.match(html, /tabs-wrap/);
    assert.match(html, /data-genre="Unwatched"/);
    assert.match(html, /Open in Stremio/);
  });
});

test("browse endpoint returns Lenny lists with recommenders and episode dates", async () => {
  await refreshBuilderTaste(false);
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/browse/lenny-movies`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("access-control-allow-origin"), "*");
    const body = await response.json();
    assert.equal(body.catalog, "lenny-movies");
    assert.ok(body.items.length > 20);
    assert.ok(body.items.every((item: { id: string; type: string; source: string }) => item.id.startsWith("tt") && item.type === "movie" && item.source === "lenny"));
    const sample = body.items.find((item: { recommenders?: unknown[] }) => (item.recommenders?.length ?? 0) > 0);
    assert.ok(sample);
    assert.ok(sample.recommenders[0].name);
    assert.ok(sample.recommenders[0].date);
    assert.ok(sample.latestDate);

    const mixed = await fetch(`${base}/api/browse/lenny-most-recommended`);
    const mixedBody = await mixed.json();
    assert.ok(mixedBody.items.some((item: { type: string }) => item.type === "movie"));
    assert.ok(mixedBody.items.some((item: { type: string }) => item.type === "series"));
  });
});

test("browse detail includes overview, recommenders, IMDb, and Stremio links", async () => {
  await refreshBuilderTaste(false);
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/browse/lenny-series/series/tt11280740`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.item.id, "tt11280740");
    assert.equal(body.item.name, "Severance");
    assert.equal(body.item.source, "lenny");
    assert.ok(body.item.recommenders.length > 0);
    assert.ok(body.item.latestDate);
    assert.equal(body.imdbUrl, "https://www.imdb.com/title/tt11280740/");
    assert.equal(body.stremioUrl, "stremio:///detail/series/tt11280740");
    assert.ok(Array.isArray(body.genres));
    if (body.overview) assert.equal(typeof body.overview, "string");
  });
});

test("Notion browse stays empty without NOTION_TOKEN and defaults to Unwatched", async () => {
  const previous = process.env.NOTION_TOKEN;
  delete process.env.NOTION_TOKEN;
  try {
    await withServer(async (base) => {
      const response = await fetch(`${base}/api/browse/notion-movies`);
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.equal(body.catalog, "notion-movies");
      assert.equal(body.genre, "Unwatched");
      assert.deepEqual(body.items, []);

      const all = await fetch(`${base}/api/browse/notion-movies?genre=All`);
      const allBody = await all.json();
      assert.equal(allBody.genre, "All");
      assert.deepEqual(allBody.items, []);
    });
  } finally {
    if (previous) process.env.NOTION_TOKEN = previous;
  }
});

test("unknown browse catalogs and missing titles return 404", async () => {
  await refreshBuilderTaste(false);
  await withServer(async (base) => {
    const unknown = await fetch(`${base}/api/browse/not-a-catalog`);
    assert.equal(unknown.status, 404);

    const missing = await fetch(`${base}/api/browse/lenny-movies/movie/tt00000000`);
    assert.equal(missing.status, 404);
  });
});
