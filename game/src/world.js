// The race itself, with no drawing and no browser in it: the player's car, three rival
// cars, laps and checkpoints, boost pads, nitro, particles and the race clock. step()
// advances one fixed step and returns what happened as bit flags, so the caller can react
// (sounds, announcements) without the world knowing about screens.

import { BOOST_PAD, CAR, LAPS, RIVAL, STEP } from './config.js';
import { range } from './random.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_BOOST = 4;
export const EVENT_OFFROAD = 8;
export const EVENT_BUMP = 16;

/** Checkpoints, as fractions of a lap, that must be passed in order before a lap counts. */
const CHECKPOINTS = [0.25, 0.5, 0.75];

function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function makeCar(x, y, angle) {
  return {
    x, y, angle,
    vx: 0, vy: 0,
    speed: 0,
    s: 0,
    lateral: 0,
    nearest: 0,
    offroad: false,
    nitro: CAR.nitroMax,
    boostLeft: 0,
    bumpCooldown: 0,
    lap: 1,
    checkpoint: 0,
    lapStart: 0,
    lastLapMs: 0,
    finished: false,
    finishMs: 0,
    gridSlot: 0,
  };
}

export function createWorld(track, random) {
  const start = track.start;
  const state = {
    time: 0,
    cars: [],
    player: null,
    particles: [],
    lapTimes: [],
    bestLapMs: 0,
    over: false,
    winner: null,
  };

  // Grid: player last, rivals ahead, two by two, just behind the start line.
  const grid = [
    { slot: 0, dx: -26, ds: -46 },
    { slot: 1, dx: 26, ds: -46 },
    { slot: 2, dx: -26, ds: -92 },
    { slot: 3, dx: 26, ds: -92 },
  ];
  const colours = [0, 1, 2, 3];
  for (let i = 0; i < 4; i += 1) {
    const slot = grid[i];
    const pose = track.at(slot.ds);
    const x = pose.x + pose.nx * slot.dx;
    const y = pose.y + pose.ny * slot.dx;
    const car = makeCar(x, y, Math.atan2(pose.ty, pose.tx));
    car.s = ((slot.ds % track.length) + track.length) % track.length;
    car.nearest = pose.index;
    car.gridSlot = i;
    car.colour = colours[i];
    car.isPlayer = i === 3;
    car.cruise = RIVAL.cruise[i % RIVAL.cruise.length];
    car.jitter = range(random, 0.94, 1.06);
    state.cars.push(car);
    if (car.isPlayer) state.player = car;
  }

  function reset() {
    state.time = 0;
    state.lapTimes = [];
    state.bestLapMs = 0;
    state.over = false;
    state.winner = null;
    state.particles = [];
    for (const car of state.cars) {
      const slot = grid[car.gridSlot];
      const pose = track.at(slot.ds);
      car.x = pose.x + pose.nx * slot.dx;
      car.y = pose.y + pose.ny * slot.dx;
      car.angle = Math.atan2(pose.ty, pose.tx);
      car.vx = 0;
      car.vy = 0;
      car.speed = 0;
      car.s = ((slot.ds % track.length) + track.length) % track.length;
      car.nearest = pose.index;
      car.offroad = false;
      car.nitro = CAR.nitroMax;
      car.boostLeft = 0;
      car.bumpCooldown = 0;
      car.lap = 1;
      car.checkpoint = 0;
      car.lapStart = 0;
      car.lastLapMs = 0;
      car.finished = false;
      car.finishMs = 0;
    }
  }

  function spawnParticles(car, kind, count) {
    for (let i = 0; i < count; i += 1) {
      if (state.particles.length > 220) return;
      state.particles.push({
        x: car.x - Math.cos(car.angle) * 20 + range(random, -8, 8),
        y: car.y - Math.sin(car.angle) * 20 + range(random, -8, 8),
        vx: -car.vx * 0.2 + range(random, -40, 40),
        vy: -car.vy * 0.2 + range(random, -40, 40),
        life: range(random, 0.3, 0.7),
        max: 0.7,
        kind,
        size: range(random, 3, 7),
      });
    }
  }

  /** Advance one car with arcade physics: engine, steering, grip, drag, off-road. */
  function driveCar(car, throttle, steer, useNitro, dt) {
    const near = track.nearest(car.x, car.y, car.nearest);
    car.nearest = near.index;
    car.s = near.s;
    car.lateral = near.lateral;
    car.offroad = Math.abs(near.lateral) > 52 + 8;

    const top = car.offroad ? 260 : CAR.topSpeed;
    let cap = top;
    if (car.boostLeft > 0) {
      car.boostLeft -= dt;
      cap += BOOST_PAD.kick;
    }
    if (useNitro && car.nitro > 0 && car.speed > 60) {
      car.nitro -= dt;
      cap += CAR.nitroBoost;
      spawnParticles(car, 'spark', 1);
    } else if (!useNitro) {
      car.nitro = Math.min(CAR.nitroMax, car.nitro + CAR.nitroRefill * dt);
    }

    const forwardX = Math.cos(car.angle);
    const forwardY = Math.sin(car.angle);

    if (throttle > 0) car.speed += CAR.accel * throttle * dt;
    else if (throttle < 0) {
      const forwardSpeed = car.vx * forwardX + car.vy * forwardY;
      if (forwardSpeed > 20) car.speed -= CAR.brake * dt;
      else car.speed -= CAR.accel * 0.45 * dt; // reverse, gently
    }
    car.speed -= car.speed * CAR.drag * dt;
    if (car.offroad) car.speed -= car.speed * 1.6 * dt;
    car.speed = Math.max(-140, Math.min(cap, car.speed));

    // Steering bites harder the faster the car goes, up to a point, then eases off.
    const grip = Math.min(1, Math.abs(car.speed) / 240);
    car.angle += steer * CAR.steerRate * grip * dt * (car.speed < 0 ? -1 : 1);

    // Velocity follows the heading; the tyres scrub most of the sideways slide away.
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const fwd = car.vx * fx + car.vy * fy;
    const sideX = car.vx - fx * fwd;
    const sideY = car.vy - fy * fwd;
    car.vx = fx * car.speed + sideX * CAR.slide;
    car.vy = fy * car.speed + sideY * CAR.slide;
    car.x += car.vx * dt;
    car.y += car.vy * dt;

    if (car.offroad && Math.abs(car.speed) > 120) spawnParticles(car, 'dust', 1);
    if (Math.abs(steer) > 0.85 && Math.abs(car.speed) > 380 && !car.offroad) spawnParticles(car, 'smoke', 1);
  }

  /** A rival follows the racing line: steer at a point ahead, brake for corners. */
  function driveRival(car, dt, playerProgress) {
    const look = track.at(car.s + 150);
    const dx = look.x - car.x;
    const dy = look.y - car.y;
    const targetAngle = Math.atan2(dy, dx);
    let steer = wrapAngle(targetAngle - car.angle) * 1.6;
    steer = Math.max(-1, Math.min(1, steer));

    // Slow for the corner ahead: the sharper the bend, the slower.
    const ahead = track.at(car.s + 260);
    const bend = Math.abs(track.curve[ahead.index] || 0);
    let cruise = car.cruise * car.jitter;
    if (bend > 0.0016) cruise *= 0.62;
    else if (bend > 0.0009) cruise *= 0.82;

    // Rubber band: never run away with the race, never fall a lap behind.
    const myProgress = (car.lap - 1) * track.length + car.s;
    if (myProgress - playerProgress > RIVAL.leashAhead) cruise *= 0.86;
    else if (playerProgress - myProgress > RIVAL.leashBehind) cruise *= 1.12;

    const throttle = car.speed < cruise ? 1 : 0;
    driveCar(car, throttle, steer, false, dt);
  }

  function progressOf(car) {
    return (car.lap - 1) * track.length + car.s;
  }

  /** One fixed step. `drive` is { throttle, steer, nitro } for the player. */
  function step(dt, drive, racing) {
    let events = 0;
    state.time += dt;

    const player = state.player;
    const playerProgress = progressOf(player);

    if (racing && !player.finished) {
      driveCar(player, drive.throttle, drive.steer, drive.nitro, dt);
    } else if (!racing) {
      // On the grid the cars sit still; the world only idles its particles.
      driveCar(player, 0, 0, false, 0);
    }

    for (const car of state.cars) {
      if (car.isPlayer || car.finished) continue;
      if (racing) driveRival(car, dt, playerProgress);
    }

    // Boost pads: crossing one fires the kick.
    for (const pad of track.boostPads) {
      for (const car of state.cars) {
        if (car.finished) continue;
        const ds = Math.abs(car.s - pad.s);
        const onPad = Math.min(ds, track.length - ds) < 26 && Math.abs(car.lateral) < 46;
        if (onPad && car.boostLeft <= 0) {
          car.boostLeft = BOOST_PAD.seconds;
          if (car.isPlayer) events |= EVENT_BOOST;
        }
      }
    }

    // Gentle bumper-car contact between the player and the rivals. Positions are
    // always pushed apart, but the speed cut only fires once per half second, so a
    // long rub does not grind the player to a halt.
    for (const car of state.cars) {
      if (car.isPlayer) continue;
      const dx = player.x - car.x;
      const dy = player.y - car.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 40) {
        const push = (40 - d) * 0.5;
        const nx = dx / d;
        const ny = dy / d;
        player.x += nx * push;
        player.y += ny * push;
        if (player.bumpCooldown <= 0) {
          player.speed *= 0.94;
          player.bumpCooldown = 0.5;
          events |= EVENT_BUMP;
        }
      }
    }

    // Laps: checkpoints in order, then the start line closes the lap.
    for (const car of state.cars) {
      if (car.finished) continue;
      const frac = car.s / track.length;
      if (car.checkpoint < CHECKPOINTS.length && frac >= CHECKPOINTS[car.checkpoint] && frac < CHECKPOINTS[car.checkpoint] + 0.2) {
        car.checkpoint += 1;
      }
      const prevS = car.prevS ?? car.s;
      const crossed = prevS > track.length * 0.92 && car.s < track.length * 0.08;
      if (crossed && car.checkpoint >= CHECKPOINTS.length) {
        const lapMs = Math.round((state.time - car.lapStart) * 1000);
        car.lastLapMs = lapMs;
        car.lapStart = state.time;
        car.checkpoint = 0;
        if (car.isPlayer) {
          state.lapTimes.push(lapMs);
          if (!state.bestLapMs || lapMs < state.bestLapMs) state.bestLapMs = lapMs;
          events |= EVENT_LAP;
        }
        car.lap += 1;
        if (car.lap > LAPS) {
          car.finished = true;
          car.finishMs = Math.round(state.time * 1000);
          if (car.isPlayer) {
            state.over = true;
            events |= EVENT_FINISH;
          }
        }
      }
      car.prevS = car.s;
    }

    // The race also ends when every car has finished, so the results screen is final.
    if (!state.over && state.cars.every((c) => c.finished)) {
      state.over = true;
      events |= EVENT_FINISH;
    }

    if (player.offroad) events |= EVENT_OFFROAD;

    // Bump cooldowns tick down.
    for (const car of state.cars) {
      if (car.bumpCooldown > 0) car.bumpCooldown -= dt;
    }

    // Particles age out.
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    return events;
  }

  /** The player's place, 1 to 4, by total progress along the circuit. */
  function position() {
    const ranked = [...state.cars].sort((a, b) => progressOf(b) - progressOf(a));
    return ranked.indexOf(state.player) + 1;
  }

  /** A rival's pace for the results screen: who finished, in what order. */
  function standings() {
    return [...state.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishMs - b.finishMs;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return progressOf(b) - progressOf(a);
    });
  }

  return { state, reset, step, position, standings, progressOf };
}
