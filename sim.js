// All lengths are nominal inches: a full block plus its mortar joint is 16 x 8 x 8.
const M = 8, FULL = 16, JOINT = 0.375, KERF = 0.125, MIN_PIECE = 4, COURSES = 12, HEAD = 11;
const BLOCK = FULL - JOINT, EPS = 1e-6;

// Every position below is a whole number of 8-inch modules.
function buildPlan(nudge = () => 0, nudgeOpening = nudge) {
  const at = (modules) => modules * M + nudge();
  const opening = (id, kind, pos, width, sill = 0) =>
    ({ id, kind, pos: pos * M + nudgeOpening(), width: width * M, sill });
  const W = at(48), H = at(42);
  const partition = at(26), bed1 = at(16), bed2 = at(25);
  const right = partition + M;
  const walls = [
    { id: 'front', name: 'Front wall', x: 0, y: H - M, dir: 'h', len: W, corner: 0,
      openings: [opening('d1', 'door', 4, 5), opening('w1', 'window', 15, 6, 4), opening('w2', 'window', 34, 6, 4)] },
    { id: 'back', name: 'Back wall', x: 0, y: 0, dir: 'h', len: W, corner: 0,
      openings: [opening('w3', 'window', 8, 6, 5), opening('w4', 'window', 34, 6, 4)] },
    { id: 'left', name: 'Left wall', x: 0, y: 0, dir: 'v', len: H, corner: 1,
      openings: [opening('d2', 'door', 12, 5), opening('w5', 'window', 25, 6, 4)] },
    { id: 'right', name: 'Right wall', x: W - M, y: 0, dir: 'v', len: H, corner: 1,
      openings: [opening('w6', 'window', 6, 4, 4), opening('w7', 'window', 20, 3, 8), opening('w8', 'window', 32, 4, 4)] },
    { id: 'spine', name: 'Interior: long wall', x: partition, y: 0, dir: 'v', from: M, len: H - M,
      openings: [opening('d3', 'door', 10, 5), opening('d4', 'door', 19, 4), opening('d5', 'door', 27, 5)] },
    { id: 'bath1', name: 'Interior: bath, back side', x: 0, y: bed1, dir: 'h', from: right, len: W - M, openings: [] },
    { id: 'bath2', name: 'Interior: bath, front side', x: 0, y: bed2, dir: 'h', from: right, len: W - M, openings: [] },
  ];
  const room = (name, x0, y0, x1, y1) => ({ name, x0, y0, x1, y1 });
  return { W, H, walls, rooms: [
    room('Kitchen + living', M, M, partition, H - M),
    room('Bedroom 1', right, M, W - M, bed1),
    room('Bath + laundry', right, bed1 + M, W - M, bed2),
    room('Bedroom 2', right, bed2 + M, W - M, H - M),
  ] };
}

// Solid stretches of one course, with corner blocks alternating between the two walls.
function solids(wall, course) {
  let start = wall.from ?? 0, end = wall.len;
  if (wall.corner !== undefined && course % 2 !== wall.corner) { start += M; end -= M; }
  const gaps = wall.openings.filter((o) => course >= o.sill && course < HEAD).sort((a, b) => a.pos - b.pos);
  const out = [];
  for (const gap of gaps) { out.push([start, gap.pos]); start = gap.pos + gap.width; }
  out.push([start, end]);
  return out.filter(([a, b]) => b - a > EPS);
}

function laySegment([a, b], phase, flex) {
  const edges = [a];
  for (let j = phase + Math.ceil((a - phase + EPS) / FULL) * FULL; j < b - EPS; j += FULL) edges.push(j);
  edges.push(b);
  let units = edges.slice(1).map((e, i) => ({ a: edges[i], b: e }));
  let budget = units.length * flex;
  const size = (u) => u.b - u.a;
  const miss = (u) => Math.min(...[0, M, FULL].map((s) => Math.abs(size(u) - s)));
  units.forEach((u) => { u.type = 'cut'; });
  for (const u of [...units].sort((p, q) => miss(p) - miss(q))) {
    if (miss(u) > budget + EPS) continue;
    budget -= miss(u);
    u.type = size(u) < MIN_PIECE ? 'gone' : size(u) < 12 ? 'half' : 'full';
  }
  if (units.length > 1) {
    const last = units.length - 1;
    for (const [i, n] of [[0, 1], [last, last - 1]]) {
      const u = units[i], next = units[n];
      if (u.type === 'gone') { if (i === 0) next.a = u.a; else next.b = u.b; }
      // A sliver is too weak to lay, so it and its neighbour become two usable pieces.
      else if (u.type === 'cut' && size(u) < MIN_PIECE && next.type === 'full') {
        const shift = i === 0 ? MIN_PIECE : -MIN_PIECE;
        if (i === 0) { u.b += shift; next.a += shift; } else { u.a += shift; next.b += shift; }
        next.type = 'cut';
      }
    }
  }
  return spreadJoints(units.filter((u) => u.type !== 'gone'));
}

