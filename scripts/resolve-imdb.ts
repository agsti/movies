import fs from "node:fs";
import { loadSnapshot, aggregateTitles } from "../src/buildertaste.js";
import { confirmType, metahubPoster, resolveTitle } from "../src/imdb.js";
import { BUILDER_OVERRIDES } from "../src/overrides.js";
import { IMDB_MAP_PATH } from "../src/paths.js";
import type { ResolvedTitle } from "../src/types.js";
import { sleep } from "../src/http.js";

async function verify(resolved: ResolvedTitle): Promise<ResolvedTitle> {
  const confirmed = await confirmType(resolved.imdbId, resolved.type);
  if (!confirmed) {
    throw new Error(`Cinemeta could not confirm ${resolved.imdbId} (${resolved.name})`);
  }
  return {
    ...resolved,
    type: confirmed.type,
    name: confirmed.name || resolved.name,
    year: confirmed.year || resolved.year,
    poster: confirmed.poster || resolved.poster || metahubPoster(resolved.imdbId),
    source: "bundled",
  };
}

async function main() {
  const titles = aggregateTitles(loadSnapshot());
  const map: Record<string, ResolvedTitle> = {};
  const failures: string[] = [];

  for (const title of titles) {
    const override = BUILDER_OVERRIDES[title.canonicalTitle];
    let resolved = override
      ? {
          imdbId: override.imdbId,
          type: override.type,
          name: override.name,
          year: override.year,
          poster: metahubPoster(override.imdbId),
          source: "bundled" as const,
        }
      : await resolveTitle(title.canonicalTitle, { builderType: title.builderType, pauseMs: 70 });

    if (!resolved) {
      failures.push(title.canonicalTitle);
      console.error("UNRESOLVED", title.canonicalTitle, title.builderType);
      continue;
    }

    try {
      resolved = await verify(resolved);
    } catch (error) {
      failures.push(title.canonicalTitle);
      console.error("UNVERIFIED", title.canonicalTitle, resolved.imdbId, error);
      continue;
    }

    map[title.canonicalTitle] = resolved;
    for (const sourceTitle of title.sourceTitles) map[sourceTitle] = resolved;
    console.log(
      `${title.canonicalTitle} -> ${resolved.imdbId} ${resolved.type} ${resolved.name} (${resolved.year ?? "?"})`,
    );
    await sleep(40);
  }

  fs.writeFileSync(IMDB_MAP_PATH, JSON.stringify(map, null, 2) + "\n");
  console.log(`Wrote ${Object.keys(map).length} mappings to ${IMDB_MAP_PATH}`);
  if (failures.length) {
    console.error(`Failed ${failures.length}: ${failures.join(", ")}`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
