// jugaadu: "Apna district" landing. On a phone with no view in the link: search → district card → full map.
// A link with #d=<geoid> (from a share card) opens that district's card on any device.
import { esc } from "../format.js";
import { t, getLang, placeName, hindiName } from "./i18n.js";
import { superpowerHTML, loadSuperpowers, visibleItems } from "./superpowerCard.js";

const SEEN_KEY = "jugaadu.landingSeen";
const VIEW_KEYS = ["state", "city", "lens", "at"];

/** Pure: what the landing should do at boot. → {mode: "search"|"card"|null, geoid} */
export function landingStart({ isMobile, hash, seen, known }) {
  const p = new URLSearchParams(String(hash || "").replace(/^#/, ""));
  const d = p.get("d");
  if (d) return known.has(d) ? { mode: "card", geoid: d } : { mode: null, geoid: null };
  if (!isMobile || seen || VIEW_KEYS.some((k) => p.has(k))) return { mode: null, geoid: null };
  return { mode: "search", geoid: null };
}

const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const latin = (s) => fold(s).replace(/[^a-z0-9]+/g, " ").trim();

/** Pure: districts matching the query in English or Hindi; name-prefix matches first, then word-prefix, then substring. */
export function searchDistricts(query, districts, limit = 8) {
  const qL = latin(query), qH = fold(query).replace(/\s+/g, "");
  if (!qL && !qH) return [];
  const scored = [];
  for (const d of districts) {
    const en = latin(d.name), hi = fold(d.name_hi).replace(/\s+/g, "");
    let s = 0;
    if (qL && en.startsWith(qL)) s = 3;
    else if (qL && en.split(" ").some((w) => w.startsWith(qL))) s = 2;
    else if (qL && en.includes(qL)) s = 1;
    if (qH && hi) s = Math.max(s, hi.startsWith(qH) ? 3 : hi.includes(qH) ? 1 : 0);
    if (s) scored.push({ d, s });
  }
  scored.sort((a, b) => b.s - a.s || a.d.name.localeCompare(b.d.name));
  return scored.slice(0, limit).map((x) => x.d);
}

/**
 * State index of a district: the owner of its map cells, or, for the districts with no cells of their own
 * (city tiles cover small ones such as Delhi's or Jaipur), the state whose census code starts its geoid.
 */
export function stateOfDistrict(w, countyIdx) {
  const cell = w.raw.county.indexOf(countyIdx);
  if (cell >= 0 && w.raw.owner[cell] >= 0) return w.raw.owner[cell];
  const code = String(w.raw.counties[countyIdx]?.geoid || "").slice(0, 2);
  return code ? w.raw.states.findIndex((s) => s.fips === code) : -1;
}

/** Pure keyboard rule for the overlay: Escape closes; Tab stays inside (wraps at the ends). */
export function landingKey(e, focusables, active) {
  if (e.key === "Escape") return { close: true };
  if (e.key !== "Tab" || !focusables.length) return null;
  const i = focusables.indexOf(active);
  if (i < 0) return { focus: e.shiftKey ? focusables[focusables.length - 1] : focusables[0] };
  if (!e.shiftKey && i === focusables.length - 1) return { focus: focusables[0] };
  if (e.shiftKey && i === 0) return { focus: focusables[focusables.length - 1] };
  return null;
}

/** Districts for search: [{geoid, name, name_hi, state, stateIdx, countyIdx}] from the world grid. */
export function districtIndex(w) {
  return w.raw.counties.map((c, i) => {
    const stateIdx = stateOfDistrict(w, i);
    const s = w.raw.states[stateIdx] || {};
    return { geoid: c.geoid, name: c.name, name_hi: hindiName("county", c.geoid), state: s.name || "",
      state_hi: hindiName("state", s.fips), stateIdx, countyIdx: i };
  });
}

/** Mount the overlay. app: {w, loadData, sources, selectDistrict(countyIdx), onShare(geoid)} */
export function initLanding(app, start) {
  if (!start.mode) return;
  let list = districtIndex(app.w);
  // districts with nothing to show (no data at all) are left out of search; a #d= link to one opens the search
  loadSuperpowers(app.loadData).then((all) => { list = list.filter((d) => visibleItems(all[d.geoid]).length); });
  const byGeoid = new Map(list.map((d) => [d.geoid, d]));
  const el = document.createElement("div");
  el.id = "jg-landing";
  el.className = "jg-landing";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", t("search_district"));
  document.body.appendChild(el);
  // Modal: the page behind is inert while the overlay is up; focus goes back where it was on close.
  const behind = [...document.body.children].filter((n) => n !== el && !n.inert);
  behind.forEach((n) => (n.inert = true));
  const returnTo = document.activeElement;
  const onKey = (e) => {
    const f = [...el.querySelectorAll("button, input, [href]")].filter((n) => !n.disabled);
    const r = landingKey(e, f, document.activeElement);
    if (!r) return;
    e.preventDefault();
    e.stopPropagation(); // the map's own Escape must not act on the page behind
    if (r.close) close();
    else r.focus.focus();
  };
  document.addEventListener("keydown", onKey, true);
  const close = () => {
    try { localStorage.setItem(SEEN_KEY, "1"); } catch { /* private mode */ }
    document.removeEventListener("keydown", onKey, true);
    behind.forEach((n) => (n.inert = false));
    el.remove();
    returnTo?.focus?.();
  };
  const label = (d) => placeName("county", d.geoid, d.name);
  const stateLabel = (d) => (getLang() === "hi" && d.state_hi) || d.state;

  function showSearch() {
    el.innerHTML = `<div class="jg-box">
      <button class="icon-btn jg-close" aria-label="${esc(t("close"))}">✕</button>
      <h1 class="jg-title">${esc(t("landing_title"))}</h1>
      <label class="jg-q-label" for="jg-q">${esc(t("search_district"))}</label>
      <input id="jg-q" class="jg-q" type="search" autocomplete="off" placeholder="${esc(t("search_placeholder"))}">
      <ul class="jg-results" role="listbox"></ul></div>`;
    const input = el.querySelector("#jg-q"), out = el.querySelector(".jg-results");
    el.querySelector(".jg-close").onclick = close;
    input.addEventListener("input", () => {
      const hits = searchDistricts(input.value, list);
      out.innerHTML = input.value.trim() && !hits.length ? `<li class="jg-none">${esc(t("no_results"))}</li>`
        : hits.map((d) => `<li><button class="jg-hit" data-g="${esc(d.geoid)}"><b>${esc(label(d))}</b>
            <span>${esc(stateLabel(d))}</span></button></li>`).join("");
      out.querySelectorAll(".jg-hit").forEach((b) => (b.onclick = () => showCard(b.dataset.g)));
    });
    input.focus();
  }

  async function showCard(geoid) {
    const d = byGeoid.get(geoid);
    if (!d) return showSearch();
    const all = await loadSuperpowers(app.loadData);
    if (!visibleItems(all[geoid]).length) return showSearch();
    app.onCard?.(geoid);
    const srcNames = Object.fromEntries((app.sources || []).map((s) => [s.id, s.title]));
    el.innerHTML = `<div class="jg-box jg-card">
      <button class="icon-btn jg-close" aria-label="${esc(t("close"))}">✕</button>
      <div class="jg-kicker">${esc(stateLabel(d))}</div>
      <h1 class="jg-name">${esc(label(d))}</h1>
      <h2 class="jg-sub">${esc(t("superpowers_title"))}</h2>
      ${superpowerHTML(all[geoid], getLang(), srcNames) || `<p class="muted">—</p>`}
      <div class="jg-actions">
        <button class="btn jg-share" data-f="story">${esc(t("share_cta"))} · Story</button>
        <button class="btn jg-share" data-f="post">Post</button>
      </div>
      <button class="btn jg-map">${esc(t("see_full_map"))}</button>
      <button class="jg-again">${esc(t("search_district"))}</button></div>`;
    el.querySelector(".jg-close").onclick = close;
    el.querySelector(".jg-again").onclick = showSearch;
    el.querySelector(".jg-close").focus();
    el.querySelectorAll(".jg-share").forEach((b) => (b.onclick = () => app.onShare?.(geoid, b.dataset.f)));
    el.querySelector(".jg-map").onclick = () => { close(); app.selectDistrict(d.countyIdx, { fly: true }); };
  }

  if (start.mode === "card") showCard(start.geoid);
  else showSearch();
}

export const landingSeen = () => { try { return localStorage.getItem(SEEN_KEY) === "1"; } catch { return false; } };
