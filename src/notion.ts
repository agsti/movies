import { postJson } from "./http.js";
import { cleanTitle } from "./normalize.js";
import { metahubPoster, resolveTitle } from "./imdb.js";
import type { CatalogStatus, MediaType, NotionItem, StremioMeta } from "./types.js";

const NOTION_VERSION = "2022-06-28";
const DEFAULT_DATABASE_ID = "4a1af764-c6a9-49cd-9d4e-d15952272664";
const TTL_MS = 5 * 60 * 1000;

interface NotionPage {
  id: string;
  created_time?: string;
  properties?: Record<string, NotionProperty>;
}

interface NotionProperty {
  type?: string;
  title?: Array<{ plain_text?: string }>;
  rich_text?: Array<{ plain_text?: string }>;
  checkbox?: boolean;
  select?: { name?: string } | null;
  created_time?: string;
}

interface QueryResponse {
  results?: NotionPage[];
  has_more?: boolean;
  next_cursor?: string | null;
}

interface NotionState {
  items: NotionItem[];
  movies: StremioMeta[];
  series: StremioMeta[];
  fetchedAt: number;
  status: CatalogStatus;
}

let state: NotionState | null = null;
let inflight: Promise<NotionState> | null = null;

export function notionDatabaseId(): string {
  return process.env.NOTION_DATABASE_ID || DEFAULT_DATABASE_ID;
}

export function notionConfigured(): boolean {
  return Boolean(process.env.NOTION_TOKEN);
}

function propertyByNames(properties: Record<string, NotionProperty>, names: string[]): NotionProperty | undefined {
  for (const name of names) {
    if (properties[name]) return properties[name];
  }
  const wanted = new Set(names.map((name) => name.trim().toLowerCase()));
  for (const [key, value] of Object.entries(properties)) {
    if (wanted.has(key.trim().toLowerCase())) return value;
  }
  return undefined;
}

function plainText(property?: NotionProperty): string {
  if (!property) return "";
  const chunks = property.title ?? property.rich_text ?? [];
  return chunks.map((chunk) => chunk.plain_text ?? "").join("");
}

export function mapNotionPage(page: NotionPage): NotionItem | null {
  const properties = page.properties ?? {};
  const titleProp =
    propertyByNames(properties, ["title", "Title", "Name"]) ??
    Object.values(properties).find((property) => property.type === "title");
  const rawTitle = plainText(titleProp);
  const title = cleanTitle(rawTitle);
  if (!title) return null;

  const serie = propertyByNames(properties, ["Serie", "serie"]);
  const watched = propertyByNames(properties, [" watched", "watched", "Watched"]);
  const recommended = propertyByNames(properties, ["Recomended by", "Recommended by", "recommended by"]);
  const review = propertyByNames(properties, ["Review", "review"]);
  const author = propertyByNames(properties, ["Author", "author"]);
  const created = propertyByNames(properties, ["Created date", "Created Date"]);

  return {
    pageId: page.id,
    title: rawTitle,
    cleanTitle: title,
    isSeries: Boolean(serie?.checkbox),
    watched: Boolean(watched?.checkbox),
    recommendedBy: cleanTitle(plainText(recommended)) || undefined,
    review: review?.select?.name || undefined,
    author: cleanTitle(plainText(author)) || undefined,
    createdAt: created?.created_time || page.created_time || new Date(0).toISOString(),
  };
}

async function queryAllPages(token: string): Promise<NotionPage[]> {
  const pages: NotionPage[] = [];
  let cursor: string | undefined;
  do {
    const body: Record<string, unknown> = {
      page_size: 100,
      sorts: [{ timestamp: "created_time", direction: "descending" }],
    };
    if (cursor) body.start_cursor = cursor;
    const data = await postJson<QueryResponse>(
      `https://api.notion.com/v1/databases/${notionDatabaseId()}/query`,
      body,
      {
        Authorization: `Bearer ${token}`,
        "Notion-Version": NOTION_VERSION,
      },
    );
    pages.push(...(data.results ?? []));
    cursor = data.has_more ? data.next_cursor ?? undefined : undefined;
  } while (cursor);
  return pages;
}

function describe(item: NotionItem): string {
  const parts = [
    item.watched ? "Watched" : "Unwatched",
    item.recommendedBy ? `Recommended by ${item.recommendedBy}` : null,
    item.review ? `Review ${item.review}` : null,
    item.author ? `Author ${item.author}` : null,
    `Added ${item.createdAt.slice(0, 10)}`,
  ].filter(Boolean);
  return parts.join(" · ");
}

async function toMetas(items: NotionItem[]): Promise<{ movies: StremioMeta[]; series: StremioMeta[]; unresolved: number }> {
  const movies: StremioMeta[] = [];
  const series: StremioMeta[] = [];
  let unresolved = 0;
  for (const item of items) {
    const preferred: MediaType = item.isSeries ? "series" : "movie";
    const resolved = await resolveTitle(item.cleanTitle, { preferredType: preferred, pauseMs: 40 });
    if (!resolved) {
      unresolved++;
      continue;
    }
    const meta: StremioMeta = {
      id: resolved.imdbId,
      type: preferred,
      name: resolved.name || item.cleanTitle,
      poster: resolved.poster || metahubPoster(resolved.imdbId),
      posterShape: "poster",
      releaseInfo: resolved.year,
      description: describe(item),
    };
    (preferred === "series" ? series : movies).push(meta);
  }
  return { movies, series, unresolved };
}

