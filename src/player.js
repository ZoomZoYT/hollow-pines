import * as THREE from 'three';

const GRAVITY = -22.0;
const PLAYER_RADIUS = 0.42;
const STAND_HEIGHT = 1.68;
const CROUCH_HEIGHT = 1.05;
const PALM_RADIUS = 0.11;

// Builds an articulated low-poly Gorilla Tag hand with furred forearm,
// sculpted palm, knuckle ridge, and 5 jointed fingers (2 segments each).
function createArticulatedGorillaHand(side = 1, furColor = '#2c3038') {
  // side: -1 = left hand, +1 = right hand
  const root = new THREE.Group();

  const furMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(furColor),
    roughness: 0.9,
    metalness: 0.02,
    flatShading: true,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x3f3632,
    roughness: 0.82,
    flatShading: true,
  });
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x2b2422,
    roughness: 0.9,
    flatShading: true,
  });
  const strapMat = new THREE.MeshStandardMaterial({
    color: 0x2a2d30,
    roughness: 0.55,
    metalness: 0.3,
  });

  // Forearm extending backward (+Z) from wrist
  const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.105, 0.30), furMat);
  forearm.position.set(0, 0.005, 0.19);
  root.add(forearm);

  // Tapered fur tuft cuff at wrist
  const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.128, 0.114, 0.065), furMat);
  cuff.position.set(0, 0.004, 0.055);
  root.add(cuff);

  // Subtle wristband (left wrist gets the tactical light housing!)
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.118, 0.036), strapMat);
  band.position.set(0, 0.005, 0.095);
  root.add(band);

  // Hand anchor (slight forward tilt feels natural for Gorilla Tag knuckle slaps)
  const handGroup = new THREE.Group();
  handGroup.position.set(0, 0, 0.02);
  root.add(handGroup);

  // Main back-of-hand (furred) + inner palm pad (dark skin)
  const palmBack = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.044, 0.125), furMat);
  palmBack.position.set(0, 0.016, -0.055);
  const palmPad = new THREE.Mesh(new THREE.BoxGeometry(0.116, 0.032, 0.115), padMat);
  palmPad.position.set(0, -0.018, -0.054);
  const knuckleRidge = new THREE.Mesh(new THREE.BoxGeometry(0.126, 0.036, 0.036), skinMat);
  knuckleRidge.position.set(0, 0.008, -0.116);
  handGroup.add(palmBack, palmPad, knuckleRidge);

  // Palm contact point (at actual bottom/center of palm for crisp collision)
  const palmContact = new THREE.Object3D();
  palmContact.position.set(0, -0.032, -0.075);
  handGroup.add(palmContact);

  // Helper to build a 2-segment jointed finger
  function makeFinger(x, y, z, width, seg1Len, seg2Len, splayY = 0) {
    const base = new THREE.Group();
    base.position.set(x, y, z);
    base.rotation.y = splayY;

    const seg1 = new THREE.Mesh(new THREE.BoxGeometry(width, width * 0.88, seg1Len), skinMat);
    seg1.position.set(0, 0, -seg1Len * 0.5);
    base.add(seg1);

    const mid = new THREE.Group();
    mid.position.set(0, 0, -seg1Len);
    const seg2 = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.88, width * 0.8, seg2Len),
      padMat
    );
    seg2.position.set(0, 0, -seg2Len * 0.5);
    mid.add(seg2);
    base.add(mid);

    handGroup.add(base);
    return { base, mid, splayY, curl: 0 };
  }

  // Note: for Left hand (side=-1), thumb is on +X; for Right hand (side=+1), thumb is on -X
  const thumbSide = -side;
  const fingerOrder = [
    { name: 'index',  x: thumbSide * 0.044, w: 0.025, l1: 0.056, l2: 0.044, splay: thumbSide * 0.08 },
    { name: 'middle', x: thumbSide * 0.015, w: 0.026, l1: 0.064, l2: 0.048, splay: thumbSide * 0.02 },
    { name: 'ring',   x: -thumbSide * 0.015, w: 0.024, l1: 0.058, l2: 0.044, splay: -thumbSide * 0.03 },
    { name: 'pinky',  x: -thumbSide * 0.044, w: 0.021, l1: 0.046, l2: 0.036, splay: -thumbSide * 0.09 },
  ];

  const fingers = {};
  for (const spec of fingerOrder) {
    fingers[spec.name] = makeFinger(spec.x, 0.004, -0.122, spec.w, spec.l1, spec.l2, spec.splay);
  }

  // Opposable Gorilla Thumb
  const thumbPivot = new THREE.Group();
  thumbPivot.position.set(thumbSide * 0.066, -0.01, -0.048);
  thumbPivot.rotation.set(0.15, thumbSide * 0.65, -thumbSide * 0.45);
  const tSeg1 = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.026, 0.046), skinMat);
  tSeg1.position.set(0, 0, -0.023);
  const thumbMid = new THREE.Group();
  thumbMid.position.set(0, 0, -0.046);
  const tSeg2 = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.023, 0.038), padMat);
  tSeg2.position.set(0, 0, -0.019);
  thumbMid.add(tSeg2);
  thumbPivot.add(tSeg1, thumbMid);
  handGroup.add(thumbPivot);

  fingers.thumb = { base: thumbPivot, mid: thumbMid, side: thumbSide, curl: 0 };

  // Mirror wrist flashlight lamp mount placeholder (hidden unless attached to left wrist)
  const lightMount = new THREE.Object3D();
  lightMount.position.set(0, 0.072, 0.088);
  root.add(lightMount);

  // Smoothly sets curl (0 = open/flat, 1 = tight fist) for each finger
  function setPose(target, lerpFactor = 0.35) {
    const map = [
      ['index', target.index ?? 0.2],
      ['middle', target.middle ?? 0.25],
      ['ring', target.ring ?? 0.3],
      ['pinky', target.pinky ?? 0.35],
    ];
    for (const [name, goal] of map) {
      const f = fingers[name];
      f.curl = THREE.MathUtils.lerp(f.curl, THREE.MathUtils.clamp(goal, 0, 1), lerpFactor);
      // Curl downward around X (negative X curls palm-side down!)
      f.base.rotation.x = -(0.06 + f.curl * 1.28);
      f.mid.rotation.x = -(0.08 + f.curl * 1.38);
    }

    const tf = fingers.thumb;
    tf.curl = THREE.MathUtils.lerp(tf.curl, THREE.MathUtils.clamp(target.thumb ?? 0.2, 0, 1), lerpFactor);
    tf.base.rotation.x = -(0.08 + tf.curl * 0.65);
    tf.base.rotation.y = tf.side * (0.68 - tf.curl * 0.42);
    tf.mid.rotation.x = -(0.05 + tf.curl * 0.95);
  }

  return {
    root,
    handGroup,
    palmContact,
    lightMount,
    furMat,
    fingers,
    setPose,
    setSide(newSide) {
      if (newSide === side) return;
      root.scale.x = -1; // Cleanly mirror geometry if handedness swaps
    },
  };
}

