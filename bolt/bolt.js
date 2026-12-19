// Bolt · Interactive 3D Plasma Globe
// Plain three.js WebGL2 rebuild inspired by Codevember 2026 Day 21 (Bolt).
// Touch or drag the glass to gather lightning; drag outside to orbit.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

if (window.self !== window.top) document.body.classList.add("embedded");
if (new URLSearchParams(location.search).has("preview")) document.body.classList.add("preview");

/* ------------------------------------------------------------------ constants */
const GLASS = 1.0;
const INNER = 0.968;
const CORE = 0.088;
const CONTACTS = 5;
const FOLLOWERS = 5;
const MAX = 26;
const STRANDS = 2;
const MAIN = 34;
const FORKS = 2;
const FORK_PTS = 14;
const PER = STRANDS * MAIN + FORKS * FORK_PTS;

const GASES = {
  classic: { inner: new THREE.Color("#7488ff"), outer: new THREE.Color("#ff38b4"), core: new THREE.Color("#eceeff") },
  neon:    { inner: new THREE.Color("#ff6a3a"), outer: new THREE.Color("#ff2a1a"), core: new THREE.Color("#ffe0c0") },
  argon:   { inner: new THREE.Color("#9466ff"), outer: new THREE.Color("#d26cff"), core: new THREE.Color("#f2e6ff") },
  xenon:   { inner: new THREE.Color("#4f86ff"), outer: new THREE.Color("#58d6ff"), core: new THREE.Color("#e4f6ff") }
};

const damp = (a, b, lambda, dt) => THREE.MathUtils.lerp(a, b, 1 - Math.exp(-lambda * dt));
const clamp = THREE.MathUtils.clamp;
const smoothstep = THREE.MathUtils.smoothstep;

function rand(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function slerpTo(d, e, f, out) {
  const cos = clamp(d.dot(e), -1, 1);
  const angle = Math.acos(cos);
  if (angle < 1e-4) return out.copy(d);
  const s = Math.sin(angle);
  const a = Math.sin((1 - f) * angle) / s;
  const b = Math.sin(f * angle) / s;
  return out.set(d.x * a + e.x * b, d.y * a + e.y * b, d.z * a + e.z * b);
}

/* ------------------------------------------------------------------ audio */
function createVoice() {
  let ctx = null;
  let master = null;
  let fizzGain = null;
  let sizzleGain = null;
  let buzzGain = null;
  let buzzTone = null;
  let buzzSaw = null;
  let buzzHum = null;
  let enabled = true;
  let noiseBuf = null;

  function init() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();

    const rate = ctx.sampleRate;
    noiseBuf = ctx.createBuffer(1, rate * 2, rate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    master = ctx.createGain();
    master.gain.value = enabled ? 0.55 : 0;
    comp.connect(master).connect(ctx.destination);

    // Ambient gas fizz
    const fizzSrc = ctx.createBufferSource();
    fizzSrc.buffer = noiseBuf;
    fizzSrc.loop = true;
    const fizzBp = ctx.createBiquadFilter();
    fizzBp.type = "bandpass";
    fizzBp.frequency.value = 5000;
    fizzBp.Q.value = 0.9;
    fizzGain = ctx.createGain();
    fizzGain.gain.value = 0;
    fizzSrc.connect(fizzBp).connect(fizzGain).connect(comp);
    fizzSrc.start();

    // Chopped high-voltage sizzle
    const sizSrc = ctx.createBufferSource();
    sizSrc.buffer = noiseBuf;
    sizSrc.loop = true;
    const chop = ctx.createGain();
    chop.gain.value = 0.5;
    const chopper = ctx.createOscillator();
    chopper.type = "sawtooth";
    chopper.frequency.value = 120;
    const chopDepth = ctx.createGain();
    chopDepth.gain.value = 0.5;
    chopper.connect(chopDepth).connect(chop.gain);
    const sizHp = ctx.createBiquadFilter();
    sizHp.type = "highpass";
    sizHp.frequency.value = 2600;
    sizzleGain = ctx.createGain();
    sizzleGain.gain.value = 0;
    sizSrc.connect(chop).connect(sizHp).connect(sizzleGain).connect(comp);
    sizSrc.start();
    chopper.start();

    // Touch buzz: soft-clipped 120 Hz saw + 60 Hz mains hum
    const curve = new Float32Array(512);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2);
    }
    const shaper = ctx.createWaveShaper();
    shaper.curve = curve;
    buzzSaw = ctx.createOscillator();
    buzzSaw.type = "sawtooth";
    buzzSaw.frequency.value = 120;
    buzzTone = ctx.createBiquadFilter();
    buzzTone.type = "bandpass";
    buzzTone.frequency.value = 880;
    buzzTone.Q.value = 0.75;
    buzzHum = ctx.createOscillator();
    buzzHum.type = "sine";
    buzzHum.frequency.value = 60;
    const humLvl = ctx.createGain();
    humLvl.gain.value = 0.55;
    buzzGain = ctx.createGain();
    buzzGain.gain.value = 0;
    buzzSaw.connect(shaper).connect(buzzTone).connect(buzzGain).connect(comp);
    buzzHum.connect(humLvl).connect(buzzGain);
    buzzSaw.start();
    buzzHum.start();
  }

  function wake() {
    init();
    if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
  }

  function tick(volume = 0.08) {
    if (!ctx || !enabled || ctx.state !== "running" || !noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 2400 + Math.random() * 2600;
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.028);
    src.connect(bp).connect(g).connect(master);
    src.start(now, Math.random() * 1.5, 0.035);
  }

  function update(touchTotal, speed, storm, flicker) {
    if (!ctx || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const t = clamp(touchTotal, 0, 1.4);
    fizzGain.gain.setTargetAtTime(0.012 + storm * 0.018, now, 0.08);
    sizzleGain.gain.setTargetAtTime(t * 0.14 * flicker, now, 0.05);
    buzzGain.gain.setTargetAtTime(t * 0.22 * flicker, now, 0.06);
    buzzTone.frequency.setTargetAtTime(750 + t * 500 + speed * 900, now, 0.06);
    buzzSaw.frequency.setTargetAtTime(120 + speed * 14, now, 0.08);
  }

  function setEnabled(on) {
    enabled = on;
    if (master && ctx) master.gain.setTargetAtTime(on ? 0.55 : 0, ctx.currentTime, 0.05);
  }

  return { wake, tick, update, setEnabled };
}