// Whatever the cuts don't absorb is shared evenly across the mortar joints of the uncut blocks.
function spreadJoints(units) {
  const standard = { full: FULL, half: M };
  const whole = units.filter((u) => standard[u.type]);
  const drift = whole.reduce((s, u) => s + u.b - u.a - standard[u.type], 0) / (whole.length || 1);
  let x = units[0]?.a;
  return units.map((u) => {
    const a = x;
    x += standard[u.type] ? standard[u.type] + drift : u.b - u.a;
    return { a, b: x, type: u.type };
  });
}

// The mason dry-lays each wall and picks the starting offset that needs the fewest cuts.
function layWall(wall, flex) {
  const edges = new Set();
  for (let c = 0; c < COURSES; c++) solids(wall, c).flat().forEach((e) => edges.add(((e % M) + M) % M));
  let best;
  for (const residue of edges) for (const phase of [residue, residue + M]) {
    const courses = Array.from({ length: COURSES }, (_, c) =>
      solids(wall, c).flatMap((s) => laySegment(s, phase + (c % 2) * M, flex)));
    const all = courses.flat();
    const score = all.filter((u) => u.type === 'cut').length * 1000 + all.filter((u) => u.type === 'half').length;
    if (!best || score < best.score) best = { score, courses };
  }
  return { ...wall, courses: best.courses };
}

function tally(walls) {
  const units = [];
  for (let c = 0; c < COURSES; c++) walls.forEach((w) => units.push(...w.courses[c]));
  const count = (t) => units.filter((u) => u.type === t).length;
  const cuts = units.filter((u) => u.type === 'cut').map((u) => u.b - u.a - JOINT);
  const offcuts = [];
  let reusedBuys = 0;
  for (const need of cuts) {
    const fit = offcuts.filter((o) => o >= need - EPS).sort((p, q) => p - q)[0];
    let stock = BLOCK;
    if (fit === undefined) reusedBuys++; else { offcuts.splice(offcuts.indexOf(fit), 1); stock = fit; }
    const rest = stock - need - KERF;
    if (rest >= MIN_PIECE - JOINT) offcuts.push(rest);
  }
  const used = cuts.reduce((s, n) => s + n, 0) / BLOCK;
  return { full: count('full'), half: count('half'), cuts: cuts.length, cutStockReused: reusedBuys, units: units.length,
    wasteTossed: cuts.length - used, wasteReused: reusedBuys - used,
    bought: count('full') + count('half') / 2 + cuts.length };
}

function simulate(plan, flex = 0.125) {
  const walls = plan.walls.map((w) => layWall(w, flex));
  addBars(walls);
  return { plan, walls, stats: { ...tally(walls), ...tallySteel(walls) } };
}

const CORE = 4, BAR_SPACING = 48, BAR_REACH = 8, CORE_SLACK = 2, GROUTED = HEAD;

// A whole core sits 4 inches in from a factory end, so a cut piece keeps at most its uncut end's core.
function hasCore(unit, x) {
  if (unit.b - unit.a < 7.5) return false;
  return Math.min(Math.abs(x - unit.a - CORE), Math.abs(unit.b - CORE - x)) <= CORE_SLACK + EPS;
}

function blockedCourses(wall, x) {
  const out = [];
  for (let c = 0; c < GROUTED; c++) {
    const unit = wall.courses[c].find((u) => x > u.a && x < u.b);
    if (unit && !hasCore(unit, x)) out.push(c);
  }
  return out;
}

