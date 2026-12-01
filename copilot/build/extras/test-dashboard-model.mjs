import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildModel, scale, runwayTable, BASIS } from './dashboard-model.mjs';

const idx = JSON.parse(readFileSync(new URL('../../../map2-copilot/scenarios/index.json', import.meta.url), 'utf8'));
const R = Math.round;

test('baseline', () => {
  const m = buildModel(idx, { fleet: false, runway: false });
  assert.equal(R(m.perDay.fuelKg), 651523);
  assert.equal(R(m.perDay.res65PerDep), 53728);
  assert.equal(m.goalShare, 0);
  assert.equal(R(m.perDay.departures), 425);
});

test('fleet only', () => {
  const m = buildModel(idx, { fleet: true, runway: false });
  assert.equal(R(m.perDay.fuelKg), 615909);
  assert.equal(R(m.perDay.res65PerDep), 42912);
  assert.equal(m.savings.runwayCo2Kg, 0);
  assert.ok(m.savings.fleetCo2Kg > 0);
});

test('runway only', () => {
  const m = buildModel(idx, { fleet: false, runway: true });
  assert.equal(R(m.perDay.fuelKg), 644095);
  assert.equal(R(m.perDay.res65PerDep), 53719);
  assert.ok(m.savings.runwayCo2Kg > 0);
  assert.equal(m.savings.fleetCo2Kg, 0);
});

test('both', () => {
  const m = buildModel(idx, { fleet: true, runway: true });
  assert.equal(R(m.perDay.fuelKg), 610266);
  assert.equal(R(m.perDay.res65PerDep), 43189);
  assert.equal(m.goalShare.toFixed(3), '0.211');
  assert.ok(m.savings.runwayCo2Kg > 0);
  assert.equal(m.savings.nightCo2Kg, 0);
  const saved = m.base.co2Kg - m.perDay.co2Kg;
  assert.ok(Math.abs(m.savings.fleetCo2Kg + m.savings.runwayCo2Kg - saved) < 1e-6);
});

test('scale', () => {
  const m = buildModel(idx, { fleet: false, runway: false });
  assert.ok(Math.abs(scale(m.perDay, 'year').departures - 425 * 365) < 1e-6);
  assert.ok(Math.abs(scale(m.perDay, 'month').fuelKg - m.perDay.fuelKg * BASIS.daysPerMonth) < 1e-6);
  assert.equal(scale(m.perDay, 'day').fuelKg, m.perDay.fuelKg);
});

test('runwayTable', () => {
  const a = runwayTable(idx, 'A320');
  assert.equal(a.length, 3);
  assert.deepEqual(a.map((r) => r.exits), [['BOMOX', 'DATAP', 'EGREP', 'ISLAM', 'MIGDA'], ['EGPOB', 'RIBAM'], ['KAROX']]);
  assert.ok(a.every((r) => r.verdict === '34L better on both'));
  assert.ok(runwayTable(idx, 'B77W').every((r) => r.verdict === 'fuel vs residents'));
  assert.ok(runwayTable(idx, 'A20N').every((r) => r.verdict === 'fuel vs residents'));
});