/* ------------------------------------------------------------------ plasma sim */
function createPlasma() {
  const r = rand(2111);
  const up = new THREE.Vector3(0, 1, 0);
  const tmp = {
    a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(),
    u: new THREE.Vector3(), w: new THREE.Vector3(), p: new THREE.Vector3(),
    q: new THREE.Vector3(), t: new THREE.Vector3(), look: new THREE.Vector3(),
    across: new THREE.Vector3(), eye: new THREE.Vector3(), lastAcross: new THREE.Vector3(),
    fDir: new THREE.Vector3(), fStart: new THREE.Vector3(), fEnd: new THREE.Vector3(),
    fSide: new THREE.Vector3()
  };

  function strikeDir(out) {
    const y = -0.82 + r() * 1.15;
    const a = r() * Math.PI * 2;
    const rad = Math.sqrt(Math.max(0, 1 - y * y));
    return out.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
  }

  function makeFrame(d, hint, u, w) {
    u.crossVectors(d, hint);
    if (u.lengthSq() < 1e-5) u.crossVectors(d, up);
    u.normalize();
    w.crossVectors(d, u);
  }

  const filaments = [];
  for (let i = 0; i < MAX; i++) {
    const y = 1 - ((i + 0.5) / MAX) * 1.75;
    const a = i * 2.39996;
    const rad = Math.sqrt(Math.max(0, 1 - y * y));
    const end = new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad);
    filaments.push({
      end,
      vel: new THREE.Vector3(),
      side: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(),
      seed: Float32Array.from({ length: 12 }, () => r()),
      life: r() * 6,
      span: 2.8 + r() * 6.5,
      shown: 1,
      grow: 1,
      dying: false,
      lock: 0,
      gather: 0,
      joined: -1,
      slot: 0,
      tip: end.clone(),
      tipBright: 0,
      forks: Array.from({ length: FORKS }, () => ({
        on: r() > 0.45,
        at: 0.48 + r() * 0.28,
        angle: r() * Math.PI * 2,
        spread: 0.16 + r() * 0.22,
        life: r() * 1.2,
        span: 0.45 + r() * 1.2,
        gap: r() * 0.9,
        phase: r() * 10
      }))
    });
  }

  const contacts = Array.from({ length: CONTACTS }, () => ({
    id: null,
    at: new THREE.Vector3(0, 0, 1),
    strength: 0,
    want: 0,
    held: 0,
    warm: 0,
    live: false,
    bolt: -1
  }));

  // Single ribbon BufferGeometry for all strands & forks
  const TOTAL_PTS = MAX * PER;
  const posArr = new Float32Array(TOTAL_PTS * 2 * 3);
  const sideArr = new Float32Array(TOTAL_PTS * 2 * 3);
  const infoArr = new Float32Array(TOTAL_PTS * 2 * 4);
  const haloArr = new Float32Array(TOTAL_PTS * 2);
  const indices = [];

  function pushStrip(start, count) {
    for (let i = 0; i < count - 1; i++) {
      const a = (start + i) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  for (let f = 0; f < MAX; f++) {
    const base = f * PER;
    for (let s = 0; s < STRANDS; s++) pushStrip(base + s * MAIN, MAIN);
    for (let k = 0; k < FORKS; k++) pushStrip(base + STRANDS * MAIN + k * FORK_PTS, FORK_PTS);
  }

  const geometry = new THREE.BufferGeometry();
  const attrPos = new THREE.BufferAttribute(posArr, 3).setUsage(THREE.DynamicDrawUsage);
  const attrSide = new THREE.BufferAttribute(sideArr, 3).setUsage(THREE.DynamicDrawUsage);
  const attrInfo = new THREE.BufferAttribute(infoArr, 4).setUsage(THREE.DynamicDrawUsage);
  const attrHalo = new THREE.BufferAttribute(haloArr, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", attrPos);
  geometry.setAttribute("aSide", attrSide);
  geometry.setAttribute("aInfo", attrInfo);
  geometry.setAttribute("aHalo", attrHalo);
  geometry.setIndex(indices);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.3);

  // Tip splashes data: xyz = direction on inner glass, w = brightness
  const splashes = new Float32Array(MAX * 4);
  const spine = Array.from({ length: MAIN }, () => new THREE.Vector3());

  let cursor = 0;
  let stripStart = true;

  function write(p, t, half, bright, along, heat, glow) {
    tmp.look.subVectors(p, tmp.eye);
    const a = tmp.across.crossVectors(t, tmp.look);
    const len = a.length();
    const sideOn = len / Math.max(1e-7, t.length() * tmp.look.length());
    bright *= smoothstep(sideOn, 0.03, 0.16);
    glow *= smoothstep(sideOn, 0.08, 0.35);
    if (len < 1e-6) a.copy(tmp.lastAcross);
    else a.multiplyScalar(1 / len);
    if (!stripStart && a.dot(tmp.lastAcross) < 0) a.negate();
    tmp.lastAcross.copy(a);
    stripStart = false;
    a.multiplyScalar(half);

    const i = cursor * 2;
    posArr[i * 3] = posArr[i * 3 + 3] = p.x;
    posArr[i * 3 + 1] = posArr[i * 3 + 4] = p.y;
    posArr[i * 3 + 2] = posArr[i * 3 + 5] = p.z;
    sideArr[i * 3] = -a.x;
    sideArr[i * 3 + 1] = -a.y;
    sideArr[i * 3 + 2] = -a.z;
    sideArr[i * 3 + 3] = a.x;
    sideArr[i * 3 + 4] = a.y;
    sideArr[i * 3 + 5] = a.z;
    infoArr[i * 4] = -1;
    infoArr[i * 4 + 4] = 1;
    infoArr[i * 4 + 1] = infoArr[i * 4 + 5] = bright;
    infoArr[i * 4 + 2] = infoArr[i * 4 + 6] = along;
    infoArr[i * 4 + 3] = infoArr[i * 4 + 7] = heat;
    haloArr[i] = haloArr[i + 1] = glow;
    cursor++;
  }

  function blank(count) {
    const i = cursor * 2;
    posArr.fill(0, i * 3, (i + count * 2) * 3);
    sideArr.fill(0, i * 3, (i + count * 2) * 3);
    infoArr.fill(0, i * 4, (i + count * 2) * 4);
    haloArr.fill(0, i, i + count * 2);
    cursor += count;
  }

  function wave(s, o, x, t) {
    return (
      Math.sin(x * (2.2 + s[o] * 1.8) + t * (0.9 + s[o + 1] * 0.7) + s[o + 2] * 6.28) * 0.62 +
      Math.sin(x * (5.0 + s[o + 1] * 2.5) - t * (1.6 + s[o + 2] * 0.9) + s[o] * 6.28) * 0.28 +
      Math.sin(x * (9.5 + s[o + 2] * 3.5) + t * (2.8 + s[o]) + s[o + 1] * 6.28) * 0.1
    );
  }

  let time = 0;

  function step(dt, camera, storm, voice) {
    time += dt;
    tmp.eye.copy(camera.position);

    const activeCount = Math.round(THREE.MathUtils.lerp(11, MAX, storm));
    let totalTouch = 0;

    // Update contacts & pick bolts + followers
    for (let i = 0; i < MAX; i++) {
      filaments[i].joined = -1;
      filaments[i].slot = 0;
    }

    for (let cIdx = 0; cIdx < CONTACTS; cIdx++) {
      const c = contacts[cIdx];
      c.strength = damp(c.strength, c.live ? c.want : 0, c.live ? 16 : 8, dt);
      if (c.live && c.want > 0.5) {
        c.held = Math.min(3, c.held + dt);
        c.warm = damp(c.warm, 1, 2.2, dt);
      } else {
        c.held = Math.max(0, c.held - dt * 2.5);
        c.warm = damp(c.warm, 0, 1.1, dt);
      }
      totalTouch += c.strength;

      if (c.strength > 0.04) {
        // Ensure a locked main bolt
        if (c.bolt < 0 || c.bolt >= activeCount || filaments[c.bolt].dying) {
          let best = -1, bestDot = -2;
          for (let i = 0; i < activeCount; i++) {
            const f = filaments[i];
            if (f.joined >= 0) continue;
            const d = f.end.dot(c.at);
            if (d > bestDot) { bestDot = d; best = i; }
          }
          c.bolt = best;
        }
        if (c.bolt >= 0) {
          filaments[c.bolt].joined = cIdx;
          filaments[c.bolt].slot = 0;
        }
        // Pull nearby followers into a fan
        const wantFollowers = Math.round(FOLLOWERS * clamp(c.strength * 1.15, 0, 1));
        const ranked = [];
        for (let i = 0; i < activeCount; i++) {
          if (filaments[i].joined >= 0) continue;
          ranked.push({ i, dot: filaments[i].end.dot(c.at) });
        }
        ranked.sort((a, b) => b.dot - a.dot);
        for (let k = 0; k < Math.min(wantFollowers, ranked.length); k++) {
          filaments[ranked[k].i].joined = cIdx;
          filaments[ranked[k].i].slot = k + 1;
        }
      } else {
        c.bolt = -1;
      }
    }

    const dimOthers = 1 - clamp(totalTouch, 0, 1) * 0.55;
    cursor = 0;

    for (let i = 0; i < MAX; i++) {
      const f = filaments[i];
      const enabled = i < activeCount;
      const c = f.joined >= 0 ? contacts[f.joined] : null;
      const isBolt = c !== null && f.slot === 0;
      const isFollower = c !== null && f.slot > 0;

      // Filament lifecycle & convection
      f.life += dt;
      if (!enabled) {
        f.shown = damp(f.shown, 0, 6, dt);
      } else if (f.dying) {
        f.shown = damp(f.shown, 0, 7, dt);
        if (f.shown < 0.02) {
          strikeDir(f.end);
          f.vel.set(0, 0, 0);
          f.life = 0;
          f.span = 2.6 + r() * 6.5;
          f.dying = false;
          f.grow = 0;
          f.shown = 0.08;
          if (r() < 0.16) voice.tick(0.035);
        }
      } else {
        f.grow = Math.min(1, f.grow + dt * 11);
        f.shown = damp(f.shown, 1, 9, dt);
        if (!c && (f.life > f.span || f.end.y > 0.93)) f.dying = true;
      }

      // Free drift: rise with warm gas + gentle wander + neighbor repulsion
      const swirl = time * 0.55 + f.seed[0] * 12;
      f.vel.x += (Math.sin(swirl) * 0.14 - f.vel.x * 2.4) * dt;
      f.vel.y += (0.14 + storm * 0.12 - f.vel.y * 2.4) * dt;
      f.vel.z += (Math.cos(swirl * 1.13) * 0.14 - f.vel.z * 2.4) * dt;

      // Keep filaments spread apart
      for (let j = i + 1; j < activeCount; j++) {
        const g = filaments[j];
        const dx = f.end.x - g.end.x, dy = f.end.y - g.end.y, dz = f.end.z - g.end.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > 1e-4 && d2 < 0.36) {
          const push = (0.36 - d2) * 0.75 * dt;
          f.vel.x += dx * push; f.vel.y += dy * push; f.vel.z += dz * push;
          g.vel.x -= dx * push; g.vel.y -= dy * push; g.vel.z -= dz * push;
        }
      }

      // Project velocity onto tangent plane of the sphere
      const vDot = f.vel.dot(f.end);
      f.vel.addScaledVector(f.end, -vDot);
      f.end.addScaledVector(f.vel, dt).normalize();

      f.lock = damp(f.lock, isBolt ? c.strength : 0, 14, dt);
      f.gather = damp(f.gather, isFollower ? c.strength : 0, 9, dt);

      // Compute tip direction on the glass
      if (c && (f.lock > 0.01 || f.gather > 0.01)) {
        const pull = isBolt ? f.lock : f.gather * 0.92;
        slerpTo(f.end, c.at, pull, f.tip).normalize();
      } else {
        f.tip.copy(f.end);
      }

      const flicker = 0.86 + 0.14 * Math.sin(time * (26 + f.seed[3] * 24) + f.seed[4] * 10);
      const heat = clamp(f.lock * 0.95 + f.gather * 0.55 + (c ? c.held * 0.15 : 0), 0, 1);
      const baseBright = f.shown * flicker * (c ? 1.15 + f.lock * 0.75 + f.gather * 0.35 : dimOthers * (0.72 + storm * 0.32));

      if (baseBright < 0.02) {
        blank(PER);
        splashes[i * 4 + 3] = 0;
        continue;
      }

      splashes[i * 4] = f.tip.x;
      splashes[i * 4 + 1] = f.tip.y;
      splashes[i * 4 + 2] = f.tip.z;
      splashes[i * 4 + 3] = baseBright * f.grow;

      makeFrame(f.tip, f.side, tmp.u, tmp.w);
      const speed = 1.0 + storm * 0.8 + heat * 1.4;
      const ampBase = (0.095 + f.seed[5] * 0.05) * (1 - f.lock * 0.48) + (isFollower ? 0.045 : 0);
      const fanAngle = f.slot * 1.25 + time * 1.1;

      // Draw STRANDS twisted ribbons along the filament
      for (let s = 0; s < STRANDS; s++) {
        stripStart = true;
        const twistPhase = s * Math.PI + f.seed[6] * 6.28;
        const strandBright = s === 0 ? baseBright : baseBright * 0.62;
        for (let n = 0; n < MAIN; n++) {
          const u = n / (MAIN - 1);
          const rad = THREE.MathUtils.lerp(CORE, INNER, u);
          const env = Math.sin(Math.PI * Math.pow(u, 0.82));
          const w1 = wave(f.seed, 0, u, time * speed) * ampBase * env;
          const w2 = wave(f.seed, 4, u, time * speed * 1.15) * ampBase * 0.78 * env;

          // Subtle helical rope twist between strands + fan spread for followers
          const twist = (0.008 + heat * 0.007) * env;
          const tx = Math.cos(u * 14 - time * 5 + twistPhase) * twist;
          const ty = Math.sin(u * 14 - time * 5 + twistPhase) * twist;
          const fan = isFollower ? Math.sin(Math.PI * u) * 0.085 * f.gather : 0;

          tmp.p
            .copy(f.tip)
            .multiplyScalar(rad)
            .addScaledVector(tmp.u, w1 + tx + Math.cos(fanAngle) * fan)
            .addScaledVector(tmp.w, w2 + ty + Math.sin(fanAngle) * fan);

          // Keep strictly inside the glass
          const pLen = tmp.p.length();
          if (pLen > INNER) tmp.p.multiplyScalar(INNER / pLen);

          if (s === 0) spine[n].copy(tmp.p);
          if (n === 0) tmp.t.copy(f.tip);
          else tmp.t.subVectors(tmp.p, tmp.q);
          tmp.q.copy(tmp.p);

          const reached = f.grow >= 1 ? 1 : 1 - smoothstep(u, f.grow - 0.14, f.grow);
          const lead = f.grow < 1 ? 1 + 2.2 * Math.exp(-Math.pow((u - f.grow) / 0.06, 2)) : 1;
          const width = (0.0072 + heat * 0.0045) * (1 - u * 0.35) * (s === 0 ? 1 : 0.72);
          write(tmp.p, tmp.t, width, strandBright * reached * lead, u, heat, 0.85 * reached);
        }
      }

      // Draw FORKS peeling off the trunk toward the glass
      for (let k = 0; k < FORKS; k++) {
        const fk = f.forks[k];
        fk.life += dt;
        if (fk.on) {
          if (fk.life > fk.span) {
            fk.on = false;
            fk.gap = 0.25 + r() * 1.1;
            fk.life = 0;
          }
        } else if (fk.life > fk.gap) {
          fk.on = true;
          fk.at = 0.42 + r() * 0.34;
          fk.angle = r() * Math.PI * 2;
          fk.spread = 0.14 + r() * 0.22;
          fk.life = 0;
          fk.span = 0.35 + r() * 0.95;
          fk.phase = r() * 10;
        }

        if (!fk.on || f.grow < fk.at) {
          blank(FORK_PTS);
          continue;
        }

        const envLife = Math.sin(Math.PI * clamp(fk.life / fk.span, 0, 1));
        const idx = clamp(Math.floor(fk.at * (MAIN - 1)), 2, MAIN - 3);
        tmp.fStart.copy(spine[idx]);
        tmp.fDir
          .copy(f.tip)
          .addScaledVector(tmp.u, Math.cos(fk.angle) * fk.spread)
          .addScaledVector(tmp.w, Math.sin(fk.angle) * fk.spread)
          .normalize();
        tmp.fEnd.copy(tmp.fDir).multiplyScalar(INNER);
        tmp.fSide.crossVectors(tmp.fDir, tmp.fStart).normalize();

        stripStart = true;
        for (let n = 0; n < FORK_PTS; n++) {
          const x = n / (FORK_PTS - 1);
          const peel = x * x * (3 - 2 * x);
          tmp.p.lerpVectors(tmp.fStart, tmp.fEnd, x);
          const jitter = Math.sin(Math.PI * x) * peel * 0.032 * Math.sin(x * 8 - time * 9 + fk.phase);
          tmp.p.addScaledVector(tmp.fSide, jitter);
          const pLen = tmp.p.length();
          if (pLen > INNER) tmp.p.multiplyScalar(INNER / pLen);

          if (n === 0) tmp.t.subVectors(spine[idx + 1], spine[idx - 1]);
          else tmp.t.subVectors(tmp.p, tmp.q);
          tmp.q.copy(tmp.p);

          const along = THREE.MathUtils.lerp(fk.at, 1, x);
          const w = (0.0052 + heat * 0.002) * (1 - x * 0.55);
          write(tmp.p, tmp.t, w, baseBright * envLife * 0.72 * (1 - x * 0.25), along, heat * 0.6, 0.5 * envLife);
        }
      }
    }

    attrPos.needsUpdate = true;
    attrSide.needsUpdate = true;
    attrInfo.needsUpdate = true;
    attrHalo.needsUpdate = true;

    return { totalTouch, flicker: 0.92 + 0.08 * Math.sin(time * 47) };
  }

  return { geometry, contacts, splashes, step };
}

