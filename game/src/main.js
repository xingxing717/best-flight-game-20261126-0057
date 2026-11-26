// Aurora Ridge — Ring Run: bootstrap, input, camera, game states and the loop.
// The plane flies a dawn valley: eight glowing rings, then a landing on the
// summit strip. Keyboard and mouse, offline, desktop browser.
import * as THREE from 'three';
import { GAME_SUBTITLE, GAME_TAGLINE, GAME_TITLE, PLANE } from './config.js';
import { buildWorld } from './world.js';
import { buildPlane } from './plane.js';
import { FlightModel } from './flight.js';
import { bindHud } from './hud.js';
import { EngineAudio } from './audio.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed'));
void seedParam; // the course seed is fixed in config.js; the parameter is accepted and ignored

const hud = bindHud(document);
const audio = new EngineAudio();

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.getElementById('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 8000);
camera.position.set(0, 60, 120);

const world = buildWorld(scene);
const plane = buildPlane();
scene.add(plane.group);
const flight = new FlightModel(world);

let uiState = 'menu'; // menu | flying | crashed | done
let autopilot = false;
let paused = false;
let menuAngle = 0;
let snapCamera = false;
const camLook = new THREE.Vector3(0, 50, 0);
const keys = new Set();
let mouseX = 0;
let mouseY = 0;
let mouseActiveUntil = 0;

// ---- input ---------------------------------------------------------------
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys.add(e.code);
  audio.ensure();
  if (e.code === 'Enter' || e.code === 'Space') {
    if (uiState === 'menu') startGame();
    else if (uiState === 'crashed' || uiState === 'done') restart();
    e.preventDefault();
  }
  if (e.code === 'KeyA') {
    autopilot = !autopilot;
    hud.toast(autopilot ? 'AUTOPILOT ON — SIT BACK' : 'AUTOPILOT OFF — YOU HAVE THE STICK');
  }
  if (e.code === 'KeyR') restart();
  if (e.code === 'KeyM') {
    audio.setMuted(!audio.muted);
    hud.toast(audio.muted ? 'SOUND OFF' : 'SOUND ON');
  }
  if (e.code === 'KeyP') paused = !paused;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('pointermove', (e) => {
  mouseX = (e.clientX / innerWidth) * 2 - 1;
  mouseY = (e.clientY / innerHeight) * 2 - 1;
  mouseActiveUntil = performance.now() + 1500;
});
addEventListener('pointerdown', () => audio.ensure());
document.getElementById('btn-start').addEventListener('click', () => {
  audio.ensure();
  startGame();
});
document.getElementById('btn-retry').addEventListener('click', restart);
document.getElementById('btn-again').addEventListener('click', restart);
document.getElementById('btn-auto').addEventListener('click', () => {
  audio.ensure();
  autopilot = true;
  startGame();
  hud.toast('AUTOPILOT ON — WATCH HER FLY THE COURSE');
});

let throttle = 0;

function readInput() {
  // Keyboard pitch/roll; the mouse steers too while it is moving.
  let pitch = 0;
  let roll = 0;
  if (keys.has('ArrowUp')) pitch += 1;
  if (keys.has('ArrowDown')) pitch -= 1;
  if (keys.has('ArrowLeft')) roll -= 1;
  if (keys.has('ArrowRight')) roll += 1;
  if (performance.now() < mouseActiveUntil && !keys.has('ArrowLeft') && !keys.has('ArrowRight')) {
    roll += mouseX * 0.9;
  }
  if (performance.now() < mouseActiveUntil && !keys.has('ArrowUp') && !keys.has('ArrowDown')) {
    pitch += -mouseY * 0.7;
  }
  // Throttle: W raises it, S lowers it; it stays where you leave it.
  const dt = 1 / 60;
  if (keys.has('KeyW')) throttle = Math.min(1, throttle + dt * 0.7);
  if (keys.has('KeyS')) throttle = Math.max(0, throttle - dt * 0.7);
  if (keys.has('ShiftLeft') || keys.has('ShiftRight')) throttle = 1;
  return {
    pitch: Math.max(-1, Math.min(1, pitch)),
    roll: Math.max(-1, Math.min(1, roll)),
    throttle,
  };
}

// ---- state -----------------------------------------------------------------
function startGame() {
  flight.reset();
  throttle = 0;
  autopilot = false;
  uiState = 'flying';
  hud.showHud();
  hud.toast('THROTTLE UP WITH W — ROTATE AT 60 KT');
}

function restart() {
  startGame();
}

function drainEvents() {
  for (const ev of flight.events.splice(0)) {
    if (ev.type === 'takeoff') hud.toast('AIRBORNE — FLY RING 1');
    else if (ev.type === 'ring') hud.toast(`RING ${ev.index + 1} CLEAR  +${ev.gained}`);
    else if (ev.type === 'missed') hud.toast(`RING ${ev.index + 1} MISSED — PRESS ON`);
    else if (ev.type === 'allrings') hud.toast('ALL RINGS CLEAR — LAND AT SUMMIT STRIP');
    else if (ev.type === 'fuel') hud.toast('FUEL EMPTY — GLIDING', 4000);
    else if (ev.type === 'landed') {
      hud.toast(`TOUCHDOWN  +${ev.landScore}`, 4000);
    } else if (ev.type === 'touchdown-home') {
      hud.toast('BACK ON THE HOME STRIP');
    } else if (ev.type === 'complete') {
      uiState = 'done';
      hud.showDone(ev.score, flight.landScore, flight.ringsPassed, flight.snapshot().ringTotal, flight.time);
    } else if (ev.type === 'crash') {
      uiState = 'crashed';
      hud.showCrash(ev.reason, ev.score);
    }
  }
}

// ---- camera ----------------------------------------------------------------
const camTarget = new THREE.Vector3();
const lookTarget = new THREE.Vector3();

function updateCamera(dt, time) {
  const snap = snapCamera;
  snapCamera = false;
  if (uiState === 'menu') {
    menuAngle += dt * 0.12;
    const p = flight.pos;
    camTarget.set(p.x + Math.sin(menuAngle) * 17, p.y + 5.5, p.z + Math.cos(menuAngle) * 17);
    if (snap) camera.position.copy(camTarget);
    else camera.position.lerp(camTarget, 1 - Math.exp(-dt * 2));
    lookTarget.lerp(new THREE.Vector3(p.x, p.y + 0.5, p.z), 1 - Math.exp(-dt * 4));
    camera.lookAt(lookTarget);
    return;
  }
  const fwd = flight.forward();
  camTarget.copy(flight.pos).addScaledVector(fwd, -13.5);
  camTarget.y = flight.pos.y + 4.4;
  if (snap) camera.position.copy(camTarget);
  else camera.position.lerp(camTarget, 1 - Math.exp(-dt * 5));
  lookTarget.copy(flight.pos).addScaledVector(fwd, 26);
  lookTarget.y += 1.2;
  if (snap) camLook.copy(lookTarget);
  else camLook.lerp(lookTarget, 1 - Math.exp(-dt * 7));
  camera.lookAt(camLook);
  camera.rotateZ(-flight.bankAngle * 0.32);
}

// ---- shot mode ---------------------------------------------------------------
if (shotName === 'menu') {
  // Parked on the home strip; the menu camera orbits her.
  hud.showMenu();
} else if (shotName) {
  autopilot = true;
  uiState = 'flying';
  hud.showHud();
  applyShot(flight, shotName);
  throttle = flight.throttle;
  // Settle the framing with fixed steps so the shot is stable.
  for (let i = 0; i < 150; i++) {
    const inp = flight.autopilot();
    flight.update(1 / 60, inp);
    world.update(1 / 60, i / 60);
  }
  flight.events.length = 0;
  snapCamera = true; // first rendered frame puts the camera exactly in place
} else {
  hud.showMenu();
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---- the loop ---------------------------------------------------------------
const clock = new THREE.Clock();
let elapsed = 0;

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  if (uiState === 'flying' && !paused) {
    const input = autopilot ? flight.autopilot() : readInput();
    if (autopilot) throttle = input.throttle;
    flight.update(dt, input);
    drainEvents();
  }
  if (uiState === 'menu' || uiState === 'flying') world.update(dt, elapsed);
  plane.group.position.copy(flight.pos);
  plane.group.rotation.order = 'YXZ';
  plane.group.rotation.y = flight.yaw + Math.PI;
  plane.group.rotation.x = flight.pitchAngle;
  plane.group.rotation.z = -flight.bankAngle;
  plane.update(dt, flight.speed, flight.throttle, elapsed);
  updateCamera(dt, elapsed);
  hud.update(flight.snapshot(), autopilot);
  audio.setState(flight.speed / PLANE.maxSpeed, flight.throttle);
  renderer.render(scene, camera);
}
frame();

// Test and automation hooks (also how the scripted playtest drives the game).
window.__ridge = {
  flight,
  snapshot: () => flight.snapshot(),
  start: startGame,
  restart,
  setAutopilot(v) {
    autopilot = v;
  },
  state: () => uiState,
  title: `${GAME_TITLE} — ${GAME_SUBTITLE}`,
  tagline: GAME_TAGLINE,
};
