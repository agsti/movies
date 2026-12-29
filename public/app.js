const catalogs = [
  { id: "lenny-movies", label: "Lenny Movies" },
  { id: "lenny-series", label: "Lenny TV" },
  { id: "lenny-most-recommended", label: "Most Recommended" },
  { id: "lenny-recently-recommended", label: "Recently Recommended" },
  { id: "notion-movies", label: "Notion Movies", notion: true },
  { id: "notion-series", label: "Notion TV", notion: true },
];

const state = {
  catalog: catalogs[0].id,
  genre: "Unwatched",
  query: "",
  items: [],
  publicUrl: null,
  detail: null,
};

function catalogById(id) {
  return catalogs.find((catalog) => catalog.id === id) || catalogs[0];
}

function manifestUrl() {
  const base = state.publicUrl || location.origin;
  return `${base.replace(/\/+$/, "")}/manifest.json`;
}

function installUrl() {
  return manifestUrl().replace(/^https:/i, "stremio:").replace(/^http:/i, "stremio:");
}

function setInstallLinks() {
  const href = installUrl();
  document.getElementById("install").href = href;
  document.getElementById("detail-install").href = href;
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

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, "");
  if (!raw) return { view: "list", catalog: state.catalog };
  const [catalog, type, id] = raw.split("/");
  if (catalog && type && id) return { view: "detail", catalog, type, id };
  if (catalog) return { view: "list", catalog };
  return { view: "list", catalog: state.catalog };
}

function listHash(catalog) {
  return `#/${catalog}`;
}

function detailHash(catalog, item) {
  return `#/${catalog}/${item.type}/${item.id}`;
}

function headerElement() {
  return document.querySelector(".top");
}

function syncHeaderMetrics() {
  const header = headerElement();
  if (!header) return;
  const height = Math.ceil(header.getBoundingClientRect().height);
  document.documentElement.style.setProperty("--header-height", `${height}px`);
}

function scheduleHeaderSync() {
  syncHeaderMetrics();
  requestAnimationFrame(syncHeaderMetrics);
}

function observeHeader() {
  const header = headerElement();
  if (!header) return;
  scheduleHeaderSync();
  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(() => scheduleHeaderSync());
    observer.observe(header);
  }
  window.addEventListener("resize", scheduleHeaderSync);
  window.addEventListener("pageshow", scheduleHeaderSync);
  window.visualViewport?.addEventListener("resize", scheduleHeaderSync);
  document.fonts?.ready?.then(scheduleHeaderSync).catch(() => {});
}

function updateTabFades() {
  const tabs = document.getElementById("tabs");
  const wrap = tabs?.parentElement;
  if (!tabs || !wrap) return;
  const maxScroll = tabs.scrollWidth - tabs.clientWidth;
  wrap.classList.toggle("can-scroll-left", tabs.scrollLeft > 2);
  wrap.classList.toggle("can-scroll-right", maxScroll > 2 && tabs.scrollLeft < maxScroll - 2);
}

function scrollListToTop() {
  scheduleHeaderSync();
  window.scrollTo(0, 0);
}