export class GorillaPlayer {
  constructor(camera, scene, renderer, map, audio) {
    this.camera = camera;
    this.scene = scene;
    this.renderer = renderer;
    this.map = map;
    this.audio = audio;

    // Rig container holds the camera in WebXR so locomotion shifts the VR player
    this.rig = new THREE.Group();
    this.rig.add(camera);
    scene.add(this.rig);

    this.pos = new THREE.Vector3(map.spawnPos.x, 1.6 + STAND_HEIGHT, map.spawnPos.z);
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = -0.1;
    this.grounded = true;
    this.groundSurface = 'wood';
    this.crouching = false;
    this.currentHeight = STAND_HEIGHT;

    this.furColor = new THREE.Color('#2c3038');
    this.turnMode = 'smooth'; // 'smooth' | 'snap' | 'none'
    this.snapReady = true;
    this.onComputerPress = null;
    this.computerCooldown = 0;
    this.flashlightOn = true;
    this.battery = 1.0;

    this.keys = {};
    this.pointerLocked = false;
    this.dragging = false;
    this.lastMouse = { x: 0, y: 0 };

    this.swingPhase = 0;
    this.stepAccum = 0;
    this.grabCooldown = 0;
    this.wallJumpCooldown = 0;
    this.jumpCooldown = 0;
    this.lightToggleCooldown = 0;
    this.snapCooldown = 0;
    this.noiseLevel = 0;

    this._xrPrevHead = new THREE.Vector3();
    this._xrHeadReady = false;
    this._xrButtonPrev = {};

    this._buildFlashlight();
    this._buildDesktopHands();
    this._buildXRControllers();
    this._bindInputs();
  }

  _buildFlashlight() {
    this.flashlight = new THREE.SpotLight(0xfff0d4, 24, 34, Math.PI * 0.25, 0.55, 1.35);
    this.flashlight.position.set(0.24, -0.18, -0.1);
    this.flashlight.target.position.set(0, -0.12, -10);
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlight.target);