/* ------------------------------------------------------------------ shaders */
const FILAMENT_VERT = /* glsl */`
  attribute vec3 aSide;
  attribute vec4 aInfo;
  attribute float aHalo;
  uniform float uScale;
  varying vec4 vInfo;
  varying float vHalo;
  varying vec3 vWorld;
  void main() {
    vInfo = aInfo;
    vHalo = aHalo;
    vec3 p = position + aSide * uScale;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FILAMENT_LINE_FRAG = /* glsl */`
  uniform vec3 uInner, uOuter, uCore;
  varying vec4 vInfo;
  varying float vHalo;
  varying vec3 vWorld;
  void main() {
    float u = vInfo.x;
    float bright = vInfo.y;
    float along = vInfo.z;
    float heat = vInfo.w;
    float core = exp(-u * u / (2.0 * 0.18 * 0.18));
    float sheath = exp(-u * u / (2.0 * 0.48 * 0.48));
    vec3 tint = mix(uInner, uOuter, smoothstep(0.52, 0.96, along));
    vec3 hot = mix(mix(uCore, tint, smoothstep(0.58, 1.0, along) * 0.55), vec3(1.0, 0.97, 1.0), heat * 0.65);
    vec3 col = (hot * core * mix(2.6, 4.8, heat) + tint * sheath * 0.75) * bright;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const FILAMENT_HALO_FRAG = /* glsl */`
  uniform vec3 uInner, uOuter;
  varying vec4 vInfo;
  varying float vHalo;
  void main() {
    float u = vInfo.x;
    float bright = min(vInfo.y, 1.8);
    float along = vInfo.z;
    vec3 tint = mix(uInner, uOuter, smoothstep(0.45, 0.96, along));
    float h = max(0.0, exp(-u * u * 3.8) - exp(-3.8));
    gl_FragColor = vec4(tint * h * bright * vHalo * 0.16, 1.0);
  }
`;

const SPLASH_VERT = /* glsl */`
  attribute vec4 aSplash;
  varying vec2 vUv;
  varying float vBright;
  void main() {
    vUv = uv;
    vBright = aSplash.w;
    vec3 n = normalize(aSplash.xyz + vec3(0.0, 1e-5, 0.0));
    vec3 across = normalize(cross(n, abs(n.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 up = cross(n, across);
    float size = 0.065;
    vec3 pos = n * ${INNER.toFixed(4)} + across * (position.x * size) + up * (position.y * size);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const SPLASH_FRAG = /* glsl */`
  uniform vec3 uOuter, uCore;
  varying vec2 vUv;
  varying float vBright;
  void main() {
    float r = length((vUv - 0.5) * 2.0);
    float core = exp(-r * r * 18.0);
    float halo = max(0.0, exp(-r * r * 4.5) - exp(-4.5));
    vec3 col = (uCore * core * 1.1 + uOuter * halo * 0.95) * vBright;
    gl_FragColor = vec4(col, 1.0);
  }
`;

const GLASS_VERT = /* glsl */`
  varying vec3 vNormal;
  varying vec3 vWorld;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const GLASS_FRAG = /* glsl */`
  uniform vec3 uInner, uOuter;
  uniform float uTouch;
  uniform vec4 uHands[${CONTACTS}];
  varying vec3 vNormal;
  varying vec3 vWorld;
  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorld);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 3.2);

    // Subtle dark-room studio specular highlights on the curved glass
    vec3 R = reflect(-V, N);
    float keySpec = pow(max(dot(R, normalize(vec3(-0.55, 0.72, 0.42))), 0.0), 44.0) * 0.55;
    float fillSpec = pow(max(dot(R, normalize(vec3(0.7, 0.25, -0.5))), 0.0), 18.0) * 0.22;
    float rimGlow = fresnel * (0.26 + uTouch * 0.2);

    // Warm plasma hotspots under fingers
    vec3 touchGlow = vec3(0.0);
    for (int i = 0; i < ${CONTACTS}; i++) {
      float w = uHands[i].w;
      if (w > 0.005) {
        float d = max(0.0, dot(N, normalize(uHands[i].xyz)));
        float spot = pow(d, 36.0) * 1.1 + pow(d, 10.0) * 0.25;
        touchGlow += mix(uOuter, vec3(1.0, 0.9, 1.0), pow(d, 48.0) * 0.65) * spot * w;
      }
    }

    vec3 gasRim = mix(uInner, uOuter, 0.45) * rimGlow;
    vec3 gasFill = uInner * (0.022 + uTouch * 0.025) * (1.0 - ndv * 0.5);
    vec3 studio = vec3(0.75, 0.85, 1.0) * (keySpec + fillSpec + fresnel * 0.16);
    gl_FragColor = vec4(gasRim + gasFill + studio + touchGlow, 1.0);
  }
`;

const FINISH_SHADER = {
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
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      col *= mix(1.0, 0.52, smoothstep(0.12, 0.72, r2 * 1.8));
      float n = hash(vUv * resolution + fract(time * 13.7) * 91.0) - 0.5;
      col += n * 0.015;
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `
};

/* ------------------------------------------------------------------ main scene */
const stage = document.getElementById("stage");
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
stage.append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color("#030408");

const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 30);
camera.position.set(0, 0.28, 3.95);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.enablePan = false;
controls.minDistance = 1.75;
controls.maxDistance = 6.5;
controls.target.set(0, -0.14, 0);

// Subtle room lighting so the pedestal and glass catch form
scene.add(new THREE.HemisphereLight("#354570", "#09080c", 0.55));
const plasmaLight = new THREE.PointLight("#a26bff", 3.5, 10, 1.6);
plasmaLight.position.set(0, 0, 0);
scene.add(plasmaLight);

// Dark atmospheric backdrop glow
const backdropMat = new THREE.ShaderMaterial({
  depthWrite: false,
  side: THREE.BackSide,
  uniforms: { uColor: { value: new THREE.Color("#7488ff") }, uIntensity: { value: 0.35 } },
  vertexShader: /* glsl */`varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform vec3 uColor;
    uniform float uIntensity;
    varying vec3 vDir;
    void main() {
      float h = smoothstep(-0.35, 0.55, vDir.y);
      vec3 base = mix(vec3(0.01, 0.012, 0.02), vec3(0.02, 0.024, 0.045), h);
      gl_FragColor = vec4(base + uColor * (0.045 * uIntensity * (1.0 - abs(vDir.y))), 1.0);
    }
  `
});
scene.add(new THREE.Mesh(new THREE.SphereGeometry(14, 32, 24), backdropMat));

// Pedestal & dark glossy desk surface
const pedestal = new THREE.Group();
const baseMat = new THREE.MeshStandardMaterial({ color: "#15171c", roughness: 0.38, metalness: 0.55 });
const collarMat = new THREE.MeshStandardMaterial({ color: "#22262e", roughness: 0.28, metalness: 0.78 });

const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.14, 48), collarMat);
collar.position.y = -0.94;
pedestal.add(collar);

const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.66, 0.24, 48), baseMat);
plinth.position.y = -1.12;
pedestal.add(plinth);

const ledMat = new THREE.MeshBasicMaterial({ color: "#8bf4ad" });
const baseLed = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 12), ledMat);
baseLed.position.set(0, -1.12, 0.61);
pedestal.add(baseLed);

const table = new THREE.Mesh(
  new THREE.CircleGeometry(5.5, 64),
  new THREE.MeshStandardMaterial({ color: "#090b10", roughness: 0.24, metalness: 0.35 })
);
table.rotation.x = -Math.PI / 2;
table.position.y = -1.24;
pedestal.add(table);
scene.add(pedestal);

// Central electrode & stem
const stem = new THREE.Mesh(
  new THREE.CylinderGeometry(0.026, 0.045, 0.9, 24),
  new THREE.MeshStandardMaterial({ color: "#1e2028", roughness: 0.25, metalness: 0.7 })
);
stem.position.y = -0.49;
scene.add(stem);

const electrode = new THREE.Mesh(
  new THREE.SphereGeometry(CORE, 32, 24),
  new THREE.MeshStandardMaterial({ color: "#161822", roughness: 0.2, metalness: 0.85, emissive: "#5568ff", emissiveIntensity: 0.45 })
);
scene.add(electrode);

const coronaMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uInner: { value: GASES.classic.inner.clone() }, uCore: { value: GASES.classic.core.clone() } },
  vertexShader: /* glsl */`
    varying vec3 vN, vV;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vN = normalize(mat3(modelMatrix) * normal);
      vV = normalize(cameraPosition - wp.xyz);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */`
    uniform vec3 uInner, uCore;
    varying vec3 vN, vV;
    void main() {
      float ndv = clamp(dot(vN, vV), 0.0, 1.0);
      float rim = pow(1.0 - ndv, 1.6);
      vec3 col = mix(uCore, uInner, 0.55) * (0.45 + rim * 1.6);
      gl_FragColor = vec4(col, 1.0);
    }
  `
});
scene.add(new THREE.Mesh(new THREE.SphereGeometry(CORE * 1.48, 32, 24), coronaMat));

