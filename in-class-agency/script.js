// Shelter Walk — Premise 01: Agency (Rain Room Study)
// Core rule lives in shouldPauseDrop(dropX): compare PACED, GENEROUS, MAGNET, and SPECTATOR.
"use strict";
if (window.self !== window.top) document.body.classList.add("embedded");
if (new URLSearchParams(location.search).has("preview")) document.body.classList.add("preview");

const DESIGN = {
  AGENCY_MODE: "PACED",
  SHELTER_RADIUS: 92,
  SENSOR_LAG: 0.10,
  CALM_SPEED_LIMIT: 320,
  SOUND: true
};
const MODES = ["PACED", "GENEROUS", "MAGNET", "SPECTATOR"];
const META = {
  PACED: { cap: "<strong>Paced (True Rain Room):</strong> Move calmly across the downpour — overhead sensors pause rain above you. Rush too fast and you outrun the dry corridor!", rule: "calm pace → dry zone follows", you: "local dry corridor", cant: "the storm itself" },
  GENEROUS: { cap: "<strong>Wide Umbrella:</strong> Effortless shelter at any speed — you barely have to negotiate with the system.", rule: "always dry around walker", you: "instant wide shelter", cant: "storm outside radius" },
  MAGNET: { cap: "<strong>Storm Magnet (Inverted):</strong> Rain ONLY pours directly where you stand — turning shelter into a storm-summoning tool.", rule: "rain spawns only above you", you: "where the storm falls", cant: "staying dry" },
  SPECTATOR: { cap: "<strong>Spectator (Zero Agency):</strong> The room completely ignores your presence — notice how quickly disconnection sets in.", rule: "return false (ignored)", you: "nothing (observer)", cant: "rain or sensors" }
};

let audioCtx = null, rainGain = null;
function wakeRain() {
  if (!DESIGN.SOUND) return;
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = audioCtx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = audioCtx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1400; bp.Q.value = 0.6;
    rainGain = audioCtx.createGain(); rainGain.gain.value = 0.05;
    src.connect(bp).connect(rainGain).connect(audioCtx.destination);
    src.start();
  }
  if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
}

const canvas = document.getElementById("stage");
const g = canvas.getContext("2d");
let W = 960, H = 460;
const walker = { x: 480, tx: 480, speed: 0, wetness: 0, stride: 0, dir: 1 };
const sensor = { x: 480, radius: 92 };
const drops = Array.from({ length: 400 }, () => ({ x: Math.random(), y: Math.random(), len: 12 + Math.random() * 14, spd: 520 + Math.random() * 240 }));
const splashes = [];
const keys = new Set();

function resize() {
  const r = canvas.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  W = r.width; H = r.height;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resize);
resize();
walker.x = walker.tx = sensor.x = W * 0.5;

function shouldPauseDrop(dropX) {
  if (DESIGN.AGENCY_MODE === "SPECTATOR") return false;
  if (DESIGN.AGENCY_MODE === "GENEROUS") return Math.abs(dropX - walker.x) < DESIGN.SHELTER_RADIUS * 1.35;
  if (DESIGN.AGENCY_MODE === "MAGNET") return Math.abs(dropX - walker.x) > DESIGN.SHELTER_RADIUS * 0.95;
  // PACED (True Rain Room): sensor lags behind walker & shrinks if you rush
  return Math.abs(dropX - sensor.x) < sensor.radius;
}

canvas.addEventListener("pointermove", e => {
  const r = canvas.getBoundingClientRect();
  walker.tx = Math.max(40, Math.min(W - 40, e.clientX - r.left));
});
canvas.addEventListener("pointerdown", e => {
  wakeRain();
  const r = canvas.getBoundingClientRect();
  walker.tx = Math.max(40, Math.min(W - 40, e.clientX - r.left));
});
window.addEventListener("keydown", e => {
  if (e.target.matches("input,select")) return;
  if (e.code === "Space") { e.preventDefault(); setMode(MODES[(MODES.indexOf(DESIGN.AGENCY_MODE) + 1) % MODES.length]); }
  keys.add(e.key);
});
window.addEventListener("keyup", e => keys.delete(e.key));

