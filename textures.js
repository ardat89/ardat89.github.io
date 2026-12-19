// Procedural PBR & era-authentic 90s–00s textures (zero real brands).
// Generates diffuse, bump and roughness CanvasTextures on demand.
import * as THREE from "three";

export function rand(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function makeCanvasTex(w, h, draw, { srgb = true, repeat = null, anisotropy = 8 } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  return tex;
}

/* ---------------------------------------------------------- hardwood floor */
export function hardwoodFloorSet() {
  const r = rand(101);
  const w = 1024, h = 1024;
  const cols = 6, rows = 4;
  const pw = w / cols, ph = h / rows;

  const mapC = document.createElement("canvas");
  const bumpC = document.createElement("canvas");
  const roughC = document.createElement("canvas");
  mapC.width = bumpC.width = roughC.width = w;
  mapC.height = bumpC.height = roughC.height = h;
  const mg = mapC.getContext("2d");
  const bg = bumpC.getContext("2d");
  const rg = roughC.getContext("2d");

  mg.fillStyle = "#5c3920";
  mg.fillRect(0, 0, w, h);
  bg.fillStyle = "#888";
  bg.fillRect(0, 0, w, h);
  rg.fillStyle = "#999";
  rg.fillRect(0, 0, w, h);

  for (let c = 0; c < cols; c++) {
    const x0 = c * pw;
    const offset = (c % 2) * (ph * 0.5) + ((c % 3) * ph * 0.2);
    for (let row = -1; row <= rows; row++) {
      const y0 = row * ph + offset;
      const hueShift = (r() - 0.5) * 14;
      const lum = 36 + r() * 14;
      const sat = 38 + r() * 12;
      mg.fillStyle = `hsl(${26 + hueShift * 0.4}, ${sat}%, ${lum}%)`;
      mg.fillRect(x0 + 1, y0 + 1, pw - 2, ph - 2);

      const roughVal = Math.floor(110 + r() * 45);
      rg.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
      rg.fillRect(x0 + 1, y0 + 1, pw - 2, ph - 2);

      // Wood grain lines running vertically along each plank
      for (let g = 0; g < 34; g++) {
        const gx = x0 + 3 + r() * (pw - 6);
        const dark = r() > 0.45;
        mg.strokeStyle = dark ? `rgba(28,14,5,${0.08 + r() * 0.14})` : `rgba(195,142,92,${0.05 + r() * 0.08})`;
        mg.lineWidth = 0.8 + r() * 2.2;
        bg.strokeStyle = dark ? "rgba(50,50,50,0.22)" : "rgba(185,185,185,0.16)";
        bg.lineWidth = mg.lineWidth;
        mg.beginPath();
        bg.beginPath();
        const amp = 1.5 + r() * 4;
        const freq = 0.015 + r() * 0.02;
        const phs = r() * 6.28;
        for (let yy = y0; yy <= y0 + ph; yy += 16) {
          const xx = Math.max(x0 + 2, Math.min(x0 + pw - 2, gx + Math.sin(yy * freq + phs) * amp));
          if (yy === y0) { mg.moveTo(xx, yy); bg.moveTo(xx, yy); }
          else { mg.lineTo(xx, yy); bg.lineTo(xx, yy); }
        }
        mg.stroke();
        bg.stroke();
      }

      // Plank seams (dark groove in diffuse & bump, rougher in seams)
      mg.strokeStyle = "rgba(18,9,4,0.85)";
      mg.lineWidth = 2.5;
      mg.strokeRect(x0 + 0.5, y0 + 0.5, pw - 1, ph - 1);
      bg.strokeStyle = "#181818";
      bg.lineWidth = 3;
      bg.strokeRect(x0 + 0.5, y0 + 0.5, pw - 1, ph - 1);
      rg.strokeStyle = "#e8e8e8";
      rg.lineWidth = 3;
      rg.strokeRect(x0 + 0.5, y0 + 0.5, pw - 1, ph - 1);
    }
  }

  const wrap = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3.2, 3.4);
    t.anisotropy = 8;
    return t;
  };
  return { map: wrap(mapC, true), bumpMap: wrap(bumpC, false), roughnessMap: wrap(roughC, false) };
}

