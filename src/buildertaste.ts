import fs from "node:fs";
import { SNAPSHOT_PATH } from "./paths.js";
import { fetchText } from "./http.js";
import { parseBuilderTastePayload } from "./rsc.js";
import { canonicalTitle, isExcludedTitle } from "./normalize.js";
import { metahubPoster, resolveTitle } from "./imdb.js";
import type { AggregatedTitle, BuilderTasteProps, CatalogStatus, MediaType, StremioMeta } from "./types.js";

const SOURCE_URL = "https://buildertaste.raunaqbansal.com/";
const REFRESH_MS = 12 * 60 * 60 * 1000;

interface BuilderState {
  props: BuilderTasteProps;
  titles: AggregatedTitle[];
  movies: StremioMeta[];
  series: StremioMeta[];
  status: CatalogStatus;
}

let state: BuilderState | null = null;
let refreshTimer: NodeJS.Timeout | null = null;
let refreshing: Promise<void> | null = null;

export function loadSnapshot(): BuilderTasteProps {
  return JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf8")) as BuilderTasteProps;
}

export function aggregateTitles(props: BuilderTasteProps): AggregatedTitle[] {
  const posters = props.images?.movies ?? {};
  const groups = new Map<string, AggregatedTitle>();

  for (const row of props.allMovies) {
    if (!row?.title || isExcludedTitle(row.title)) continue;
    const canonical = canonicalTitle(row.title);
    const existing = groups.get(canonical);
    const recommender = { name: row.guest_name, date: row.date, guestId: row.guest_id };
    if (!existing) {
      groups.set(canonical, {
        canonicalTitle: canonical,
        displayTitle: canonical,
        sourceTitles: [row.title],
        builderType: row.type,
        genre: row.genre,
        recommenders: [recommender],
        recommendationCount: 1,
        latestDate: row.date,
        latestGuest: row.guest_name,
        poster: posters[row.title] || posters[canonical],
      });
      continue;
    }
    if (!existing.sourceTitles.includes(row.title)) existing.sourceTitles.push(row.title);
    if (!existing.recommenders.some((item) => item.guestId === row.guest_id && item.date === row.date)) {
      existing.recommenders.push(recommender);
    }
    existing.recommendationCount = new Set(existing.recommenders.map((item) => item.guestId)).size;
    if (row.date > existing.latestDate) {
      existing.latestDate = row.date;
      existing.latestGuest = row.guest_name;
    }
    if (!existing.poster) existing.poster = posters[row.title] || posters[canonical];
    if (existing.builderType === "Documentary" && row.type !== "Documentary") {
      existing.builderType = row.type;
    }
  }

  return [...groups.values()];
}

function formatRecommenders(title: AggregatedTitle): string {
  const names = [...new Set(title.recommenders.map((item) => item.name))];
  if (names.length <= 4) return names.join(", ");
  return `${names.slice(0, 4).join(", ")} +${names.length - 4} more`;
}

function descriptionFor(title: AggregatedTitle, catalog: "all" | "most" | "recent"): string {
  const guests = formatRecommenders(title);
  const count = `${title.recommendationCount} recommendation${title.recommendationCount === 1 ? "" : "s"}`;
  if (catalog === "recent") {
    return `Latest recommendation ${title.latestDate} by ${title.latestGuest}. ${count}. Recommended by ${guests}.`;
  }
  if (catalog === "most") {
    return `${count} from Lenny's Podcast. Recommended by ${guests}. Latest: ${title.latestDate}.`;
  }
  return `Recommended by ${guests}. ${count}. Latest episode ${title.latestDate}.`;
}

async function toMetas(titles: AggregatedTitle[]): Promise<{ movies: StremioMeta[]; series: StremioMeta[]; unresolved: number }> {
  const movies: StremioMeta[] = [];
  const series: StremioMeta[] = [];
  let unresolved = 0;

  for (const title of titles) {
    const resolved = await resolveTitle(title.canonicalTitle, { builderType: title.builderType, pauseMs: 0 });
    if (!resolved) {
      unresolved++;
      continue;
    }
    const meta: StremioMeta = {
      id: resolved.imdbId,
      type: resolved.type,
      name: resolved.name || title.displayTitle,
      poster: title.poster || resolved.poster || metahubPoster(resolved.imdbId),
      posterShape: "poster",
      releaseInfo: resolved.year,
      description: descriptionFor(title, "all"),
      genres: title.genre ? [title.genre] : undefined,
    };
    (resolved.type === "series" ? series : movies).push(meta);
  }

  return { movies, series, unresolved };
}

function sortByCountThenDate(a: AggregatedTitle, b: AggregatedTitle): number {
  return b.recommendationCount - a.recommendationCount || b.latestDate.localeCompare(a.latestDate) || a.displayTitle.localeCompare(b.displayTitle);
}

function sortByDate(a: AggregatedTitle, b: AggregatedTitle): number {
  return b.latestDate.localeCompare(a.latestDate) || b.recommendationCount - a.recommendationCount || a.displayTitle.localeCompare(b.displayTitle);
}

async function buildState(props: BuilderTasteProps, source: CatalogStatus["source"]): Promise<BuilderState> {
  const titles = aggregateTitles(props);
  const resolved = await toMetas(titles);
  const byId = new Map<string, AggregatedTitle>();
  for (const title of titles) {
    const hit = await resolveTitle(title.canonicalTitle, { builderType: title.builderType });
    if (hit) byId.set(hit.imdbId, title);
  }

  const attach = (metas: StremioMeta[], catalog: "all" | "most" | "recent") =>
    metas.map((meta) => {
      const title = byId.get(meta.id);
      return title ? { ...meta, description: descriptionFor(title, catalog) } : meta;
    });

  const movies = attach(resolved.movies, "all");
  const series = attach(resolved.series, "all");
  return {
    props,
    titles,
    movies,
    series,
    status: {
      ok: true,
      source,
      lastSync: new Date().toISOString(),
      movieCount: movies.length,
      seriesCount: series.length,
      unresolved: resolved.unresolved,
    },
  };
}

