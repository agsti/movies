export type MediaType = "movie" | "series";

export interface BuilderTasteRecord {
  guest_id: string;
  guest_name: string;
  date: string;
  title: string;
  type: string;
  genre?: string;
  intensity?: string;
  story_quality?: string;
  snippet?: string;
  story_verbatim?: string;
  story_summary?: string;
  tags?: string[];
  is_rewatch?: boolean;
  is_kids_content?: boolean;
}

export interface BuilderTasteProps {
  allMovies: BuilderTasteRecord[];
  images?: { movies?: Record<string, string> };
  movieRecMap?: Record<string, unknown>;
}

export interface AggregatedTitle {
  canonicalTitle: string;
  displayTitle: string;
  sourceTitles: string[];
  builderType: string;
  genre?: string;
  recommenders: { name: string; date: string; guestId: string }[];
  recommendationCount: number;
  latestDate: string;
  latestGuest: string;
  poster?: string;
}

export interface ResolvedTitle {
  imdbId: string;
  type: MediaType;
  name: string;
  year?: string;
  poster?: string;
  source: "bundled" | "cache" | "imdb" | "cinemeta" | "tmdb";
}

export interface StremioMeta {
  id: string;
  type: MediaType;
  name: string;
  poster?: string;
  posterShape?: "poster";
  releaseInfo?: string;
  description?: string;
  genres?: string[];
}

export interface NotionItem {
  pageId: string;
  title: string;
  cleanTitle: string;
  isSeries: boolean;
  watched: boolean;
  recommendedBy?: string;
  review?: string;
  author?: string;
  createdAt: string;
}

export interface CatalogStatus {
  ok: boolean;
  source: "live" | "snapshot" | "cache" | "unconfigured" | "error";
  lastSync: string | null;
  movieCount: number;
  seriesCount: number;
  unresolved: number;
  message?: string;
}