function renderTabs() {
  const tabs = document.getElementById("tabs");
  tabs.innerHTML = "";
  for (const catalog of catalogs) {
    const button = document.createElement("button");
    button.className = `tab${catalog.id === state.catalog ? " active" : ""}`;
    button.type = "button";
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", catalog.id === state.catalog ? "true" : "false");
    button.textContent = catalog.label;
    button.addEventListener("click", () => {
      location.hash = listHash(catalog.id);
    });
    tabs.appendChild(button);
  }
  const active = tabs.querySelector(".tab.active");
  if (active) {
    const left = active.offsetLeft - 12;
    const right = active.offsetLeft + active.offsetWidth + 12;
    if (left < tabs.scrollLeft) tabs.scrollLeft = Math.max(0, left);
    else if (right > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = right - tabs.clientWidth;
  }
  updateTabFades();
  scheduleHeaderSync();
}

function renderFilters() {
  const catalog = catalogById(state.catalog);
  const filters = document.getElementById("filters");
  filters.hidden = !catalog.notion;
  for (const chip of filters.querySelectorAll(".chip")) {
    chip.classList.toggle("active", chip.dataset.genre === state.genre);
  }
  scheduleHeaderSync();
}

function matchesQuery(item, query) {
  if (!query) return true;
  const haystack = [
    item.name,
    item.year,
    item.recommendedBy,
    item.review,
    item.latestGuest,
    item.author,
    ...(item.genres || []),
    ...(item.recommenders || []).map((entry) => entry.name),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function visibleItems() {
  const query = state.query.trim().toLowerCase();
  return state.items.filter((item) => matchesQuery(item, query));
}

function renderGrid() {
  const grid = document.getElementById("grid");
  const catalog = catalogById(state.catalog);
  const items = visibleItems();
  const total = state.items.length;
  const shown = items.length;
  document.getElementById("list-meta").textContent =
    shown === total ? `${total} titles in ${catalog.label}` : `${shown} of ${total} titles in ${catalog.label}`;

  grid.innerHTML = "";
  if (items.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = catalog.notion
      ? total === 0
        ? "Notion lists stay empty until the Movies database is available."
        : "No titles match this search."
      : total === 0
        ? "No titles in this list yet."
        : "No titles match this search.";
    grid.appendChild(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const item of items) {
    const button = document.createElement("button");
    button.className = "poster";
    button.type = "button";
    const img = document.createElement("img");
    img.src = item.poster || "";
    img.alt = "";
    img.loading = "lazy";
    const name = document.createElement("strong");
    name.textContent = item.name;
    const year = document.createElement("span");
    year.textContent = item.year || (item.type === "series" ? "TV" : "Movie");
    button.append(img, name, year);
    button.addEventListener("click", () => {
      location.hash = detailHash(state.catalog, item);
    });
    fragment.appendChild(button);
  }
  grid.appendChild(fragment);
  scheduleHeaderSync();
}

async function loadList() {
  const catalog = catalogById(state.catalog);
  const params = catalog.notion ? `?genre=${encodeURIComponent(state.genre)}` : "";
  document.getElementById("list-meta").textContent = `Loading ${catalog.label}…`;
  document.getElementById("grid").innerHTML = "";
  const response = await fetch(`/api/browse/${catalog.id}${params}`);
  const data = await response.json();
  state.items = data.items || [];
  renderGrid();
}

function sourceMarkup(detail) {
  const item = detail.item;
  if (item.source === "notion") {
    const rows = [
      `<p><strong>Recomended by</strong> ${escapeHtml(item.recommendedBy || "—")}</p>`,
      `<p><strong>Review</strong> ${escapeHtml(item.review || "—")}</p>`,
      `<p><strong>Status</strong> ${item.watched ? "Watched" : "Unwatched"}</p>`,
    ];
    if (item.author) rows.push(`<p><strong>Author</strong> ${escapeHtml(item.author)}</p>`);
    return `<h3>Notion</h3>${rows.join("")}`;
  }

  const recommenders = item.recommenders || [];
  const list = recommenders
    .map((entry) => `<li>${escapeHtml(entry.name)} · episode ${escapeHtml(entry.date)}</li>`)
    .join("");
  return `
    <h3>Lenny's Podcast</h3>
    <p><strong>Latest episode</strong> ${escapeHtml(item.latestDate || "—")}${item.latestGuest ? ` · ${escapeHtml(item.latestGuest)}` : ""}</p>
    <p><strong>Recommended by</strong></p>
    <ul>${list || "<li>No recommenders listed</li>"}</ul>
  `;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function showList() {
  document.getElementById("browse").hidden = false;
  document.getElementById("detail").hidden = true;
  document.title = "Taste Catalogs";
}

function showDetailShell() {
  document.getElementById("browse").hidden = true;
  document.getElementById("detail").hidden = false;
}

function renderDetail(detail) {
  const item = detail.item;
  document.getElementById("detail-poster").src = item.poster || "";
  document.getElementById("detail-poster").alt = item.name;
  document.getElementById("detail-kicker").textContent = item.type === "series" ? "TV show" : "Movie";
  document.getElementById("detail-title").textContent = item.name;
  document.getElementById("detail-meta").textContent = [item.year, detail.runtime, detail.imdbRating ? `IMDb ${detail.imdbRating}` : null]
    .filter(Boolean)
    .join(" · ");
  document.getElementById("detail-genres").textContent = (detail.genres || []).join(" · ");
  document.getElementById("detail-overview").textContent = detail.overview || "No overview available.";
  document.getElementById("detail-source").innerHTML = sourceMarkup(detail);
  document.getElementById("detail-imdb").href = detail.imdbUrl;
  document.getElementById("detail-stremio").href = detail.stremioUrl;
  document.title = `${item.name} · Taste Catalogs`;
}

async function loadDetail(catalog, type, id) {
  showDetailShell();
  const local = state.items.find((item) => item.id === id && item.type === type);
  if (local) {
    renderDetail({
      item: local,
      overview: "Loading overview…",
      genres: local.genres || [],
      imdbUrl: `https://www.imdb.com/title/${id}/`,
      stremioUrl: `stremio:///detail/${type}/${id}`,
    });
  }
  const response = await fetch(`/api/browse/${catalog}/${type}/${id}`);
  if (!response.ok) {
    document.getElementById("detail-overview").textContent = "This title is not in the current list.";
    return;
  }
  const detail = await response.json();
  state.detail = detail;
  renderDetail(detail);
}

async function syncFromHash() {
  const route = parseHash();
  const catalog = catalogById(route.catalog);
  const catalogChanged = catalog.id !== state.catalog;
  state.catalog = catalog.id;
  renderTabs();
  renderFilters();

  if (route.view === "detail") {
    if (catalogChanged || state.items.length === 0) await loadList();
    await loadDetail(catalog.id, route.type, route.id);
    return;
  }

  showList();
  if (catalogChanged || state.items.length === 0) await loadList();
  else renderGrid();
  if (catalogChanged) scrollListToTop();
}

document.getElementById("search").addEventListener("input", (event) => {
  state.query = event.target.value;
  renderGrid();
  scrollListToTop();
});

document.getElementById("filters").addEventListener("click", (event) => {
  const chip = event.target.closest(".chip");
  if (!chip) return;
  state.genre = chip.dataset.genre;
  renderFilters();
  void loadList().then(scrollListToTop);
});

document.getElementById("back").addEventListener("click", () => {
  if (history.length > 1) history.back();
  else location.hash = listHash(state.catalog);
});

window.addEventListener("hashchange", () => {
  void syncFromHash();
});

document.getElementById("tabs").addEventListener("scroll", updateTabFades, { passive: true });
renderTabs();
renderFilters();
observeHeader();
void loadConfig().then(() => {
  if (!location.hash) location.hash = listHash(state.catalog);
  else return syncFromHash();
});