/* ---------------------------------------------------------- oak furniture wood */
export function woodSet(seed = 21, baseHex = "#6c4527", grainDark = "rgba(28,13,5,0.16)", grainLight = "rgba(195,140,86,0.09)") {
  const r = rand(seed);
  const w = 1024, h = 512;
  const mapC = document.createElement("canvas");
  const bumpC = document.createElement("canvas");
  mapC.width = bumpC.width = w;
  mapC.height = bumpC.height = h;
  const mg = mapC.getContext("2d");
  const bg = bumpC.getContext("2d");

  mg.fillStyle = baseHex;
  mg.fillRect(0, 0, w, h);
  bg.fillStyle = "#808080";
  bg.fillRect(0, 0, w, h);

  for (let i = 0; i < 480; i++) {
    const y = r() * h;
    const amp = 3 + r() * 14;
    const freq = 0.003 + r() * 0.005;
    const phase = r() * 10;
    const dark = r() > 0.45;
    mg.strokeStyle = dark ? grainDark : grainLight;
    mg.lineWidth = 0.7 + r() * 2.4;
    bg.strokeStyle = dark ? "rgba(65,65,65,0.25)" : "rgba(165,165,165,0.2)";
    bg.lineWidth = mg.lineWidth;
    mg.beginPath();
    bg.beginPath();
    for (let x = 0; x <= w; x += 20) {
      const yy = y + Math.sin(x * freq + phase) * amp + Math.sin(x * freq * 2.7 + phase) * amp * 0.25;
      if (x === 0) { mg.moveTo(x, yy); bg.moveTo(x, yy); }
      else { mg.lineTo(x, yy); bg.lineTo(x, yy); }
    }
    mg.stroke();
    bg.stroke();
  }
  for (let k = 0; k < 4; k++) {
    const cx = r() * w, cy = r() * h;
    for (let ring = 0; ring < 7; ring++) {
      mg.strokeStyle = `rgba(26,12,4,${0.14 - ring * 0.015})`;
      mg.lineWidth = 1.6;
      mg.beginPath();
      mg.ellipse(cx, cy, 12 + ring * 8, 4 + ring * 2.5, 0, 0, Math.PI * 2);
      mg.stroke();
    }
  }
  const toTex = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  return { map: toTex(mapC, true), bumpMap: toTex(bumpC, false) };
}

/* ---------------------------------------------------------- painted plaster wall */
export function plasterSet(baseHex = "#d8d1be", seed = 77) {
  const r = rand(seed);
  const w = 512, h = 512;
  const mapC = document.createElement("canvas");
  const bumpC = document.createElement("canvas");
  mapC.width = bumpC.width = w;
  mapC.height = bumpC.height = h;
  const mg = mapC.getContext("2d");
  const bg = bumpC.getContext("2d");

  mg.fillStyle = baseHex;
  mg.fillRect(0, 0, w, h);
  bg.fillStyle = "#808080";
  bg.fillRect(0, 0, w, h);

  // Subtle roller-paint stucco grain
  for (let i = 0; i < 6000; i++) {
    const x = r() * w, y = r() * h, rad = 0.6 + r() * 2.2;
    const v = r() > 0.5 ? 255 : 0;
    mg.fillStyle = `rgba(${v},${v},${v},${0.014 + r() * 0.018})`;
    mg.fillRect(x, y, rad, rad);
    const bv = Math.floor(110 + r() * 38);
    bg.fillStyle = `rgb(${bv},${bv},${bv})`;
    bg.fillRect(x, y, rad * 1.3, rad * 1.3);
  }
  // Soft wall shading patina
  for (let i = 0; i < 36; i++) {
    const x = r() * w, y = r() * h, rad = 40 + r() * 110;
    const grad = mg.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, r() > 0.5 ? "rgba(255,248,230,0.035)" : "rgba(45,38,30,0.03)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    mg.fillStyle = grad;
    mg.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  const wrap = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 2);
    return t;
  };
  return { map: wrap(mapC, true), bumpMap: wrap(bumpC, false) };
}