async function fetchLiveProps(): Promise<BuilderTasteProps> {
  const html = await fetchText(SOURCE_URL, 30000);
  return parseBuilderTastePayload(html);
}

export async function refreshBuilderTaste(forceLive = true): Promise<CatalogStatus> {
  if (refreshing) {
    await refreshing;
    return state!.status;
  }
  refreshing = (async () => {
    try {
      const props = forceLive ? await fetchLiveProps() : loadSnapshot();
      state = await buildState(props, forceLive ? "live" : "snapshot");
    } catch (error) {
      const snapshot = loadSnapshot();
      state = await buildState(snapshot, "snapshot");
      state.status.message = error instanceof Error ? error.message : "Live BuilderTaste fetch failed";
    }
  })();
  try {
    await refreshing;
  } finally {
    refreshing = null;
  }
  return state!.status;
}

export async function ensureBuilderTaste(): Promise<BuilderState> {
  if (!state) await refreshBuilderTaste(true);
  return state!;
}

export function startBuilderRefreshLoop(): void {
  if (refreshTimer) return;
  refreshTimer = setInterval(() => {
    void refreshBuilderTaste(true);
  }, REFRESH_MS);
  refreshTimer.unref?.();
}

export function getBuilderStatus(): CatalogStatus {
  return (
    state?.status ?? {
      ok: false,
      source: "cache",
      lastSync: null,
      movieCount: 0,
      seriesCount: 0,
      unresolved: 0,
      message: "BuilderTaste has not synced yet",
    }
  );
}

function applyCatalogFilters(items: StremioMeta[], extra: Record<string, string>): StremioMeta[] {
  let result = items;
  const search = extra.search?.trim().toLowerCase();
  if (search) {
    result = result.filter(
      (item) =>
        item.name.toLowerCase().includes(search) ||
        (item.description ?? "").toLowerCase().includes(search),
    );
  }
  const skip = Number.parseInt(extra.skip ?? "0", 10);
  if (Number.isFinite(skip) && skip > 0) result = result.slice(skip);
  return result.slice(0, 100);
}

export async function getLennyCatalog(
  type: MediaType,
  id: string,
  extra: Record<string, string>,
): Promise<StremioMeta[]> {
  const current = await ensureBuilderTaste();
  const titles = current.titles;
  const resolvedByCanonical = new Map<string, StremioMeta>();
  for (const meta of [...current.movies, ...current.series]) {
    resolvedByCanonical.set(meta.id, meta);
  }

  const selected: StremioMeta[] = [];
  let ordered = titles;
  let catalog: "all" | "most" | "recent" = "all";
  if (id === "lenny-most-recommended") {
    ordered = [...titles].sort(sortByCountThenDate);
    catalog = "most";
  } else if (id === "lenny-recently-recommended") {
    ordered = [...titles].sort(sortByDate);
    catalog = "recent";
  } else {
    ordered = [...titles].sort(sortByCountThenDate);
  }

  for (const title of ordered) {
    const resolved = await resolveTitle(title.canonicalTitle, { builderType: title.builderType });
    if (!resolved || resolved.type !== type) continue;
    const base = resolvedByCanonical.get(resolved.imdbId);
    if (!base) continue;
    selected.push({ ...base, type, description: descriptionFor(title, catalog) });
  }

  if (id === "lenny-movies" && type !== "movie") return [];
  if (id === "lenny-series" && type !== "series") return [];
  return applyCatalogFilters(selected, extra);
}

export function getPreviewCatalogs(): { movies: StremioMeta[]; series: StremioMeta[] } {
  return { movies: state?.movies ?? [], series: state?.series ?? [] };
}

export interface LennyBrowseItem {
  id: string;
  type: MediaType;
  name: string;
  year?: string;
  poster?: string;
  genres?: string[];
  recommenders: { name: string; date: string }[];
  recommendationCount: number;
  latestDate: string;
  latestGuest: string;
}

export async function getLennyBrowseItems(id: string): Promise<LennyBrowseItem[]> {
  const current = await ensureBuilderTaste();
  const resolvedById = new Map<string, StremioMeta>();
  for (const meta of [...current.movies, ...current.series]) resolvedById.set(meta.id, meta);

  let ordered = [...current.titles].sort(sortByCountThenDate);
  if (id === "lenny-recently-recommended") ordered = [...current.titles].sort(sortByDate);

  const wanted: MediaType | null = id === "lenny-movies" ? "movie" : id === "lenny-series" ? "series" : null;
  const items: LennyBrowseItem[] = [];
  const seen = new Set<string>();

  for (const title of ordered) {
    const resolved = await resolveTitle(title.canonicalTitle, { builderType: title.builderType });
    if (!resolved) continue;
    if (wanted && resolved.type !== wanted) continue;
    const key = `${resolved.type}:${resolved.imdbId}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const base = resolvedById.get(resolved.imdbId);
    const recommenders = [...title.recommenders]
      .sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name))
      .map(({ name, date }) => ({ name, date }));

    items.push({
      id: resolved.imdbId,
      type: resolved.type,
      name: base?.name || resolved.name || title.displayTitle,
      year: base?.releaseInfo || resolved.year,
      poster: base?.poster || title.poster || resolved.poster || metahubPoster(resolved.imdbId),
      genres: title.genre ? [title.genre] : undefined,
      recommenders,
      recommendationCount: title.recommendationCount,
      latestDate: title.latestDate,
      latestGuest: title.latestGuest,
    });
  }

  return items;
}
