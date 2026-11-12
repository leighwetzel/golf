// Pure helpers (no browser), so they can be tested on their own.

// "8:00", "08:00", "8:00am", "1:30 pm", "13:30" -> minutes after midnight
export function toMinutes(text) {
  const m = String(text).trim().toLowerCase().match(/^(\d{1,2}):(\d{2})\s*([ap]m)?$/);
  if (!m) throw new Error(`Can't read time "${text}"`);
  let h = Number(m[1]);
  const min = Number(m[2]);
  if (m[3] === 'pm' && h < 12) h += 12;
  if (m[3] === 'am' && h === 12) h = 0;
  if (h > 23 || min > 59) throw new Error(`Can't read time "${text}"`);
  return h * 60 + min;
}

export function fmt(minutes) {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  const ap = h >= 12 ? 'pm' : 'am';
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}${ap}`;
}

// Exact time first, then 10/20/30 minutes off. Ties go LATER (Rick's preference).
export const OFFSETS = [0, 10, -10, 20, -20, 30, -30];

// Text of one tee time tile, e.g. "9:20am\nFRONT\n18\n4" -> {minutes, holes, spots}
export function parseTile(text) {
  const t = String(text).replace(/\s+/g, ' ').trim();
  const tm = t.match(/(\d{1,2}:\d{2})\s*([ap]m)/i);
  if (!tm) return null;
  const rest = t.replace(tm[0], ' ');
  const nums = (rest.match(/\b\d+\b/g) || []).map(Number);
  const holes = nums.find((n) => n === 9 || n === 18) ?? null;
  const afterHoles = holes == null ? nums : nums.slice(nums.indexOf(holes) + 1);
  const spots = afterHoles.length ? afterHoles[afterHoles.length - 1] : null;
  return { minutes: toMinutes(`${tm[1]}${tm[2]}`), holes, spots };
}

// tiles: [{minutes, holes, spots, ...}] -> best tile or null
export function pickTile(tiles, wantedMinutes, players) {
  for (const off of OFFSETS) {
    const hit = tiles.find(
      (t) => t.minutes === wantedMinutes + off && t.holes === 18 && t.spots >= players,
    );
    if (hit) return { ...hit, offset: off };
  }
  return null;
}
