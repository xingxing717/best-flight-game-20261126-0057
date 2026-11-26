// The valley: terrain, river, trees, clouds, the two runways and the ring course.
// Everything is built from the course seed, so the world is the same every run.
import * as THREE from 'three';
import { COLORS, COURSE_SEED, RING_COUNT, RING_RADIUS, RING_SPACING, WORLD } from './config.js';
import { makeValueNoise2, mulberry32 } from './random.js';

const noise = makeValueNoise2(COURSE_SEED);
const rng = mulberry32(COURSE_SEED + 7);

// The valley floor snakes gently down the -Z axis; the course follows it.
export function valleyX(z) {
  return 220 * Math.sin(z * 0.00035) + 90 * Math.sin(z * 0.0011 + 1.7);
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(a, b, v) {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
}

// The two strips, defined up front because the terrain flattens around them.
export const STRIPS = [
  {
    name: 'RIDGE BASE',
    center: new THREE.Vector3(valleyX(0), 0, 0),
    yaw: Math.PI, // heading -Z, down the valley
    length: WORLD.stripLength,
    width: WORLD.stripWidth,
    elevation: 42,
  },
  {
    name: 'SUMMIT STRIP',
    center: new THREE.Vector3(valleyX(-3600), 0, -3600),
    yaw: Math.PI,
    length: WORLD.stripLength,
    width: WORLD.stripWidth,
    elevation: 96,
  },
];

function stripFlatten(x, z) {
  let f = 0;
  for (const s of STRIPS) {
    const dx = x - s.center.x;
    const dz = z - s.center.z;
    const along = Math.abs(dz) / (s.length * 0.75);
    const across = Math.abs(dx) / (s.width * 3.2);
    const d = Math.max(along, across);
    f = Math.max(f, 1 - smoothstep(0.55, 1, d));
  }
  return f;
}

function stripElevation(x, z) {
  let best = 0;
  let bestF = 0;
  for (const s of STRIPS) {
    const dx = x - s.center.x;
    const dz = z - s.center.z;
    const d = Math.max(Math.abs(dz) / (s.length * 0.75), Math.abs(dx) / (s.width * 3.2));
    const f = 1 - smoothstep(0.55, 1, d);
    if (f > bestF) {
      bestF = f;
      best = s.elevation;
    }
  }
  return best;
}

// Ground height at any point: rolling hills, a valley carved along the course,
// mountains rising away from it, flattened pads under the runways.
export function heightAt(x, z) {
  const dist = Math.abs(x - valleyX(z));
  const hills = 16 * noise(x * 0.004, z * 0.004) + 7 * noise(x * 0.013 + 5, z * 0.013);
  const rise = smoothstep(70, 460, dist) * (150 + 95 * noise(x * 0.002 + 11, z * 0.002));
  const floor = 34 + 6 * noise(x * 0.01, z * 0.01);
  let h = floor + hills + rise;
  const f = stripFlatten(x, z);
  if (f > 0) h = h * (1 - f) + stripElevation(x, z) * f;
  return h;
}

function terrainColor(x, z, h, slope) {
  const c = new THREE.Color();
  const grass = new THREE.Color(COLORS.grassLow).lerp(new THREE.Color(COLORS.grassHigh), clamp01(h / 120));
  const rock = new THREE.Color(COLORS.rock);
  const snow = new THREE.Color(COLORS.snow);
  const sand = new THREE.Color(COLORS.sand);
  c.copy(grass);
  // Rocky where it is steep, snowy where it is high.
  c.lerp(rock, smoothstep(0.35, 0.75, slope));
  c.lerp(snow, smoothstep(150, 210, h));
  // Sandy banks along the river in the valley floor.
  const riverDist = Math.abs(x - (valleyX(z) + 26 * Math.sin(z * 0.0016 + 0.8)));
  c.lerp(sand, (1 - smoothstep(10, 26, riverDist)) * 0.7 * (1 - smoothstep(60, 120, h)));
  // A little patchiness so the ground does not read flat.
  const patch = 0.92 + 0.08 * noise(x * 0.05, z * 0.05);
  c.multiplyScalar(patch);
  return c;
}

function buildTerrain(scene) {
  const w = WORLD.terrainHalfX * 2;
  const d = WORLD.terrainNearZ - WORLD.terrainFarZ;
  const geo = new THREE.PlaneGeometry(w, d, 200, 170);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const centerZ = (WORLD.terrainNearZ + WORLD.terrainFarZ) / 2;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i) + centerZ;
    const h = heightAt(x, z);
    pos.setY(i, h);
    pos.setZ(i, z);
    const slope = Math.abs(heightAt(x + 6, z) - h) / 6 + Math.abs(heightAt(x, z + 6) - h) / 6;
    const c = terrainColor(x, z, h, slope);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = false;
  scene.add(mesh);
}

