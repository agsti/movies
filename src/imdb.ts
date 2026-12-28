import fs from "node:fs";
import path from "node:path";
import { CACHE_DIR, IMDB_MAP_PATH } from "./paths.js";
import { fetchJson, sleep } from "./http.js";
import { foldTitle, localizedSearchQuery } from "./normalize.js";
import { BUILDER_OVERRIDES } from "./overrides.js";
import type { MediaType, ResolvedTitle } from "./types.js";

interface ImdbSuggestion {
  d?: Array<{
    id?: string;
    l?: string;
    q?: string;
    qid?: string;
    y?: number;
    rank?: number;
    i?: { imageUrl?: string };
  }>;
}

interface CinemetaSearch {
  metas?: Array<{
    id?: string;
    imdb_id?: string;
    type?: string;
    name?: string;
    releaseInfo?: string;
    poster?: string;
  }>;
}

interface CinemetaMeta {
  meta?: {
    id?: string;
    imdb_id?: string;
    type?: string;
    name?: string;
    year?: string;
    releaseInfo?: string;
    poster?: string;
  };
}

interface CacheFile {
  entries: Record<string, ResolvedTitle>;
}

const memory = new Map<string, ResolvedTitle>();
let bundled: Record<string, ResolvedTitle> = {};
let diskLoaded = false;
const inflight = new Map<string, Promise<ResolvedTitle | null>>();

const MOVIE_QIDS = new Set(["movie", "tvMovie", "tvSpecial", "short", "video", "tvShort"]);
const SERIES_QIDS = new Set(["tvSeries", "tvMiniSeries"]);

export function cacheKey(title: string, preferred?: MediaType): string {
  return `${preferred ?? "any"}::${foldTitle(title)}`;
}

export function metahubPoster(imdbId: string): string {
  return `https://images.metahub.space/poster/medium/${imdbId}/img`;
}

function cachePath(): string {
  return path.join(CACHE_DIR, "imdb-cache.json");
}

function loadBundled(): void {
  if (Object.keys(bundled).length > 0) return;
  try {
    bundled = JSON.parse(fs.readFileSync(IMDB_MAP_PATH, "utf8")) as Record<string, ResolvedTitle>;
  } catch {
    bundled = {};
  }
}

function loadDisk(): void {
  if (diskLoaded) return;
  diskLoaded = true;
  loadBundled();
  for (const [key, value] of Object.entries(bundled)) {
    memory.set(cacheKey(key, value.type), value);
    memory.set(cacheKey(key), value);
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(cachePath(), "utf8")) as CacheFile;
    for (const [key, value] of Object.entries(parsed.entries ?? {})) {
      memory.set(key, value);
    }
  } catch {
    // Disk cache is optional; published hosts may start empty.
  }
}

function persistDisk(): void {
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    const entries: Record<string, ResolvedTitle> = {};
    for (const [key, value] of memory.entries()) {
      if (value.source !== "bundled") entries[key] = value;
    }
    fs.writeFileSync(cachePath(), JSON.stringify({ entries }, null, 2));
  } catch {
    // Ignore cache write failures on read-only filesystems.
  }
}

function preferredFromBuilderType(builderType?: string): MediaType | undefined {
  if (!builderType) return undefined;
  if (builderType === "Movie") return "movie";
  if (builderType === "TV" || builderType === "Anime") return "series";
  return undefined;
}

function qidToType(qid?: string): MediaType | undefined {
  if (!qid) return undefined;
  if (SERIES_QIDS.has(qid)) return "series";
  if (MOVIE_QIDS.has(qid)) return "movie";
  return undefined;
}

function titleScore(query: string, candidate: string): number {
  const a = foldTitle(query);
  const b = foldTitle(candidate);
  if (a === b) return 100;
  const aTokens = a.split(" ").filter(Boolean);
  const bTokens = b.split(" ").filter(Boolean);
  if (b.startsWith(`${a} `) || a.startsWith(`${b} `)) return 82;
  if (aTokens.length > 0 && aTokens.every((token) => bTokens.includes(token))) return 74;
  const overlap = bTokens.filter((token) => aTokens.includes(token)).length;
  if (overlap === 0) return 0;
  return Math.round((overlap / Math.max(aTokens.length, bTokens.length)) * 60);
}

