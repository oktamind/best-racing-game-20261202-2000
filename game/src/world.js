// The race itself, with no drawing and no browser in it: eight cars on the Copperline
// Canyon grid, arcade physics (throttle, steering, grip, off-track drag, nitro),
// AI rivals that follow the racing line, lap counting through checkpoints, live
// positions, and the race clock. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react without the world knowing about
// screens or sound. Nothing here allocates after createWorld returns.

import { CAR, DRIVERS, RACE, TRACK } from './config.js';
import { nearestSample } from './track.js';

export const EVENT_FINISH = 1;
export const EVENT_LAP = 2;
export const EVENT_FINAL_LAP = 4;
export const EVENT_COUNTDOWN = 8;

const TAU = Math.PI * 2;

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createWorld(track, random) {
  const cars = [];
  for (let i = 0; i < RACE.cars; i += 1) {
    const d = DRIVERS[i];
    cars.push({
      index: i,
      name: d.name,
      colour: d.colour,
      stripe: d.stripe,
      player: !!d.player,
      x: 0, y: 0, angle: 0, vx: 0, vy: 0,
      speed: 0,
      // Racing-line offset and pace: rivals spread across the road width so the
      // pack does not stack onto one line and shove itself off the track.
      lineOffset: i === 0 ? 0 : ((i - 1) % 7 - 3) * 9,
      pace: 0.93 + random() * 0.07,
      seg: 0,
      offTrack: false,
      lap: 1,
      lapStart: 0,
      lastLapMs: 0,
      bestLapMs: 0,
      totalMs: 0,
      finished: false,
      finishMs: 0,
      position: i + 1,
      nitroLeft: CAR.nitroSeconds,
      nitroOn: false,
      skid: 0,
      // Checkpoints: the car must pass quarter, half and three-quarter marks
      // before the start line counts as a lap.
      cp: [false, false, false],
      prevSeg: 0,
    });
  }

  const state = {
    cars,
    phase: 'title', // title | countdown | race | finished
    countdownMs: RACE.countdown * 1000,
    raceMs: 0,
    results: [],
    toast: '',
    toastMs: 0,
  };

  function placeOnGrid() {
    // Two-by-two grid behind the start line (sample 0), staggered, facing the
    // road ahead: the departure heading, not the approach chord — the final corner
    // meets the straight at an angle, and facing the approach would aim the grid
    // at the southern edge of the road.
    const s0 = track.samples[0];
    const ahead = track.samples[30].angle;
    const nx = Math.cos(ahead + Math.PI / 2);
    const ny = Math.sin(ahead + Math.PI / 2);
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      const row = Math.floor(i / 2);
      const side = i % 2 === 0 ? -1 : 1;
      const back = 52 + row * 62;
      car.x = s0.x - Math.cos(ahead) * back + nx * side * 34;
      car.y = s0.y - Math.sin(ahead) * back + ny * side * 34;
      car.angle = ahead;
      car.vx = 0;
      car.vy = 0;
      car.speed = 0;
      car.seg = (track.count - Math.round(back / (track.length / track.count)) + track.count) % track.count;
      car.prevSeg = car.seg;
      car.lap = 1;
      car.lapStart = 0;
      car.lastLapMs = 0;
      car.bestLapMs = 0;
      car.totalMs = 0;
      car.finished = false;
      car.finishMs = 0;
      car.position = i + 1;
      car.nitroLeft = CAR.nitroSeconds;
      car.nitroOn = false;
      car.skid = 0;
      car.cp = [false, false, false];
    }
    state.raceMs = 0;
    state.countdownMs = RACE.countdown * 1000;
    state.results = [];
    state.toast = '';
    state.toastMs = 0;
  }

  function reset() {
    placeOnGrid();
    state.phase = 'title';
  }

  function startCountdown() {
    placeOnGrid();
    state.phase = 'countdown';
  }

  /** Steer one car toward its target point on the racing line. Returns {throttle, steer}. */
  function aiDrive(car, dt) {
    // Short lookahead: a point far around a bend pulls the car across the corner.
    // Off the tarmac, aim at the road right ahead instead: aiming far ahead from
    // the infield would cut straight across it and shortcut the circuit.
    const look = car.offTrack ? 3 : 14 + Math.abs(car.speed) * 0.05;
    const aheadIdx = (car.seg + Math.round(look)) % track.count;
    const target = track.samples[aheadIdx];
    const tx = target.x + Math.cos(target.angle + Math.PI / 2) * car.lineOffset;
    const ty = target.y + Math.sin(target.angle + Math.PI / 2) * car.lineOffset;
    const want = Math.atan2(ty - car.y, tx - car.x);
    const diff = angleDiff(want, car.angle);
    // Brake for the corner ahead: the sharper the turn, the slower the target speed.
    let corner = 0;
    for (let k = 10; k < 60; k += 6) {
      corner = Math.max(corner, track.samples[(car.seg + k) % track.count].curve);
    }
    const targetSpeed = CAR.topSpeed * car.pace * clamp(1 - corner * 12, 0.35, 1);
    // Rubber-band a touch so the pack never strings out into a procession.
    const player = cars[0];
    const gap = (player.lap * track.count + player.seg) - (car.lap * track.count + car.seg);
    const banded = targetSpeed * (gap > 400 ? 1.04 : gap < -400 ? 0.97 : 1);
    // Brake for real when above the corner speed: coasting on drag alone arrives
    // at every hairpin far too fast.
    let throttle = car.speed < banded ? 1 : car.speed > banded + 40 ? -1 : 0;
    let steer = clamp(diff * 2.4, -1, 1);
    // Lift off when another car is right in front, instead of ramming it.
    for (const other of cars) {
      if (other === car) continue;
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const d = Math.hypot(dx, dy);
      if (d < 78 && Math.abs(angleDiff(Math.atan2(dy, dx), car.angle)) < 0.6) {
        throttle = 0;
        steer = clamp(steer + (car.lineOffset >= 0 ? -0.4 : 0.4), -1, 1);
        break;
      }
    }
    return { throttle, steer, brake: car.speed > banded + 60 };
  }

  function stepCar(car, drive, dt, locked) {
    const top = car.nitroOn ? CAR.nitroTopSpeed : CAR.topSpeed;
    const topHere = car.offTrack ? Math.min(top, CAR.offTrackTop) : top;
    if (!locked) {
      if (drive.throttle > 0) {
        const accel = CAR.accel * (car.nitroOn ? 1.5 : 1);
        car.speed += accel * dt;
      } else if (drive.throttle < 0) {
        car.speed -= (car.speed > 40 ? CAR.brake : CAR.accel * 0.55) * dt;
      }
      // Drag + rolling resistance, heavier off the tarmac.
      const drag = 0.22 + (car.offTrack ? CAR.offTrackDrag : 0) * 0.22 + (car.speed > topHere ? 1.4 : 0);
      car.speed -= car.speed * drag * dt;
      car.speed = clamp(car.speed, -CAR.reverseTop, topHere * 1.06);
      // Steering bites harder at moderate speed, less at a standstill or flat out.
      const steerAuthority = clamp(Math.abs(car.speed) / 220, 0, 1) * (1 - clamp(Math.abs(car.speed) / 1600, 0, 0.55));
      car.angle += drive.steer * CAR.steerRate * steerAuthority * dt * (car.speed < 0 ? -1 : 1);
    } else {
      car.speed = 0;
    }
    // Velocity follows the heading, with a sideways component the grip scrubs away.
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const fwd = car.vx * fx + car.vy * fy;
    const latX = car.vx - fwd * fx;
    const latY = car.vy - fwd * fy;
    const grip = Math.exp(-CAR.grip * dt);
    car.vx = fwd * fx + latX * grip;
    car.vy = fwd * fy + latY * grip;
    // Blend the velocity toward the heading speed (the arcade part).
    const blend = 1 - Math.exp(-8 * dt);
    car.vx += (fx * car.speed - car.vx) * blend;
    car.vy += (fy * car.speed - car.vy) * blend;
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.skid = clamp(Math.hypot(latX, latY) / 260, 0, 1);
    // Where am I on the circuit?
    const near = nearestSample(track, car.x, car.y, car.seg);
    car.seg = near.index;
    car.offTrack = near.dist > TRACK.halfWidth;
    // Nitro drains only while held and moving.
    car.nitroOn = !!drive.nitro && car.nitroLeft > 0 && car.speed > 60 && !locked;
    if (car.nitroOn) car.nitroLeft = Math.max(0, car.nitroLeft - dt);
  }

  function lapCheck(car, events) {
    const n = track.count;
    const prev = car.prevSeg;
    const now = car.seg;
    // Wrapped past the start line?
    if (prev > n * 0.85 && now < n * 0.15) {
      if (car.cp[0] && car.cp[1] && car.cp[2]) {
        const lapMs = state.raceMs - car.lapStart;
        car.lastLapMs = lapMs;
        if (car.bestLapMs === 0 || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
        car.lap += 1;
        car.lapStart = state.raceMs;
        car.cp = [false, false, false];
        car.nitroLeft = CAR.nitroSeconds; // a fresh nitro charge every lap
        if (car.lap > RACE.laps) {
          car.finished = true;
          car.finishMs = state.raceMs;
          state.results.push(car);
          if (car.player) return events | EVENT_FINISH;
          return events;
        }
        if (car.player) {
          events |= EVENT_LAP;
          if (car.lap === RACE.laps) events |= EVENT_FINAL_LAP;
        }
      } else {
        // Crossed the line without the checkpoints (cut the course): no lap.
        car.cp = [false, false, false];
      }
    }
    const prog = now / n;
    if (prog > 0.22 && prog < 0.4) car.cp[0] = true;
    if (prog > 0.47 && prog < 0.65) car.cp[1] = true;
    if (prog > 0.72 && prog < 0.9) car.cp[2] = true;
    car.prevSeg = now;
    return events;
  }

  function collide() {
    // Circle push-apart between cars, plus a small speed trade on impact.
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = CAR.length * 0.82;
        if (d > 0.01 && d < min) {
          // Half the overlap each: a nudge, not a shove into the sand.
          const push = (min - d) / 4;
          const ux = dx / d;
          const uy = dy / d;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
          const trade = 0.12;
          const aSpeed = a.speed;
          a.speed = a.speed * (1 - trade) + b.speed * trade;
          b.speed = b.speed * (1 - trade) + aSpeed * trade;
        }
      }
    }
  }

  function updatePositions() {
    const order = [...cars].sort((a, b) => {
      const pa = (a.finished ? RACE.laps + 1 : a.lap) * track.count + a.seg;
      const pb = (b.finished ? RACE.laps + 1 : b.lap) * track.count + b.seg;
      return pb - pa;
    });
    order.forEach((car, i) => {
      car.position = i + 1;
    });
  }

  /** One fixed step. `drive` is the player's input ({throttle, steer, nitro}).
   *  Returns EVENT_* flags. */
  function step(dt, drive) {
    let events = 0;
    if (state.toastMs > 0) state.toastMs -= dt * 1000;
    if (state.phase === 'countdown') {
      const before = Math.ceil(state.countdownMs / 1000);
      state.countdownMs -= dt * 1000;
      const after = Math.ceil(state.countdownMs / 1000);
      if (after !== before) events |= EVENT_COUNTDOWN;
      if (state.countdownMs <= 0) {
        state.phase = 'race';
        state.toast = 'GO!';
        state.toastMs = 900;
      }
      // Cars sit on the grid, engines revving: no movement yet.
      for (const car of cars) stepCar(car, { throttle: 0, steer: 0, nitro: false }, dt, true);
      return events;
    }
    if (state.phase !== 'race') return events;
    state.raceMs += dt * 1000;
    const player = cars[0];
    stepCar(player, drive, dt, false);
    for (let i = 1; i < cars.length; i += 1) {
      const car = cars[i];
      if (car.finished) continue;
      const ai = aiDrive(car, dt);
      stepCar(car, { throttle: ai.throttle, steer: ai.steer, nitro: false, brake: ai.brake }, dt, false);
      if (ai.brake && car.speed > 0) car.speed -= CAR.brake * 0.5 * dt;
    }
    collide();
    for (const car of cars) {
      if (!car.finished) events = lapCheck(car, events);
    }
    updatePositions();
    if (player.finished) {
      state.phase = 'finished';
      // The cars still rolling get their finishing order by position.
      const rest = [...cars].filter((c) => !c.finished).sort((a, b) => a.position - b.position);
      for (const c of rest) {
        c.finished = true;
        c.finishMs = state.raceMs + c.position * 2500;
        state.results.push(c);
      }
      state.results.sort((a, b) => a.finishMs - b.finishMs);
    }
    return events;
  }

  reset();
  return { state, reset, startCountdown, step, cars, track };
}
