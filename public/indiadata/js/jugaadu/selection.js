// jugaadu: what the URL state should select. p: {city, sIdx, dIdx, d}; sel: {city, state, district} (current).
// → "city" | "district" | "state" | "clear" | null (nothing to change)
export function selectionAction(p, sel) {
  if (p.city) return p.city !== sel.city ? "city" : null;
  if (p.dIdx >= 0) return p.d !== sel.district ? "district" : null;
  if (p.sIdx >= 0) return p.sIdx !== sel.state || sel.district ? "state" : null; // leaving a district for its state
  return sel.city || sel.state != null ? "clear" : null;
}
