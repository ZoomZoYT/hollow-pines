import * as THREE from 'three';

export function buildHollowPinesMap(textures) {
  const group = new THREE.Group();
  const colliders = []; // { minX,maxX,minY,maxY,minZ,maxZ, surface, climbable, isWall, slope? }
  const lanterns = [];
  const beacons = [];
  const fuses = [];

  // Shared materials (low draw calls, great WebXR performance)
  const mats = {
    ground: new THREE.MeshStandardMaterial({ map: textures.ground, roughness: 0.96, metalness: 0.02 }),
    bark: new THREE.MeshStandardMaterial({ map: textures.bark, roughness: 0.95 }),
    wood: new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.88 }),
    woodDark: new THREE.MeshStandardMaterial({ map: textures.wood, color: 0x9b8979, roughness: 0.92 }),
    pinch: new THREE.MeshStandardMaterial({ map: textures.pinchWood, roughness: 0.82 }),
    rock: new THREE.MeshStandardMaterial({ map: textures.rock, roughness: 0.96 }),
    rockDark: new THREE.MeshStandardMaterial({ map: textures.rock, color: 0x7a8086, roughness: 0.98 }),
    metal: new THREE.MeshStandardMaterial({ map: textures.metal, roughness: 0.62, metalness: 0.45 }),
    hazard: new THREE.MeshStandardMaterial({ map: textures.hazard, roughness: 0.72 }),
    leaves: new THREE.MeshStandardMaterial({ color: 0x18261f, roughness: 0.95, flatShading: true }),
    leavesAlt: new THREE.MeshStandardMaterial({ color: 0x203125, roughness: 0.95, flatShading: true }),
    crystal: new THREE.MeshStandardMaterial({
      color: 0x5be0e8,
      emissive: 0x25a9b8,
      emissiveIntensity: 1.45,
      roughness: 0.25,
      metalness: 0.15,
      flatShading: true,
    }),
    safeLine: new THREE.MeshStandardMaterial({
      color: 0x52d488,
      emissive: 0x258a4f,
      emissiveIntensity: 1.2,
      roughness: 0.4,
    }),
    rope: new THREE.MeshStandardMaterial({ color: 0x6f583d, roughness: 0.95 }),
  };

  function addBox(x, y, z, w, h, d, mat, opts = {}) {
    const {
      surface = 'wood',
      climbable = false,
      isWall = false,
      noCollide = false,
      castShadow = false,
      receiveShadow = true,
      rotY = 0,
    } = opts;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    group.add(mesh);

    if (!noCollide && rotY === 0) {
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y - h / 2,
        maxY: y + h / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        surface,
        climbable,
        isWall,
      });
    }
    return mesh;
  }

  // Axis-aligned ramp going from (zStart, yStart) to (zEnd, yEnd) along Z or X
  function addRampZ(cx, width, zStart, yStart, zEnd, yEnd, thickness = 0.28, mat = mats.wood, surface = 'wood') {
    const dz = zEnd - zStart;
    const dy = yEnd - yStart;
    const len = Math.hypot(dz, dy);
    const angle = Math.atan2(dy, dz);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, thickness, len), mat);
    mesh.position.set(cx, (yStart + yEnd) / 2 - thickness * 0.45, (zStart + zEnd) / 2);
    mesh.rotation.x = -angle;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    const minZ = Math.min(zStart, zEnd);
    const maxZ = Math.max(zStart, zEnd);
    colliders.push({
      minX: cx - width / 2,
      maxX: cx + width / 2,
      minY: Math.min(yStart, yEnd) - thickness,
      maxY: Math.max(yStart, yEnd) + 0.1,
      minZ,
      maxZ,
      surface,
      climbable: false,
      isWall: false,
      slope: { axis: 'z', start: zStart, end: zEnd, yStart, yEnd },
    });
    return mesh;
  }

  function addRampX(cz, depth, xStart, yStart, xEnd, yEnd, thickness = 0.28, mat = mats.wood, surface = 'wood') {
    const dx = xEnd - xStart;
    const dy = yEnd - yStart;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, thickness, depth), mat);
    mesh.position.set((xStart + xEnd) / 2, (yStart + yEnd) / 2 - thickness * 0.45, cz);
    mesh.rotation.z = angle;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    colliders.push({
      minX: Math.min(xStart, xEnd),
      maxX: Math.max(xStart, xEnd),
      minY: Math.min(yStart, yEnd) - thickness,
      maxY: Math.max(yStart, yEnd) + 0.1,
      minZ: cz - depth / 2,
      maxZ: cz + depth / 2,
      surface,
      climbable: false,
      isWall: false,
      slope: { axis: 'x', start: xStart, end: xEnd, yStart, yEnd },
    });
    return mesh;
  }

  const glowAmberTex = textures.createGlowTexture('rgba(255, 190, 95, 0.95)');
  const glowCyanTex = textures.createGlowTexture('rgba(90, 232, 240, 0.95)');
  const glowRedTex = textures.createGlowTexture('rgba(255, 76, 62, 0.95)');

  function addLantern(x, y, z, color = 0xffb252, intensity = 6.5, distance = 16, flicker = true) {
    const holder = new THREE.Group();
    holder.position.set(x, y, z);
    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.34, 0.26),
      new THREE.MeshBasicMaterial({ color })
    );
    holder.add(bulb);

    const spriteMat = new THREE.SpriteMaterial({
      map: color === 0x5be0e8 ? glowCyanTex : color === 0xff4c3e ? glowRedTex : glowAmberTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.scale.set(2.3, 2.3, 1);
    holder.add(sprite);

    const light = new THREE.PointLight(color, intensity, distance, 1.8);
    holder.add(light);

    group.add(holder);
    lanterns.push({
      light,
      sprite,
      baseIntensity: intensity,
      phase: Math.random() * Math.PI * 2,
      flicker,
    });
    return holder;
  }

  function addSign(x, y, z, rotY, text, sub, accent = '#f0c46c') {
    const tex = textures.createSignTexture(text, sub, accent);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(1.85, 0.85, 0.12),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 })
    );
    sign.position.set(x, y, z);
    sign.rotation.y = rotY;
    group.add(sign);
    return sign;
  }

  function addPineTree(x, z, height = 14, radius = 0.55, addCollider = true) {
    const tGroup = new THREE.Group();
    tGroup.position.set(x, 0, z);
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.62, radius * 1.15, height * 0.58, 7),
      mats.bark
    );
    trunk.position.y = height * 0.29;
    trunk.castShadow = false;
    trunk.receiveShadow = true;
    tGroup.add(trunk);

    const tiers = 3;
    for (let i = 0; i < tiers; i++) {
      const coneR = (3.4 - i * 0.85) * (height / 14);
      const coneH = (5.2 - i * 0.7) * (height / 14);
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(coneR, coneH, 7),
        i % 2 === 0 ? mats.leaves : mats.leavesAlt
      );
      cone.position.y = height * 0.44 + i * (height * 0.22);
      cone.rotation.y = i * 0.7 + x * 0.2;
      tGroup.add(cone);
    }
    group.add(tGroup);

    if (addCollider) {
      colliders.push({
        minX: x - radius * 0.9,
        maxX: x + radius * 0.9,
        minY: 0,
        maxY: height * 0.55,
        minZ: z - radius * 0.9,
        maxZ: z + radius * 0.9,
        surface: 'wood',
        climbable: true,
        isWall: true,
      });
    }
  }

  function addBoulder(x, y, z, w, h, d, climbable = true) {
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), mats.rockDark);
    mesh.scale.set(w * 0.58, h * 0.58, d * 0.58);
    mesh.position.set(x, y + h * 0.4, z);
    mesh.rotation.set(x * 0.13, z * 0.21, 0.1);
    mesh.receiveShadow = true;
    group.add(mesh);

    colliders.push({
      minX: x - w * 0.48,
      maxX: x + w * 0.48,
      minY: y,
      maxY: y + h * 0.86,
      minZ: z - d * 0.48,
      maxZ: z + d * 0.48,
      surface: 'stone',
      climbable,
      isWall: h > 1.8,
    });
  }

  function addCrystalCluster(x, y, z, scale = 1, lightUp = false) {
    const cGroup = new THREE.Group();
    cGroup.position.set(x, y, z);
    const specs = [
      [0, 0.65, 0, 0.18, 1.4, 0.08, 0.05],
      [0.24, 0.42, 0.12, 0.13, 0.95, 0.35, -0.32],
      [-0.22, 0.36, -0.1, 0.14, 0.85, -0.3, 0.28],
    ];
    specs.forEach(([sx, sy, sz, r, h, rx, rz]) => {
      const m = new THREE.Mesh(new THREE.ConeGeometry(r * scale, h * scale, 5), mats.crystal);
      m.position.set(sx * scale, sy * scale, sz * scale);
      m.rotation.set(rx, Math.random() * Math.PI, rz);
      cGroup.add(m);
    });
    group.add(cGroup);
    if (lightUp) {
      addLantern(x, y + 1.15 * scale, z, 0x5be0e8, 5.2, 13, false);
    }
  }

  // ------------------------------------------------------------------
  // 1. VALLEY FLOOR & CANYON BOUNDARY
  // ------------------------------------------------------------------
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), mats.ground);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Invisible outer cliff boundary colliders paired with tall canyon walls
  addBox(0, 5.5, -36.5, 76, 11, 5, mats.rockDark, { surface: 'stone', isWall: true, climbable: false });
  addBox(0, 5.5, 34.5, 76, 11, 5, mats.rockDark, { surface: 'stone', isWall: true, climbable: false });
  addBox(-35.5, 5.5, 0, 5, 11, 74, mats.rockDark, { surface: 'stone', isWall: true, climbable: false });
  addBox(35.5, 5.5, 0, 5, 11, 74, mats.rockDark, { surface: 'stone', isWall: true, climbable: false });

  // ------------------------------------------------------------------
  // 2. SAFE HUB STUMP ("HOLLOW STUMP SPAWN", South ridge facing North)
  // ------------------------------------------------------------------
  const safeZone = { minX: -7.2, maxX: 7.2, minY: 0, maxY: 9, minZ: 18.8, maxZ: 31.8 };

  // Raised wooden stump deck
  addBox(0, 0.8, 25.4, 13.6, 1.6, 12.2, mats.wood, { surface: 'wood' });

  // Wide launch ramp sloping straight into the clearing!
  addRampZ(0, 5.2, 19.3, 1.6, 13.6, 0.0, 0.3, mats.wood, 'wood');
  // Side wooden handrails
  addBox(-2.85, 1.7, 16.5, 0.22, 0.8, 5.8, mats.bark, { noCollide: true });
  addBox(2.85, 1.7, 16.5, 0.22, 0.8, 5.8, mats.bark, { noCollide: true });

  // Safe zone glowing threshold line
  addBox(0, 1.64, 19.4, 13.2, 0.08, 0.26, mats.safeLine, { noCollide: true });

  // Giant hollow stump side walls + roof canopy overhead
  addBox(-6.6, 4.2, 25.4, 0.9, 5.4, 11.8, mats.bark, { surface: 'wood', isWall: true, climbable: true });
  addBox(6.6, 4.2, 25.4, 0.9, 5.4, 11.8, mats.bark, { surface: 'wood', isWall: true, climbable: true });
  addBox(0, 4.2, 31.2, 14.0, 5.4, 0.9, mats.bark, { surface: 'wood', isWall: true, climbable: true });
  // Roof beams leaving a dramatic skylight view forward
  addBox(0, 6.85, 25.6, 14.2, 0.65, 11.8, mats.bark, { surface: 'wood', noCollide: true });
  // Front corner pillars framing the valley view
  addBox(-5.6, 4.2, 19.6, 1.1, 5.4, 1.1, mats.bark, { surface: 'wood', isWall: true, climbable: true });
  addBox(5.6, 4.2, 19.6, 1.1, 5.4, 1.1, mats.bark, { surface: 'wood', isWall: true, climbable: true });
  addSign(0, 6.05, 19.05, 0, 'SAFE STUMP', 'MONSTER CANNOT ENTER', '#66e095');

  // Cozy warm hub lanterns
  addLantern(-4.2, 5.1, 20.5, 0xffc06a, 8.5, 18, false);
  addLantern(4.2, 5.1, 20.5, 0xffc06a, 8.5, 18, false);
  addLantern(0, 5.4, 27.6, 0xffa84c, 7.0, 16, false);

  // Iconic Interactive Gorilla Tag Spawn Computer (Color + Turn Mode!)
  const COLOR_OPTIONS = [
    { name: 'CHARCOAL', hex: '#2c3038' },
    { name: 'CRIMSON', hex: '#8c2d2d' },
    { name: 'MOSS', hex: '#3a6b48' },
    { name: 'GHOST', hex: '#c9ccd1' },
    { name: 'AMBER', hex: '#c47e2b' },
    { name: 'COBALT', hex: '#2e5678' },
  ];

  const compGroup = new THREE.Group();
  compGroup.position.set(-3.85, 1.6, 22.8);
  compGroup.rotation.y = 0.62; // Angled right toward player at spawn!

  // Wooden pedestal desk
  const deskMesh = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.96, 0.95), mats.woodDark);
  deskMesh.position.set(0, 0.48, 0);
  compGroup.add(deskMesh);

  // Desk collision box in world space (rough bounding box so player bumps desk cleanly)
  colliders.push({
    minX: -4.9,
    maxX: -2.85,
    minY: 1.6,
    maxY: 2.58,
    minZ: 21.85,
    maxZ: 23.75,
    surface: 'wood',
    climbable: false,
    isWall: true,
  });

  // CRT Monitor casing
  const monCase = new THREE.Mesh(
    new THREE.BoxGeometry(1.92, 1.18, 0.56),
    new THREE.MeshStandardMaterial({ color: 0x26292c, roughness: 0.62, metalness: 0.25 })
  );
  monCase.position.set(0, 1.56, -0.14);
  compGroup.add(monCase);

  // Dynamic CanvasTexture screen
  const screenCanvas = document.createElement('canvas');
  screenCanvas.width = 512;
  screenCanvas.height = 320;
  const screenCtx = screenCanvas.getContext('2d');
  const screenTex = new THREE.CanvasTexture(screenCanvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;

  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.68, 0.98),
    new THREE.MeshBasicMaterial({ map: screenTex })
  );
  screenMesh.position.set(0, 1.56, 0.15);
  compGroup.add(screenMesh);

  // Slanted keyboard bezel for physical VR hand-boop buttons!
  const kbGroup = new THREE.Group();
  kbGroup.position.set(0, 1.03, 0.24);
  kbGroup.rotation.x = 0.42;
  compGroup.add(kbGroup);

  const kbPlate = new THREE.Mesh(
    new THREE.BoxGeometry(1.94, 0.08, 0.62),
    new THREE.MeshStandardMaterial({ color: 0x1d2023, roughness: 0.7 })
  );
  kbGroup.add(kbPlate);

  function makeKeyCapTex(text, bg = '#2b3236', fg = '#efe9dc') {
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 72;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 160, 72);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, 154, 66);
    ctx.fillStyle = fg;
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 80, 38);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  const computerButtons = [];

  // Row 1: Turn Mode Buttons (SMOOTH | SNAP | NONE)
  const turnModes = [
    { value: 'smooth', label: 'SMOOTH' },
    { value: 'snap', label: 'SNAP' },
    { value: 'none', label: 'NONE' },
  ];
  turnModes.forEach((tm, idx) => {
    const bx = (idx - 1) * 0.58;
    const mat = new THREE.MeshStandardMaterial({
      map: makeKeyCapTex(tm.label),
      roughness: 0.45,
      emissive: 0x000000,
      emissiveIntensity: 0.0,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.09, 0.21), mat);
    mesh.position.set(bx, 0.08, -0.14);
    mesh.userData.computerBtn = true;
    kbGroup.add(mesh);

    const btn = {
      id: `turn_${tm.value}`,
      kind: 'turn',
      value: tm.value,
      label: tm.label,
      mesh,
      baseY: 0.08,
      pressAnim: 0,
      activeMat: mat,
    };
    mesh.userData.btnObj = btn;
    computerButtons.push(btn);
  });

  // Row 2: 6 Glowing Fur Color Keys
  COLOR_OPTIONS.forEach((opt, idx) => {
    const bx = (idx - 2.5) * 0.29;
    const colObj = new THREE.Color(opt.hex);
    const mat = new THREE.MeshStandardMaterial({
      color: colObj,
      roughness: 0.35,
      emissive: colObj.clone().multiplyScalar(0.18),
      emissiveIntensity: 0.5,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.095, 0.21), mat);
    mesh.position.set(bx, 0.08, 0.14);
    mesh.userData.computerBtn = true;
    kbGroup.add(mesh);

    // Tiny rim highlight shown only when active
    const ring = new THREE.Mesh(
      new THREE.BoxGeometry(0.265, 0.04, 0.245),
      new THREE.MeshBasicMaterial({ color: 0xffc864 })
    );
    ring.position.set(bx, 0.045, 0.14);
    ring.visible = idx === 0;
    kbGroup.add(ring);

    const btn = {
      id: `color_${opt.name.toLowerCase()}`,
      kind: 'color',
      value: opt.hex,
      label: opt.name,
      mesh,
      ring,
      baseY: 0.08,
      pressAnim: 0,
    };
    mesh.userData.btnObj = btn;
    computerButtons.push(btn);
  });

  // Subtle green/amber glow from CRT onto nearby deck
  const compGlow = new THREE.PointLight(0xe6a84c, 3.2, 6.5, 1.8);
  compGlow.position.set(0, 1.55, 0.72);
  compGroup.add(compGlow);

  group.add(compGroup);

  const computerState = {
    turnMode: 'smooth',
    furColor: '#2c3038',
    fuses: 0,
  };

  function refreshComputer(next = {}) {
    if (next.turnMode) computerState.turnMode = next.turnMode;
    if (next.furColor) computerState.furColor = next.furColor;
    if (typeof next.fuses === 'number') computerState.fuses = next.fuses;

    const colorMeta = COLOR_OPTIONS.find((c) => c.hex.toLowerCase() === computerState.furColor.toLowerCase()) || COLOR_OPTIONS[0];

    // Draw crisp CRT display
    screenCtx.fillStyle = '#081210';
    screenCtx.fillRect(0, 0, 512, 320);
    screenCtx.fillStyle = 'rgba(0,0,0,0.28)';
    for (let y = 0; y < 320; y += 4) screenCtx.fillRect(0, y, 512, 2);

    screenCtx.strokeStyle = '#e8a848';
    screenCtx.lineWidth = 5;
    screenCtx.strokeRect(12, 12, 488, 296);

    screenCtx.fillStyle = '#f0b858';
    screenCtx.font = 'bold 26px monospace';
    screenCtx.fillText('HOLLOW PINES // COMPUTER', 28, 52);

    screenCtx.fillStyle = '#89a399';
    screenCtx.font = '18px monospace';
    screenCtx.fillText('─────────────────────────────────', 26, 76);

    screenCtx.fillStyle = '#e8f1eb';
    screenCtx.font = 'bold 24px monospace';
    screenCtx.fillText('TURN MODE :', 30, 118);
    screenCtx.fillStyle = '#62e093';
    screenCtx.fillText(computerState.turnMode.toUpperCase(), 216, 118);

    screenCtx.fillStyle = '#e8f1eb';
    screenCtx.fillText('FUR COLOR :', 30, 162);
    screenCtx.fillStyle = colorMeta.hex;
    screenCtx.fillRect(216, 138, 32, 30);
    screenCtx.strokeStyle = '#ffffff';
    screenCtx.lineWidth = 2;
    screenCtx.strokeRect(216, 138, 32, 30);
    screenCtx.fillStyle = '#efe9dc';
    screenCtx.fillText(colorMeta.name, 260, 162);

    screenCtx.fillStyle = '#a8c2ba';
    screenCtx.font = '20px monospace';
    screenCtx.fillText('MOVEMENT  : HANDS ONLY (NO STICK)', 30, 210);
    screenCtx.fillText(`FUSES     : ${computerState.fuses} / 5`, 30, 244);

    screenCtx.fillStyle = '#f0b858';
    screenCtx.font = 'bold 19px monospace';
    screenCtx.fillText('TAP KEYS BELOW WITH YOUR HAND', 30, 286);

    screenTex.needsUpdate = true;

    // Update 3D keycap active glow states
    for (const btn of computerButtons) {
      if (btn.kind === 'turn') {
        const active = btn.value === computerState.turnMode;
        btn.mesh.material.emissive.setHex(active ? 0x267a44 : 0x000000);
        btn.mesh.material.emissiveIntensity = active ? 0.95 : 0;
        btn.baseY = active ? 0.095 : 0.075;
      } else if (btn.kind === 'color') {
        const active = btn.value.toLowerCase() === computerState.furColor.toLowerCase();
        if (btn.ring) btn.ring.visible = active;
        btn.baseY = active ? 0.098 : 0.075;
      }
    }
  }

  refreshComputer();

  const computer = {
    group: compGroup,
    buttons: computerButtons,
    refresh: refreshComputer,
    press(btn) {
      btn.pressAnim = 1.0;
    },
    update(dt) {
      for (const btn of computerButtons) {
        if (btn.pressAnim > 0) btn.pressAnim = Math.max(0, btn.pressAnim - dt * 5.2);
        btn.mesh.position.y = btn.baseY - btn.pressAnim * 0.048;
      }
    },
  };

  // Safe Hub Fuse Return Generator + Escape Gate
  const escapeGateGroup = new THREE.Group();
  addBox(4.7, 3.1, 25.0, 0.85, 3.0, 2.6, mats.metal, { surface: 'metal', isWall: true });
  const gateBars = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 2.55, 2.0),
    new THREE.MeshStandardMaterial({ color: 0x32373b, roughness: 0.45, metalness: 0.8 })
  );
  gateBars.position.set(4.22, 2.9, 25.0);
  escapeGateGroup.add(gateBars);
  const gateStatusMat = new THREE.MeshBasicMaterial({ color: 0xd94136 });
  const gateLamp = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), gateStatusMat);
  gateLamp.position.set(4.1, 4.45, 25.0);
  escapeGateGroup.add(gateLamp);
  const gateLight = new THREE.PointLight(0xd94136, 4.5, 10, 1.8);
  gateLight.position.set(3.4, 4.2, 25.0);
  escapeGateGroup.add(gateLight);
  group.add(escapeGateGroup);

  addSign(4.05, 4.95, 25.0, -Math.PI / 2, 'ESCAPE GATE', 'NEEDS 5 FUSES', '#ff7066');

  const escapeGate = {
    pos: new THREE.Vector3(3.4, 2.6, 25.0),
    unlocked: false,
    bars: gateBars,
    lampMat: gateStatusMat,
    light: gateLight,
    unlock() {
      this.unlocked = true;
      this.lampMat.color.setHex(0x52e088);
      this.light.color.setHex(0x52e088);
      this.light.intensity = 10;
      this.bars.position.y = 5.4;
    },
    reset() {
      this.unlocked = false;
      this.lampMat.color.setHex(0xd94136);
      this.light.color.setHex(0xd94136);
      this.light.intensity = 4.5;
      this.bars.position.y = 2.9;
    },
  };

  // ------------------------------------------------------------------
  // 3. CENTRAL CLEARING & LEADING LINES
  // ------------------------------------------------------------------
  // 4-way Wooden Wayfinding Post right down the ramp
  addBox(0, 1.5, 9.6, 0.32, 3.0, 0.32, mats.bark, { surface: 'wood', isWall: true });
  addSign(-0.95, 2.45, 9.6, 0.25, '← CABIN', 'WEST', '#e6b877');
  addSign(0.95, 2.2, 9.6, -0.25, 'TOWER →', 'EAST', '#f06e63');
  addSign(0, 2.85, 9.38, 0, '↑ GEN / MINES', 'NORTH', '#5be0e8');

  // Giant Hollow Fallen Log Centerpiece (run OVER or sprint THROUGH!)
  addBox(-2.2, 1.25, 0.2, 1.1, 2.5, 3.6, mats.bark, { surface: 'wood', isWall: true, climbable: true });
  addBox(2.2, 1.25, 0.2, 1.1, 2.5, 3.6, mats.bark, { surface: 'wood', isWall: true, climbable: true });
  addBox(0, 2.85, 0.2, 5.8, 0.85, 3.9, mats.bark, { surface: 'wood', climbable: true });
  addLantern(0, 2.15, 0.2, 0xffb252, 5.2, 13, true);
  // Stepping log ramps onto the giant log top
  addBoulder(-4.6, 0, 0.4, 2.4, 1.6, 2.4, true);
  addBoulder(4.7, 0, 0.4, 2.4, 1.6, 2.4, true);

  // Campfire ring south-west of center (memorable visual & Fuse #1 spot)
  const firePit = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.35, 0.38, 10),
    mats.rockDark
  );
  firePit.position.set(-7.5, 0.19, 8.8);
  group.add(firePit);
  const ember = new THREE.Mesh(
    new THREE.ConeGeometry(0.55, 0.85, 6),
    new THREE.MeshBasicMaterial({ color: 0xff8c2b })
  );
  ember.position.set(-7.5, 0.55, 8.8);
  group.add(ember);
  addLantern(-7.5, 1.25, 8.8, 0xff8a30, 8.0, 15, true);

  // Decorative parkour boulders & mossy stumps across the clearing
  addBoulder(8.2, 0, 7.2, 2.8, 1.9, 2.6, true);
  addBoulder(9.6, 0, 3.2, 2.2, 2.8, 2.2, true);
  addBoulder(-9.2, 0, -4.4, 2.6, 1.7, 2.8, true);
  addBoulder(7.4, 0, -8.5, 3.0, 2.2, 2.6, true);

  // Guiding string-lantern poles radiating toward each landmark
  const lanternPosts = [
    [-6.2, 13.5], [6.2, 13.5],
    [-11.8, 2.8], [12.0, 2.8],
    [-5.8, -11.5], [5.8, -11.5],
    [13.8, -10.5], [-13.2, -11.8],
  ];
  lanternPosts.forEach(([px, pz], idx) => {
    addBox(px, 1.85, pz, 0.24, 3.7, 0.24, mats.bark, { surface: 'wood', isWall: true });
    const color = idx === 6 || idx === 7 ? 0x5be0e8 : 0xffad4f;
    addLantern(px, 3.65, pz, color, 5.4, 15, idx % 2 === 0);
  });

  // ------------------------------------------------------------------
  // 4. GENERATOR SHED (North, x: 0, z: -21.5)
  // ------------------------------------------------------------------
  // Front wall with wide center doorway (x: -2.0..2.0)
  addBox(-3.5, 2.2, -18.0, 3.0, 4.4, 0.5, mats.metal, { surface: 'metal', isWall: true, climbable: true });
  addBox(3.5, 2.2, -18.0, 3.0, 4.4, 0.5, mats.metal, { surface: 'metal', isWall: true, climbable: true });
  addBox(0, 3.85, -18.0, 4.0, 1.1, 0.5, mats.metal, { surface: 'metal', isWall: true });
  // Back wall with escape exit doorway (x: -1.8..1.8) -> leads straight to mine shortcut!
  addBox(-3.4, 2.2, -25.0, 3.2, 4.4, 0.5, mats.metal, { surface: 'metal', isWall: true, climbable: true });
  addBox(3.4, 2.2, -25.0, 3.2, 4.4, 0.5, mats.metal, { surface: 'metal', isWall: true, climbable: true });
  addBox(0, 3.85, -25.0, 3.6, 1.1, 0.5, mats.metal, { surface: 'metal', isWall: true });
  // Side walls
  addBox(-4.8, 2.2, -21.5, 0.5, 4.4, 7.2, mats.metal, { surface: 'metal', isWall: true, climbable: true });
  addBox(4.8, 2.2, -21.5, 0.5, 4.4, 7.2, mats.metal, { surface: 'metal', isWall: true, climbable: true });
  // Roof
  addBox(0, 4.55, -21.5, 10.6, 0.45, 7.9, mats.metal, { surface: 'metal' });
  // Hazard band + sign
  addBox(0, 3.35, -17.7, 4.2, 0.28, 0.12, mats.hazard, { noCollide: true });
  addSign(0, 4.15, -17.65, 0, 'GENERATOR', 'NORTH SHED', '#ffb84f');
  // Interior generator machinery block
  addBox(-2.9, 1.15, -21.5, 2.2, 2.3, 3.2, mats.metal, { surface: 'metal', isWall: true });
  addLantern(1.2, 3.65, -21.5, 0xffaa44, 8.2, 16, true);
  // Pinch-climb chute on West side up to shed roof
  addBox(-6.6, 2.4, -21.5, 0.42, 4.8, 3.4, mats.pinch, { surface: 'wood', isWall: true, climbable: true });

  // Rotating amber emergency beacon on Generator roof
  const genBeaconGroup = new THREE.Group();
  genBeaconGroup.position.set(0, 5.2, -19.0);
  const genLamp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.34, 0.46, 8),
    new THREE.MeshBasicMaterial({ color: 0xffa833 })
  );
  genBeaconGroup.add(genLamp);
  const genSpot = new THREE.PointLight(0xffa42e, 11, 22, 1.6);
  genSpot.position.set(0, 0.5, 0);
  genBeaconGroup.add(genSpot);
  group.add(genBeaconGroup);
  beacons.push({ light: genSpot, type: 'pulse', base: 11, speed: 3.4, phase: 0 });

  // ------------------------------------------------------------------
  // 5. ABANDONED CABIN (West, x: -21, z: -2)
  // ------------------------------------------------------------------
  // Cabin raised floor & East porch
  addBox(-21.0, 0.18, -2.0, 9.6, 0.36, 8.4, mats.wood, { surface: 'wood' });
  addBox(-15.0, 0.14, -2.0, 2.6, 0.28, 8.4, mats.woodDark, { surface: 'wood' });
  // Ramp up to porch
  addRampX(-2.0, 3.4, -12.1, 0.0, -13.7, 0.28, 0.22, mats.woodDark, 'wood');
  // Porch roof pillars
  addBox(-14.0, 2.15, -5.8, 0.32, 3.9, 0.32, mats.bark, { surface: 'wood', isWall: true });
  addBox(-14.0, 2.15, 1.8, 0.32, 3.9, 0.32, mats.bark, { surface: 'wood', isWall: true });
  // East front wall with wide doorway (z: -3.6..-0.4)
  addBox(-16.2, 2.25, -5.0, 0.42, 4.1, 2.6, mats.wood, { surface: 'wood', isWall: true, climbable: true });
  addBox(-16.2, 2.25, 1.0, 0.42, 4.1, 2.6, mats.wood, { surface: 'wood', isWall: true, climbable: true });
  addBox(-16.2, 3.85, -2.0, 0.42, 1.0, 3.6, mats.wood, { surface: 'wood', isWall: true });
  // South wall with escape doorway (x: -22.2..-19.4)
  addBox(-24.2, 2.25, 2.0, 3.6, 4.1, 0.42, mats.wood, { surface: 'wood', isWall: true, climbable: true });
  addBox(-17.8, 2.25, 2.0, 3.2, 4.1, 0.42, mats.wood, { surface: 'wood', isWall: true, climbable: true });
  addBox(-20.9, 3.85, 2.0, 3.0, 1.0, 0.42, mats.wood, { surface: 'wood', isWall: true });
  // North wall with back escape window/door (x: -22.2..-19.4)
  addBox(-24.2, 2.25, -6.0, 3.6, 4.1, 0.42, mats.wood, { surface: 'wood', isWall: true, climbable: true });
  addBox(-17.8, 2.25, -6.0, 3.2, 4.1, 0.42, mats.wood, { surface: 'wood', isWall: true, climbable: true });
  addBox(-20.9, 3.85, -6.0, 3.0, 1.0, 0.42, mats.wood, { surface: 'wood', isWall: true });
  // Solid West wall
  addBox(-25.8, 2.25, -2.0, 0.45, 4.1, 8.4, mats.wood, { surface: 'wood', isWall: true, climbable: true });
  // Cabin Roof extending over porch (walkable high ground!)
  addBox(-20.0, 4.45, -2.0, 12.6, 0.42, 9.2, mats.woodDark, { surface: 'wood' });
  // Interior furniture crates to vault over
  addBox(-23.6, 0.9, -4.2, 2.0, 1.1, 1.6, mats.woodDark, { surface: 'wood', climbable: true });
  addBox(-22.2, 0.72, 0.2, 1.6, 0.75, 1.2, mats.wood, { surface: 'wood', climbable: true });
  // Cabin pinch-climb wall on South-East side -> jump onto Cabin Roof!
  addBox(-15.5, 2.4, 4.2, 3.2, 4.8, 0.4, mats.pinch, { surface: 'wood', isWall: true, climbable: true });
  addSign(-15.85, 3.55, -2.0, Math.PI / 2, 'OLD CABIN', '3 EXITS', '#e6b877');
  addLantern(-14.6, 3.4, -2.0, 0xffb866, 7.5, 15, false);
  addLantern(-21.2, 3.5, -2.0, 0xff9a44, 6.8, 13, true);

  // ------------------------------------------------------------------
  // 6. WATCHTOWER & HIGH-GROUND CANOPY HIGHWAY (East, x: 20, z: -2)
  // ------------------------------------------------------------------
  // 4 stout tower corner legs (height 8.4m)
  const tLegs = [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]];
  tLegs.forEach(([lx, lz]) => {
    addBox(20 + lx, 4.2, -2 + lz, 0.55, 8.4, 0.55, mats.bark, { surface: 'wood', isWall: true, climbable: true });
  });
  // Mid-Deck (y = 3.8) where Fuse #4 sits
  addBox(20, 3.65, -2, 5.8, 0.34, 5.8, mats.wood, { surface: 'wood' });
  // Top Lookout Deck (y = 7.2)
  addBox(20, 7.05, -2, 6.2, 0.36, 6.2, mats.wood, { surface: 'wood' });
  // Roof cap
  addBox(20, 9.8, -2, 6.8, 0.45, 6.8, mats.woodDark, { surface: 'wood', noCollide: true });
  addBox(17.4, 8.4, -4.6, 0.35, 2.8, 0.35, mats.bark, { noCollide: true });
  addBox(22.6, 8.4, -4.6, 0.35, 2.8, 0.35, mats.bark, { noCollide: true });
  addBox(17.4, 8.4, 0.6, 0.35, 2.8, 0.35, mats.bark, { noCollide: true });
  addBox(22.6, 8.4, 0.6, 0.35, 2.8, 0.35, mats.bark, { noCollide: true });
  // Mid-deck rails (open West for bridge & South for ramp)
  addBox(22.8, 4.3, -2, 0.22, 1.0, 5.4, mats.woodDark, { noCollide: true });
  addBox(20, 4.3, -4.8, 5.4, 1.0, 0.22, mats.woodDark, { noCollide: true });

  // Way up #1: Wrap-around smooth ramp on South side (ground -> mid-deck!)
  addRampZ(20, 2.8, 8.5, 0.0, 0.85, 3.75, 0.26, mats.wood, 'wood');

  // Way up #2: Iconic Gorilla Tag PINCH-CLIMB parallel plank chute (East face -> Top Deck!)
  addBox(23.9, 3.7, -1.0, 0.35, 7.4, 2.2, mats.pinch, { surface: 'wood', isWall: true, climbable: true });
  addBox(25.65, 3.7, -1.0, 0.35, 7.4, 2.2, mats.pinch, { surface: 'wood', isWall: true, climbable: true });

  // Red Aviation Beacon on Top of Watchtower (landmark visible through thick fog!)
  const twBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xff3b30 })
  );
  twBeacon.position.set(20, 10.45, -2);
  group.add(twBeacon);
  const twGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowRedTex,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  twGlow.scale.set(5.2, 5.2, 1);
  twGlow.position.set(20, 10.45, -2);
  group.add(twGlow);
  const twLight = new THREE.PointLight(0xff3b30, 14, 26, 1.4);
  twLight.position.set(20, 10.2, -2);
  group.add(twLight);
  beacons.push({ light: twLight, sprite: twGlow, type: 'blink', base: 14, speed: 2.2, phase: 1.0 });

  addLantern(20, 6.2, -2, 0xffaa55, 6.5, 14, false);
  addSign(17.1, 4.4, -2, -Math.PI / 2, 'WATCHTOWER', 'HIGH GROUND', '#f06e63');

  // Aerial Canopy Catwalk: Watchtower Mid-Deck -> Central Treehouse -> Jump gap toward Cabin Roof!
  addBox(12.2, 3.55, -2.0, 9.8, 0.28, 2.2, mats.wood, { surface: 'wood' });
  addBox(12.2, 4.15, -3.0, 9.8, 0.14, 0.14, mats.rope, { noCollide: true });
  addBox(12.2, 4.15, -1.0, 9.8, 0.14, 0.14, mats.rope, { noCollide: true });
  // Central Treehouse Perch
  addBox(6.6, 3.55, -2.0, 3.4, 0.34, 3.6, mats.woodDark, { surface: 'wood' });
  addBox(6.6, 1.75, -2.0, 0.9, 3.5, 0.9, mats.bark, { surface: 'wood', isWall: true, climbable: true });
  // West Catwalk extending from Fallen Log over toward Cabin Roof!
  addBox(-9.0, 3.65, -2.0, 9.8, 0.28, 2.0, mats.wood, { surface: 'wood' });
  addBox(-9.0, 4.25, -2.9, 9.8, 0.14, 0.14, mats.rope, { noCollide: true });
  addBox(-9.0, 4.25, -1.1, 9.8, 0.14, 0.14, mats.rope, { noCollide: true });
  // Short plank stepping stone from Central Perch to West Catwalk
  addBox(0.5, 3.55, -2.0, 4.6, 0.28, 2.2, mats.wood, { surface: 'wood' });
  // Support pillars
  addBox(-4.2, 1.75, -2.0, 0.5, 3.5, 0.5, mats.bark, { surface: 'wood', isWall: true, climbable: true });
  addBox(-13.5, 1.75, -2.0, 0.5, 3.5, 0.5, mats.bark, { surface: 'wood', isWall: true, climbable: true });

  // ------------------------------------------------------------------
  // 7. CRYSTAL MINES LOOP (North-East ↔ Back Chamber ↔ North-West!)
  // ------------------------------------------------------------------
  const mineZone = { minX: -17.5, maxX: 18.5, minY: 0, maxY: 4.5, minZ: -35, maxZ: -13.0 };

  // Massive rock ceiling over the North U-tunnel (z: -28.0..-34.5) + East leg + West leg
  addBox(0.5, 5.8, -31.2, 37.5, 3.4, 7.6, mats.rock, { surface: 'stone' });
  addBox(14.8, 5.8, -20.5, 7.4, 3.4, 15.0, mats.rock, { surface: 'stone' });
  addBox(-13.8, 5.8, -21.0, 7.4, 3.4, 14.0, mats.rock, { surface: 'stone' });

  // Outer mine walls (West & East flanks)
  addBox(18.4, 2.3, -23.5, 1.4, 4.6, 21.5, mats.rockDark, { surface: 'stone', isWall: true });
  addBox(-17.4, 2.3, -24.0, 1.4, 4.6, 20.5, mats.rockDark, { surface: 'stone', isWall: true });
  // Inner rock pillars separating the tunnels from the Generator Yard (with a SECRET center vent x: -1.6..1.6!)
  addBox(11.3, 2.3, -20.5, 1.4, 4.6, 15.0, mats.rockDark, { surface: 'stone', isWall: true });
  addBox(-10.3, 2.3, -21.0, 1.4, 4.6, 14.0, mats.rockDark, { surface: 'stone', isWall: true });
  addBox(6.4, 2.3, -27.7, 9.6, 4.6, 1.4, mats.rockDark, { surface: 'stone', isWall: true });
  addBox(-5.8, 2.3, -27.7, 8.6, 4.6, 1.4, mats.rockDark, { surface: 'stone', isWall: true });

  // Timber mine entrance arches + glowing signs
  const mineArches = [
    [14.8, -13.2, 0],
    [14.8, -20.5, 0],
    [-13.8, -14.2, 0],
    [-13.8, -21.5, 0],
    [6.5, -31.0, Math.PI / 2],
    [-6.0, -31.0, Math.PI / 2],
  ];
  mineArches.forEach(([ax, az, rot]) => {
    const ag = new THREE.Group();
    ag.position.set(ax, 0, az);
    ag.rotation.y = rot;
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.0, 0.45), mats.bark);
    p1.position.set(-2.3, 2.0, 0);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.0, 0.45), mats.bark);
    p2.position.set(2.3, 2.0, 0);
    const top = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.45, 0.55), mats.bark);
    top.position.set(0, 3.85, 0);
    ag.add(p1, p2, top);
    group.add(ag);
  });

  addSign(14.8, 4.3, -12.6, 0, 'MINES ↓', 'LOOP TUNNEL', '#5be0e8');
  addSign(-13.8, 4.3, -13.6, 0, 'MINES ↓', 'WEST EXIT', '#5be0e8');

  // Glowing cyan crystal clusters illuminating the mine loop!
  addCrystalCluster(17.1, 0, -16.5, 1.0, true);
  addCrystalCluster(12.6, 0, -24.5, 0.95, true);
  addCrystalCluster(6.5, 0, -33.0, 1.35, true);
  addCrystalCluster(-0.2, 0, -33.2, 1.15, true);
  addCrystalCluster(-7.2, 0, -32.8, 1.25, true);
  addCrystalCluster(-16.1, 0, -22.5, 1.0, true);
  addCrystalCluster(-11.8, 0, -17.0, 0.9, false);

  // ------------------------------------------------------------------
  // 8. PERIMETER PINE FOREST (Dense moody silhouette ring)
  // ------------------------------------------------------------------
  const treeCoords = [
    [-28, 22, 16], [-24, 15, 14], [-30, 10, 17], [-29, -12, 18], [-25, -24, 16], [-21, -30, 15],
    [28, 21, 16], [24, 14, 14], [30, 9, 18], [28, -9, 15], [27, -21, 17], [23, -30, 16],
    [-16, 24, 15], [-12, 19, 13], [12, 19, 14], [17, 25, 16],
    [-10, 11, 13], [12, 10, 14],
    [-28, 2, 16], [29, -2, 15],
    [-14, -7, 13], [11.5, -5.5, 12],
    [-8, -15, 12], [8.5, -14.5, 13],
    [-19, 10, 15], [18, 14, 14],
  ];
  treeCoords.forEach(([tx, tz, th]) => addPineTree(tx, tz, th, 0.52, true));

  // Extra scenic outer ridge pines beyond the canyon walls (no collision needed)
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const rad = 39 + (i % 3) * 3.5;
    addPineTree(Math.cos(a) * rad, Math.sin(a) * rad - 1, 18 + (i % 4) * 3, 0.72, false);
  }

  // ------------------------------------------------------------------
  // 9. 5 COLLECTIBLE POWER FUSES (One in each memorable landmark!)
  // ------------------------------------------------------------------
  const fuseSpecs = [
    { name: 'Campfire Clearing', pos: [-7.5, 1.35, 7.1] },
    { name: 'Generator Shed', pos: [2.2, 1.25, -22.2] },
    { name: 'Abandoned Cabin', pos: [-23.4, 2.1, -4.1] },
    { name: 'Watchtower Deck', pos: [20.0, 4.55, -2.0] },
    { name: 'Crystal Mines', pos: [6.5, 1.2, -31.2] },
  ];

  const fuseMatBase = new THREE.MeshStandardMaterial({
    color: 0xffc658,
    emissive: 0xff9d1c,
    emissiveIntensity: 1.8,
    roughness: 0.25,
    metalness: 0.5,
  });

  fuseSpecs.forEach((spec, idx) => {
    const fg = new THREE.Group();
    fg.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.62, 10), fuseMatBase);
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 10), mats.metal);
    capTop.position.y = 0.32;
    const capBot = capTop.clone();
    capBot.position.y = -0.32;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.035, 6, 16),
      new THREE.MeshBasicMaterial({ color: 0xffdd78, transparent: true, opacity: 0.78 })
    );
    ring.rotation.x = Math.PI / 2;

    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowAmberTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    sprite.scale.set(1.9, 1.9, 1);

    const light = new THREE.PointLight(0xffb443, 5.2, 10, 1.8);
    fg.add(core, capTop, capBot, ring, sprite, light);
    group.add(fg);

    fuses.push({
      id: idx,
      name: spec.name,
      group: fg,
      ring,
      baseY: spec.pos[1],
      collected: false,
      pos: fg.position,
    });
  });

  // ------------------------------------------------------------------
  // 10. WAYPOINTS FOR "THE HOLLOW" PATROL AI
  // ------------------------------------------------------------------
  const wayPoints = [
    new THREE.Vector3(0, 0, 8),       // Clearing front
    new THREE.Vector3(-8, 0, 5),      // Campfire
    new THREE.Vector3(8, 0, 5),       // East boulders
    new THREE.Vector3(-12, 0, -2),    // Cabin porch approach
    new THREE.Vector3(-20, 0, -2),    // Inside Cabin
    new THREE.Vector3(-21, 0, -10),   // Cabin north exit
    new THREE.Vector3(-13.8, 0, -16), // Mine west mouth
    new THREE.Vector3(-13.8, 0, -28), // Mine west corner
    new THREE.Vector3(0, 0, -31),     // Mine back center
    new THREE.Vector3(14.8, 0, -29),  // Mine east corner
    new THREE.Vector3(14.8, 0, -14),  // Mine east mouth
    new THREE.Vector3(12, 0, -6),     // Watchtower approach
    new THREE.Vector3(0, 0, -14),     // Generator front
    new THREE.Vector3(0, 0, -21.5),   // Inside Generator
    new THREE.Vector3(0, 0, -26.8),   // Generator back alley
    new THREE.Vector3(0, 0, 14),      // Base of safe ramp!
  ];

  // Subtle floating forest spores / fireflies
  const sporeCount = 220;
  const sporePositions = new Float32Array(sporeCount * 3);
  for (let i = 0; i < sporeCount; i++) {
    sporePositions[i * 3] = (Math.random() - 0.5) * 62;
    sporePositions[i * 3 + 1] = 0.6 + Math.random() * 10.5;
    sporePositions[i * 3 + 2] = (Math.random() - 0.5) * 62;
  }
  const sporeGeo = new THREE.BufferGeometry();
  sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePositions, 3));
  const sporeMat = new THREE.PointsMaterial({
    color: 0xdbe6a8,
    size: 0.14,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const spores = new THREE.Points(sporeGeo, sporeMat);
  group.add(spores);

  // Landmarks metadata for compass strip
  const landmarks = [
    { label: 'SAFE', pos: new THREE.Vector3(0, 2, 24), color: '#58d98b' },
    { label: 'GEN', pos: new THREE.Vector3(0, 2, -21), color: '#ffb84f' },
    { label: 'CABIN', pos: new THREE.Vector3(-21, 2, -2), color: '#e6b877' },
    { label: 'TOWER', pos: new THREE.Vector3(20, 4, -2), color: '#ff695e' },
    { label: 'MINE', pos: new THREE.Vector3(14.8, 1, -15), color: '#5be0e8' },
  ];

  function updateMap(elapsed, dt) {
    // Lantern flicker
    for (const l of lanterns) {
      if (!l.flicker) continue;
      const n = Math.sin(elapsed * 7.3 + l.phase) * 0.12 + Math.sin(elapsed * 19.1 + l.phase * 2) * 0.06;
      l.light.intensity = l.baseIntensity * (0.94 + n);
      l.sprite.material.opacity = 0.64 + n * 0.9;
    }
    // Landmark beacons
    for (const b of beacons) {
      if (b.type === 'blink') {
        const on = Math.sin(elapsed * b.speed + b.phase) > 0.15 ? 1.0 : 0.12;
        b.light.intensity = b.base * on;
        if (b.sprite) b.sprite.material.opacity = on * 0.9;
      } else {
        const p = 0.55 + Math.sin(elapsed * b.speed + b.phase) * 0.45;
        b.light.intensity = b.base * p;
      }
    }
    // Collectible fuse spin & bob
    for (const f of fuses) {
      if (f.collected) continue;
      f.group.position.y = f.baseY + Math.sin(elapsed * 2.6 + f.id) * 0.14;
      f.group.rotation.y += dt * 1.4;
      f.ring.rotation.z += dt * 2.2;
    }
    // Gentle spore drift
    spores.rotation.y += dt * 0.012;
    const pos = sporeGeo.attributes.position.array;
    for (let i = 1; i < pos.length; i += 3) {
      pos[i] += Math.sin(elapsed * 0.8 + i) * dt * 0.18;
    }
    sporeGeo.attributes.position.needsUpdate = true;
    computer.update(dt);
  }

  function resetFuses() {
    for (const f of fuses) {
      f.collected = false;
      f.group.visible = true;
    }
    escapeGate.reset();
    computer.refresh({ fuses: 0 });
  }

  return {
    group,
    colliders,
    fuses,
    safeZone,
    mineZone,
    escapeGate,
    computer,
    wayPoints,
    landmarks,
    spawnPos: new THREE.Vector3(0, 2.8, 25.8),
    updateMap,
    resetFuses,
  };
}
