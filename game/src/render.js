// Everything the eye sees: the sunset circuit, the cars, the particles, the HUD and
// the four screens (title, countdown, play, paused, results). The camera follows the
// player's car; the world is drawn north-up so the track reads at a glance.

import { CAR, FONT, FONT_DISPLAY, HALF_WIDTH, LAPS, PALETTE, VIEW } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const RIVAL_NAMES = ['AZURA', 'SOL', 'VEXA'];
const PLAYER_NAME = 'YOU';

function formatMs(ms) {
  const total = Math.max(0, Math.round(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const tenths = Math.floor((total % 1000) / 100);
  return `${m}:${String(s).padStart(2, '0')}.${tenths}`;
}

function kmh(speed) {
  return Math.max(0, Math.round(Math.abs(speed) * 0.42));
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let grassPattern = null;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    offsetX = (canvas.width - VIEW.width * scale) / 2;
    offsetY = (canvas.height - VIEW.height * scale) / 2;
  }
  resize();
  window.addEventListener('resize', resize);

  // A mottled grass tile, painted once and repeated across the infield.
  function makeGrass() {
    const tile = document.createElement('canvas');
    tile.width = 256;
    tile.height = 256;
    const g = tile.getContext('2d');
    g.fillStyle = PALETTE.grass;
    g.fillRect(0, 0, 256, 256);
    let seed = 1234567;
    const rnd = () => {
      seed = (seed + 0x6d2b79f5) >>> 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < 900; i += 1) {
      g.fillStyle = rnd() < 0.5 ? PALETTE.grassDark : PALETTE.grassLight;
      g.globalAlpha = 0.25 + rnd() * 0.3;
      g.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 5, 2 + rnd() * 5);
    }
    g.globalAlpha = 1;
    grassPattern = ctx.createPattern(tile, 'repeat');
  }
  makeGrass();

  function drawTrack(world, track, camera) {
    const pts = track.points;
    // Grass.
    ctx.fillStyle = grassPattern;
    ctx.fillRect(camera.x - 40, camera.y - 40, VIEW.width + 80, VIEW.height + 80);

    // Lake in the infield.
    ctx.fillStyle = PALETTE.water;
    ctx.beginPath();
    ctx.ellipse(track.lake.x, track.lake.y, track.lake.rx, track.lake.ry, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.sand;
    ctx.lineWidth = 6;
    ctx.stroke();

    // Grandstands.
    for (const stand of track.stands) {
      ctx.save();
      ctx.translate(stand.x, stand.y);
      ctx.rotate(stand.angle);
      ctx.fillStyle = PALETTE.stand;
      ctx.fillRect(-stand.w / 2, -stand.h / 2, stand.w, stand.h);
      ctx.fillStyle = PALETTE.standRoof;
      ctx.fillRect(-stand.w / 2, -stand.h / 2, stand.w, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 9; i += 1) ctx.fillRect(-stand.w / 2 + 14 + i * 26, -stand.h / 2 + 24, 10, 12);
      ctx.restore();
    }

    // Asphalt: one wide stroke along the centreline.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = HALF_WIDTH * 2;
    ctx.stroke();

    // Kerbs: red and white dashes along both edges.
    for (const side of [-1, 1]) {
      for (let i = 0; i < pts.length; i += 6) {
        const j = (i + 3) % pts.length;
        const nx = track.normal[i][0];
        const ny = track.normal[i][1];
        ctx.strokeStyle = Math.floor(i / 6) % 2 === 0 ? PALETTE.curbRed : PALETTE.curbWhite;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(pts[i][0] + nx * side * (HALF_WIDTH + 2), pts[i][1] + ny * side * (HALF_WIDTH + 2));
        ctx.lineTo(pts[j][0] + track.normal[j][0] * side * (HALF_WIDTH + 2), pts[j][1] + track.normal[j][1] * side * (HALF_WIDTH + 2));
        ctx.stroke();
      }
    }

    // Centre dashed line.
    ctx.strokeStyle = 'rgba(245, 217, 10, 0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 30]);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    // Start / finish: a checkered band across the asphalt.
    const sp = track.start;
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.rotate(Math.atan2(sp.ty, sp.tx) + Math.PI / 2);
    const cell = 13;
    for (let row = -2; row < 2; row += 1) {
      for (let col = -4; col < 4; col += 1) {
        ctx.fillStyle = (row + col) % 2 === 0 ? PALETTE.startWhite : PALETTE.startBlack;
        ctx.fillRect(col * cell, row * cell, cell, cell);
      }
    }
    ctx.restore();

    // Boost pads: glowing cyan strips.
    for (const pad of track.boostPads) {
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      ctx.fillStyle = 'rgba(39, 224, 255, 0.85)';
      ctx.fillRect(-16, -HALF_WIDTH + 8, 32, (HALF_WIDTH - 8) * 2);
      ctx.fillStyle = '#e8fbff';
      for (const off of [-30, 0, 30]) {
        ctx.beginPath();
        ctx.moveTo(off - 10, -14);
        ctx.lineTo(off + 10, 0);
        ctx.lineTo(off - 10, 14);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Trees, with a soft shadow.
    for (const tree of track.trees) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(tree.x + 5, tree.y + 6, tree.r, tree.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = tree.shade < 0.5 ? PALETTE.tree : PALETTE.treeLight;
      ctx.beginPath();
      ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(tree.x - tree.r * 0.3, tree.y - tree.r * 0.3, tree.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCar(car, isPlayer, label) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.roundRect(-CAR.length / 2 + 2, -CAR.width / 2 + 3, CAR.length, CAR.width, 7);
    ctx.fill();
    // Body.
    const base = isPlayer ? PALETTE.player : PALETTE.rivals[car.colour % 3];
    const dark = isPlayer ? PALETTE.playerDark : PALETTE.rivalsDark[car.colour % 3];
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 7);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.fillRect(-CAR.length / 2 + 4, -CAR.width / 2 + 3, 10, CAR.width - 6);
    // Cabin and nose stripe.
    ctx.fillStyle = '#10151c';
    ctx.beginPath();
    ctx.roundRect(-6, -CAR.width / 2 + 5, 16, CAR.width - 10, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(CAR.length / 2 - 8, -CAR.width / 2 + 4, 4, CAR.width - 8);
    // Wheels.
    ctx.fillStyle = '#0c0e11';
    for (const [wx, wy] of [[-13, -CAR.width / 2 - 2], [13, -CAR.width / 2 - 2], [-13, CAR.width / 2 - 2], [13, CAR.width / 2 - 2]]) {
      ctx.fillRect(wx, wy, 10, 5);
    }
    // Nitro flame.
    if (car.boostLeft > 0 || (isPlayer && car.nitro < CAR.nitroMax - 0.05 && car.speed > 500)) {
      ctx.fillStyle = '#ffcf3f';
      ctx.beginPath();
      ctx.moveTo(-CAR.length / 2 - 4, -7);
      ctx.lineTo(-CAR.length / 2 - 20, 0);
      ctx.lineTo(-CAR.length / 2 - 4, 7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Name tag.
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(label, car.x + 1, car.y - CAR.width / 2 - 8 + 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, car.x, car.y - CAR.width / 2 - 8);
  }

  function drawParticles(world) {
    for (const p of world.state.particles) {
      const alpha = Math.max(0, p.life / p.max);
      if (p.kind === 'spark') {
        ctx.fillStyle = `rgba(255, 207, 63, ${alpha})`;
      } else if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(220, 220, 220, ${alpha * 0.5})`;
      } else {
        ctx.fillStyle = `rgba(201, 168, 106, ${alpha * 0.8})`;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - alpha * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawMinimap(track, world) {
    const w = 190;
    const h = 118;
    const x0 = VIEW.width - w - 16;
    const y0 = 16;
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath();
    ctx.roundRect(x0 - 8, y0 - 8, w + 16, h + 16, 10);
    ctx.fill();
    const sx = w / 2560;
    const sy = h / 1600;
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    track.points.forEach(([px, py], i) => {
      const mx = x0 + px * sx;
      const my = y0 + py * sy;
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of world.state.cars) {
      ctx.fillStyle = car.isPlayer ? PALETTE.player : '#ffffff';
      ctx.beginPath();
      ctx.arc(x0 + car.x * sx, y0 + car.y * sy, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHud(world, track, screen, countdown) {
    const player = world.state.player;
    // Top-left: lap, time, best.
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath();
    ctx.roundRect(16, 16, 250, 96, 10);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `800 26px ${FONT_DISPLAY}`;
    ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 30, 48);
    ctx.font = `600 17px ${FONT}`;
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText(`TIME ${formatMs(world.state.time * 1000)}`, 30, 76);
    ctx.fillText(`BEST ${world.state.bestLapMs ? formatMs(world.state.bestLapMs) : '--:--.-'}`, 30, 100);

    // Top-right: position + speed sit under the minimap.
    drawMinimap(track, world);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.hudGold;
    ctx.font = `800 44px ${FONT_DISPLAY}`;
    ctx.fillText(`${world.position()}${['st', 'nd', 'rd'][world.position() - 1] || 'th'}`, VIEW.width - 30, 196);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `800 30px ${FONT_DISPLAY}`;
    ctx.fillText(`${kmh(player.speed)}`, VIEW.width - 30, 232);
    ctx.font = `600 14px ${FONT}`;
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('km/h', VIEW.width - 30, 252);

    // Bottom-left: nitro meter.
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.beginPath();
    ctx.roundRect(16, VIEW.height - 52, 250, 36, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('NITRO [SPACE]', 30, VIEW.height - 28);
    ctx.fillStyle = '#17324a';
    ctx.beginPath();
    ctx.roundRect(120, VIEW.height - 40, 132, 12, 6);
    ctx.fill();
    ctx.fillStyle = '#27e0ff';
    ctx.beginPath();
    ctx.roundRect(120, VIEW.height - 40, 132 * (player.nitro / CAR.nitroMax), 12, 6);
    ctx.fill();

    // Bottom-centre: off-track warning.
    if (player.offroad && screen === SCREEN_PLAY) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd23f';
      ctx.font = `800 20px ${FONT_DISPLAY}`;
      ctx.fillText('OFF TRACK — SLOW!', VIEW.width / 2, VIEW.height - 24);
    }

    // Countdown numerals.
    if (screen === SCREEN_COUNTDOWN) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffb347';
      ctx.font = `800 120px ${FONT_DISPLAY}`;
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 18;
      ctx.fillText(countdown, VIEW.width / 2, VIEW.height / 2 + 40);
      ctx.shadowBlur = 0;
    }
  }

  function drawTitle(world) {
    ctx.fillStyle = 'rgba(10, 14, 20, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.title;
    ctx.font = `800 84px ${FONT_DISPLAY}`;
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 24;
    ctx.fillText('EMBER CIRCUIT', VIEW.width / 2, 240);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 26px ${FONT}`;
    ctx.fillText('Sunset Grand Prix  ·  3 laps  ·  4 cars  ·  first past the line wins', VIEW.width / 2, 292);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `600 19px ${FONT}`;
    ctx.fillText('↑ / W accelerate    ↓ / S brake    ← → steer    SPACE nitro    P pause', VIEW.width / 2, 340);
    ctx.fillStyle = PALETTE.hudGold;
    ctx.font = `800 24px ${FONT_DISPLAY}`;
    ctx.fillText('Press SPACE or click to start', VIEW.width / 2, 410);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText('Boost pads glow cyan. Stay on the asphalt — the grass is slow.', VIEW.width / 2, 448);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10, 14, 20, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 64px ${FONT_DISPLAY}`;
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `600 20px ${FONT}`;
    ctx.fillText('Press P or SPACE to keep racing', VIEW.width / 2, VIEW.height / 2 + 44);
  }

  function drawResults(world) {
    const player = world.state.player;
    ctx.fillStyle = 'rgba(10, 14, 20, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    const place = world.position();
    ctx.fillStyle = place === 1 ? PALETTE.hudGold : '#ffffff';
    ctx.font = `800 72px ${FONT_DISPLAY}`;
    ctx.fillText(place === 1 ? 'YOU WIN!' : `FINISHED ${place}${['st', 'nd', 'rd'][place - 1] || 'th'}`, VIEW.width / 2, 210);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText(`Total time  ${formatMs(player.finishMs || world.state.time * 1000)}      Best lap  ${world.state.bestLapMs ? formatMs(world.state.bestLapMs) : '--:--.-'}`, VIEW.width / 2, 268);
    ctx.font = `600 20px ${FONT}`;
    ctx.fillStyle = PALETTE.hudDim;
    const rows = world.standings();
    rows.forEach((car, i) => {
      const name = car.isPlayer ? PLAYER_NAME : RIVAL_NAMES[car.colour % 3];
      const time = car.finished ? formatMs(car.finishMs) : `lap ${Math.min(car.lap, LAPS)}`;
      ctx.fillStyle = car.isPlayer ? PALETTE.hudGold : '#ffffff';
      ctx.fillText(`${i + 1}.  ${name}    ${time}`, VIEW.width / 2, 320 + i * 34);
    });
    ctx.fillStyle = PALETTE.hudGold;
    ctx.font = `800 22px ${FONT_DISPLAY}`;
    ctx.fillText('Press R or SPACE to race again', VIEW.width / 2, 500);
  }

  function draw(world, track, screen, extra) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0c1016';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);

    const player = world.state.player;
    const camera = {
      x: Math.max(0, Math.min(2560 - VIEW.width, player.x - VIEW.width / 2)),
      y: Math.max(0, Math.min(1600 - VIEW.height, player.y - VIEW.height / 2)),
    };
    ctx.save();
    ctx.translate(-camera.x, -camera.y);
    drawTrack(world, track, camera);
    drawParticles(world);
    // Rivals first, player on top.
    for (const car of world.state.cars) {
      if (!car.isPlayer) drawCar(car, false, RIVAL_NAMES[car.colour % 3]);
    }
    drawCar(player, true, PLAYER_NAME);
    ctx.restore();

    if (screen === SCREEN_TITLE) drawTitle(world);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawResults(world);
    if (screen !== SCREEN_TITLE) drawHud(world, track, screen, extra && extra.countdown);
  }

  return { draw, formatMs };
}