async function loadNotion(force = false): Promise<NotionState> {
  if (!notionConfigured()) {
    const empty: NotionState = {
      items: [],
      movies: [],
      series: [],
      fetchedAt: Date.now(),
      status: {
        ok: true,
        source: "unconfigured",
        lastSync: null,
        movieCount: 0,
        seriesCount: 0,
        unresolved: 0,
        message: "NOTION_TOKEN is not set. Lenny's Podcast catalogs still work.",
      },
    };
    state = empty;
    return empty;
  }

  if (!force && state && Date.now() - state.fetchedAt < TTL_MS) return state;
  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const pages = await queryAllPages(process.env.NOTION_TOKEN!);
      const items = pages.map(mapNotionPage).filter((item): item is NotionItem => Boolean(item));
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const metas = await toMetas(items);
      const next: NotionState = {
        items,
        movies: metas.movies,
        series: metas.series,
        fetchedAt: Date.now(),
        status: {
          ok: true,
          source: "live",
          lastSync: new Date().toISOString(),
          movieCount: metas.movies.length,
          seriesCount: metas.series.length,
          unresolved: metas.unresolved,
        },
      };
      state = next;
      return next;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Notion query failed";
      if (state) {
        state.status = { ...state.status, ok: false, source: "error", message };
        return state;
      }
      const failed: NotionState = {
        items: [],
        movies: [],
        series: [],
        fetchedAt: Date.now(),
        status: {
          ok: false,
          source: "error",
          lastSync: null,
          movieCount: 0,
          seriesCount: 0,
          unresolved: 0,
          message,
        },
      };
      state = failed;
      return failed;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

export async function refreshNotion(): Promise<CatalogStatus> {
  const next = await loadNotion(true);
  return next.status;
}

export function getNotionStatus(): CatalogStatus {
  return (
    state?.status ?? {
      ok: !notionConfigured(),
      source: notionConfigured() ? "cache" : "unconfigured",
      lastSync: null,
      movieCount: 0,
      seriesCount: 0,
      unresolved: 0,
      message: notionConfigured() ? "Notion has not synced yet" : "NOTION_TOKEN is not set",
    }
  );
}

function filterWatched(items: NotionItem[], genre?: string): NotionItem[] {
  const value = (genre ?? "Unwatched").trim().toLowerCase();
  if (value === "all") return items;
  if (value === "watched") return items.filter((item) => item.watched);
  return items.filter((item) => !item.watched);
}

export async function getNotionCatalog(
  type: MediaType,
  extra: Record<string, string>,
): Promise<StremioMeta[]> {
  const current = await loadNotion(false);
  const wantedSeries = type === "series";
  let items = current.items.filter((item) => item.isSeries === wantedSeries);
  items = filterWatched(items, extra.genre);
  items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const search = extra.search?.trim().toLowerCase();
  if (search) {
    items = items.filter(
      (item) =>
        item.cleanTitle.toLowerCase().includes(search) ||
        (item.recommendedBy ?? "").toLowerCase().includes(search),
    );
  }

  const metas: StremioMeta[] = [];
  for (const item of items) {
    const resolved = await resolveTitle(item.cleanTitle, { preferredType: type });
    if (!resolved) continue;
    metas.push({
      id: resolved.imdbId,
      type,
      name: resolved.name || item.cleanTitle,
      poster: resolved.poster || metahubPoster(resolved.imdbId),
      posterShape: "poster",
      releaseInfo: resolved.year,
      description: describe(item),
    });
  }

  const skip = Number.parseInt(extra.skip ?? "0", 10);
  const sliced = Number.isFinite(skip) && skip > 0 ? metas.slice(skip) : metas;
  return sliced.slice(0, 100);
}

export function getNotionPreview(): { movies: StremioMeta[]; series: StremioMeta[] } {
  return { movies: state?.movies ?? [], series: state?.series ?? [] };
}

export interface NotionBrowseItem {
  id: string;
  type: MediaType;
  name: string;
  year?: string;
  poster?: string;
  recommendedBy?: string;
  review?: string;
  watched: boolean;
  author?: string;
  createdAt: string;
}

export function normalizeNotionGenre(genre?: string): "Unwatched" | "All" | "Watched" {
  const value = (genre ?? "Unwatched").trim().toLowerCase();
  if (value === "all") return "All";
  if (value === "watched") return "Watched";
  return "Unwatched";
}

export async function getNotionBrowseItems(
  type: MediaType,
  genre?: string,
): Promise<NotionBrowseItem[]> {
  const current = await loadNotion(false);
  const wantedSeries = type === "series";
  let items = current.items.filter((item) => item.isSeries === wantedSeries);
  items = filterWatched(items, normalizeNotionGenre(genre));
  items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const browse: NotionBrowseItem[] = [];
  for (const item of items) {
    const resolved = await resolveTitle(item.cleanTitle, { preferredType: type });
    if (!resolved) continue;
    browse.push({
      id: resolved.imdbId,
      type,
      name: resolved.name || item.cleanTitle,
      year: resolved.year,
      poster: resolved.poster || metahubPoster(resolved.imdbId),
      recommendedBy: item.recommendedBy,
      review: item.review,
      watched: item.watched,
      author: item.author,
      createdAt: item.createdAt,
    });
  }
  return browse;
}
