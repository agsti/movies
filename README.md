# Movies

Stremio catalog addon (**Taste Catalogs**) for:

- Lenny's Podcast lightning-round movie and TV recommendations from [BuilderTaste](https://buildertaste.raunaqbansal.com/)
- A personal Notion `Movies` database, queried live through the Notion REST API

The production host is `https://movies.vps.agustibau.com`.

## Run locally

```bash
npm install
npm run build
npm start
```

The server listens on `PORT` (default `3000`). Open `/` to browse the lists on the web, including on a phone. The same page still has **Install in Stremio**.

Docker:

```bash
docker build -t movies .
docker run --rm -p 3000:3000 \
  -e PUBLIC_URL=http://127.0.0.1:3000 \
  -e CACHE_DIR=/data/cache \
  -v "$PWD/.cache:/data/cache" \
  movies
```

## Environment

| Variable | Purpose |
|---|---|
| `NOTION_TOKEN` | Notion internal integration token. Optional at boot. Without it, Notion catalogs return `metas: []`. |
| `NOTION_DATABASE_ID` | Defaults to `4a1af764-c6a9-49cd-9d4e-d15952272664`. |
| `TMDB_API_KEY` | Optional extra resolver if IMDb and Cinemeta miss a title. |
| `PUBLIC_URL` | Public base URL used by the landing page and install links, for example `https://movies.vps.agustibau.com`. |
| `CACHE_DIR` | Directory for the IMDb resolution cache. Defaults to `.cache` locally and `/data/cache` in the image. |
| `PORT` | HTTP port. Defaults to `3000`. |

Share the Movies database with the Notion integration after creating the token.

## Install in Stremio

1. Open the addon page, or copy the manifest URL.
2. In Stremio, use **Install in Stremio**, or paste the HTTPS manifest URL into the addon search box.

Production manifest:

```text
https://movies.vps.agustibau.com/manifest.json
```

Stremio install link:

```text
stremio://movies.vps.agustibau.com/manifest.json
```

## Catalogs

- Lenny's Podcast — Movies / TV Shows
- Lenny's Podcast — Most Recommended (`movie` and `series`)
- Lenny's Podcast — Recently Recommended (`movie` and `series`)
- My Notion — Movies / TV Shows (`genre`: Unwatched, All, Watched; default Unwatched)

Every catalog item uses an IMDb `tt…` id when it can be resolved, so Stremio can load Cinemeta metadata.

The web UI reads the same catalog data through:

- `GET /api/browse/:catalog` — full list for one of the six browse catalogs. Notion catalogs accept `genre=Unwatched|All|Watched` and default to Unwatched. Unlike the Stremio catalog routes, this endpoint is not capped at 100 items.
- `GET /api/browse/:catalog/:type/:id` — one title with overview and genres from Cinemeta, plus Lenny recommenders and episode dates or Notion `Recomended by`, review, and watched state.

Stremio routes stay at `/manifest.json`, `/catalog/:type/:id.json`, and `/healthz`.

## Data

BuilderTaste is fetched live and cached, with `data/home.props.json` as the fallback snapshot. `data/imdb-map.json` stores verified IMDb mappings for the bundled titles. New titles resolve through IMDb suggestion search and Cinemeta, then cache in memory and `CACHE_DIR`.

Pushes to `main` publish `ghcr.io/agsti/movies:latest` and `ghcr.io/agsti/movies:<sha>`.

## Tests

```bash
npm test
```
