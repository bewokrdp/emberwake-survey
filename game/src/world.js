// The game's rules and state, with no drawing and no browser in it: the survey skiff, its
// fuel and hull, the twelve sites worth reaching, scanning, the Wayfarer-9 dock economy, the
// drifting hazards and the mission window. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react without the world knowing about screens or
// sound. Nothing here allocates after createWorld returns.

import {
  BODIES, COMET, ECONOMY, FIELD, FUEL, HAZARDS, HULL, SCAN, SHIP, SITE_COUNT, WINDOW_SECONDS,
} from './config.js';

export const EVENT_SCAN_DONE = 1;
export const EVENT_HIT = 2;
export const EVENT_COMPLETE = 4;
export const EVENT_STRANDED = 8;
export const EVENT_CLOSED = 16;
export const EVENT_DOCK = 32;

export const STATUS_PLAYING = 'playing';
export const STATUS_COMPLETE = 'complete';
export const STATUS_STRANDED = 'stranded';
export const STATUS_CLOSED = 'closed';

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  // One flat record per site, so the log, the HUD and the renderer all read the same truth.
  const sites = [];
  for (const body of BODIES) {
    for (const site of body.sites) {
      sites.push({
        id: site.id, bodyId: body.id, name: site.name, blurb: site.blurb,
        data: site.data, credits: site.credits, scanned: false,
      });
    }
  }
  sites.push({
    id: COMET.site.id, bodyId: COMET.id, name: COMET.site.name, blurb: COMET.site.blurb,
    data: COMET.site.data, credits: COMET.site.credits, scanned: false,
  });

  const hazards = HAZARDS.map((h) => ({ ...h }));

  const state = {
    ship: { x: 640, y: 548, vx: 0, vy: 0, angle: -Math.PI / 2, thrusting: false, invulnerable: 0 },
    sites,
    hazards,
    cometAngle: random() * Math.PI * 2,
    fuel: FUEL.start,
    fuelMax: FUEL.maxStart,
    hull: HULL.start,
    data: 0,
    credits: 0,
    timeLeft: WINDOW_SECONDS,
    elapsed: 0,
    scannedCount: 0,
    status: STATUS_PLAYING,
    scan: null,
    log: [],
    upgrades: { tank: false, scanner: false, engine: false },
    /** The site the pilot has picked as the next destination, if any. */
    targetSiteId: null,
  };

  function bodyById(id) {
    if (id === COMET.id) return { id: COMET.id, name: COMET.name, kind: COMET.kind, r: COMET.r, x: cometX(), y: cometY() };
    return BODIES.find((b) => b.id === id);
  }

  function cometX() {
    return 640 + COMET.orbitRadius * Math.cos(state.cometAngle);
  }

  function cometY() {
    return 350 + COMET.orbitRadius * Math.sin(state.cometAngle) * 0.72;
  }

  /** Where a site sits right now (the comet's site moves with it). */
  function sitePosition(site) {
    const body = bodyById(site.bodyId);
    return { x: body.x, y: body.y, r: body.r, body };
  }

  function logLine(text) {
    state.log.push(text);
    if (state.log.length > 40) state.log.shift();
  }

  function reset() {
    const ship = state.ship;
    ship.x = 640;
    ship.y = 548;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.thrusting = false;
    ship.invulnerable = 0;
    for (const site of sites) site.scanned = false;
    for (let i = 0; i < hazards.length; i += 1) hazards[i] = { ...HAZARDS[i] };
    state.cometAngle = random() * Math.PI * 2;
    state.fuel = FUEL.start;
    state.fuelMax = FUEL.maxStart;
    state.hull = HULL.start;
    state.data = 0;
    state.credits = 0;
    state.timeLeft = WINDOW_SECONDS;
    state.elapsed = 0;
    state.scannedCount = 0;
    state.status = STATUS_PLAYING;
    state.scan = null;
    state.log = ['SOL 1 — Survey window open. 12 sites in the Shattered Belt.'];
    state.upgrades = { tank: false, scanner: false, engine: false };
    state.targetSiteId = null;
  }

  function nearestUnscannedSite() {
    let best = null;
    let bestDistance = Infinity;
    for (const site of sites) {
      if (site.scanned) continue;
      const p = sitePosition(site);
      const d = distance(state.ship.x, state.ship.y, p.x, p.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = site;
      }
    }
    return best;
  }

  function nearestSiteInScanRange() {
    for (const site of sites) {
      if (site.scanned) continue;
      const p = sitePosition(site);
      if (distance(state.ship.x, state.ship.y, p.x, p.y) <= SCAN.range + p.r * 0.4) return site;
    }
    return null;
  }

  function nearStation() {
    const dock = BODIES.find((b) => b.id === 'wayfarer');
    return distance(state.ship.x, state.ship.y, dock.x, dock.y) <= 130;
  }

  function scanSeconds() {
    return state.upgrades.scanner ? SCAN.secondsUpgraded : SCAN.seconds;
  }

  function finishScan(site) {
    site.scanned = true;
    state.scannedCount += 1;
    state.data += site.data;
    state.credits += site.credits;
    state.scan = null;
    logLine(`Found ${site.name} — ${site.blurb} (+${site.data} data, +${site.credits} cr)`);
    if (state.scannedCount >= SITE_COUNT) {
      state.status = STATUS_COMPLETE;
      return EVENT_SCAN_DONE | EVENT_COMPLETE;
    }
    return EVENT_SCAN_DONE;
  }

  function strand(reason) {
    if (state.status !== STATUS_PLAYING) return 0;
    state.status = STATUS_STRANDED;
    state.scan = null;
    logLine(reason);
    return EVENT_STRANDED;
  }

  /** Sell every unit of survey data at Wayfarer-9. Returns credits earned, or 0. */
  function sellData() {
    if (!nearStation() || state.data === 0) return 0;
    const earned = state.data * ECONOMY.dataPrice;
    logLine(`Sold ${state.data} survey data at Wayfarer-9 (+${earned} cr)`);
    state.data = 0;
    state.credits += earned;
    return earned;
  }

  /** Buy as much fuel as the credits cover. Returns fuel bought, or 0. */
  function refuel() {
    if (!nearStation()) return 0;
    const missing = state.fuelMax - state.fuel;
    if (missing <= 0) return 0;
    const affordable = Math.floor(state.credits / ECONOMY.fuelPrice);
    const bought = Math.min(missing, affordable);
    if (bought <= 0) return 0;
    state.fuel += bought;
    state.credits -= Math.ceil(bought * ECONOMY.fuelPrice);
    logLine(`Refuelled +${Math.round(bought)} at Wayfarer-9`);
    return bought;
  }

  /** Buy one upgrade at Wayfarer-9. Returns true when it was bought. */
  function buyUpgrade(kind) {
    if (!nearStation()) return false;
    if (kind === 'tank') {
      if (state.upgrades.tank || state.credits < ECONOMY.tankCost) return false;
      state.upgrades.tank = true;
      state.fuelMax += FUEL.tankBonus;
      state.credits -= ECONOMY.tankCost;
      logLine('Bought Expanded Tank (+50 max fuel)');
      return true;
    }
    if (kind === 'scanner') {
      if (state.upgrades.scanner || state.credits < ECONOMY.scannerCost) return false;
      state.upgrades.scanner = true;
      state.credits -= ECONOMY.scannerCost;
      logLine('Bought Fast Scanner (scans take 1s)');
      return true;
    }
    if (kind === 'engine') {
      if (state.upgrades.engine || state.credits < ECONOMY.engineCost) return false;
      state.upgrades.engine = true;
      state.credits -= ECONOMY.engineCost;
      logLine('Bought Ion Engine (+25% thrust)');
      return true;
    }
    return false;
  }

  /** A rescue after being stranded: costs credits and window time, restarts at the dock. */
  function rescue() {
    if (state.status !== STATUS_STRANDED) return false;
    const paid = Math.min(state.credits, ECONOMY.rescueCost);
    state.credits -= paid;
    state.fuel = ECONOMY.rescueFuel;
    state.hull = ECONOMY.rescueHull;
    state.timeLeft = Math.max(0, state.timeLeft - ECONOMY.rescueTimeCost);
    state.ship.x = 640;
    state.ship.y = 548;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.status = STATUS_PLAYING;
    logLine(`Rescue tug towed Mothlight home (-${paid} cr, -${ECONOMY.rescueTimeCost}s window)`);
    return true;
  }

  /**
   * One fixed step. `input` is { tx, ty } thrust (-1..1 each), `scanHeld` to scan,
   * and `target` an { x, y } nav point the ship steers toward, or null. With `harmless`
   * set (the title screen's backdrop) the Belt drifts but nothing is timed, spent or hit.
   */
  function step(dt, input, harmless = false) {
    if (state.status !== STATUS_PLAYING) return 0;
    if (harmless) {
      state.elapsed += dt;
      state.cometAngle += COMET.orbitSpeed * dt;
      for (const rock of hazards) {
        rock.x += rock.vx * dt;
        rock.y += rock.vy * dt;
        if (rock.x < -20) rock.x = FIELD.width + 20;
        if (rock.x > FIELD.width + 20) rock.x = -20;
        if (rock.y < -20) rock.y = FIELD.height + 20;
        if (rock.y > FIELD.height + 20) rock.y = -20;
      }
      return 0;
    }
    let events = 0;
    state.elapsed += dt;
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.status = STATUS_CLOSED;
      logLine('Survey window closed.');
      return EVENT_CLOSED;
    }
    state.cometAngle += COMET.orbitSpeed * dt;

    const ship = state.ship;
    if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);

    // Thrust: keys, or steering toward a nav point the pilot clicked.
    let tx = input.tx;
    let ty = input.ty;
    if ((tx === 0 && ty === 0) && input.target) {
      const dx = input.target.x - ship.x;
      const dy = input.target.y - ship.y;
      const dist = Math.hypot(dx, dy);
      const stopAt = input.target.stopAt ?? 0;
      if (dist > stopAt + 6) {
        // Steer toward the point, braking as it gets close: thrust you can watch.
        const want = clamp((dist - stopAt) * 1.4, 0, SHIP.maxSpeed);
        const vx = (dx / dist) * want;
        const vy = (dy / dist) * want;
        tx = clamp((vx - ship.vx) / SHIP.thrust, -1, 1);
        ty = clamp((vy - ship.vy) / SHIP.thrust, -1, 1);
        const mag = Math.hypot(tx, ty);
        if (mag > 1) {
          tx /= mag;
          ty /= mag;
        }
      }
    }
    const thrusting = (tx !== 0 || ty !== 0) && state.fuel > 0;
    ship.thrusting = thrusting;
    if (thrusting) {
      const power = SHIP.thrust * (state.upgrades.engine ? 1.25 : 1);
      ship.vx += tx * power * dt;
      ship.vy += ty * power * dt;
      state.fuel = Math.max(0, state.fuel - SHIP.fuelBurn * dt);
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > 8) ship.angle = Math.atan2(ship.vy, ship.vx);
    }
    const drag = Math.exp(-SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x = clamp(ship.x + ship.vx * dt, SHIP.radius, FIELD.width - SHIP.radius);
    ship.y = clamp(ship.y + ship.vy * dt, SHIP.radius, FIELD.height - SHIP.radius);

    // Bodies are solid: bounce off them instead of flying through a planet.
    for (const body of BODIES) {
      const d = distance(ship.x, ship.y, body.x, body.y);
      const min = body.r + SHIP.radius;
      if (d < min && d > 0.01) {
        const nx = (ship.x - body.x) / d;
        const ny = (ship.y - body.y) / d;
        ship.x = body.x + nx * min;
        ship.y = body.y + ny * min;
        const into = ship.vx * nx + ship.vy * ny;
        if (into < 0) {
          ship.vx -= 1.6 * into * nx;
          ship.vy -= 1.6 * into * ny;
        }
      }
    }
    const comet = { x: cometX(), y: cometY(), r: COMET.r };
    const cd = distance(ship.x, ship.y, comet.x, comet.y);
    if (cd < comet.r + SHIP.radius && cd > 0.01) {
      const nx = (ship.x - comet.x) / cd;
      const ny = (ship.y - comet.y) / cd;
      ship.x = comet.x + nx * (comet.r + SHIP.radius);
      ship.y = comet.y + ny * (comet.r + SHIP.radius);
    }

    // Hazards drift and wrap; a hit costs hull and knocks the skiff aside.
    for (const rock of hazards) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      if (rock.x < -20) rock.x = FIELD.width + 20;
      if (rock.x > FIELD.width + 20) rock.x = -20;
      if (rock.y < -20) rock.y = FIELD.height + 20;
      if (rock.y > FIELD.height + 20) rock.y = -20;
      if (ship.invulnerable === 0 && distance(ship.x, ship.y, rock.x, rock.y) < rock.r + SHIP.radius) {
        state.hull -= HULL.asteroidHit;
        ship.invulnerable = 1.2;
        const d = Math.max(0.01, distance(ship.x, ship.y, rock.x, rock.y));
        ship.vx += ((ship.x - rock.x) / d) * 180;
        ship.vy += ((ship.y - rock.y) / d) * 180;
        events |= EVENT_HIT;
        logLine(`Hull struck by a drifter (-${HULL.asteroidHit} hull)`);
        if (state.hull <= 0) {
          state.hull = 0;
          return events | strand('Hull breached — Mothlight is adrift.');
        }
      }
    }

    // Scanning: hold still in range and the survey lands.
    if (input.scanHeld) {
      const site = nearestSiteInScanRange();
      if (site) {
        if (!state.scan || state.scan.siteId !== site.id) state.scan = { siteId: site.id, progress: 0 };
        state.scan.progress += dt / scanSeconds();
        if (state.scan.progress >= 1) events |= finishScan(site);
      } else {
        state.scan = null;
      }
    } else {
      state.scan = null;
    }

    // Out of fuel away from the dock: adrift.
    if (state.fuel <= 0 && !nearStation()) {
      return events | strand('Fuel dry, far from Wayfarer-9 — Mothlight is adrift.');
    }
    if (nearStation() && events === 0 && state.fuel < state.fuelMax * 0.25) events |= EVENT_DOCK;
    return events;
  }

  /** Points for the end screen: data, credits and time left over. */
  function score() {
    return state.data * 10 + state.credits + Math.ceil(state.timeLeft) * 2 + state.scannedCount * 25;
  }

  reset();
  return {
    state, reset, step, score,
    sitePosition, nearestUnscannedSite, nearestSiteInScanRange, nearStation,
    sellData, refuel, buyUpgrade, rescue, bodyById, cometX, cometY,
  };
}