/* ---------------------------------------------------------- 90s woven geometric rug */
export function rugSet() {
  const r = rand(303);
  const w = 1024, h = 768;
  const mapC = document.createElement("canvas");
  const bumpC = document.createElement("canvas");
  mapC.width = bumpC.width = w;
  mapC.height = bumpC.height = h;
  const g = mapC.getContext("2d");
  const bg = bumpC.getContext("2d");

  // Warm burgundy / teal / mustard / cream late-90s geometric kilim weave
  g.fillStyle = "#263b42";
  g.fillRect(0, 0, w, h);

  // Outer borders
  g.strokeStyle = "#c9964c";
  g.lineWidth = 28;
  g.strokeRect(28, 28, w - 56, h - 56);
  g.strokeStyle = "#8a362f";
  g.lineWidth = 18;
  g.strokeRect(66, 66, w - 132, h - 132);
  g.strokeStyle = "#ddd0b4";
  g.lineWidth = 6;
  g.strokeRect(92, 92, w - 184, h - 184);

  // Central geometric diamonds
  g.fillStyle = "#7a302b";
  g.fillRect(108, 108, w - 216, h - 216);

  const drawDiamond = (cx, cy, rx, ry, fill, stroke) => {
    g.beginPath();
    g.moveTo(cx, cy - ry);
    g.lineTo(cx + rx, cy);
    g.lineTo(cx, cy + ry);
    g.lineTo(cx - rx, cy);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = 8; g.stroke(); }
  };
  drawDiamond(w * 0.5, h * 0.5, 210, 175, "#23434a", "#d6c59f");
  drawDiamond(w * 0.5, h * 0.5, 115, 95, "#c58f43", "#1d2c30");
  drawDiamond(w * 0.5, h * 0.5, 48, 40, "#8f3932", null);

  for (const sx of [215, w - 215]) {
    for (const sy of [215, h - 215]) {
      drawDiamond(sx, sy, 62, 52, "#c8954a", "#dfd1b4");
      drawDiamond(sx, sy, 26, 22, "#244248", null);
    }
  }

  // Tufted fabric weave texture + bump
  bg.fillStyle = "#777";
  bg.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) {
    g.fillStyle = y % 8 === 0 ? "rgba(255,245,225,0.045)" : "rgba(0,0,0,0.06)";
    g.fillRect(0, y, w, 2);
    bg.fillStyle = y % 8 === 0 ? "#a0a0a0" : "#555555";
    bg.fillRect(0, y, w, 2);
  }
  for (let x = 0; x < w; x += 6) {
    g.fillStyle = "rgba(0,0,0,0.04)";
    g.fillRect(x, 0, 2, h);
    bg.fillStyle = "rgba(40,40,40,0.35)";
    bg.fillRect(x, 0, 2, h);
  }
  for (let i = 0; i < 14000; i++) {
    const x = r() * w, y = r() * h;
    g.fillStyle = r() > 0.5 ? "rgba(255,250,240,0.06)" : "rgba(0,0,0,0.07)";
    g.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(mapC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const bumpMap = new THREE.CanvasTexture(bumpC);
  bumpMap.anisotropy = 8;
  return { map, bumpMap };
}

/* ---------------------------------------------------------- 90s plaid duvet */
export function plaidFabricSet() {
  const w = 512, h = 512;
  const mapC = document.createElement("canvas");
  const bumpC = document.createElement("canvas");
  mapC.width = bumpC.width = w;
  mapC.height = bumpC.height = h;
  const g = mapC.getContext("2d");
  const bg = bumpC.getContext("2d");

  g.fillStyle = "#263c4d";
  g.fillRect(0, 0, w, h);

  const stripes = [
    { pos: 0, width: 64, color: "rgba(18, 30, 42, 0.55)" },
    { pos: 120, width: 32, color: "rgba(148, 52, 46, 0.52)" },
    { pos: 162, width: 8, color: "rgba(222, 186, 114, 0.6)" },
    { pos: 256, width: 58, color: "rgba(38, 78, 66, 0.52)" },
    { pos: 380, width: 24, color: "rgba(148, 52, 46, 0.48)" },
    { pos: 416, width: 6, color: "rgba(235, 224, 198, 0.55)" }
  ];
  for (const s of stripes) {
    g.fillStyle = s.color;
    g.fillRect(s.pos, 0, s.width, h);
    g.fillRect(0, s.pos, w, s.width);
  }
  // Fine cotton twill weave
  bg.fillStyle = "#808080";
  bg.fillRect(0, 0, w, h);
  for (let i = 0; i < w; i += 4) {
    g.fillStyle = "rgba(255,255,255,0.03)";
    g.fillRect(i, 0, 1, h);
    g.fillRect(0, i, w, 1);
    bg.fillStyle = "#969696";
    bg.fillRect(i, 0, 2, h);
    bg.fillStyle = "rgba(95,95,95,0.5)";
    bg.fillRect(0, i, w, 2);
  }

  const wrap = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2.5, 3.5);
    t.anisotropy = 8;
    return t;
  };
  return { map: wrap(mapC, true), bumpMap: wrap(bumpC, false) };
}

