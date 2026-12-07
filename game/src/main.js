// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between six screens: title, play, paused, survey complete, adrift and window closed.
//
// ?seed=N fixes the starfield's drift and the comet's starting point. ?shot=start|play|end
// (with &seed=N) stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_COMPLETE, EVENT_CLOSED, EVENT_DOCK, EVENT_HIT, EVENT_SCAN_DONE, EVENT_STRANDED,
  STATUS_CLOSED, STATUS_COMPLETE, STATUS_STRANDED, createWorld,
} from './world.js';
import {
  ACTION_BUY_ENGINE, ACTION_BUY_SCANNER, ACTION_BUY_TANK, ACTION_CONFIRM, ACTION_MUTE,
  ACTION_PAUSE, ACTION_REFUEL, ACTION_SELL, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import {
  SCREEN_CLOSED, SCREEN_COMPLETE, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_STRANDED, SCREEN_TITLE,
  createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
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
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    // The staged scene's score goes in as the score, not as a best: no survey has been
    // flown before this one, so there is no best to show yet.
    renderer.draw(world.state, scene.screen, 0, { score: world.score(), muted: false });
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
  let muted = false;
  let dockAnnounced = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survey window open, 12 sites to chart.');
  }

  function endGame(nextScreen, message) {
    screen = nextScreen;
    const score = world.score();
    if (score > best) {
      best = score;
      saveBest(best);
    }
    announce(message);
  }

  function handleEvents(events) {
    if (events & EVENT_SCAN_DONE) audio.discovered();
    if (events & EVENT_HIT) {
      audio.hit();
      announce(`Hull struck. ${Math.ceil(world.state.hull)} hull left.`);
    }
    if (events & EVENT_DOCK) {
      if (!dockAnnounced) {
        dockAnnounced = true;
        announce('Docked at Wayfarer-9. R refuels, Q sells data.');
      }
    } else {
      dockAnnounced = false;
    }
    if (events & EVENT_COMPLETE) {
      audio.complete();
      endGame(SCREEN_COMPLETE, `Survey complete. Score ${world.score()}.`);
    } else if (events & EVENT_STRANDED) {
      audio.stranded();
      endGame(SCREEN_STRANDED, 'Adrift. Press Space for a rescue tug.');
    } else if (events & EVENT_CLOSED) {
      endGame(SCREEN_CLOSED, `Window closed. ${world.state.scannedCount} of 12 sites charted.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_COMPLETE || screen === SCREEN_CLOSED) {
      if (actions & ACTION_CONFIRM) {
        audio.unlock();
        startGame();
      }
      return;
    }
    if (screen === SCREEN_STRANDED) {
      if (actions & ACTION_CONFIRM) {
        audio.unlock();
        if (world.rescue()) {
          screen = SCREEN_PLAY;
          announce('Rescued. Back at Wayfarer-9, flying again.');
        }
      }
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_REFUEL && world.refuel() > 0) audio.dock();
    if (actions & ACTION_SELL && world.sellData() > 0) audio.dock();
    if (actions & ACTION_BUY_TANK && world.buyUpgrade('tank')) audio.dock();
    if (actions & ACTION_BUY_SCANNER && world.buyUpgrade('scanner')) audio.dock();
    if (actions & ACTION_BUY_ENGINE && world.buyUpgrade('engine')) audio.dock();
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { tx: 0, ty: 0, target: null, scanHeld: false }, true);
      return;
    }
    const thrust = input.thrust();
    const events = world.step(STEP, {
      tx: thrust.tx,
      ty: thrust.ty,
      target: input.navTarget(),
      scanHeld: input.scanHeld(),
    });
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const state = world.state;
    if (state.status === STATUS_COMPLETE) screen = SCREEN_COMPLETE;
    else if (state.status === STATUS_STRANDED) screen = SCREEN_STRANDED;
    else if (state.status === STATUS_CLOSED) screen = SCREEN_CLOSED;
    renderer.draw(state, screen, best, {
      score: world.score(),
      muted,
      navTarget: input.navTarget(),
    });
  }

  // Leaving the tab pauses a running game rather than letting the window run out unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberwake. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
