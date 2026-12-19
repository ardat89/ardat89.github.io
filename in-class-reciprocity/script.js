// Signal Pond — Premise 02: Reciprocity
// Built from scratch for NMED 3203 · In Class Assignments.
// Core dialogue rule lives in updateMood(spirit, now):
//   AWAY → CURIOUS ↔ BORED → STARTLED → ANGRY (double-click / rapid tap) → calm repair back to CURIOUS.
"use strict";

if (window.self !== window.top) document.body.classList.add("embedded");

/* ------------------------------------------------------------------ DESIGN */
const DESIGN = {
  PATIENCE_MS: 3000,
  SHOCK_RADIUS: 190,
  CALM_REPAIR_MS: 2600,
  DOUBLE_TAP_MS: 520,
  FOLLOW_SPEED: 0.12,
  CREATURE_COUNT: 16,
  SOUND: true
};

/* ------------------------------------------------------------------ AUDIO */
let audioCtx = null;
function ensureAudio() {
  if (!DESIGN.SOUND) return null;
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
  return audioCtx;
}

const CHIME_NOTES = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
let lastVoiceTime = 0;

function playMoodSound(mood, idx) {
  const ctx = ensureAudio();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (now - lastVoiceTime < 0.09) return;
  lastVoiceTime = now;

  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  if (mood === "CURIOUS") {
    osc.type = "sine";
    osc.frequency.setValueAtTime(CHIME_NOTES[idx % CHIME_NOTES.length], now);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.42);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.45);
  } else if (mood === "STARTLED") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.14);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  } else if (mood === "ANGRY") {
    // Low growling double-buzz warning
    osc.type = "sawtooth";
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 460;
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.linearRampToValueAtTime(92, now + 0.28);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    osc.connect(lp).connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  } else if (mood === "BORED") {
    osc.type = "sine";
    osc.frequency.setValueAtTime(230, now);
    osc.frequency.exponentialRampToValueAtTime(175, now + 0.36);
    g.gain.setValueAtTime(0.05, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.38);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }
}

/* ------------------------------------------------------------------ STATE */
const canvas = document.getElementById("pond");
const g = canvas.getContext("2d");

let width = 800, height = 440;
const pointer = {
  x: 400, y: 220, active: false,
  lastMove: performance.now(),
  lastClick: -9999,
  clickX: 0, clickY: 0,
  actionText: "hover / tap water"
};

const ripples = [];
const spirits = [];

function spawnSpirits() {
  spirits.length = 0;
  for (let i = 0; i < DESIGN.CREATURE_COUNT; i++) {
    const angle = (i / DESIGN.CREATURE_COUNT) * Math.PI * 2 + 0.3;
    const ring = i % 2 === 0 ? 0.26 : 0.40;
    const hx = width * 0.5 + Math.cos(angle) * Math.min(width, height) * ring * 1.25;
    const hy = height * 0.5 + Math.sin(angle) * Math.min(width, height) * ring;
    spirits.push({
      id: i,
      homeX: hx, homeY: hy,
      x: hx, y: hy,
      vx: 0, vy: 0,
      angle: Math.random() * Math.PI * 2,
      radius: 13 + (i % 3) * 2.5,
      mood: "AWAY",
      moodAt: performance.now(),
      calmAccum: 0,
      tag: "",
      tagUntil: 0,
      phase: Math.random() * Math.PI * 2
    });
  }
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  width = rect.width;
  height = rect.height;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (spirits.length === 0) spawnSpirits();
  else {
    // Re-anchor homes inside new bounds
    spirits.forEach((s, i) => {
      const a = (i / spirits.length) * Math.PI * 2 + 0.3;
      const ring = i % 2 === 0 ? 0.26 : 0.40;
      s.homeX = width * 0.5 + Math.cos(a) * Math.min(width, height) * ring * 1.25;
      s.homeY = height * 0.5 + Math.sin(a) * Math.min(width, height) * ring;
    });
  }
}
window.addEventListener("resize", resize);
resize();

/* ------------------------------------------------------------------ CORE RECIPROCITY RULE */
function setMood(s, next, now, tag = "") {
  if (s.mood === next && !tag) return;
  s.mood = next;
  s.moodAt = now;
  if (next === "ANGRY") s.calmAccum = 0;
  if (tag) {
    s.tag = tag;
    s.tagUntil = now + 1300;
  }
  playMoodSound(next, s.id);
}

