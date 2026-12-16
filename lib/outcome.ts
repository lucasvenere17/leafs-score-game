/** "W", "L" or "OTL" plus a CSS class, from the Leafs' point of view. */
export function outcome(leafsScore: number, oppScore: number, lastPeriodType: string | null) {
  if (leafsScore > oppScore) return { label: "W", cls: "w" };
  if (lastPeriodType === "OT" || lastPeriodType === "SO") return { label: "OTL", cls: "otl" };
  return { label: "L", cls: "l" };
}
export const suffix = (lp: string | null) => (lp === "OT" ? " OT" : lp === "SO" ? " SO" : "");
