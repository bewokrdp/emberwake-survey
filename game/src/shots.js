// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by a simple autopilot (fly to the
// nearest uncharted site, hold the scan, duck back to Wayfarer-9 for fuel when the tank runs
// low), so the frame is what a short game really looks like and the same seed always gives
// the same frame.

import { COMET, SHIP, STEP } from './config.js';
import { EVENT_COMPLETE, STATUS_COMPLETE, STATUS_STRANDED } from './world.js';
import { SCREEN_COMPLETE, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 46;
const END_LIMIT_SECONDS = 900;

/** Refuel when the tank falls this low; buy the tank upgrade first, then the scanner. */
const REFUEL_BELOW = 34;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function bodyPosition(world, site) {
  if (site.bodyId === COMET.id) {
    return { x: world.cometX(), y: world.cometY(), stopAt: 30 };
  }
  const body = world.bodyById(site.bodyId);
  return { x: body.x, y: body.y, stopAt: body.r + 26 };
}

/** Thrust that steers the ship toward `point`, braking as it arrives, and sidesteps hazards. */
function steerPilot(world, point) {
  const ship = world.state.ship;
  const dx = point.x - ship.x;
  const dy = point.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const stopAt = point.stopAt ?? 0;
  if (dist <= stopAt + 6) return { tx: 0, ty: 0 };
  const want = clamp((dist - stopAt) * 1.4, 0, SHIP.maxSpeed);
  let vx = (dx / dist) * want;
  let vy = (dy / dist) * want;
  // A hazard dead ahead: slide sideways around it instead of through it.
  for (const rock of world.state.hazards) {
    const rx = rock.x - ship.x;
    const ry = rock.y - ship.y;
    const along = rx * vx + ry * vy;
    const speed = Math.hypot(vx, vy) || 1;
    const ahead = along / speed;
    const across = Math.abs(rx * (vy / speed) - ry * (vx / speed));
    if (ahead > 0 && ahead < 90 && across < rock.r + 34) {
      const side = (rx * (vy / speed) - ry * (vx / speed)) > 0 ? -1 : 1;
      vx += (-vy / speed) * 120 * side;
      vy += (vx / speed) * 120 * side;
    }
  }
  let tx = clamp((vx - ship.vx) / SHIP.thrust, -1, 1);
  let ty = clamp((vy - ship.vy) / SHIP.thrust, -1, 1);
  const mag = Math.hypot(tx, ty);
  if (mag > 1) {
    tx /= mag;
    ty /= mag;
  }
  return { tx, ty };
}

function autopilot(world) {
  const state = world.state;
  const ship = state.ship;
  const dock = { x: 640, y: 612, stopAt: 60 };

  // At the dock with a low tank: sell the data, refuel, buy what the survey needs.
  if (world.nearStation()) {
    if (state.data > 0) world.sellData();
    const bought = state.fuel < state.fuelMax - 5 ? world.refuel() : 0;
    if (!state.upgrades.tank) world.buyUpgrade('tank');
    else if (!state.upgrades.scanner) world.buyUpgrade('scanner');
    else if (!state.upgrades.engine) world.buyUpgrade('engine');
    const next = world.nearestUnscannedSite();
    if (!next) return { tx: 0, ty: 0 };
    // Leave once the tank is full, or once there is nothing left to buy with.
    if (state.fuel > state.fuelMax - 5 || bought === 0) return steerPilot(world, bodyPosition(world, next));
    return { tx: 0, ty: 0 };
  }
  if (state.fuel < REFUEL_BELOW) return steerPilot(world, dock);

  const site = world.nearestUnscannedSite();
  if (!site) return { tx: 0, ty: 0 };
  const point = bodyPosition(world, site);
  const dist = Math.hypot(point.x - ship.x, point.y - ship.y);
  // Inside scan range: hold still and let the survey land.
  if (dist <= point.stopAt + 40) return { tx: 0, ty: 0 };
  return steerPilot(world, point);
}

/** Step the world with the autopilot until `stop` says enough, and report what happened. */
function fly(world, seconds, stop) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = autopilot(world);
    const near = world.nearestSiteInScanRange();
    const events = world.step(STEP, {
      tx: input.tx,
      ty: input.ty,
      target: null,
      scanHeld: near !== null,
    });
    if (stop && stop(world, events)) break;
    if (world.state.status === STATUS_COMPLETE || world.state.status === STATUS_STRANDED) break;
  }
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    // Title backdrop: the Belt drifts for five seconds behind the title panel.
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.step(STEP, { tx: 0, ty: 0, target: null, scanHeld: false }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    fly(world, PLAY_SECONDS, (w) => w.state.scannedCount >= 4);
    return { screen: SCREEN_PLAY, best: world.score() };
  }
  fly(world, END_LIMIT_SECONDS, (w, events) => (events & EVENT_COMPLETE) !== 0);
  const over = world.state.status === STATUS_COMPLETE;
  return { screen: over ? SCREEN_COMPLETE : SCREEN_PLAY, best: world.score() };
}
