// The screenshot scenes behind ?shot=title|race|battle|finish. Each one runs the
// real race forward from the grid with the player driven by the same autopilot the
// AI rivals use, so every frame is what a real race looks like and the same seed
// always gives the same frame.

import { RACE, STEP } from './config.js';
import { SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_RACE, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 0;
const RACE_SECONDS = 9;
const BATTLE_SECONDS = 30;
const FINISH_LIMIT_SECONDS = 600;

/** Steer the player car the way an AI rival would: chase a point ahead on the line. */
function autopilot(world, car) {
  const track = world.track;
  // Short lookahead, same as the rivals: a far point pulls the car across corners.
  const look = 14 + Math.abs(car.speed) * 0.05;
  const aheadIdx = (car.seg + Math.round(look)) % track.count;
  const target = track.samples[aheadIdx];
  const want = Math.atan2(target.y - car.y, target.x - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  let corner = 0;
  for (let k = 10; k < 60; k += 6) {
    corner = Math.max(corner, track.samples[(car.seg + k) % track.count].curve);
  }
  // The staged player runs at 94% pace so the pack stays in frame with it —
  // a lone car on an empty road is a dull screenshot.
  const targetSpeed = 640 * 0.94 * Math.max(0.35, 1 - corner * 12);
  return {
    throttle: car.speed < targetSpeed ? 1 : car.speed > targetSpeed + 40 ? -1 : 0,
    steer: Math.max(-1, Math.min(1, diff * 2.4)),
    nitro: car.lap === RACE.laps && car.seg > track.count * 0.7,
  };
}

function runRace(world, seconds) {
  world.startCountdown();
  // Skip the countdown: the race starts the moment the flag drops.
  world.state.phase = 'race';
  world.state.countdownMs = 0;
  const player = world.cars[0];
  for (let i = 0; i < seconds / STEP; i += 1) {
    world.step(STEP, autopilot(world, player));
    if (world.state.phase === 'finished') break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * race time to show. Any other name stages the title.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'race') {
    runRace(world, RACE_SECONDS);
    return { screen: SCREEN_RACE, best: 0 };
  }
  if (name === 'battle') {
    runRace(world, BATTLE_SECONDS);
    return { screen: SCREEN_RACE, best: 0 };
  }
  if (name === 'finish') {
    runRace(world, FINISH_LIMIT_SECONDS);
    return { screen: world.state.phase === 'finished' ? SCREEN_FINISHED : SCREEN_RACE, best: world.cars[0].finishMs || 0 };
  }
  if (name === 'countdown') {
    world.startCountdown();
    world.state.countdownMs = 2100;
    return { screen: SCREEN_COUNTDOWN, best: 0 };
  }
  return { screen: SCREEN_TITLE, best: 0 };
}

// Keep TITLE_SECONDS referenced so the staging table stays explicit.
export const SHOT_SECONDS = { title: TITLE_SECONDS, race: RACE_SECONDS, battle: BATTLE_SECONDS };
