import test from 'node:test';
import assert from 'node:assert/strict';
import { declutter } from './declutter.mjs';
import { runwayOf, RUNWAY_COLORS } from './theme.mjs';

const pad = 6;
const overlap = (a, b, w, h) =>
  a.x - pad < b.x + w + pad && b.x - pad < a.x + w + pad && a.y - pad < b.y + h + pad && b.y - pad < a.y + h + pad;

test('empty input', () => assert.deepEqual(declutter([]), []));

test('identical boxes: second is moved', () => {
  const r = declutter([
    { id: 'a', x: 100, y: 100, w: 60, h: 14, priority: 2 },
    { id: 'b', x: 100, y: 100, w: 60, h: 14, priority: 1 },
  ]);
  assert.equal(r[0].shifted, false);
  assert.equal(r[1].shifted, true);
  assert.ok(r[1].x !== 100 || r[1].y !== 100);
});

test('six boxes at one point do not overlap', () => {
  const items = Array.from({ length: 6 }, (_, i) => ({ id: 'k' + i, x: 200, y: 200, w: 60, h: 14, priority: i }));
  const r = declutter(items);
  assert.equal(r.length, 6);
  for (let i = 0; i < r.length; i++)
    for (let j = i + 1; j < r.length; j++) assert.ok(!overlap(r[i], r[j], 60, 14), `${i} vs ${j}`);
});

test('higher priority keeps its spot regardless of input order', () => {
  const r = declutter([
    { id: 'low', x: 10, y: 10, w: 50, h: 12, priority: 1 },
    { id: 'high', x: 10, y: 10, w: 50, h: 12, priority: 9 },
  ]);
  assert.equal(r.find((o) => o.id === 'high').shifted, false);
  assert.equal(r.find((o) => o.id === 'low').shifted, true);
});

test('theme: runwayOf and colors', () => {
  assert.equal(runwayOf('BOMOX 3X'), '34L');
  assert.equal(runwayOf('BOMOX 2W'), '34C');
  assert.equal(runwayOf('34C_BOMOX2W_A320'), '34C');
  assert.equal(runwayOf('34L_KAROX3X_B77W'), '34L');
  assert.equal(runwayOf('xyz'), null);
  assert.equal(RUNWAY_COLORS['34C'], '#168d9b');
});