// Plasma filaments (halo + core passes)
const plasma = createPlasma();
const gasNow = {
  inner: GASES.classic.inner.clone(),
  outer: GASES.classic.outer.clone(),
  core: GASES.classic.core.clone()
};
let gasTarget = GASES.classic;

const haloMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { uScale: { value: 3.1 }, uInner: { value: gasNow.inner }, uOuter: { value: gasNow.outer } },
  vertexShader: FILAMENT_VERT, fragmentShader: FILAMENT_HALO_FRAG
});
const lineMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { uScale: { value: 1.0 }, uInner: { value: gasNow.inner }, uOuter: { value: gasNow.outer }, uCore: { value: gasNow.core } },
  vertexShader: FILAMENT_VERT, fragmentShader: FILAMENT_LINE_FRAG
});
const haloMesh = new THREE.Mesh(plasma.geometry, haloMat);
const lineMesh = new THREE.Mesh(plasma.geometry, lineMat);
haloMesh.frustumCulled = lineMesh.frustumCulled = false;
scene.add(haloMesh, lineMesh);

// Inner glass tip splashes
const splashQuad = new THREE.PlaneGeometry(1, 1);
const splashAttr = new THREE.InstancedBufferAttribute(plasma.splashes, 4).setUsage(THREE.DynamicDrawUsage);
splashQuad.setAttribute("aSplash", splashAttr);
const splashMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { uOuter: { value: gasNow.outer }, uCore: { value: gasNow.core } },
  vertexShader: SPLASH_VERT, fragmentShader: SPLASH_FRAG
});
const splashMesh = new THREE.InstancedMesh(splashQuad, splashMat, MAX);
const idMat = new THREE.Matrix4();
for (let i = 0; i < MAX; i++) splashMesh.setMatrixAt(i, idMat);
splashMesh.frustumCulled = false;
scene.add(splashMesh);

