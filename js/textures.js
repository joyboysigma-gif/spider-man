import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Converts a grayscale height canvas into a true RGB Tangent-Space Normal Map texture
 * for crisp Unreal-style surface lighting on brick mortar, mullions, asphalt aggregate, and micro-fabric weave.
 */
export function heightCanvasToNormalTexture(heightCanvas, strength = 2.2, repeatX = 1, repeatY = 1) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;

  const normCanvas = makeCanvas(w, h);
  const nCtx = normCanvas.getContext('2d');
  const outImg = nCtx.createImageData(w, h);
  const dst = outImg.data;

  const maskX = w - 1;
  const maskY = h - 1;
  const inv255 = 1 / 255;

  for (let y = 0; y < h; y++) {
    const ym1 = ((y - 1) & maskY) * w;
    const y0  = y * w;
    const yp1 = ((y + 1) & maskY) * w;

    for (let x = 0; x < w; x++) {
      const xm1 = (x - 1) & maskX;
      const xp1 = (x + 1) & maskX;

      const tl = src[(ym1 + xm1) << 2] * inv255;
      const t  = src[(ym1 + x)   << 2] * inv255;
      const tr = src[(ym1 + xp1) << 2] * inv255;
      const l  = src[(y0  + xm1) << 2] * inv255;
      const r  = src[(y0  + xp1) << 2] * inv255;
      const bl = src[(yp1 + xm1) << 2] * inv255;
      const b  = src[(yp1 + x)   << 2] * inv255;
      const br = src[(yp1 + xp1) << 2] * inv255;

      const dX = (tr + 2 * r + br) - (tl + 2 * l + bl);
      const dY = (bl + 2 * b + br) - (tl + 2 * t + tr);

      const nx = -dX * strength;
      const ny = -dY * strength;
      const invLen = 1.0 / Math.sqrt(nx * nx + ny * ny + 1.0);

      const idx = (y0 + x) << 2;
      dst[idx]     = ((nx * invLen * 0.5 + 0.5) * 255) | 0;
      dst[idx + 1] = ((ny * invLen * 0.5 + 0.5) * 255) | 0;
      dst[idx + 2] = ((invLen * 0.5 + 0.5) * 255) | 0;
      dst[idx + 3] = 255;
    }
  }

  nCtx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(normCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates Next-Gen 512px PBR skyscraper & tenement facade texture sets
 * with tangent-space normal maps and faux-parallax interior office/apartment depth.
 */
export function createBuildingFacadeSet(style = 'glass', seed = 1) {
  const w = 512;
  const h = 512;
  const colorC = makeCanvas(w, h);
  const roughC = makeCanvas(w, h);
  const heightC = makeCanvas(w, h);
  const emisC = makeCanvas(w, h);

  const cCtx = colorC.getContext('2d');
  const rCtx = roughC.getContext('2d');
  const hCtx = heightC.getContext('2d');
  const eCtx = emisC.getContext('2d');

  let rng = seed * 9973;
  const rand = () => {
    rng = (rng * 16807) % 2147483647;
    return (rng - 1) / 2147483646;
  };

  if (style === 'glass') {
    cCtx.fillStyle = '#0f1c29';
    rCtx.fillStyle = '#0e0e0e';
    hCtx.fillStyle = '#808080';
  } else if (style === 'limestone') {
    cCtx.fillStyle = '#746f66';
    rCtx.fillStyle = '#b4b4b4';
    hCtx.fillStyle = '#929292';
  } else {
    cCtx.fillStyle = '#5a2f24';
    rCtx.fillStyle = '#cfcfcf';
    hCtx.fillStyle = '#8e8e8e';
  }
  eCtx.fillStyle = '#000000';

  cCtx.fillRect(0, 0, w, h);
  rCtx.fillRect(0, 0, w, h);
  hCtx.fillRect(0, 0, w, h);
  eCtx.fillRect(0, 0, w, h);

  // Brick mortar courses & weathered urban grime on brick/limestone buildings
  if (style === 'brick') {
    for (let y = 0; y < h; y += 12) {
      hCtx.fillStyle = '#525252';
      hCtx.fillRect(0, y, w, 2);
      cCtx.fillStyle = 'rgba(32, 22, 18, 0.55)';
      cCtx.fillRect(0, y, w, 2);
      const offset = (y / 12) % 2 === 0 ? 0 : 14;
      for (let x = offset; x < w; x += 28) {
        hCtx.fillRect(x, y, 2, 12);
        cCtx.fillRect(x, y, 2, 12);
        if (rand() < 0.25) {
          cCtx.fillStyle = rand() > 0.5 ? 'rgba(120,58,42,0.28)' : 'rgba(35,18,14,0.25)';
          cCtx.fillRect(x + 2, y + 2, 24, 10);
          cCtx.fillStyle = 'rgba(32, 22, 18, 0.55)';
        }
      }
    }
  } else if (style === 'limestone') {
    for (let y = 0; y < h; y += 32) {
      hCtx.fillStyle = '#666666';
      hCtx.fillRect(0, y, w, 2);
      for (let x = 0; x < w; x += 64) {
        hCtx.fillRect(x, y, 2, 32);
      }
    }
  }

  // Subtle rainwater runoff streaks & soot weathering
  for (let i = 0; i < 650; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const alpha = style === 'glass' ? 0.025 : 0.065;
    cCtx.fillStyle = `rgba(8, 10, 14, ${alpha})`;
    cCtx.fillRect(x, y, 3 + rand() * 14, 12 + rand() * 44);
  }

  const cols = style === 'glass' ? 8 : 6;
  const rows = style === 'glass' ? 16 : 12;
  const cellW = w / cols;
  const cellH = h / rows;

  for (let r = 0; r < rows; r++) {
    const spandrelH = style === 'glass' ? 11 : 20;
    cCtx.fillStyle = style === 'glass' ? '#0b1119' : (style === 'limestone' ? '#5c574f' : '#3d211a');
    cCtx.fillRect(0, r * cellH, w, spandrelH);
    rCtx.fillStyle = style === 'glass' ? '#3a3a3a' : '#a6a6a6';
    rCtx.fillRect(0, r * cellH, w, spandrelH);
    hCtx.fillStyle = '#d4d4d4';
    hCtx.fillRect(0, r * cellH, w, spandrelH);

    for (let c = 0; c < cols; c++) {
      const padX = style === 'glass' ? 5 : 18;
      const padY = style === 'glass' ? 13 : 24;
      const wx = c * cellW + padX;
      const wy = r * cellH + padY;
      const ww = cellW - padX * 2;
      const wh = cellH - padY - 6;

      // Deep reflective exterior window pane
      const glassGrad = cCtx.createLinearGradient(wx, wy, wx + ww, wy + wh);
      if (style === 'glass') {
        glassGrad.addColorStop(0, '#132536');
        glassGrad.addColorStop(0.5, '#1d364d');
        glassGrad.addColorStop(1, '#0e1c2a');
        rCtx.fillStyle = '#070707'; // razor-sharp mirror reflection!
      } else {
        glassGrad.addColorStop(0, '#121820');
        glassGrad.addColorStop(1, '#1d2733');
        rCtx.fillStyle = '#121212';
      }
      cCtx.fillStyle = glassGrad;
      cCtx.fillRect(wx, wy, ww, wh);
      rCtx.fillRect(wx, wy, ww, wh);

      // Recessed window frame in normal map
      hCtx.fillStyle = '#383838';
      hCtx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      hCtx.fillStyle = '#787878';
      hCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);

      // Faux-3D Interior Room Depth (ceiling glow, partition walls, desks, venetian blinds!)
      const litChance = style === 'glass' ? 0.42 : 0.32;
      if (rand() < litChance) {
        const temp = rand();
        let topCol = '#ffe3b3';
        let botCol = '#c98a4b';
        if (style === 'glass' && temp < 0.48) {
          topCol = '#d8f0ff';
          botCol = '#6ea8d6';
        } else if (temp > 0.82) {
          topCol = '#ffc37d';
          botCol = '#9e5425';
        }

        const blindOpen = 0.4 + rand() * 0.6;
        const iy = wy + wh * (1 - blindOpen);
        const ih = wh * blindOpen - 2;

        const roomGrad = eCtx.createLinearGradient(wx, iy, wx, iy + ih);
        roomGrad.addColorStop(0, topCol);
        roomGrad.addColorStop(0.65, botCol);
        roomGrad.addColorStop(1, '#1e1916'); // dark office desk silhouette at bottom of window!

        eCtx.fillStyle = roomGrad;
        eCtx.fillRect(wx + 2, iy, ww - 4, ih);

        // Interior desk / bookshelf / pillar silhouettes for realistic parallax feel
        eCtx.fillStyle = 'rgba(12, 15, 22, 0.72)';
        if (rand() < 0.6) {
          eCtx.fillRect(wx + ww * 0.25, iy + ih * 0.58, ww * 0.45, ih * 0.42);
        }
        if (rand() < 0.45) {
          eCtx.fillRect(wx + ww * 0.68, iy, 5, ih);
        }

        cCtx.fillStyle = 'rgba(255, 232, 198, 0.22)';
        cCtx.fillRect(wx + 2, iy, ww - 4, ih);
      }

      // Metallic raised curtain-wall mullions
      if (style === 'glass') {
        cCtx.fillStyle = '#090d13';
        cCtx.fillRect(c * cellW, r * cellH, 6, cellH);
        rCtx.fillStyle = '#484848';
        rCtx.fillRect(c * cellW, r * cellH, 6, cellH);
        hCtx.fillStyle = '#e6e6e6';
        hCtx.fillRect(c * cellW, r * cellH, 6, cellH);
      }
    }
  }

  const wrap = (canvas, srgb = false) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  };

  return {
    map: wrap(colorC, true),
    roughnessMap: wrap(roughC, false),
    normalMap: heightCanvasToNormalTexture(heightC, style === 'brick' ? 2.6 : 2.0),
    emissiveMap: wrap(emisC, true)
  };
}

