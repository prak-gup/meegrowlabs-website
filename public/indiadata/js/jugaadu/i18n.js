// jugaadu: English / Hindi. Place names come from data/hi.json (Wikidata, keyed by LGD code); a missing name falls back
// to English, never to a translation. The choice persists in localStorage and can be forced with #lang=hi.
const KEY = "jugaadu.lang";
const LANGS = new Set(["en", "hi"]);
let lang = "en";
let data = { counties: {}, states: {}, ui: {} };
let storage = null;
const listeners = new Set();

export function initI18n({ storage: s = null, hash = "", data: d = null } = {}) {
  storage = s;
  listeners.clear();
  if (d) data = { counties: {}, states: {}, ui: {}, ...d };
  const fromHash = new URLSearchParams(String(hash).replace(/^#/, "")).get("lang");
  let saved = null;
  try { saved = storage?.getItem(KEY); } catch { /* private mode */ }
  lang = LANGS.has(fromHash) ? fromHash : LANGS.has(saved) ? saved : "en";
  return lang;
}

export const getLang = () => lang;

export function setLang(next) {
  if (!LANGS.has(next)) return;
  lang = next;
  try { storage?.setItem(KEY, next); } catch { /* private mode */ }
  for (const fn of listeners) fn(next);
}

export function onLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function t(key) {
  const e = data.ui?.[key];
  return (e && (e[lang] || e.en)) || key;
}

export function placeName(kind, id, en) {
  if (lang !== "hi") return en;
  const table = kind === "state" ? data.states : data.counties;
  return table?.[id] || en;
}

/** The Hindi name whatever the current language (for search), or null. */
export function hindiName(kind, id) {
  const table = kind === "state" ? data.states : data.counties;
  return table?.[id] || null;
}
