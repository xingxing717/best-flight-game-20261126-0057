// Seeded randomness: the same seed always builds the same valley, so a screenshot
// taken today matches a screenshot taken tomorrow.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth value noise over a 2D grid, hashed straight from integer coordinates so
// it needs no tables and is identical on every machine.
function hash2(ix, iz, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 974634211)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) / 4294967295) * 2 - 1;
}

function fade(t) {
  return t * t * (3 - 2 * t);
}

export function makeValueNoise2(seed) {
  function noise(x, z) {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fz = z - iz;
    const a = hash2(ix, iz, seed);
    const b = hash2(ix + 1, iz, seed);
    const c = hash2(ix, iz + 1, seed);
    const d = hash2(ix + 1, iz + 1, seed);
    const u = fade(fx);
    const v = fade(fz);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  // Three octaves of fractal noise, roughly in [-1, 1].
  return function fbm(x, z) {
    return (
      noise(x, z) * 0.55 +
      noise(x * 2.13 + 7.3, z * 2.13 + 3.1) * 0.3 +
      noise(x * 4.31 + 13.7, z * 4.31 + 9.4) * 0.15
    );
  };
}