/**
 * Generates Next-Gen Wet Asphalt Road Texture Set with alpha puddle cutouts
 * so real-time planar Reflector puddles shine underneath wet pavement!
 */
export function createAsphaltTextureSet() {
  const s = 512;
  const colorC = makeCanvas(s, s);
  const roughC = makeCanvas(s, s);
  const heightC = makeCanvas(s, s);
  const alphaC = makeCanvas(s, s); // Controls planar ray-reflection visibility in puddles!

  const cCtx = colorC.getContext('2d');
  const rCtx = roughC.getContext('2d');
  const hCtx = heightC.getContext('2d');
  const aCtx = alphaC.getContext('2d');

  cCtx.fillStyle = '#191c21';
  cCtx.fillRect(0, 0, s, s);

  rCtx.fillStyle = '#9c9c9c';
  rCtx.fillRect(0, 0, s, s);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, s, s);

  // Base asphalt opacity (opaque dry tar, semi-translucent in deep glossy puddles so Reflector mirror gleams through!)
  aCtx.fillStyle = '#f0f0f0';
  aCtx.fillRect(0, 0, s, s);

  // High-frequency crushed stone aggregate
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * s;
    const y = Math.random() * s;
    const v = 20 + Math.floor(Math.random() * 24);
    cCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    cCtx.fillRect(x, y, 2, 2);

    const hv = 95 + Math.floor(Math.random() * 75);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.fillRect(x, y, 2, 2);
  }

  // Tar crack repairs
  cCtx.strokeStyle = '#0d0f12';
  rCtx.strokeStyle = '#262626';
  for (let i = 0; i < 18; i++) {
    cCtx.lineWidth = 2 + Math.random() * 2;
    rCtx.lineWidth = cCtx.lineWidth;
    let cx = Math.random() * s;
    let cy = Math.random() * s;
    cCtx.beginPath();
    rCtx.beginPath();
    cCtx.moveTo(cx, cy);
    rCtx.moveTo(cx, cy);
    for (let seg = 0; seg < 6; seg++) {
      cx += (Math.random() - 0.5) * 70;
      cy += 25 + Math.random() * 45;
      cCtx.lineTo(cx, cy);
      rCtx.lineTo(cx, cy);
    }
    cCtx.stroke();
    rCtx.stroke();
  }

  // Organic rain puddles: ultra-smooth flat water normal, near-zero roughness, translucent alpha window to Reflector!
  for (let i = 0; i < 24; i++) {
    const px = Math.random() * s;
    const py = Math.random() * s;
    const rad = 45 + Math.random() * 105;

    const rGrad = rCtx.createRadialGradient(px, py, 6, px, py, rad);
    rGrad.addColorStop(0, '#050505');
    rGrad.addColorStop(0.72, '#181818');
    rGrad.addColorStop(1, 'rgba(156,156,156,0)');
    rCtx.fillStyle = rGrad;
    rCtx.beginPath();
    rCtx.arc(px, py, rad, 0, Math.PI * 2);
    rCtx.fill();

    // Flatten aggregate height inside water puddle
    const hGrad = hCtx.createRadialGradient(px, py, 6, px, py, rad * 0.9);
    hGrad.addColorStop(0, '#808080');
    hGrad.addColorStop(0.8, '#808080');
    hGrad.addColorStop(1, 'rgba(128,128,128,0)');
    hCtx.fillStyle = hGrad;
    hCtx.beginPath();
    hCtx.arc(px, py, rad * 0.9, 0, Math.PI * 2);
    hCtx.fill();

    // Puddle mirror window in alpha map
    const aGrad = aCtx.createRadialGradient(px, py, 6, px, py, rad * 0.88);
    aGrad.addColorStop(0, '#626262'); // ~62% reflection blend in deep puddle centers!
    aGrad.addColorStop(0.7, '#9e9e9e');
    aGrad.addColorStop(1, 'rgba(240,240,240,0)');
    aCtx.fillStyle = aGrad;
    aCtx.beginPath();
    aCtx.arc(px, py, rad * 0.88, 0, Math.PI * 2);
    aCtx.fill();
  }

  // Worn NYC double-yellow avenue lines & white lane dashes
  cCtx.fillStyle = '#cf9e28';
  cCtx.fillRect(s / 2 - 13, 0, 7, s);
  cCtx.fillRect(s / 2 + 6, 0, 7, s);
  aCtx.fillStyle = '#ffffff';
  aCtx.fillRect(s / 2 - 13, 0, 7, s);
  aCtx.fillRect(s / 2 + 6, 0, 7, s);

  cCtx.fillStyle = 'rgba(230, 235, 244, 0.78)';
  for (let y = 24; y < s; y += 128) {
    cCtx.fillRect(s * 0.25 - 4, y, 8, 56);
    cCtx.fillRect(s * 0.75 - 4, y, 8, 56);
  }

  const wrap = (c, srgb = false) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };

  return {
    map: wrap(colorC, true),
    roughnessMap: wrap(roughC, false),
    normalMap: heightCanvasToNormalTexture(heightC, 1.8, 36, 36),
    alphaMap: wrap(alphaC, false)
  };
}

