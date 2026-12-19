// Crowd Flow — Premise 01: Agency (Kinetic Plaza)
// Core rule lives in steerByRule(a): compare ATTRACTOR, GATEKEEPER, ECHO, and GHOST.
"use strict";
if (window.self !== window.top) document.body.classList.add("embedded");
if (new URLSearchParams(location.search).has("preview")) document.body.classList.add("preview");

const DESIGN = { AGENCY_MODE: "ATTRACTOR", INFLUENCE_RADIUS: 180, WALKER_SPEED: 1.6, ECHO_DELAY: 0.45 };
const MODES = ["ATTRACTOR", "GATEKEEPER", "ECHO", "GHOST"];
const META = {
  ATTRACTOR: { cap: "<strong>Attractor:</strong> Move through the plaza to gather walkers around you; hold click to part the crowd outward.", rule: "gather / repel in radius", you: "local crowd pull & push", auto: "84 flocking walkers" },
  GATEKEEPER: { cap: "<strong>Gatekeeper (Spatial Agency):</strong> You cannot touch walkers — click &amp; drag across the floor to build stone walls that redirect flow!", rule: "place walls → deflect crowd", you: "plaza architecture", auto: "walkers navigate corridors" },
  ECHO: { cap: "<strong>Echo (Delayed Mirror):</strong> Walkers gradually adopt your cursor's movement direction after a delay, turning gestures into plaza waves.", rule: "heading mirrors past cursor", you: "delayed collective heading", auto: "separation & spacing" },
  GHOST: { cap: "<strong>Ghost (Zero Agency):</strong> You move through the plaza completely unseen — the crowd passes right through you.", rule: "return (0, 0) — ignored", you: "nothing (invisible)", auto: "entire plaza flow" }
};

const canvas = document.getElementById("stage");
const g = canvas.getContext("2d");
let W = 960, H = 460;

let seed = 4201;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const walkers = Array.from({ length: 84 }, (_, i) => {
  const a = rnd() * Math.PI * 2;
  return {
    x: 0.08 + rnd() * 0.84, y: 0.08 + rnd() * 0.84,
    vx: Math.cos(a) * 0.9, vy: Math.sin(a) * 0.9,
    col: i % 5 === 0 ? "#f0b96b" : "#7be3b3",
    trail: []
  };
});

const walls = [];
let drawingWall = null;
const ptr = { x: 480, y: 230, vx: 0, vy: 0, down: false, active: false, hist: [] };

function resize() {
  const r = canvas.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const oldW = W, oldH = H;
  W = r.width; H = r.height;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  // Convert normalized initial coordinates on first call
  walkers.forEach(w => {
    if (w.x <= 1 && w.y <= 1) { w.x *= W; w.y *= H; }
    else { w.x = (w.x / oldW) * W; w.y = (w.y / oldH) * H; }
  });
}
window.addEventListener("resize", resize);
resize();

function pointToSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
  const cx = x1 + t * dx, cy = y1 + t * dy;
  return { cx, cy, dx: px - cx, dy: py - cy, d: Math.hypot(px - cx, py - cy) };
}

/* ------------------------------------------------------------------ CORE AGENCY RULE */
function steerByRule(w, echoVec) {
  if (DESIGN.AGENCY_MODE === "GHOST") return;
  if (DESIGN.AGENCY_MODE === "ATTRACTOR" && ptr.active) {
    const dx = ptr.x - w.x, dy = ptr.y - w.y;
    const d = Math.hypot(dx, dy);
    if (d > 4 && d < DESIGN.INFLUENCE_RADIUS) {
      const f = (1 - d / DESIGN.INFLUENCE_RADIUS) * (ptr.down ? -0.45 : 0.24);
      w.vx += (dx / d) * f;
      w.vy += (dy / d) * f;
    }
  } else if (DESIGN.AGENCY_MODE === "ECHO" && echoVec) {
    w.vx += (echoVec.x - w.vx) * 0.045;
    w.vy += (echoVec.y - w.vy) * 0.045;
  }
}

