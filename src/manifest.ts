export const ADDON_ID = "com.tastecatalogs.stremio";

export function buildManifest() {
  const catalogExtras = [{ name: "search" }, { name: "skip" }];
  const notionExtras = [
    { name: "genre", options: ["Unwatched", "All", "Watched"], isRequired: false },
    { name: "search" },
    { name: "skip" },
  ];

  return {
    id: ADDON_ID,
    version: "1.0.0",
    name: "Taste Catalogs",
    description:
      "Movie and TV catalogs from Lenny's Podcast lightning rounds (BuilderTaste) and a personal Notion Movies database.",
    logo: "https://images.metahub.space/poster/medium/tt11280740/img",
    resources: ["catalog"],
    types: ["movie", "series"],
    idPrefixes: ["tt"],
    catalogs: [
      {
        type: "movie",
        id: "lenny-movies",
        name: "Lenny's Podcast — Movies",
        extra: catalogExtras,
      },
      {
        type: "series",
        id: "lenny-series",
        name: "Lenny's Podcast — TV Shows",
        extra: catalogExtras,
      },
      {
        type: "movie",
        id: "lenny-most-recommended",
        name: "Lenny's Podcast — Most Recommended",
        extra: catalogExtras,
      },
      {
        type: "series",
        id: "lenny-most-recommended",
        name: "Lenny's Podcast — Most Recommended",
        extra: catalogExtras,
      },
      {
        type: "movie",
        id: "lenny-recently-recommended",
        name: "Lenny's Podcast — Recently Recommended",
        extra: catalogExtras,
      },
      {
        type: "series",
        id: "lenny-recently-recommended",
        name: "Lenny's Podcast — Recently Recommended",
        extra: catalogExtras,
      },
      {
        type: "movie",
        id: "notion-movies",
        name: "My Notion — Movies",
        extra: notionExtras,
      },
      {
        type: "series",
        id: "notion-series",
        name: "My Notion — TV Shows",
        extra: notionExtras,
      },
    ],
    behaviorHints: {
      configurable: false,
      configurationRequired: false,
    },
  };
}

export function parseExtra(extraSegment?: string): Record<string, string> {
  if (!extraSegment) return {};
  const decoded = decodeURIComponent(extraSegment.replace(/\.json$/i, ""));
  const params = new URLSearchParams(decoded);
  const extra: Record<string, string> = {};
  for (const [key, value] of params.entries()) extra[key] = value;
  return extra;
}