/**
 * Generates High-Detail Spider-Man Micro-Fabric Weave Normal Map +
 * Live Dynamic Dirt, Grime & Combat Scuff Accumulator Canvas Textures!
 */
export function createDynamicSuitTextureSystem() {
  const s = 512;
  const heightC = makeCanvas(s, s);
  const hCtx = heightC.getContext('2d');

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, s, s);

  // Micro-honeycomb ballistic spandex weave + subtle seam channels
  for (let y = 0; y < s; y += 6) {
    const shift = (y / 6) % 2 === 0 ? 0 : 3;
    for (let x = shift; x < s; x += 6) {
      hCtx.fillStyle = '#b4b4b4';
      hCtx.fillRect(x, y, 4, 4);
      hCtx.fillStyle = '#555555';
      hCtx.fillRect(x + 4, y, 2, 2);
    }
  }

  // Dynamic fabric wrinkle folds (subtle compression creases)
  hCtx.strokeStyle = 'rgba(205, 205, 205, 0.35)';
  hCtx.lineWidth = 3;
  for (let i = 0; i < 24; i++) {
    const y = (i / 24) * s;
    hCtx.beginPath();
    hCtx.moveTo(0, y);
    hCtx.quadraticCurveTo(s * 0.5, y + Math.sin(i) * 14, s, y);
    hCtx.stroke();
  }

  const normalMap = heightCanvasToNormalTexture(heightC, 2.3, 5, 5);

  // Mutable Albedo Overlay & Roughness canvases for REAL-TIME dirt & combat scuff marks!
  const redC = makeCanvas(256, 256);
  const navyC = makeCanvas(256, 256);
  const roughC = makeCanvas(256, 256);

  const redCtx = redC.getContext('2d');
  const navyCtx = navyC.getContext('2d');
  const roughCtx = roughC.getContext('2d');

  const redMap = new THREE.CanvasTexture(redC);
  redMap.colorSpace = THREE.SRGBColorSpace;
  redMap.wrapS = redMap.wrapT = THREE.RepeatWrapping;

  const navyMap = new THREE.CanvasTexture(navyC);
  navyMap.colorSpace = THREE.SRGBColorSpace;
  navyMap.wrapS = navyMap.wrapT = THREE.RepeatWrapping;

  const roughMap = new THREE.CanvasTexture(roughC);
  roughMap.wrapS = roughMap.wrapT = THREE.RepeatWrapping;

  const paintBase = () => {
    redCtx.fillStyle = '#b81818';
    redCtx.fillRect(0, 0, 256, 256);

    navyCtx.fillStyle = '#11192b';
    navyCtx.fillRect(0, 0, 256, 256);

    roughCtx.fillStyle = '#666666';
    roughCtx.fillRect(0, 0, 256, 256);

    // Subtle raised seam lines
    redCtx.strokeStyle = 'rgba(30, 5, 5, 0.25)';
    redCtx.lineWidth = 2;
    redCtx.strokeRect(4, 4, 248, 248);

    redMap.needsUpdate = true;
    navyMap.needsUpdate = true;
    roughMap.needsUpdate = true;
  };

  paintBase();

  return {
    normalMap,
    redMap,
    navyMap,
    roughnessMap: roughMap,
    /**
     * Splatters real-time rooftop dust, urban grime, and combat scuff scratches onto the suit!
     */
    addScuffAndDirt(intensity = 1.0) {
      const count = Math.ceil(6 * intensity);
      for (let i = 0; i < count; i++) {
        const x = Math.random() * 256;
        const y = Math.random() * 256;
        const rad = 5 + Math.random() * 16;

        // Concrete dust / soot smudge
        const dirtCol = Math.random() > 0.45
          ? 'rgba(58, 52, 46, 0.28)'
          : 'rgba(22, 20, 18, 0.34)';

        for (const ctx of [redCtx, navyCtx]) {
          ctx.fillStyle = dirtCol;
          ctx.beginPath();
          ctx.arc(x, y, rad, 0, Math.PI * 2);
          ctx.fill();

          // Sharp combat abrasion scratch
          const ang = Math.random() * Math.PI;
          const len = 10 + Math.random() * 24;
          ctx.strokeStyle = 'rgba(185, 180, 172, 0.35)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
          ctx.stroke();
        }

        // Matte dusty roughness increase on scuffed spots
        roughCtx.fillStyle = 'rgba(225, 225, 225, 0.45)';
        roughCtx.beginPath();
        roughCtx.arc(x, y, rad * 1.1, 0, Math.PI * 2);
        roughCtx.fill();
      }
      redMap.needsUpdate = true;
      navyMap.needsUpdate = true;
      roughMap.needsUpdate = true;
    },
    /**
     * Gradually washes off street grime when swinging through heavy Manhattan rain!
     */
    washInRain() {
      redCtx.fillStyle = 'rgba(184, 24, 24, 0.08)';
      redCtx.fillRect(0, 0, 256, 256);
      navyCtx.fillStyle = 'rgba(17, 25, 43, 0.08)';
      navyCtx.fillRect(0, 0, 256, 256);
      roughCtx.fillStyle = 'rgba(90, 90, 90, 0.08)';
      roughCtx.fillRect(0, 0, 256, 256);
      redMap.needsUpdate = true;
      navyMap.needsUpdate = true;
      roughMap.needsUpdate = true;
    }
  };
}