// Glass sphere (rendered additively on top)
const handUniforms = Array.from({ length: CONTACTS }, () => new THREE.Vector4(0, 0, 1, 0));
const glassMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: {
    uInner: { value: gasNow.inner },
    uOuter: { value: gasNow.outer },
    uTouch: { value: 0 },
    uHands: { value: handUniforms }
  },
  vertexShader: GLASS_VERT, fragmentShader: GLASS_FRAG
});
const glassMesh = new THREE.Mesh(new THREE.SphereGeometry(GLASS, 64, 48), glassMat);
scene.add(glassMesh);

// Post-processing
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.72, 0.55, 0.62);
composer.addPass(bloom);
const finish = new ShaderPass(FINISH_SHADER);
composer.addPass(finish);
composer.addPass(new OutputPass());

/* ------------------------------------------------------------------ interaction */
const voice = createVoice();
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const hitSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), GLASS);
const hitPt = new THREE.Vector3();
const activePointers = new Map();
let hoverContact = null;
let pointerSpeed = 0;

function rayGlobe(clientX, clientY, out) {
  const rect = renderer.domElement.getBoundingClientRect();
  ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  if (!raycaster.ray.intersectSphere(hitSphere, out)) return false;
  out.normalize();
  return true;
}

function allocContact(pointerId) {
  let slot = plasma.contacts.find(c => !c.live && c.id === null);
  if (!slot) slot = plasma.contacts.find(c => !c.live);
  if (!slot) slot = plasma.contacts[CONTACTS - 1];
  slot.id = pointerId;
  slot.live = true;
  return slot;
}