    // Subtle visual flashlight lens bezel for left wrist in VR
    this.wristLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.028, 0.04, 10),
      new THREE.MeshBasicMaterial({ color: 0xffe9b5 })
    );
    this.wristLens.rotation.x = Math.PI / 2;
    this.wristLens.visible = false;
  }

  _buildDesktopHands() {
    this.desktopHands = new THREE.Group();
    this.dHandL = createArticulatedGorillaHand(-1, this.furColor.getStyle());
    this.dHandR = createArticulatedGorillaHand(1, this.furColor.getStyle());
    this.dHandL.root.position.set(-0.32, -0.30, -0.44);
    this.dHandR.root.position.set(0.32, -0.30, -0.44);
    this.dHandL.root.rotation.set(0.28, 0.14, 0.08);
    this.dHandR.root.rotation.set(0.28, -0.14, -0.08);
    this.desktopHands.add(this.dHandL.root, this.dHandR.root);
    this.camera.add(this.desktopHands);
  }

  _buildXRControllers() {
    this.xrHands = [];
    for (let i = 0; i < 2; i++) {
      // Use getControllerGrip so the hand sits naturally at your real palm/grip!
      const grip = this.renderer.xr.getControllerGrip(i);
      const defaultSide = i === 0 ? -1 : 1;
      const hand = createArticulatedGorillaHand(defaultSide, this.furColor.getStyle());
      hand.root.position.set(0, -0.01, 0.03);
      hand.root.rotation.x = -0.32;
      grip.add(hand.root);
      this.rig.add(grip);

      const state = {
        index: i,
        grip,
        hand,
        handedness: defaultSide === -1 ? 'left' : 'right',
        inputSource: null,
        prevLocalPalm: new THREE.Vector3(),
        prevWorldPalm: new THREE.Vector3(),
        slapCooldown: 0,
        primed: false,
        grabbing: false,
        triggerVal: 0,
        gripVal: 0,
        thumbVal: 0,
      };

      grip.addEventListener('connected', (e) => {
        state.inputSource = e.data;
        state.handedness = e.data.handedness || (i === 0 ? 'left' : 'right');
        state.primed = false;
        // Recreate mesh with correct thumb side if handedness swapped
        const desiredSide = state.handedness === 'left' ? -1 : 1;
        grip.remove(state.hand.root);
        state.hand = createArticulatedGorillaHand(desiredSide, this.furColor.getStyle());
        state.hand.root.position.set(0, -0.01, 0.03);
        state.hand.root.rotation.x = -0.32;
        grip.add(state.hand.root);

        if (state.handedness === 'left') {
          this.wristLens.visible = true;
          state.hand.lightMount.add(this.wristLens);
        }
      });

      grip.addEventListener('disconnected', () => {
        state.inputSource = null;
        state.primed = false;
        state.grabbing = false;
      });

      grip.addEventListener('squeezestart', () => { state.grabbing = true; });
      grip.addEventListener('squeezeend', () => { state.grabbing = false; });
      grip.addEventListener('selectstart', () => { state.grabbing = true; });
      grip.addEventListener('selectend', () => { state.grabbing = false; });

      this.xrHands.push(state);
    }
  }

  setFurColor(hex) {
    this.furColor.set(hex);
    this.dHandL.furMat.color.copy(this.furColor);
    this.dHandR.furMat.color.copy(this.furColor);
    for (const xh of this.xrHands) xh.hand.furMat.color.copy(this.furColor);
  }

  setTurnMode(mode) {
    if (mode === 'smooth' || mode === 'snap' || mode === 'none') {
      this.turnMode = mode;
      this.snapReady = true;
    }
  }

  toggleFlashlight() {
    this.flashlightOn = !this.flashlightOn;
    this.audio.playFlashlightClick(this.flashlightOn);
  }

  reset() {
    // Land solidly on Safe Stump deck (y = 1.6) on frame 1 so you never drop/float
    this.pos.set(this.map.spawnPos.x, 1.6 + STAND_HEIGHT, this.map.spawnPos.z);
    this.vel.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = -0.1;
    this.grounded = true;
    this.groundSurface = 'wood';
    this.crouching = false;
    this.battery = 1.0;
    this.flashlightOn = true;
    this.noiseLevel = 0;
    this._xrHeadReady = false;
    for (const xh of this.xrHands) {
      xh.primed = false;
      xh.grabbing = false;
    }
    this.syncRig();
  }

  syncRig() {
    if (this.renderer.xr.isPresenting) {
      // Rig base sits directly at foot height; WebXR head pose provides real eye elevation
      const footY = this.pos.y - this.currentHeight;
      this.rig.position.set(this.pos.x, footY, this.pos.z);
      this.rig.rotation.set(0, this.yaw, 0);
      this.desktopHands.visible = false;
    } else {
      this.desktopHands.visible = true;
      this.rig.position.set(this.pos.x, this.pos.y, this.pos.z);
      this.rig.rotation.set(0, this.yaw, 0);
      this.camera.position.set(0, 0, 0);
      this.camera.rotation.set(this.pitch, 0, 0);
    }
  }

  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      this.keys[code] = true;
      if (code === 'KeyF' && !e.repeat) this.toggleFlashlight();
      if (code === 'KeyC' && !e.repeat) this.crouching = !this.crouching;
      if (code === 'Space' && !e.repeat && this._canAct) this._tryJumpOrWallKick();
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement !== null;
    });

    window.addEventListener('mousemove', (e) => {
      if (!this._canAct) return;
      if (this.pointerLocked) {
        this.yaw -= e.movementX * 0.0024;
        this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.0024, -1.35, 1.35);
      } else if (this.dragging) {
        const dx = e.clientX - this.lastMouse.x;
        const dy = e.clientY - this.lastMouse.y;
        this.lastMouse.x = e.clientX;
        this.lastMouse.y = e.clientY;
        this.yaw -= dx * 0.0042;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0042, -1.35, 1.35);
      }
    });

    window.addEventListener('mousedown', (e) => {
      if (!this._canAct) return;
      this.audio.unlock();
      if (e.button === 0) {
        this.dragging = true;
        this.lastMouse.x = e.clientX;
        this.lastMouse.y = e.clientY;
        this._tryGorillaPush();
      }
    });
    window.addEventListener('mouseup', () => {
      this.dragging = false;
    });
  }

  _nearestClimbableWall(maxDist = 1.25) {
    const px = this.pos.x;
    const pz = this.pos.z;
    const py = this.pos.y - this.currentHeight * 0.45;
    let best = null;
    let bestDist = maxDist;

    for (const c of this.map.colliders) {
      if (!c.climbable && !c.isWall) continue;
      if (py < c.minY - 0.5 || py > c.maxY + 0.5) continue;
      const cx = THREE.MathUtils.clamp(px, c.minX, c.maxX);
      const cz = THREE.MathUtils.clamp(pz, c.minZ, c.maxZ);
      const d = Math.hypot(px - cx, pz - cz);
      if (d < bestDist) {
        bestDist = d;
        best = { c, nx: (px - cx) / (d || 1), nz: (pz - cz) / (d || 1), dist: d };
      }
    }
    return best;
  }

  _tryJumpOrWallKick() {
    if (this.grounded) {
      this.vel.y = 8.4;
      this.grounded = false;
      this.jumpCooldown = 0.22;
      this.noiseLevel = Math.max(this.noiseLevel, 15);
      this.audio.playJump();
      this.swingPhase += 1.6;
      return;
    }
    // Iconic Gorilla Tag wall-jump / pinch-climb hop!
    if (this.wallJumpCooldown <= 0) {
      const wall = this._nearestClimbableWall(1.38);
      if (wall) {
        this.vel.y = 8.1;
        this.vel.x += wall.nx * 3.8;
        this.vel.z += wall.nz * 3.8;
        this.wallJumpCooldown = 0.24;
        this.noiseLevel = Math.max(this.noiseLevel, 14);
        this.audio.playSlap(wall.c.surface, 0.9);
      }
    }
  }

  _tryGorillaPush() {
    if (this.grabCooldown > 0) return;
    const wall = this._nearestClimbableWall(1.42);
    if (wall) {
      this.vel.y = Math.max(this.vel.y, 7.6);
      this.vel.x += wall.nx * 2.2;
      this.vel.z += wall.nz * 2.2;
      this.grabCooldown = 0.22;
      this.noiseLevel = Math.max(this.noiseLevel, 11);
      this.audio.playSlap(wall.c.surface, 0.85);
      this.swingPhase += 2.2;
    }
  }

  _pulseHaptic(src, strength = 0.35, duration = 35) {
    try {
      const act = src?.gamepad?.hapticActuators?.[0];
      if (act && act.pulse) act.pulse(strength, duration);
    } catch {
      // Ignore if device lacks haptics
    }
  }

  _isPalmTouchingSurface(worldPalm, footY) {
    // Ground valley floor
    if (worldPalm.y <= PALM_RADIUS + 0.04) {
      return { hit: true, surface: 'grass', isFloor: true };
    }

    // Check colliders with tight real palm contact radius (prevents floating!)
    for (const c of this.map.colliders) {
      if (
        worldPalm.x < c.minX - PALM_RADIUS ||
        worldPalm.x > c.maxX + PALM_RADIUS ||
        worldPalm.z < c.minZ - PALM_RADIUS ||
        worldPalm.z > c.maxZ + PALM_RADIUS
      ) {
        continue;
      }

      if (c.slope) {
        const coord = c.slope.axis === 'z' ? worldPalm.z : worldPalm.x;
        const t = THREE.MathUtils.clamp(
          (coord - c.slope.start) / (c.slope.end - c.slope.start),
          0,
          1
        );
        const surfY = THREE.MathUtils.lerp(c.slope.yStart, c.slope.yEnd, t);
        if (worldPalm.y <= surfY + PALM_RADIUS + 0.06 && worldPalm.y >= surfY - 0.35) {
          return { hit: true, surface: c.surface, isFloor: true };
        }
        continue;
      }

      if (worldPalm.y >= c.minY - PALM_RADIUS && worldPalm.y <= c.maxY + PALM_RADIUS) {
        const onTop = worldPalm.y >= c.maxY - 0.14 && footY <= c.maxY + 0.6;
        return { hit: true, surface: c.surface, isFloor: onTop };
      }
    }

    return { hit: false, surface: 'grass', isFloor: false };
  }

  _updateXRAndLocomotion(dt, elapsed) {
    const session = this.renderer.xr.getSession();
    if (!session) return;

    const footY = this.pos.y - this.currentHeight;
    let leftWristOn = this.flashlightOn;
    let anyPush = false;
    this.computerCooldown = Math.max(0, this.computerCooldown - dt);

    // 1. Read buttons & fingers cleanly on BOTH controllers (NO joystick walking — pure hands!)
    for (const xh of this.xrHands) {
      const src = xh.inputSource;
      const gp = src?.gamepad;
      let trig = xh.grabbing ? 1 : 0;
      let grip = xh.grabbing ? 1 : 0;
      let thumb = 0;

      if (gp) {
        // Button 0 = trigger, 1 = squeeze/grip, 3 = thumbstick press, 4 = A/X, 5 = B/Y
        trig = gp.buttons[0] ? gp.buttons[0].value : trig;
        grip = gp.buttons[1] ? gp.buttons[1].value : grip;
        const stickTouch = gp.buttons[3]?.touched || gp.buttons[3]?.pressed;
        const faceTouch = gp.buttons[4]?.touched || gp.buttons[4]?.pressed || gp.buttons[5]?.touched || gp.buttons[5]?.pressed;
        thumb = faceTouch ? 0.95 : stickTouch ? 0.55 : Math.max(trig, grip) * 0.45;

        const btnA = !!gp.buttons[4]?.pressed;
        const btnB = !!gp.buttons[5]?.pressed;
        const keyA = `${xh.handedness}_a`;
        const keyB = `${xh.handedness}_b`;

        if (xh.handedness === 'left') {
          // Left thumbstick movement intentionally removed — 100% hand-only locomotion!
          // X or Y button toggles wrist flashlight
          if ((btnA && !this._xrButtonPrev[keyA]) || (btnB && !this._xrButtonPrev[keyB])) {
            if (this.lightToggleCooldown <= 0) {
              this.toggleFlashlight();
              leftWristOn = this.flashlightOn;
              this.lightToggleCooldown = 0.25;
              this._pulseHaptic(src, 0.2, 22);
            }
          }
        } else if (xh.handedness === 'right') {
          // Right thumbstick turning follows the Spawn Computer setting: smooth | snap | none
          if (gp.axes.length >= 2 && this.turnMode !== 'none') {
            const turnX = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0];
            if (this.turnMode === 'smooth') {
              if (Math.abs(turnX) > 0.2) {
                this.yaw -= turnX * dt * 2.5;
              }
            } else if (this.turnMode === 'snap') {
              if (Math.abs(turnX) > 0.62 && this.snapReady) {
                this.yaw -= Math.sign(turnX) * (Math.PI / 4); // Crisp 45° snap!
                this.snapReady = false;
                this._pulseHaptic(src, 0.16, 18);
              } else if (Math.abs(turnX) < 0.25) {
                this.snapReady = true;
              }
            }
          }
          // Button jump intentionally removed: jumping/climbing is hand-only!
        }

        this._xrButtonPrev[keyA] = btnA;
        this._xrButtonPrev[keyB] = btnB;
      }

      // Live finger animation matching real controller trigger / grip / thumb!
      xh.triggerVal = THREE.MathUtils.lerp(xh.triggerVal, trig, 0.45);
      xh.gripVal = THREE.MathUtils.lerp(xh.gripVal, grip, 0.45);
      xh.thumbVal = THREE.MathUtils.lerp(xh.thumbVal, thumb, 0.4);

      const idleBreath = Math.sin(elapsed * 2.4 + xh.index) * 0.04;
      xh.hand.setPose({
        index: xh.triggerVal * 0.96 + 0.06 + idleBreath,
        middle: xh.gripVal * 0.98 + 0.08 + idleBreath,
        ring: xh.gripVal * 0.98 + 0.12 + idleBreath,
        pinky: xh.gripVal * 0.98 + 0.16 + idleBreath,
        thumb: xh.thumbVal * 0.9 + 0.12,
      }, 0.45);

      xh.slapCooldown = Math.max(0, xh.slapCooldown - dt);

      // Interactive Spawn Computer button booping in VR!
      const worldPalm = xh.hand.palmContact.getWorldPosition(new THREE.Vector3());
      const fingerTip = xh.hand.fingers.index.mid.getWorldPosition(new THREE.Vector3());
      if (this.computerCooldown <= 0 && this.map.computer && this.onComputerPress) {
        for (const btn of this.map.computer.buttons) {
          const btnPos = btn.mesh.getWorldPosition(new THREE.Vector3());
          if (fingerTip.distanceTo(btnPos) < 0.13 || worldPalm.distanceTo(btnPos) < 0.145) {
            this.computerCooldown = 0.34;
            this.map.computer.press(btn);
            this.audio.playKeyClick(btn.kind === 'turn' ? 760 : 540);
            this._pulseHaptic(src, 0.32, 26);
            this.onComputerPress(btn);
            break;
          }
        }
      }

      // Authentic Gorilla Tag hand-only jump & push physics (swept palm check so fast slaps never miss!)
      const localPalm = this.rig.worldToLocal(worldPalm.clone());

      if (!xh.primed) {
        xh.prevLocalPalm.copy(localPalm);
        xh.prevWorldPalm.copy(worldPalm);
        xh.primed = true;
        continue;
      }

      const handDelta = localPalm.clone().sub(xh.prevLocalPalm);
      const midWorldPalm = worldPalm.clone().lerp(xh.prevWorldPalm, 0.5);
      const prevTouch = this._isPalmTouchingSurface(xh.prevWorldPalm, footY);
      const midTouch = this._isPalmTouchingSurface(midWorldPalm, footY);
      const curTouch = this._isPalmTouchingSurface(worldPalm, footY);
      const touch = curTouch.hit ? curTouch : midTouch.hit ? midTouch : prevTouch;

      xh.prevLocalPalm.copy(localPalm);
      xh.prevWorldPalm.copy(worldPalm);

      const speedSq = handDelta.lengthSq();
      // Ignore tiny hand micro-jitter so standing still NEVER makes you float
      if (speedSq < 0.00003 || speedSq > 0.4) continue;

      const holdingNearWall = grip > 0.5 && this._nearestClimbableWall(1.28);

      if (touch.hit || holdingNearWall) {
        // Opposite direction of hand motion in world space
        const pushLocal = handDelta.clone().multiplyScalar(-1.0 / Math.max(dt, 0.012));
        pushLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);

        const horizPush = Math.hypot(pushLocal.x, pushLocal.z);
        const upPush = pushLocal.y;

        // Crisp Gorilla Tag jump multiplier (supports floor bouncing, branching, funny-running, pinch-climbing!)
        if (horizPush > 0.42 || upPush > 0.48) {
          const boost = 1.32;
          this.vel.x = THREE.MathUtils.clamp(pushLocal.x * boost, -10.8, 10.8);
          this.vel.z = THREE.MathUtils.clamp(pushLocal.z * boost, -10.8, 10.8);
          if (upPush > 0.48) {
            const hopVel = Math.max(4.1, Math.min(9.6, upPush * 1.34));
            this.vel.y = Math.max(this.vel.y, hopVel);
            this.grounded = false;
          }
          anyPush = true;

          if (xh.slapCooldown <= 0) {
            this.audio.playSlap(touch.surface, Math.min(1, Math.max(horizPush, upPush) / 5.5));
            this._pulseHaptic(src, 0.42, 34);
            xh.slapCooldown = 0.14;
            this.noiseLevel = Math.max(this.noiseLevel, 13);
          }
        }
      }
    }

    // 2. Ground friction & gentle air drag (no joystick walking, no endless floating!)
    if (!anyPush) {
      const drag = this.grounded ? 10.5 : 0.85;
      const damp = Math.exp(-drag * dt);
      this.vel.x *= damp;
      this.vel.z *= damp;
      if (this.grounded && Math.abs(this.vel.x) < 0.04) this.vel.x = 0;
      if (this.grounded && Math.abs(this.vel.z) < 0.04) this.vel.z = 0;
    }

    // 3. Also let real physical room-scale walking slightly keep head centered in flashlight
    const leftHand = this.xrHands.find((h) => h.handedness === 'left');
    if (leftHand && this.wristLens.visible) {
      this.wristLens.material.color.setHex(leftWristOn ? 0xffe9b5 : 0x26292c);
    }

    // Sync flashlight to left wrist in VR when connected, otherwise head
    if (leftHand && leftHand.inputSource) {
      const lp = new THREE.Vector3();
      const lq = new THREE.Quaternion();
      leftHand.grip.getWorldPosition(lp);
      leftHand.grip.getWorldQuaternion(lq);
      const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(lq);
      if (this.flashlight.parent !== this.scene) {
        this.scene.add(this.flashlight);
        this.scene.add(this.flashlight.target);
      }
      this.flashlight.position.copy(lp);
      this.flashlight.target.position.copy(lp).addScaledVector(dir, 10);
    }
  }

  _isInZone(z) {
    return (
      this.pos.x >= z.minX &&
      this.pos.x <= z.maxX &&
      this.pos.y >= z.minY &&
      this.pos.y <= z.maxY + 2 &&
      this.pos.z >= z.minZ &&
      this.pos.z <= z.maxZ
    );
  }

  update(dt, elapsed, active) {
    this._canAct = active;
    this.grabCooldown = Math.max(0, this.grabCooldown - dt);
    this.wallJumpCooldown = Math.max(0, this.wallJumpCooldown - dt);
    this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    this.lightToggleCooldown = Math.max(0, this.lightToggleCooldown - dt);
    this.noiseLevel = Math.max(0, this.noiseLevel - dt * 16);

    if (!active) {
      this.flashlight.intensity = 10;
      return {
        inSafeHub: true,
        inMine: false,
        noise: 0,
        nearWall: false,
      };
    }

    // Smooth crouch height transition
    const targetH = this.crouching ? CROUCH_HEIGHT : STAND_HEIGHT;
    this.currentHeight = THREE.MathUtils.lerp(this.currentHeight, targetH, Math.min(1, dt * 10));

    // Flashlight battery drain & gentle recharge when off
    if (this.flashlightOn && this.battery > 0.01) {
      this.battery = Math.max(0, this.battery - dt * 0.013);
      if (this.battery <= 0.01) this.flashlightOn = false;
    } else {
      this.battery = Math.min(1, this.battery + dt * 0.032);
    }
    const lowFlicker = this.battery < 0.2 && this.flashlightOn && Math.sin(elapsed * 32) > 0.55 ? 0.3 : 1;
    this.flashlight.intensity = this.flashlightOn ? 24 * lowFlicker : 0;

    if (this.renderer.xr.isPresenting) {
      this._updateXRAndLocomotion(dt, elapsed);
    } else {
      // Ensure desktop flashlight stays attached to head camera
      if (this.flashlight.parent !== this.camera) {
        this.camera.add(this.flashlight);
        this.camera.add(this.flashlight.target);
        this.flashlight.position.set(0.24, -0.18, -0.1);
        this.flashlight.target.position.set(0, -0.12, -10);
      }

      // Desktop WASD Gorilla Locomotion
      let mx = 0;
      let mz = 0;
      if (this.keys.KeyW || this.keys.ArrowUp) mz -= 1;
      if (this.keys.KeyS || this.keys.ArrowDown) mz += 1;
      if (this.keys.KeyA || this.keys.ArrowLeft) mx -= 1;
      if (this.keys.KeyD || this.keys.ArrowRight) mx += 1;

      const sprinting = !!(this.keys.ShiftLeft || this.keys.ShiftRight) && !this.crouching;
      const moveSpeed = this.crouching ? 3.8 : sprinting ? 8.2 : 6.1;

      const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
      const right = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
      const wish = new THREE.Vector3()
        .addScaledVector(forward, -mz)
        .addScaledVector(right, mx);

      if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(moveSpeed);

      const accel = this.grounded ? 14 : 5.5;
      this.vel.x = THREE.MathUtils.lerp(this.vel.x, wish.x, Math.min(1, dt * accel));
      this.vel.z = THREE.MathUtils.lerp(this.vel.z, wish.z, Math.min(1, dt * accel));

      // Gorilla hand-slap cadence & noise emission
      const horizSpeed = Math.hypot(this.vel.x, this.vel.z);
      if (this.grounded && horizSpeed > 1.2) {
        const rate = horizSpeed * 0.42;
        this.swingPhase += dt * horizSpeed * 1.45;
        this.stepAccum += dt * rate;
        if (this.stepAccum >= 1) {
          this.stepAccum = 0;
          this.audio.playSlap(this.groundSurface, sprinting ? 0.85 : 0.48);
          this.noiseLevel = Math.max(this.noiseLevel, this.crouching ? 4 : sprinting ? 20 : 10);
        }
      } else {
        this.swingPhase += dt * 1.5;
      }

      // Expressive first-person gorilla arms & finger animations on desktop
      const amp = this.grounded ? Math.min(0.16, horizSpeed * 0.02) : 0.12;
      this.dHandL.root.position.set(
        -0.32,
        -0.30 + Math.sin(this.swingPhase) * amp,
        -0.44 - Math.cos(this.swingPhase) * amp * 0.65
      );
      this.dHandR.root.position.set(
        0.32,
        -0.30 + Math.sin(this.swingPhase + Math.PI) * amp,
        -0.44 - Math.cos(this.swingPhase + Math.PI) * amp * 0.65
      );
      this.dHandL.root.rotation.x = 0.28 + Math.sin(this.swingPhase) * 0.24;
      this.dHandR.root.rotation.x = 0.28 + Math.sin(this.swingPhase + Math.PI) * 0.24;

      const fistCurl = this.dragging ? 0.92 : sprinting ? 0.72 : !this.grounded ? 0.55 : 0.24;
      const idleWave = Math.sin(elapsed * 2.3) * 0.06;
      this.dHandL.setPose({
        index: fistCurl + idleWave,
        middle: fistCurl + 0.06 + idleWave,
        ring: fistCurl + 0.1 + idleWave,
        pinky: fistCurl + 0.14 + idleWave,
        thumb: fistCurl * 0.85,
      }, 0.25);
      this.dHandR.setPose({
        index: fistCurl - idleWave,
        middle: fistCurl + 0.06 - idleWave,
        ring: fistCurl + 0.1 - idleWave,
        pinky: fistCurl + 0.14 - idleWave,
        thumb: fistCurl * 0.85,
      }, 0.25);
    }

    // Gravity & physics integration (always grounds you firmly!)
    this.vel.y += GRAVITY * dt;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this._resolveHorizontalCollisions();

    this.pos.y += this.vel.y * dt;
    this._resolveVerticalCollisions();

    // Clamp to valley floor & outer world safety
    if (this.pos.y < this.currentHeight) {
      this.pos.y = this.currentHeight;
      this.vel.y = 0;
      this.grounded = true;
      this.groundSurface = 'grass';
    }

    this.syncRig();

    return {
      inSafeHub: this._isInZone(this.map.safeZone),
      inMine: this._isInZone(this.map.mineZone),
      noise: this.noiseLevel,
      nearWall: !!this._nearestClimbableWall(1.4),
    };
  }

  _resolveHorizontalCollisions() {
    const footY = this.pos.y - this.currentHeight;
    const headY = this.pos.y + 0.12;
    const stepAllowance = 0.54;

    for (const c of this.map.colliders) {
      if (c.slope) continue;
      if (headY <= c.minY || footY >= c.maxY - stepAllowance) continue;

      const closestX = THREE.MathUtils.clamp(this.pos.x, c.minX, c.maxX);
      const closestZ = THREE.MathUtils.clamp(this.pos.z, c.minZ, c.maxZ);
      const dx = this.pos.x - closestX;
      const dz = this.pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = PLAYER_RADIUS - dist;
          this.pos.x += (dx / dist) * push;
          this.pos.z += (dz / dist) * push;
        } else {
          const dl = Math.abs(this.pos.x - c.minX);
          const dr = Math.abs(c.maxX - this.pos.x);
          const df = Math.abs(this.pos.z - c.minZ);
          const db = Math.abs(c.maxZ - this.pos.z);
          const m = Math.min(dl, dr, df, db);
          if (m === dl) this.pos.x = c.minX - PLAYER_RADIUS;
          else if (m === dr) this.pos.x = c.maxX + PLAYER_RADIUS;
          else if (m === df) this.pos.z = c.minZ - PLAYER_RADIUS;
          else this.pos.z = c.maxZ + PLAYER_RADIUS;
        }
      }
    }
  }

  _resolveVerticalCollisions() {
    this.grounded = false;
    const footY = this.pos.y - this.currentHeight;

    for (const c of this.map.colliders) {
      if (this.pos.x + PLAYER_RADIUS * 0.65 < c.minX || this.pos.x - PLAYER_RADIUS * 0.65 > c.maxX) continue;
      if (this.pos.z + PLAYER_RADIUS * 0.65 < c.minZ || this.pos.z - PLAYER_RADIUS * 0.65 > c.maxZ) continue;

      if (c.slope) {
        const coord = c.slope.axis === 'z' ? this.pos.z : this.pos.x;
        const t = THREE.MathUtils.clamp(
          (coord - c.slope.start) / (c.slope.end - c.slope.start),
          0,
          1
        );
        const surfY = THREE.MathUtils.lerp(c.slope.yStart, c.slope.yEnd, t);
        if (this.vel.y <= 0 && footY <= surfY + 0.35 && footY >= surfY - 0.72) {
          this.pos.y = surfY + this.currentHeight;
          this.vel.y = 0;
          this.grounded = true;
          this.groundSurface = c.surface;
        }
        continue;
      }

      // Ceiling bump
      if (this.vel.y > 0 && this.pos.y + 0.14 > c.minY && footY < c.minY) {
        this.pos.y = c.minY - 0.14;
        this.vel.y = 0;
        continue;
      }

      // Floor / platform / step-up landing
      if (this.vel.y <= 0 && footY <= c.maxY + 0.08 && footY >= c.maxY - 0.65) {
        this.pos.y = c.maxY + this.currentHeight;
        this.vel.y = 0;
        this.grounded = true;
        this.groundSurface = c.surface;
      }
    }
  }
}