/* ---------------------------------------------------------- corkboard */
export function corkTexture() {
  const r = rand(505);
  return makeCanvasTex(512, 320, (g, w, h) => {
    g.fillStyle = "#9b6d43";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 4500; i++) {
      const x = r() * w, y = r() * h, rw = 2 + r() * 7, rh = 2 + r() * 5;
      g.fillStyle = r() > 0.5 ? `rgba(68,40,18,${0.18 + r() * 0.25})` : `rgba(196,150,102,${0.18 + r() * 0.25})`;
      g.fillRect(x, y, rw, rh);
    }
    // Pinned sticky notes & retro polaroid sketches
    const notes = [
      { x: 26, y: 28, w: 96, h: 92, bg: "#f4e178", rot: -0.05, lines: ["TO DO:", "- finish lab", "- burn mix CD", "- backup C:\\"] },
      { x: 145, y: 34, w: 120, h: 108, bg: "#f2efe4", rot: 0.04, photo: true, caption: "SUMMER '99" },
      { x: 295, y: 24, w: 98, h: 96, bg: "#a7e6d7", rot: -0.03, lines: ["TAPE SIDE A", "1. Static Sky", "2. Night Bus", "3. 3AM Dial"] },
      { x: 405, y: 42, w: 84, h: 86, bg: "#f6b7a3", rot: 0.06, lines: ["IP:", "192.168.0.4", "PORT 8080"] },
      { x: 56, y: 158, w: 155, h: 125, bg: "#ebe4d2", rot: 0.02, lines: ["FLOPPY INDEX", "A: ABOUT ME", "B: PROJECTS", "C: CONTACT", "----------", "3.5\" HD 1.44MB"] },
      { x: 255, y: 162, w: 112, h: 108, bg: "#f4e178", rot: -0.04, lines: ["DON'T FORGET", "call Cem @ 8", "bring cables!"] },
      { x: 392, y: 168, w: 94, h: 94, bg: "#d9c4f7", rot: 0.05, lines: ["SYNTH PATCH", "SAW + SUB", "CUTOFF 42%", "REVERB HI"] }
    ];
    for (const n of notes) {
      g.save();
      g.translate(n.x + n.w / 2, n.y + n.h / 2);
      g.rotate(n.rot);
      g.fillStyle = "rgba(0,0,0,0.28)";
      g.fillRect(-n.w / 2 + 4, -n.h / 2 + 5, n.w, n.h);
      g.fillStyle = n.bg;
      g.fillRect(-n.w / 2, -n.h / 2, n.w, n.h);
      if (n.photo) {
        const grad = g.createLinearGradient(0, -n.h / 2 + 8, 0, n.h / 2 - 26);
        grad.addColorStop(0, "#31496e");
        grad.addColorStop(0.6, "#d47c54");
        grad.addColorStop(1, "#1f2233");
        g.fillStyle = grad;
        g.fillRect(-n.w / 2 + 8, -n.h / 2 + 8, n.w - 16, n.h - 32);
        g.fillStyle = "#2b2a26";
        g.font = "700 13px ui-monospace, Consolas, monospace";
        g.textAlign = "center";
        g.fillText(n.caption, 0, n.h / 2 - 9);
      } else {
        g.fillStyle = "#222428";
        g.font = "700 12px ui-monospace, Consolas, monospace";
        g.textAlign = "left";
        n.lines.forEach((ln, idx) => g.fillText(ln, -n.w / 2 + 8, -n.h / 2 + 22 + idx * 17));
      }
      // Pushpin
      g.fillStyle = "#c93832";
      g.beginPath();
      g.arc(0, -n.h / 2 + 7, 5, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  });
}

/* ---------------------------------------------------------- fictional 90s–00s posters */
export function posterTexture(kind) {
  return makeCanvasTex(512, 720, (g, w, h) => {
    if (kind === "band") {
      // Fictional late-90s alt-rock / shoegaze concert poster
      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#121824");
      bg.addColorStop(0.55, "#2a1f36");
      bg.addColorStop(1, "#141118");
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);

      // Halftone sun/vinyl rings
      for (let i = 9; i >= 1; i--) {
        g.strokeStyle = i % 2 ? "rgba(242,130,86,0.45)" : "rgba(118,214,222,0.32)";
        g.lineWidth = 5;
        g.beginPath();
        g.arc(w / 2, h * 0.44, 28 + i * 24, 0, Math.PI * 2);
        g.stroke();
      }
      // Geometric waveform bars
      for (let i = 0; i < 24; i++) {
        const bh = 30 + Math.abs(Math.sin(i * 0.65)) * 150;
        g.fillStyle = i % 3 === 0 ? "#f28558" : "#6ed4d8";
        g.fillRect(46 + i * 18, h * 0.44 - bh / 2, 10, bh);
      }
      g.fillStyle = "#f4ead5";
      g.textAlign = "center";
      g.font = '700 58px "Space Grotesk", sans-serif';
      g.fillText("THE STATIC", w / 2, 108);
      g.fillStyle = "#f28558";
      g.fillText("ECHOES", w / 2, 166);
      g.fillStyle = "#d9d0bd";
      g.font = "600 22px ui-monospace, Consolas, monospace";
      g.fillText("AUTUMN TAPE TOUR · 1999", w / 2, h - 102);
      g.font = "500 17px ui-monospace, Consolas, monospace";
      g.fillStyle = "#8fd4d6";
      g.fillText("SUPPORT: ANALOG DRIFT · RADIO ROOM", w / 2, h - 66);
    } else if (kind === "scifi") {
      // Fictional 1998 sci-fi film poster
      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#08121f");
      bg.addColorStop(0.58, "#16354d");
      bg.addColorStop(0.72, "#e07b4f");
      bg.addColorStop(1, "#0d0f18");
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);

      // Grid horizon
      g.strokeStyle = "rgba(122, 232, 212, 0.5)";
      g.lineWidth = 2;
      for (let y = h * 0.72; y < h; y += 22) {
        g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
      }
      for (let x = -300; x <= w + 300; x += 65) {
        g.beginPath(); g.moveTo(w / 2, h * 0.72); g.lineTo(x, h); g.stroke();
      }
      // Giant ringed moon
      g.fillStyle = "#f2cf8c";
      g.beginPath(); g.arc(w / 2, h * 0.42, 126, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#0f2236";
      for (let y = h * 0.42; y < h * 0.62; y += 16) g.fillRect(w / 2 - 135, y, 270, 6);
      g.strokeStyle = "#82e6d4";
      g.lineWidth = 8;
      g.beginPath(); g.ellipse(w / 2, h * 0.43, 196, 36, -0.22, 0, Math.PI * 2); g.stroke();

      g.textAlign = "center";
      g.fillStyle = "#f7f1e3";
      g.font = '700 62px "Space Grotesk", sans-serif';
      g.fillText("ORBIT ZERO", w / 2, 108);
      g.font = "600 18px ui-monospace, Consolas, monospace";
      g.fillStyle = "#95ece0";
      g.fillText("BEYOND THE LAST SIGNAL · 1998", w / 2, h - 56);
    } else {
      // Fictional Y2K / 2000 electronic & tech magazine poster
      g.fillStyle = "#e6dfd0";
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#17232c";
      g.fillRect(24, 24, w - 48, h - 48);
      // Bold Y2K geometric shapes
      g.fillStyle = "#48b6a3";
      g.beginPath(); g.arc(w * 0.62, h * 0.47, 155, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#e06d44";
      g.beginPath(); g.arc(w * 0.36, h * 0.56, 118, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#f4ecdc";
      g.lineWidth = 6;
      g.strokeRect(54, 54, w - 108, h - 108);

      g.fillStyle = "#f4ecdc";
      g.textAlign = "left";
      g.font = '700 66px "Space Grotesk", sans-serif';
      g.fillText("BYTE", 72, 148);
      g.fillStyle = "#8af2b6";
      g.fillText("WAVE '00", 72, 212);
      g.fillStyle = "#f4ecdc";
      g.font = "700 20px ui-monospace, Consolas, monospace";
      g.fillText("ISSUE 04 · SYNTHS, CRT & 3D", 72, h - 88);
    }
    // Subtle paper grain & masking tape corners
    g.fillStyle = "rgba(235, 222, 186, 0.78)";
    g.fillRect(10, 10, 44, 18);
    g.fillRect(w - 54, 10, 44, 18);
    g.fillRect(10, h - 28, 44, 18);
    g.fillRect(w - 54, h - 28, 44, 18);
  });
}

/* ---------------------------------------------------------- floppy labels & plates */
const DISK_TABS = { about: "#493b33", projects: "#386858", contact: "#496f88" };
const DISK_LABELS = { about: "about me", projects: "my projects", contact: "contact info" };

export function labelTexture(section) {
  return makeCanvasTex(512, 256, (g, w, h) => {
    g.fillStyle = "#f6ebcd";
    g.fillRect(0, 0, w, h);
    g.fillStyle = DISK_TABS[section];
    g.fillRect(0, 0, w, 26);
    g.strokeStyle = "rgba(120, 110, 90, .45)";
    g.lineWidth = 2;
    for (let y = 70; y < h; y += 46) {
      g.beginPath(); g.moveTo(14, y); g.lineTo(w - 14, y); g.stroke();
    }
    g.fillStyle = "#1f2520";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = '700 108px Caveat, "Segoe Print", "Comic Sans MS", cursive';
    g.save();
    g.translate(w / 2, h * 0.58);
    g.rotate(-0.035);
    g.fillText(DISK_LABELS[section], 0, 0);
    g.restore();
  });
}

export function textPlate(text, width, height, { bg = "#2b2924", fg = "#e6e0d0", font = "700 34px ui-monospace, Consolas, monospace" } = {}) {
  return makeCanvasTex(width, height, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.font = font;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, w / 2, h / 2 + 2);
  });
}