function triggerSplash(x, y, now) {
  const rapid = (now - pointer.lastClick) <= DESIGN.DOUBLE_TAP_MS && Math.hypot(x - pointer.clickX, y - pointer.clickY) < 120;
  pointer.lastClick = now;
  pointer.clickX = x;
  pointer.clickY = y;
  pointer.lastMove = now;
  pointer.actionText = rapid ? "double-tap (provoke!)" : "single splash";

  ripples.push({
    x, y, r: 8, maxR: DESIGN.SHOCK_RADIUS * (rapid ? 1.25 : 1.0),
    color: rapid ? "#ff4558" : "#ff9c6e",
    alpha: 0.95
  });

  spirits.forEach(s => {
    const dist = Math.hypot(s.x - x, s.y - y);
    if (dist > DESIGN.SHOCK_RADIUS) return;
    const nx = (s.x - x) / Math.max(1, dist);
    const ny = (s.y - y) / Math.max(1, dist);

    // Entry rule for ANGRY: rapid double-tap OR clicking an already STARTLED / ANGRY spirit
    if (rapid || s.mood === "STARTLED" || s.mood === "ANGRY") {
      setMood(s, "ANGRY", now, "grr!");
      s.vx += nx * 1.5;
      s.vy += ny * 1.5;
    } else {
      setMood(s, "STARTLED", now, "oh!");
      s.vx += nx * 4.8;
      s.vy += ny * 4.8;
    }
  });
}

function updateMood(s, now, dtMs) {
  const dist = Math.hypot(pointer.x - s.x, pointer.y - s.y);
  const stillFor = now - pointer.lastMove;

  if (!pointer.active) {
    if (s.mood === "ANGRY") {
      s.calmAccum += dtMs;
      if (s.calmAccum >= DESIGN.CALM_REPAIR_MS) setMood(s, "AWAY", now, "calm…");
    } else if (s.mood !== "AWAY" && now - s.moodAt > 1200) {
      s.mood = "AWAY";
    }
    return;
  }

  // ANGRY state: requires calm distance or gentle stillness to repair dialogue
  if (s.mood === "ANGRY") {
    const keepingDistance = dist > DESIGN.SHOCK_RADIUS * 0.85;
    const calmHere = stillFor > 600 && dist > 90;
    if (keepingDistance || calmHere) {
      s.calmAccum += dtMs;
      if (s.calmAccum >= DESIGN.CALM_REPAIR_MS) {
        setMood(s, "CURIOUS", now, "forgiven");
      }
    } else {
      s.calmAccum = Math.max(0, s.calmAccum - dtMs * 0.5);
    }
    return;
  }

  // STARTLED lasts ~1.4 s before returning to CURIOUS
  if (s.mood === "STARTLED") {
    if (now - s.moodAt > 1400) {
      setMood(s, stillFor > DESIGN.PATIENCE_MS ? "BORED" : "CURIOUS", now);
    }
    return;
  }

  // CURIOUS ↔ BORED based on patience threshold
  if (stillFor > DESIGN.PATIENCE_MS) {
    if (s.mood !== "BORED") setMood(s, "BORED", now, s.id % 4 === 0 ? "still there?" : "");
  } else {
    if (s.mood !== "CURIOUS") setMood(s, "CURIOUS", now);
  }
}

/* ------------------------------------------------------------------ POINTER INPUT */
function setPos(e) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = e.clientX - rect.left;
  pointer.y = e.clientY - rect.top;
  pointer.active = true;
}

canvas.addEventListener("pointermove", e => {
  const prevX = pointer.x, prevY = pointer.y;
  setPos(e);
  if (Math.hypot(pointer.x - prevX, pointer.y - prevY) > 2.5) {
    pointer.lastMove = performance.now();
    pointer.actionText = "gliding lantern";
  }
});
canvas.addEventListener("pointerdown", e => {
  e.preventDefault();
  setPos(e);
  ensureAudio();
  triggerSplash(pointer.x, pointer.y, performance.now());
});
canvas.addEventListener("pointerleave", () => {
  pointer.active = false;
  pointer.actionText = "left pond";
});

