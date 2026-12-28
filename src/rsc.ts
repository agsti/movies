import type { BuilderTasteProps, BuilderTasteRecord } from "./types.js";

const PUSH_RE = /self\.__next_f\.push\((\[.*?\])\)\s*<\/script>/gs;

export function extractFlightPayload(html: string): string {
  const parts: string[] = [];
  for (const match of html.matchAll(PUSH_RE)) {
    try {
      const parsed = JSON.parse(match[1]) as unknown;
      if (Array.isArray(parsed) && parsed.length > 1 && typeof parsed[1] === "string") {
        parts.push(parsed[1]);
      }
    } catch {
      // Skip malformed flight chunks; later chunks may still contain the props object.
    }
  }
  if (parts.length === 0 && html.includes('{"allMovies":')) {
    return html;
  }
  return parts.join("");
}

export function extractJsonObject(source: string, start: number): unknown {
  if (source[start] !== "{") {
    throw new Error("JSON object must start with '{'");
  }
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{") depth++;
    if (ch === "}") {
      depth--;
      if (depth === 0) {
        return JSON.parse(source.slice(start, i + 1));
      }
    }
  }
  throw new Error("Unterminated JSON object in RSC payload");
}

export function parseBuilderTastePayload(htmlOrFlight: string): BuilderTasteProps {
  const flight = htmlOrFlight.includes("self.__next_f.push")
    ? extractFlightPayload(htmlOrFlight)
    : htmlOrFlight;
  const marker = '{"allMovies":';
  const index = flight.indexOf(marker);
  if (index < 0) {
    throw new Error("BuilderTaste payload is missing allMovies");
  }
  const props = extractJsonObject(flight, index) as BuilderTasteProps;
  assertBuilderTasteProps(props);
  return props;
}

export function assertBuilderTasteProps(props: BuilderTasteProps): void {
  if (!props || !Array.isArray(props.allMovies)) {
    throw new Error("Parsed BuilderTaste props are missing allMovies[]");
  }
  const records = props.allMovies.length;
  const titles = new Set(props.allMovies.map((row) => row.title).filter(Boolean));
  if (records < 250 || records > 500) {
    throw new Error(`Unexpected allMovies count: ${records}`);
  }
  if (titles.size < 150 || titles.size > 350) {
    throw new Error(`Unexpected distinct title count: ${titles.size}`);
  }
  for (const row of props.allMovies.slice(0, 5)) {
    assertRecord(row);
  }
}

function assertRecord(row: BuilderTasteRecord): void {
  if (!row || typeof row.title !== "string" || typeof row.guest_name !== "string") {
    throw new Error("BuilderTaste record is missing title or guest_name");
  }
}
