// Midnight Bandstand Cove — Asset-Based Assignment (Premise: Agency)
// Uses Interaction Island character & place JSON recipes + engine.js + PNG portraits
// from "Interactive Media Applications lab., Mert Seven, PhD".
import * as THREE from "./vendor/three.module.js";

if (window.self !== window.top) document.body.classList.add("embedded");
if (new URLSearchParams(location.search).has("preview")) document.body.classList.add("preview");

/* ------------------------------------------------------------------ PALETTES */
// Recipes use color roles (paper, ink, hot, cool, warm, pink, green, wood, mid).
// Changing the palette transforms every islander & structure automatically!
const PALETTES = {
  midnight: {
    sky: "#10182b", fog: "#121b30", sea: "#17324e", grass: "#2f5752", sand: "#bfa37d",
    light: 0xbfd4ff, sun: 0xffc688, sunI: 1.5, ambI: 0.75,
    roles: {
      paper: "#ede6d6", ink: "#171c28", hot: "#ff6b57", warm: "#f2b76d",
      cool: "#5aa4e6", pink: "#e980b4", green: "#59b88c", wood: "#9c6b43",
      mid: "#7d8aa4", ground: "#355d57", gray: "#7d8aa4", sand: "#c7ae89"
    }
  },
  sunset: {
    sky: "#2d1d34", fog: "#332138", sea: "#24405c", grass: "#4c6a4a", sand: "#deb481",
    light: 0xffd0a8, sun: 0xff9457, sunI: 1.9, ambI: 0.72,
    roles: {
      paper: "#f7ecd9", ink: "#241922", hot: "#e85442", warm: "#f5b84c",
      cool: "#4e80b8", pink: "#eb8aa4", green: "#79a864", wood: "#b57442",
      mid: "#9e857e", ground: "#54734f", gray: "#9e857e", sand: "#e0b887"
    }
  },
  retro: {
    sky: "#1b1815", fog: "#1f1b17", sea: "#284c52", grass: "#5a7c58", sand: "#d9c39a",
    light: 0xf7e7c8, sun: 0xffd28e, sunI: 1.7, ambI: 0.8,
    roles: {
      paper: "#f1e6cc", ink: "#221e1a", hot: "#d95d3f", warm: "#e6a94e",
      cool: "#4b858e", pink: "#d68c82", green: "#6f9e69", wood: "#a87747",
      mid: "#968c7c", ground: "#62825e", gray: "#968c7c", sand: "#dcc8a3"
    }
  },
  montour: {
    sky: "#b7d3e6", fog: "#c2dceb", sea: "#3f78b5", grass: "#7fae68", sand: "#e2cf9e",
    light: 0xffffff, sun: 0xfff0d1, sunI: 1.95, ambI: 0.92,
    roles: {
      paper: "#f1e9d8", ink: "#1d1c1a", hot: "#e8462b", warm: "#e2a23a",
      cool: "#3f78b5", pink: "#ea8ca6", green: "#7fae68", wood: "#c4955c",
      mid: "#9b958a", ground: "#f1e9d8", gray: "#9b958a", sand: "#e0cc9b"
    }
  }
};

/* ------------------------------------------------------------------ CAST CONFIG */
const CAST_DEFS = [
  { id: "robot",   label: "Box Bot",   stem: "Radio Bass",  wave: "sawtooth", pattern: [110, 0, 110, 0, 130.8, 0, 98, 110], startOn: true },
  { id: "owl",     label: "Owl",       stem: "Night Flute", wave: "sine",     pattern: [523.25, 0, 659.25, 587.33, 0, 783.99, 0, 659.25], startOn: true },
  { id: "frog",    label: "Frog",      stem: "Pond Pluck",  wave: "triangle", pattern: [0, 329.63, 0, 392, 0, 329.63, 440, 0], startOn: false },
  { id: "ghost",   label: "Ghost",     stem: "Mist Pad",    wave: "sine",     pattern: [261.63, 0, 0, 0, 293.66, 0, 0, 0], startOn: false },
  { id: "catcoat", label: "Catcoat",   stem: "Warm Chords", wave: "triangle", pattern: [392, 0, 0, 329.63, 0, 0, 349.23, 0], startOn: false },
  { id: "moon",    label: "Moon",      stem: "Glass Bell",  wave: "sine",     pattern: [0, 0, 880, 0, 0, 0, 783.99, 1046.5], startOn: false },
  { id: "ember",   label: "Ember",     stem: "Spark Arp",   wave: "square",   pattern: [440, 523.25, 659.25, 523.25, 440, 523.25, 783.99, 659.25], startOn: false },
  { id: "fox",     label: "Fox",       stem: "Wood Beat",   wave: "drum",     pattern: [1, 0, 2, 0, 1, 1, 2, 0], startOn: false }
];