async function cinemetaMeta(imdbId: string, type: MediaType): Promise<CinemetaMeta["meta"] | null> {
  try {
    const data = await fetchJson<CinemetaMeta>(`https://v3-cinemeta.strem.io/meta/${type}/${imdbId}.json`);
    return data.meta ?? null;
  } catch {
    return null;
  }
}

export async function confirmType(imdbId: string, hinted?: MediaType): Promise<{ type: MediaType; name?: string; year?: string; poster?: string } | null> {
  const order: MediaType[] = hinted ? [hinted, hinted === "movie" ? "series" : "movie"] : ["movie", "series"];
  for (const type of order) {
    const meta = await cinemetaMeta(imdbId, type);
    if (meta?.name) {
      return {
        type,
        name: meta.name,
        year: meta.year || meta.releaseInfo,
        poster: meta.poster || metahubPoster(imdbId),
      };
    }
  }
  return hinted ? { type: hinted, poster: metahubPoster(imdbId) } : null;
}

async function searchImdb(query: string, preferred?: MediaType): Promise<ResolvedTitle | null> {
  const url = `https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(query.toLowerCase())}.json`;
  const data = await fetchJson<ImdbSuggestion>(url);
  const candidates = (data.d ?? [])
    .filter((row) => row.id?.startsWith("tt") && row.l)
    .map((row) => {
      const type = qidToType(row.qid);
      const score =
        titleScore(query, row.l ?? "") +
        (preferred && type === preferred ? 25 : 0) +
        (type ? 5 : -20) +
        Math.max(0, 20 - Math.log10((row.rank ?? 1_000_000) + 1) * 3);
      return { row, type, score };
    })
    .filter((item) => item.type)
    .sort((a, b) => b.score - a.score);

  const best = candidates[0];
  if (!best?.row.id || !best.type) return null;
  if (best.score < 50 && titleScore(query, best.row.l ?? "") < 60) return null;

  const confirmed = await confirmType(best.row.id, preferred ?? best.type);
  const type = confirmed?.type ?? preferred ?? best.type;
  return {
    imdbId: best.row.id,
    type,
    name: confirmed?.name ?? best.row.l ?? query,
    year: confirmed?.year ?? (best.row.y ? String(best.row.y) : undefined),
    poster: confirmed?.poster ?? best.row.i?.imageUrl ?? metahubPoster(best.row.id),
    source: "imdb",
  };
}

async function searchCinemeta(query: string, preferred?: MediaType): Promise<ResolvedTitle | null> {
  const types: MediaType[] = preferred ? [preferred, preferred === "movie" ? "series" : "movie"] : ["movie", "series"];
  let best: { meta: NonNullable<CinemetaSearch["metas"]>[number]; score: number; type: MediaType } | null = null;
  for (const type of types) {
    try {
      const data = await fetchJson<CinemetaSearch>(
        `https://v3-cinemeta.strem.io/catalog/${type}/top/search=${encodeURIComponent(query)}.json`,
      );
      for (const meta of data.metas ?? []) {
        const id = meta.imdb_id || meta.id;
        if (!id?.startsWith("tt") || !meta.name) continue;
        const score = titleScore(query, meta.name) + (preferred === type ? 20 : 0);
        if (!best || score > best.score) best = { meta, score, type };
      }
    } catch {
      // Try the other media type.
    }
  }
  if (!best || best.score < 50) return null;
  const imdbId = (best.meta.imdb_id || best.meta.id)!;
  return {
    imdbId,
    type: best.type,
    name: best.meta.name ?? query,
    year: best.meta.releaseInfo,
    poster: best.meta.poster || metahubPoster(imdbId),
    source: "cinemeta",
  };
}