function setMode(m) {
  DESIGN.AGENCY_MODE = m;
  document.querySelectorAll(".mode-pill").forEach(b => b.classList.toggle("active", b.dataset.mode === m));
  document.getElementById("ctrl-mode").value = m;
  document.getElementById("stage-caption").innerHTML = META[m].cap;
  document.getElementById("irso-rule").textContent = META[m].rule;
  document.getElementById("irso-you").textContent = META[m].you;
  document.getElementById("irso-cant").textContent = META[m].cant;
  renderCode();
}
document.querySelectorAll(".mode-pill").forEach(b => b.addEventListener("click", () => { wakeRain(); setMode(b.dataset.mode); }));
document.getElementById("ctrl-mode").addEventListener("change", e => setMode(e.target.value));
document.getElementById("ctrl-radius").addEventListener("input", e => { DESIGN.SHELTER_RADIUS = Number(e.target.value); document.getElementById("val-radius").textContent = `${DESIGN.SHELTER_RADIUS} px`; renderCode(); });
document.getElementById("ctrl-lag").addEventListener("input", e => { DESIGN.SENSOR_LAG = Number(e.target.value); document.getElementById("val-lag").textContent = DESIGN.SENSOR_LAG.toFixed(2); renderCode(); });
document.getElementById("ctrl-limit").addEventListener("input", e => { DESIGN.CALM_SPEED_LIMIT = Number(e.target.value); document.getElementById("val-limit").textContent = `${DESIGN.CALM_SPEED_LIMIT} px/s`; renderCode(); });

const soundBtn = document.getElementById("sound-btn");
soundBtn.addEventListener("click", () => {
  DESIGN.SOUND = !DESIGN.SOUND;
  soundBtn.setAttribute("aria-pressed", String(DESIGN.SOUND));
  soundBtn.textContent = DESIGN.SOUND ? "RAIN: ON" : "RAIN: OFF";
  if (rainGain && audioCtx) rainGain.gain.setTargetAtTime(DESIGN.SOUND ? 0.05 : 0, audioCtx.currentTime, 0.08);
});
document.getElementById("reset-btn").addEventListener("click", () => { walker.wetness = 0; });

const tabs = { "tab-play": "panel-play", "tab-code": "panel-code", "tab-diagram": "panel-diagram" };
Object.entries(tabs).forEach(([t, p]) => {
  document.getElementById(t).addEventListener("click", () => {
    Object.entries(tabs).forEach(([ti, pi]) => {
      const on = ti === t;
      document.getElementById(ti).classList.toggle("active", on);
      document.getElementById(pi).classList.toggle("hidden", !on);
    });
    if (p === "panel-play") resize();
  });
});

function renderCode() {
  document.getElementById("code-preview").textContent =
`const DESIGN = {
  AGENCY_MODE: "${DESIGN.AGENCY_MODE}",
  SHELTER_RADIUS: ${DESIGN.SHELTER_RADIUS},
  SENSOR_LAG: ${DESIGN.SENSOR_LAG.toFixed(2)},
  CALM_SPEED_LIMIT: ${DESIGN.CALM_SPEED_LIMIT}
};

function shouldPauseDrop(dropX) {
  if (DESIGN.AGENCY_MODE === "SPECTATOR") return false;
  if (DESIGN.AGENCY_MODE === "GENEROUS")  return Math.abs(dropX - walker.x) < DESIGN.SHELTER_RADIUS * 1.35;
  if (DESIGN.AGENCY_MODE === "MAGNET")    return Math.abs(dropX - walker.x) > DESIGN.SHELTER_RADIUS * 0.95;
  return Math.abs(dropX - sensor.x) < sensor.radius; // PACED: sensor lags if you rush
}`;
}
setMode("PACED");