renderer.domElement.addEventListener("pointerdown", e => {
  if (e.button !== 0 && e.pointerType === "mouse") return;
  voice.wake();
  if (rayGlobe(e.clientX, e.clientY, hitPt)) {
    controls.enabled = false;
    stage.classList.add("touching");
    // Upgrade hover contact if it exists
    let c = e.pointerType === "mouse" && hoverContact ? hoverContact : allocContact(e.pointerId);
    c.id = e.pointerId;
    c.live = true;
    c.want = 1.0;
    c.at.copy(hitPt);
    activePointers.set(e.pointerId, { contact: c, last: hitPt.clone() });
    renderer.domElement.setPointerCapture(e.pointerId);
    voice.tick(0.12);
  } else {
    stage.classList.add("orbiting");
  }
});

renderer.domElement.addEventListener("pointermove", e => {
  const tracked = activePointers.get(e.pointerId);
  if (tracked) {
    if (rayGlobe(e.clientX, e.clientY, hitPt)) {
      const dist = hitPt.distanceTo(tracked.last);
      pointerSpeed = Math.min(1, pointerSpeed + dist * 6);
      tracked.contact.at.copy(hitPt);
      tracked.last.copy(hitPt);
      tracked.contact.want = 1.0;
    } else {
      tracked.contact.want = 0.25;
    }
    return;
  }
  if (e.pointerType === "mouse" && activePointers.size === 0) {
    if (rayGlobe(e.clientX, e.clientY, hitPt)) {
      stage.classList.add("touching");
      if (!hoverContact) hoverContact = allocContact("hover");
      hoverContact.live = true;
      hoverContact.want = 0.48;
      hoverContact.at.copy(hitPt);
    } else {
      stage.classList.remove("touching");
      if (hoverContact) {
        hoverContact.live = false;
        hoverContact.want = 0;
        hoverContact.id = null;
        hoverContact = null;
      }
    }
  }
});

