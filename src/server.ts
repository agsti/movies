import express, { type Request, type Response, type NextFunction } from "express";
import path from "node:path";
import { PUBLIC_DIR } from "./paths.js";
import { buildManifest, parseExtra } from "./manifest.js";
import {
  ensureBuilderTaste,
  getBuilderStatus,
  getLennyCatalog,
  getPreviewCatalogs,
  refreshBuilderTaste,
  startBuilderRefreshLoop,
} from "./buildertaste.js";
import {
  getNotionCatalog,
  getNotionPreview,
  getNotionStatus,
  notionConfigured,
  refreshNotion,
} from "./notion.js";
import { publicBaseUrl, publicInstallUrl, publicManifestUrl } from "./publicUrl.js";
import { getBrowseCatalog, getBrowseDetail, isBrowseCatalog, isMediaType as isBrowseMediaType } from "./browse.js";
import type { MediaType } from "./types.js";

const LENNY_IDS = new Set([
  "lenny-movies",
  "lenny-series",
  "lenny-most-recommended",
  "lenny-recently-recommended",
]);
const NOTION_IDS = new Set(["notion-movies", "notion-series"]);

let lastRefreshAt = 0;

function corsJson(req: Request, res: Response, next: NextFunction): void {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
}

function isMediaType(value: string): value is MediaType {
  return value === "movie" || value === "series";
}

async function catalogHandler(req: Request, res: Response): Promise<void> {
  const type = String(req.params.type || "");
  const id = String(req.params.id || "").replace(/\.json$/i, "");
  if (!isMediaType(type)) {
    res.status(404).json({ metas: [] });
    return;
  }

  const extra = {
    ...parseExtra(typeof req.params.extra === "string" ? req.params.extra : undefined),
    ...Object.fromEntries(
      Object.entries(req.query).flatMap(([key, value]) =>
        typeof value === "string" ? [[key, value]] : [],
      ),
    ),
  };

  try {
    if (LENNY_IDS.has(id)) {
      const metas = await getLennyCatalog(type, id, extra);
      res.json({ metas });
      return;
    }
    if (NOTION_IDS.has(id)) {
      const metas = await getNotionCatalog(type, extra);
      res.json({ metas });
      return;
    }
    res.status(404).json({ metas: [] });
  } catch (error) {
    res.status(500).json({
      metas: [],
      error: error instanceof Error ? error.message : "Catalog lookup failed",
    });
  }
}

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "32kb" }));

  app.use(["/manifest.json", "/catalog", "/healthz", "/api"], corsJson);

  app.get("/healthz", (_req, res) => {
    res.json({
      ok: true,
      builderTaste: getBuilderStatus(),
      notion: getNotionStatus(),
    });
  });

  app.get("/api/config", (_req, res) => {
    res.json({
      publicUrl: publicBaseUrl(),
      manifestUrl: publicManifestUrl(),
      installUrl: publicInstallUrl(),
    });
  });

  app.get("/manifest.json", (_req, res) => {
    res.json(buildManifest());
  });

  app.get("/catalog/:type/:id/:extra.json", (req, res) => {
    void catalogHandler(req, res);
  });
  app.get("/catalog/:type/:id.json", (req, res) => {
    void catalogHandler(req, res);
  });

  app.get("/api/status", async (_req, res) => {
    await ensureBuilderTaste();
    if (notionConfigured()) {
      await getNotionCatalog("movie", { genre: "All" }).catch(() => []);
    }
    res.json({
      builderTaste: getBuilderStatus(),
      notion: getNotionStatus(),
      publicUrl: publicBaseUrl(),
      manifestUrl: publicManifestUrl(),
      preview: {
        lenny: getPreviewCatalogs(),
        notion: getNotionPreview(),
      },
    });
  });

  app.get("/api/browse/:catalog", async (req, res) => {
    const catalog = String(req.params.catalog || "");
    if (!isBrowseCatalog(catalog)) {
      res.status(404).json({ error: "Unknown catalog", items: [] });
      return;
    }
    try {
      const genre = typeof req.query.genre === "string" ? req.query.genre : undefined;
      res.json(await getBrowseCatalog(catalog, genre));
    } catch (error) {
      res.status(500).json({
        catalog,
        items: [],
        error: error instanceof Error ? error.message : "Browse lookup failed",
      });
    }
  });

  app.get("/api/browse/:catalog/:type/:id", async (req, res) => {
    const catalog = String(req.params.catalog || "");
    const type = String(req.params.type || "");
    const id = String(req.params.id || "");
    if (!isBrowseCatalog(catalog) || !isBrowseMediaType(type) || !/^tt\d+$/i.test(id)) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    try {
      const detail = await getBrowseDetail(catalog, type, id);
      if (!detail) {
        res.status(404).json({ error: "Not found" });
        return;
      }
      res.json(detail);
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : "Detail lookup failed",
      });
    }
  });

  app.post("/api/refresh", async (_req, res) => {
    const now = Date.now();
    if (now - lastRefreshAt < 8000) {
      res.status(429).json({ ok: false, error: "Refresh already ran a few seconds ago" });
      return;
    }
    lastRefreshAt = now;
    const builderTaste = await refreshBuilderTaste(true);
    const notion = await refreshNotion();
    res.json({ ok: true, builderTaste, notion });
  });

  app.use(express.static(PUBLIC_DIR, { index: "index.html", maxAge: "5m" }));
  app.get("/", (_req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, "index.html"));
  });

  return app;
}

export async function startServer(port = Number(process.env.PORT) || 3000) {
  const app = createApp();
  await refreshBuilderTaste(true);
  startBuilderRefreshLoop();
  if (notionConfigured()) {
    void refreshNotion();
  }
  return new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const server = app.listen(port, "0.0.0.0", () => resolve(server));
  });
}
