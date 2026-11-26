// The cockpit: every instrument the rules ask for — altitude, speed, heading —
// plus throttle, fuel, time, rings and score, all as lit DOM instruments.
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

function fmtTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function bindHud(doc) {
  const el = (id) => doc.getElementById(id);
  const els = {
    hud: el('hud'),
    speed: el('hud-speed'),
    alt: el('hud-alt'),
    hdg: el('hud-hdg'),
    thrFill: el('hud-thr-fill'),
    thrVal: el('hud-thr-val'),
    fuelFill: el('hud-fuel-fill'),
    fuelVal: el('hud-fuel-val'),
    time: el('hud-time'),
    rings: el('hud-rings'),
    score: el('hud-score'),
    vspeed: el('hud-vspeed'),
    horizon: el('horizon-disc'),
    horizonPitch: el('horizon-pitch'),
    toast: el('toast'),
    objective: el('hud-objective'),
    menu: el('screen-menu'),
    crash: el('screen-crash'),
    done: el('screen-done'),
    crashReason: el('crash-reason'),
    crashScore: el('crash-score'),
    doneScore: el('done-score'),
    doneDetail: el('done-detail'),
    autoBadge: el('hud-auto'),
  };
  let toastTimer = 0;

  function toast(text, ms = 2600) {
    els.toast.textContent = text;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), ms);
  }

  function showOnly(screen) {
    for (const s of [els.menu, els.crash, els.done]) {
      if (s) s.classList.toggle('hidden', s !== screen);
    }
    els.hud.classList.toggle('hidden', screen === els.menu);
  }

  return {
    update(snap, autopilot) {
      els.speed.textContent = String(snap.speedKt);
      els.alt.textContent = String(snap.altFt);
      const hdg = snap.headingDeg;
      els.hdg.textContent = `${String(hdg).padStart(3, '0')}° ${COMPASS[Math.round(hdg / 22.5) % 16]}`;
      els.thrFill.style.width = `${Math.round(snap.throttle * 100)}%`;
      els.thrVal.textContent = `${Math.round(snap.throttle * 100)}%`;
      els.fuelFill.style.width = `${snap.fuel}%`;
      els.fuelVal.textContent = `${snap.fuel}%`;
      els.fuelFill.classList.toggle('low', snap.fuel < 25);
      els.time.textContent = fmtTime(snap.time);
      els.rings.textContent = `${snap.ringsPassed}/${snap.ringTotal}`;
      els.score.textContent = String(snap.score);
      const vs = snap.vspeed * 196.85; // m/s to ft/min
      els.vspeed.textContent = `${vs >= 0 ? '+' : ''}${Math.round(vs)} fpm`;
      // Artificial horizon: the disc rolls with the bank, the pitch ladder slides.
      els.horizon.style.transform = `rotate(${-snap.bankDeg}deg)`;
      els.horizonPitch.style.transform = `translateY(${snap.pitchDeg * 1.6}px)`;
      els.autoBadge.classList.toggle('hidden', !autopilot);
      els.objective.textContent =
        snap.mode === 'ground'
          ? 'THROTTLE UP — ROTATE AT 60 KT'
          : snap.ringsPassed < snap.ringTotal
            ? `FLY RING ${snap.ringsPassed + 1} OF ${snap.ringTotal}`
            : snap.mode === 'landed' || snap.mode === 'done'
              ? 'LANDED — WELCOME HOME'
              : 'ALL RINGS CLEAR — LAND AT SUMMIT STRIP';
    },
    toast,
    showMenu() {
      showOnly(els.menu);
    },
    showCrash(reason, score) {
      els.crashReason.textContent = reason;
      els.crashScore.textContent = `SCORE ${score}`;
      showOnly(els.crash);
    },
    showDone(score, landScore, ringsPassed, ringTotal, time) {
      els.doneScore.textContent = `SCORE ${score}`;
      els.doneDetail.textContent =
        `Rings ${ringsPassed}/${ringTotal} · Landing +${landScore} · Time ${fmtTime(time)}`;
      showOnly(els.done);
    },
    showHud() {
      showOnly(null);
    },
  };
}