function releasePointer(e) {
  stage.classList.remove("orbiting");
  const tracked = activePointers.get(e.pointerId);
  if (!tracked) return;
  activePointers.delete(e.pointerId);
  if (e.pointerType === "mouse" && rayGlobe(e.clientX, e.clientY, hitPt)) {
    tracked.contact.id = "hover";
    tracked.contact.want = 0.48;
    hoverContact = tracked.contact;
  } else {
    tracked.contact.live = false;
    tracked.contact.want = 0;
    tracked.contact.id = null;
    if (hoverContact === tracked.contact) hoverContact = null;
    stage.classList.remove("touching");
  }
  if (activePointers.size === 0) controls.enabled = true;
}

renderer.domElement.addEventListener("pointerup", releasePointer);
renderer.domElement.addEventListener("pointercancel", releasePointer);
renderer.domElement.addEventListener("pointerleave", () => {
  if (hoverContact && activePointers.size === 0) {
    hoverContact.live = false;
    hoverContact.want = 0;
    hoverContact.id = null;
    hoverContact = null;
    stage.classList.remove("touching");
  }
});

/* ------------------------------------------------------------------ UI controls */
let storm = 0.55;
const stormInput = document.getElementById("storm");
const stormVal = document.getElementById("storm-val");
stormInput.addEventListener("input", () => {
  storm = parseFloat(stormInput.value);
  stormVal.textContent = `${Math.round(storm * 100)}%`;
});