/* ------------------------------------------------------------------ WEB AUDIO ENSEMBLE */
let audioCtx = null;
let noiseBuf = null;
let soundEnabled = true;

function ensureAudio() {
  if (!soundEnabled) return null;
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
    noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  return audioCtx;
}

function playStemStep(member, step) {
  if (!soundEnabled || !audioCtx || audioCtx.state !== "running" || !member.onStage) return;
  const ctx = audioCtx;
  const val = member.def.pattern[step % member.def.pattern.length];
  if (!val) return;
  const now = ctx.currentTime;

  if (member.def.wave === "drum") {
    if (val === 1) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.13);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g).connect(ctx.destination);
      osc.start(now); osc.stop(now + 0.18);
    } else {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass"; bp.frequency.value = 1800; bp.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      src.connect(bp).connect(g).connect(ctx.destination);
      src.start(now); src.stop(now + 0.12);
    }
    return;
  }

  const osc = ctx.createOscillator();
  const lp = ctx.createBiquadFilter();
  const g = ctx.createGain();
  osc.type = member.def.wave;
  osc.frequency.setValueAtTime(val, now);
  lp.type = "lowpass";
  lp.frequency.value = member.def.wave === "sawtooth" ? 420 : member.def.wave === "square" ? 1100 : 2400;

  const dur = member.def.id === "ghost" ? 0.95 : member.def.id === "moon" ? 0.65 : 0.28;
  const vol = member.def.id === "ember" ? 0.055 : member.def.wave === "sawtooth" ? 0.14 : 0.095;
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(vol, now + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0008, now + dur);

  osc.connect(lp).connect(g).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + dur + 0.04);
}

/* ------------------------------------------------------------------ SCENE SETUP */
const stageEl = document.getElementById("stage");
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
stageEl.append(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);

// IMA Lab asset builders from engine.js
const parts = window.createParts(THREE, renderer);
const structures = window.createStructures(THREE, parts);

// Lighting
const hemi = new THREE.HemisphereLight(0xbfd4ff, 0x223344, 0.78);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffc688, 1.55);
sun.position.set(8, 11, 7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 });
scene.add(sun);

const stageGlow = new THREE.PointLight(0xffcb80, 3.2, 8.5, 1.5);
stageGlow.position.set(0, 2.2, 0.4);
scene.add(stageGlow);

const beamPivot = new THREE.Group();
beamPivot.position.set(-3.3, 4.9, -2.5);
const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe4a0, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
const beamCone = new THREE.Mesh(new THREE.ConeGeometry(1.5, 7.5, 18, 1, true), beamMat);
beamCone.rotation.z = -Math.PI / 2;
beamCone.position.x = 3.75;
beamPivot.add(beamCone);
scene.add(beamPivot);

// Rippling sea + sculpted cove island
const seaMat = new THREE.MeshStandardMaterial({ color: "#17324e", roughness: 0.25, metalness: 0.18 });
const sea = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 0.4, 48), seaMat);
sea.position.y = -0.35;
sea.receiveShadow = true;
scene.add(sea);

const islandGroup = new THREE.Group();
scene.add(islandGroup);

const sandMat = new THREE.MeshStandardMaterial({ color: "#bfa37d", roughness: 0.92, flatShading: true });
const grassMat = new THREE.MeshStandardMaterial({ color: "#2f5752", roughness: 0.88, flatShading: true });

const baseSand = new THREE.Mesh(new THREE.CylinderGeometry(5.3, 6.2, 0.55, 11), sandMat);
baseSand.position.y = -0.08;
baseSand.receiveShadow = true;
islandGroup.add(baseSand);

