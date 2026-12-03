// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh grid for a fixed amount of race time, steered by a simple
// autopilot (aim at a point up the road, brake for the bend ahead, nitro on the
// straights), so the frame is what a real race looks like and the same seed always
// gives the same frame.

import { STEP } from './config.js';
import { EVENT_FINISH } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 0;
const PLAY_SECONDS = 24;
const END_LIMIT_SECONDS = 150;

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Steering and throttle for the player car, from where the road goes next. */
function autopilot(world, track) {
  const player = world.state.player;
  const look = track.at(player.s + 210);
  // Overtake: if a rival sits right ahead, aim for the other side of the road.
  let shift = 0;
  const fx = Math.cos(player.angle);
  const fy = Math.sin(player.angle);
  for (const car of world.state.cars) {
    if (car.isPlayer) continue;
    const dx = car.x - player.x;
    const dy = car.y - player.y;
    const ahead = dx * fx + dy * fy;
    const side = dx * -fy + dy * fx;
    if (ahead > 0 && ahead < 170 && Math.abs(side) < 46) {
      shift = side > 0 ? -38 : 38;
      break;
    }
  }
  const tx = look.x + look.nx * shift;
  const ty = look.y + look.ny * shift;
  const dx = tx - player.x;
  const dy = ty - player.y;
  const wanted = Math.atan2(dy, dx);
  let steer = wrapAngle(wanted - player.angle) * 2.1;
  steer = Math.max(-1, Math.min(1, steer));

  const ahead = track.at(player.s + 320);
  const bend = Math.abs(track.curve[ahead.index] || 0);
  // Lift off only for the sharpest bends; the car scrubs speed in the corner itself.
  const throttle = bend > 0.0022 && player.speed > 430 ? 0 : 1;
  const nitro = bend < 0.001 && player.speed > 250 && player.nitro > 0.4;
  return { throttle, steer, nitro };
}

/**
 * Set the world to the named scene (start, play or end; any other name is start) and
 * return the screen to draw over it.
 */
export function stageShot(name, world, track) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    return { screen: SCREEN_TITLE, countdown: null };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    const drive = autopilot(world, track);
    const events = world.step(STEP, drive, true);
    if (events & EVENT_FINISH) break;
    if (world.state.over) break;
  }
  const over = world.state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, countdown: null };
}