canvas.addEventListener("pointerdown", e => {
  const r = canvas.getBoundingClientRect();
  ptr.x = e.clientX - r.left; ptr.y = e.clientY - r.top;
  ptr.down = true; ptr.active = true;
  if (DESIGN.AGENCY_MODE === "GATEKEEPER") {
    drawingWall = { x1: ptr.x, y1: ptr.y, x2: ptr.x, y2: ptr.y };
  }
});
canvas.addEventListener("pointermove", e => {
  const r = canvas.getBoundingClientRect();
  const nx = e.clientX - r.left, ny = e.clientY - r.top;
  ptr.vx = nx - ptr.x; ptr.vy = ny - ptr.y;
  ptr.x = nx; ptr.y = ny; ptr.active = true;
  if (drawingWall) { drawingWall.x2 = nx; drawingWall.y2 = ny; }
});
const endPtr = () => {
  ptr.down = false;
  if (drawingWall) {
    if (Math.hypot(drawingWall.x2 - drawingWall.x1, drawingWall.y2 - drawingWall.y1) > 18) {
      walls.push(drawingWall);
      if (walls.length > 10) walls.shift();
      document.getElementById("m-walls").textContent = String(walls.length);
    }
    drawingWall = null;
  }
};
canvas.addEventListener("pointerup", endPtr);
canvas.addEventListener("pointercancel", endPtr);
canvas.addEventListener("pointerleave", () => { ptr.active = false; endPtr(); });

function setMode(m) {
  DESIGN.AGENCY_MODE = m;
  document.querySelectorAll(".mode-pill").forEach(b => b.classList.toggle("active", b.dataset.mode === m));
  document.getElementById("ctrl-mode").value = m;
  document.getElementById("stage-caption").innerHTML = META[m].cap;
  document.getElementById("irso-rule").textContent = META[m].rule;
  document.getElementById("irso-you").textContent = META[m].you;
  document.getElementById("irso-auto").textContent = META[m].auto;
  renderCode();
}
document.querySelectorAll(".mode-pill").forEach(b => b.addEventListener("click", () => setMode(b.dataset.mode)));
document.getElementById("ctrl-mode").addEventListener("change", e => setMode(e.target.value));
document.getElementById("ctrl-radius").addEventListener("input", e => { DESIGN.INFLUENCE_RADIUS = Number(e.target.value); document.getElementById("val-radius").textContent = `${DESIGN.INFLUENCE_RADIUS} px`; renderCode(); });
document.getElementById("ctrl-speed").addEventListener("input", e => { DESIGN.WALKER_SPEED = Number(e.target.value); document.getElementById("val-speed").textContent = `${DESIGN.WALKER_SPEED.toFixed(1)}×`; renderCode(); });
document.getElementById("ctrl-delay").addEventListener("input", e => { DESIGN.ECHO_DELAY = Number(e.target.value); document.getElementById("val-delay").textContent = `${DESIGN.ECHO_DELAY.toFixed(2)} s`; renderCode(); });
document.getElementById("reset-btn").addEventListener("click", () => { walls.length = 0; document.getElementById("m-walls").textContent = "0"; });
window.addEventListener("keydown", e => {
  if (e.target.matches("input,select")) return;
  if (e.code === "Space") { e.preventDefault(); setMode(MODES[(MODES.indexOf(DESIGN.AGENCY_MODE) + 1) % MODES.length]); }
});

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
`const DESIGN = { AGENCY_MODE: "${DESIGN.AGENCY_MODE}", INFLUENCE_RADIUS: ${DESIGN.INFLUENCE_RADIUS}, WALKER_SPEED: ${DESIGN.WALKER_SPEED.toFixed(1)}, ECHO_DELAY: ${DESIGN.ECHO_DELAY.toFixed(2)} };

function steerByRule(walker) {
  if (DESIGN.AGENCY_MODE === "ATTRACTOR")  return pullOrRepel(walker, pointer);
  if (DESIGN.AGENCY_MODE === "GATEKEEPER") return deflectAroundWalls(walker, walls);
  if (DESIGN.AGENCY_MODE === "ECHO")       return mirrorDelayedHeading(walker, DESIGN.ECHO_DELAY);
  return; // GHOST: zero influence
}`;
}
setMode("ATTRACTOR");

