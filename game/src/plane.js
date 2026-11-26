// The aircraft: a small single-prop bush plane built from primitives, with a
// spinning propeller, wingtip lights and a lit canopy. Nothing is borrowed art.
import * as THREE from 'three';
import { COLORS } from './config.js';

function std(color, roughness = 0.55, metalness = 0.25) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

export function buildPlane() {
  const group = new THREE.Group();
  const cream = std(COLORS.planeCream);
  const teal = std(COLORS.planeTeal, 0.5, 0.35);
  const dark = std(0x2a2f36, 0.4, 0.5);

  // Fuselage: a tapered cylinder along Z, nose toward -Z.
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 4.6, 12), cream);
  fuselage.rotation.x = Math.PI / 2;
  group.add(fuselage);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.0, 12), teal);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -2.8;
  group.add(nose);
  // Teal cheatline stripe along each flank.
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 3.6), teal);
    stripe.position.set(side * 0.56, 0.05, 0.1);
    group.add(stripe);
  }
  // Canopy: dark glass, slightly emissive so the instruments read as lit.
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(0.52, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0x18242e, roughness: 0.15, metalness: 0.6, emissive: 0x0e2a33, emissiveIntensity: 0.9 }),
  );
  canopy.scale.set(0.85, 0.75, 1.7);
  canopy.position.set(0, 0.5, -0.7);
  group.add(canopy);
  // Main wing and tailplane.
  const wing = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.16, 1.7), cream);
  wing.position.set(0, 0.02, -0.2);
  group.add(wing);
  for (const side of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 1.7), teal);
    tip.position.set(side * 4.7, 0.02, -0.2);
    group.add(tip);
  }
  const tailplane = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 1.0), cream);
  tailplane.position.set(0, 0.18, 2.1);
  group.add(tailplane);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.5, 1.3), teal);
  fin.position.set(0, 0.75, 2.05);
  group.add(fin);
  // Fixed gear with little wheels.
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 6), dark);
    leg.position.set(side * 0.55, -0.75, -0.5);
    group.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 0.55, -1.15, -0.5);
    group.add(wheel);
  }
  // Propeller: hub plus two blades, spun by update().
  const prop = new THREE.Group();
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), dark);
  prop.add(hub);
  for (const a of [0, Math.PI / 2]) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.7, 0.07), std(0x222222, 0.4, 0.4));
    blade.rotation.z = a;
    prop.add(blade);
  }
  prop.position.z = -3.35;
  group.add(prop);
  // Navigation lights: red left, green right, white tail — emissive, always on.
  const lights = [];
  for (const [x, color] of [[-4.85, 0xff2a2a], [4.85, 0x2aff66]]) {
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: 3 }),
    );
    lamp.position.set(x, 0.02, -0.2);
    group.add(lamp);
    lights.push(lamp);
  }
  const tailLamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffffff, emissiveIntensity: 2.5 }),
  );
  tailLamp.position.set(0, 0.1, 2.75);
  group.add(tailLamp);
  lights.push(tailLamp);

  return {
    group,
    update(dt, speed, throttle, time) {
      prop.rotation.z += dt * (6 + throttle * 55 + speed * 0.35);
      // The tail lamp strobes; the wingtip lamps stay lit.
      const strobe = (time % 1.2) < 0.12 ? 4 : 0.4;
      tailLamp.material.emissiveIntensity = strobe;
    },
  };
}
