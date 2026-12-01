export const RUNWAY_COLORS = { '34C': '#168d9b', '34L': '#bb4b76', '34R': '#aa7519' };

// Runway of a route / SID name or scenario id: literal 34C/34L/34R, else SID suffix 2W (34C) / 3X (34L).
export function runwayOf(name) {
  const s = String(name ?? '').toUpperCase();
  const lit = s.match(/34[CLR]/);
  if (lit) return lit[0];
  if (/2W/.test(s)) return '34C';
  if (/3X/.test(s)) return '34L';
  return null;
}