// One extra bar costs the crew about as much as clearing this many blocked cores.
const BAR_WEIGHT = 12;

// Corner bars are fixed. Other end bars can slide within reach to line up with cores or save a bar between them.
function barsBetween(wall, from, to, fromFixed, toFixed, test) {
  let best;
  for (let i = 0; i <= (fromFixed ? 0 : BAR_REACH); i++) for (let j = 0; j <= (toFixed ? 0 : BAR_REACH); j++) {
    const a = from + i, b = to - j, gap = b - a;
    if (gap < 0) continue;
    const xs = gap < CORE ? [a] : [a, b];
    const spaces = Math.ceil((gap - EPS) / BAR_SPACING);
    for (let n = 1; n < spaces; n++) xs.push(a + Math.round(gap * n / spaces / M) * M);
    const bars = xs.map((x) => ({ x, blocked: test(x) }));
    const score = bars.length * BAR_WEIGHT + bars.reduce((s, r) => s + r.blocked.length, 0) + (i + j) / 100;
    if (!best || score < best.score) best = { score, bars };
  }
  if (fromFixed) best.bars.find((r) => r.x === from).corner = true;
  if (toFixed) best.bars.find((r) => r.x === to).corner = true;
  return best.bars;
}

function addBars(walls) {
  for (const wall of walls) {
    const seen = new Map();
    const test = (x) => { if (!seen.has(x)) seen.set(x, blockedCourses(wall, x)); return seen.get(x); };
    const corner = wall.corner !== undefined;
    const openings = [...wall.openings].sort((a, b) => a.pos - b.pos);
    const edges = [wall.from ?? 0, ...openings.flatMap((o) => [o.pos, o.pos + o.width]), wall.len];
    wall.bars = [];
    for (let i = 0; i < edges.length; i += 2) {
      wall.bars.push(...barsBetween(wall, edges[i] + CORE, edges[i + 1] - CORE, corner && i === 0, corner && i === edges.length - 2, test));
    }
    wall.bars.sort((a, b) => a.x - b.x);
  }
}

// Each corner bar is drawn on two walls but is one bar, so it is counted on the front and back only.
function tallySteel(walls) {
  let bars = 0, blocked = 0, beamFeet = 0;
  for (const wall of walls) {
    beamFeet += (wall.len - (wall.from ?? 0)) / 12;
    for (const bar of wall.bars) {
      if (!(bar.corner && wall.corner === 1)) bars++;
      blocked += bar.blocked.length;
    }
  }
  return { bars, blocked, beamFeet };
}

function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const nudger = (seed) => { const r = seeded(seed); return () => Math.floor(r() * 9) - 4; };
const offGrid = (seed) => buildPlan(nudger(seed));

const BAR_FEET = 10, GROUTED_FEET = GROUTED * M / 12, CORE_GROUT = 0.21, BEAM_GROUT = 0.25, BEAM_LAP = 1.1, BEAM_MINUTES = 0.5;

// One house's counts, in the order costOf reads them.
const countsOf = (s) => [s.full, s.half, s.cuts, s.cutStockReused, s.bars, s.blocked, s.beamFeet];

function costOf([full, half, cuts, cutStockReused, bars, blocked, beamFeet], a) {
  const stock = cuts - (cuts - cutStockReused) * a.reuse;
  const blocks = full + half + stock;
  const material = (full + stock) * a.block + half * a.half;
  const steelFeet = bars * BAR_FEET + beamFeet * BEAM_LAP;
  const groutYards = (bars * GROUTED_FEET * CORE_GROUT + beamFeet * BEAM_GROUT) / 27;
  const steel = steelFeet * a.rebar + groutYards * a.grout;
  const layHours = (full + half + cuts) / a.rate * 8, cutHours = cuts * a.minutes / 60;
  const steelHours = (bars * a.barMinutes + beamFeet * BEAM_MINUTES) / 60, clearHours = blocked * a.clear / 60;
  const hours = layHours + cutHours + steelHours + clearHours, labor = hours * a.crew;
  return { blocks, material, bars, blocked, steelFeet, groutYards, steel, layHours, cutHours, steelHours, clearHours, hours, labor, total: material + steel + labor };
}