/**
 * Generates Tattooed Forearm / Skin Texture for Gritty Street Thugs.
 */
export function createTattooSkinTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c9936c';
  ctx.fillRect(0, 0, 128, 128);

  // Dark ink sleeve tattoo motifs on forearms
  ctx.strokeStyle = 'rgba(24, 34, 42, 0.62)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    ctx.moveTo(10 + i * 8, 22);
    ctx.bezierCurveTo(30, 52 + (i % 3) * 14, 90, 68, 18 + i * 7, 108);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates High-Contrast Neon NYC Rooftop & Avenue Billboards.
 */
export function createBillboardTexture(index = 0) {
  const palettes = [
    { bg1: '#050814', bg2: '#131d38', accent: '#00f5d4', glow: '#38bdf8', title: 'OSCORP GENETICS', sub: 'NEXT-GEN BIO-SYNTHESIS · MANHATTAN' },
    { bg1: '#140514', bg2: '#2d083d', accent: '#ff2a6d', glow: '#ff9e00', title: 'DAILY BUGLE 24/7', sub: 'VIGILANTE CLASHES WITH STREET SYNDICATES' },
    { bg1: '#04120e', bg2: '#113328', accent: '#ffd166', glow: '#06d6a0', title: 'ROXXON PLAZA', sub: 'CLEAN FUSION FOR A VERTICAL METROPOLIS' },
    { bg1: '#0c101d', bg2: '#1b243b', accent: '#38bdf8', glow: '#a855f7', title: 'FEAST SHELTER NYC', sub: 'HELPING EVERY NEIGHBORHOOD STAND TALL' }
  ];
  const p = palettes[index % palettes.length];
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 512, 256);
  grad.addColorStop(0, p.bg1);
  grad.addColorStop(1, p.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  ctx.shadowColor = p.glow;
  ctx.shadowBlur = 18;
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 484, 228);

  ctx.fillStyle = p.accent;
  ctx.font = '900 40px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(p.title, 256, 118);

  ctx.shadowBlur = 8;
  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 17px "Segoe UI", sans-serif';
  ctx.fillText(p.sub, 256, 166);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
