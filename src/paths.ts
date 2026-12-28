import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export const ROOT_DIR = path.resolve(here, "..");
export const DATA_DIR = path.join(ROOT_DIR, "data");
export const PUBLIC_DIR = path.join(ROOT_DIR, "public");
export const SNAPSHOT_PATH = path.join(DATA_DIR, "home.props.json");
export const IMDB_MAP_PATH = path.join(DATA_DIR, "imdb-map.json");
export const CACHE_DIR = process.env.CACHE_DIR || path.join(ROOT_DIR, ".cache");
