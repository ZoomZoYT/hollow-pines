import * as THREE from 'three';
import { createTextures } from './textures.js';
import { SoundEngine } from './audio.js';
import { buildHollowPinesMap } from './map.js';
import { TheHollowMonster } from './monster.js';
import { GorillaPlayer } from './player.js';

// ------------------------------------------------------------------
// DOM REFERENCES
// ------------------------------------------------------------------
const canvas = document.getElementById('game-canvas');
const menuOverlay = document.getElementById('menu-overlay');
const caughtOverlay = document.getElementById('caught-overlay');
const escapedOverlay = document.getElementById('escaped-overlay');
const hudEl = document.getElementById('hud');

const playBtn = document.getElementById('play-btn');
const vrBtn = document.getElementById('vr-btn');
const vrStatusEl = document.getElementById('vr-status');
const retryBtn = document.getElementById('retry-btn');
const playAgainBtn = document.getElementById('play-again-btn');
const caughtMenuBtn = document.getElementById('caught-menu-btn');
const escapeMenuBtn = document.getElementById('escape-menu-btn');
const muteBtn = document.getElementById('mute-btn');
const menuBtn = document.getElementById('menu-btn');

const fuseValueEl = document.getElementById('fuse-value');
const fusePips = Array.from(document.querySelectorAll('#fuse-pips .pip'));
const zoneDot = document.getElementById('zone-dot');
const zoneNameEl = document.getElementById('zone-name');
const objectiveBanner = document.getElementById('objective-banner');
const compassTrack = document.getElementById('compass-track');
const batteryFill = document.getElementById('battery-fill');
const batteryPct = document.getElementById('battery-pct');
const interactPrompt = document.getElementById('interact-prompt');
const threatBar = document.getElementById('threat-bar');
const threatText = document.getElementById('threat-text');
const dangerFlash = document.getElementById('danger-flash');
const safeGlow = document.getElementById('safe-glow');
const caughtStats = document.getElementById('caught-stats');
const escapeStats = document.getElementById('escape-stats');

// ------------------------------------------------------------------
// THREE.JS SETUP
// ------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');

const scene = new THREE.Scene();
const fogColor = new THREE.Color('#0d1a20');
const fog = new THREE.FogExp2(fogColor, 0.032);
scene.fog = fog;
scene.background = fogColor.clone();

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 160);

const textures = createTextures();
const audio = new SoundEngine();

// Sky dome with crescent moon & stars
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(115, 24, 16),
  new THREE.MeshBasicMaterial({ map: textures.createSkyTexture(), side: THREE.BackSide, fog: false })
);
scene.add(sky);

// Balanced moonlit camp lighting (readable silhouettes + rich horror contrast)
const hemi = new THREE.HemisphereLight(0x4b7488, 0x1e261f, 0.68);
scene.add(hemi);

const moonLight = new THREE.DirectionalLight(0xaad0e6, 0.85);
moonLight.position.set(28, 42, -24);
scene.add(moonLight);

// Build Map, Monster & Player
const map = buildHollowPinesMap(textures);
scene.add(map.group);

const monster = new TheHollowMonster(map, audio);
scene.add(monster.group);

const player = new GorillaPlayer(camera, scene, renderer, map, audio);

// Prebuild compass DOM nodes for each landmark
const compassNodes = map.landmarks.map((lm) => {
  const el = document.createElement('span');
  el.className = 'compass-marker';
  el.style.color = lm.color;
  el.textContent = lm.label;
  compassTrack.appendChild(el);
  return { ...lm, el };
});

// ------------------------------------------------------------------
// GAME STATE
// ------------------------------------------------------------------
let gameState = 'menu'; // menu | playing | caught | escaped
let difficulty = 'normal';
let collectedCount = 0;
let runTime = 0;
let elapsed = 0;
let shakeAmount = 0;
let xrSession = null;