let last = performance.now(), elapsed = 0, hudT = 0;
function draw(now) {
  requestAnimationFrame(draw);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now; elapsed += dt;

  // Record pointer heading history for ECHO mode
  const pmag = Math.hypot(ptr.vx, ptr.vy);
  if (pmag > 1.5) {
    ptr.hist.push({ t: elapsed, x: (ptr.vx / pmag) * DESIGN.WALKER_SPEED, y: (ptr.vy / pmag) * DESIGN.WALKER_SPEED });
    while (ptr.hist.length > 90) ptr.hist.shift();
  }
  ptr.vx *= 0.82; ptr.vy *= 0.82;

  let echoVec = null;
  if (ptr.hist.length) {
    const want = elapsed - DESIGN.ECHO_DELAY;
    for (let i = ptr.hist.length - 1; i >= 0; i--) {
      if (ptr.hist[i].t <= want) { echoVec = ptr.hist[i]; break; }
    }
  }

  // Minimalist stone plaza tile floor
  g.fillStyle = "#131718";
  g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(123, 227, 179, 0.05)";
  g.lineWidth = 1;
  for (let x = 0; x < W; x += 48) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y < H; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }

  // Pointer field halo
  if (ptr.active && DESIGN.AGENCY_MODE === "ATTRACTOR") {
    g.strokeStyle = ptr.down ? "rgba(235, 115, 99, 0.45)" : "rgba(123, 227, 179, 0.35)";
    g.setLineDash([6, 6]);
    g.beginPath(); g.arc(ptr.x, ptr.y, DESIGN.INFLUENCE_RADIUS, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
  } else if (ptr.active && DESIGN.AGENCY_MODE === "GHOST") {
    g.strokeStyle = "rgba(255, 255, 255, 0.25)";
    g.setLineDash([3, 5]);
    g.beginPath(); g.arc(ptr.x, ptr.y, 20, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
  }

  // Draw Gatekeeper stone barriers
  const allWalls = drawingWall ? [...walls, drawingWall] : walls;
  g.lineCap = "round";
  for (const wall of allWalls) {
    g.strokeStyle = "#f0b96b";
    g.lineWidth = 6;
    g.beginPath(); g.moveTo(wall.x1, wall.y1); g.lineTo(wall.x2, wall.y2); g.stroke();
  }

  // Update & draw 84 autonomous walkers
  let sumVx = 0, sumVy = 0;
  for (let i = 0; i < walkers.length; i++) {
    const w = walkers[i];
    // Flocking separation + light alignment
    let sepX = 0, sepY = 0, aliX = 0, aliY = 0, n = 0;
    for (let j = 0; j < walkers.length; j++) {
      if (i === j) continue;
      const o = walkers[j];
      const dx = w.x - o.x, dy = w.y - o.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 3200 && d2 > 1) {
        const d = Math.sqrt(d2);
        if (d < 22) { sepX += (dx / d) * (22 - d) * 0.03; sepY += (dy / d) * (22 - d) * 0.03; }
        aliX += o.vx; aliY += o.vy; n++;
      }
    }
    if (n) { w.vx += (aliX / n - w.vx) * 0.025; w.vy += (aliY / n - w.vy) * 0.025; }
    w.vx += sepX; w.vy += sepY;

    // Apply active agency rule
    steerByRule(w, echoVec);

    // Deflect around placed walls
    for (const wall of walls) {
      const hit = pointToSeg(w.x, w.y, wall.x1, wall.y1, wall.x2, wall.y2);
      if (hit.d < 22 && hit.d > 0.1) {
        const push = (22 - hit.d) * 0.16;
        w.vx += (hit.dx / hit.d) * push;
        w.vy += (hit.dy / hit.d) * push;
      }
    }

    // Clamp speed
    const spd = Math.hypot(w.vx, w.vy) || 0.01;
    const targetSpd = DESIGN.WALKER_SPEED;
    w.vx = (w.vx / spd) * (spd * 0.88 + targetSpd * 0.12);
    w.vy = (w.vy / spd) * (spd * 0.88 + targetSpd * 0.12);

    w.x = (w.x + w.vx * 60 * dt + W) % W;
    w.y = (w.y + w.vy * 60 * dt + H) % H;
    sumVx += w.vx / (Math.hypot(w.vx, w.vy) || 1);
    sumVy += w.vy / (Math.hypot(w.vx, w.vy) || 1);

    // Subtle trail
    w.trail.push({ x: w.x, y: w.y });
    if (w.trail.length > 7) w.trail.shift();
    if (w.trail.length > 1 && Math.hypot(w.trail[0].x - w.x, w.trail[0].y - w.y) < 60) {
      g.strokeStyle = w.col + "44";
      g.lineWidth = 1.6;
      g.beginPath();
      w.trail.forEach((p, k) => k === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y));
      g.stroke();
    }

    // Directional chevron walker
    const ang = Math.atan2(w.vy, w.vx);
    g.save();
    g.translate(w.x, w.y);
    g.rotate(ang);
    g.fillStyle = w.col;
    g.beginPath();
    g.moveTo(6.5, 0); g.lineTo(-4.5, -3.8); g.lineTo(-2.5, 0); g.lineTo(-4.5, 3.8);
    g.closePath();
    g.fill();
    g.restore();
  }

  hudT += dt;
  if (hudT > 0.15) {
    hudT = 0;
    const alignPct = Math.round((Math.hypot(sumVx, sumVy) / walkers.length) * 100);
    document.getElementById("m-align").textContent = `${alignPct}%`;
  }
}
requestAnimationFrame(draw);