/* ---------------------------------------------------------- dynamic digital clock */
export function createDigitalClockTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 96;
  const g = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  let lastStr = "";

  function update(now = new Date()) {
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const colon = now.getSeconds() % 2 === 0 ? ":" : " ";
    const str = `${hh}${colon}${mm}`;
    if (str === lastStr) return;
    lastStr = str;

    g.fillStyle = "#090404";
    g.fillRect(0, 0, 256, 96);
    g.fillStyle = "rgba(180, 20, 20, 0.14)";
    g.font = "700 68px ui-monospace, Consolas, monospace";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("88:88", 128, 52);
    g.shadowColor = "#ff2b2b";
    g.shadowBlur = 14;
    g.fillStyle = "#ff4438";
    g.fillText(str, 128, 52);
    g.shadowBlur = 0;
    tex.needsUpdate = true;
  }
  update();
  return { texture: tex, update };
}

/* ---------------------------------------------------------- animated 90s CRT TV screen */
export function createTvScreenTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 240;
  const g = canvas.getContext("2d");
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const bars = ["#d8d8d8", "#d8d828", "#28d8d8", "#28d828", "#d828d8", "#d82828", "#2828d8"];

  function update(channel, t) {
    if (channel === 0) {
      // Off / dark standby glass
      g.fillStyle = "#0a0d0e";
      g.fillRect(0, 0, 320, 240);
      tex.needsUpdate = true;
      return;
    }
    if (channel === 1) {
      // 90s bouncing vector cube / synth horizon channel
      const bg = g.createLinearGradient(0, 0, 0, 240);
      bg.addColorStop(0, "#0b0d24");
      bg.addColorStop(0.55, "#2f1542");
      bg.addColorStop(0.56, "#160a24");
      bg.addColorStop(1, "#07040e");
      g.fillStyle = bg;
      g.fillRect(0, 0, 320, 240);

      // Moving horizon grid
      g.strokeStyle = "#ff4da6";
      g.lineWidth = 1.5;
      const shift = (t * 40) % 24;
      for (let y = 136 + shift; y < 240; y += 22) {
        g.beginPath(); g.moveTo(0, y); g.lineTo(320, y); g.stroke();
      }
      for (let x = -120; x <= 440; x += 48) {
        g.beginPath(); g.moveTo(160, 134); g.lineTo(x, 240); g.stroke();
      }
      // Retro sun + bouncing label
      g.fillStyle = "#ffae52";
      g.beginPath(); g.arc(160, 108, 38, 0, Math.PI * 2); g.fill();
      const bx = 160 + Math.sin(t * 1.4) * 85;
      const by = 64 + Math.cos(t * 1.9) * 28;
      g.strokeStyle = "#7cf5d0";
      g.lineWidth = 2.5;
      g.strokeRect(bx - 34, by - 14, 68, 28);
      g.fillStyle = "#7cf5d0";
      g.font = "700 12px ui-monospace, Consolas, monospace";
      g.textAlign = "center";
      g.fillText("CH 03 · AV", bx, by + 4);
    } else if (channel === 2) {
      // Classic broadcast test color bars
      const bw = 320 / bars.length;
      bars.forEach((c, i) => {
        g.fillStyle = c;
        g.fillRect(i * bw, 0, bw + 1, 185);
      });
      g.fillStyle = "#181818";
      g.fillRect(0, 185, 320, 55);
      g.fillStyle = "#f2f2f2";
      g.font = "700 18px ui-monospace, Consolas, monospace";
      g.textAlign = "center";
      g.fillText("NIGHT SIGNAL · 1999", 160, 218);
    } else {
      // Analog VHS static snow
      const img = g.createImageData(160, 120);
      const d = img.data;
      let seed = Math.floor(t * 900) | 1;
      for (let i = 0; i < d.length; i += 4) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const v = (seed >>> 24) & 255;
        d[i] = d[i + 1] = d[i + 2] = v;
        d[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      g.drawImage(canvas, 0, 0, 160, 120, 0, 0, 320, 240);
      g.fillStyle = "rgba(80,255,140,0.9)";
      g.font = "700 16px ui-monospace, Consolas, monospace";
      g.textAlign = "left";
      g.fillText("VIDEO 1 · NO SIGNAL", 16, 28);
    }
    // Scanlines
    g.fillStyle = "rgba(0,0,0,0.28)";
    for (let y = 0; y < 240; y += 4) g.fillRect(0, y, 320, 1.5);
    tex.needsUpdate = true;
  }

  return { texture: tex, update };
}

