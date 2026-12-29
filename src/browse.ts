import { fetchJson } from "./http.js";
import { getLennyBrowseItems } from "./buildertaste.js";
import { getNotionBrowseItems, normalizeNotionGenre } from "./notion.js";
import type { MediaType } from "./types.js";

export const BROWSE_CATALOGS = [
  "lenny-movies",
  "lenny-series",
  "lenny-most-recommended",
  "lenny-recently-recommended",
  "notion-movies",
  "notion-series",
] as const;

export type BrowseCatalogId = (typeof BROWSE_CATALOGS)[number];

export interface BrowseItem {
  id: string;
  type: MediaType;
  name: string;
  year?: string;
  poster?: string;
  genres?: string[];
  source: "lenny" | "notion";
  recommenders?: { name: string; date: string }[];
  recommendationCount?: number;
  latestDate?: string;
  latestGuest?: string;
  recommendedBy?: string;
  review?: string;
  watched?: boolean;
  author?: string;
}

interface CinemetaMeta {
  description?: string;
  genres?: string[];
  genre?: string[];
  imdbRating?: string;
  runtime?: string;
}

interface CinemetaResponse {
  meta?: CinemetaMeta;
}

const CINEMETA_TTL_MS = 24 * 60 * 60 * 1000;
const cinemetaCache = new Map<string, { at: number; meta: CinemetaMeta | null }>();

export function isBrowseCatalog(id: string): id is BrowseCatalogId {
  return (BROWSE_CATALOGS as readonly string[]).includes(id);
}

export function isMediaType(value: string): value is MediaType {
  return value === "movie" || value === "series";
}

function isNotionCatalog(id: BrowseCatalogId): boolean {
  return id === "notion-movies" || id === "notion-series";
}

export async function getBrowseCatalog(
  id: BrowseCatalogId,
  genre?: string,
): Promise<{ catalog: BrowseCatalogId; genre?: string; items: BrowseItem[] }> {
  if (isNotionCatalog(id)) {
    const type: MediaType = id === "notion-series" ? "series" : "movie";
    const normalized = normalizeNotionGenre(genre);
    const items = (await getNotionBrowseItems(type, normalized)).map((item) => ({
      ...item,
      source: "notion" as const,
    }));
    return { catalog: id, genre: normalized, items };
  }

  const items = (await getLennyBrowseItems(id)).map((item) => ({
    ...item,
    source: "lenny" as const,
  }));
  return { catalog: id, items };
}

async function fetchCinemeta(type: MediaType, imdbId: string): Promise<CinemetaMeta | null> {
  const key = `${type}:${imdbId}`;
  const cached = cinemetaCache.get(key);
  if (cached && Date.now() - cached.at < CINEMETA_TTL_MS) return cached.meta;

  try {
    const data = await fetchJson<CinemetaResponse>(
      `https://v3-cinemeta.strem.io/meta/${type}/${imdbId}.json`,
      8000,
    );
    const meta = data.meta ?? null;
    cinemetaCache.set(key, { at: Date.now(), meta });
    return meta;
  } catch {
    cinemetaCache.set(key, { at: Date.now(), meta: null });
    return null;
  }
}

function cinemetaGenres(meta: CinemetaMeta | null): string[] {
  if (!meta) return [];
  if (Array.isArray(meta.genres) && meta.genres.length > 0) return meta.genres;
  if (Array.isArray(meta.genre) && meta.genre.length > 0) return meta.genre;
  return [];
}

export async function getBrowseDetail(
  catalog: BrowseCatalogId,
  type: MediaType,
  id: string,
): Promise<{
  item: BrowseItem;
  overview: string | null;
  genres: string[];
  imdbUrl: string;
  stremioUrl: string;
  imdbRating?: string;
  runtime?: string;
} | null> {
  const list = await getBrowseCatalog(catalog, isNotionCatalog(catalog) ? "All" : undefined);
  const item = list.items.find((entry) => entry.id === id && entry.type === type);
  if (!item) return null;

  const meta = await fetchCinemeta(type, id);
  const genres = cinemetaGenres(meta);
  return {
    item,
    overview: meta?.description?.trim() || null,
    genres: genres.length > 0 ? genres : item.genres ?? [],
    imdbUrl: `https://www.imdb.com/title/${id}/`,
    stremioUrl: `stremio:///detail/${type}/${id}`,
    imdbRating: meta?.imdbRating,
    runtime: meta?.runtime,
  };
}