// Preallocated fog target colors
const COL_FOREST = new THREE.Color('#0e1c23');
const COL_SAFE = new THREE.Color('#1d1b16');
const COL_MINE = new THREE.Color('#081a22');
const COL_CHASE = new THREE.Color('#2c090b');

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function updateFuseUI() {
  fuseValueEl.textContent = `${collectedCount} / 5`;
  fusePips.forEach((p, idx) => p.classList.toggle('lit', idx < collectedCount));
  if (collectedCount >= 5) {
    objectiveBanner.textContent = 'RETURN TO SAFE STUMP GATE!';
    objectiveBanner.style.color = '#6be39a';
  } else {
    objectiveBanner.textContent = `FIND ${5 - collectedCount} MORE POWER FUSE${5 - collectedCount === 1 ? '' : 'S'}`;
    objectiveBanner.style.color = '';
  }
}

function startNewRun(lockPointer = false) {
  audio.unlock();
  collectedCount = 0;
  runTime = 0;
  shakeAmount = 0;
  map.resetFuses();
  monster.setDifficulty(difficulty);
  monster.reset();
  player.reset();
  updateFuseUI();

  gameState = 'playing';
  menuOverlay.classList.add('hidden');
  caughtOverlay.classList.add('hidden');
  escapedOverlay.classList.add('hidden');
  hudEl.classList.remove('hidden');

  if (lockPointer && !renderer.xr.isPresenting && canvas.requestPointerLock) {
    try {
      canvas.requestPointerLock();
    } catch {
      // Sandboxed iframe fallback uses mouse drag to look
    }
  }
}

function showMenu() {
  gameState = 'menu';
  hudEl.classList.add('hidden');
  caughtOverlay.classList.add('hidden');
  escapedOverlay.classList.add('hidden');
  menuOverlay.classList.remove('hidden');
  dangerFlash.style.opacity = '0';
  safeGlow.style.opacity = '0';
  if (document.pointerLockElement) {
    document.exitPointerLock();
  }
}

function triggerCaught() {
  gameState = 'caught';
  shakeAmount = 1.0;
  audio.playJumpScare();
  hudEl.classList.add('hidden');
  caughtStats.textContent = `Fuses recovered: ${collectedCount} / 5 — Time survived: ${formatTime(runTime)}`;
  caughtOverlay.classList.remove('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
}

function triggerEscaped() {
  gameState = 'escaped';
  audio.playGateUnlock();
  hudEl.classList.add('hidden');
  escapeStats.textContent = `Time: ${formatTime(runTime)} — Difficulty: ${difficulty.toUpperCase()}`;
  escapedOverlay.classList.remove('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
}

// ------------------------------------------------------------------
// INTERACTIONS (Fuses, Escape Gate, UI Controls)
// ------------------------------------------------------------------
function checkWorldInteractions(wantInteract) {
  let promptText = '';
  const px = player.pos.x;
  const py = player.pos.y - 0.5;
  const pz = player.pos.z;

  // Check fuses (auto-collect on close proximity so VR & desktop feel crisp!)
  for (const f of map.fuses) {
    if (f.collected) continue;
    const d = Math.hypot(px - f.pos.x, py - f.pos.y, pz - f.pos.z);
    if (d < 2.25 || (d < 3.4 && wantInteract)) {
      f.collected = true;
      f.group.visible = false;
      collectedCount += 1;
      audio.playFusePickup(collectedCount);
      updateFuseUI();
      map.computer.refresh({ fuses: collectedCount });
      if (collectedCount >= 5) {
        map.escapeGate.unlock();
        audio.playGateUnlock();
      }
      break;
    } else if (d < 4.2) {
      promptText = `[E] COLLECT FUSE — ${f.name.toUpperCase()}`;
    }
  }

  // Check Escape Gate in Safe Stump
  const gd = player.pos.distanceTo(map.escapeGate.pos);
  if (map.escapeGate.unlocked && gd < 3.2) {
    if (wantInteract || gd < 1.95) {
      triggerEscaped();
    } else {
      promptText = '[E] ESCAPE HOLLOW PINES';
    }
  } else if (!map.escapeGate.unlocked && gd < 3.5 && !promptText) {
    promptText = `LOCKED — NEED ${5 - collectedCount} MORE FUSES`;
  }

  if (promptText) {
    interactPrompt.textContent = promptText;
    interactPrompt.classList.remove('hidden');
  } else {
    interactPrompt.classList.add('hidden');
  }
}

// Keyboard shortcuts for Menu / Mute / Interact
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyE' && gameState === 'playing') checkWorldInteractions(true);
  if (e.code === 'KeyM' && !e.repeat) {
    audio.unlock();
    const nextMuted = !audio.muted;
    audio.setMuted(nextMuted);
    muteBtn.textContent = nextMuted ? 'SFX OFF' : 'SFX ON';
  }
  if (e.code === 'Escape' && gameState === 'playing' && !document.pointerLockElement) {
    showMenu();
  }
});