/* ------------------------------------------------------------------ UI & TABS */
const tabMap = { "tab-play": "panel-play", "tab-code": "panel-code", "tab-diagram": "panel-diagram" };
Object.entries(tabMap).forEach(([tabId, panelId]) => {
  document.getElementById(tabId).addEventListener("click", () => {
    Object.entries(tabMap).forEach(([t, p]) => {
      const active = t === tabId;
      document.getElementById(t).classList.toggle("active", active);
      document.getElementById(t).setAttribute("aria-selected", String(active));
      document.getElementById(p).classList.toggle("hidden", !active);
    });
    if (panelId === "panel-play") resize();
  });
});

const soundBtn = document.getElementById("sound-btn");
soundBtn.addEventListener("click", () => {
  DESIGN.SOUND = !DESIGN.SOUND;
  soundBtn.setAttribute("aria-pressed", String(DESIGN.SOUND));
  soundBtn.textContent = DESIGN.SOUND ? "SOUND: ON" : "SOUND: OFF";
  renderCode();
});

document.getElementById("reset-btn").addEventListener("click", () => {
  const now = performance.now();
  spirits.forEach(s => { s.mood = "AWAY"; s.calmAccum = 0; s.vx = s.vy = 0; s.tag = ""; s.moodAt = now; });
  ripples.length = 0;
  pointer.actionText = "pond calmed";
});

function bindSlider(id, key, fmt) {
  const el = document.getElementById(id);
  el.addEventListener("input", () => {
    DESIGN[key] = Number(el.value);
    document.getElementById(id.replace("ctrl-", "val-")).textContent = fmt(DESIGN[key]);
    renderCode();
  });
}
bindSlider("ctrl-patience", "PATIENCE_MS", v => `${v} ms`);
bindSlider("ctrl-radius", "SHOCK_RADIUS", v => `${v} px`);
bindSlider("ctrl-calm", "CALM_REPAIR_MS", v => `${v} ms`);
bindSlider("ctrl-speed", "FOLLOW_SPEED", v => v.toFixed(2));

function renderCode() {
  document.getElementById("code-preview").textContent =
`const DESIGN = {
  PATIENCE_MS: ${DESIGN.PATIENCE_MS},
  SHOCK_RADIUS: ${DESIGN.SHOCK_RADIUS},
  CALM_REPAIR_MS: ${DESIGN.CALM_REPAIR_MS},
  DOUBLE_TAP_MS: ${DESIGN.DOUBLE_TAP_MS},
  FOLLOW_SPEED: ${DESIGN.FOLLOW_SPEED.toFixed(2)},
  SOUND: ${DESIGN.SOUND}
};

function updateMood(spirit, now) {
  if (rapidDoubleClick || (clicked && spirit.mood === "STARTLED"))
    return setMood(spirit, "ANGRY", now, "grr!");
  if (spirit.mood === "ANGRY" && calmDistanceFor >= DESIGN.CALM_REPAIR_MS)
    return setMood(spirit, "CURIOUS", now, "forgiven");
  if (clicked) return setMood(spirit, "STARTLED", now, "oh!");
  if (stillFor > DESIGN.PATIENCE_MS) return setMood(spirit, "BORED", now);
  return setMood(spirit, "CURIOUS", now);
}`;
}
renderCode();

/* ------------------------------------------------------------------ RENDER LOOP */
const COLORS = {
  AWAY: "#4f6c82",
  CURIOUS: "#6ce5e8",
  BORED: "#7c89c9",
  STARTLED: "#ff9c6e",
  ANGRY: "#ff4558"
};

let lastFrame = performance.now();
let hudTick = 0;

