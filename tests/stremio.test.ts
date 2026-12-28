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

test("serves a Stremio manifest with CORS", async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/manifest.json`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("access-control-allow-origin"), "*");
    const manifest = await response.json();
    assert.equal(manifest.id, "com.tastecatalogs.stremio");
    assert.deepEqual(manifest.types, ["movie", "series"]);
    const names = manifest.catalogs.map((catalog: { name: string }) => catalog.name);
    assert.ok(names.includes("Lenny's Podcast — Movies"));
    assert.ok(names.includes("Lenny's Podcast — TV Shows"));
    assert.ok(names.includes("My Notion — Movies"));
    const notion = manifest.catalogs.find((catalog: { id: string }) => catalog.id === "notion-movies");
    assert.deepEqual(notion.extra[0].options, ["Unwatched", "All", "Watched"]);
  });
});

test("Lenny catalogs return IMDb ids and support search extras", async () => {
  await refreshBuilderTaste(false);
  await withServer(async (base) => {
    const movies = await fetch(`${base}/catalog/movie/lenny-movies.json`);
    assert.equal(movies.headers.get("access-control-allow-origin"), "*");
    const movieBody = await movies.json();
    assert.ok(movieBody.metas.length > 20);
    assert.ok(movieBody.metas.every((meta: { id: string; type: string }) => meta.id.startsWith("tt") && meta.type === "movie"));

    const series = await fetch(`${base}/catalog/series/lenny-series.json`);
    const seriesBody = await series.json();
    assert.ok(seriesBody.metas.some((meta: { name: string }) => meta.name === "Severance"));

    const search = await fetch(`${base}/catalog/series/lenny-series/search=severance.json`);
    const searchBody = await search.json();
    assert.equal(searchBody.metas.length, 1);
    assert.equal(searchBody.metas[0].id, "tt11280740");

    const skipped = await fetch(`${base}/catalog/movie/lenny-most-recommended/skip=1.json`);
    const skippedBody = await skipped.json();
    const first = await fetch(`${base}/catalog/movie/lenny-most-recommended.json`);
    const firstBody = await first.json();
    assert.equal(skippedBody.metas[0].id, firstBody.metas[1].id);
  });
});

test("Notion catalogs stay empty without NOTION_TOKEN", async () => {
  const previous = process.env.NOTION_TOKEN;
  delete process.env.NOTION_TOKEN;
  try {
    await withServer(async (base) => {
      const response = await fetch(`${base}/catalog/movie/notion-movies.json`);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("access-control-allow-origin"), "*");
      const body = await response.json();
      assert.deepEqual(body.metas, []);
    });
  } finally {
    if (previous) process.env.NOTION_TOKEN = previous;
  }
});

test("exposes PUBLIC_URL for the landing page and install links", async () => {
  const previous = process.env.PUBLIC_URL;
  process.env.PUBLIC_URL = "https://movies.vps.agustibau.com/";
  try {
    await withServer(async (base) => {
      const response = await fetch(`${base}/api/config`);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("access-control-allow-origin"), "*");
      const body = await response.json();
      assert.equal(body.publicUrl, "https://movies.vps.agustibau.com");
      assert.equal(body.manifestUrl, "https://movies.vps.agustibau.com/manifest.json");
      assert.equal(body.installUrl, "stremio://movies.vps.agustibau.com/manifest.json");
    });
  } finally {
    if (previous === undefined) delete process.env.PUBLIC_URL;
    else process.env.PUBLIC_URL = previous;
  }
});

test("healthz reports both sources", async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/healthz`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.ok(body.builderTaste);
    assert.ok(body.notion);
  });
});