canvas.addEventListener('click', () => {
  if (gameState === 'playing' && !renderer.xr.isPresenting && !document.pointerLockElement && canvas.requestPointerLock) {
    try {
      canvas.requestPointerLock();
    } catch {
      // Fallback drag look remains active
    }
  }
});

// UI Button Events
playBtn.addEventListener('click', () => startNewRun(true));
retryBtn.addEventListener('click', () => startNewRun(true));
playAgainBtn.addEventListener('click', () => startNewRun(true));
caughtMenuBtn.addEventListener('click', showMenu);
escapeMenuBtn.addEventListener('click', showMenu);
menuBtn.addEventListener('click', showMenu);
muteBtn.addEventListener('click', () => {
  audio.unlock();
  const nextMuted = !audio.muted;
  audio.setMuted(nextMuted);
  muteBtn.textContent = nextMuted ? 'SFX OFF' : 'SFX ON';
});

// Difficulty selector
document.querySelectorAll('#difficulty-selector button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#difficulty-selector button').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    difficulty = btn.dataset.diff;
    monster.setDifficulty(difficulty);
  });
});

// Shared settings synced between Menu, VR Spawn Computer, and localStorage
const STORAGE_KEY = 'hollow_pines_prefs_v1';
const raycaster = new THREE.Raycaster();
const centerNDC = new THREE.Vector2(0, 0);
const computerButtonMeshes = map.computer.buttons.map((b) => b.mesh);

function savePrefs() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      furColor: `#${player.furColor.getHexString()}`,
      turnMode: player.turnMode,
    }));
  } catch {
    // Ignore storage restriction
  }
}

function applyTurnMode(mode) {
  player.setTurnMode(mode);
  map.computer.refresh({ turnMode: mode });
  document.querySelectorAll('#turn-selector button').forEach((b) => {
    b.classList.toggle('active', b.dataset.turn === mode);
  });
  savePrefs();
}

function applyFurColor(hex) {
  player.setFurColor(hex);
  map.computer.refresh({ furColor: hex });
  document.querySelectorAll('#color-selector button').forEach((b) => {
    b.classList.toggle('active', b.dataset.color.toLowerCase() === hex.toLowerCase());
  });
  savePrefs();
}

// Connect VR hand-boop events on the Spawn Computer
player.onComputerPress = (btn) => {
  if (btn.kind === 'turn') applyTurnMode(btn.value);
  else if (btn.kind === 'color') applyFurColor(btn.value);
};

// Also allow desktop clicking / aiming at Spawn Computer buttons
function tryDesktopComputerPress() {
  if (gameState !== 'playing' || renderer.xr.isPresenting) return;
  raycaster.setFromCamera(centerNDC, camera);
  const hits = raycaster.intersectObjects(computerButtonMeshes, false);
  if (hits.length > 0 && hits[0].distance < 3.6) {
    const btn = hits[0].object.userData.btnObj;
    if (btn) {
      map.computer.press(btn);
      audio.playKeyClick(btn.kind === 'turn' ? 760 : 540);
      if (btn.kind === 'turn') applyTurnMode(btn.value);
      else if (btn.kind === 'color') applyFurColor(btn.value);
    }
  }
}