const grassPlateau = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.9, 0.36, 10), grassMat);
grassPlateau.position.set(-0.2, 0.28, -0.3);
grassPlateau.receiveShadow = true;
islandGroup.add(grassPlateau);

// Lighthouse hill on back-left
const hill = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, 0.85, 8), grassMat);
hill.position.set(-3.3, 0.72, -2.5);
hill.receiveShadow = true;
islandGroup.add(hill);

// Wooden pier extending into the front cove
const pierMat = new THREE.MeshStandardMaterial({ color: "#7d5434", roughness: 0.8 });
const pier = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.14, 2.6), pierMat);
pier.position.set(1.6, 0.14, 4.7);
pier.castShadow = pier.receiveShadow = true;
islandGroup.add(pier);

// Floating fireflies around the cove
const flyCount = 90;
const flyPos = new Float32Array(flyCount * 3);
for (let i = 0; i < flyCount; i++) {
  const a = Math.random() * Math.PI * 2;
  const r = 1.6 + Math.random() * 4.5;
  flyPos.set([Math.cos(a) * r, 0.7 + Math.random() * 2.8, Math.sin(a) * r], i * 3);
}
const flyGeo = new THREE.BufferGeometry();
flyGeo.setAttribute("position", new THREE.BufferAttribute(flyPos, 3));
const flyMat = new THREE.PointsMaterial({ color: 0xffdc96, size: 0.09, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
const fireflies = new THREE.Points(flyGeo, flyMat);
scene.add(fireflies);

// Dynamic asset container (rebuilt cleanly whenever palette switches!)
const assetRoot = new THREE.Group();
scene.add(assetRoot);

let bandstandRecipe = null;
let lighthouseRecipe = null;
const charRecipes = new Map();
const cast = []; // { def, onStage, shorePos, stagePos, obj, cardEl, hopT, fromPos, toPos }
let activePalKey = "midnight";

function stagePositionFor(idx) {
  // Arc across the visible front & sides of the bandstand so performers are never hidden by the roof
  const a = -0.15 + (idx / (CAST_DEFS.length - 1)) * (Math.PI + 0.3);
  return new THREE.Vector3(Math.cos(a) * 1.18, 0.78, Math.sin(a) * 0.95 + 0.35);
}

function shorePositionFor(idx) {
  const pts = [
    [3.2, 0.45, 2.3], [3.8, 0.45, 0.2], [3.1, 0.45, -2.1], [0.8, 0.45, -3.2],
    [-1.4, 0.45, -3.3], [-3.4, 0.45, 0.4], [-2.5, 0.45, 2.7], [1.6, 0.22, 5.1]
  ];
  const [x, y, z] = pts[idx % pts.length];
  return new THREE.Vector3(x, y, z);
}

/* ------------------------------------------------------------------ BUILD FROM REAL RECIPES */
function rebuildWorld(palKey) {
  activePalKey = palKey;
  const pal = PALETTES[palKey];
  const C = pal.roles;

  scene.background = new THREE.Color(pal.sky);
  scene.fog = new THREE.Fog(pal.fog, 14, 34);
  seaMat.color.set(pal.sea);
  grassMat.color.set(pal.grass);
  sandMat.color.set(pal.sand);
  hemi.color.setHex(pal.light);
  hemi.intensity = pal.ambI;
  sun.color.setHex(pal.sun);
  sun.intensity = pal.sunI;
  beamMat.opacity = palKey === "montour" ? 0.04 : 0.15;

  // Clear previous rebuilt meshes
  while (assetRoot.children.length) assetRoot.remove(assetRoot.children[0]);

  // 1. Build transformed Bandstand from 01-bandstand.json (filter out original default band so OUR cast takes the stage!)
  const customBandstand = {
    ...bandstandRecipe,
    parts: bandstandRecipe.parts.filter(p => p.type !== "char")
  };
  const bandBuilt = structures.build(customBandstand, C);
  bandBuilt.root.position.set(0, 0.46, 0.15);
  bandBuilt.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  assetRoot.add(bandBuilt.root);

  // 2. Build transformed Lighthouse from hub-lighthouse.json on the cliff knoll
  const customLighthouse = {
    ...lighthouseRecipe,
    parts: lighthouseRecipe.parts.filter(p => p.type !== "char")
  };
  const lightBuilt = structures.build(customLighthouse, C);
  lightBuilt.root.position.set(-3.3, 1.12, -2.5);
  lightBuilt.root.scale.setScalar(0.82);
  lightBuilt.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  assetRoot.add(lightBuilt.root);

  // 3. Build all 8 Interaction Island characters from their JSON recipes via createParts().build()
  cast.forEach((m, idx) => {
    const recipe = charRecipes.get(m.def.id);
    const built = parts.build(recipe, C);
    built.root.scale.setScalar(0.76);
    built.root.traverse(o => {
      if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
      o.userData.castIndex = idx;
    });
    const pos = m.onStage ? m.stagePos : m.shorePos;
    built.root.position.copy(pos);
    built.root.lookAt(0, pos.y, 0.15);
    m.obj = built;
    m.hopT = 1;
    assetRoot.add(built.root);
  });
}

function toggleMember(idx, forceState = null) {
  const m = cast[idx];
  if (!m) return;
  const next = forceState === null ? !m.onStage : forceState;
  if (next === m.onStage) return;
  ensureAudio();
  m.onStage = next;
  m.fromPos = m.obj.root.position.clone();
  m.toPos = (next ? m.stagePos : m.shorePos).clone();
  m.hopT = 0;
  m.cardEl.classList.toggle("on-stage", next);
  m.cardEl.setAttribute("aria-pressed", String(next));
  updateStageCount();
}

function updateStageCount() {
  const count = cast.filter(m => m.onStage).length;
  document.getElementById("on-stage-count").textContent = String(count);
  stageGlow.intensity = 1.6 + count * 0.45;
}

/* ------------------------------------------------------------------ LOAD ASSETS & INIT */
async function init() {
  const [bRes, lRes, ...cRes] = await Promise.all([
    fetch("./assets/places/01-bandstand.json").then(r => r.json()),
    fetch("./assets/places/hub-lighthouse.json").then(r => r.json()),
    ...CAST_DEFS.map(d => fetch(`./assets/characters/${d.id}.json`).then(r => r.json()))
  ]);
  bandstandRecipe = bRes;
  lighthouseRecipe = lRes;
  CAST_DEFS.forEach((def, i) => charRecipes.set(def.id, cRes[i]));

  const castGrid = document.getElementById("cast-grid");
  CAST_DEFS.forEach((def, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cast-card" + (def.startOn ? " on-stage" : "");
    btn.setAttribute("aria-pressed", String(def.startOn));
    btn.innerHTML = `<img src="./assets/characters/png/${def.id}.png" alt="${def.label}"><span class="c-name">${def.label}</span><span class="c-role">${def.stem}</span>`;
    btn.addEventListener("click", () => toggleMember(idx));
    castGrid.append(btn);

    cast.push({
      def,
      onStage: def.startOn,
      shorePos: shorePositionFor(idx),
      stagePos: stagePositionFor(idx),
      obj: null,
      cardEl: btn,
      hopT: 1,
      fromPos: new THREE.Vector3(),
      toPos: new THREE.Vector3()
    });
  });

  rebuildWorld("midnight");
  updateStageCount();
  startBeatClock();
  animate();
}

/* ------------------------------------------------------------------ ORBIT + RAYCAST PICKING */
const orbit = { yaw: 0.38, pitch: 0.31, dist: 11.4, targetYaw: 0.38, targetPitch: 0.31, targetDist: 11.4 };
const targetPt = new THREE.Vector3(-0.35, 1.55, 0.05);
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let drag = null;

function setRay(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
}

function pickCast(e) {
  setRay(e);
  const roots = cast.map(m => m.obj?.root).filter(Boolean);
  const hit = raycaster.intersectObjects(roots, true)[0];
  return hit ? hit.object.userData.castIndex : null;
}

renderer.domElement.addEventListener("pointerdown", e => {
  if (e.button !== 0) return;
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  renderer.domElement.setPointerCapture(e.pointerId);
  stageEl.classList.add("dragging");
});

renderer.domElement.addEventListener("pointermove", e => {
  if (drag && e.pointerId === drag.id) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 5) drag.moved = true;
    drag.x = e.clientX; drag.y = e.clientY;
    orbit.targetYaw -= dx * 0.006;
    orbit.targetPitch = THREE.MathUtils.clamp(orbit.targetPitch + dy * 0.005, 0.18, 1.25);
    return;
  }
  const idx = pickCast(e);
  stageEl.classList.toggle("pointing", idx !== null);
});

