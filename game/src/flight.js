// The flight model: an arcade model with real trade-offs — throttle sets speed,
// bank turns the plane, pitch trades speed for height, and a slow wing sinks.
// It also owns the course state: rings in order, fuel, landing and crashes.
import * as THREE from 'three';
import { FUEL_DRAIN_PER_SECOND, FUEL_MAX, PLANE, RING_COUNT, SCORING } from './config.js';

const G = 9.81;
const DEG = Math.PI / 180;

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export class FlightModel {
  constructor(world) {
    this.world = world;
    this.events = [];
    this.reset();
  }

  reset() {
    const strip = this.world.strips[0];
    this.pos = new THREE.Vector3(strip.center.x, strip.elevation + 1.2, strip.center.z + 60);
    this.yaw = strip.yaw; // facing -Z, down the valley
    this.pitchAngle = 0;
    this.bankAngle = 0;
    this.speed = 0;
    this.throttle = 0;
    this.fuel = FUEL_MAX;
    this.time = 0;
    this.score = 0;
    this.ringsPassed = 0;
    this.ringsMissed = 0;
    this.mode = 'ground';
    this.vspeed = 0;
    this.lastRingTime = 0;
    this.landedAt = 0;
    this.landingPhase = 'approach';
    this.crashReason = '';
    this.landScore = 0;
    this.events.length = 0;
    this.ringCounted = false;
    for (let i = 0; i < RING_COUNT; i++) this.world.setRingState(i, 'idle');
    this.world.setRingState(0, 'active');
    // Which side of the first ring the plane starts on, so the crossing test
    // only fires when she actually flies through it.
    const first = this.world.rings[0];
    const toFirst = new THREE.Vector3().subVectors(this.pos, first.center);
    this.prevRingSide = Math.sign(toFirst.dot(first.normal)) || 1;
  }

  get activeRing() {
    return this.ringsPassed < RING_COUNT ? this.world.rings[this.ringsPassed] : null;
  }

  forward() {
    const cp = Math.cos(this.pitchAngle);
    return new THREE.Vector3(
      Math.sin(this.yaw) * cp,
      Math.sin(this.pitchAngle),
      Math.cos(this.yaw) * cp,
    );
  }

  // One simulation step. input: { pitch: -1..1 (+ is pull up), roll: -1..1 (+ is bank right),
  // throttle: 0..1 }. Returns nothing; watch this.events.
  update(dt, input) {
    if (this.mode === 'crashed' || this.mode === 'done') return;
    dt = Math.min(dt, 0.05);
    this.time += dt;

    const throttle = this.fuel > 0 ? clamp(input.throttle, 0, 1) : 0;
    this.throttle = throttle;

    if (this.mode === 'ground') {
      const target = throttle * PLANE.taxiSpeed;
      this.speed += clamp(target - this.speed, -PLANE.accel * dt, PLANE.accel * dt);
      this.yaw += clamp(input.roll, -1, 1) * 0.3 * dt * clamp(this.speed / 20, 0, 1);
      const fwd = this.forward();
      this.pos.addScaledVector(fwd, this.speed * dt);
      this.pos.y = this.world.strips[0].elevation + 1.2;
      this.bankAngle += (clamp(input.roll, -1, 1) * 10 * DEG - this.bankAngle) * Math.min(1, dt * 6);
      if (this.speed > PLANE.rotateSpeed && input.pitch > 0.3) {
        this.mode = 'air';
        this.pitchAngle = 8 * DEG;
        this.events.push({ type: 'takeoff' });
      }
    } else if (this.mode === 'air' || this.mode === 'landed') {
      if (this.mode === 'air') {
        const targetSpeed = 14 + throttle * (PLANE.maxSpeed - 14);
        this.speed += clamp(targetSpeed - this.speed, -PLANE.accel * dt, PLANE.accel * dt);
        // Bank toward the stick, then turn at the rate the bank earns.
        const targetBank = clamp(input.roll, -1, 1) * PLANE.maxBankDeg * DEG;
        this.bankAngle += (targetBank - this.bankAngle) * Math.min(1, dt * 3.5);
        this.yaw += (G * Math.tan(this.bankAngle)) / Math.max(this.speed, 12) * dt;
        const targetPitch = clamp(input.pitch, -1, 1) * PLANE.maxPitchDeg * DEG;
        this.pitchAngle += (targetPitch - this.pitchAngle) * Math.min(1, dt * 3);
        const fwd = this.forward();
        this.pos.addScaledVector(fwd, this.speed * dt);
        // A slow wing stops flying.
        if (this.speed < PLANE.minSpeed) {
          this.pos.y -= (PLANE.minSpeed - this.speed) * 0.55 * dt;
        }
        this.vspeed = Math.sin(this.pitchAngle) * this.speed;
        this.checkRings();
        this.checkGround();
      } else {
        // Rolling out after touchdown: brakes on, she slows and stops.
        this.speed = Math.max(0, this.speed - 22 * dt);
        const fwd = this.forward();
        this.pos.addScaledVector(fwd, this.speed * dt);
        this.pos.y = this.world.strips[1].elevation + 1.2;
        this.pitchAngle *= 1 - Math.min(1, dt * 4);
        this.bankAngle *= 1 - Math.min(1, dt * 4);
        if (this.speed < 2) {
          this.mode = 'done';
          this.events.push({ type: 'complete', score: this.score });
        }
      }
    }

    // Fuel: full throttle burns it; gliding sips it.
    if (this.mode === 'air' || this.mode === 'ground') {
      this.fuel -= (0.22 + throttle * FUEL_DRAIN_PER_SECOND) * dt;
      if (this.fuel <= 0) {
        this.fuel = 0;
        this.events.push({ type: 'fuel' });
      }
    }
  }

  checkRings() {
    const ring = this.activeRing;
    if (!ring) return;
    const toPlane = new THREE.Vector3().subVectors(this.pos, ring.center);
    const side = Math.sign(toPlane.dot(ring.normal)) || 1;
    if (side !== this.prevRingSide) {
      const along = toPlane.dot(ring.normal);
      const lateral = Math.sqrt(Math.max(0, toPlane.lengthSq() - along * along));
      if (lateral < ring.radius * 0.92) {
        const dtRing = this.time - this.lastRingTime;
        const bonus = Math.max(0, SCORING.ringTimeBonusWindow - dtRing) * SCORING.ringTimeBonusPerSecond;
        const gained = SCORING.ringBase + Math.round(bonus);
        this.score += gained;
        this.lastRingTime = this.time;
        this.world.setRingState(ring.index, 'passed');
        this.ringsPassed++;
        this.events.push({ type: 'ring', index: ring.index, gained, score: this.score });
        if (this.ringsPassed < RING_COUNT) {
          this.world.setRingState(this.ringsPassed, 'active');
          this.retargetRing();
        } else {
          this.events.push({ type: 'allrings' });
        }
      } else {
        this.world.setRingState(ring.index, 'idle');
        this.ringsPassed++;
        this.ringsMissed++;
        this.events.push({ type: 'missed', index: ring.index });
        if (this.ringsPassed < RING_COUNT) {
          this.world.setRingState(this.ringsPassed, 'active');
          this.retargetRing();
        } else this.events.push({ type: 'allrings' });
      }
      // The crossing is handled: retargetRing() already recorded which side
      // of the next ring we are on. Returning here keeps that value; falling
      // through would overwrite it with this ring's side and double-count.
      return;
    }
    this.prevRingSide = side;
  }

  // After moving on to the next ring, record which side of it we are on.
  retargetRing() {
    const next = this.activeRing;
    if (!next) return;
    const toNext = new THREE.Vector3().subVectors(this.pos, next.center);
    this.prevRingSide = Math.sign(toNext.dot(next.normal)) || 1;
  }

  stripAt(x, z) {
    for (const s of this.world.strips) {
      const along = z - s.center.z;
      const across = x - s.center.x;
      if (Math.abs(along) < s.length / 2 && Math.abs(across) < s.width / 2) return { strip: s, along, across };
    }
    return null;
  }

  checkGround() {
    const groundH = this.world.heightAt(this.pos.x, this.pos.z);
    if (this.pos.y - 1.2 > groundH) return;
    const hit = this.stripAt(this.pos.x, this.pos.z);
    if (hit && hit.strip === this.world.strips[1]) {
      // Touchdown on the summit strip: gentle and slow enough, and she lands.
      if (this.speed <= PLANE.landingMaxSpeed && this.vspeed >= -PLANE.landingMaxSink) {
        const centerErr = Math.abs(hit.across) / (hit.strip.width / 2);
        const speedErr = clamp((this.speed - 30) / 28, 0, 1);
        const sinkErr = clamp(-this.vspeed / PLANE.landingMaxSink, 0, 1);
        const quality = Math.max(0, 1 - 0.5 * centerErr - 0.25 * speedErr - 0.25 * sinkErr);
        this.landScore =
          SCORING.landBase + Math.round(quality * SCORING.landQualityMax) + Math.round(this.fuel * SCORING.fuelBonusPerUnit);
        this.score += this.landScore;
        this.mode = 'landed';
        this.pos.y = hit.strip.elevation + 1.2;
        this.events.push({ type: 'landed', landScore: this.landScore, score: this.score, quality });
        return;
      }
      this.crash(this.speed > PLANE.landingMaxSpeed ? 'TOO FAST FOR THE STRIP' : 'HARD TOUCHDOWN');
      return;
    }
    if (hit && hit.strip === this.world.strips[0]) {
      // Back on the home strip after takeoff: a go-around, not a crash.
      if (this.speed <= PLANE.landingMaxSpeed && this.vspeed >= -PLANE.landingMaxSink) {
        this.mode = 'ground';
        this.pos.y = hit.strip.elevation + 1.2;
        this.events.push({ type: 'touchdown-home' });
        return;
      }
    }
    this.crash('TERRAIN');
  }

  crash(reason) {
    this.mode = 'crashed';
    this.crashReason = reason;
    this.events.push({ type: 'crash', reason, score: this.score });
  }

  // Autopilot: flies the course hands-off (also the demo pilot). Returns an
  // input object in the same shape update() takes.
  autopilot() {
    if (this.mode === 'ground') {
      const yawErr = wrapAngle(this.world.strips[0].yaw - this.yaw);
      return {
        pitch: this.speed > PLANE.rotateSpeed ? 0.9 : 0,
        roll: clamp(yawErr * 2, -0.6, 0.6),
        throttle: 1,
      };
    }
    if (this.mode !== 'air') return { pitch: 0, roll: 0, throttle: 0 };

    let target;
    let cruise = 0.62;
    const ring = this.activeRing;
    if (ring) {
      // Far out, aim past the ring on its axis to arrive aligned; close in,
      // aim straight at its centre — a path aimed at the centre crosses the
      // ring plane through the centre.
      const toRing = new THREE.Vector3().subVectors(ring.center, this.pos);
      const distPlane = toRing.dot(ring.normal);
      if (distPlane > 260) {
        target = ring.center.clone().addScaledVector(ring.normal, 150);
      } else {
        target = ring.center.clone();
      }
      if (toRing.length() < 280) cruise = 0.5; // slow down for the thread
    } else {
      const strip = this.world.strips[1];
      const fix = new THREE.Vector3(strip.center.x, strip.elevation + 48, strip.center.z + 520);
      const distFix = Math.hypot(this.pos.x - fix.x, this.pos.z - fix.z);
      // The fix is a gate, not a point to hover at: once abeam of it (or
      // close to it) latch onto the final and never turn back for it.
      if (this.landingPhase === 'approach' && (distFix < 120 || this.pos.z < fix.z + 30)) {
        this.landingPhase = 'final';
      }
      // Flown past the strip without landing: go around and try again.
      if (this.landingPhase === 'final' && this.pos.z < strip.center.z - strip.length / 2 - 60) {
        this.landingPhase = 'approach';
      }
      if (this.landingPhase === 'approach') {
        target = fix;
        cruise = 0.6;
      } else {
        // Aim past the touchdown zone at the far end of the strip, slightly
        // below its surface, so she descends through the flare instead of
        // levelling off above it — and never has a target behind her to turn
        // back for.
        target = new THREE.Vector3(strip.center.x, strip.elevation - 2, strip.center.z - 100);
        cruise = this.speed > 52 ? 0.3 : 0.42;
      }
    }
    const dx = target.x - this.pos.x;
    const dz = target.z - this.pos.z;
    const desiredYaw = Math.atan2(dx, dz);
    const yawErr = wrapAngle(desiredYaw - this.yaw);
    const roll = clamp(yawErr * 4, -1, 1);
    let pitch = clamp((target.y - this.pos.y) * 0.03, -0.8, 0.9);
    // Terrain guard: never fly into the hill ahead. Not on final approach —
    // there the ground is the runway and she is meant to meet it.
    if (this.landingPhase !== 'final') {
      const ahead = this.forward();
      const aheadH = this.world.heightAt(this.pos.x + ahead.x * 90, this.pos.z + ahead.z * 90);
      if (this.pos.y < aheadH + 32) {
        pitch = 1;
        cruise = 0.9;
      }
    }
    return { pitch, roll, throttle: cruise };
  }

  snapshot() {
    const headingDeg = ((Math.atan2(Math.sin(this.yaw), -Math.cos(this.yaw)) * 180) / Math.PI + 360) % 360;
    return {
      mode: this.mode,
      x: this.pos.x,
      y: this.pos.y,
      z: this.pos.z,
      speedKt: Math.round(this.speed * 1.944),
      speedMs: this.speed,
      altFt: Math.round(Math.max(0, this.pos.y - this.world.heightAt(this.pos.x, this.pos.z)) * 3.281),
      altAbsFt: Math.round(this.pos.y * 3.281),
      headingDeg: Math.round(headingDeg),
      throttle: this.throttle,
      fuel: Math.max(0, Math.round(this.fuel)),
      time: this.time,
      ringsPassed: this.ringsPassed,
      ringsMissed: this.ringsMissed,
      ringTotal: RING_COUNT,
      score: this.score,
      vspeed: this.vspeed,
      bankDeg: Math.round((this.bankAngle / DEG) * 10) / 10,
      pitchDeg: Math.round((this.pitchAngle / DEG) * 10) / 10,
      crashReason: this.crashReason,
      landScore: this.landScore,
    };
  }
}