canvas.addEventListener('mousedown', () => {
  if (gameState === 'playing' && !renderer.xr.isPresenting) tryDesktopComputerPress();
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyE' && gameState === 'playing' && !renderer.xr.isPresenting) {
    tryDesktopComputerPress();
  }
});

// Turn mode buttons on Menu
document.querySelectorAll('#turn-selector button').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    audio.playKeyClick(760);
    applyTurnMode(btn.dataset.turn);
  });
});

// Gorilla fur color swatches on Menu
document.querySelectorAll('#color-selector button').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    audio.playKeyClick(540);
    applyFurColor(btn.dataset.color);
  });
});

// Restore saved color & turn mode
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  if (saved.turnMode) applyTurnMode(saved.turnMode);
  if (saved.furColor) applyFurColor(saved.furColor);
} catch {
  // Ignore parse/storage error
}

// ------------------------------------------------------------------
// WEBXR SUPPORT
// ------------------------------------------------------------------
async function initWebXR() {
  if (!('xr' in navigator)) {
    vrBtn.disabled = true;
    vrStatusEl.textContent = 'No WebXR detected in this browser — playable right now on desktop, or open on Meta Quest Browser.';
    return;
  }
  try {
    const supported = await navigator.xr.isSessionSupported('immersive-vr');
    if (supported) {
      vrBtn.disabled = false;
      vrStatusEl.textContent = 'WebXR ready — Pure hands only (no joystick walk). Use the Spawn Computer to pick color & turn mode!';
    } else {
      vrBtn.disabled = true;
      vrStatusEl.textContent = 'WebXR API present, but no VR headset connected (try desktop mode or Meta Quest Browser).';
    }
  } catch {
    vrBtn.disabled = true;
    vrStatusEl.textContent = 'WebXR unavailable in this context (requires HTTPS or localhost with a headset).';
  }
}

vrBtn.addEventListener('click', async () => {
  if (!('xr' in navigator)) return;
  if (xrSession) {
    await xrSession.end();
    return;
  }
  try {
    const session = await navigator.xr.requestSession('immersive-vr', {
      optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
    });
    xrSession = session;
    session.addEventListener('end', () => {
      xrSession = null;
      vrBtn.textContent = 'ENTER VR (WEBXR)';
      showMenu();
    });
    await renderer.xr.setSession(session);
    vrBtn.textContent = 'EXIT VR';
    startNewRun(false);
  } catch (err) {
    vrStatusEl.textContent = `Could not start VR session: ${err?.message || 'headset not ready'}`;
  }
});

initWebXR();

// ------------------------------------------------------------------
// COMPASS & HUD HELPERS
// ------------------------------------------------------------------
function updateCompass() {
  const halfFov = Math.PI * 0.65;
  for (const lm of compassNodes) {
    const dx = lm.pos.x - player.pos.x;
    const dz = lm.pos.z - player.pos.z;
    const angleTo = Math.atan2(-dx, -dz);
    let diff = angleTo - player.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    if (Math.abs(diff) > halfFov) {
      lm.el.style.opacity = '0';
    } else {
      const pct = 50 - (diff / halfFov) * 50;
      lm.el.style.left = `${pct.toFixed(1)}%`;
      lm.el.style.opacity = '0.9';
    }
  }
}

// ------------------------------------------------------------------
// MAIN LOOP
// ------------------------------------------------------------------
let lastTime = performance.now();