renderer.domElement.addEventListener("pointerup", e => {
  if (!drag || e.pointerId !== drag.id) return;
  const wasClick = !drag.moved;
  drag = null;
  stageEl.classList.remove("dragging");
  if (wasClick) {
    const idx = pickCast(e);
    if (idx !== null) toggleMember(idx);
  }
});

renderer.domElement.addEventListener("wheel", e => {
  e.preventDefault();
  orbit.targetDist = THREE.MathUtils.clamp(orbit.targetDist + e.deltaY * 0.006, 5.5, 17);
}, { passive: false });

/* ------------------------------------------------------------------ UI CONTROLS */
document.querySelectorAll(".pal-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".pal-btn").forEach(b => b.classList.toggle("active", b === btn));
    rebuildWorld(btn.dataset.pal);
  });
});

document.getElementById("invite-all").addEventListener("click", () => {
  ensureAudio();
  cast.forEach((_, i) => toggleMember(i, true));
});
document.getElementById("clear-stage").addEventListener("click", () => {
  cast.forEach((_, i) => toggleMember(i, false));
});

const soundBtn = document.getElementById("sound-btn");
soundBtn.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  soundBtn.setAttribute("aria-pressed", String(soundEnabled));
  soundBtn.textContent = soundEnabled ? "Sound: ON" : "Sound: OFF";
  if (soundEnabled) ensureAudio();
});

