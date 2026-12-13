// jugaadu: share cards. Story 1080×1920 and post 1080×1080, drawn in the browser: map crop of the district, its name,
// superpowers (each with source · year), "apna district check karo" and a link back to that district (#d=geoid).
export const SIZES = { story: [1080, 1920], post: [1080, 1080] };
// Story keeps clear of Instagram's own UI at the top and bottom.
export const SAFE = { story: { left: 90, right: 90, top: 250, bottom: 340 }, post: { left: 80, right: 80, top: 80, bottom: 80 } };
const MIN = 20;

function wrap(text, size, maxW, measure0, role) {
  const measure = (t, sz) => measure0(t, sz, role);
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  const push = (w) => {
    // a single word wider than the line is split by characters
    while (measure(w, size) > maxW && w.length > 1) {
      let k = w.length - 1;
      while (k > 1 && measure(w.slice(0, k), size) > maxW) k--;
      lines.push(w.slice(0, k));
      w = w.slice(k);
    }
    return w;
  };
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (measure(next, size) <= maxW) cur = next;
    else {
      if (cur) lines.push(cur);
      cur = push(w);
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/**
 * Pure layout. opts: {kicker, title, items: [{label, line, source}], cta, link, measure(text, px) → px}
 * → {w, h, map: {x, y, w, h}, boxes: [{role, text, x, y (baseline), w, size}]}
 */
export function cardLayout(format, { kicker, title, items = [], cta, link, measure }) {
  const [W, H] = SIZES[format];
  const s = SAFE[format];
  const left = s.left, maxW = W - s.left - s.right, bottom = H - s.bottom;
  const story = format === "story";
  let last = null;
  for (let n = items.length; n >= 1 || (n === 0 && !items.length); n--) {
    for (let f = 1; f >= 0.6; f -= 0.08) {
      const boxes = [];
      const sz = (px) => Math.max(MIN, Math.round(px * f));
      const map = { x: left, y: s.top, w: maxW, h: Math.round((story ? 620 : 300) * f) };
      let y = map.y + map.h + sz(44);
      const put = (role, text, size) => {
        for (const line of wrap(text, size, maxW, measure, role)) {
          const base = y + size;
          boxes.push({ role, text: line, x: left, y: base, w: measure(line, size, role), size });
          y = base + Math.round(size * 0.35);
        }
      };
      put("kicker", kicker, sz(34));
      // the title shrinks to one line down to 56 px, then wraps (never below 40 px)
      let ts = sz(story ? 112 : 92);
      while (ts > 56 && measure(title, ts, "title") > maxW) ts -= 4;
      put("title", title, Math.max(40, ts));
      y += sz(20);
      for (const it of items.slice(0, n)) {
        put("label", it.label, sz(54));
        put("line", it.line, sz(34));
        put("source", it.source, sz(24));
        y += sz(24);
      }
      // footer pinned to the bottom of the safe area
      const linkSize = sz(30), ctaSize = sz(46);
      const linkBase = bottom - Math.round(linkSize * 0.3);
      const ctaBase = linkBase - linkSize - Math.round(ctaSize * 0.5);
      const foot = [
        { role: "cta", text: cta, x: left, y: ctaBase, w: measure(cta, ctaSize, "cta"), size: ctaSize },
        { role: "link", text: link, x: left, y: linkBase, w: measure(link, linkSize, "link"), size: linkSize },
      ];
      last = { w: W, h: H, map, boxes: [...boxes, ...foot] };
      const fits = y + sz(16) <= ctaBase - ctaSize && foot.every((b) => b.w <= maxW);
      if (fits) return last;
    }
    if (!items.length) break;
  }
  return last;
}

/** Draw a card into a canvas. deps: {renderMap(canvas2dCtx, box) → Promise, layoutOpts, colors?} */
export async function drawShareCard(format, { renderMap, layoutOpts }) {
  const [W, H] = SIZES[format];
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const FONT = '"Noto Sans Devanagari", -apple-system, "Segoe UI", system-ui, sans-serif';
  const SERIF = '"Palatino Linotype", Palatino, Georgia, "Noto Sans Devanagari", serif';
  await document.fonts?.load?.(`48px "Noto Sans Devanagari"`).catch(() => {});
  const style = { kicker: ["#c9a45c", FONT, ""], title: ["#ecd08e", SERIF, "bold "], label: ["#ecd08e", SERIF, ""],
    line: ["#efe4c6", FONT, ""], source: ["#b9ab88", FONT, ""], cta: ["#ffffff", FONT, "bold "], link: ["#c9a45c", FONT, ""] };
  const fontOf = (role, size) => { const [, family, weight] = style[role] || style.line; return `${weight}${size}px ${family}`; };
  const measure = (text, size, role) => { ctx.font = fontOf(role, size); return ctx.measureText(text).width; };
  const l = cardLayout(format, { ...layoutOpts, measure });
  ctx.fillStyle = "#0b1520";
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect?.(l.map.x, l.map.y, l.map.w, l.map.h, 24) ?? ctx.rect(l.map.x, l.map.y, l.map.w, l.map.h);
  ctx.clip();
  await renderMap(ctx, l.map);
  ctx.restore();
  ctx.strokeStyle = "#c9a45c";
  ctx.lineWidth = 3;
  ctx.strokeRect(l.map.x, l.map.y, l.map.w, l.map.h);
  ctx.textBaseline = "alphabetic";
  for (const b of l.boxes) {
    ctx.fillStyle = (style[b.role] || style.line)[0];
    ctx.font = fontOf(b.role, b.size);
    ctx.fillText(b.text, b.x, b.y);
  }
  return new Promise((res) => canvas.toBlob(res, "image/png"));
}

/**
 * Share the card. The PNG must already exist when the tap happens: iOS Safari only allows navigator.share inside the
 * tap's short user activation. If file sharing is missing or refused, show(blob, url) displays the image to
 * long-press-save (iOS saves a download to Files, not Photos, so no download fallback). → "shared"|"cancelled"|"shown"
 */
export async function shareOrShow(blob, url, filename, { nav = globalThis.navigator, show }) {
  const file = typeof File === "function" ? new File([blob], filename, { type: "image/png" }) : null;
  if (file && nav?.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], url });
      return "shared";
    } catch (e) {
      if (e?.name === "AbortError") return "cancelled";
    }
  }
  show(blob, url);
  return "shown";
}

/** The fallback sheet: the card image (long-press to save) and a copy-link button. */
export function showCardSheet(blob, url, { saveHint = "Long-press the image to save it", copyLabel = "Copy link", closeLabel = "Close" } = {}) {
  const src = URL.createObjectURL(blob);
  const el = document.createElement("div");
  el.className = "jg-landing jg-sheet";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.innerHTML = `<div class="jg-box"><img class="jg-card-img" alt=""><p class="jg-hint"></p>
    <div class="jg-actions"><button class="btn jg-copy"></button><button class="btn jg-x"></button></div></div>`;
  el.querySelector("img").src = src;
  el.querySelector(".jg-hint").textContent = saveHint;
  const copy = el.querySelector(".jg-copy"), x = el.querySelector(".jg-x");
  copy.textContent = copyLabel;
  x.textContent = closeLabel;
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(url); copy.textContent = "✓"; } catch { copy.textContent = url; }
  };
  const close = () => { URL.revokeObjectURL(src); el.remove(); document.removeEventListener("keydown", onKey, true); };
  const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  document.addEventListener("keydown", onKey, true);
  x.onclick = close;
  document.body.appendChild(el);
  x.focus();
  return close;
}
