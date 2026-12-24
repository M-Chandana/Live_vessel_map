// Random choices that are always the same for the same seed.
// The number generator is mulberry32 by Tommy Ettinger (public domain).
export function createRandom(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new Error('The seed must be a whole number from 0 to 4294967295');
  }
  let state = seed;

  function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // A whole number from min to max, both included.
  const between = (min, max) => min + Math.floor(next() * (max - min + 1));

  return {
    between,
    pick: (list) => list[between(0, list.length - 1)],
    // Different items from the list, never the same one twice.
    sample(list, count) {
      const items = [...list];
      for (let i = 0; i < count; i++) {
        const j = between(i, items.length - 1);
        [items[i], items[j]] = [items[j], items[i]];
      }
      return items.slice(0, count);
    },
  };
}
