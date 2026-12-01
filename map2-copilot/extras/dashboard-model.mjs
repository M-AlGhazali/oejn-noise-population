export const BASIS = {
  departuresPerDay: 425,
  daysPerMonth: 30.4,
  daysPerYear: 365,
  runwaySplit: { '34C': 0.88, '34L': 0.12 },
  mix: { A320: 70 / 207, A20N: 65 / 207, B77W: 72 / 207 },
  co2PerKgFuel: 3.16,
  runwayShare: 0.2,
  sansTarget: 0.30,
};

const GROUPS = [['BOMOX', 'DATAP', 'EGREP', 'ISLAM', 'MIGDA'], ['EGPOB', 'RIBAM'], ['KAROX']];

const exitOf = (r) => r.sid.split(' ')[0];

function lookup(index) {
  const map = new Map();
  for (const r of index.scenarios) map.set(`${r.runway}|${exitOf(r)}|${r.aircraft}`, r);
  return map;
}

// Flows: [{runway, exit, aircraft, n}] departures per day, optionally with the fleet swap applied.
function flows(index, fleet, basis) {
  const exits = [...new Set(index.scenarios.map(exitOf))];
  const out = [];
  for (const rwy of Object.keys(basis.runwaySplit)) {
    for (const [ac, m] of Object.entries(basis.mix)) {
      for (const ex of exits) {
        out.push({
          runway: rwy,
          exit: ex,
          aircraft: fleet && ac === 'A320' ? 'A20N' : ac,
          n: (basis.departuresPerDay * basis.runwaySplit[rwy] * m) / exits.length,
        });
      }
    }
  }
  return out;
}

function applyRunway(fl, basis) {
  const out = [];
  for (const f of fl) {
    if (f.runway === '34C' && (f.aircraft === 'A320' || f.aircraft === 'A20N')) {
      out.push({ ...f, n: f.n * (1 - basis.runwayShare) });
      out.push({ ...f, runway: '34L', n: f.n * basis.runwayShare });
    } else out.push(f);
  }
  return out;
}

function total(fl, rec, basis) {
  let departures = 0, fuelKg = 0, res = 0;
  for (const f of fl) {
    const r = rec.get(`${f.runway}|${f.exit}|${f.aircraft}`);
    if (!r) throw new Error(`no scenario for ${f.runway} ${f.exit} ${f.aircraft}`);
    departures += f.n;
    fuelKg += f.n * r.to10k.fuel_kg;
    res += f.n * r.residents['65'];
  }
  return { departures, fuelKg, co2Kg: fuelKg * basis.co2PerKgFuel, res65PerDep: res / departures };
}

export function buildModel(index, levers, basis = BASIS) {
  const rec = lookup(index);
  const base = total(flows(index, false, basis), rec, basis);
  const fleetFlows = flows(index, !!levers.fleet, basis);
  const afterFleet = levers.fleet ? total(fleetFlows, rec, basis) : base;
  const perDay = levers.runway ? total(applyRunway(fleetFlows, basis), rec, basis) : afterFleet;
  return {
    perDay,
    base: { fuelKg: base.fuelKg, co2Kg: base.co2Kg, res65PerDep: base.res65PerDep },
    savings: {
      fleetCo2Kg: base.co2Kg - afterFleet.co2Kg,
      runwayCo2Kg: levers.runway ? afterFleet.co2Kg - perDay.co2Kg : 0,
      nightCo2Kg: 0,
    },
    goalShare: (base.co2Kg - perDay.co2Kg) / base.co2Kg / basis.sansTarget,
  };
}

export function scale(perDay, period) {
  const k = period === 'year' ? BASIS.daysPerYear : period === 'month' ? BASIS.daysPerMonth : 1;
  return { ...perDay, departures: perDay.departures * k, fuelKg: perDay.fuelKg * k, co2Kg: perDay.co2Kg * k };
}

export function runwayTable(index, aircraft) {
  const rec = lookup(index);
  return GROUPS.map((exits) => {
    const side = (rwy) => {
      const v = exits.map((ex) => {
        const r = rec.get(`${rwy}|${ex}|${aircraft}`);
        if (!r) throw new Error(`no scenario for ${rwy} ${ex} ${aircraft}`);
        return { fuelKg: r.to10k.fuel_kg, res65: r.residents['65'] };
      });
      if (v.some((x) => x.fuelKg !== v[0].fuelKg || x.res65 !== v[0].res65)) {
        throw new Error(`exits ${exits.join(',')} do not share values on ${rwy} ${aircraft}`);
      }
      return v[0];
    };
    const c = side('34C');
    const l = side('34L');
    const lBetter = l.fuelKg < c.fuelKg && l.res65 < c.res65;
    const cBetter = c.fuelKg < l.fuelKg && c.res65 < l.res65;
    const verdict = lBetter ? '34L better on both' : cBetter ? '34C better on both' : 'fuel vs residents';
    return { group: exits[0], exits, c, l, verdict };
  });
}