const gasButtons = [...document.querySelectorAll(".gas-btn")];
for (const btn of gasButtons) {
  btn.addEventListener("click", () => {
    const key = btn.dataset.gas;
    if (!GASES[key]) return;
    gasTarget = GASES[key];
    for (const b of gasButtons) b.setAttribute("aria-pressed", String(b === btn));
  });
}

const soundBtn = document.getElementById("sound-btn");
const soundState = soundBtn.querySelector(".state");
soundBtn.addEventListener("click", () => {
  voice.wake();
  const next = soundBtn.getAttribute("aria-pressed") !== "true";
  soundBtn.setAttribute("aria-pressed", String(next));
  soundState.textContent = next ? "ON" : "OFF";
  voice.setEnabled(next);
});

/* ------------------------------------------------------------------ resize & loop */
function resize() {
  const w = stage.clientWidth || window.innerWidth;
  const h = stage.clientHeight || window.innerHeight;
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  bloom.setSize(w, h);
  finish.uniforms.resolution.value.set(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);
resize();

const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 1 / 20);
  if (document.hidden) return;
  elapsed += dt;

  // Smooth gas transitions
  const cStep = 1 - Math.exp(-5 * dt);
  gasNow.inner.lerp(gasTarget.inner, cStep);
  gasNow.outer.lerp(gasTarget.outer, cStep);
  gasNow.core.lerp(gasTarget.core, cStep);
  coronaMat.uniforms.uInner.value.copy(gasNow.inner);
  coronaMat.uniforms.uCore.value.copy(gasNow.core);
  electrode.material.emissive.copy(gasNow.inner);
  backdropMat.uniforms.uColor.value.copy(gasNow.inner);

  controls.update();

  const { totalTouch, flicker } = plasma.step(dt, camera, storm, voice);
  splashAttr.needsUpdate = true;

  for (let i = 0; i < CONTACTS; i++) {
    const c = plasma.contacts[i];
    handUniforms[i].set(c.at.x, c.at.y, c.at.z, Math.max(c.strength * 0.85, c.warm));
  }
  glassMat.uniforms.uTouch.value = clamp(totalTouch, 0, 1);

  plasmaLight.color.lerpColors(gasNow.inner, gasNow.outer, 0.35 + clamp(totalTouch, 0, 1) * 0.4);
  plasmaLight.intensity = (2.8 + storm * 1.4 + clamp(totalTouch, 0, 1) * 2.2) * flicker;
  backdropMat.uniforms.uIntensity.value = 0.35 + storm * 0.25 + clamp(totalTouch, 0, 1) * 0.35;

  pointerSpeed = damp(pointerSpeed, 0, 8, dt);
  voice.update(totalTouch, pointerSpeed, storm, flicker);
  finish.uniforms.time.value = elapsed;

  composer.render();
}

animate();
