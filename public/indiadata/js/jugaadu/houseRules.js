// jugaadu: house rules applied to upstream's lenses.json when it loads (spec rev 3, item 6).
// Neutral colour ramps (no red = bad) and no disasters lens (spec non-goal). The numbers themselves are untouched.

// Sequential, colour-blind-safe, no red: deep teal → gold → cream.
export const NEUTRAL_RAMP = ["#0f2230", "#1d4a5a", "#2f7a78", "#6fa86a", "#d6c25a", "#fff3c4"];
export const DROPPED_LENSES = new Set(["quakes", "quake_max", "disasters"]);

const isReddish = (hex) => {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return r > 120 && r > g * 1.35 && r > b * 1.35;
};

export function applyHouseRules(file) {
  if (!file || !Array.isArray(file.lenses)) return file;
  const lenses = file.lenses
    .filter((l) => !DROPPED_LENSES.has(l.id))
    .map((l) => {
      if (!Array.isArray(l.ramp) || !(l.higher_is === "good" || l.higher_is === "bad" || l.ramp.some(isReddish))) return l;
      return { ...l, ramp: NEUTRAL_RAMP, higher_is: "neutral" };
    });
  return { ...file, lenses };
}
