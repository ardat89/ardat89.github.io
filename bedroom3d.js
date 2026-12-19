// Arda's 90s–00s Interactive Bedroom · Three.js WebGL2 + CSS3DRenderer
// Walk around a realistic textured late-90s / early-00s bedroom, interact with
// era props (blinds, lamps, lava lamp, boombox, retro CRT TV, plasma globe,
// ceiling light + glow-in-the-dark stars), and sit at the swivel chair to use
// the beige PC, 3D floppy disks, and live CRT monitor.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { CSS3DRenderer, CSS3DObject } from "three/addons/renderers/CSS3DRenderer.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import {
  rand, hardwoodFloorSet, woodSet, plasterSet, rugSet, plaidFabricSet,
  corkTexture, posterTexture, labelTexture, textPlate,
  createDigitalClockTexture, createTvScreenTexture, skateDeckTexture, windowSkyTexture
} from "./textures.js";
import { createRoomAudio } from "./room-audio.js";

/* ------------------------------------------------------------------ layout */
const ROOM = { w: 4.4, h: 2.85, d: 4.6 };
const EYE_H = 1.56;

// Computer desk anchor (desk surface is y = DESK.y)
const DESK = { x: -0.22, y: 0.74, z: -1.82, w: 1.54, d: 0.78 };
const CASE = { w: 0.48, h: 0.12, d: 0.40, z: -0.05 };
const FRONT_Z = CASE.z + CASE.d / 2;
const SLOT = { x: -0.07, y: 0.072, w: 0.142 };
const MON = { w: 0.42, h: 0.36, d: 0.07, z: 0.0 };
MON.y = CASE.h + 0.035 + MON.h / 2;
const MON_FRONT = MON.z + MON.d / 2;
const SCREEN = { w: 0.30, h: 0.225, y: MON.y + 0.014 };
const SCREEN_PX = { w: 800, h: 600 };
const DISK = { w: 0.105, t: 0.0045, d: 0.11 };
const LIFT = 0.075;

const DISK_COLORS = { about: "#ad7751", projects: "#446c53", contact: "#465c73" };
const HOMES = {
  about:    { x: 0.36, z: 0.05, ry: 0.24 },
  projects: { x: 0.50, z: 0.12, ry: -0.16 },
  contact:  { x: 0.37, z: 0.19, ry: 0.09 }
};
const DESK_BOUNDS = { minX: -0.64, maxX: 0.66, minZ: 0.02, maxZ: 0.32 };

// Walkable collision boxes in room XZ (minX, maxX, minZ, maxZ)
const COLLIDERS = [
  { minX: -1.12, maxX: 0.68, minZ: -2.30, maxZ: -1.26 }, // Desk + chair zone
  { minX: -2.20, maxX: -0.92, minZ: -0.68, maxZ: 2.08 }, // Nightstand + bed
  { minX: 1.48, maxX: 2.20, minZ: -1.55, maxZ: 1.65 }     // Bookshelf + TV stand
];

/* ------------------------------------------------------------------ helpers */
const ease = {
  inOut: k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
  out: k => 1 - Math.pow(1 - k, 3),
  in: k => k * k * k
};
const damp = (a, b, lambda, dt) => THREE.MathUtils.lerp(a, b, 1 - Math.exp(-lambda * dt));
const clamp = THREE.MathUtils.clamp;
const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

async function fontsReady() {
  if (!document.fonts?.load) return;
  await Promise.race([
    document.fonts.load('700 108px Caveat'),
    new Promise(resolve => setTimeout(resolve, 1400))
  ]).catch(() => {});
}