/* ---------------------------------------------------------- skateboard deck graphic */
export function skateDeckTexture() {
  return makeCanvasTex(256, 768, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#d95b38");
    bg.addColorStop(0.5, "#e8a848");
    bg.addColorStop(1, "#215a66");
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "#14181d";
    g.lineWidth = 10;
    for (let y = 80; y < h; y += 90) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y - 48);
      g.stroke();
    }
    g.fillStyle = "#f4ebd8";
    g.beginPath(); g.arc(w / 2, h / 2, 68, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#161a20";
    g.font = '700 34px "Space Grotesk", sans-serif';
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("99", w / 2, h / 2);
  });
}

/* ---------------------------------------------------------- window twilight sky */
export function windowSkyTexture() {
  return makeCanvasTex(512, 512, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#141e38");
    grad.addColorStop(0.38, "#383660");
    grad.addColorStop(0.66, "#b45e4d");
    grad.addColorStop(0.84, "#eb9d5a");
    grad.addColorStop(1, "#2a1e24");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);

    // Subtle clouds & evening stars
    const r = rand(88);
    for (let i = 0; i < 45; i++) {
      g.fillStyle = `rgba(255,244,220,${0.25 + r() * 0.65})`;
      g.fillRect(r() * w, r() * h * 0.4, 2, 2);
    }
    // Distant neighborhood rooftops silhouette with warm lit windows
    g.fillStyle = "#13141e";
    const buildings = [
      [0, 350, 95, 162], [85, 320, 88, 192], [168, 365, 110, 147],
      [272, 310, 96, 202], [362, 345, 78, 167], [434, 330, 85, 182]
    ];
    for (const [bx, by, bw, bh] of buildings) {
      g.fillRect(bx, by, bw, bh);
      // Warm apartment windows
      for (let wy = by + 18; wy < h - 25; wy += 24) {
        for (let wx = bx + 14; wx < bx + bw - 18; wx += 22) {
          if (r() > 0.45) {
            g.fillStyle = r() > 0.3 ? "rgba(255,204,116,0.72)" : "rgba(130,210,240,0.45)";
            g.fillRect(wx, wy, 9, 13);
          }
        }
      }
      g.fillStyle = "#13141e";
    }
  });
}
