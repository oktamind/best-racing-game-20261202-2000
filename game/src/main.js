// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer paints
// what is there. The game moves between five screens: title, countdown, race,
// paused and finished.
//
// ?seed=N fixes the rival behaviour. ?shot=title|countdown|race|battle|finish (with
// &seed=N) stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { buildTrack } from './track.js';
import { createWorld, EVENT_COUNTDOWN, EVENT_FINAL_LAP, EVENT_FINISH, EVENT_LAP } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_RACE, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = buildTrack();
const world = createWorld(track, createRandom(seed));
const renderer = createRenderer(canvas, track, createRandom(seed + 7));
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastCountdown = 3;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    world.startCountdown();
    screen = SCREEN_COUNTDOWN;
    lastCountdown = 3;
    announce('Copperline GP. Three, two, one, go.');
  }

  function finishRace() {
    screen = SCREEN_FINISHED;
    const player = world.cars[0];
    if (best === 0 || player.finishMs < best) {
      best = player.finishMs;
      saveBest(best);
    }
    audio.finish();
    announce(`Race over. You finished P${player.position} in ${player.finishMs} milliseconds.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) audio.setMuted(!audio.isMuted());
    if (actions & ACTION_RESTART && (screen === SCREEN_RACE || screen === SCREEN_PAUSED)) startRace();
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_FINISHED) startRace();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_RACE;
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_RACE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_RACE;
        announce('Racing.');
      }
    }
    // Mouse: clicking the title or results panel starts the race (handled above
    // through ACTION_CONFIRM); clicks mid-race do nothing.
    input.takeClick();
  }

  function step() {
    const drive = {
      throttle: input.throttle(),
      steer: input.steer(),
      nitro: input.nitro(),
    };
    const events = world.step(STEP, drive);
    if (events & EVENT_COUNTDOWN) {
      const n = Math.ceil(world.state.countdownMs / 1000);
      if (n !== lastCountdown) {
        lastCountdown = n;
        audio.countdown(n <= 1);
      }
    }
    if (events & EVENT_LAP) audio.lap();
    if (events & EVENT_FINAL_LAP) {
      world.state.toast = 'FINAL LAP';
      world.state.toastMs = 1800;
    }
    if (events & EVENT_FINISH) finishRace();
    if (world.state.phase === 'race' && screen === SCREEN_COUNTDOWN) screen = SCREEN_RACE;
    if (world.state.phase === 'countdown') screen = SCREEN_COUNTDOWN;
    audio.update(world.cars[0].speed, world.cars[0].skid, screen === SCREEN_RACE);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting rivals drive unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Copperline GP. Press Space or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
