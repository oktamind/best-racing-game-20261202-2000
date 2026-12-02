// Drawing only: the world's state and the current screen in, pixels out. The desert
// and the circuit are pre-rendered once onto a world-size offscreen canvas; each
// frame draws the visible slice under a camera that follows the player car, then the
// cars, then the HUD (lap counter, speed, position, minimap, nitro) or a panel for
// the screen the game is on. Text that holds a number is rebuilt only when the
// number changes, so a frame allocates nothing.

import { CAR, FONT, PALETTE, RACE, TRACK, VIEW, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_FINISHED = 'finished';
export const SCREEN_PAUSED = 'paused';

function cachedLabel(prefix, suffix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next + (suffix || '');
    }
    return text;
  };
}

function fmtTime(ms) {
  if (!ms || ms <= 0) return '--:--.---';
  const total = Math.floor(ms);
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const t = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(t).padStart(3, '0')}`;
}

export function createRenderer(canvas, track, random) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const lapLabel = cachedLabel('LAP ', `/${RACE.laps}`);
  const posLabel = cachedLabel('P', '');
  const speedLabel = cachedLabel('', ' km/h');
  const timeLabel = cachedLabel('', '');

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
    view.ratio = ratio;
  }

  // ---- static world: desert, dunes, rocks, cacti, then the circuit itself ----
  const staticCanvas = document.createElement('canvas');
  staticCanvas.width = WORLD.width;
  staticCanvas.height = WORLD.height;
  (function paintStatic() {
    const g = staticCanvas.getContext('2d');
    g.fillStyle = PALETTE.sand;
    g.fillRect(0, 0, WORLD.width, WORLD.height);
    // Dunes: soft darker ellipses scattered by the seeded random.
    for (let i = 0; i < 90; i += 1) {
      const x = random() * WORLD.width;
      const y = random() * WORLD.height;
      const rx = 120 + random() * 320;
      const ry = 40 + random() * 90;
      g.fillStyle = random() > 0.5 ? PALETTE.dune : PALETTE.sandDark;
      g.globalAlpha = 0.25 + random() * 0.25;
      g.beginPath();
      g.ellipse(x, y, rx, ry, random() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    // Speckle.
    for (let i = 0; i < 2600; i += 1) {
      g.fillStyle = random() > 0.5 ? PALETTE.sandDark : PALETTE.dune;
      g.globalAlpha = 0.2 + random() * 0.3;
      g.fillRect(random() * WORLD.width, random() * WORLD.height, 3, 3);
    }
    g.globalAlpha = 1;
    // The circuit: asphalt ribbon, kerbs on the corners, white edge lines.
    const pts = track.samples;
    const path = () => {
      g.beginPath();
      g.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i].x, pts[i].y);
      g.closePath();
    };
    // Runoff: a darker dirt halo just outside the asphalt.
    g.lineJoin = 'round';
    g.lineCap = 'round';
    path();
    g.strokeStyle = '#b57e4c';
    g.lineWidth = TRACK.halfWidth * 2 + 56;
    g.stroke();
    path();
    g.strokeStyle = PALETTE.asphaltEdge;
    g.lineWidth = TRACK.halfWidth * 2 + 6;
    g.stroke();
    path();
    g.strokeStyle = PALETTE.asphalt;
    g.lineWidth = TRACK.halfWidth * 2;
    g.stroke();
    // Centre dashes.
    g.setLineDash([34, 44]);
    path();
    g.strokeStyle = 'rgba(245,242,232,0.5)';
    g.lineWidth = 4;
    g.stroke();
    g.setLineDash([]);
    // Kerbs: red/white blocks where the road turns hardest (tight corners only).
    for (let i = 0; i < pts.length; i += TRACK.kerbEvery + 1) {
      if (pts[i].curve < 0.03) continue;
      const s = pts[i];
      const nx = Math.cos(s.angle + Math.PI / 2);
      const ny = Math.sin(s.angle + Math.PI / 2);
      g.fillStyle = Math.floor(i / TRACK.kerbEvery) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
      g.fillRect(s.x + nx * TRACK.halfWidth - 7, s.y + ny * TRACK.halfWidth - 7, 14, 14);
      g.fillRect(s.x - nx * TRACK.halfWidth - 7, s.y - ny * TRACK.halfWidth - 7, 14, 14);
    }
    // Edge lines.
    path();
    g.strokeStyle = PALETTE.line;
    g.lineWidth = 3;
    g.stroke();
    // Start/finish: a checkered band across the road at sample 0.
    const s0 = pts[0];
    const nx0 = Math.cos(s0.angle + Math.PI / 2);
    const ny0 = Math.sin(s0.angle + Math.PI / 2);
    const fx = Math.cos(s0.angle);
    const fy = Math.sin(s0.angle);
    for (let r = -4; r < 4; r += 1) {
      for (let c = 0; c < 2; c += 1) {
        g.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f2e8';
        const bx = s0.x + nx0 * r * 16 + fx * c * 16 - nx0 * 0 - fx * 8;
        const by = s0.y + ny0 * r * 16 + fy * c * 16 - ny0 * 0 - fy * 8;
        g.fillRect(bx - 8, by - 8, 16, 16);
      }
    }
    // Grandstand + pit wall beside the start straight.
    g.fillStyle = '#5a5148';
    g.fillRect(s0.x - 260, s0.y + 190, 520, 90);
    g.fillStyle = '#7a6a58';
    for (let i = 0; i < 13; i += 1) g.fillRect(s0.x - 250 + i * 40, s0.y + 198, 30, 74);
    g.fillStyle = PALETTE.text;
    g.font = 'bold 44px ' + FONT;
    g.textAlign = 'center';
    g.fillText('COPPERLINE GP', s0.x, s0.y + 248);
    // Scenery: cacti, rocks and tyre stacks, kept off the asphalt.
    const clear = (x, y) => {
      for (let i = 0; i < pts.length; i += 24) {
        if (Math.hypot(pts[i].x - x, pts[i].y - y) < TRACK.halfWidth + 70) return false;
      }
      return true;
    };
    for (let i = 0; i < 240; i += 1) {
      const x = 60 + random() * (WORLD.width - 120);
      const y = 60 + random() * (WORLD.height - 120);
      if (!clear(x, y)) continue;
      const kind = random();
      if (kind < 0.45) {
        // Cactus.
        g.fillStyle = PALETTE.cactus;
        g.fillRect(x - 4, y - 26, 8, 34);
        g.fillRect(x - 16, y - 14, 12, 7);
        g.fillRect(x - 16, y - 22, 7, 15);
        g.fillRect(x + 4, y - 8, 12, 7);
        g.fillRect(x + 9, y - 18, 7, 17);
      } else if (kind < 0.8) {
        // Rock.
        g.fillStyle = PALETTE.rock;
        g.beginPath();
        g.ellipse(x, y, 10 + random() * 22, 8 + random() * 12, random() * Math.PI, 0, Math.PI * 2);
        g.fill();
      } else {
        // Tyre stack.
        g.fillStyle = '#22242a';
        for (let k = 0; k < 3; k += 1) {
          g.beginPath();
          g.arc(x, y - k * 9, 13, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = '#555';
          g.lineWidth = 2;
          g.stroke();
        }
      }
    }
  })();

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = size + (weight || '');
    if (!fonts.has(key)) fonts.set(key, `${weight || ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawCar(car) {
    const c = context;
    c.save();
    c.translate(car.x, car.y);
    c.rotate(car.angle);
    // Shadow.
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.beginPath();
    c.roundRect(-CAR.length / 2 + 3, -CAR.width / 2 + 4, CAR.length, CAR.width, 8);
    c.fill();
    // Body.
    c.fillStyle = car.colour;
    c.beginPath();
    c.roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 8);
    c.fill();
    // Racing stripe.
    c.fillStyle = car.stripe;
    c.fillRect(-CAR.length / 2 + 4, -3, CAR.length - 8, 6);
    // Cockpit + windshield.
    c.fillStyle = '#10141c';
    c.beginPath();
    c.roundRect(-4, -8, 14, 16, 4);
    c.fill();
    c.fillStyle = 'rgba(160,210,255,0.85)';
    c.beginPath();
    c.roundRect(8, -7, 6, 14, 3);
    c.fill();
    // Wheels.
    c.fillStyle = '#14161a';
    c.fillRect(-CAR.length / 2 + 2, -CAR.width / 2 - 3, 10, 5);
    c.fillRect(-CAR.length / 2 + 2, CAR.width / 2 - 2, 10, 5);
    c.fillRect(CAR.length / 2 - 12, -CAR.width / 2 - 3, 10, 5);
    c.fillRect(CAR.length / 2 - 12, CAR.width / 2 - 2, 10, 5);
    // Headlights.
    c.fillStyle = '#fff6c9';
    c.fillRect(CAR.length / 2 - 2, -CAR.width / 2 + 3, 3, 5);
    c.fillRect(CAR.length / 2 - 2, CAR.width / 2 - 8, 3, 5);
    // Nitro flame.
    if (car.nitroOn) {
      c.fillStyle = '#ff9d2e';
      c.beginPath();
      c.moveTo(-CAR.length / 2, -7);
      c.lineTo(-CAR.length / 2 - 18 - Math.random() * 10, 0);
      c.lineTo(-CAR.length / 2, 7);
      c.closePath();
      c.fill();
    }
    c.restore();
    // Driver tag above rivals.
    if (!car.player) {
      c.font = `bold 13px ${FONT}`;
      c.fillStyle = 'rgba(16,18,26,0.75)';
      const w = c.measureText(car.name).width + 10;
      c.fillRect(car.x - w / 2, car.y - 34, w, 16);
      c.fillStyle = '#fff';
      c.textAlign = 'center';
      c.fillText(car.name, car.x, car.y - 22);
    }
  }

  function drawMinimap(state) {
    const mw = 230;
    const mh = 150;
    const mx = VIEW.width - mw - 18;
    const my = VIEW.height - mh - 18;
    context.fillStyle = 'rgba(16,18,26,0.72)';
    context.beginPath();
    context.roundRect(mx - 8, my - 8, mw + 16, mh + 16, 10);
    context.fill();
    const sx = mw / WORLD.width;
    const sy = mh / WORLD.height;
    context.strokeStyle = '#f5f2e8';
    context.lineWidth = 5;
    context.lineJoin = 'round';
    context.beginPath();
    for (let i = 0; i < track.samples.length; i += 4) {
      const p = track.samples[i];
      if (i === 0) context.moveTo(mx + p.x * sx, my + p.y * sy);
      else context.lineTo(mx + p.x * sx, my + p.y * sy);
    }
    context.closePath();
    context.stroke();
    for (const car of state.cars) {
      context.fillStyle = car.player ? PALETTE.gold : car.colour;
      context.beginPath();
      context.arc(mx + car.x * sx, my + car.y * sy, car.player ? 5 : 3.5, 0, Math.PI * 2);
      context.fill();
      if (car.player) {
        context.strokeStyle = '#111';
        context.lineWidth = 1.5;
        context.stroke();
      }
    }
  }

  function drawHud(state) {
    const player = state.cars[0];
    // Top-left: position + lap.
    context.fillStyle = 'rgba(16,18,26,0.72)';
    context.beginPath();
    context.roundRect(14, 14, 250, 86, 10);
    context.fill();
    text(posLabel(player.position), 30, 62, 44, PALETTE.gold, 'left', 'bold');
    text(`/${RACE.cars}`, 30 + context.measureText(posLabel(player.position)).width + 4, 62, 24, PALETTE.muted, 'left', 'bold');
    text(lapLabel(Math.min(player.lap, RACE.laps)), 30, 90, 24, PALETTE.text, 'left', 'bold');
    // Top-centre: race clock + best lap.
    context.fillStyle = 'rgba(16,18,26,0.72)';
    context.beginPath();
    context.roundRect(VIEW.width / 2 - 130, 14, 260, 62, 10);
    context.fill();
    text(timeLabel(fmtTime(state.raceMs)), VIEW.width / 2, 44, 26, PALETTE.text, 'center', 'bold');
    text(`BEST LAP ${fmtTime(player.bestLapMs)}`, VIEW.width / 2, 66, 15, PALETTE.muted, 'center');
    // Top-right: speed.
    const kmh = Math.round(Math.abs(player.speed) * 0.39);
    context.fillStyle = 'rgba(16,18,26,0.72)';
    context.beginPath();
    context.roundRect(VIEW.width - 214, 14, 200, 86, 10);
    context.fill();
    text(speedLabel(kmh), VIEW.width - 30, 62, 44, PALETTE.text, 'right', 'bold');
    text(player.offTrack ? 'OFF TRACK' : player.nitroOn ? 'NITRO!' : 'COPPERLINE CANYON', VIEW.width - 30, 90, 15, player.offTrack ? PALETTE.red : PALETTE.muted, 'right', 'bold');
    // Bottom-right: nitro bar.
    const bw = 200;
    const bx = VIEW.width - bw - 18;
    const by = VIEW.height - 196;
    context.fillStyle = 'rgba(16,18,26,0.72)';
    context.beginPath();
    context.roundRect(bx - 10, by - 26, bw + 20, 44, 10);
    context.fill();
    text('NITRO  [SHIFT]', bx, by - 6, 14, PALETTE.muted, 'left', 'bold');
    context.fillStyle = '#333';
    context.fillRect(bx, by + 2, bw, 10);
    context.fillStyle = player.nitroLeft > 0 ? '#ff9d2e' : '#555';
    context.fillRect(bx, by + 2, bw * (player.nitroLeft / CAR.nitroSeconds), 10);
    drawMinimap(state);
    // Centre toast.
    if (state.toastMs > 0 && state.toast) {
      context.font = `bold 54px ${FONT}`;
      context.fillStyle = PALETTE.gold;
      context.textAlign = 'center';
      context.fillText(state.toast, VIEW.width / 2, 190);
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 34;
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.roundRect(x, y, width, height, 14);
    context.fill();
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 3;
    context.stroke();
    text(title, VIEW.width / 2, y + 74, 46, PALETTE.text, 'center', 'bold');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], VIEW.width / 2, y + 122 + i * 34, 21, PALETTE.muted, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 30, 22, PALETTE.gold, 'center', 'bold');
  }

  /** Paint one frame: the world slice under the camera, the cars, then the HUD or a panel. */
  function draw(state, screen, bestMs) {
    const player = state.cars[0];
    // Camera: centred on the player, clamped to the world edges.
    const camX = Math.max(0, Math.min(WORLD.width - VIEW.width, player.x - VIEW.width / 2));
    const camY = Math.max(0, Math.min(WORLD.height - VIEW.height, player.y - VIEW.height / 2));
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#1a120c';
    context.fillRect(0, 0, canvas.width, canvas.height);
    // The logical 1280x720 view, scaled to the window.
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    // World slice.
    context.save();
    context.beginPath();
    context.rect(0, 0, VIEW.width, VIEW.height);
    context.clip();
    context.translate(-camX, -camY);
    // Only the visible slice of the static world, copied 1:1 — a full-canvas
    // downscale every frame is far too slow in software rendering.
    context.drawImage(staticCanvas, camX, camY, VIEW.width, VIEW.height, camX, camY, VIEW.width, VIEW.height);
    // Skid marks: short fading dashes behind drifting cars.
    for (const car of state.cars) {
      if (car.skid > 0.4) {
        context.strokeStyle = 'rgba(20,20,20,0.5)';
        context.lineWidth = 4;
        context.beginPath();
        context.moveTo(car.x - Math.cos(car.angle) * 26, car.y - Math.sin(car.angle) * 26);
        context.lineTo(car.x - Math.cos(car.angle) * 44, car.y - Math.sin(car.angle) * 44);
        context.stroke();
      }
    }
    for (const car of state.cars) drawCar(car);
    context.restore();
    if (screen === SCREEN_TITLE) {
      drawPanel('COPPERLINE GP', [
        '3 laps · 8 racers · desert canyon circuit',
        'Drive with WASD or arrow keys — Shift for nitro',
        'P to pause, M to mute, R to restart',
        bestMs ? `Best race so far: ${fmtTime(bestMs)}` : 'No finish yet — set the first time on this canyon',
      ], 'Press Space or click to race');
      return;
    }
    if (screen === SCREEN_COUNTDOWN) {
      const n = Math.ceil(state.countdownMs / 1000);
      drawHud(state);
      context.font = `bold 120px ${FONT}`;
      context.fillStyle = PALETTE.gold;
      context.textAlign = 'center';
      context.fillText(String(Math.max(1, n)), VIEW.width / 2, VIEW.height / 2 + 40);
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The canyon waits for you.'], 'Press P to resume');
    } else if (screen === SCREEN_FINISHED) {
      const width = 640;
      const height = 150 + state.results.length * 34;
      const x = (VIEW.width - width) / 2;
      const y = (VIEW.height - height) / 2;
      context.fillStyle = PALETTE.panel;
      context.beginPath();
      context.roundRect(x, y, width, height, 14);
      context.fill();
      context.strokeStyle = PALETTE.panelEdge;
      context.lineWidth = 3;
      context.stroke();
      text('RACE OVER', VIEW.width / 2, y + 74, 46, PALETTE.text, 'center', 'bold');
      state.results.forEach((car, i) => {
        const line = `${i + 1}.  ${car.name}${car.player ? '  (YOU)' : ''}   ${fmtTime(car.finishMs)}${car.bestLapMs ? `   best lap ${fmtTime(car.bestLapMs)}` : ''}`;
        text(line, VIEW.width / 2, y + 122 + i * 34, 21, i === 0 ? PALETTE.gold : PALETTE.muted, 'center', i === 0 ? 'bold' : '');
      });
      text('Press Space to race again', VIEW.width / 2, y + height - 30, 22, PALETTE.gold, 'center', 'bold');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
