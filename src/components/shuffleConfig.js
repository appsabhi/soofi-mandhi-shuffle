/**
 * Reference-inspired 25-cloche (5x5 Grid <-> 1+8+16 Circle Morph) engine.
 *
 * Preserves clear separation of concerns:
 *  - Object identity: `id` ("cloche-1" .. "cloche-25"), `label`
 *  - Hidden food ownership: `hasFood` (permanently bound to object id)
 *  - Live position: `gridSlot` (0..24 in 5x5 grid)
 */

export const GRID_COLS = 5;
export const GRID_ROWS = 5;
export const TOTAL_CLOCHES = GRID_COLS * GRID_ROWS; // 25

export const COUNTDOWN_DURATION_SECONDS = 25;
export const GUESS_DURATION_SECONDS = 5;
export const REVEAL_HOLD_MS = 3800;
export const OPENING_REVEAL_HOLD_MS = 950;
// Set to true whenever you want to automatically lift the winning cloche at the end
export const SHOW_FINAL_REVEAL = false;

// 5x5 Grid layout (9:16 vertical composition, gentle perspective rows)
export const COL_X_FRAC = [-0.36, -0.18, 0, 0.18, 0.36];
export const ROW_Y_FRAC = [0.385, 0.468, 0.555, 0.646, 0.742];
export const ROW_SCALE = [0.88, 0.93, 0.98, 1.03, 1.08];

// Concentric circle layout (1 center + 8 inner + 16 outer = 25)
// Extra-generous spacing keeps every cloche separated during morph & spin
export const CIRCLE_CENTER_Y_FRAC = 0.56;
export const CIRCLE_RINGS = [
  { count: 1, rx: 0, ry: 0 },
  { count: 8, rx: 0.245, ry: 0.125 },
  { count: 16, rx: 0.43, ry: 0.22 },
];

export const INITIAL_CLOCHES = Array.from({ length: TOTAL_CLOCHES }, (_, index) => ({
  id: `cloche-${index + 1}`,
  label: `Cloche ${index + 1}`,
  gridSlot: index,
  // Start Mandhi dead center of the 5x5 grid (row 2, col 2 -> slot 12)
  hasFood: index === 12,
}));

export const FOOD_OWNER_ID = INITIAL_CLOCHES.find((c) => c.hasFood).id;
export const REVEAL_Z_INDEX = 260;

export const getRow = (slot) => Math.floor(slot / GRID_COLS);
export const getCol = (slot) => slot % GRID_COLS;

export function getGridPosition(slot, stageWidth, stageHeight) {
  const row = getRow(slot);
  const col = getCol(slot);
  const x = COL_X_FRAC[col] * stageWidth;
  const y = ROW_Y_FRAC[row] * stageHeight;
  const scale = ROW_SCALE[row];
  const zIndex = Math.round(20 + (y / Math.max(1, stageHeight)) * 180);
  return { x, y, scale, zIndex, row, col };
}

/**
 * Deterministic mapping from each 5x5 grid slot (0..24) to a unique slot in the
 * concentric 1 + 8 + 16 circle formation, chosen by radial distance so the
 * grid -> circle morph glides gracefully without messy tangling.
 */
const GRID_TO_CIRCLE_MAP = (() => {
  const slots = Array.from({ length: TOTAL_CLOCHES }, (_, i) => {
    const r = getRow(i) - 2;
    const c = getCol(i) - 2;
    return { slot: i, dist: Math.hypot(c, r), angle: Math.atan2(r, c) };
  });

  // Sort strictly by distance from center, then angle
  slots.sort((a, b) => (Math.abs(a.dist - b.dist) > 0.01 ? a.dist - b.dist : a.angle - b.angle));

  const map = new Array(TOTAL_CLOCHES);
  // 1 center slot
  map[slots[0].slot] = { ring: 0, index: 0 };
  // Next 8 slots -> inner ring (sorted by angle for clean untangled paths)
  const inner = slots.slice(1, 9).sort((a, b) => a.angle - b.angle);
  inner.forEach((item, idx) => {
    map[item.slot] = { ring: 1, index: idx };
  });
  // Remaining 16 slots -> outer ring (sorted by angle)
  const outer = slots.slice(9, 25).sort((a, b) => a.angle - b.angle);
  outer.forEach((item, idx) => {
    map[item.slot] = { ring: 2, index: idx };
  });
  return map;
})();

const CIRCLE_TO_GRID_SLOT = (() => {
  const lookup = { 0: [], 1: [], 2: [] };
  for (let gridSlot = 0; gridSlot < TOTAL_CLOCHES; gridSlot++) {
    const { ring, index } = GRID_TO_CIRCLE_MAP[gridSlot];
    lookup[ring][index] = gridSlot;
  }
  return lookup;
})();

export function getCirclePosition(ring, index, extraAngle, stageWidth, stageHeight) {
  const cfg = CIRCLE_RINGS[ring];
  const centerY = CIRCLE_CENTER_Y_FRAC * stageHeight;
  if (ring === 0) {
    return {
      x: 0,
      y: centerY,
      scale: 0.98,
      zIndex: Math.round(20 + CIRCLE_CENTER_Y_FRAC * 180),
    };
  }

  const angle = (index / cfg.count) * Math.PI * 2 + extraAngle;
  const x = cfg.rx * stageWidth * Math.cos(angle);
  const y = centerY + cfg.ry * stageHeight * Math.sin(angle);
  const depthNorm = (Math.sin(angle) + 1) / 2;
  const scale = 0.86 + 0.22 * depthNorm;
  const zIndex = Math.round(20 + (y / Math.max(1, stageHeight)) * 180);
  return { x, y, scale, zIndex };
}

