// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Planets, stars and the skiff are all drawn in code; the HUD carries the fuel gauge,
// the resource figures and the survey log, so one frame shows the whole game.

import { BODIES, COMET, FIELD, FONT, PALETTE, SITE_COUNT } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_COMPLETE = 'complete';
export const SCREEN_STRANDED = 'stranded';
export const SCREEN_CLOSED = 'closed';

const HUD_H = 54;
const LOG_PANEL = { x: 896, y: 470, w: 368, h: 234 };

function shade(hex, amount) {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amount));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amount));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amount));
  return `rgb(${r},${g},${b})`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  // The starfield and every body's surface marks are seeded once, so the sky never shimmers
  // into a different sky between frames.
  const starRandom = createRandom(20261204);
  const stars = [];
  for (let i = 0; i < 150; i += 1) {
    stars.push({
      x: starRandom() * FIELD.width, y: starRandom() * FIELD.height,
      r: 0.6 + starRandom() * 1.4, phase: starRandom() * Math.PI * 2, speed: 0.4 + starRandom() * 1.2,
    });
  }
  const decor = new Map();
  for (const body of BODIES) {
    const rnd = createRandom(body.x * 31 + body.y * 7 + 5);
    const marks = [];
    for (let i = 0; i < 9; i += 1) {
      marks.push({ a: rnd() * Math.PI * 2, d: rnd() * 0.62, r: 2 + rnd() * 5 });
    }
    decor.set(body.id, marks);
  }

  // The skiff's drift trail: the last few places it has been, fading behind it.
  const trail = [];
  let trailClock = 0;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align = 'left', baseline = 'alphabetic') {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline;
    context.fillText(value, x, y);
  }

  function bar(x, y, w, h, fraction, color, back) {
    context.fillStyle = back;
    context.fillRect(x, y, w, h);
    context.fillStyle = color;
    context.fillRect(x, y, w * Math.max(0, Math.min(1, fraction)), h);
    context.strokeStyle = 'rgba(255,255,255,0.25)';
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, w, h);
  }

  function drawSky(time) {
    const nebulae = [
      { x: 220, y: 140, r: 260, color: 'rgba(80, 60, 160, 0.20)' },
      { x: 1060, y: 300, r: 300, color: 'rgba(20, 110, 130, 0.16)' },
      { x: 620, y: 640, r: 240, color: 'rgba(150, 60, 90, 0.12)' },
    ];
    for (const nebula of nebulae) {
      const g = context.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.r);
      g.addColorStop(0, nebula.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      context.fillStyle = g;
      context.fillRect(nebula.x - nebula.r, nebula.y - nebula.r, nebula.r * 2, nebula.r * 2);
    }
    for (const star of stars) {
      const twinkle = 0.55 + 0.45 * Math.sin(time * star.speed + star.phase);
      context.globalAlpha = twinkle;
      context.fillStyle = PALETTE.star;
      context.beginPath();
      context.arc(star.x, star.y, star.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawBody(body, time, state) {
    const marks = decor.get(body.id) ?? [];
    if (body.kind === 'star') {
      const pulse = 1 + 0.04 * Math.sin(time * 1.4);
      const glow = context.createRadialGradient(body.x, body.y, body.r * 0.4, body.x, body.y, body.r * 3.2 * pulse);
      glow.addColorStop(0, 'rgba(255, 150, 40, 0.55)');
      glow.addColorStop(0.4, 'rgba(255, 110, 20, 0.18)');
      glow.addColorStop(1, 'rgba(255, 110, 20, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(body.x, body.y, body.r * 3.2 * pulse, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = body.color;
      context.beginPath();
      context.arc(body.x, body.y, body.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#fff3c4';
      context.beginPath();
      context.arc(body.x, body.y, body.r * 0.72, 0, Math.PI * 2);
      context.fill();
      return;
    }
    if (body.kind === 'station') {
      context.strokeStyle = body.color;
      context.lineWidth = 5;
      context.beginPath();
      context.arc(body.x, body.y, body.r, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = PALETTE.panel;
      context.beginPath();
      context.arc(body.x, body.y, body.r - 7, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = body.glow;
      context.lineWidth = 2;
      for (let i = 0; i < 4; i += 1) {
        const a = (i * Math.PI) / 2 + time * 0.15;
        context.beginPath();
        context.moveTo(body.x + Math.cos(a) * (body.r - 6), body.y + Math.sin(a) * (body.r - 6));
        context.lineTo(body.x + Math.cos(a) * (body.r + 6), body.y + Math.sin(a) * (body.r + 6));
        context.stroke();
      }
      const blink = Math.sin(time * 3) > 0;
      context.fillStyle = blink ? '#ffd166' : '#7a6a45';
      context.beginPath();
      context.arc(body.x, body.y, 3.5, 0, Math.PI * 2);
      context.fill();
      return;
    }
    if (body.kind === 'anomaly') {
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
      for (let ring = 0; ring < 3; ring += 1) {
        context.globalAlpha = 0.5 - ring * 0.14;
        context.strokeStyle = body.glow;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(body.x, body.y, body.r + ring * 9 + pulse * 6, 0, Math.PI * 2);
        context.stroke();
      }
      context.globalAlpha = 1;
      context.fillStyle = body.color;
      context.beginPath();
      context.arc(body.x, body.y, body.r * (0.7 + pulse * 0.3), 0, Math.PI * 2);
      context.fill();
      return;
    }
    // Planets and rocks: a shaded disc, surface marks, and a lit rim.
    const shadeGrad = context.createRadialGradient(
      body.x - body.r * 0.35, body.y - body.r * 0.4, body.r * 0.1, body.x, body.y, body.r * 1.05,
    );
    shadeGrad.addColorStop(0, shade(body.color, 45));
    shadeGrad.addColorStop(0.7, body.color);
    shadeGrad.addColorStop(1, shade(body.color, -55));
    context.fillStyle = shadeGrad;
    context.beginPath();
    context.arc(body.x, body.y, body.r, 0, Math.PI * 2);
    context.fill();
    for (const mark of marks) {
      const mx = body.x + Math.cos(mark.a) * mark.d * body.r;
      const my = body.y + Math.sin(mark.a) * mark.d * body.r;
      context.fillStyle = body.detail === 'lava' ? '#ffd166' : shade(body.color, body.detail === 'ice' ? 60 : -30);
      context.globalAlpha = 0.55;
      context.beginPath();
      context.arc(mx, my, mark.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    if (body.detail === 'ocean') {
      context.strokeStyle = 'rgba(255,255,255,0.35)';
      context.lineWidth = 2;
      for (let i = -1; i <= 1; i += 1) {
        context.beginPath();
        context.arc(body.x, body.y + i * 9, body.r * 0.62, Math.PI * 0.15, Math.PI * 0.85);
        context.stroke();
      }
    }
    if (body.detail === 'dunes') {
      context.strokeStyle = 'rgba(255,255,255,0.3)';
      context.lineWidth = 2;
      for (let i = -1; i <= 1; i += 1) {
        context.beginPath();
        context.moveTo(body.x - body.r * 0.8, body.y + i * 10);
        context.quadraticCurveTo(body.x, body.y + i * 10 - 7, body.x + body.r * 0.8, body.y + i * 10);
        context.stroke();
      }
    }
  }

  function drawComet(state, time) {
    const x = 640 + COMET.orbitRadius * Math.cos(state.cometAngle);
    const y = 350 + COMET.orbitRadius * Math.sin(state.cometAngle) * 0.72;
    const tail = Math.atan2(Math.cos(state.cometAngle) * 0.72, -Math.sin(state.cometAngle));
    const tailGrad = context.createLinearGradient(x, y, x + Math.cos(tail) * 70, y + Math.sin(tail) * 70);
    tailGrad.addColorStop(0, 'rgba(168, 216, 255, 0.55)');
    tailGrad.addColorStop(1, 'rgba(168, 216, 255, 0)');
    context.fillStyle = tailGrad;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + Math.cos(tail + 0.2) * 70, y + Math.sin(tail + 0.2) * 70);
    context.lineTo(x + Math.cos(tail - 0.2) * 70, y + Math.sin(tail - 0.2) * 70);
    context.closePath();
    context.fill();
    context.fillStyle = COMET.color;
    context.beginPath();
    context.arc(x, y, COMET.r, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(x - 3, y - 3, 4, 0, Math.PI * 2);
    context.fill();
    return { x, y };
  }

  function drawSiteMarkers(state, time, targetSiteId) {
    for (const site of state.sites) {
      if (site.scanned) continue;
      const body = BODIES.find((b) => b.id === site.bodyId);
      let x;
      let y;
      let r;
      if (body) {
        x = body.x;
        y = body.y;
        r = body.r;
      } else {
        x = 640 + COMET.orbitRadius * Math.cos(state.cometAngle);
        y = 350 + COMET.orbitRadius * Math.sin(state.cometAngle) * 0.72;
        r = COMET.r;
      }
      const pulse = 0.6 + 0.4 * Math.sin(time * 3 + site.id.length);
      const isTarget = site.id === targetSiteId;
      const my = y - r - 16;
      context.save();
      context.translate(x, my);
      context.rotate(Math.PI / 4);
      context.globalAlpha = pulse;
      context.strokeStyle = isTarget ? '#ffffff' : PALETTE.site;
      context.lineWidth = isTarget ? 2.5 : 1.8;
      const s = isTarget ? 8 : 6;
      context.strokeRect(-s, -s, s * 2, s * 2);
      context.restore();
      context.globalAlpha = 1;
      const near = Math.hypot(state.ship.x - x, state.ship.y - y) < 300;
      if (isTarget || near) {
        text(site.name, x, my - 12, 13, isTarget ? '#ffffff' : PALETTE.muted, 'center');
      }
    }
  }

  function drawShip(state, time) {
    const ship = state.ship;
    trailClock += 1;
    if (trailClock % 2 === 0) {
      trail.push({ x: ship.x, y: ship.y });
      if (trail.length > 26) trail.shift();
    }
    for (let i = 0; i < trail.length; i += 1) {
      const point = trail[i];
      context.globalAlpha = (i / trail.length) * 0.3;
      context.fillStyle = PALETTE.trail;
      context.beginPath();
      context.arc(point.x, point.y, 3 + (i / trail.length) * 3, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    if (ship.thrusting) {
      const flicker = 0.75 + 0.25 * Math.sin(time * 42);
      context.fillStyle = PALETTE.flame;
      context.beginPath();
      context.moveTo(-13, -6);
      context.lineTo(-13 - 20 * flicker, 0);
      context.lineTo(-13, 6);
      context.closePath();
      context.fill();
    }
    const blink = ship.invulnerable === 0 || Math.floor(ship.invulnerable * 10) % 2 === 1;
    if (blink) {
      context.fillStyle = PALETTE.ship;
      context.beginPath();
      context.moveTo(18, 0);
      context.lineTo(-11, -10);
      context.lineTo(-6, 0);
      context.lineTo(-11, 10);
      context.closePath();
      context.fill();
      context.fillStyle = '#7ec8e3';
      context.beginPath();
      context.arc(4, 0, 3.5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.shipDark;
      context.fillRect(-11, -2, 5, 4);
    }
    context.restore();
  }

  function drawScan(state, time) {
    if (!state.scan) return;
    const site = state.sites.find((s) => s.id === state.scan.siteId);
    if (!site) return;
    const body = BODIES.find((b) => b.id === site.bodyId);
    let x;
    let y;
    let r;
    if (body) {
      x = body.x;
      y = body.y;
      r = body.r;
    } else {
      x = 640 + COMET.orbitRadius * Math.cos(state.cometAngle);
      y = 350 + COMET.orbitRadius * Math.sin(state.cometAngle) * 0.72;
      r = COMET.r;
    }
    const sweep = -Math.PI / 2 + state.scan.progress * Math.PI * 2;
    context.strokeStyle = PALETTE.scan;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(x, y, r + 12, -Math.PI / 2, sweep);
    context.stroke();
    context.strokeStyle = 'rgba(127, 224, 212, 0.3)';
    context.lineWidth = 3;
    context.beginPath();
    context.arc(x, y, r + 12, sweep, Math.PI * 1.5);
    context.stroke();
    const label = `SCANNING ${site.name} — ${Math.floor(state.scan.progress * 100)}%`;
    text(label, x, y - r - 34, 14, PALETTE.scan, 'center');
  }

  function drawNavLine(state, navTarget, targetSiteId) {
    let to = null;
    if (navTarget) to = navTarget;
    else if (targetSiteId) {
      const site = state.sites.find((s) => s.id === targetSiteId);
      if (site && !site.scanned) {
        const body = BODIES.find((b) => b.id === site.bodyId);
        if (body) to = { x: body.x, y: body.y };
        else to = { x: 640 + COMET.orbitRadius * Math.cos(state.cometAngle), y: 350 + COMET.orbitRadius * Math.sin(state.cometAngle) * 0.72 };
      }
    }
    if (!to) return;
    context.save();
    context.setLineDash([4, 8]);
    context.strokeStyle = 'rgba(255, 209, 102, 0.5)';
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(state.ship.x, state.ship.y);
    context.lineTo(to.x, to.y);
    context.stroke();
    context.restore();
  }

  function formatClock(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    const minutes = Math.floor(total / 60);
    const secs = total % 60;
    return `${minutes}:${String(secs).padStart(2, '0')}`;
  }

  function drawHud(state, screen) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(0, 0, FIELD.width, HUD_H);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(0, HUD_H + 0.5);
    context.lineTo(FIELD.width, HUD_H + 0.5);
    context.stroke();

    text('EMBERWAKE', 16, 22, 17, PALETTE.text);
    text('Survey of the Shattered Belt', 16, 42, 11, PALETTE.muted);
    bar(218, 16, 130, 12, state.fuel / state.fuelMax, PALETTE.fuel, '#1c2a44');
    text(`FUEL ${Math.ceil(state.fuel)}`, 218, 42, 12, state.fuel < 25 ? PALETTE.danger : PALETTE.text);
    bar(366, 16, 110, 12, state.hull / 100, PALETTE.hull, '#1c2a44');
    text(`HULL ${Math.ceil(state.hull)}`, 366, 42, 12, PALETTE.text);

    text(`DATA ${state.data}`, 540, 30, 16, PALETTE.gold);
    text(`CREDITS ${state.credits} cr`, 640, 30, 16, PALETTE.gold);
    const lowTime = state.timeLeft < 60;
    text(`WINDOW ${formatClock(state.timeLeft)}`, 800, 30, 16, lowTime ? PALETTE.danger : PALETTE.text);
    text(`SITES ${state.scannedCount}/${SITE_COUNT}`, 980, 30, 16, PALETTE.text);
    if (screen === SCREEN_PLAY) {
      const next = state.sites.find((s) => !s.scanned && s.id === state.targetSiteId)
        ?? state.sites.find((s) => !s.scanned);
      if (next) text(`NEXT: ${next.name} — fly close, hold E to scan`, FIELD.width / 2, 48, 12, PALETTE.muted, 'center');
    }
  }

  function drawLog(state) {
    const panel = LOG_PANEL;
    context.fillStyle = PALETTE.panel;
    context.fillRect(panel.x, panel.y, panel.w, panel.h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(panel.x + 0.5, panel.y + 0.5, panel.w, panel.h);
    text('SURVEY LOG', panel.x + 14, panel.y + 24, 13, PALETTE.gold);
    const lines = state.log.slice(-7);
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const shown = line.length > 52 ? `${line.slice(0, 49)}…` : line;
      text(shown, panel.x + 14, panel.y + 50 + i * 24, 13, i === lines.length - 1 ? PALETTE.text : PALETTE.log);
    }
    const docked = state.sites.length > 0 && Math.hypot(state.ship.x - 640, state.ship.y - 612) <= 130;
    if (docked) {
      text('DOCKED AT WAYFARER-9', panel.x + 14, panel.y + panel.h - 14, 12, PALETTE.scan);
    }
  }

  function drawHints(state, muted) {
    const hints = 'Arrows / WASD thrust · Click map to fly there · E scan · R refuel · Q sell data · 1/2/3 upgrades · P pause · M sound';
    text(hints, FIELD.width / 2, FIELD.height - 12, 12, PALETTE.muted, 'center');
    if (muted) text('SOUND OFF', FIELD.width - 16, FIELD.height - 12, 12, PALETTE.muted, 'right');
  }

  function drawDockHelp(state) {
    if (Math.hypot(state.ship.x - 640, state.ship.y - 612) > 130) return;
    const lines = [
      `R — refuel (1 cr per 2 fuel) · Q — sell ${state.data} data (${state.data * 2} cr)`,
      `1 — Tank +50 fuel (40 cr) ${state.upgrades.tank ? '[owned]' : ''} · 2 — Fast scanner (30 cr) ${state.upgrades.scanner ? '[owned]' : ''} · 3 — Ion engine (35 cr) ${state.upgrades.engine ? '[owned]' : ''}`,
    ];
    context.fillStyle = 'rgba(13, 20, 40, 0.8)';
    context.fillRect(280, FIELD.height - 96, 720, 52);
    text(lines[0], FIELD.width / 2, FIELD.height - 74, 13, PALETTE.scan, 'center');
    text(lines[1], FIELD.width / 2, FIELD.height - 52, 13, PALETTE.scan, 'center');
  }

  function drawPanel(title, lines, prompt, accent = PALETTE.gold) {
    const width = 660;
    const height = 150 + lines.length * 30;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, width, height);
    text(title, FIELD.width / 2, y + 64, 42, PALETTE.text, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 108 + i * 30, 18, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 19, accent, 'center');
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, ui = {}) {
    const time = state.elapsed;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.fillStyle = PALETTE.deep;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawSky(time);
    for (const body of BODIES) drawBody(body, time, state);
    const cometPos = drawComet(state, time);
    void cometPos;
    for (const rock of state.hazards) {
      context.fillStyle = '#6d7688';
      context.beginPath();
      context.arc(rock.x, rock.y, rock.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#525b6d';
      context.beginPath();
      context.arc(rock.x - rock.r * 0.3, rock.y - rock.r * 0.25, rock.r * 0.35, 0, Math.PI * 2);
      context.fill();
    }
    drawNavLine(state, ui.navTarget ?? null, state.targetSiteId);
    drawSiteMarkers(state, time, state.targetSiteId);
    drawShip(state, time);
    drawScan(state, time);
    drawHud(state, screen);
    if (screen !== SCREEN_TITLE) drawLog(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('EMBERWAKE', [
        'Pilot the survey skiff Mothlight through the Shattered Belt.',
        'Scan all 12 sites before the survey window closes.',
        'Thrust burns fuel — refuel, sell data and buy upgrades at Wayfarer-9.',
        best > 0 ? `Best survey score: ${best}` : 'No survey flown yet — the Belt is waiting.',
      ], 'Press Space or click to launch');
      return;
    }
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The Belt will wait for you.'], 'Press P to resume');
      return;
    }
    if (screen === SCREEN_COMPLETE) {
      drawPanel('SURVEY COMPLETE', [
        `All ${SITE_COUNT} sites charted. The Belt is yours on the map now.`,
        `Score ${ui.score ?? 0}  ·  Data ${state.data}  ·  Credits ${state.credits}  ·  Window left ${formatClock(state.timeLeft)}`,
        best > 0 ? `Best survey score: ${best}` : '',
      ].filter((line) => line !== ''), 'Press Space to fly again', PALETTE.scan);
      return;
    }
    if (screen === SCREEN_STRANDED) {
      drawPanel('ADRIFT', [
        'Mothlight is out of fuel or hull, far from help.',
        'A rescue tug can tow you home — it costs credits and window time.',
      ], 'Press Space for rescue', PALETTE.danger);
      return;
    }
    if (screen === SCREEN_CLOSED) {
      drawPanel('WINDOW CLOSED', [
        `The survey window ended with ${state.scannedCount} of ${SITE_COUNT} sites charted.`,
        `Score ${ui.score ?? 0}  ·  Data ${state.data}  ·  Credits ${state.credits}`,
      ], 'Press Space to fly again');
      return;
    }
    drawDockHelp(state);
    drawHints(state, ui.muted ?? false);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, formatClock };
}