/* ------------------------------------------------------------------ post FX */
const FinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    resolution: { value: new THREE.Vector2(1, 1) }
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float time;
    uniform vec2 resolution;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      vec2 off = c * (0.0008 + r2 * 0.0035);
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      col *= mix(1.0, 0.62, smoothstep(0.14, 0.72, r2 * 1.7));
      float n = hash(vUv * resolution + fract(time * 13.7) * 91.0) - 0.5;
      col += n * 0.013 * (0.45 + dot(col, vec3(0.33)));
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `
};

/* ------------------------------------------------------------------ main */
export async function createBedroom3D({ stage, screen, reducedMotion, onInsert, onEject, isBusy }) {
  await fontsReady();

  const roomAudio = createRoomAudio();

  /* renderer + scene */
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.domElement.className = "stage-canvas";
  renderer.domElement.setAttribute("aria-hidden", "true");

  const cssRenderer = new CSS3DRenderer();
  cssRenderer.domElement.className = "stage-css";

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#141118");
  scene.fog = new THREE.Fog("#17131a", 5.5, 13.5);
  const cssScene = new THREE.Scene();

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.24;

  const camera = new THREE.PerspectiveCamera(56, 1, 0.03, 25);
  RectAreaLightUniformsLib.init();

  const shadow = (m, cast = true, recv = true) => { m.castShadow = cast; m.receiveShadow = recv; return m; };

  /* shared procedural PBR materials */
  const floorTex = hardwoodFloorSet();
  const oakTex = woodSet(21, "#7b502c");
  const darkWoodTex = woodSet(43, "#4c2f1b", "rgba(18,8,3,0.22)", "rgba(155,102,58,0.08)");
  const wallTex = plasterSet("#cfc6b2", 77);
  const accentWallTex = plasterSet("#8fa0a4", 91); // muted late-90s dusty slate-teal accent wall behind desk
  const ceilTex = plasterSet("#ddd7c9", 112);
  const rugTex = rugSet();
  const plaidTex = plaidFabricSet();

  const matOak = new THREE.MeshStandardMaterial({ map: oakTex.map, bumpMap: oakTex.bumpMap, bumpScale: 0.008, roughness: 0.52 });
  const matDarkWood = new THREE.MeshStandardMaterial({ map: darkWoodTex.map, bumpMap: darkWoodTex.bumpMap, bumpScale: 0.009, roughness: 0.56 });
  const matTrim = new THREE.MeshStandardMaterial({ color: "#e5decb", roughness: 0.58 });
  const matBrass = new THREE.MeshStandardMaterial({ color: "#cfa552", metalness: 0.85, roughness: 0.3 });
  const matChrome = new THREE.MeshStandardMaterial({ color: "#cfd5db", metalness: 0.92, roughness: 0.22 });
  const matDarkPlastic = new THREE.MeshStandardMaterial({ color: "#212328", roughness: 0.48, metalness: 0.12 });
  const matBeige = new THREE.MeshPhysicalMaterial({ color: "#dfd0ac", roughness: 0.5, clearcoat: 0.16, clearcoatRoughness: 0.52 });
  const matBeigeDark = new THREE.MeshPhysicalMaterial({ color: "#c5b48e", roughness: 0.58 });
  const matBeigeLight = new THREE.MeshPhysicalMaterial({ color: "#eee3c8", roughness: 0.46, clearcoat: 0.18 });
  const matCharcoal = new THREE.MeshStandardMaterial({ color: "#1c1a17", roughness: 0.8 });
  const matTube = new THREE.MeshStandardMaterial({ color: "#3d3730", roughness: 0.75 });

  /* -------------------------------------------------------------- interactive registry */
  const interactives = [];
  function registerInteractive(object, { id, label, actionLabel, onUse, deskAllowed = false, getLabel = null }) {
    const entry = { object, id, label, actionLabel, onUse, deskAllowed, getLabel };
    object.traverse(child => { child.userData.interactive = entry; });
    interactives.push(entry);
    return entry;
  }

  /* -------------------------------------------------------------- room architecture */
  const roomGroup = new THREE.Group();
  scene.add(roomGroup);

  // Hardwood floor
  const floor = shadow(new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM.w, ROOM.d),
    new THREE.MeshStandardMaterial({
      map: floorTex.map, bumpMap: floorTex.bumpMap, bumpScale: 0.012,
      roughnessMap: floorTex.roughnessMap, roughness: 0.68, metalness: 0.05
    })
  ), false, true);
  floor.rotation.x = -Math.PI / 2;
  roomGroup.add(floor);

  // 90s woven geometric rug
  const rug = shadow(new THREE.Mesh(
    new RoundedBoxGeometry(1.95, 0.012, 1.55, 2, 0.004),
    new THREE.MeshStandardMaterial({ map: rugTex.map, bumpMap: rugTex.bumpMap, bumpScale: 0.015, roughness: 0.94 })
  ), false, true);
  rug.position.set(0.18, 0.006, 0.35);
  rug.rotation.y = 0.025;
  roomGroup.add(rug);

  // Ceiling
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM.w, ROOM.d),
    new THREE.MeshStandardMaterial({ map: ceilTex.map, bumpMap: ceilTex.bumpMap, bumpScale: 0.006, roughness: 0.92 })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = ROOM.h;
  roomGroup.add(ceiling);

  // Walls (back accent wall behind desk, warm cream-sage other walls)
  const matWallMain = new THREE.MeshStandardMaterial({ map: wallTex.map, bumpMap: wallTex.bumpMap, bumpScale: 0.009, roughness: 0.88 });
  const matWallAccent = new THREE.MeshStandardMaterial({ map: accentWallTex.map, bumpMap: accentWallTex.bumpMap, bumpScale: 0.009, roughness: 0.86 });

  const backWall = shadow(new THREE.Mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.h), matWallAccent), false, true);
  backWall.position.set(0, ROOM.h / 2, -ROOM.d / 2);
  roomGroup.add(backWall);

  const frontWall = shadow(new THREE.Mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.h), matWallMain), false, true);
  frontWall.rotation.y = Math.PI;
  frontWall.position.set(0, ROOM.h / 2, ROOM.d / 2);
  roomGroup.add(frontWall);

  const rightWall = shadow(new THREE.Mesh(new THREE.PlaneGeometry(ROOM.d, ROOM.h), matWallMain), false, true);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(ROOM.w / 2, ROOM.h / 2, 0);
  roomGroup.add(rightWall);

  // Left wall with window recess (4 panels around window at z = -0.88, y = 1.62, w = 1.32, h = 1.22)
  const leftWallGroup = new THREE.Group();
  leftWallGroup.position.x = -ROOM.w / 2;
  leftWallGroup.rotation.y = Math.PI / 2;
  const addLeftSeg = (cx, cy, w, h) => {
    const m = shadow(new THREE.Mesh(new THREE.PlaneGeometry(w, h), matWallMain), false, true);
    m.position.set(cx, cy, 0);
    leftWallGroup.add(m);
  };
  // In leftWallGroup local X: +x corresponds to -worldZ (window center at localX = +0.88)
  addLeftSeg(-1.04, ROOM.h / 2, 2.52, ROOM.h); // front section
  addLeftSeg(1.92, ROOM.h / 2, 0.76, ROOM.h);  // back corner section
  addLeftSeg(0.88, 0.505, 1.32, 1.01);         // below window
  addLeftSeg(0.88, 2.54, 1.32, 0.62);          // above window
  roomGroup.add(leftWallGroup);

  // Baseboards & crown molding
  const addTrimBar = (x, y, z, w, h, d) => {
    const m = shadow(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matTrim), false, true);
    m.position.set(x, y, z);
    roomGroup.add(m);
  };
  addTrimBar(0, 0.055, -ROOM.d / 2 + 0.012, ROOM.w, 0.11, 0.024);
  addTrimBar(0, 0.055, ROOM.d / 2 - 0.012, ROOM.w, 0.11, 0.024);
  addTrimBar(-ROOM.w / 2 + 0.012, 0.055, 0, 0.024, 0.11, ROOM.d);
  addTrimBar(ROOM.w / 2 - 0.012, 0.055, 0, 0.024, 0.11, ROOM.d);
  addTrimBar(0, ROOM.h - 0.03, -ROOM.d / 2 + 0.015, ROOM.w, 0.06, 0.03);
  addTrimBar(0, ROOM.h - 0.03, ROOM.d / 2 - 0.015, ROOM.w, 0.06, 0.03);
  addTrimBar(-ROOM.w / 2 + 0.015, ROOM.h - 0.03, 0, 0.03, 0.06, ROOM.d);
  addTrimBar(ROOM.w / 2 - 0.015, ROOM.h - 0.03, 0, 0.03, 0.06, ROOM.d);

  /* -------------------------------------------------------------- window + working venetian blinds */
  const winGroup = new THREE.Group();
  winGroup.position.set(-ROOM.w / 2, 1.62, -0.88);
  winGroup.rotation.y = Math.PI / 2;
  roomGroup.add(winGroup);

  // Sunset twilight sky backdrop behind window
  const skyPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.4),
    new THREE.MeshBasicMaterial({ map: windowSkyTexture() })
  );
  skyPlane.position.z = -0.14;
  winGroup.add(skyPlane);

  // Window frame & sill
  const frameTop = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.06, 0.14), matTrim));
  frameTop.position.set(0, 0.62, -0.02);
  const frameBot = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.055, 0.18), matTrim));
  frameBot.position.set(0, -0.62, 0.01);
  const frameL = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.28, 0.14), matTrim));
  frameL.position.set(-0.67, 0, -0.02);
  const frameR = frameL.clone();
  frameR.position.x = 0.67;
  const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.2, 0.03), matTrim);
  mullionV.position.set(0, 0, -0.07);
  const mullionH = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.03, 0.03), matTrim);
  mullionH.position.set(0, 0.08, -0.07);
  winGroup.add(frameTop, frameBot, frameL, frameR, mullionV, mullionH);

  // Interactive Venetian Blinds (16 aluminum slats)
  const blindsGroup = new THREE.Group();
  blindsGroup.position.set(0, 0, 0.025);
  const blindValance = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.05, 0.05), matTrim);
  blindValance.position.y = 0.56;
  blindsGroup.add(blindValance);
  const slatMat = new THREE.MeshStandardMaterial({ color: "#ece6d6", roughness: 0.42, metalness: 0.15 });
  const blindSlats = [];
  for (let i = 0; i < 16; i++) {
    const slat = shadow(new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.006, 0.052), slatMat), true, false);
    slat.position.y = 0.49 - i * 0.068;
    blindsGroup.add(slat);
    blindSlats.push(slat);
  }
  // Invisible click hitbox covering the blinds
  const blindHit = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.18, 0.09), new THREE.MeshBasicMaterial({ visible: false }));
  blindsGroup.add(blindHit);
  winGroup.add(blindsGroup);

  let blindsOpen = true;
  registerInteractive(blindsGroup, {
    id: "blinds",
    label: "Venetian Blinds",
    getLabel: () => blindsOpen ? "Venetian Blinds · Close blinds" : "Venetian Blinds · Open blinds",
    onUse: () => {
      blindsOpen = !blindsOpen;
      roomAudio.blindsRattle();
    }
  });

  /* -------------------------------------------------------------- ceiling dome lamp & glow stars */
  const ceilLampGroup = new THREE.Group();
  ceilLampGroup.position.set(0, ROOM.h - 0.04, 0);
  const ceilRing = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.04, 32), matBrass);
  const ceilDomeMat = new THREE.MeshStandardMaterial({ color: "#fff5df", emissive: "#ffdca8", emissiveIntensity: 1.5, roughness: 0.35 });
  const ceilDome = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), ceilDomeMat);
  ceilDome.position.y = -0.01;
  ceilLampGroup.add(ceilRing, ceilDome);
  roomGroup.add(ceilLampGroup);

  // Glow-in-the-dark ceiling stars (peak 90s nostalgia — glow bright when room light is off!)
  const starCount = 65;
  const starGeo = new THREE.CircleGeometry(0.028, 5);
  const starMat = new THREE.MeshBasicMaterial({ color: "#8fffa8", transparent: true, opacity: 0.14 });
  const starMesh = new THREE.InstancedMesh(starGeo, starMat, starCount);
  const sr = rand(999);
  const sm = new THREE.Matrix4();
  const sq = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
  for (let i = 0; i < starCount; i++) {
    const sx = (sr() - 0.5) * (ROOM.w - 0.5);
    const sz = (sr() - 0.5) * (ROOM.d - 0.5);
    if (Math.hypot(sx, sz) < 0.35) continue;
    const sc = 0.55 + sr() * 1.1;
    sm.compose(new THREE.Vector3(sx, ROOM.h - 0.004, sz), sq, new THREE.Vector3(sc, sc, 1));
    starMesh.setMatrixAt(i, sm);
  }
  roomGroup.add(starMesh);

  /* -------------------------------------------------------------- bedroom door & wall light switch */
  const doorGroup = new THREE.Group();
  doorGroup.position.set(0.55, 1.05, ROOM.d / 2 - 0.02);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.02, 2.16, 0.05), matTrim);
  const doorPanel = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.90, 2.08, 0.045), matOak), false, true);
  doorPanel.position.z = -0.01;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 16), matBrass);
  knob.position.set(-0.35, -0.05, -0.06);
  // "ON AIR" door hanger
  const hanger = new THREE.Mesh(
    new THREE.PlaneGeometry(0.09, 0.22),
    new THREE.MeshStandardMaterial({ map: textPlate("ON AIR", 128, 300, { bg: "#9e2d26", fg: "#f6ebd4", font: "700 32px ui-monospace, monospace" }), roughness: 0.7 })
  );
  hanger.rotation.y = Math.PI;
  hanger.position.set(-0.35, -0.18, -0.055);
  doorGroup.add(doorFrame, doorPanel, knob, hanger);
  roomGroup.add(doorGroup);

  // Interactive Wall Light Switch next to door
  let ceilingLightOn = true;
  const switchGroup = new THREE.Group();
  switchGroup.position.set(-0.18, 1.24, ROOM.d / 2 - 0.015);
  const swPlate = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.13, 0.012), matTrim);
  const swRocker = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.048, 0.018), matBeigeLight);
  swRocker.position.z = -0.008;
  swRocker.rotation.x = 0.22;
  switchGroup.add(swPlate, swRocker);
  roomGroup.add(switchGroup);
  registerInteractive(switchGroup, {
    id: "light-switch",
    label: "Wall Light Switch",
    getLabel: () => ceilingLightOn ? "Wall Switch · Dim ceiling light (glow stars!)" : "Wall Switch · Turn ceiling light on",
    onUse: () => {
      ceilingLightOn = !ceilingLightOn;
      swRocker.rotation.x = ceilingLightOn ? 0.22 : -0.22;
      roomAudio.switchClick();
    }
  });

  /* -------------------------------------------------------------- lights */
  const hemi = new THREE.HemisphereLight("#c9d4ef", "#463120", 0.42);
  scene.add(hemi);

  // Warm overhead bedroom dome light
  const ceilingLight = new THREE.PointLight("#ffe3b8", 4.2, 8.5, 1.5);
  ceilingLight.position.set(0, ROOM.h - 0.22, 0.1);
  scene.add(ceilingLight);

  // Golden-hour late-afternoon sunlight streaming through the left window!
  const sunLight = new THREE.DirectionalLight("#ffb770", 2.8);
  sunLight.position.set(-4.2, 2.7, -1.2);
  sunLight.target.position.set(0.3, 0.4, -0.6);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunLight.shadow.camera, { left: -3.2, right: 3.2, top: 3.2, bottom: -3.2, near: 0.5, far: 10 });
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.02;
  scene.add(sunLight, sunLight.target);

  // Warm task light from the desk lamp (interactive!)
  let deskLampOn = true;
  const deskLampLight = new THREE.PointLight("#ffca84", 1.8, 3.2, 1.7);
  deskLampLight.position.set(DESK.x - 0.52, DESK.y + 0.42, DESK.z - 0.12);
  scene.add(deskLampLight);

  // Phosphor CRT screen glow
  const screenLight = new THREE.RectAreaLight("#9cf5b5", 0.5, SCREEN.w, SCREEN.h);
  screenLight.position.set(DESK.x, DESK.y + SCREEN.y, DESK.z + MON_FRONT + 0.015);
  screenLight.lookAt(DESK.x, DESK.y + SCREEN.y, DESK.z + 3);
  scene.add(screenLight);

  // Lava lamp warm magenta-amber glow on the nightstand
  let lavaLampOn = true;
  const lavaLight = new THREE.PointLight("#ff5b3c", 0.9, 2.2, 1.8);
  lavaLight.position.set(-1.84, 0.72, -0.42);
  scene.add(lavaLight);

  // Retro CRT TV dynamic light
  const tvLight = new THREE.PointLight("#8a74ff", 0.8, 2.8, 1.8);
  tvLight.position.set(1.45, 0.85, 0.85);
  scene.add(tvLight);

  // Mini Plasma Globe soft purple glow on bookshelf
  const boltLight = new THREE.PointLight("#a068ff", 0.75, 2.0, 1.8);
  boltLight.position.set(1.75, 1.24, -0.58);
  scene.add(boltLight);

  /* -------------------------------------------------------------- COMPUTER DESK & 90s PC */
  const deskRoot = new THREE.Group();
  deskRoot.position.set(DESK.x, DESK.y, DESK.z);
  scene.add(deskRoot);

  // Oak desk tabletop, side pedestal drawers, left panel, back panel
  const tabletop = shadow(new THREE.Mesh(new RoundedBoxGeometry(DESK.w, 0.04, DESK.d, 3, 0.008), matOak));
  tabletop.position.y = -0.02;
  deskRoot.add(tabletop);

  const leftPanel = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.04, DESK.y - 0.04, DESK.d - 0.06), matOak));
  leftPanel.position.set(-DESK.w / 2 + 0.05, -(DESK.y - 0.04) / 2 - 0.04, 0);
  deskRoot.add(leftPanel);

  const modesty = shadow(new THREE.Mesh(new THREE.BoxGeometry(DESK.w - 0.14, 0.42, 0.025), matDarkWood));
  modesty.position.set(0, -0.25, -DESK.d / 2 + 0.05);
  deskRoot.add(modesty);

  // Right 3-drawer pedestal
  const ped = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.38, DESK.y - 0.04, DESK.d - 0.08), matOak));
  ped.position.set(DESK.w / 2 - 0.21, -(DESK.y - 0.04) / 2 - 0.04, 0);
  deskRoot.add(ped);
  for (let i = 0; i < 3; i++) {
    const df = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.18, 0.02, 2, 0.004), matOak));
    df.position.set(DESK.w / 2 - 0.21, -0.15 - i * 0.21, DESK.d / 2 - 0.03);
    const handle = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.015, 0.022, 2, 0.004), matBrass);
    handle.position.set(DESK.w / 2 - 0.21, -0.15 - i * 0.21, DESK.d / 2 - 0.01);
    deskRoot.add(df, handle);
  }

  // Desk hutch shelf above monitor? Put a sleek side shelf on upper back wall instead so corkboard shines!
  const corkBoard = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.60, 0.025), matOak), false, true);
  corkBoard.position.set(DESK.x, 1.66, -ROOM.d / 2 + 0.02);
  const corkFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.90, 0.54),
    new THREE.MeshStandardMaterial({ map: corkTexture(), roughness: 0.92 })
  );
  corkFace.position.z = 0.014;
  corkBoard.add(corkFace);
  scene.add(corkBoard);

  // Articulated 90s Desk Lamp (left side of desk, interactive in both walk & desk mode!)
  const deskLampGroup = new THREE.Group();
  deskLampGroup.position.set(-0.58, 0, -0.18);
  const lampBase = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.024, 24), matDarkPlastic));
  lampBase.position.y = 0.012;
  const arm1 = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.30, 12), matChrome));
  arm1.position.set(-0.02, 0.15, -0.02);
  arm1.rotation.z = 0.22;
  const arm2 = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 12), matChrome));
  arm2.position.set(0.04, 0.36, 0.04);
  arm2.rotation.z = -0.58;
  arm2.rotation.x = 0.35;
  const shadeMat = new THREE.MeshPhysicalMaterial({ color: "#1d513b", roughness: 0.28, clearcoat: 0.65 });
  const shade = shadow(new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.12, 24, 1, true), shadeMat));
  shade.position.set(0.11, 0.41, 0.08);
  shade.rotation.z = -0.55;
  shade.rotation.x = 0.35;
  const bulbMat = new THREE.MeshStandardMaterial({ color: "#fff6dd", emissive: "#ffd591", emissiveIntensity: 3.0 });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.028, 16, 16), bulbMat);
  bulb.position.set(0.10, 0.39, 0.08);
  deskLampGroup.add(lampBase, arm1, arm2, shade, bulb);
  deskRoot.add(deskLampGroup);

  registerInteractive(deskLampGroup, {
    id: "desk-lamp",
    label: "Desk Lamp",
    deskAllowed: true,
    getLabel: () => deskLampOn ? "Desk Lamp · Switch off" : "Desk Lamp · Switch on",
    onUse: () => {
      deskLampOn = !deskLampOn;
      roomAudio.switchClick();
    }
  });

  // Beige 90s PC Case + CRT Monitor + Floppy Drive
  const pcGroup = new THREE.Group();
  deskRoot.add(pcGroup);

  const driveLedMat = new THREE.MeshStandardMaterial({ color: "#2c3026", emissive: "#4cff3a", emissiveIntensity: 0 });
  const powerLedMat = new THREE.MeshStandardMaterial({ color: "#2b3a22", emissive: "#7dff5a", emissiveIntensity: 2.2 });

  const caseMesh = shadow(new THREE.Mesh(new RoundedBoxGeometry(CASE.w, CASE.h, CASE.d, 3, 0.012), matBeige));
  caseMesh.position.set(0, CASE.h / 2, CASE.z);
  pcGroup.add(caseMesh);

  const bay = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.235, 0.05, 0.006, 2, 0.002), matBeigeDark));
  bay.position.set(SLOT.x + 0.035, SLOT.y, FRONT_Z + 0.002);
  pcGroup.add(bay);

  const slotMesh = new THREE.Mesh(new THREE.BoxGeometry(SLOT.w, 0.009, 0.004), matCharcoal);
  slotMesh.position.set(SLOT.x, SLOT.y, FRONT_Z + 0.0045);
  pcGroup.add(slotMesh);

  const slotGlowMat = new THREE.MeshBasicMaterial({ color: "#8bf4ad", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const slotGlow = new THREE.Mesh(new THREE.PlaneGeometry(SLOT.w + 0.02, 0.024), slotGlowMat);
  slotGlow.position.set(SLOT.x, SLOT.y, FRONT_Z + 0.0068);
  pcGroup.add(slotGlow);

  const driveLed = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.011, 0.004), driveLedMat);
  driveLed.position.set(SLOT.x + 0.093, SLOT.y, FRONT_Z + 0.0055);
  pcGroup.add(driveLed);

  const ejectButton = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.014, 0.01, 2, 0.003), matBeigeLight));
  ejectButton.position.set(SLOT.x + 0.125, SLOT.y, FRONT_Z + 0.006);
  ejectButton.userData.restZ = ejectButton.position.z;
  pcGroup.add(ejectButton);

  for (let i = 0; i < 9; i++) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.055, 0.003), matTube);
    vent.position.set(0.105 + i * 0.011, 0.062, FRONT_Z + 0.001);
    pcGroup.add(vent);
  }
  const powerButton = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.028, 0.018, 0.01, 2, 0.003), matBeigeLight));
  powerButton.position.set(0.19, 0.025, FRONT_Z + 0.004);
  const powerLed = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.004, 12), powerLedMat);
  powerLed.rotation.x = Math.PI / 2;
  powerLed.position.set(0.15, 0.025, FRONT_Z + 0.002);
  const caseBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.062, 0.013), new THREE.MeshStandardMaterial({ map: textPlate("ARDA·98", 320, 64), roughness: 0.6 }));
  caseBadge.position.set(-0.19, 0.025, FRONT_Z + 0.0012);
  pcGroup.add(powerButton, powerLed, caseBadge);

  // CRT Monitor
  const stand = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.035, 32), matBeigeDark));
  stand.position.set(0, CASE.h + 0.0175, MON.z - 0.06);
  const bezel = shadow(new THREE.Mesh(new RoundedBoxGeometry(MON.w, MON.h, MON.d, 4, 0.022), matBeige));
  bezel.position.set(0, MON.y, MON.z);
  const backGeo = new THREE.BoxGeometry(0.38, 0.32, 0.25);
  const bPos = backGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    if (bPos.getZ(i) < 0) {
      bPos.setX(i, bPos.getX(i) * 0.6);
      bPos.setY(i, bPos.getY(i) * 0.6 - 0.02);
    }
  }
  backGeo.computeVertexNormals();
  const monBack = shadow(new THREE.Mesh(backGeo, matBeigeDark));
  monBack.position.set(0, MON.y - 0.005, MON.z - MON.d / 2 - 0.125);
  const surround = new THREE.Mesh(new THREE.ShapeGeometry(roundedRectShape(SCREEN.w + 0.03, SCREEN.h + 0.03, 0.018), 6), matTube);
  surround.position.set(0, SCREEN.y, MON_FRONT + 0.0008);
  const glassMat = new THREE.MeshPhysicalMaterial({ color: "#06120b", emissive: "#1f5a35", emissiveIntensity: 0.15, roughness: 0.15, clearcoat: 1 });
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(roundedRectShape(SCREEN.w, SCREEN.h, 0.012), 6), glassMat);
  glass.position.set(0, SCREEN.y, MON_FRONT + 0.0014);
  const monBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.075, 0.014), new THREE.MeshStandardMaterial({ map: textPlate("FLOPPY DESK", 400, 76), roughness: 0.6 }));
  monBadge.position.set(-0.14, MON.y - MON.h / 2 + 0.03, MON_FRONT + 0.0008);
  const monLed = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.004, 12), powerLedMat);
  monLed.rotation.x = Math.PI / 2;
  monLed.position.set(0.165, MON.y - MON.h / 2 + 0.03, MON_FRONT + 0.002);
  pcGroup.add(stand, bezel, monBack, surround, glass, monBadge, monLed);

  // Twin Beige Desktop Speakers flanking the PC
  for (const side of [-1, 1]) {
    const spk = new THREE.Group();
    spk.position.set(side * 0.35, 0.095, -0.07);
    spk.rotation.y = -side * 0.24;
    const sBox = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.105, 0.19, 0.11, 3, 0.012), matBeige));
    const sGrille = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.125, 0.008), matTube);
    sGrille.position.set(0, 0.015, 0.053);
    const sKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 12), matBeigeDark);
    sKnob.rotation.x = Math.PI / 2;
    sKnob.position.set(0.022, -0.068, 0.055);
    spk.add(sBox, sGrille, sKnob);
    if (side === 1) {
      const sLed = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 8, 8), powerLedMat);
      sLed.position.set(-0.025, -0.068, 0.055);
      spk.add(sLed);
    }
    deskRoot.add(spk);
  }

  // Live CRT screen mounted in world space via CSS3DObject
  const crt = document.createElement("div");
  crt.className = "crt";
  crt.style.width = `${SCREEN_PX.w}px`;
  crt.style.height = `${SCREEN_PX.h}px`;
  crt.append(screen);
  const crtObject = new CSS3DObject(crt);
  crtObject.position.set(DESK.x, DESK.y + SCREEN.y, DESK.z + MON_FRONT + 0.0022);
  crtObject.scale.setScalar(SCREEN.w / SCREEN_PX.w);
  cssScene.add(crtObject);

  // Beige mechanical keyboard + ball mouse + mousepad
  const keyboard = new THREE.Group();
  keyboard.position.set(-0.08, 0, 0.26);
  keyboard.rotation.x = 0.04;
  deskRoot.add(keyboard);
  const kbBase = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.022, 0.138, 3, 0.008), matBeige));
  kbBase.position.y = 0.011;
  keyboard.add(kbBase);
  const keyGeo = new RoundedBoxGeometry(0.0195, 0.01, 0.0195, 2, 0.003);
  const cols = 17, rows = 5;
  const keys = new THREE.InstancedMesh(keyGeo, new THREE.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0.15 }), cols * rows);
  keys.castShadow = keys.receiveShadow = true;
  const km = new THREE.Matrix4();
  const keyL = new THREE.Color("#efe4ca"), keyD = new THREE.Color("#b8a782");
  let ki = 0;
  for (let rIdx = 0; rIdx < rows; rIdx++) {
    for (let c = 0; c < cols; c++) {
      const isSpace = rIdx === 4 && c >= 4 && c <= 11;
      km.makeTranslation(-0.184 + c * 0.023 + (rIdx % 2) * 0.004, 0.026, -0.048 + rIdx * 0.023);
      if (isSpace) km.scale(new THREE.Vector3(0.0001, 0.0001, 0.0001));
      keys.setMatrixAt(ki, km);
      keys.setColorAt(ki, c > 13 || c === 0 || rIdx === 4 ? keyD : keyL);
      ki++;
    }
  }
  const spacebar = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.01, 0.0195, 2, 0.003), matBeigeLight));
  spacebar.position.set(-0.184 + 7.5 * 0.023, 0.026, -0.048 + 4 * 0.023);
  keyboard.add(keys, spacebar);

  // Mousepad + beige 2-button ball mouse
  const pad = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.004, 0.16, 2, 0.002), new THREE.MeshStandardMaterial({ color: "#1d3d42", roughness: 0.9 })), false, true);
  pad.position.set(0.22, 0.002, 0.27);
  const mouse = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.056, 0.026, 0.088, 3, 0.012), matBeige));
  mouse.position.set(0.22, 0.016, 0.27);
  mouse.rotation.y = -0.14;
  deskRoot.add(pad, mouse);

  // Coffee mug on left of desk
  const mugPts = [[0, 0], [0.032, 0], [0.034, 0.004], [0.035, 0.085], [0.031, 0.085], [0.03, 0.008], [0, 0.008]].map(([x, y]) => new THREE.Vector2(x, y));
  const mug = new THREE.Group();
  const mugMat = new THREE.MeshPhysicalMaterial({ color: "#8c352c", roughness: 0.32, clearcoat: 0.75 });
  mug.add(shadow(new THREE.Mesh(new THREE.LatheGeometry(mugPts, 32), mugMat)));
  const mHandle = shadow(new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0055, 10, 20, Math.PI), mugMat));
  mHandle.rotation.z = -Math.PI / 2;
  mHandle.position.set(0.034, 0.042, 0);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.03, 24), new THREE.MeshPhysicalMaterial({ color: "#1a0d06", roughness: 0.1, clearcoat: 1 }));
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.y = 0.072;
  mug.add(mHandle, coffee);
  mug.position.set(-0.54, 0, 0.20);
  mug.rotation.y = 2.2;
  deskRoot.add(mug);

  // 3 Interactive 3D Floppy Disks on the desk!
  const diskBody = new RoundedBoxGeometry(DISK.w, DISK.t, DISK.d, 2, 0.0018);
  const shutterGeo = new THREE.BoxGeometry(DISK.w * 0.5, DISK.t + 0.0012, DISK.d * 0.36);
  const shutterHoleGeo = new THREE.BoxGeometry(DISK.w * 0.11, DISK.t + 0.0016, DISK.d * 0.2);
  const labelGeo = new THREE.PlaneGeometry(DISK.w * 0.82, DISK.d * 0.44);
  const notchGeo = new THREE.BoxGeometry(0.007, DISK.t + 0.0006, 0.007);
  const disks = {};

  for (const section of Object.keys(HOMES)) {
    const outer = new THREE.Group();
    const inner = new THREE.Group();
    outer.add(inner);
    const plastic = new THREE.MeshPhysicalMaterial({ color: DISK_COLORS[section], roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.3, emissive: "#000000" });
    inner.add(shadow(new THREE.Mesh(diskBody, plastic)));
    const shutter = shadow(new THREE.Mesh(shutterGeo, matChrome));
    shutter.position.set(DISK.w * 0.05, 0, -DISK.d / 2 + DISK.d * 0.18 - 0.0005);
    const hole = new THREE.Mesh(shutterHoleGeo, matCharcoal);
    hole.position.set(DISK.w * 0.12, 0, -DISK.d / 2 + DISK.d * 0.16);
    const label = new THREE.Mesh(labelGeo, new THREE.MeshStandardMaterial({ map: labelTexture(section), roughness: 0.85 }));
    label.rotation.x = -Math.PI / 2;
    label.position.set(0, DISK.t / 2 + 0.0004, DISK.d * 0.22);
    const notch = new THREE.Mesh(notchGeo, matCharcoal);
    notch.position.set(DISK.w / 2 - 0.009, 0, DISK.d / 2 - 0.009);
    inner.add(shutter, hole, label, notch);

    const home = HOMES[section];
    outer.position.set(home.x, DISK.t / 2, home.z);
    inner.rotation.y = home.ry;
    outer.traverse(o => { o.userData.section = section; });
    deskRoot.add(outer);
    disks[section] = {
      section, outer, inner, plastic,
      mode: "rest",
      rest: new THREE.Vector3(home.x, DISK.t / 2, home.z),
      target: new THREE.Vector3(),
      prev: outer.position.clone(),
      hover: 0,
      token: 0
    };
  }

  /* -------------------------------------------------------------- 90s SWIVEL OFFICE CHAIR */
  const chairGroup = new THREE.Group();
  const CHAIR_REST = { x: DESK.x - 0.04, z: DESK.z + 0.86, ry: Math.PI + 0.22 };
  chairGroup.position.set(CHAIR_REST.x, 0, CHAIR_REST.z);
  chairGroup.rotation.y = CHAIR_REST.ry;
  scene.add(chairGroup);

  const chairFabric = new THREE.MeshStandardMaterial({ color: "#283642", roughness: 0.9 });
  const gasLift = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.36, 16), matDarkPlastic));
  gasLift.position.y = 0.24;
  chairGroup.add(gasLift);
  // 5-star caster legs
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.025, 0.27), matDarkPlastic));
    leg.position.set(Math.sin(a) * 0.13, 0.075, Math.cos(a) * 0.13);
    leg.rotation.y = a;
    leg.rotation.x = 0.14;
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.022, 12), matCharcoal);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(Math.sin(a) * 0.25, 0.025, Math.cos(a) * 0.25);
    chairGroup.add(leg, wheel);
  }
  const seat = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.075, 0.45, 4, 0.028), chairFabric));
  seat.position.y = 0.44;
  const spineBar = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.38, 0.024), matDarkPlastic));
  spineBar.position.set(0, 0.62, -0.23);
  spineBar.rotation.x = -0.1;
  const backrest = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.38, 0.065, 4, 0.025), chairFabric));
  backrest.position.set(0, 0.78, -0.22);
  backrest.rotation.x = -0.08;
  for (const s of [-1, 1]) {
    const armPost = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.20, 0.03), matDarkPlastic));
    armPost.position.set(s * 0.235, 0.54, -0.02);
    const armPad = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.048, 0.026, 0.24, 2, 0.008), matDarkPlastic));
    armPad.position.set(s * 0.235, 0.64, -0.02);
    chairGroup.add(armPost, armPad);
  }
  chairGroup.add(seat, spineBar, backrest);

  // Clicking either the swivel chair or the PC (while walking) sits you down at the computer!
  registerInteractive(chairGroup, {
    id: "chair",
    label: "Swivel Chair",
    getLabel: () => "Swivel Chair · Sit at computer",
    onUse: () => sitAtDesk()
  });
  registerInteractive(pcGroup, {
    id: "pc",
    label: "Arda's 90s PC",
    getLabel: () => "Computer Desk · Sit down & use Floppy Desk",
    onUse: () => sitAtDesk()
  });

  /* -------------------------------------------------------------- BED & NIGHTSTAND (LEFT WALL) */
  const bedGroup = new THREE.Group();
  bedGroup.position.set(-1.58, 0, 0.94);
  scene.add(bedGroup);

  const bedFrame = shadow(new THREE.Mesh(new RoundedBoxGeometry(1.14, 0.24, 2.02, 2, 0.012), matDarkWood));
  bedFrame.position.y = 0.20;
  const headboard = shadow(new THREE.Mesh(new RoundedBoxGeometry(1.16, 0.88, 0.06, 3, 0.015), matDarkWood));
  headboard.position.set(0, 0.50, 0.98);
  const footboard = shadow(new THREE.Mesh(new RoundedBoxGeometry(1.16, 0.44, 0.05, 3, 0.012), matDarkWood));
  footboard.position.set(0, 0.28, -0.99);
  const mattress = shadow(new THREE.Mesh(new RoundedBoxGeometry(1.06, 0.22, 1.92, 4, 0.045), new THREE.MeshStandardMaterial({ color: "#e8e2d4", roughness: 0.92 })));
  mattress.position.y = 0.38;
  const duvet = shadow(new THREE.Mesh(
    new RoundedBoxGeometry(1.10, 0.14, 1.48, 5, 0.06),
    new THREE.MeshStandardMaterial({ map: plaidTex.map, bumpMap: plaidTex.bumpMap, bumpScale: 0.016, roughness: 0.92 })
  ));
  duvet.position.set(0, 0.47, -0.20);
  // Folded cream throw blanket at foot of bed
  const throwBlanket = shadow(new THREE.Mesh(
    new RoundedBoxGeometry(1.12, 0.065, 0.42, 4, 0.03),
    new THREE.MeshStandardMaterial({ color: "#b75842", roughness: 0.95 })
  ));
  throwBlanket.position.set(0, 0.525, -0.70);
  // Two plump pillows
  const pillowMat = new THREE.MeshStandardMaterial({ color: "#ece6d6", roughness: 0.9 });
  for (const px of [-0.26, 0.26]) {
    const pil = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.13, 0.34, 5, 0.055), pillowMat));
    pil.position.set(px, 0.54, 0.72);
    pil.rotation.x = 0.24;
    pil.rotation.z = px * 0.08;
    bedGroup.add(pil);
  }
  bedGroup.add(bedFrame, headboard, footboard, mattress, duvet, throwBlanket);

  // Nightstand between bed & desk corner
  const standGroup = new THREE.Group();
  standGroup.position.set(-1.86, 0, -0.40);
  scene.add(standGroup);
  const nsBody = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.48, 0.54, 0.44, 3, 0.012), matDarkWood));
  nsBody.position.y = 0.27;
  const nsDrawer = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.02, 0.18, 0.38, 2, 0.004), matOak));
  nsDrawer.position.set(0.24, 0.38, 0);
  const nsKnob = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 12), matBrass);
  nsKnob.position.set(0.26, 0.38, 0);
  standGroup.add(nsBody, nsDrawer, nsKnob);

  // Live Red-LED Digital Alarm Clock on nightstand
  const clockTex = createDigitalClockTexture();
  const clockGroup = new THREE.Group();
  clockGroup.position.set(-1.82, 0.585, -0.26);
  clockGroup.rotation.y = Math.PI / 2 - 0.32;
  const clkBody = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.085, 0.075, 3, 0.01), matDarkPlastic));
  const clkFace = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.05), new THREE.MeshBasicMaterial({ map: clockTex.texture }));
  clkFace.position.z = 0.039;
  clockGroup.add(clkBody, clkFace);
  scene.add(clockGroup);

  // Interactive 90s Lava Lamp on nightstand!
  const lavaGroup = new THREE.Group();
  lavaGroup.position.set(-1.86, 0.54, -0.46);
  scene.add(lavaGroup);
  const lavaBase = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.068, 0.10, 24), matChrome));
  lavaBase.position.y = 0.05;
  const lavaGlassMat = new THREE.MeshPhysicalMaterial({
    color: "#ff5c38", emissive: "#d42b42", emissiveIntensity: 0.72,
    roughness: 0.12, transparent: true, opacity: 0.32, clearcoat: 1
  });
  const lavaBottle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.058, 0.24, 24), lavaGlassMat);
  lavaBottle.position.y = 0.22;
  const lavaCap = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.055, 24), matChrome));
  lavaCap.position.y = 0.365;
  lavaGroup.add(lavaBase, lavaBottle, lavaCap);

  const waxMat = new THREE.MeshStandardMaterial({ color: "#ffae38", emissive: "#ff4f1f", emissiveIntensity: 2.6, roughness: 0.25 });
  const lavaBlobs = [];
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.019 + (i % 3) * 0.006, 16, 14), waxMat);
    b.userData = { phase: i * 1.15, speed: 0.35 + (i % 3) * 0.16, rx: ((i % 2) * 2 - 1) * 0.012 };
    lavaGroup.add(b);
    lavaBlobs.push(b);
  }
  registerInteractive(lavaGroup, {
    id: "lava-lamp",
    label: "Lava Lamp",
    getLabel: () => lavaLampOn ? "Lava Lamp · Switch off" : "Lava Lamp · Switch on",
    onUse: () => {
      lavaLampOn = !lavaLampOn;
      roomAudio.switchClick();
    }
  });

  /* -------------------------------------------------------------- RIGHT WALL: BOOKSHELF, BOOMBOX, MINI BOLT, RETRO TV */
  const shelfGroup = new THREE.Group();
  shelfGroup.position.set(1.94, 0, -0.82);
  shelfGroup.rotation.y = -Math.PI / 2;
  scene.add(shelfGroup);

  const shW = 1.12, shH = 1.92, shD = 0.38;
  const shBack = shadow(new THREE.Mesh(new THREE.BoxGeometry(shW, shH, 0.02), matDarkWood));
  shBack.position.set(0, shH / 2, -shD / 2 + 0.01);
  const shL = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.035, shH, shD), matOak));
  shL.position.set(-shW / 2 + 0.018, shH / 2, 0);
  const shR = shL.clone();
  shR.position.x = shW / 2 - 0.018;
  shelfGroup.add(shBack, shL, shR);

  const shelfYs = [0.06, 0.50, 0.96, 1.42, 1.88];
  for (const sy of shelfYs) {
    const plank = shadow(new THREE.Mesh(new THREE.BoxGeometry(shW - 0.04, 0.03, shD), matOak));
    plank.position.set(0, sy, 0);
    shelfGroup.add(plank);
  }

  // Row of colorful 90s books & computer manuals on top shelf (y = 1.435) and bottom shelf (y = 0.075)
  const bookColors = ["#8e322d", "#2c5468", "#c28c3b", "#35614a", "#5d3b68", "#d4c49c", "#323846", "#a85232"];
  const br = rand(404);
  for (const [sy, startX, count] of [[1.435, -0.46, 18], [0.075, -0.46, 15], [0.975, -0.46, 9]]) {
    let bx = startX;
    for (let i = 0; i < count; i++) {
      const bw = 0.028 + br() * 0.022;
      const bh = 0.21 + br() * 0.09;
      const bd = 0.18 + br() * 0.06;
      const col = bookColors[Math.floor(br() * bookColors.length)];
      const book = shadow(new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh, bd),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.78 })
      ));
      book.position.set(bx + bw / 2, sy + bh / 2, -0.02 + (br() - 0.5) * 0.03);
      if (i === count - 1 && br() > 0.5) {
        book.rotation.z = -0.18;
        book.position.x += 0.03;
      }
      shelfGroup.add(book);
      bx += bw + 0.005;
    }
  }

  // Translucent atomic-purple handheld console ("POCKET-BOY 98") on shelf
  const handheld = new THREE.Group();
  handheld.position.set(0.35, 0.13, 0.06);
  handheld.rotation.y = -0.35;
  const hhBody = shadow(new THREE.Mesh(
    new RoundedBoxGeometry(0.085, 0.135, 0.026, 3, 0.008),
    new THREE.MeshPhysicalMaterial({ color: "#683ca8", roughness: 0.25, transmission: 0.4, opacity: 0.85, transparent: true })
  ));
  const hhScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.056, 0.052), new THREE.MeshStandardMaterial({ color: "#768d5c", roughness: 0.35 }));
  hhScreen.position.set(0, 0.026, 0.014);
  handheld.add(hhBody, hhScreen);
  shelfGroup.add(handheld);

  // Interactive 90s Stereo Boombox / Cassette Deck on waist-height shelf (y = 0.515)
  const boomGroup = new THREE.Group();
  boomGroup.position.set(-0.04, 0.515, 0.02);
  shelfGroup.add(boomGroup);

  const bbBody = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.21, 0.17, 3, 0.018), matDarkPlastic));
  bbBody.position.y = 0.105;
  const bbHandle = shadow(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.018, 0.022), matChrome));
  bbHandle.position.y = 0.255;
  const bbPostL = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.055, 0.022), matChrome);
  bbPostL.position.set(-0.17, 0.225, 0);
  const bbPostR = bbPostL.clone();
  bbPostR.position.x = 0.17;
  boomGroup.add(bbBody, bbHandle, bbPostL, bbPostR);

  for (const sx of [-0.175, 0.175]) {
    const spkRing = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.006, 10, 24), matChrome);
    spkRing.position.set(sx, 0.105, 0.086);
    const spkCone = new THREE.Mesh(new THREE.CircleGeometry(0.064, 24), matCharcoal);
    spkCone.position.set(sx, 0.105, 0.085);
    boomGroup.add(spkRing, spkCone);
  }
  const deckWin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.085, 0.012), new THREE.MeshStandardMaterial({ color: "#15181e", roughness: 0.2, metalness: 0.4 }));
  deckWin.position.set(0, 0.088, 0.085);
  boomGroup.add(deckWin);
  // Animated LED equalizer bars on boombox
  const eqBars = [];
  const eqMat = new THREE.MeshBasicMaterial({ color: "#ffae42" });
  for (let i = 0; i < 6; i++) {
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.014, 0.032), eqMat);
    bar.position.set(-0.045 + i * 0.018, 0.165, 0.087);
    bar.scale.y = 0.15;
    boomGroup.add(bar);
    eqBars.push(bar);
  }

  registerInteractive(boomGroup, {
    id: "boombox",
    label: "Cassette Boombox",
    getLabel: () => roomAudio.isTapePlaying() ? "Boombox · Stop lo-fi cassette" : "Boombox · Play 90s lo-fi cassette",
    onUse: () => roomAudio.toggleTape()
  });

  // Interactive 3D Plasma Globe ("BOLT") right on the bookshelf (click to zoom in & touch!)
  const GLOBE_R = 0.125;
  const GLOBE_INNER = 0.119;
  const GLOBE_CORE = 0.020;
  const GLOBE_GASES = {
    classic: { label: "Classic", inner: new THREE.Color("#7488ff"), outer: new THREE.Color("#ff38b4"), core: new THREE.Color("#f0f2ff"), swatch: ["#7488ff", "#ff38b4"] },
    neon:    { label: "Neon",    inner: new THREE.Color("#ff6a3a"), outer: new THREE.Color("#ff2a1a"), core: new THREE.Color("#ffe5c8"), swatch: ["#ff6a2a", "#ff2a1a"] },
    argon:   { label: "Argon",   inner: new THREE.Color("#9466ff"), outer: new THREE.Color("#d26cff"), core: new THREE.Color("#f5ebff"), swatch: ["#8a5cff", "#c87cff"] },
    xenon:   { label: "Xenon",   inner: new THREE.Color("#4f86ff"), outer: new THREE.Color("#58d6ff"), core: new THREE.Color("#e8f8ff"), swatch: ["#3d7bff", "#63d0ff"] }
  };
  const GLOBE_GAS_KEYS = Object.keys(GLOBE_GASES);
  let globeGasKey = "classic";
  let globeStorm = 0.65;
  const globeCol = {
    inner: GLOBE_GASES.classic.inner.clone(),
    outer: GLOBE_GASES.classic.outer.clone(),
    core: GLOBE_GASES.classic.core.clone()
  };

  const miniBolt = new THREE.Group();
  miniBolt.position.set(0.22, 0.975, 0.03);
  shelfGroup.add(miniBolt);

  const mbBase = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.074, 0.056, 28), matDarkPlastic));
  mbBase.position.y = 0.028;
  const mbCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.016, 28), matChrome);
  mbCollar.position.y = 0.062;
  const mbLed = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 8), powerLedMat);
  mbLed.position.set(0, 0.028, 0.067);
  const mbStem = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.009, 0.11, 14), matDarkPlastic);
  mbStem.position.y = 0.115;

  const globeCenterLocal = new THREE.Vector3(0, 0.175, 0);
  const mbCoreMat = new THREE.MeshStandardMaterial({ color: "#1c1e2a", roughness: 0.25, metalness: 0.85, emissive: "#7488ff", emissiveIntensity: 1.4 });
  const mbCore = new THREE.Mesh(new THREE.SphereGeometry(GLOBE_CORE, 20, 16), mbCoreMat);
  mbCore.position.copy(globeCenterLocal);

  const mbCoronaMat = new THREE.MeshBasicMaterial({ color: "#b6b8ff", transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const mbCorona = new THREE.Mesh(new THREE.SphereGeometry(GLOBE_CORE * 1.65, 20, 16), mbCoronaMat);
  mbCorona.position.copy(globeCenterLocal);

  // Thin-shell Fresnel + touch hotspot glass shader
  const mbGlassMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uInner: { value: globeCol.inner },
      uOuter: { value: globeCol.outer },
      uTouchDir: { value: new THREE.Vector3(0, 0, 1) },
      uTouchStrength: { value: 0 }
    },
    vertexShader: /* glsl */`
      varying vec3 vN, vW, vLocalN;
      void main() {
        vLocalN = normalize(normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uInner, uOuter;
      uniform vec3 uTouchDir;
      uniform float uTouchStrength;
      varying vec3 vN, vW, vLocalN;
      void main() {
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vW);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.8);
        vec3 R = reflect(-V, N);
        float spec = pow(max(dot(R, normalize(vec3(-0.5, 0.7, 0.5))), 0.0), 36.0) * 0.55;
        float td = max(0.0, dot(normalize(vLocalN), normalize(uTouchDir)));
        float spot = (pow(td, 32.0) * 1.4 + pow(td, 9.0) * 0.35) * uTouchStrength;
        vec3 rim = mix(uInner, uOuter, 0.45) * (fresnel * 0.42 + 0.04);
        vec3 touchCol = mix(uOuter, vec3(1.0, 0.94, 1.0), pow(td, 40.0) * 0.65) * spot;
        gl_FragColor = vec4(rim + vec3(0.85, 0.9, 1.0) * spec + touchCol, 1.0);
      }
    `
  });
  const mbGlass = new THREE.Mesh(new THREE.SphereGeometry(GLOBE_R, 40, 32), mbGlassMat);
  mbGlass.position.copy(globeCenterLocal);
  miniBolt.add(mbBase, mbCollar, mbLed, mbStem, mbCore, mbCorona, mbGlass);

  // 18 camera-facing plasma filament ribbons inside the shelf globe!
  const PLASMA_MAX = 18;
  const PLASMA_PTS = 20;
  const pPosArr = new Float32Array(PLASMA_MAX * PLASMA_PTS * 2 * 3);
  const pSideArr = new Float32Array(PLASMA_MAX * PLASMA_PTS * 2 * 3);
  const pInfoArr = new Float32Array(PLASMA_MAX * PLASMA_PTS * 2 * 4);
  const pIdx = [];
  for (let f = 0; f < PLASMA_MAX; f++) {
    for (let n = 0; n < PLASMA_PTS - 1; n++) {
      const a = (f * PLASMA_PTS + n) * 2;
      pIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const pGeo = new THREE.BufferGeometry();
  const pAttrPos = new THREE.BufferAttribute(pPosArr, 3).setUsage(THREE.DynamicDrawUsage);
  const pAttrSide = new THREE.BufferAttribute(pSideArr, 3).setUsage(THREE.DynamicDrawUsage);
  const pAttrInfo = new THREE.BufferAttribute(pInfoArr, 4).setUsage(THREE.DynamicDrawUsage);
  pGeo.setAttribute("position", pAttrPos);
  pGeo.setAttribute("aSide", pAttrSide);
  pGeo.setAttribute("aInfo", pAttrInfo);
  pGeo.setIndex(pIdx);
  pGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), GLOBE_R * 1.3);

  const pMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uInner: { value: globeCol.inner }, uOuter: { value: globeCol.outer }, uCore: { value: globeCol.core } },
    vertexShader: /* glsl */`
      attribute vec3 aSide;
      attribute vec4 aInfo;
      varying vec4 vInfo;
      void main() {
        vInfo = aInfo;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position + aSide, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uInner, uOuter, uCore;
      varying vec4 vInfo;
      void main() {
        float u = vInfo.x, bright = vInfo.y, along = vInfo.z, heat = vInfo.w;
        float core = exp(-u * u / (2.0 * 0.2 * 0.2));
        float sheath = exp(-u * u / (2.0 * 0.52 * 0.52));
        vec3 tint = mix(uInner, uOuter, smoothstep(0.48, 0.95, along));
        vec3 hot = mix(uCore, vec3(1.0, 0.97, 1.0), heat * 0.7);
        gl_FragColor = vec4((hot * core * mix(2.2, 4.4, heat) + tint * sheath * 0.85) * bright, 1.0);
      }
    `
  });
  const pMesh = new THREE.Mesh(pGeo, pMat);
  pMesh.position.copy(globeCenterLocal);
  pMesh.frustumCulled = false;
  miniBolt.add(pMesh);

  const pr = rand(2121);
  const plasmaFilaments = Array.from({ length: PLASMA_MAX }, (_, i) => {
    const y = 1 - ((i + 0.5) / PLASMA_MAX) * 1.7;
    const a = i * 2.39996;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    return {
      dir: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r),
      tip: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r),
      side: new THREE.Vector3(pr() - 0.5, pr() - 0.5, pr() - 0.5).normalize(),
      phase: pr() * 12,
      speed: 0.7 + pr() * 0.8,
      life: pr() * 5,
      span: 2.5 + pr() * 5,
      pull: 0
    };
  });
  const globeTouch = { active: false, pressed: false, dirLocal: new THREE.Vector3(0, 0, 1), strength: 0, warm: 0 };
  const pTmp = { eyeL: new THREE.Vector3(), u: new THREE.Vector3(), w: new THREE.Vector3(), p: new THREE.Vector3(), q: new THREE.Vector3(), t: new THREE.Vector3(), look: new THREE.Vector3(), across: new THREE.Vector3(), lastA: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), worldC: new THREE.Vector3() };

  registerInteractive(miniBolt, {
    id: "mini-bolt",
    label: "Plasma Globe",
    getLabel: () => "Plasma Globe · Zoom in & touch lightning",
    onUse: () => focusGlobe()
  });

  // Low Media Stand + Interactive 90s CRT TV + Fictional Console ("NOVA-64")
  const tvArea = new THREE.Group();
  tvArea.position.set(1.80, 0, 0.85);
  tvArea.rotation.y = -Math.PI / 2 - 0.18;
  scene.add(tvArea);

  const tvStand = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.44, 0.48, 2, 0.01), matDarkWood));
  tvStand.position.y = 0.22;
  tvArea.add(tvStand);

  const tvGroup = new THREE.Group();
  tvGroup.position.set(-0.08, 0.44, 0);
  const tvBody = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.44, 0.42, 4, 0.025), matDarkPlastic));
  tvBody.position.y = 0.22;
  const tvTex = createTvScreenTexture();
  let tvChannel = 1; // Starts on CH 03 Synth Horizon!
  const tvScreenMat = new THREE.MeshBasicMaterial({ map: tvTex.texture });
  const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.41, 0.305), tvScreenMat);
  tvScreen.position.set(-0.02, 0.235, 0.212);
  // Rabbit-ear antenna
  const antBase = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.02, 14), matDarkPlastic);
  antBase.position.set(0, 0.45, -0.04);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.36, 8), matChrome);
    ear.position.set(s * 0.11, 0.60, -0.04);
    ear.rotation.z = -s * 0.62;
    tvGroup.add(ear);
  }
  tvGroup.add(tvBody, tvScreen, antBase);
  tvArea.add(tvGroup);

  const TV_NAMES = ["Off", "CH 03 · Synth Horizon", "CH 07 · Broadcast Bars", "VIDEO 1 · Static Snow"];
  registerInteractive(tvGroup, {
    id: "crt-tv",
    label: "90s CRT TV",
    getLabel: () => `CRT TV (${TV_NAMES[tvChannel]}) · Change channel`,
    onUse: () => {
      tvChannel = (tvChannel + 1) % 4;
      roomAudio.tvPop();
    }
  });

  // Retro Game Console ("NOVA-64") + cartridge beside TV
  const consoleMesh = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.20, 0.055, 0.18, 3, 0.015), matDarkPlastic));
  consoleMesh.position.set(0.28, 0.468, 0.04);
  const cart = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.065, 0.022, 2, 0.004), new THREE.MeshStandardMaterial({ color: "#4e5662", roughness: 0.5 })));
  cart.position.set(0.28, 0.515, 0.02);
  const cLed = new THREE.Mesh(new THREE.SphereGeometry(0.005, 8, 8), new THREE.MeshBasicMaterial({ color: "#ff3a2e" }));
  cLed.position.set(0.22, 0.485, 0.125);
  tvArea.add(consoleMesh, cart, cLed);

  /* -------------------------------------------------------------- 90s POSTERS & SKATEBOARD */
  const addPoster = (kind, x, y, z, ry, w = 0.62, h = 0.86) => {
    const p = shadow(new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({ map: posterTexture(kind), roughness: 0.78 })
    ), false, true);
    p.position.set(x, y, z);
    p.rotation.y = ry;
    scene.add(p);
  };
  addPoster("scifi", 1.15, 1.68, -ROOM.d / 2 + 0.012, 0, 0.66, 0.92);
  addPoster("band", ROOM.w / 2 - 0.012, 1.72, 0.85, -Math.PI / 2, 0.68, 0.94);
  addPoster("y2k", -ROOM.w / 2 + 0.012, 1.66, 0.95, Math.PI / 2, 0.62, 0.88);

  // Skateboard leaning in the back-right corner
  const skate = new THREE.Group();
  skate.position.set(1.24, 0.39, -2.06);
  skate.rotation.set(-0.22, -0.45, 0.06);
  const deck = shadow(new THREE.Mesh(
    new RoundedBoxGeometry(0.21, 0.78, 0.016, 3, 0.008),
    [
      matOak, matOak, matOak, matOak,
      new THREE.MeshStandardMaterial({ map: skateDeckTexture(), roughness: 0.5 }),
      new THREE.MeshStandardMaterial({ color: "#1c1c1e", roughness: 0.95 }) // grip tape
    ]
  ));
  skate.add(deck);
  for (const wy of [-0.22, 0.22]) {
    const truck = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.04), matChrome);
    truck.position.set(0, wy, 0.025);
    skate.add(truck);
    for (const wx of [-0.085, 0.085]) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.032, 14), new THREE.MeshStandardMaterial({ color: "#e8dfc8", roughness: 0.55 }));
      wh.rotation.z = Math.PI / 2;
      wh.position.set(wx, wy, 0.042);
      skate.add(wh);
    }
  }
  scene.add(skate);

  /* -------------------------------------------------------------- floating dust motes in sunlight */
  const dustCount = 240;
  const dustPos = new Float32Array(dustCount * 3);
  const dustSeed = new Float32Array(dustCount);
  const dr = rand(707);
  for (let i = 0; i < dustCount; i++) {
    dustPos.set([(dr() - 0.5) * 3.8, 0.3 + dr() * 2.1, (dr() - 0.5) * 3.8], i * 3);
    dustSeed[i] = dr() * 100;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute("seed", new THREE.BufferAttribute(dustSeed, 1));
  const dustMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, scale: { value: 1 }, alpha: { value: 0.32 } },
    vertexShader: /* glsl */`
      attribute float seed;
      uniform float time, scale;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.x += sin(time * 0.08 + seed) * 0.06;
        p.y += sin(time * 0.05 + seed * 1.4) * 0.05;
        p.z += cos(time * 0.06 + seed * 1.2) * 0.06;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = scale * (1.2 + fract(seed) * 1.8) / max(0.3, -mv.z);
        vAlpha = 0.25 + 0.75 * (0.5 + 0.5 * sin(time * 0.9 + seed * 3.0));
      }
    `,
    fragmentShader: /* glsl */`
      uniform float alpha;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vAlpha * alpha;
        gl_FragColor = vec4(vec3(1.0, 0.87, 0.68) * a, a);
      }
    `
  });
  scene.add(new THREE.Points(dustGeo, dustMat));

  /* -------------------------------------------------------------- post-processing */
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.38, 0.55, 0.9);
  composer.addPass(bloom);
  const finish = new ShaderPass(FinishShader);
  composer.addPass(finish);
  composer.addPass(new OutputPass());

  /* -------------------------------------------------------------- mount + HUD */
  stage.querySelector(".stage-loading")?.remove();
  stage.append(renderer.domElement, cssRenderer.domElement);

  // Flat 2D overlay container aligned pixel-perfectly to the CRT bezel when zoomed in.
  // Avoids Chromium's tiny-scale CSS3D matrix3d hit-test bug so clicks, scrolling, and iframes always work!
  const flatCrt = document.createElement("div");
  flatCrt.className = "crt crt-flat";
  flatCrt.hidden = true;
  stage.append(flatCrt);

  const reticle = document.createElement("div");
  reticle.className = "reticle";
  reticle.setAttribute("aria-hidden", "true");

  const promptEl = document.createElement("div");
  promptEl.className = "interact-prompt";
  promptEl.hidden = true;

  const hud = document.createElement("aside");
  hud.className = "controls-hud";
  hud.setAttribute("aria-label", "Controls");

  // Detect touch device (coarse pointer / touch screen; also supports ?touch=1 preview)
  let isTouch =
    new URLSearchParams(location.search).has("touch") ||
    matchMedia("(pointer: coarse)").matches ||
    (navigator.maxTouchPoints > 0 && matchMedia("(hover: none)").matches);

  function enableTouchUi() {
    if (!isTouch) {
      isTouch = true;
      document.documentElement.classList.add("is-touch");
      syncHud();
    } else {
      document.documentElement.classList.add("is-touch");
    }
  }
  if (isTouch) document.documentElement.classList.add("is-touch");

  // Virtual analog thumbstick for walking on touchscreens (multi-touch safe!)
  const joyEl = document.createElement("div");
  joyEl.className = "touch-joystick";
  joyEl.setAttribute("aria-label", "Walk joystick");
  joyEl.innerHTML = `<div class="joy-ring"><span class="joy-arrows" aria-hidden="true"></span><div class="joy-knob"></div></div>`;
  const joyKnob = joyEl.querySelector(".joy-knob");
  const joy = { id: null, x: 0, y: 0, maxR: 38 };

  function updateJoy(clientX, clientY) {
    const r = joyEl.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > joy.maxR) {
      dx = (dx / d) * joy.maxR;
      dy = (dy / d) * joy.maxR;
    }
    joy.x = dx / joy.maxR;
    joy.y = -dy / joy.maxR; // up = +forward
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  function resetJoy() {
    joy.id = null;
    joy.x = 0;
    joy.y = 0;
    joyKnob.style.transform = "translate(0px, 0px)";
    joyEl.classList.remove("active");
  }

  joyEl.addEventListener("pointerdown", e => {
    e.preventDefault();
    e.stopPropagation();
    joy.id = e.pointerId;
    joyEl.setPointerCapture(e.pointerId);
    joyEl.classList.add("active");
    updateJoy(e.clientX, e.clientY);
  });
  joyEl.addEventListener("pointermove", e => {
    if (joy.id !== e.pointerId) return;
    e.preventDefault();
    updateJoy(e.clientX, e.clientY);
  });
  joyEl.addEventListener("pointerup", e => { if (joy.id === e.pointerId) resetJoy(); });
  joyEl.addEventListener("pointercancel", e => { if (joy.id === e.pointerId) resetJoy(); });

  // Left-side Plasma Globe controls dock (visible when zoomed in on the shelf globe)
  const globeDock = document.createElement("aside");
  globeDock.className = "globe-dock";
  globeDock.setAttribute("aria-label", "Plasma globe controls");
  globeDock.innerHTML = `
    <h2>BOLT GLOBE</h2>
    <span class="g-label">Gas fill</span>
    <div class="globe-gas-list">
      ${GLOBE_GAS_KEYS.map(k => `<button type="button" class="globe-gas-btn" data-gas="${k}" aria-pressed="${k === "classic"}"><span class="globe-swatch" style="--c1:${GLOBE_GASES[k].swatch[0]};--c2:${GLOBE_GASES[k].swatch[1]}"></span>${GLOBE_GASES[k].label}</button>`).join("")}
    </div>
    <label class="g-label"><span>Storm</span><output id="globe-storm-val">65%</output></label>
    <input id="globe-storm" type="range" min="0.2" max="1" step="0.01" value="0.65">
    <a class="globe-full-link" href="./bolt/index.html" target="_blank" rel="noopener">Open full-screen ↗</a>
  `;
  const globeGasBtns = [...globeDock.querySelectorAll(".globe-gas-btn")];
  function setGlobeGas(key) {
    if (!GLOBE_GASES[key]) return;
    globeGasKey = key;
    globeGasBtns.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.gas === key)));
    roomAudio.switchClick();
  }
  globeGasBtns.forEach(b => b.addEventListener("click", () => setGlobeGas(b.dataset.gas)));
  const globeStormInput = globeDock.querySelector("#globe-storm");
  const globeStormOut = globeDock.querySelector("#globe-storm-val");
  globeStormInput.addEventListener("input", () => {
    globeStorm = parseFloat(globeStormInput.value);
    globeStormOut.textContent = `${Math.round(globeStorm * 100)}%`;
  });

  stage.append(reticle, promptEl, joyEl, globeDock, hud);

  /* -------------------------------------------------------------- state & camera controller */
  // Modes: "walk" (first-person room exploration) | "desk" (seated at PC) | "screen" (zoomed into CRT)
  let mode = "walk";
  const player = { pos: new THREE.Vector3(0.32, EYE_H, 1.38), yaw: 0.24, pitch: -0.14 };
  let lookYaw = player.yaw;
  let lookPitch = player.pitch;
  let camTween = null;
  let driveState = "empty";
  let bobPhase = 0;

  // Seated camera poses (computed dynamically for screen aspect)
  function deskPose(zoomed = false) {
    const aspect = camera.aspect || 1.6;
    const tanHalf = Math.tan(THREE.MathUtils.degToRad((zoomed ? 36 : 42) / 2));
    if (zoomed) {
      const target = new THREE.Vector3(DESK.x, DESK.y + SCREEN.y - 0.015, DESK.z + MON_FRONT);
      const dist = Math.max((0.30 / 2) / tanHalf, (0.35 / 2) / (tanHalf * aspect));
      return {
        fov: 36,
        pos: target.clone().add(new THREE.Vector3(0, 0.02, dist)),
        target
      };
    }
    const target = new THREE.Vector3(DESK.x + 0.07, DESK.y + 0.18, DESK.z + 0.02);
    const dist = Math.max((0.78 / 2) / tanHalf, (1.30 / 2) / (tanHalf * aspect));
    return {
      fov: 42,
      pos: target.clone().add(new THREE.Vector3(0, dist * 0.37, dist * 0.93)),
      target
    };
  }

  function applyWalkCamera() {
    camera.fov = 56;
    camera.updateProjectionMatrix();
    camera.position.copy(player.pos);
    camera.rotation.order = "YXZ";
    camera.rotation.y = player.yaw;
    camera.rotation.x = player.pitch;
    camera.rotation.z = 0;
  }

  function renderControlsHud(rows) {
    hud.replaceChildren();
    for (const [keys, label, action] of rows) {
      const el = document.createElement(action ? "button" : "div");
      if (action) {
        el.type = "button";
        el.addEventListener("click", action);
      }
      el.className = "ctrl-row" + (action ? " is-action" : "");
      const k = document.createElement("kbd");
      k.textContent = keys;
      const s = document.createElement("span");
      s.textContent = label;
      el.append(k, s);
      hud.append(el);
    }
  }

  function toggleRoomLight() {
    ceilingLightOn = !ceilingLightOn;
    swRocker.rotation.x = ceilingLightOn ? 0.22 : -0.22;
    roomAudio.switchClick();
  }

  function syncHud() {
    document.documentElement.dataset.mode = mode;
    document.documentElement.classList.toggle("view-screen", mode === "screen");
    if (mode !== "walk") resetJoy();

    if (isTouch) {
      if (mode === "walk") {
        renderControlsHud([
          ["TAP", "Sit at PC", () => sitAtDesk(false)],
          ["TAP", "Room light", toggleRoomLight]
        ]);
      } else if (mode === "desk") {
        renderControlsHud([
          ["TAP", "Zoom CRT", () => sitAtDesk(true)],
          ["TAP", "Room light", toggleRoomLight],
          ["TAP", "Stand up", standUp]
        ]);
      } else if (mode === "globe") {
        renderControlsHud([
          ["TAP", "Switch gas", () => setGlobeGas(GLOBE_GAS_KEYS[(GLOBE_GAS_KEYS.indexOf(globeGasKey) + 1) % GLOBE_GAS_KEYS.length])],
          ["TAP", "Room light", toggleRoomLight],
          ["TAP", "Step back", standUp]
        ]);
      } else {
        renderControlsHud([
          ["TAP", "Back to desk", () => sitAtDesk(false)],
          ["TAP", "Stand up", standUp]
        ]);
      }
      return;
    }

    if (mode === "walk") {
      renderControlsHud([
        ["WASD", "Walk (Shift run)"],
        ["Drag", "Look around"],
        ["Click / E", "Interact · Sit"],
        ["L", "Room light", toggleRoomLight]
      ]);
    } else if (mode === "desk") {
      renderControlsHud([
        ["Click / Drag", "Load floppy"],
        ["Click CRT / Z", "Zoom screen", () => sitAtDesk(true)],
        ["L", "Room light", toggleRoomLight],
        ["Esc", "Stand up", standUp]
      ]);
    } else if (mode === "globe") {
      renderControlsHud([
        ["Touch / Drag", "Gather lightning"],
        ["G", "Switch gas", () => setGlobeGas(GLOBE_GAS_KEYS[(GLOBE_GAS_KEYS.indexOf(globeGasKey) + 1) % GLOBE_GAS_KEYS.length])],
        ["L", "Room light", toggleRoomLight],
        ["Esc", "Step back", standUp]
      ]);
    } else {
      renderControlsHud([
        ["Click", "Use CRT & apps"],
        ["Z", "Back to desk", () => sitAtDesk(false)],
        ["Esc", "Stand up", standUp]
      ]);
    }
  }

  function transitionCamera(toPos, toQuat, toFov, duration, onDone) {
    if (reducedMotion.matches || duration <= 0) {
      camera.position.copy(toPos);
      camera.quaternion.copy(toQuat);
      camera.fov = toFov;
      camera.updateProjectionMatrix();
      camTween = null;
      onDone?.();
      return;
    }
    camTween = {
      t: 0, duration,
      fromPos: camera.position.clone(),
      fromQuat: camera.quaternion.clone(),
      fromFov: camera.fov,
      toPos: toPos.clone(),
      toQuat: toQuat.clone(),
      toFov,
      onDone
    };
  }

  function poseToQuat(pos, target) {
    const m = new THREE.Matrix4().lookAt(pos, target, new THREE.Vector3(0, 1, 0));
    return new THREE.Quaternion().setFromRotationMatrix(m);
  }

  function projectScreenRect() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return null;
    camera.updateMatrixWorld();
    const z = DESK.z + MON_FRONT + 0.0022;
    const tl = new THREE.Vector3(DESK.x - SCREEN.w / 2, DESK.y + SCREEN.y + SCREEN.h / 2, z).project(camera);
    const br = new THREE.Vector3(DESK.x + SCREEN.w / 2, DESK.y + SCREEN.y - SCREEN.h / 2, z).project(camera);
    const left = (tl.x * 0.5 + 0.5) * w;
    const top = (-tl.y * 0.5 + 0.5) * h;
    const right = (br.x * 0.5 + 0.5) * w;
    const bottom = (-br.y * 0.5 + 0.5) * h;
    return { left, top, width: Math.max(120, right - left), height: Math.max(90, bottom - top) };
  }

  function syncScreenMount() {
    const useFlat = mode === "screen" && !camTween;
    if (useFlat) {
      const r = projectScreenRect();
      if (r) {
        Object.assign(flatCrt.style, {
          left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`
        });
      }
      if (screen.parentElement !== flatCrt) flatCrt.append(screen);
      flatCrt.hidden = false;
      crtObject.visible = false;
    } else {
      if (screen.parentElement !== crt) crt.append(screen);
      flatCrt.hidden = true;
      crtObject.visible = true;
    }
  }

  function sitAtDesk(zoomed = false) {
    if (mode === "walk") roomAudio.chairSit();
    if (document.pointerLockElement) document.exitPointerLock?.();
    mode = zoomed ? "screen" : "desk";
    syncHud();
    syncScreenMount();
    const p = deskPose(zoomed);
    transitionCamera(p.pos, poseToQuat(p.pos, p.target), p.fov, 0.75, () => syncScreenMount());
  }

  function globePose() {
    scene.updateMatrixWorld(true);
    const center = mbGlass.getWorldPosition(new THREE.Vector3());
    const aspect = camera.aspect || 1.6;
    const portrait = aspect < 0.82;
    const dist = portrait ? 0.72 : aspect < 1.1 ? 0.62 : 0.49;
    // On portrait phones, frame the globe cleanly above the bottom dock; on desktop, slightly right of the left dock
    const target = center.clone().add(new THREE.Vector3(0, portrait ? -0.055 : -0.015, portrait ? 0 : 0.015));
    const pos = center.clone().add(new THREE.Vector3(-dist, 0.025, portrait ? 0 : 0.055));
    return { fov: 38, pos, target };
  }

  function focusGlobe() {
    if (document.pointerLockElement) document.exitPointerLock?.();
    roomAudio.switchClick();
    mode = "globe";
    syncHud();
    syncScreenMount();
    const p = globePose();
    transitionCamera(p.pos, poseToQuat(p.pos, p.target), p.fov, 0.85);
  }

  function standUp() {
    if (mode === "walk") return;
    const fromGlobe = mode === "globe";
    if (fromGlobe) {
      globeTouch.active = false;
      globeTouch.pressed = false;
      roomAudio.setPlasmaTouch(0);
      roomAudio.switchClick();
    } else {
      roomAudio.chairSit();
    }
    mode = "walk";
    syncHud();
    syncScreenMount();
    if (fromGlobe) {
      player.pos.set(0.75, EYE_H, -0.58);
      player.yaw = lookYaw = -Math.PI / 2;
      player.pitch = lookPitch = -0.14;
    } else {
      player.pos.set(DESK.x + 0.12, EYE_H, DESK.z + 1.55);
      player.yaw = lookYaw = 0.08;
      player.pitch = lookPitch = -0.10;
    }
    const toQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(player.pitch, player.yaw, 0, "YXZ"));
    transitionCamera(player.pos, toQuat, 56, 0.85, () => applyWalkCamera());
  }

  /* -------------------------------------------------------------- keyboard movement */
  const keysDown = new Set();
  window.addEventListener("keydown", e => {
    if (e.target.matches("input, textarea, select")) return;
    const k = e.key.toLowerCase();
    if (k === "escape" && mode !== "walk") {
      standUp();
      return;
    }
    if (k === "l" && !e.repeat) {
      toggleRoomLight();
      return;
    }
    if (k === "z" && !e.repeat && (mode === "desk" || mode === "screen")) {
      sitAtDesk(mode === "desk");
      return;
    }
    if (k === "g" && !e.repeat && mode === "globe") {
      setGlobeGas(GLOBE_GAS_KEYS[(GLOBE_GAS_KEYS.indexOf(globeGasKey) + 1) % GLOBE_GAS_KEYS.length]);
      return;
    }
    if (k === "e" && mode === "walk" && hoveredInteractive) {
      hoveredInteractive.onUse();
      return;
    }
    keysDown.add(k);
  });
  window.addEventListener("keyup", e => keysDown.delete(e.key.toLowerCase()));
  window.addEventListener("blur", () => keysDown.clear());

  function collides(x, z) {
    const r = 0.30;
    if (x < -ROOM.w / 2 + r || x > ROOM.w / 2 - r || z < -ROOM.d / 2 + r || z > ROOM.d / 2 - r) return true;
    for (const c of COLLIDERS) {
      if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) return true;
    }
    return false;
  }

  /* -------------------------------------------------------------- tweens (floppy anims) */
  const tweens = new Set();
  function tween(duration, update, curve = ease.inOut) {
    if (reducedMotion.matches || duration <= 0) {
      update(1);
      return Promise.resolve();
    }
    return new Promise(resolve => tweens.add({ t: 0, duration, update, curve, resolve }));
  }
  const wait = s => tween(s, () => {});

  /* -------------------------------------------------------------- pointer & floppy interaction */
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(DESK.y + LIFT));
  const hitPoint = new THREE.Vector3();
  const grabOffset = new THREE.Vector3();
  const slotFrontLocal = new THREE.Vector3(SLOT.x, LIFT, FRONT_Z + DISK.d / 2 + 0.02);

  let dragDisk = null;
  let hoveredDisk = null;
  let hoveredInteractive = null;
  let lookDrag = null;
  let inZone = false;
  let reject = 0;

  function setRay(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
  }

  function pickDesk() {
    const candidates = [ejectButton, glass, deskLampGroup, ...Object.values(disks).filter(d => d.mode === "rest").map(d => d.outer)];
    const hit = raycaster.intersectObjects(candidates, true)[0];
    if (!hit) return null;
    if (hit.object === ejectButton) return { type: "eject" };
    if (hit.object === glass) return { type: "screen" };
    if (hit.object.userData.section) return { type: "disk", disk: disks[hit.object.userData.section] };
    if (hit.object.userData.interactive?.deskAllowed) return { type: "prop", entry: hit.object.userData.interactive };
    return null;
  }

  function pickRoom() {
    const objs = interactives.map(i => i.object);
    const hits = raycaster.intersectObjects(objs, true);
    for (const h of hits) {
      if (h.distance > 4.2) continue;
      if (h.object.userData.interactive) return h.object.userData.interactive;
    }
    return null;
  }

  function rayGlobeLocal() {
    const hits = raycaster.intersectObject(mbGlass, false);
    if (!hits.length) return null;
    return mbGlass.worldToLocal(hits[0].point.clone()).normalize();
  }

  renderer.domElement.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch") enableTouchUi();
    if (e.button !== 0 && e.pointerType === "mouse") return;
    setRay(e);

    if (mode === "globe") {
      const dir = rayGlobeLocal();
      if (dir) {
        globeTouch.active = true;
        globeTouch.pressed = true;
        globeTouch.dirLocal.copy(dir);
        renderer.domElement.setPointerCapture(e.pointerId);
        roomAudio.plasmaTick();
      }
      return;
    }

    if (mode === "walk") {
      if (lookDrag) return;
      lookDrag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, moved: false };
      renderer.domElement.setPointerCapture(e.pointerId);
      renderer.domElement.style.cursor = "grabbing";
      return;
    }

    if (mode === "desk" || mode === "screen") {
      const hit = pickDesk();
      if (!hit) return;
      if (hit.type === "eject") {
        pressEject();
        return;
      }
      if (hit.type === "screen") {
        if (mode === "desk") sitAtDesk(true);
        return;
      }
      if (hit.type === "prop") {
        hit.entry.onUse();
        return;
      }
      const d = hit.disk;
      if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
        const localHit = deskRoot.worldToLocal(hitPoint.clone());
        grabOffset.set(localHit.x - d.outer.position.x, 0, localHit.z - d.outer.position.z);
      }
      d.mode = "drag";
      d.target.set(d.outer.position.x, LIFT, d.outer.position.z);
      dragDisk = { disk: d, x: e.clientX, y: e.clientY, time: performance.now(), moved: false, id: e.pointerId };
      renderer.domElement.setPointerCapture(e.pointerId);
      renderer.domElement.style.cursor = "grabbing";
    }
  });

  renderer.domElement.addEventListener("pointermove", e => {
    if (lookDrag && e.pointerId === lookDrag.id) {
      const dx = e.clientX - lookDrag.x;
      const dy = e.clientY - lookDrag.y;
      const thresh = e.pointerType === "touch" ? 10 : 5;
      if (Math.hypot(e.clientX - lookDrag.startX, e.clientY - lookDrag.startY) > thresh) lookDrag.moved = true;
      lookDrag.x = e.clientX;
      lookDrag.y = e.clientY;
      const sens = e.pointerType === "touch" ? 0.0046 : 0.0038;
      lookYaw -= dx * sens;
      lookPitch = clamp(lookPitch - dy * (sens * 0.84), -0.78, 0.85);
      return;
    }

    setRay(e);

    if (mode === "globe") {
      const dir = rayGlobeLocal();
      if (dir) {
        globeTouch.active = true;
        globeTouch.dirLocal.copy(dir);
        renderer.domElement.style.cursor = "crosshair";
      } else if (!globeTouch.pressed) {
        globeTouch.active = false;
        renderer.domElement.style.cursor = "";
      }
      hoveredInteractive = null;
      hoveredDisk = null;
      return;
    }

    if (dragDisk && e.pointerId === dragDisk.id) {
      if (Math.hypot(e.clientX - dragDisk.x, e.clientY - dragDisk.y) > 6) dragDisk.moved = true;
      if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
        const localHit = deskRoot.worldToLocal(hitPoint.clone());
        dragDisk.disk.target.set(
          clamp(localHit.x - grabOffset.x, DESK_BOUNDS.minX, DESK_BOUNDS.maxX),
          LIFT,
          clamp(localHit.z - grabOffset.z, DESK_BOUNDS.minZ, DESK_BOUNDS.maxZ)
        );
      }
      inZone = dragDisk.moved && Math.hypot(dragDisk.disk.target.x - slotFrontLocal.x, dragDisk.disk.target.z - slotFrontLocal.z) < 0.14;
      return;
    }

    if (mode === "walk") {
      hoveredInteractive = pickRoom();
      hoveredDisk = null;
      renderer.domElement.style.cursor = hoveredInteractive ? "pointer" : "grab";
    } else {
      const hit = pickDesk();
      hoveredDisk = hit?.type === "disk" ? hit.disk : null;
      hoveredInteractive = hit?.type === "prop" ? hit.entry : null;
      renderer.domElement.style.cursor = hit ? (hit.type === "disk" ? "grab" : "pointer") : "";
    }
  });

  function endPointer(e, cancelled = false) {
    if (mode === "globe") {
      globeTouch.pressed = false;
      if (cancelled || e.pointerType !== "mouse") globeTouch.active = false;
      return;
    }
    if (lookDrag && e.pointerId === lookDrag.id) {
      const wasClick = !lookDrag.moved && !cancelled;
      lookDrag = null;
      renderer.domElement.style.cursor = hoveredInteractive ? "pointer" : "grab";
      if (wasClick) {
        setRay(e);
        const prop = pickRoom();
        if (prop) prop.onUse();
      }
      return;
    }
    if (!dragDisk || e.pointerId !== dragDisk.id) return;
    const { disk, moved, time } = dragDisk;
    dragDisk = null;
    renderer.domElement.style.cursor = "";
    const isClick = !moved && performance.now() - time < 500;
    const wantsInsert = (isClick && !cancelled) || inZone;
    inZone = false;
    disk.rest.set(disk.target.x, DISK.t / 2, disk.target.z);
    disk.mode = "rest";
    if (!wantsInsert) return;
    if (isBusy()) {
      reject = 1;
      if (isClick) disk.rest.set(disk.outer.position.x, DISK.t / 2, disk.outer.position.z);
      return;
    }
    onInsert(disk.section);
  }

  renderer.domElement.addEventListener("pointerup", e => endPointer(e));
  renderer.domElement.addEventListener("pointercancel", e => endPointer(e, true));

  async function pressEject() {
    const z = ejectButton.userData.restZ;
    tween(0.09, k => { ejectButton.position.z = z - 0.004 * k; }).then(() =>
      tween(0.16, k => { ejectButton.position.z = z - 0.004 * (1 - k); }));
    if (isBusy()) onEject();
  }

  /* -------------------------------------------------------------- drive animations (controller API) */
  function startAnim(d) {
    d.token++;
    d.mode = "anim";
    if (dragDisk?.disk === d) dragDisk = null;
    return d.token;
  }

  async function insertDisk(section) {
    if (mode === "walk") sitAtDesk(false);
    const d = disks[section];
    const token = startAnim(d);
    const p0 = d.outer.position.clone();
    const r0 = wrapAngle(d.inner.rotation.y);
    const tx = d.outer.rotation.x, tz = d.outer.rotation.z;
    const front = new THREE.Vector3(SLOT.x, SLOT.y, FRONT_Z + DISK.d / 2 + 0.03);
    const inside = new THREE.Vector3(SLOT.x, SLOT.y, FRONT_Z - DISK.d / 2 - 0.03);
    await tween(0.55, k => {
      d.outer.position.lerpVectors(p0, front, k);
      d.outer.position.y += Math.sin(k * Math.PI) * 0.05;
      d.inner.rotation.y = r0 * (1 - k);
      d.outer.rotation.x = tx * (1 - k);
      d.outer.rotation.z = tz * (1 - k);
    });
    if (token !== d.token) return;
    await tween(0.3, k => d.outer.position.lerpVectors(front, inside, k), ease.in);
    if (token !== d.token) return;
    d.mode = "inside";
    d.outer.visible = false;
  }

  async function ejectDisk(section) {
    const d = disks[section];
    const token = startAnim(d);
    d.outer.visible = true;
    const from = d.outer.position.clone();
    from.set(SLOT.x, SLOT.y, Math.min(from.z, FRONT_Z - DISK.d / 2 + 0.02));
    const front = new THREE.Vector3(SLOT.x, SLOT.y, FRONT_Z + DISK.d / 2 + 0.035);
    d.inner.rotation.y = wrapAngle(d.inner.rotation.y);
    const r0 = d.inner.rotation.y;
    await tween(0.32, k => {
      d.outer.position.lerpVectors(from, front, k);
      d.inner.rotation.y = r0 * (1 - k);
    }, ease.out);
    if (token !== d.token) return;
    await wait(0.25);
    if (token !== d.token) return;
    const home = HOMES[section];
    const end = new THREE.Vector3(home.x, DISK.t / 2, home.z);
    await tween(0.7, k => {
      d.outer.position.lerpVectors(front, end, k);
      d.outer.position.y += Math.sin(k * Math.PI) * 0.07;
      d.inner.rotation.y = home.ry * k;
    });
    if (token !== d.token) return;
    d.rest.copy(end);
    d.prev.copy(end);
    d.mode = "rest";
  }

  let lastState = "empty";
  function setDriveState(state) {
    driveState = state;
    if (state === "ready" && lastState !== "ready" && mode === "desk") sitAtDesk(true);
    if (state === "empty" && lastState !== "empty" && mode === "screen") sitAtDesk(false);
    lastState = state;
  }

  /* -------------------------------------------------------------- resize & visibility */
  let visible = true;
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = `${w}px`;
    renderer.domElement.style.height = `${h}px`;
    composer.setSize(w, h);
    bloom.setSize(w, h);
    cssRenderer.setSize(w, h);
    finish.uniforms.resolution.value.set(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
    dustMat.uniforms.scale.value = h * renderer.getPixelRatio() * 0.0045;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (mode === "desk" || mode === "screen") {
      const p = deskPose(mode === "screen");
      camera.position.copy(p.pos);
      camera.quaternion.copy(poseToQuat(p.pos, p.target));
      camera.fov = p.fov;
      camera.updateProjectionMatrix();
      syncScreenMount();
    } else if (mode === "globe") {
      const p = globePose();
      camera.position.copy(p.pos);
      camera.quaternion.copy(poseToQuat(p.pos, p.target));
      camera.fov = p.fov;
      camera.updateProjectionMatrix();
    }
  }
  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }, { threshold: 0 }).observe(stage);

  applyWalkCamera();
  syncHud();
  resize();

  // Optional URL view presets (?view=desk | shelf | bed | night)
  const viewParam = new URLSearchParams(location.search).get("view");
  if (viewParam === "desk" || viewParam === "screen") {
    mode = viewParam;
    syncHud();
    const p = deskPose(viewParam === "screen");
    camera.position.copy(p.pos);
    camera.quaternion.copy(poseToQuat(p.pos, p.target));
    camera.fov = p.fov;
    camera.updateProjectionMatrix();
    syncScreenMount();
  } else if (viewParam === "globe") {
    mode = "globe";
    syncHud();
    const p = globePose();
    camera.position.copy(p.pos);
    camera.quaternion.copy(poseToQuat(p.pos, p.target));
    camera.fov = p.fov;
    camera.updateProjectionMatrix();
  } else if (viewParam === "shelf") {
    player.pos.set(-0.25, EYE_H, 0.25);
    player.yaw = lookYaw = -1.45;
    player.pitch = lookPitch = -0.10;
    applyWalkCamera();
  } else if (viewParam === "night") {
    ceilingLightOn = false;
    swRocker.rotation.x = -0.22;
    blindsOpen = false;
    player.pos.set(0.55, EYE_H, 1.48);
    player.yaw = lookYaw = 0.42;
    player.pitch = lookPitch = -0.04;
    applyWalkCamera();
  }

  /* -------------------------------------------------------------- frame loop */
  const clock = new THREE.Clock();
  let elapsed = 0;
  let screenGlow = 0.2;
  let tvTick = 0;

  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 1 / 20);
    if (!visible || document.hidden) return;
    elapsed += dt;

    // Active tweens (floppies, eject)
    for (const t of tweens) {
      t.t = Math.min(1, t.t + dt / t.duration);
      t.update(t.curve(t.t));
      if (t.t >= 1) { tweens.delete(t); t.resolve(); }
    }

    // Camera tween or first-person walking
    if (camTween) {
      camTween.t = Math.min(1, camTween.t + dt / camTween.duration);
      const k = ease.inOut(camTween.t);
      camera.position.lerpVectors(camTween.fromPos, camTween.toPos, k);
      camera.quaternion.slerpQuaternions(camTween.fromQuat, camTween.toQuat, k);
      camera.fov = THREE.MathUtils.lerp(camTween.fromFov, camTween.toFov, k);
      camera.updateProjectionMatrix();
      if (camTween.t >= 1) {
        const done = camTween.onDone;
        camTween = null;
        done?.();
      }
    } else if (mode === "walk") {
      player.yaw = damp(player.yaw, lookYaw, 18, dt);
      player.pitch = damp(player.pitch, lookPitch, 18, dt);

      let fwd = 0, strafe = 0;
      if (keysDown.has("w") || keysDown.has("arrowup")) fwd += 1;
      if (keysDown.has("s") || keysDown.has("arrowdown")) fwd -= 1;
      if (keysDown.has("d") || keysDown.has("arrowright")) strafe += 1;
      if (keysDown.has("a") || keysDown.has("arrowleft")) strafe -= 1;

      const joyMag = Math.hypot(joy.x, joy.y);
      if (joyMag > 0.12) {
        fwd += joy.y;
        strafe += joy.x;
      }

      if (Math.abs(fwd) > 0.02 || Math.abs(strafe) > 0.02) {
        const len = Math.hypot(fwd, strafe);
        const throttle = Math.min(1, len);
        fwd /= len; strafe /= len;
        const speed = (keysDown.has("shift") || joyMag > 0.86 ? 2.25 : 1.55) * throttle;
        const sinY = Math.sin(player.yaw), cosY = Math.cos(player.yaw);
        const mx = (-sinY * fwd + cosY * strafe) * speed * dt;
        const mz = (-cosY * fwd - sinY * strafe) * speed * dt;
        if (!collides(player.pos.x + mx, player.pos.z)) player.pos.x += mx;
        if (!collides(player.pos.x, player.pos.z + mz)) player.pos.z += mz;
        bobPhase += dt * (speed > 1.8 ? 10.5 : 8.0);
        player.pos.y = damp(player.pos.y, EYE_H + Math.sin(bobPhase) * 0.02, 14, dt);
      } else {
        player.pos.y = damp(player.pos.y, EYE_H, 10, dt);
      }
      applyWalkCamera();
    }

    // Swivel chair smoothly tucks in when seated and returns when walking
    const targetChairZ = mode === "walk" ? CHAIR_REST.z : DESK.z + 0.62;
    const targetChairRy = mode === "walk" ? CHAIR_REST.ry : Math.PI;
    chairGroup.position.z = damp(chairGroup.position.z, targetChairZ, 6, dt);
    chairGroup.rotation.y = damp(chairGroup.rotation.y, targetChairRy, 6, dt);

    // Floppy disks hover/drag physics
    for (const d of Object.values(disks)) {
      d.hover = damp(d.hover, hoveredDisk === d && d.mode === "rest" ? 1 : 0, 14, dt);
      d.plastic.emissive.setRGB(0.05 * d.hover, 0.06 * d.hover, 0.05 * d.hover);
      if (d.mode === "drag") {
        const o = d.outer.position;
        o.x = damp(o.x, d.target.x, 20, dt);
        o.y = damp(o.y, d.target.y, 14, dt);
        o.z = damp(o.z, d.target.z, 20, dt);
      } else if (d.mode === "rest") {
        const o = d.outer.position;
        o.x = damp(o.x, d.rest.x, 16, dt);
        o.y = damp(o.y, d.rest.y + d.hover * 0.012, 12, dt);
        o.z = damp(o.z, d.rest.z, 16, dt);
      }
      if ((d.mode === "drag" || d.mode === "rest") && dt > 1e-4) {
        const vx = (d.outer.position.x - d.prev.x) / dt;
        const vz = (d.outer.position.z - d.prev.z) / dt;
        d.outer.rotation.z = damp(d.outer.rotation.z, clamp(-vx * 0.5, -0.5, 0.5), 10, dt);
        d.outer.rotation.x = damp(d.outer.rotation.x, clamp(vz * 0.5, -0.5, 0.5), 10, dt);
      }
      d.prev.copy(d.outer.position);
    }

    // Room lighting & era animations
    ceilingLight.intensity = damp(ceilingLight.intensity, ceilingLightOn ? 2.85 : 0.0, 8, dt);
    ceilDomeMat.emissiveIntensity = damp(ceilDomeMat.emissiveIntensity, ceilingLightOn ? 1.35 : 0.0, 8, dt);
    // Glow-in-the-dark ceiling stars brighten when ceiling light is off!
    starMat.opacity = damp(starMat.opacity, ceilingLightOn ? 0.08 : 0.85, 3, dt);

    // Venetian blinds slats & golden sunlight
    const slatAngle = blindsOpen ? 0.12 : 1.38;
    for (const s of blindSlats) s.rotation.x = damp(s.rotation.x, slatAngle, 10, dt);
    sunLight.intensity = damp(sunLight.intensity, blindsOpen ? 2.75 : 0.22, 6, dt);
    dustMat.uniforms.alpha.value = damp(dustMat.uniforms.alpha.value, blindsOpen ? 0.34 : 0.1, 4, dt);

    // Desk lamp
    deskLampLight.intensity = damp(deskLampLight.intensity, deskLampOn ? 1.85 : 0.0, 12, dt);
    bulbMat.emissiveIntensity = damp(bulbMat.emissiveIntensity, deskLampOn ? 3.2 : 0.0, 12, dt);

    // Lava lamp wax blobs & glow
    lavaLight.intensity = damp(lavaLight.intensity, lavaLampOn ? 1.15 + Math.sin(elapsed * 1.4) * 0.12 : 0.0, 5, dt);
    lavaGlassMat.emissiveIntensity = damp(lavaGlassMat.emissiveIntensity, lavaLampOn ? 0.72 : 0.02, 5, dt);
    waxMat.emissiveIntensity = damp(waxMat.emissiveIntensity, lavaLampOn ? 2.6 : 0.0, 5, dt);
    for (const b of lavaBlobs) {
      const y = lavaLampOn
        ? 0.14 + (0.5 + 0.5 * Math.sin(elapsed * b.userData.speed + b.userData.phase)) * 0.16
        : 0.125;
      b.position.y = damp(b.position.y, y, 2.5, dt);
      b.position.x = b.userData.rx * Math.cos(elapsed * 0.4 + b.userData.phase);
      b.position.z = b.userData.rx * Math.sin(elapsed * 0.5 + b.userData.phase);
      b.scale.set(1, 0.85 + 0.3 * Math.sin(elapsed * 0.9 + b.userData.phase), 1);
    }

    // Boombox equalizer bars
    const tapeOn = roomAudio.isTapePlaying();
    eqBars.forEach((bar, i) => {
      const target = tapeOn ? 0.25 + 0.85 * Math.abs(Math.sin(elapsed * (5.5 + i * 1.4) + i)) : 0.08;
      bar.scale.y = damp(bar.scale.y, target, 14, dt);
    });

    // Interactive Shelf Plasma Globe (live camera-facing filaments + fingertip attraction!)
    const gTarget = GLOBE_GASES[globeGasKey];
    const gc = 1 - Math.exp(-5 * dt);
    globeCol.inner.lerp(gTarget.inner, gc);
    globeCol.outer.lerp(gTarget.outer, gc);
    globeCol.core.lerp(gTarget.core, gc);
    mbCoreMat.emissive.copy(globeCol.inner);
    mbCoronaMat.color.lerpColors(globeCol.core, globeCol.inner, 0.45);
    boltLight.color.lerpColors(globeCol.inner, globeCol.outer, 0.35);

    const wantTouch = mode === "globe" && globeTouch.active ? (globeTouch.pressed ? 1.0 : 0.46) : 0;
    globeTouch.strength = damp(globeTouch.strength, wantTouch, wantTouch > 0 ? 14 : 7, dt);
    globeTouch.warm = damp(globeTouch.warm, globeTouch.pressed ? 1 : 0, globeTouch.pressed ? 2.8 : 1.2, dt);
    mbGlassMat.uniforms.uTouchDir.value.copy(globeTouch.dirLocal);
    mbGlassMat.uniforms.uTouchStrength.value = Math.max(globeTouch.strength * 0.85, globeTouch.warm);
    if (mode === "globe") roomAudio.setPlasmaTouch(globeTouch.pressed ? globeTouch.strength : 0);

    // Transform camera position into pMesh local space for ribbon facing
    pTmp.eyeL.copy(camera.position);
    pMesh.worldToLocal(pTmp.eyeL);

    const litCount = Math.round(THREE.MathUtils.lerp(8, PLASMA_MAX, globeStorm));
    // Rank closest filaments to the fingertip when touching
    let closest = [];
    if (globeTouch.strength > 0.04) {
      closest = plasmaFilaments.slice(0, litCount)
        .map((f, idx) => ({ idx, dot: f.dir.dot(globeTouch.dirLocal) }))
        .sort((a, b) => b.dot - a.dot)
        .slice(0, globeTouch.pressed ? 6 : 2)
        .map(o => o.idx);
    }

    let pCur = 0;
    for (let fIdx = 0; fIdx < PLASMA_MAX; fIdx++) {
      const f = plasmaFilaments[fIdx];
      const rank = closest.indexOf(fIdx);
      const isMain = rank === 0;
      const isFan = rank > 0;
      f.life += dt;
      if (f.life > f.span && rank < 0) {
        f.life = 0;
        const ny = -0.8 + pr() * 1.15;
        const na = pr() * Math.PI * 2;
        const nr = Math.sqrt(Math.max(0, 1 - ny * ny));
        f.dir.set(Math.cos(na) * nr, ny, Math.sin(na) * nr);
      } else {
        // Gentle convection upward + swirl
        f.dir.y += (0.14 + globeStorm * 0.1) * dt;
        const sw = elapsed * f.speed + f.phase;
        f.dir.x += Math.sin(sw) * 0.16 * dt;
        f.dir.z += Math.cos(sw * 1.1) * 0.16 * dt;
        f.dir.normalize();
      }
      f.pull = damp(f.pull, isMain ? globeTouch.strength : isFan ? globeTouch.strength * 0.92 : 0, isMain ? 16 : 9, dt);
      f.tip.copy(f.dir).lerp(globeTouch.dirLocal, f.pull).normalize();

      const active = fIdx < litCount;
      const dimOthers = 1 - globeTouch.strength * 0.55;
      const bright = active ? (rank >= 0 ? 1.25 + (isMain ? 0.7 : 0.3) : dimOthers * 0.85) : 0;
      const heat = clamp(f.pull * (isMain ? 1.0 : 0.65), 0, 1);

      pTmp.u.crossVectors(f.tip, f.side);
      if (pTmp.u.lengthSq() < 1e-4) pTmp.u.crossVectors(f.tip, pTmp.up);
      pTmp.u.normalize();
      pTmp.w.crossVectors(f.tip, pTmp.u);

      const amp = 0.013 * (1 - f.pull * 0.45) + (isFan ? 0.008 * f.pull : 0);
      const fanAng = rank * 1.3 + elapsed * 2.2;

      for (let n = 0; n < PLASMA_PTS; n++) {
        const u = n / (PLASMA_PTS - 1);
        const rad = THREE.MathUtils.lerp(GLOBE_CORE, GLOBE_INNER, u);
        const env = Math.sin(Math.PI * u);
        const w1 = (Math.sin(u * 6 + elapsed * 3.8 + f.phase) * 0.65 + Math.sin(u * 13 - elapsed * 6.5 + f.phase) * 0.35) * amp * env;
        const w2 = (Math.cos(u * 5.5 - elapsed * 4.2 + f.phase) * 0.65 + Math.sin(u * 11 + elapsed * 5.8 + f.phase) * 0.35) * amp * env;
        const fan = isFan ? env * 0.012 * f.pull : 0;
        pTmp.p.copy(f.tip).multiplyScalar(rad)
          .addScaledVector(pTmp.u, w1 + Math.cos(fanAng) * fan)
          .addScaledVector(pTmp.w, w2 + Math.sin(fanAng) * fan);
        if (pTmp.p.length() > GLOBE_INNER) pTmp.p.setLength(GLOBE_INNER);

        if (n === 0) pTmp.t.copy(f.tip);
        else pTmp.t.subVectors(pTmp.p, pTmp.q);
        pTmp.q.copy(pTmp.p);

        pTmp.look.subVectors(pTmp.p, pTmp.eyeL);
        pTmp.across.crossVectors(pTmp.t, pTmp.look);
        if (pTmp.across.lengthSq() < 1e-8) pTmp.across.copy(pTmp.lastA);
        else pTmp.across.normalize();
        if (n > 0 && pTmp.across.dot(pTmp.lastA) < 0) pTmp.across.negate();
        pTmp.lastA.copy(pTmp.across);
        const halfW = (0.0022 + heat * 0.0014) * (1 - u * 0.35);
        pTmp.across.multiplyScalar(halfW);

        const idx2 = pCur * 2;
        pPosArr[idx2 * 3] = pPosArr[idx2 * 3 + 3] = pTmp.p.x;
        pPosArr[idx2 * 3 + 1] = pPosArr[idx2 * 3 + 4] = pTmp.p.y;
        pPosArr[idx2 * 3 + 2] = pPosArr[idx2 * 3 + 5] = pTmp.p.z;
        pSideArr[idx2 * 3] = -pTmp.across.x; pSideArr[idx2 * 3 + 1] = -pTmp.across.y; pSideArr[idx2 * 3 + 2] = -pTmp.across.z;
        pSideArr[idx2 * 3 + 3] = pTmp.across.x; pSideArr[idx2 * 3 + 4] = pTmp.across.y; pSideArr[idx2 * 3 + 5] = pTmp.across.z;
        pInfoArr[idx2 * 4] = -1; pInfoArr[idx2 * 4 + 4] = 1;
        pInfoArr[idx2 * 4 + 1] = pInfoArr[idx2 * 4 + 5] = bright;
        pInfoArr[idx2 * 4 + 2] = pInfoArr[idx2 * 4 + 6] = u;
        pInfoArr[idx2 * 4 + 3] = pInfoArr[idx2 * 4 + 7] = heat;
        pCur++;
      }
    }
    pAttrPos.needsUpdate = true;
    pAttrSide.needsUpdate = true;
    pAttrInfo.needsUpdate = true;
    boltLight.intensity = (0.75 + globeStorm * 0.4 + globeTouch.strength * 0.65) * (0.94 + 0.06 * Math.sin(elapsed * 24));

    // Live Digital Alarm Clock + CRT TV animation (~15 fps for canvas updates)
    tvTick += dt;
    if (tvTick > 0.07) {
      tvTick = 0;
      clockTex.update();
      tvTex.update(tvChannel, elapsed);
    }
    tvLight.intensity = damp(tvLight.intensity, tvChannel === 0 ? 0 : tvChannel === 3 ? 0.65 + Math.random() * 0.25 : 0.85, 8, dt);
    tvLight.color.set(tvChannel === 1 ? "#b65cff" : tvChannel === 2 ? "#89d6ff" : "#d8e6f0");

    // Drive LED, slot glow & CRT phosphor light
    const flicker = 0.5 + 0.5 * Math.sin(elapsed * 38) * Math.sin(elapsed * 11.3);
    driveLedMat.emissiveIntensity = driveState === "loading" ? 2 + flicker * 4 : driveState === "ready" ? 0.9 : 0;
    reject = Math.max(0, reject - dt * 1.6);
    driveLedMat.emissive.set(reject > 0 ? "#ff4a2e" : "#4cff3a");
    if (reject > 0) driveLedMat.emissiveIntensity = 3 * (Math.sin(elapsed * 30) > 0 ? 1 : 0.2);
    slotGlowMat.opacity = damp(slotGlowMat.opacity, inZone ? (isBusy() ? 0 : 0.55 + 0.25 * Math.sin(elapsed * 9)) : dragDisk ? 0.14 : 0, 12, dt);

    const glowTarget = driveState === "ready" ? 1 : driveState === "loading" ? 0.35 + flicker * 0.4 : 0.22;
    screenGlow = damp(screenGlow, glowTarget, 6, dt);
    screenLight.intensity = screenGlow * 5.2 * (0.97 + 0.03 * Math.sin(elapsed * 60));
    glassMat.emissiveIntensity = 0.12 + screenGlow * 0.5;

    // Update hover interaction prompt
    if (hoveredInteractive) {
      promptEl.hidden = false;
      promptEl.textContent = hoveredInteractive.getLabel ? hoveredInteractive.getLabel() : hoveredInteractive.label;
    } else if (hoveredDisk) {
      promptEl.hidden = false;
      promptEl.textContent = `Floppy Disk (${hoveredDisk.section}) · Click or drag into drive`;
    } else {
      promptEl.hidden = true;
    }

    dustMat.uniforms.time.value = elapsed;
    finish.uniforms.time.value = elapsed;

    composer.render();
    cssRenderer.render(cssScene, camera);
  }

  frame();

  return {
    insertDisk,
    ejectDisk,
    setDriveState,
    setSoundEnabled: on => roomAudio.setEnabled(on),
    sitAtDesk,
    standUp
  };
}
