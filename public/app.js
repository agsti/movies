const catalogs = [
  { id: "lenny-movies", type: "movie", label: "Lenny Movies" },
  { id: "lenny-series", type: "series", label: "Lenny TV" },
  { id: "lenny-most-recommended", type: "movie", label: "Most Recommended Movies" },
  { id: "lenny-most-recommended", type: "series", label: "Most Recommended TV" },
  { id: "lenny-recently-recommended", type: "movie", label: "Recent Movies" },
  { id: "lenny-recently-recommended", type: "series", label: "Recent TV" },
  { id: "notion-movies", type: "movie", label: "Notion Movies", extra: "genre=All" },
  { id: "notion-series", type: "series", label: "Notion TV", extra: "genre=All" },
];

const state = { active: catalogs[0], publicUrl: null };

function manifestUrl() {
  const base = state.publicUrl || location.origin;
  return `${base.replace(/\/+$/, "")}/manifest.json`;
}

function installUrl() {
  return manifestUrl().replace(/^https:/i, "stremio:").replace(/^http:/i, "stremio:");
}

function setInstallLinks() {
  const httpsUrl = manifestUrl();
  document.getElementById("manifest-url").value = httpsUrl;
  document.getElementById("install").href = installUrl();
}

async function loadConfig() {
  try {
    const response = await fetch("/api/config");
    const data = await response.json();
    if (data.publicUrl) state.publicUrl = data.publicUrl;
  } catch {
    // Fall back to the current browser origin when PUBLIC_URL is unset.
  }
  setInstallLinks();
}

function pill(el, source) {
  el.textContent = source || "unknown";
  el.className = `pill ${source || ""}`;
}

function formatSync(status) {
  if (!status?.lastSync) return status?.message || "Not synced yet";
  return `Last sync ${new Date(status.lastSync).toLocaleString()}${status.message ? ` · ${status.message}` : ""}`;
}

async function loadStatus() {
  const response = await fetch("/api/status");
  const data = await response.json();
  pill(document.getElementById("bt-source"), data.builderTaste.source);
  pill(document.getElementById("nt-source"), data.notion.source);
  document.getElementById("bt-counts").textContent =
    `${data.builderTaste.movieCount} movies · ${data.builderTaste.seriesCount} shows`;
  document.getElementById("bt-sync").textContent = formatSync(data.builderTaste);
  document.getElementById("nt-counts").textContent =
    `${data.notion.movieCount} movies · ${data.notion.seriesCount} shows`;
  document.getElementById("nt-sync").textContent = formatSync(data.notion);
}

function renderTabs() {
  const tabs = document.getElementById("tabs");
  tabs.innerHTML = "";
  for (const catalog of catalogs) {
    const button = document.createElement("button");
    button.className = `tab${catalog === state.active ? " active" : ""}`;
    button.type = "button";
    button.textContent = catalog.label;
    button.addEventListener("click", () => {
      state.active = catalog;
      renderTabs();
      void loadCatalog();
    });
    tabs.appendChild(button);
  }
}

async function loadCatalog() {
  const catalog = state.active;
  const extra = catalog.extra ? `/${catalog.extra}.json` : ".json";
  const response = await fetch(`/catalog/${catalog.type}/${catalog.id}${extra}`);
  const data = await response.json();
  const grid = document.getElementById("grid");
  const metas = data.metas || [];
  document.getElementById("preview-meta").textContent = `${metas.length} titles in ${catalog.label}`;
  grid.innerHTML = "";
  if (metas.length === 0) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = catalog.id.startsWith("notion-")
      ? "Notion catalogs stay empty until NOTION_TOKEN is set and the Movies database is shared with that integration."
      : "No titles in this catalog yet.";
    grid.appendChild(empty);
    return;
  }
  for (const meta of metas) {
    const item = document.createElement("article");
    item.className = "poster";
    const img = document.createElement("img");
    img.src = meta.poster || "";
    img.alt = meta.name;
    img.loading = "lazy";
    const name = document.createElement("strong");
    name.textContent = meta.name;
    const desc = document.createElement("span");
    desc.textContent = [meta.releaseInfo, meta.description].filter(Boolean).join(" · ");
    item.append(img, name, desc);
    grid.appendChild(item);
  }
}

document.getElementById("copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText(manifestUrl());
  document.getElementById("copy").textContent = "Copied";
  setTimeout(() => {
    document.getElementById("copy").textContent = "Copy manifest URL";
  }, 1200);
});

document.getElementById("refresh").addEventListener("click", async () => {
  const button = document.getElementById("refresh");
  button.disabled = true;
  button.textContent = "Refreshing…";
  try {
    await fetch("/api/refresh", { method: "POST" });
    await loadStatus();
    await loadCatalog();
  } finally {
    button.disabled = false;
    button.textContent = "Refresh Now";
  }
});

renderTabs();
void loadConfig().then(() => loadStatus()).then(loadCatalog);
