/** Keeps something inside the window. If there is not enough room, its beginning stays visible. */
export function clamp(position: number, max: number): number {
  return Math.max(0, Math.min(position, max));
}
