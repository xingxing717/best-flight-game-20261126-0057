// Staged screenshot poses (?shot=...): put the plane somewhere photogenic with
// the course ahead of her, so a screenshot reads as the game at its best.
import { RING_COUNT } from './config.js';

export const SHOT_NAMES = ['cover', 'ring', 'landing', 'valley', 'menu'];

function placeBeforeRing(flight, index, distance, speed) {
  const ring = flight.world.rings[index];
  // Before the ring means against its normal: the normal points along the
  // course, so the approach side is centre minus normal times distance.
  const pos = ring.center.clone().addScaledVector(ring.normal, -distance);
  flight.pos.copy(pos);
  // Face along the ring's normal: forward = (sin yaw, cos yaw), so the yaw
  // whose sine and cosine match the normal is atan2(normal.x, normal.z).
  flight.yaw = Math.atan2(ring.normal.x, ring.normal.z);
  flight.pitchAngle = 0;
  flight.bankAngle = 0;
  flight.speed = speed;
  flight.throttle = 0.75;
  flight.mode = 'air';
  flight.ringsPassed = index;
  flight.lastRingTime = flight.time;
  for (let i = 0; i < RING_COUNT; i++) {
    flight.world.setRingState(i, i < index ? 'passed' : i === index ? 'active' : 'idle');
  }
  flight.retargetRing();
}

export function applyShot(flight, name) {
  const strip1 = flight.world.strips[1];
  if (name === 'cover') {
    // Mid-course, ring 3 glowing ahead, valley and river below.
    placeBeforeRing(flight, 2, 300, 62);
  } else if (name === 'ring') {
    // Close on ring 6, filling the frame.
    placeBeforeRing(flight, 5, 200, 58);
  } else if (name === 'landing') {
    // Final approach: the summit strip and its lights dead ahead.
    for (let i = 0; i < RING_COUNT; i++) flight.world.setRingState(i, 'passed');
    flight.ringsPassed = RING_COUNT;
    flight.pos.set(strip1.center.x, strip1.elevation + 42, strip1.center.z + 520);
    flight.yaw = strip1.yaw;
    flight.pitchAngle = -4 * (Math.PI / 180);
    flight.bankAngle = 0;
    flight.speed = 46;
    flight.throttle = 0.45;
    flight.mode = 'air';
    flight.retargetRing();
  } else if (name === 'valley') {
    // Low over the river between rings, ring 7 glowing ahead.
    placeBeforeRing(flight, 6, 260, 56);
  } else {
    // 'menu': parked on the home strip, prop idling.
    flight.reset();
  }
}