let last = performance.now(), hudT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (keys.has("ArrowLeft") || keys.has("a")) walker.tx = Math.max(40, walker.tx - 260 * dt);
  if (keys.has("ArrowRight") || keys.has("d")) walker.tx = Math.min(W - 40, walker.tx + 260 * dt);

  const prevX = walker.x;
  walker.x += (walker.tx - walker.x) * Math.min(1, dt * 10);
  const vx = (walker.x - prevX) / Math.max(0.004, dt);
  walker.speed += (Math.abs(vx) - walker.speed) * Math.min(1, dt * 8);
  if (Math.abs(vx) > 8) { walker.dir = vx > 0 ? 1 : -1; walker.stride += dt * Math.min(12, walker.speed * 0.03); }

  // Overhead sensor tracks walker with lag & shrinks if walker exceeds calm speed limit
  sensor.x += (walker.x - sensor.x) * Math.min(1, dt / Math.max(0.02, DESIGN.SENSOR_LAG));
  const rush = Math.max(0, (walker.speed - DESIGN.CALM_SPEED_LIMIT) / DESIGN.CALM_SPEED_LIMIT);
  const wantR = Math.max(22, DESIGN.SHELTER_RADIUS * (1 - rush * 0.65));
  sensor.radius += (wantR - sensor.radius) * Math.min(1, dt * 6);

  // Dark gallery backdrop with dramatic volumetric overhead backlight (Rain Room signature look!)
  g.fillStyle = "#05090f";
  g.fillRect(0, 0, W, H);
  const floorY = H - 56;
  const backGlow = g.createRadialGradient(W * 0.5, floorY - 80, 10, W * 0.5, floorY - 80, Math.max(W, H) * 0.72);
  backGlow.addColorStop(0, "rgba(180, 224, 245, 0.24)");
  backGlow.addColorStop(0.45, "rgba(62, 118, 152, 0.10)");
  backGlow.addColorStop(1, "rgba(5, 9, 15, 0)");
  g.fillStyle = backGlow;
  g.fillRect(0, 0, W, floorY);

  // Subtle dry-zone ceiling beam indicator
  if (DESIGN.AGENCY_MODE === "PACED" || DESIGN.AGENCY_MODE === "GENEROUS") {
    const cx = DESIGN.AGENCY_MODE === "GENEROUS" ? walker.x : sensor.x;
    const cr = DESIGN.AGENCY_MODE === "GENEROUS" ? DESIGN.SHELTER_RADIUS * 1.35 : sensor.radius;
    const beam = g.createLinearGradient(0, 0, 0, floorY);
    beam.addColorStop(0, "rgba(111, 227, 242, 0.16)");
    beam.addColorStop(1, "rgba(111, 227, 242, 0.02)");
    g.fillStyle = beam;
    g.fillRect(cx - cr, 0, cr * 2, floorY);
  }

  // Wet floor + reflection
  g.fillStyle = "#09111a";
  g.fillRect(0, floorY, W, H - floorY);
  g.strokeStyle = "rgba(140, 210, 240, 0.25)";
  g.beginPath(); g.moveTo(0, floorY); g.lineTo(W, floorY); g.stroke();

  // Falling rain + hit check on walker
  let hits = 0;
  g.lineWidth = 1.2;
  for (const d of drops) {
    d.y += (d.spd * dt) / floorY;
    if (d.y > 1) {
      d.y = -Math.random() * 0.12;
      d.x = Math.random();
    }
    const px = d.x * W, py = d.y * floorY;
    if (shouldPauseDrop(px)) continue;

    // Check collision with walker shoulders/head
    if (Math.abs(px - walker.x) < 22 && py > floorY - 108 && py < floorY - 12) {
      hits++;
      splashes.push({ x: px, y: py, r: 2, a: 0.7 });
      d.y = 1.1;
      continue;
    }
    if (py + d.len >= floorY) {
      if (splashes.length < 70) splashes.push({ x: px, y: floorY, r: 2, a: 0.55 });
    }
    g.strokeStyle = "rgba(178, 226, 248, 0.52)";
    g.beginPath(); g.moveTo(px, py); g.lineTo(px - 1.5, py + d.len); g.stroke();
  }

  // Wetness rises when hit, dries slowly when sheltered
  walker.wetness = Math.max(0, Math.min(100, walker.wetness + hits * 1.4 - dt * 11));

  // Floor & shoulder splashes
  for (let i = splashes.length - 1; i >= 0; i--) {
    const s = splashes[i];
    s.r += dt * 38; s.a -= dt * 2.2;
    if (s.a <= 0) { splashes.splice(i, 1); continue; }
    g.strokeStyle = `rgba(165, 224, 248, ${s.a})`;
    g.beginPath(); g.ellipse(s.x, s.y, s.r, s.r * 0.3, 0, 0, Math.PI * 2); g.stroke();
  }

  // Walker silhouette
  g.save();
  g.translate(walker.x, floorY);
  const step = Math.sin(walker.stride) * 10;
  g.fillStyle = "#04070b";
  g.strokeStyle = walker.wetness > 35 ? "#6fe3f2" : "#f2be72";
  g.lineWidth = 2;
  // Legs
  g.beginPath(); g.moveTo(-5, -42); g.lineTo(-8 + step, 0); g.moveTo(5, -42); g.lineTo(8 - step, 0); g.stroke();
  // Coat torso & head
  g.beginPath(); g.moveTo(-14, -84); g.lineTo(14, -84); g.lineTo(18, -38); g.lineTo(-18, -38); g.closePath(); g.fill(); g.stroke();
  g.beginPath(); g.arc(0, -98, 12, 0, Math.PI * 2); g.fill(); g.stroke();
  g.restore();

  hudT += dt;
  if (hudT > 0.1) {
    hudT = 0;
    const paceWord = walker.speed > DESIGN.CALM_SPEED_LIMIT ? "RUSHED" : walker.speed > 20 ? "CALM" : "STILL";
    document.getElementById("m-pace").textContent = paceWord;
    document.getElementById("m-wet").textContent = `${Math.round(walker.wetness)}%`;
    document.getElementById("irso-in").textContent = `${paceWord.toLowerCase()} (${Math.round(walker.speed)} px/s)`;
    if (rainGain && audioCtx && DESIGN.SOUND) {
      const vol = DESIGN.AGENCY_MODE === "MAGNET" ? 0.025 : 0.055;
      rainGain.gain.setTargetAtTime(vol, audioCtx.currentTime, 0.1);
    }
  }
}
requestAnimationFrame(loop);
