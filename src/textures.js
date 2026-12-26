import * as THREE from 'three';

function makeCanvas(size = 256, w = size, h = size) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}

function finalizeTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-random for crisp repeatable textures
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createTextures() {
  // 1. Mossy pine forest ground
  const g = makeCanvas(512);
  const gRand = rng(101);
  g.ctx.fillStyle = '#263026';
  g.ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4200; i++) {
    const x = gRand() * 512;
    const y = gRand() * 512;
    const r = 1 + gRand() * 7;
    const t = gRand();
    if (t < 0.35) g.ctx.fillStyle = 'rgba(26, 36, 26, 0.55)';
    else if (t < 0.65) g.ctx.fillStyle = 'rgba(48, 56, 36, 0.45)';
    else if (t < 0.85) g.ctx.fillStyle = 'rgba(56, 44, 30, 0.42)';
    else g.ctx.fillStyle = 'rgba(72, 62, 42, 0.32)';
    g.ctx.beginPath();
    g.ctx.arc(x, y, r, 0, Math.PI * 2);
    g.ctx.fill();
  }
  // Pine needles
  g.ctx.lineWidth = 1.5;
  for (let i = 0; i < 650; i++) {
    const x = gRand() * 512;
    const y = gRand() * 512;
    const a = gRand() * Math.PI * 2;
    const len = 5 + gRand() * 10;
    g.ctx.strokeStyle = gRand() > 0.45 ? 'rgba(92, 68, 38, 0.48)' : 'rgba(40, 58, 36, 0.45)';
    g.ctx.beginPath();
    g.ctx.moveTo(x, y);
    g.ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.ctx.stroke();
  }
  const ground = finalizeTexture(g.canvas, 18, 18);

  // 2. Dark pine bark
  const b = makeCanvas(256);
  const bRand = rng(202);
  b.ctx.fillStyle = '#33251c';
  b.ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 6) {
    const w = 3 + bRand() * 6;
    b.ctx.fillStyle = bRand() > 0.5 ? '#261a13' : '#423024';
    b.ctx.fillRect(x, 0, w, 256);
  }
  for (let i = 0; i < 240; i++) {
    const x = bRand() * 256;
    const y = bRand() * 256;
    b.ctx.fillStyle = bRand() > 0.3 ? 'rgba(18, 11, 8, 0.55)' : 'rgba(72, 54, 38, 0.35)';
    b.ctx.fillRect(x, y, 2 + bRand() * 4, 16 + bRand() * 44);
  }
  const bark = finalizeTexture(b.canvas, 2, 4);

  // 3. Weathered timber planks
  const w = makeCanvas(256);
  const wRand = rng(303);
  w.ctx.fillStyle = '#5a432e';
  w.ctx.fillRect(0, 0, 256, 256);
  const plankCount = 8;
  const plankH = 256 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const y = i * plankH;
    const shade = Math.floor(wRand() * 28) - 14;
    w.ctx.fillStyle = `rgb(${86 + shade}, ${64 + shade}, ${44 + Math.floor(shade * 0.7)})`;
    w.ctx.fillRect(0, y + 1, 256, plankH - 2);
    // Grain streaks
    for (let s = 0; s < 14; s++) {
      w.ctx.fillStyle = wRand() > 0.5 ? 'rgba(30,20,12,0.22)' : 'rgba(130,102,72,0.18)';
      w.ctx.fillRect(0, y + wRand() * (plankH - 3), 256, 1 + wRand() * 2);
    }
    // Seam
    w.ctx.fillStyle = '#1b130c';
    w.ctx.fillRect(0, y, 256, 2);
    // Nails
    w.ctx.fillStyle = '#242220';
    w.ctx.beginPath();
    w.ctx.arc(10, y + plankH * 0.35, 2, 0, Math.PI * 2);
    w.ctx.arc(10, y + plankH * 0.68, 2, 0, Math.PI * 2);
    w.ctx.arc(246, y + plankH * 0.35, 2, 0, Math.PI * 2);
    w.ctx.arc(246, y + plankH * 0.68, 2, 0, Math.PI * 2);
    w.ctx.fill();
  }
  const wood = finalizeTexture(w.canvas, 1, 1);

  // 4. Pinch-climb wall (wood with iconic chalk/claw marks so climb lanes pop visually)
  const p = makeCanvas(256);
  p.ctx.drawImage(w.canvas, 0, 0);
  const pRand = rng(404);
  // Subtle dark grime + white chalk smears
  for (let i = 0; i < 65; i++) {
    const x = 18 + pRand() * 220;
    const y = pRand() * 256;
    p.ctx.fillStyle = 'rgba(232, 224, 200, 0.22)';
    p.ctx.beginPath();
    p.ctx.ellipse(x, y, 10 + pRand() * 14, 3 + pRand() * 5, (pRand() - 0.5) * 0.6, 0, Math.PI * 2);
    p.ctx.fill();
  }
  // Upward painted chevron guides
  p.ctx.strokeStyle = 'rgba(236, 178, 78, 0.52)';
  p.ctx.lineWidth = 4;
  for (let cy = 60; cy < 250; cy += 84) {
    p.ctx.beginPath();
    p.ctx.moveTo(96, cy + 18);
    p.ctx.lineTo(128, cy - 8);
    p.ctx.lineTo(160, cy + 18);
    p.ctx.stroke();
  }
  const pinchWood = finalizeTexture(p.canvas, 1, 2);

  // 5. Slate rock / mine tunnel stone
  const r = makeCanvas(256);
  const rRand = rng(505);
  r.ctx.fillStyle = '#33383d';
  r.ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) {
    const x = rRand() * 256;
    const y = rRand() * 256;
    const rad = 2 + rRand() * 16;
    const v = 38 + Math.floor(rRand() * 34);
    r.ctx.fillStyle = `rgba(${v}, ${v + 4}, ${v + 9}, 0.5)`;
    r.ctx.fillRect(x, y, rad, rad * (0.5 + rRand() * 0.8));
  }
  for (let i = 0; i < 36; i++) {
    r.ctx.strokeStyle = 'rgba(12, 16, 20, 0.6)';
    r.ctx.lineWidth = 1.5;
    const x = rRand() * 256;
    const y = rRand() * 256;
    r.ctx.beginPath();
    r.ctx.moveTo(x, y);
    r.ctx.lineTo(x + (rRand() - 0.5) * 60, y + (rRand() - 0.5) * 60);
    r.ctx.stroke();
  }
  const rock = finalizeTexture(r.canvas, 2, 2);

  // 6. Rusted corrugated metal (Generator Shed)
  const m = makeCanvas(256);
  const mRand = rng(606);
  m.ctx.fillStyle = '#484d4f';
  m.ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    const grd = m.ctx.createLinearGradient(x, 0, x + 16, 0);
    grd.addColorStop(0, '#2a2f33');
    grd.addColorStop(0.5, '#5b6163');
    grd.addColorStop(1, '#262b2e');
    m.ctx.fillStyle = grd;
    m.ctx.fillRect(x, 0, 16, 256);
  }
  // Rust streaks
  for (let i = 0; i < 160; i++) {
    m.ctx.fillStyle = mRand() > 0.4 ? 'rgba(122, 62, 30, 0.34)' : 'rgba(84, 42, 20, 0.4)';
    m.ctx.fillRect(mRand() * 256, mRand() * 256, 4 + mRand() * 14, 12 + mRand() * 48);
  }
  const metal = finalizeTexture(m.canvas, 1, 1);

  // 7. Warning / Safe stripe tape
  const s = makeCanvas(256, 256, 64);
  s.ctx.fillStyle = '#d18e2e';
  s.ctx.fillRect(0, 0, 256, 64);
  s.ctx.fillStyle = '#1b1c1c';
  for (let x = -64; x < 320; x += 48) {
    s.ctx.beginPath();
    s.ctx.moveTo(x, 0);
    s.ctx.lineTo(x + 24, 0);
    s.ctx.lineTo(x + 56, 64);
    s.ctx.lineTo(x + 32, 64);
    s.ctx.closePath();
    s.ctx.fill();
  }
  const hazard = finalizeTexture(s.canvas, 3, 1);

  // 8. Painted directional trail sign helper
  function createSignTexture(title, sub = '', accent = '#f0c46c') {
    const c = makeCanvas(256, 256, 128);
    c.ctx.fillStyle = '#3b291a';
    c.ctx.fillRect(0, 0, 256, 128);
    for (let y = 0; y < 128; y += 8) {
      c.ctx.fillStyle = y % 16 === 0 ? 'rgba(20,12,6,0.22)' : 'rgba(92,66,42,0.16)';
      c.ctx.fillRect(0, y, 256, 4);
    }
    c.ctx.strokeStyle = '#1d130b';
    c.ctx.lineWidth = 8;
    c.ctx.strokeRect(4, 4, 248, 120);
    c.ctx.fillStyle = accent;
    c.ctx.textAlign = 'center';
    c.ctx.textBaseline = 'middle';
    c.ctx.font = 'bold 34px monospace';
    c.ctx.fillText(title, 128, sub ? 48 : 64);
    if (sub) {
      c.ctx.fillStyle = '#efe9dc';
      c.ctx.font = 'bold 20px monospace';
      c.ctx.fillText(sub, 128, 92);
    }
    return finalizeTexture(c.canvas, 1, 1);
  }

  // 9. Hub CRT Terminal Screen
  function createTerminalTexture(lines, accent = '#e8a848') {
    const c = makeCanvas(512, 512, 320);
    c.ctx.fillStyle = '#091211';
    c.ctx.fillRect(0, 0, 512, 320);
    // Subtle scanlines
    c.ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    for (let y = 0; y < 320; y += 4) c.ctx.fillRect(0, y, 512, 2);
    c.ctx.strokeStyle = accent;
    c.ctx.lineWidth = 5;
    c.ctx.strokeRect(12, 12, 488, 296);

    c.ctx.fillStyle = accent;
    c.ctx.font = 'bold 24px monospace';
    c.ctx.fillText(lines[0] || 'HOLLOW PINES // CAMP TERM', 30, 54);
    c.ctx.fillStyle = '#d8e6dd';
    c.ctx.font = '19px monospace';
    for (let i = 1; i < lines.length; i++) {
      c.ctx.fillText(lines[i], 30, 62 + i * 34);
    }
    return finalizeTexture(c.canvas, 1, 1);
  }

  // 10. Sky dome with stars, misty horizon gradient, and moon
  function createSkyTexture() {
    const c = makeCanvas(1024, 1024, 512);
    const grd = c.ctx.createLinearGradient(0, 0, 0, 512);
    grd.addColorStop(0.0, '#050b10');
    grd.addColorStop(0.45, '#0c1820');
    grd.addColorStop(0.72, '#16272e');
    grd.addColorStop(1.0, '#101d21');
    c.ctx.fillStyle = grd;
    c.ctx.fillRect(0, 0, 1024, 512);

    const sr = rng(909);
    for (let i = 0; i < 420; i++) {
      const x = sr() * 1024;
      const y = sr() * 300;
      const alpha = 0.2 + sr() * 0.7;
      const sz = sr() > 0.92 ? 2.2 : 1.1;
      c.ctx.fillStyle = `rgba(220, 236, 248, ${alpha.toFixed(2)})`;
      c.ctx.fillRect(x, y, sz, sz);
    }
    // Eerie crescent moon
    const mx = 740;
    const my = 128;
    const glow = c.ctx.createRadialGradient(mx, my, 12, mx, my, 92);
    glow.addColorStop(0, 'rgba(218, 234, 240, 0.36)');
    glow.addColorStop(1, 'rgba(218, 234, 240, 0)');
    c.ctx.fillStyle = glow;
    c.ctx.beginPath();
    c.ctx.arc(mx, my, 92, 0, Math.PI * 2);
    c.ctx.fill();

    c.ctx.fillStyle = '#dde9ec';
    c.ctx.beginPath();
    c.ctx.arc(mx, my, 28, 0, Math.PI * 2);
    c.ctx.fill();
    c.ctx.fillStyle = '#0c1820';
    c.ctx.beginPath();
    c.ctx.arc(mx + 11, my - 6, 24, 0, Math.PI * 2);
    c.ctx.fill();

    const tex = new THREE.CanvasTexture(c.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  // 11. Soft radial glow sprite
  function createGlowTexture(inner = 'rgba(255,205,120,0.95)') {
    const c = makeCanvas(128);
    const grd = c.ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    grd.addColorStop(0, inner);
    grd.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.35)'));
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    c.ctx.fillStyle = grd;
    c.ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  return {
    ground,
    bark,
    wood,
    pinchWood,
    rock,
    metal,
    hazard,
    createSignTexture,
    createTerminalTexture,
    createSkyTexture,
    createGlowTexture,
  };
}
