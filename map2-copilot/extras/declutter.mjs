// Greedy label declutter: highest priority first, each label tries offsets
// 0, +step, -step, +2step ... (vertical, then horizontal) up to maxShift.
export function declutter(items, opts = {}) {
  const { pad = 6, step = 14, maxShift = 120 } = opts;
  const hit = (a, b) =>
    a.x - pad < b.x + b.w + pad && b.x - pad < a.x + a.w + pad &&
    a.y - pad < b.y + b.h + pad && b.y - pad < a.y + a.h + pad;
  const offsets = [0];
  for (let k = 1; k * step <= maxShift; k++) offsets.push(k * step, -k * step);

  const placed = [];
  const out = new Map();
  const order = items.map((it, i) => [it, i]).sort((a, b) => (b[0].priority - a[0].priority) || (a[1] - b[1]));
  for (const [it] of order) {
    let spot = null;
    const tryAt = (x, y) => {
      if (spot) return;
      const box = { x, y, w: it.w, h: it.h };
      if (!placed.some((p) => hit(box, p))) spot = box;
    };
    for (const dy of offsets) tryAt(it.x, it.y + dy);
    for (const dx of offsets) tryAt(it.x + dx, it.y);
    const box = spot || { x: it.x, y: it.y, w: it.w, h: it.h };
    placed.push(box);
    out.set(it, { id: it.id, x: box.x, y: box.y, shifted: box.x !== it.x || box.y !== it.y });
  }
  return items.map((it) => out.get(it));
}
