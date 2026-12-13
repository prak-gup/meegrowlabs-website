// jugaadu: Reels capture scripts. A script is a list of timed camera shots over the map, rendered frame by frame
// (not in real time) at 1080×1920 for Instagram Reels / YouTube Shorts.
//
//   {"fps": 30, "shots": [{"t0": 0, "t1": 3, "from": TARGET, "to": TARGET, "ease": "inOut", "overlay": {...}}]}
//   TARGET = {"district": geoid} | {"state": fips} | {"at": [x km, y km, zoom]}, each with an optional "zoom"
//   zoom = hex radius in css px (as the trailer stage's rpx); overlay is passed through to the page (title, card…).
import { stateOfDistrict } from "./landing.js";

export const REEL_SIZE = [1080, 1920];
const ZOOM = { district: 34, state: 12, at: 6 };
const EASE = {
  linear: (t) => t,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  out: (t) => 1 - (1 - t) ** 3,
};

function centroid(w, pick) {
  let x = 0, y = 0, n = 0;
  for (let i = 0; i < w.raw.county.length; i++) {
    if (pick(i)) { x += w.grid.cx(i); y += w.grid.cy(i); n++; }
  }
  return n ? [x / n, y / n] : null;
}

/** TARGET → [x, y, zoom]. Districts with no cells of their own use their state's centre. */
export function resolveTarget(w, t) {
  if (Array.isArray(t?.at)) return [t.at[0], t.at[1], t.zoom ?? t.at[2] ?? ZOOM.at];
  if (t?.district != null) {
    const ci = w.raw.counties.findIndex((c) => c.geoid === String(t.district));
    if (ci < 0) throw new Error(`unknown district ${t.district}`);
    const own = centroid(w, (i) => w.raw.county[i] === ci);
    const si = stateOfDistrict(w, ci);
    const c = own || (si >= 0 && centroid(w, (i) => w.raw.owner[i] === si));
    if (!c) throw new Error(`unknown district ${t.district}: no cells and no state`);
    return [c[0], c[1], t.zoom ?? ZOOM.district];
  }
  if (t?.state != null) {
    const si = w.raw.states.findIndex((s) => s.fips === String(t.state).padStart(2, "0"));
    const c = si >= 0 && centroid(w, (i) => w.raw.owner[i] === si);
    if (!c) throw new Error(`unknown state ${t.state}`);
    return [c[0], c[1], t.zoom ?? ZOOM.state];
  }
  throw new Error(`bad target ${JSON.stringify(t)}`);
}

/** Validate and resolve a script. resolve(TARGET) → [x, y, zoom]. */
export function parseReelScript(json, resolve) {
  const shots = json?.shots;
  if (!Array.isArray(shots) || !shots.length) throw new Error("reel script: shots must be a non-empty list");
  const out = shots.map((s, i) => {
    if (!(Number.isFinite(s.t0) && Number.isFinite(s.t1) && s.t1 > s.t0)) throw new Error(`shot ${i}: needs t0 < t1`);
    if (s.ease && !EASE[s.ease]) throw new Error(`shot ${i}: unknown ease ${s.ease}`);
    return { t0: s.t0, t1: s.t1, from: resolve(s.from), to: resolve(s.to ?? s.from), ease: s.ease || "inOut", overlay: s.overlay || null };
  }).sort((a, b) => a.t0 - b.t0);
  for (let i = 1; i < out.length; i++) {
    if (out[i].t0 < out[i - 1].t1) throw new Error(`shots ${i - 1} and ${i} overlap`);
  }
  const beats = (json.beats || []).map((b, i) => {
    if (!(Number.isFinite(b.t0) && Number.isFinite(b.t1) && b.t1 > b.t0)) throw new Error(`beat ${i}: needs t0 < t1`);
    if (!BEAT_KINDS.includes(b.kind)) throw new Error(`beat ${i}: unknown beat kind ${b.kind}`);
    return { ...b };
  }).sort((a, b) => a.t0 - b.t0);
  return { fps: json.fps || 30, size: [...REEL_SIZE], shots: out, beats, duration: out[out.length - 1].t1 };
}

/** Camera at time t (s). Gaps between shots hold the previous shot's end; zoom moves geometrically. */
export function cameraAt(script, t) {
  const S = script.shots;
  let k = S.findIndex((s) => t < s.t1);
  if (k < 0) k = S.length - 1;
  if (t < S[k].t0 && k > 0) k -= 1; // in a gap: hold the previous shot
  const s = S[k];
  const p = Math.max(0, Math.min(1, (t - s.t0) / (s.t1 - s.t0)));
  const e = EASE[s.ease](p);
  const [x0, y0, z0] = s.from, [x1, y1, z1] = s.to;
  return { x: x0 + (x1 - x0) * e, y: y0 + (y1 - y0) * e, zoom: z0 * (z1 / z0) ** e, overlay: s.overlay, shot: k, p };
}

// Beats: timed overlays drawn on top of the camera (they may overlap). The page draws them; layout and timing live here.
export const BEAT_KINDS = ["split", "counter", "slam", "dots", "areas", "pulse", "pops", "caption", "endcard"];

/** Active beats at time t (t0 inclusive, t1 exclusive), each with p = local progress 0..1. */
export function beatsAt(script, t) {
  return (script.beats || []).filter((b) => t >= b.t0 && t < b.t1).map((b) => ({ ...b, p: (t - b.t0) / (b.t1 - b.t0) }));
}

/** 1055450 → "10,55,450" (Indian lakh/crore grouping). */
export function formatIndian(n) {
  const s = String(Math.round(Math.abs(n)));
  const head = s.slice(0, -3), tail = s.slice(-3);
  return (n < 0 ? "-" : "") + (head ? head.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + tail : tail);
}

/** Rolling counter: eases out from 0 and lands on the exact value at p = 0.7, then holds. */
export function countAt(value, p) {
  const q = Math.min(1, Math.max(0, p) / 0.7);
  return q >= 1 ? value : Math.round(value * (1 - (1 - q) ** 3));
}

/** Slam-in scale: 3× at p = 0, overshoots a little, settled at 1 by p = 0.35. */
export function slamScale(p) {
  const q = Math.min(1, Math.max(0, p) / 0.35);
  if (q >= 1) return 1;
  return 1 + 2 * (1 - q) ** 3 * Math.cos(q * Math.PI * 1.5);
}

/** n deterministic points inside box (mulberry32 from seed). */
export function dotLayout(n, box, seed = 1) {
  let a = seed >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: n }, () => [box.x + rnd() * box.w, box.y + rnd() * box.h]);
}