function animate(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  elapsed += dt;

  map.updateMap(elapsed, dt);

  if (gameState === 'menu') {
    // Cinematic slow overlook from the Safe Stump down into the foggy valley
    const swayX = Math.sin(elapsed * 0.22) * 3.8;
    const swayY = 4.6 + Math.sin(elapsed * 0.35) * 0.3;
    player.rig.position.set(swayX, swayY, 21.8);
    player.rig.rotation.set(0, Math.sin(elapsed * 0.16) * 0.28, 0);
    camera.position.set(0, 0, 0);
    camera.rotation.set(-0.22, 0, 0);
    player.desktopHands.visible = false;

    // Gentle monster silhouette stalking in the distance on menu!
    monster.update(dt, elapsed, new THREE.Vector3(0, 3, 28), 0, true, 4);
    fog.color.lerp(COL_FOREST, dt * 1.5);
    fog.density = THREE.MathUtils.lerp(fog.density, 0.026, dt * 1.5);
    scene.background.copy(fog.color);
  } else if (gameState === 'playing') {
    runTime += dt;
    const pState = player.update(dt, elapsed, true);
    const mState = monster.update(dt, elapsed, player.pos, pState.noise, pState.inSafeHub, player.pos.y);

    checkWorldInteractions(false);
    audio.updateAmbience(dt, pState.inMine, pState.inSafeHub, mState.threat);

    // Dynamic atmospheric fog blending
    let targetFog = COL_FOREST;
    let targetDensity = difficulty === 'nightmare' ? 0.04 : 0.03;
    if (pState.inSafeHub) {
      targetFog = COL_SAFE;
      targetDensity = 0.021;
    } else if (mState.state === 'chase') {
      targetFog = COL_CHASE;
      targetDensity = 0.036;
    } else if (pState.inMine) {
      targetFog = COL_MINE;
      targetDensity = 0.044;
    }
    fog.color.lerp(targetFog, dt * 2.5);
    fog.density = THREE.MathUtils.lerp(fog.density, targetDensity, dt * 2.5);
    scene.background.copy(fog.color);

    // HUD updates
    const pct = Math.round(player.battery * 100);
    batteryFill.style.width = `${pct}%`;
    batteryFill.style.background = player.battery < 0.25 ? '#e85b4a' : '#e9d7a5';
    batteryPct.textContent = `${pct}%`;

    if (pState.inSafeHub) {
      zoneNameEl.textContent = 'SAFE STUMP';
      zoneDot.style.background = '#52d488';
      safeGlow.style.opacity = '1';
    } else if (pState.inMine) {
      zoneNameEl.textContent = 'CRYSTAL MINES';
      zoneDot.style.background = '#5be0e8';
      safeGlow.style.opacity = '0';
    } else if (player.pos.y > 4.2) {
      zoneNameEl.textContent = 'HIGH GROUND';
      zoneDot.style.background = '#f0a854';
      safeGlow.style.opacity = '0';
    } else {
      zoneNameEl.textContent = 'HOLLOW PINES';
      zoneDot.style.background = '#d98a4a';
      safeGlow.style.opacity = '0';
    }

    // Threat / heartbeat pulse vignette
    const pulse = mState.threat > 0.1 ? (0.5 + 0.5 * Math.sin(elapsed * (5 + mState.threat * 9))) * mState.threat : 0;
    dangerFlash.style.opacity = (pulse * 0.72).toFixed(2);
    if (mState.state === 'chase') {
      threatBar.classList.remove('hidden');
      threatText.textContent = 'RUN — IT SEES YOU';
    } else if (mState.state === 'investigate' && mState.dist < 24) {
      threatBar.classList.remove('hidden');
      threatText.textContent = 'IT HEARS YOU';
    } else {
      threatBar.classList.add('hidden');
    }

    updateCompass();

    if (mState.caught) {
      triggerCaught();
    }
  } else {
    // Subtle post-scare shake
    shakeAmount = Math.max(0, shakeAmount - dt * 1.4);
    if (shakeAmount > 0 && !renderer.xr.isPresenting) {
      camera.position.set(
        (Math.random() - 0.5) * shakeAmount * 0.35,
        (Math.random() - 0.5) * shakeAmount * 0.35,
        0
      );
    }
  }

  renderer.render(scene, camera);
}

renderer.setAnimationLoop(animate);

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
});
