// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The race moves between five screens: title, countdown, play, paused and results.
//
// ?seed=N fixes the track dressing and rival jitter. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, CAR, COUNTDOWN, LAPS, STEP } from './config.js';
import { createRandom } from './random.js';
import { buildTrack } from './track.js';
import { createWorld, EVENT_BOOST, EVENT_BUMP, EVENT_FINISH, EVENT_LAP } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : (Date.now() % 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const track = buildTrack(random);
const world = createWorld(track, random);
const renderer = createRenderer(canvas);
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
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world, track);
  let painted = 0;
  function paint() {
    renderer.draw(world, track, scene.screen, { countdown: scene.countdown });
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
  let countdownLeft = 0;
  let countdownShown = '';
  let racing = false;

  function announce(message) {
    status.textContent = message;
  }

  function beginCountdown() {
    world.reset();
    racing = false;
    countdownLeft = COUNTDOWN.step * 3;
    countdownShown = '3';
    screen = SCREEN_COUNTDOWN;
    audio.unlock();
    audio.count(false);
    announce('Get ready. Three, two, one, go.');
  }

  function endRace(win) {
    screen = SCREEN_OVER;
    racing = false;
    audio.finish(win);
    const total = world.state.player.finishMs || Math.round(world.state.time * 1000);
    if (!best || total < best) {
      best = total;
      saveBest(best);
    }
    announce(`Race over. You finished ${world.position()} of 4 in ${renderer.formatMs(total)}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) {
      beginCountdown();
      return;
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) beginCountdown();
    else if (actions & ACTION_CONFIRM && screen === SCREEN_OVER) beginCountdown();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
    if (actions & ACTION_CONFIRM) audio.unlock();
  }

  function step() {
    if (screen === SCREEN_COUNTDOWN) {
      countdownLeft -= STEP;
      const shown = countdownLeft > COUNTDOWN.step * 2 ? '3' : countdownLeft > COUNTDOWN.step ? '2' : countdownLeft > 0 ? '1' : 'GO!';
      if (shown !== countdownShown) {
        countdownShown = shown;
        audio.count(shown === 'GO!');
      }
      if (countdownLeft <= 0) {
        screen = SCREEN_PLAY;
        racing = true;
        announce('Go!');
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const drive = {
      throttle: input.throttle(),
      steer: input.steer(),
      nitro: input.nitroHeld(),
    };
    const events = world.step(STEP, drive, true);
    if (events & EVENT_LAP) audio.lap();
    if (events & EVENT_BOOST) audio.boost();
    if (events & EVENT_BUMP) audio.bump();
    if (events & EVENT_FINISH) endRace(world.position() === 1);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const player = world.state.player;
    audio.engine(Math.min(1, Math.abs(player.speed) / (CAR.topSpeed + CAR.nitroBoost)), racing);
    renderer.draw(world, track, screen, { countdown: countdownShown });
  }

  // Leaving the tab pauses a running race rather than letting rivals drive unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Circuit. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
