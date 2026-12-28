export function publicBaseUrl(): string | null {
  const raw = process.env.PUBLIC_URL?.trim();
  if (!raw) return null;
  return raw.replace(/\/+$/, "");
}

export function publicManifestUrl(): string | null {
  const base = publicBaseUrl();
  return base ? `${base}/manifest.json` : null;
}

export function publicInstallUrl(): string | null {
  const manifest = publicManifestUrl();
  if (!manifest) return null;
  return manifest.replace(/^https:/i, "stremio:").replace(/^http:/i, "stremio:");
}