export function getGridSlotFromCircle(ring, index) {
  return CIRCLE_TO_GRID_SLOT[ring][index];
}

export function getCircleAssignment(gridSlot) {
  return GRID_TO_CIRCLE_MAP[gridSlot];
}

/**
 * Pure state transition: swap `gridSlot` between two cloches currently occupying
 * `slotA` and `slotB`. Identity (`id`, `label`) and `hasFood` never change.
 */
export function applyGridSwap(cloches, slotA, slotB) {
  if (slotA === slotB) return cloches;
  const idxA = cloches.findIndex((c) => c.gridSlot === slotA);
  const idxB = cloches.findIndex((c) => c.gridSlot === slotB);
  if (idxA === -1 || idxB === -1) return cloches;

  return cloches.map((c, idx) => {
    if (idx === idxA) return { ...c, gridSlot: slotB };
    if (idx === idxB) return { ...c, gridSlot: slotA };
    return c;
  });
}

/**
 * Pure state transition: rotate rings by exact integer slot steps and map
 * every cloche cleanly back to its new 5x5 `gridSlot` with zero jumping.
 */
export function applyCircleRotation(cloches, innerSteps, outerSteps) {
  return cloches.map((c) => {
    const { ring, index } = getCircleAssignment(c.gridSlot);
    if (ring === 0) return c;
    const count = CIRCLE_RINGS[ring].count;
    const step = ring === 1 ? innerSteps : outerSteps;
    const newIndex = ((index + step) % count + count) % count;
    const newGridSlot = getGridSlotFromCircle(ring, newIndex);
    return { ...c, gridSlot: newGridSlot };
  });
}

/**
 * Smooth cubic easing (zero velocity snap at both endpoints).
 */
export function smoothstep(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

/**
 * Clean 25.00-second tricky 5x5 grid-only shuffle sequence.
 *
 * Designed specifically to outsmart human visual tracking WITHOUT bunching:
 *  - 36 continuous waves, 6–7 simultaneous disjoint pairs per wave (12–14 cloches moving!)
 *  - Heavy mix of long cross-grid jumps, diagonal X-crossings, and deceptive tight swaps
 *  - Actively weaves the Mandhi-owning cloche into 25+ moves with decoy traffic
 *  - Zero circle gathering — every cloche stays clearly visible in the 5x5 grid
 */
function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildTrickyGridSteps(seed = 20261221) {
  const rng = createRng(seed);
  const steps = [];
  let foodSlot = INITIAL_CLOCHES.find((c) => c.hasFood).gridSlot;

  for (let w = 0; w < 34; w++) {
    // Balanced decoy count so attentive customers can genuinely follow the Mandhi
    const pairCount = w < 6 ? 2 : w < 20 ? 3 : 4;
    const avail = Array.from({ length: TOTAL_CLOCHES }, (_, i) => i);
    const pairs = [];
    // Move the Mandhi owner roughly every other wave so tracking stays fair & fun
    const forceFood = w % 2 === 0;

    for (let p = 0; p < pairCount; p++) {
      if (avail.length < 2) break;
      const a =
        p === 0 && forceFood && avail.includes(foodSlot)
          ? foodSlot
          : avail[Math.floor(rng() * avail.length)];

      const rA = getRow(a);
      const cA = getCol(a);
      const others = avail.filter((s) => s !== a);
      const roll = rng();

      let cands;
      if (roll < 0.52) {
        // Clean adjacent horizontal/vertical/short-diagonal swap (easiest to read)
        cands = others.filter((s) => Math.abs(getRow(s) - rA) + Math.abs(getCol(s) - cA) <= 2);
      } else if (roll < 0.8) {
        // Diagonal swap
        cands = others.filter((s) => Math.abs(getRow(s) - rA) === Math.abs(getCol(s) - cA) && Math.abs(getRow(s) - rA) <= 2);
      } else {
        // Occasional longer cross-grid swap for excitement
        cands = others.filter((s) => Math.abs(getRow(s) - rA) >= 2 && Math.abs(getCol(s) - cA) >= 1);
      }

      if (cands.length === 0) cands = others;
      const b = cands[Math.floor(rng() * cands.length)];
      pairs.push({ a, b, front: rng() < 0.5 ? "a" : "b" });

      if (a === foodSlot) foodSlot = b;
      else if (b === foodSlot) foodSlot = a;

      avail.splice(avail.indexOf(a), 1);
      avail.splice(avail.indexOf(b), 1);
    }

    // Start brisk right away, then hold the exact same steady pace to the end
    steps.push({
      type: "grid-swap",
      phase: w < 10 ? "fast" : "rapid",
      duration: 0.74,
      pairs,
    });
  }

  // Ensure Mandhi never finishes right at its starting center slot (12)
  if (foodSlot === 12) {
    steps[steps.length - 1].pairs.push({ a: 12, b: 17, front: "a" });
  }

  return steps;
}

export const REFERENCE_STEPS = buildTrickyGridSteps();

export const TOTAL_REFERENCE_DURATION = REFERENCE_STEPS.reduce(
  (sum, s) =>
    sum +
    (s.type === "circle-morph-spin"
      ? s.morphInDuration + s.spinDuration + s.morphOutDuration
      : s.duration),
  0,
);

export function getFoodOwner(cloches) {
  return cloches.find((c) => c.hasFood) || null;
}
