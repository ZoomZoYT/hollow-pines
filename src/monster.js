import * as THREE from 'three';

const DIFF_CONFIG = {
  easy: { patrolSpeed: 3.1, chaseSpeed: 5.5, visionDist: 16, hearingMult: 0.72, catchDist: 1.55 },
  normal: { patrolSpeed: 4.0, chaseSpeed: 6.9, visionDist: 21, hearingMult: 1.0, catchDist: 1.7 },
  nightmare: { patrolSpeed: 5.1, chaseSpeed: 8.2, visionDist: 26, hearingMult: 1.35, catchDist: 1.85 },
};

export class TheHollowMonster {
  constructor(map, audio) {
    this.map = map;
    this.audio = audio;
    this.difficulty = 'normal';
    this.state = 'patrol'; // patrol | investigate | chase | retreat
    this.pos = new THREE.Vector3(0, 0, -21);
    this.yaw = 0;
    this.target = new THREE.Vector3(0, 0, 8);
    this.waypointIdx = 0;
    this.stateTimer = 0;
    this.stepAccum = 0;
    this.callTimer = 6;
    this.gaitPhase = 0;
    this.loseSightTimer = 0;

    this.group = this._buildRig();
    this.group.position.copy(this.pos);
  }

  _buildRig() {
    const g = new THREE.Group();

    const fleshMat = new THREE.MeshStandardMaterial({
      color: 0x262220,
      roughness: 0.88,
      metalness: 0.08,
      flatShading: true,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0xc2b9a8,
      roughness: 0.75,
      flatShading: true,
    });
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xe8d9b8 });

    // Hunched lanky ape torso
    this.body = new THREE.Group();
    this.body.position.y = 1.65;
    g.add(this.body);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.35, 0.72), fleshMat);
    torso.rotation.x = 0.34;
    this.body.add(torso);

    // Exposed pale ribs
    for (let i = 0; i < 3; i++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.11, 0.76), boneMat);
      rib.position.set(0, 0.25 - i * 0.26, 0.1 + i * 0.06);
      rib.rotation.x = 0.32;
      this.body.add(rib);
    }

    // Elongated skull head
    this.head = new THREE.Group();
    this.head.position.set(0, 0.88, 0.42);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.7), boneMat);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.32, 0.46), fleshMat);
    jaw.position.set(0, -0.34, 0.16);
    const eyeSocketL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.12), new THREE.MeshBasicMaterial({ color: 0x050303 }));
    eyeSocketL.position.set(-0.18, 0.08, 0.34);
    const eyeSocketR = eyeSocketL.clone();
    eyeSocketR.position.x = 0.18;

    const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.08), this.eyeMat);
    eyeL.position.set(-0.18, 0.08, 0.38);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.18;

    this.head.add(skull, jaw, eyeSocketL, eyeSocketR, eyeL, eyeR);
    this.body.add(this.head);

    // Subtle eerie face light
    this.eyeLight = new THREE.PointLight(0xd99e66, 3.2, 8.5, 1.8);
    this.eyeLight.position.set(0, 0.05, 0.75);
    this.head.add(this.eyeLight);

    // Oversized Gorilla Tag horror arms that physically swing & drag knuckles!
    const makeArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.68, 0.52, 0.16);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.25, 0.32), fleshMat);
      upper.position.y = -0.58;
      const lower = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.38, 0.38), fleshMat);
      lower.position.set(0, -1.55, 0.14);
      lower.rotation.x = -0.22;
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.56), boneMat);
      hand.position.set(0, -2.22, 0.28);
      shoulder.add(upper, lower, hand);
      return shoulder;
    };

    this.leftArm = makeArm(-1);
    this.rightArm = makeArm(1);
    this.body.add(this.leftArm, this.rightArm);

    // Short hunched hind legs
    const makeLeg = (side) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.05, 0.34), fleshMat);
      leg.position.set(side * 0.32, -0.92, -0.18);
      return leg;
    };
    this.leftLeg = makeLeg(-1);
    this.rightLeg = makeLeg(1);
    this.body.add(this.leftLeg, this.rightLeg);

    return g;
  }

  setDifficulty(diff) {
    if (DIFF_CONFIG[diff]) this.difficulty = diff;
  }

  reset() {
    this.state = 'patrol';
    this.pos.set(0, 0, -21.5);
    this.yaw = 0;
    this.waypointIdx = Math.floor(Math.random() * this.map.wayPoints.length);
    this.target.copy(this.map.wayPoints[this.waypointIdx]);
    this.loseSightTimer = 0;
    this.stateTimer = 0;
    this.group.position.copy(this.pos);
    this._updateEyeColor();
  }

  _inSafeZone(p) {
    const s = this.map.safeZone;
    return p.x >= s.minX - 0.6 && p.x <= s.maxX + 0.6 && p.z >= s.minZ - 0.6 && p.z <= s.maxZ + 0.6;
  }

  _hasLineOfSight(from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const dist = Math.hypot(dx, dy, dz);
    const steps = Math.max(4, Math.floor(dist / 1.4));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = from.x + dx * t;
      const sy = from.y + dy * t;
      const sz = from.z + dz * t;
      for (const c of this.map.colliders) {
        if (!c.isWall) continue;
        if (sx > c.minX && sx < c.maxX && sy > c.minY && sy < c.maxY && sz > c.minZ && sz < c.maxZ) {
          return false;
        }
      }
    }
    return true;
  }

  _updateEyeColor() {
    if (this.state === 'chase') {
      this.eyeMat.color.setHex(0xff2e24);
      this.eyeLight.color.setHex(0xff2e24);
      this.eyeLight.intensity = 7.5;
    } else if (this.state === 'investigate') {
      this.eyeMat.color.setHex(0xffa638);
      this.eyeLight.color.setHex(0xff9924);
      this.eyeLight.intensity = 4.6;
    } else {
      this.eyeMat.color.setHex(0xe8d9b8);
      this.eyeLight.color.setHex(0xd99e66);
      this.eyeLight.intensity = 3.0;
    }
  }

  update(dt, elapsed, playerPos, playerNoise, playerSafe, playerHeight) {
    const cfg = DIFF_CONFIG[this.difficulty];
    const distToPlayer = Math.hypot(playerPos.x - this.pos.x, playerPos.z - this.pos.z);

    // Line-of-sight & hearing checks (never aggro into Safe Stump!)
    const monsterEye = new THREE.Vector3(this.pos.x, 2.2, this.pos.z);
    const targetEye = new THREE.Vector3(playerPos.x, playerPos.y, playerPos.z);
    const canSee =
      !playerSafe &&
      distToPlayer < cfg.visionDist &&
      playerHeight < 5.6 &&
      this._hasLineOfSight(monsterEye, targetEye);

    const heard =
      !playerSafe &&
      distToPlayer < playerNoise * cfg.hearingMult;

    const prevState = this.state;

    if (canSee) {
      this.state = 'chase';
      this.target.set(playerPos.x, 0, playerPos.z);
      this.loseSightTimer = 3.6;
    } else if (this.state === 'chase') {
      if (playerSafe) {
        // Snarl outside safe line for a moment, then retreat
        this.state = 'retreat';
        this.stateTimer = 4.0;
        this._pickNextWaypoint(playerPos);
      } else {
        this.loseSightTimer -= dt;
        if (this.loseSightTimer <= 0) {
          this.state = 'investigate';
          this.stateTimer = 3.5;
        }
      }
    } else if (heard) {
      this.state = 'investigate';
      this.target.set(playerPos.x, 0, playerPos.z);
      this.stateTimer = 4.5;
    } else if (this.state === 'investigate' || this.state === 'retreat') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0 || Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z) < 2.2) {
        this.state = 'patrol';
        this._pickNextWaypoint(playerPos);
      }
    } else {
      // Patrol loop
      if (Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z) < 2.4) {
        this._pickNextWaypoint(playerPos);
      }
    }

    if (prevState !== this.state) {
      this._updateEyeColor();
      if (this.state === 'chase') this.audio.playMonsterSpot();
    }

    // Distant eerie call on patrol
    this.callTimer -= dt;
    if (this.callTimer <= 0) {
      this.callTimer = 9 + Math.random() * 11;
      if (this.state !== 'chase') this.audio.playMonsterPatrolCall(distToPlayer);
    }

    // Movement steering
    let speed = cfg.patrolSpeed;
    if (this.state === 'chase') speed = cfg.chaseSpeed;
    else if (this.state === 'investigate') speed = cfg.patrolSpeed * 1.18;
    else if (this.state === 'retreat') speed = cfg.patrolSpeed * 1.25;

    const toTx = this.target.x - this.pos.x;
    const toTz = this.target.z - this.pos.z;
    const dT = Math.hypot(toTx, toTz) || 0.001;
    let vx = (toTx / dT) * speed;
    let vz = (toTz / dT) * speed;

    // Gentle wall avoidance / slide
    const nextX = this.pos.x + vx * dt;
    const nextZ = this.pos.z + vz * dt;
    const r = 0.75;

    let blockedX = false;
    let blockedZ = false;
    for (const c of this.map.colliders) {
      if (!c.isWall || c.maxY < 1.2) continue;
      if (nextX + r > c.minX && nextX - r < c.maxX && this.pos.z + r > c.minZ && this.pos.z - r < c.maxZ && c.minY < 2.2) {
        blockedX = true;
      }
      if (this.pos.x + r > c.minX && this.pos.x - r < c.maxX && nextZ + r > c.minZ && nextZ - r < c.maxZ && c.minY < 2.2) {
        blockedZ = true;
      }
    }

    if (blockedX) vx = 0;
    if (blockedZ) vz = 0;

    // Hard stop at Safe Hub line so the monster NEVER enters Spawn!
    const candPos = { x: this.pos.x + vx * dt, z: this.pos.z + vz * dt };
    if (this._inSafeZone(candPos)) {
      vx = 0;
      vz = Math.min(0, vz);
    }

    // If stuck against an obstacle while patrolling, hop to a new waypoint
    if (Math.hypot(vx, vz) < 0.4 && this.state === 'patrol') {
      this._pickNextWaypoint(playerPos);
    }

    this.pos.x += vx * dt;
    this.pos.z += vz * dt;

    // Smooth yaw toward travel or player when snarling at safe line
    const lookX = Math.hypot(vx, vz) > 0.3 ? vx : playerPos.x - this.pos.x;
    const lookZ = Math.hypot(vx, vz) > 0.3 ? vz : playerPos.z - this.pos.z;
    const desiredYaw = Math.atan2(lookX, lookZ);
    let dyaw = desiredYaw - this.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    this.yaw += dyaw * Math.min(1, dt * 6.5);

    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.group.rotation.y = this.yaw;

    // Terrifying knuckle-gallop animation synced with thumping footsteps
    const moveMag = Math.hypot(vx, vz);
    const gaitSpeed = this.state === 'chase' ? 11.5 : 6.4;
    this.gaitPhase += dt * gaitSpeed * (moveMag > 0.25 ? 1 : 0.2);

    const swing = Math.sin(this.gaitPhase) * (this.state === 'chase' ? 0.92 : 0.52);
    this.leftArm.rotation.x = swing - 0.15;
    this.rightArm.rotation.x = -swing - 0.15;
    this.leftLeg.rotation.x = -swing * 0.6;
    this.rightLeg.rotation.x = swing * 0.6;
    this.body.position.y = 1.65 + Math.abs(Math.sin(this.gaitPhase)) * (this.state === 'chase' ? 0.24 : 0.1);
    // Creepy twitchy head tilt
    this.head.rotation.z = Math.sin(elapsed * 2.1) * 0.16 + (this.state === 'chase' ? Math.sin(elapsed * 18) * 0.08 : 0);

    // Footstep audio pulses
    if (moveMag > 0.5) {
      this.stepAccum += dt * (this.state === 'chase' ? 3.1 : 1.7);
      if (this.stepAccum >= 1) {
        this.stepAccum = 0;
        this.audio.playMonsterStep(distToPlayer);
      }
    }

    // Threat level (0..1) drives heartbeat audio & red pulse vignette
    let threat = 0;
    if (!playerSafe) {
      if (this.state === 'chase') threat = Math.max(0.55, 1 - distToPlayer / 26);
      else threat = Math.max(0, 1 - distToPlayer / 19) * 0.72;
    }

    // Catch check (respects vertical jukes & safe hub!)
    const verticalGap = Math.abs(playerPos.y - (this.pos.y + 1.5));
    const caught = !playerSafe && distToPlayer < cfg.catchDist && verticalGap < 2.25;

    return { dist: distToPlayer, threat, caught, state: this.state };
  }

  _pickNextWaypoint(playerPos) {
    const wps = this.map.wayPoints;
    // Slight bias to keep horror tension active without cheap teleporting
    let best = (this.waypointIdx + 1 + Math.floor(Math.random() * 4)) % wps.length;
    if (Math.random() < 0.28) {
      // Pick one somewhat close to player's general region
      let bestScore = Infinity;
      for (let i = 0; i < wps.length; i++) {
        const d = wps[i].distanceTo(playerPos);
        const score = Math.abs(d - 16) + Math.random() * 8;
        if (score < bestScore) {
          bestScore = score;
          best = i;
        }
      }
    }
    this.waypointIdx = best;
    this.target.copy(wps[best]);
  }
}