async function searchTmdb(query: string, preferred?: MediaType): Promise<ResolvedTitle | null> {
  const key = process.env.TMDB_API_KEY;
  if (!key) return null;
  const media = preferred === "series" ? "tv" : "movie";
  const url = `https://api.themoviedb.org/3/search/${media}?api_key=${encodeURIComponent(key)}&query=${encodeURIComponent(query)}`;
  try {
    const data = await fetchJson<{ results?: Array<{ id: number; title?: string; name?: string; release_date?: string; first_air_date?: string }> }>(url);
    const first = data.results?.[0];
    if (!first) return null;
    const ext = await fetchJson<{ imdb_id?: string }>(
      `https://api.themoviedb.org/3/${media}/${first.id}/external_ids?api_key=${encodeURIComponent(key)}`,
    );
    if (!ext.imdb_id) return null;
    const confirmed = await confirmType(ext.imdb_id, preferred);
    return {
      imdbId: ext.imdb_id,
      type: confirmed?.type ?? preferred ?? "movie",
      name: confirmed?.name ?? first.title ?? first.name ?? query,
      year: confirmed?.year ?? (((first.release_date || first.first_air_date || "").slice(0, 4)) || undefined),
      poster: confirmed?.poster ?? metahubPoster(ext.imdb_id),
      source: "tmdb",
    };
  } catch {
    return null;
  }
}

export async function resolveTitle(
  title: string,
  options: { preferredType?: MediaType; builderType?: string; pauseMs?: number } = {},
): Promise<ResolvedTitle | null> {
  loadDisk();
  const preferred = options.preferredType ?? preferredFromBuilderType(options.builderType);
  const override = BUILDER_OVERRIDES[title] ?? BUILDER_OVERRIDES[localizedSearchQuery(title)];
  if (override) {
    const resolved: ResolvedTitle = {
      imdbId: override.imdbId,
      type: override.type,
      name: override.name,
      year: override.year,
      poster: metahubPoster(override.imdbId),
      source: "bundled",
    };
    memory.set(cacheKey(title, preferred), resolved);
    return resolved;
  }

  const keys = [cacheKey(title, preferred), cacheKey(title), cacheKey(localizedSearchQuery(title), preferred)];
  for (const key of keys) {
    const hit = memory.get(key);
    if (hit) return hit;
  }
  const bundledHit = bundled[title] ?? bundled[localizedSearchQuery(title)];
  if (bundledHit) {
    memory.set(cacheKey(title, preferred), bundledHit);
    return bundledHit;
  }

  const inflightKey = cacheKey(title, preferred);
  const existing = inflight.get(inflightKey);
  if (existing) return existing;

  const pending = (async () => {
    if (options.pauseMs) await sleep(options.pauseMs);
    const queries = Array.from(new Set([localizedSearchQuery(title), title].filter(Boolean)));
    for (const query of queries) {
      const imdb = await searchImdb(query, preferred).catch(() => null);
      if (imdb) return imdb;
      const cine = await searchCinemeta(query, preferred).catch(() => null);
      if (cine) return cine;
      const tmdb = await searchTmdb(query, preferred).catch(() => null);
      if (tmdb) return tmdb;
    }
    return null;
  })();

  inflight.set(inflightKey, pending);
  try {
    const resolved = await pending;
    if (resolved) {
      memory.set(inflightKey, resolved);
      memory.set(cacheKey(title), resolved);
      persistDisk();
    }
    return resolved;
  } finally {
    inflight.delete(inflightKey);
  }
}

export function peekResolved(title: string, preferred?: MediaType): ResolvedTitle | null {
  loadDisk();
  return memory.get(cacheKey(title, preferred)) ?? memory.get(cacheKey(title)) ?? bundled[title] ?? null;
}

export function bundledMap(): Record<string, ResolvedTitle> {
  loadBundled();
  return bundled;
}