function draw(now) {
  requestAnimationFrame(draw);
  const dtMs = Math.min(50, now - lastFrame);
  const dt = dtMs / 1000;
  lastFrame = now;

  // Water backdrop
  const grad = g.createRadialGradient(width * 0.5, height * 0.5, 20, width * 0.5, height * 0.5, Math.max(width, height) * 0.72);
  grad.addColorStop(0, "#0b1a24");
  grad.addColorStop(1, "#040a0f");
  g.fillStyle = grad;
  g.fillRect(0, 0, width, height);

  // Subtle concentric water guide rings
  g.strokeStyle = "rgba(108, 229, 232, 0.05)";
  g.lineWidth = 1;
  for (let r = 80; r < Math.max(width, height) * 0.55; r += 85) {
    g.beginPath(); g.arc(width * 0.5, height * 0.5, r, 0, Math.PI * 2); g.stroke();
  }

  // Pointer warm lantern glow on the water
  if (pointer.active) {
    const lg = g.createRadialGradient(pointer.x, pointer.y, 2, pointer.x, pointer.y, 110);
    lg.addColorStop(0, "rgba(240, 179, 107, 0.28)");
    lg.addColorStop(0.5, "rgba(240, 179, 107, 0.08)");
    lg.addColorStop(1, "rgba(240, 179, 107, 0)");
    g.fillStyle = lg;
    g.beginPath(); g.arc(pointer.x, pointer.y, 110, 0, Math.PI * 2); g.fill();

    g.fillStyle = "#ffe5b5";
    g.beginPath(); g.arc(pointer.x, pointer.y, 5, 0, Math.PI * 2); g.fill();
  }

  // Shockwave ripples
  for (let i = ripples.length - 1; i >= 0; i--) {
    const rp = ripples[i];
    rp.r += dt * 320;
    rp.alpha -= dt * 1.45;
    if (rp.alpha <= 0 || rp.r > rp.maxR) { ripples.splice(i, 1); continue; }
    g.strokeStyle = rp.color;
    g.globalAlpha = Math.max(0, rp.alpha);
    g.lineWidth = 2.2;
    g.beginPath(); g.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2); g.stroke();
    g.globalAlpha = 1;
  }

  // Update & draw each pond spirit
  const counts = { CURIOUS: 0, BORED: 0, STARTLED: 0, ANGRY: 0 };

  for (const s of spirits) {
    updateMood(s, now, dtMs);
    if (counts[s.mood] !== undefined) counts[s.mood]++;

    // Target position & gaze angle per mood
    const dx = pointer.x - s.x;
    const dy = pointer.y - s.y;
    const dist = Math.hypot(dx, dy) || 1;
    const toPtr = Math.atan2(dy, dx);

    let tx = s.homeX + Math.cos(now * 0.0008 + s.phase) * 18;
    let ty = s.homeY + Math.sin(now * 0.0009 + s.phase) * 14;
    let wantAngle = Math.atan2(ty - s.y, tx - s.x);

    if (s.mood === "CURIOUS") {
      // Gently gravitate closer to the lantern without crowding it
      const orbit = 72 + (s.id % 4) * 20;
      const pull = dist > orbit ? 0.35 : -0.15;
      tx = s.homeX * 0.65 + (pointer.x - (dx / dist) * orbit) * 0.35 + (dx / dist) * pull * 20;
      ty = s.homeY * 0.65 + (pointer.y - (dy / dist) * orbit) * 0.35 + (dy / dist) * pull * 20;
      wantAngle = toPtr;
    } else if (s.mood === "BORED") {
      tx = s.homeX - (dx / dist) * 26;
      ty = s.homeY - (dy / dist) * 26;
      wantAngle = Math.sin(now * 0.0006 + s.phase) * 1.4 + Math.PI * 0.5;
    } else if (s.mood === "STARTLED") {
      // Look AWAY from the pointer!
      wantAngle = toPtr + Math.PI;
    } else if (s.mood === "ANGRY") {
      // Face pointer directly and shake defensively
      wantAngle = toPtr;
      tx = s.homeX + Math.sin(now * 0.045 + s.id) * 6;
      ty = s.homeY + Math.cos(now * 0.05 + s.id) * 6;
    }

    s.vx += (tx - s.x) * 0.015 * DESIGN.FOLLOW_SPEED * 8;
    s.vy += (ty - s.y) * 0.015 * DESIGN.FOLLOW_SPEED * 8;
    s.vx *= 0.88;
    s.vy *= 0.88;
    s.x = Math.max(24, Math.min(width - 24, s.x + s.vx));
    s.y = Math.max(24, Math.min(height - 24, s.y + s.vy));

    const diff = Math.atan2(Math.sin(wantAngle - s.angle), Math.cos(wantAngle - s.angle));
    s.angle += diff * Math.min(1, DESIGN.FOLLOW_SPEED * 1.4);

    // Draw creature halo & body
    const col = COLORS[s.mood];
    const pulse = 1 + 0.08 * Math.sin(now * (s.mood === "ANGRY" ? 0.028 : 0.005) + s.phase);
    const rad = s.radius * pulse * (s.mood === "ANGRY" ? 1.24 : s.mood === "BORED" ? 0.88 : 1);

    // Soft bioluminescent aura
    const aura = g.createRadialGradient(s.x, s.y, 2, s.x, s.y, rad * 2.5);
    aura.addColorStop(0, col + "55");
    aura.addColorStop(1, col + "00");
    g.fillStyle = aura;
    g.beginPath(); g.arc(s.x, s.y, rad * 2.5, 0, Math.PI * 2); g.fill();

    // Angry spiky warning ring + calm-repair progress arc
    if (s.mood === "ANGRY") {
      g.strokeStyle = "#ff4558";
      g.lineWidth = 2;
      g.beginPath();
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2 + now * 0.008;
        const rr = rad + (k % 2 === 0 ? 9 : 3);
        const px = s.x + Math.cos(a) * rr, py = s.y + Math.sin(a) * rr;
        if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath();
      g.stroke();

      // Repair progress arc in soft cyan so user sees calming working!
      const prog = Math.min(1, s.calmAccum / DESIGN.CALM_REPAIR_MS);
      if (prog > 0.04) {
        g.strokeStyle = "#6ce5e8";
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(s.x, s.y, rad + 13, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
        g.stroke();
      }
    }

    // Core spirit body
    g.fillStyle = "#0e1a24";
    g.strokeStyle = col;
    g.lineWidth = 2.2;
    g.beginPath();
    g.arc(s.x, s.y, rad, 0, Math.PI * 2);
    g.fill();
    g.stroke();

    // Two expressive glowing eyes oriented along s.angle
    const eyeDist = rad * 0.42;
    const eyeSpread = 0.48;
    for (const side of [-1, 1]) {
      const ex = s.x + Math.cos(s.angle + side * eyeSpread) * eyeDist;
      const ey = s.y + Math.sin(s.angle + side * eyeSpread) * eyeDist;
      g.fillStyle = s.mood === "ANGRY" ? "#ffe3e6" : "#ffffff";
      g.beginPath();
      if (s.mood === "BORED") {
        // Half-closed sleepy eyes
        g.ellipse(ex, ey, 3.2, 1.3, s.angle, 0, Math.PI * 2);
      } else {
        g.arc(ex, ey, s.mood === "STARTLED" ? 3.8 : 2.9, 0, Math.PI * 2);
      }
      g.fill();
    }

    // Floating response micro-tag
    if (s.tag && now < s.tagUntil) {
      g.fillStyle = col;
      g.font = "700 11px ui-monospace, Consolas, monospace";
      g.textAlign = "center";
      g.fillText(s.tag, s.x, s.y - rad - 10);
    }
  }

  // Update DOM counters ~8×/sec
  hudTick += dt;
  if (hudTick > 0.12) {
    hudTick = 0;
    document.getElementById("cnt-curious").textContent = String(counts.CURIOUS);
    document.getElementById("cnt-bored").textContent = String(counts.BORED);
    document.getElementById("cnt-startled").textContent = String(counts.STARTLED);
    document.getElementById("cnt-angry").textContent = String(counts.ANGRY);
    document.getElementById("irso-in").textContent = pointer.actionText;

    let msg = "Move gently over the pond — the spirits listen to your pace.";
    let moodWord = "dormant";
    if (counts.ANGRY > 0) {
      msg = "You provoked them! Step back and stay calm to rebuild trust.";
      moodWord = `angry (${counts.ANGRY})`;
    } else if (counts.STARTLED > 0) {
      msg = "They flinched and looked away — double-click to see them turn angry.";
      moodWord = `startled (${counts.STARTLED})`;
    } else if (counts.BORED > counts.CURIOUS) {
      msg = "Hold still too long and they lose interest… give them a gentle ripple.";
      moodWord = `bored (${counts.BORED})`;
    } else if (counts.CURIOUS > 0) {
      msg = "They are following your lantern calmly. Click to startle, double-click to anger.";
      moodWord = `curious (${counts.CURIOUS})`;
    }
    document.getElementById("dialogue-line").textContent = msg;
    document.getElementById("irso-state").textContent = moodWord;
  }
}

requestAnimationFrame(draw);