function buildRiver(scene) {
  const pts = [];
  const cols = [];
  const idx = [];
  const riverColor = new THREE.Color(COLORS.river);
  let n = 0;
  for (let z = 200; z >= -3750; z -= 40) {
    const cx = valleyX(z) + 26 * Math.sin(z * 0.0016 + 0.8);
    for (const side of [-1, 1]) {
      const x = cx + side * 13;
      pts.push(x, heightAt(x, z) + 0.7, z);
      cols.push(riverColor.r, riverColor.g, riverColor.b);
    }
    if (n > 0) {
      const a = (n - 1) * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    n++;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.25,
    metalness: 0.1,
    transparent: true,
    opacity: 0.92,
  });
  scene.add(new THREE.Mesh(geo, mat));
}

function buildTrees(scene) {
  const trunkGeo = new THREE.CylinderGeometry(0.5, 0.8, 5, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 1 });
  const coneGeo = new THREE.ConeGeometry(3.4, 11, 7);
  const coneMat = new THREE.MeshStandardMaterial({ color: 0x2f5d33, roughness: 1 });
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, WORLD.treeCount);
  const cones = new THREE.InstancedMesh(coneGeo, coneMat, WORLD.treeCount);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  let placed = 0;
  let tries = 0;
  while (placed < WORLD.treeCount && tries < WORLD.treeCount * 30) {
    tries++;
    const x = (rng() * 2 - 1) * 1500;
    const z = 220 - rng() * 3950;
    const dist = Math.abs(x - valleyX(z));
    if (dist < 85 || dist > 520) continue;
    const h = heightAt(x, z);
    if (h > 190) continue;
    if (stripFlatten(x, z) > 0.05) continue;
    const sc = 0.8 + rng() * 0.9;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * Math.PI * 2);
    s.set(sc, sc, sc);
    p.set(x, h + 2.2 * sc, z);
    m.compose(p, q, s);
    trunks.setMatrixAt(placed, m);
    p.set(x, h + (5 + 5.5) * sc - 1.5, z);
    m.compose(p, q, s);
    cones.setMatrixAt(placed, m);
    placed++;
  }
  trunks.count = placed;
  cones.count = placed;
  scene.add(trunks);
  scene.add(cones);
}

function buildClouds(scene) {
  const clouds = [];
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 });
  const geo = new THREE.SphereGeometry(1, 10, 8);
  for (let i = 0; i < WORLD.cloudCount; i++) {
    const g = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 3);
    for (let j = 0; j < puffs; j++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((rng() - 0.5) * 46, (rng() - 0.5) * 6, (rng() - 0.5) * 20);
      mesh.scale.set(16 + rng() * 16, 6 + rng() * 5, 11 + rng() * 8);
      g.add(mesh);
    }
    g.position.set((rng() * 2 - 1) * 1600, 250 + rng() * 130, 200 - rng() * 3900);
    g.userData.speed = 1.5 + rng() * 2.5;
    scene.add(g);
    clouds.push(g);
  }
  return clouds;
}

function numberSprite(n) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgba(10, 16, 28, 0.72)';
  ctx.beginPath();
  ctx.arc(64, 64, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffd9a0';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(64, 64, 56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(n), 64, 68);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  spr.scale.set(16, 16, 1);
  return spr;
}

function buildRings(scene) {
  const rings = [];
  for (let k = 0; k < RING_COUNT; k++) {
    const z = -RING_SPACING * (k + 1);
    const x = valleyX(z) + (k % 2 === 0 ? 42 : -42) * Math.sin(k * 1.3 + 0.6);
    const y = heightAt(x, z) + 58 + 26 * Math.sin(k * 0.9 + 0.4);
    const center = new THREE.Vector3(x, y, z);
    // The ring faces the pilot flying down the valley: its normal follows the
    // valley's tangent so the course reads as one flowing line.
    const ahead = new THREE.Vector3(valleyX(z - 60) - x, 0, -60).normalize();
    const group = new THREE.Group();
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(RING_RADIUS, 1.15, 12, 48),
      new THREE.MeshStandardMaterial({
        color: 0x223344,
        emissive: new THREE.Color(COLORS.ringIdle),
        emissiveIntensity: 0.85,
        roughness: 0.4,
        metalness: 0.3,
      }),
    );
    group.add(torus);
    const glow = new THREE.Mesh(
      new THREE.TorusGeometry(RING_RADIUS, 2.6, 8, 48),
      new THREE.MeshBasicMaterial({
        color: COLORS.ringIdle,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }),
    );
    group.add(glow);
    const label = numberSprite(k + 1);
    label.position.set(0, RING_RADIUS + 11, 0);
    group.add(label);
    group.position.copy(center);
    group.lookAt(center.clone().add(ahead));
    scene.add(group);
    rings.push({ index: k, center, normal: ahead, radius: RING_RADIUS, group, torus, glow, state: 'idle' });
  }
  return rings;
}