/* ------------------------------------------------------------------ BEAT CLOCK & LOOP */
let beatStep = 0;
let beatPulse = 0;
const beatDot = document.getElementById("beat-indicator");

function startBeatClock() {
  const stepMs = (60 / 108 / 2) * 1000; // 108 BPM eighth notes
  setInterval(() => {
    beatPulse = 1;
    beatDot.classList.add("pulse");
    setTimeout(() => beatDot.classList.remove("pulse"), 90);
    cast.forEach(m => {
      if (m.onStage) playStemStep(m, beatStep);
    });
    beatStep++;
  }, stepMs);
}

function resize() {
  const w = stageEl.clientWidth || window.innerWidth;
  const h = stageEl.clientHeight || window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stageEl);
resize();

const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  beatPulse = Math.max(0, beatPulse - dt * 4.5);

  // Smooth orbit camera
  const k = 1 - Math.exp(-8 * dt);
  orbit.yaw += (orbit.targetYaw - orbit.yaw) * k;
  orbit.pitch += (orbit.targetPitch - orbit.pitch) * k;
  orbit.dist += (orbit.targetDist - orbit.dist) * k;
  camera.position.set(
    targetPt.x + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * orbit.dist,
    targetPt.y + Math.sin(orbit.pitch) * orbit.dist,
    targetPt.z + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * orbit.dist
  );
  camera.lookAt(targetPt);

  // Lighthouse sweep + firefly shimmer
  beamPivot.rotation.y = elapsed * 0.45;
  fireflies.rotation.y = elapsed * 0.06;
  fireflies.position.y = Math.sin(elapsed * 1.1) * 0.12;

  // Animate each character (hopping arc onto stage + dancing on beat!)
  cast.forEach((m, i) => {
    if (!m.obj) return;
    if (m.hopT < 1) {
      m.hopT = Math.min(1, m.hopT + dt * 2.1);
      const e = m.hopT < 0.5 ? 2 * m.hopT * m.hopT : 1 - Math.pow(-2 * m.hopT + 2, 2) / 2;
      m.obj.root.position.lerpVectors(m.fromPos, m.toPos, e);
      m.obj.root.position.y += Math.sin(m.hopT * Math.PI) * 1.15;
    } else if (m.onStage) {
      m.obj.root.position.y = m.stagePos.y + beatPulse * 0.14;
      m.obj.root.lookAt(0, m.stagePos.y, 0.15);
    } else {
      m.obj.root.position.y = m.shorePos.y;
    }
    parts.animate(m.obj, elapsed * (m.onStage ? 2.1 : 0.75) + i);
  });

  renderer.render(scene, camera);
}

init();
