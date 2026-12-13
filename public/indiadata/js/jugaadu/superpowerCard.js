// jugaadu: a district's superpowers (data/superpowers.json), shown first in the district panel and on share cards.
import { esc } from "../format.js";
import { t, getLang, placeName } from "./i18n.js";

// Sources our layer adds (upstream's are in data/sources.json, passed in by the caller).
export const OUR_SOURCES = {
  odop_2025: "One District One Product list, Invest India (V32, 19 Aug 2025)",
  wikidata_hi: "Wikidata",
};

export const visibleItems = (items) => (items || []).filter((i) => i && !i.review);
export const itemLabel = (i, lang) => (lang === "hi" && i.label_hi) || i.label_en;

/** Pure: the superpower list as HTML. Review items are never shown; no visible items → "". */
export function superpowerHTML(items, lang = "en", sourceNames = {}) {
  const list = visibleItems(items);
  if (!list.length) return "";
  const names = { ...OUR_SOURCES, ...sourceNames };
  return `<ol class="sp-list">${list.map((i, k) => `<li class="sp-item${k === 0 ? " sp-lead" : ""}">
    <div class="sp-label">${esc(itemLabel(i, lang))}</div>
    <div class="sp-line">${esc(i.line_hinglish)}</div>
    <div class="sp-src">${esc(names[i.source] || i.source)} · ${esc(String(i.year))}</div></li>`).join("")}</ol>`;
}

let cache = null;
/** Superpowers by geoid, loaded once through upstream's optional-data loader. */
export function loadSuperpowers(loadData) {
  cache ||= Promise.resolve(loadData("superpowers")).then((f) => f?.districts || {}).catch(() => ({}));
  return cache;
}

/** Open the district panel: name, superpowers first, then a button to the state's own panel. */
export async function openDistrictPanel({ county, stateIdx, ctx, showPanel, loadData, sources, share }) {
  const geo = ctx.w.raw.states[stateIdx] || {};
  const name = placeName("county", county.geoid, county.name);
  const stateName = placeName("state", geo.fips, geo.name || "");
  const srcNames = Object.fromEntries((sources || []).map((s) => [s.id, s.title]));
  const render = (items) => showPanel({
    kind: "district", kindLabel: "District", stripe: "var(--gold)", title: name,
    sub: esc(stateName),
    sections: [
      { title: t("superpowers_title"), html: items === null ? `<p class="muted">…</p>`
        : superpowerHTML(items, getLang(), srcNames) || `<p class="muted">—</p>` },
      { title: esc(t("share_cta")), html: `<div class="sp-share"><button class="btn" data-f="story">Story</button> <button class="btn" data-f="post">Post</button></div>` },
      { title: esc(stateName), html: `<button class="btn sp-state" data-state="${stateIdx}">${esc(stateName)} ›</button>` },
    ],
    onClose: ctx.onClose, onPedia: ctx.onPedia,
    wire: (panel) => {
      panel.querySelector(".sp-state")?.addEventListener("click", () => ctx.onState(stateIdx));
      panel.querySelectorAll(".sp-share [data-f]").forEach((b) => b.addEventListener("click", () => share?.(county.geoid, b.dataset.f)));
    },
  });
  render(null);
  const all = await loadSuperpowers(loadData);
  render(all[county.geoid] || []);
}