function buildStripMesh(scene, strip, withHangars) {
  const g = new THREE.Group();
  const elev = strip.elevation;
  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(strip.width, strip.length),
    new THREE.MeshStandardMaterial({ color: COLORS.runway, roughness: 0.95 }),
  );
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.rotation.z = 0;
  asphalt.position.set(strip.center.x, elev + 0.15, strip.center.z);
  g.add(asphalt);
  // Centreline dashes and threshold bars.
  const paintMat = new THREE.MeshBasicMaterial({ color: 0xf5f2e8 });
  for (let d = -strip.length / 2 + 18; d < strip.length / 2 - 10; d += 26) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 12), paintMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(strip.center.x, elev + 0.25, strip.center.z + d);
    g.add(dash);
  }
  for (const side of [-1, 1]) {
    for (let d = -strip.length / 2 + 8; d <= strip.length / 2 - 8; d += 24) {
      const light = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffc46b, emissiveIntensity: 2.2 }),
      );
      light.position.set(strip.center.x + side * (strip.width / 2 + 1.2), elev + 0.6, strip.center.z + d);
      g.add(light);
    }
  }
  // Windsock on a pole beside the threshold.
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 9, 6),
    new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.6 }),
  );
  pole.position.set(strip.center.x + strip.width / 2 + 7, elev + 4.5, strip.center.z + strip.length / 2 - 12);
  g.add(pole);
  const sock = new THREE.Mesh(
    new THREE.ConeGeometry(1.1, 4.2, 10, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.8, side: THREE.DoubleSide }),
  );
  sock.rotation.z = Math.PI / 2;
  sock.position.set(strip.center.x + strip.width / 2 + 9.2, elev + 8.4, strip.center.z + strip.length / 2 - 12);
  g.add(sock);
  g.userData.sock = sock;
  if (withHangars) {
    const hangarMat = new THREE.MeshStandardMaterial({ color: 0x5a6b7a, roughness: 0.85 });
    for (const [dx, dz, w] of [[-34, 40, 26], [34, 66, 20]]) {
      const hangar = new THREE.Mesh(new THREE.BoxGeometry(w, 10, 18), hangarMat);
      hangar.position.set(strip.center.x + dx, elev + 5, strip.center.z + dz);
      g.add(hangar);
      const roof = new THREE.Mesh(
        new THREE.CylinderGeometry(9, 9, w, 12, 1, false, 0, Math.PI),
        new THREE.MeshStandardMaterial({ color: 0x3d4a58, roughness: 0.8 }),
      );
      roof.rotation.z = Math.PI / 2;
      roof.rotation.y = Math.PI / 2;
      roof.position.set(strip.center.x + dx, elev + 10, strip.center.z + dz);
      roof.scale.set(1, 1, 18 / 18);
      g.add(roof);
    }
  }
  scene.add(g);
  return g;
}

function buildSky(scene) {
  // Dawn gradient painted on a canvas and wrapped around the scene.
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, COLORS.skyTop);
  grad.addColorStop(0.45, COLORS.skyMid);
  grad.addColorStop(0.72, COLORS.skyLow);
  grad.addColorStop(1, COLORS.sunGlow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 512);
  // A low sun glow on the dawn side.
  ctx.fillStyle = 'rgba(255, 225, 170, 0.55)';
  ctx.beginPath();
  ctx.arc(8, 470, 60, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = tex;
  scene.fog = new THREE.Fog(0xc8d4e2, 700, 3400);
}

// Build the whole world; returns the live handles the flight model and the
// renderer loop need.
export function buildWorld(scene) {
  buildSky(scene);
  const sun = new THREE.DirectionalLight(0xffe0b3, 2.4);
  sun.position.set(-800, 900, 1400);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xbfd4ea, 0x4a5a3a, 1.15));
  buildTerrain(scene);
  buildRiver(scene);
  buildTrees(scene);
  const clouds = buildClouds(scene);
  const rings = buildRings(scene);
  const stripMeshes = STRIPS.map((s, i) => buildStripMesh(scene, s, i === 0));
  return {
    heightAt,
    valleyX,
    rings,
    strips: STRIPS,
    update(dt, time) {
      for (const c of clouds) {
        c.position.x += c.userData.speed * dt;
        if (c.position.x > 1900) c.position.x = -1900;
      }
      for (const r of rings) {
        if (r.state === 'active') {
          const pulse = 1 + 0.06 * Math.sin(time * 5);
          r.group.scale.set(pulse, pulse, 1);
          r.torus.material.emissiveIntensity = 1.4 + 0.5 * Math.sin(time * 5);
        } else {
          r.group.scale.set(1, 1, 1);
        }
      }
      for (const m of stripMeshes) {
        if (m.userData.sock) m.userData.sock.rotation.y = Math.sin(time * 0.7) * 0.25;
      }
    },
    setRingState(index, state) {
      const r = rings[index];
      if (!r) return;
      r.state = state;
      const col = new THREE.Color(
        state === 'active' ? COLORS.ringActive : state === 'passed' ? COLORS.ringPassed : COLORS.ringIdle,
      );
      r.torus.material.emissive.copy(col);
      r.glow.material.color.copy(col);
      r.torus.material.emissiveIntensity = state === 'active' ? 1.6 : 0.85;
      r.glow.material.opacity = state === 'active' ? 0.3 : 0.14;
    },
  };
}
