import * as THREE from 'three';

const GRAVITY = -22.0;
const PLAYER_RADIUS = 0.44;
const STAND_HEIGHT = 1.68;
const CROUCH_HEIGHT = 1.05;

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

    this.pos = map.spawnPos.clone();
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = -0.14;
    this.grounded = false;
    this.groundSurface = 'wood';
    this.crouching = false;
    this.currentHeight = STAND_HEIGHT;

    this.furColor = new THREE.Color('#2c3038');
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
    this.noiseLevel = 0;

    this._buildFlashlight();
    this._buildDesktopHands();
    this._buildXRControllers();
    this._bindInputs();
  }

  _buildFlashlight() {
    this.flashlight = new THREE.SpotLight(0xfff0d4, 24, 34, Math.PI * 0.24, 0.55, 1.35);
    this.flashlight.position.set(0.24, -0.18, -0.1);
    this.flashlight.target.position.set(0, -0.12, -10);
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlight.target);
  }

  _makeGorillaHandMat() {
    return new THREE.MeshStandardMaterial({
      color: this.furColor.clone(),
      roughness: 0.9,
      flatShading: true,
    });
  }

  _buildGorillaHandMesh(side = 1) {
    const group = new THREE.Group();
    const furMat = this._makeGorillaHandMat();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x3b3533, roughness: 0.85, flatShading: true });

    // Thick blocky Gorilla Tag forearm + knuckle palm!
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.36), furMat);
    forearm.position.set(0, 0, 0.16);
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 0.17), skinMat);
    palm.position.set(0, -0.02, -0.06);
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.09), skinMat);
    thumb.position.set(-side * 0.08, -0.02, -0.03);
    group.add(forearm, palm, thumb);
    return { group, furMat };
  }

  _buildDesktopHands() {
    this.desktopHands = new THREE.Group();
    this.dHandL = this._buildGorillaHandMesh(-1);
    this.dHandR = this._buildGorillaHandMesh(1);
    this.dHandL.group.position.set(-0.34, -0.34, -0.44);
    this.dHandR.group.position.set(0.34, -0.34, -0.44);
    this.desktopHands.add(this.dHandL.group, this.dHandR.group);
    this.camera.add(this.desktopHands);
  }

  _buildXRControllers() {
    this.xrHands = [];
    for (let i = 0; i < 2; i++) {
      const ctrl = this.renderer.xr.getController(i);
      const hand = this._buildGorillaHandMesh(i === 0 ? -1 : 1);
      hand.group.rotation.x = 0.25;
      ctrl.add(hand.group);
      this.rig.add(ctrl);

      const state = {
        ctrl,
        hand,
        prevLocalPos: new THREE.Vector3(),
        grabbing: false,
        primed: false,
        side: i,
      };
      ctrl.addEventListener('squeezestart', () => { state.grabbing = true; });
      ctrl.addEventListener('squeezeend', () => { state.grabbing = false; });
      ctrl.addEventListener('selectstart', () => { state.grabbing = true; });
      ctrl.addEventListener('selectend', () => { state.grabbing = false; });
      this.xrHands.push(state);
    }
  }

  setFurColor(hex) {
    this.furColor.set(hex);
    this.dHandL.furMat.color.copy(this.furColor);
    this.dHandR.furMat.color.copy(this.furColor);
    for (const xh of this.xrHands) xh.hand.furMat.color.copy(this.furColor);
  }

  toggleFlashlight() {
    this.flashlightOn = !this.flashlightOn;
    this.audio.playFlashlightClick(this.flashlightOn);
  }

  reset() {
    this.pos.copy(this.map.spawnPos);
    this.vel.set(0, 0, 0);
    this.yaw = 0;
    this.pitch = -0.1;
    this.grounded = false;
    this.crouching = false;
    this.battery = 1.0;
    this.flashlightOn = true;
    this.noiseLevel = 0;
    this.syncRig();
  }

  syncRig() {
    if (this.renderer.xr.isPresenting) {
      this.rig.position.set(this.pos.x, this.pos.y - this.currentHeight, this.pos.z);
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
      // Push UP & slightly away from wall (feels awesome in pinch-climb chutes!)
      this.vel.y = Math.max(this.vel.y, 7.6);
      this.vel.x += wall.nx * 2.2;
      this.vel.z += wall.nz * 2.2;
      this.grabCooldown = 0.22;
      this.noiseLevel = Math.max(this.noiseLevel, 11);
      this.audio.playSlap(wall.c.surface, 0.85);
      this.swingPhase += 2.2;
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

  _applyXRHandLocomotion(dt) {
    // True Gorilla Tag arm-push locomotion in VR!
    const session = this.renderer.xr.getSession();
    if (!session) return;

    // Right thumbstick snap turn
    for (const src of session.inputSources) {
      if (src.handedness === 'right' && src.gamepad && src.gamepad.axes.length >= 4) {
        const turnX = src.gamepad.axes[2];
        if (Math.abs(turnX) > 0.35) {
          this.yaw -= turnX * dt * 2.4;
          this.rig.rotation.y = this.yaw;
        }
      }
    }

    for (const xh of this.xrHands) {
      const cur = xh.ctrl.position.clone();
      if (!xh.primed) {
        xh.prevLocalPos.copy(cur);
        xh.primed = true;
        continue;
      }
      const delta = cur.clone().sub(xh.prevLocalPos);
      xh.prevLocalPos.copy(cur);

      const worldHand = new THREE.Vector3();
      xh.ctrl.getWorldPosition(worldHand);

      // Check contact against any nearby collider OR trigger/grip held near a surface
      let nearSurface = worldHand.y <= 0.32;
      let hitSurface = 'grass';
      if (!nearSurface) {
        for (const c of this.map.colliders) {
          if (
            worldHand.x > c.minX - 0.22 && worldHand.x < c.maxX + 0.22 &&
            worldHand.y > c.minY - 0.22 && worldHand.y < c.maxY + 0.25 &&
            worldHand.z > c.minZ - 0.22 && worldHand.z < c.maxZ + 0.22
          ) {
            nearSurface = true;
            hitSurface = c.surface;
            break;
          }
        }
      }

      if (nearSurface || (xh.grabbing && this._nearestClimbableWall(1.45))) {
        const push = delta.clone().multiplyScalar(-1.35);
        push.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
        if (push.length() > 0.015) {
          this.vel.x = THREE.MathUtils.clamp(this.vel.x + push.x / Math.max(dt, 0.012) * 0.22, -10.5, 10.5);
          this.vel.z = THREE.MathUtils.clamp(this.vel.z + push.z / Math.max(dt, 0.012) * 0.22, -10.5, 10.5);
          this.vel.y = THREE.MathUtils.clamp(this.vel.y + Math.max(0, push.y / Math.max(dt, 0.012) * 0.26), -12, 10);
          if (this.grabCooldown <= 0) {
            this.audio.playSlap(hitSurface, 0.75);
            this.grabCooldown = 0.16;
            this.noiseLevel = Math.max(this.noiseLevel, 12);
          }
        }
      }
    }
  }

  update(dt, elapsed, active) {
    this._canAct = active;
    this.grabCooldown = Math.max(0, this.grabCooldown - dt);
    this.wallJumpCooldown = Math.max(0, this.wallJumpCooldown - dt);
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
      this._applyXRHandLocomotion(dt);
    } else {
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

      // Expressive first-person gorilla arms animation
      const amp = this.grounded ? Math.min(0.18, horizSpeed * 0.022) : 0.14;
      this.dHandL.group.position.set(
        -0.34,
        -0.33 + Math.sin(this.swingPhase) * amp,
        -0.44 - Math.cos(this.swingPhase) * amp * 0.65
      );
      this.dHandR.group.position.set(
        0.34,
        -0.33 + Math.sin(this.swingPhase + Math.PI) * amp,
        -0.44 - Math.cos(this.swingPhase + Math.PI) * amp * 0.65
      );
      this.dHandL.group.rotation.x = Math.sin(this.swingPhase) * 0.25;
      this.dHandR.group.rotation.x = Math.sin(this.swingPhase + Math.PI) * 0.25;
    }

    // Gravity & physics integration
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
    const stepAllowance = 0.52;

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
          // Inside box edge fallback: push out along nearest axis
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
