(() => {
  const canvas = document.getElementById("scene");
  const ctx = canvas.getContext("2d");
  const stateChip = document.getElementById("state-chip");
  const liveNote = document.getElementById("live-note");
  const toggleBtn = document.getElementById("toggle-panel");
  const panel = document.getElementById("rules-panel");
  const cards = [...document.querySelectorAll(".rule-card")];

  let W = 0, H = 0, dpr = 1;
  let watchers = [];
  let trees = [];

  const hash = n => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  function layout() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Layered pine silhouettes
    trees = Array.from({ length: 16 }, (_, i) => ({
      x: (i / 15) * W + (hash(i * 3.1) - 0.5) * 60,
      w: 75 + hash(i * 5.7) * 90,
      h: H * (0.45 + hash(i * 2.3) * 0.45),
      depth: i % 3
    }));

    // 22 pairs of watching owl eyes spaced cleanly across the canopy
    const usableW = W > 820 ? W - 355 : W - 40;
    const cols = W > 820 ? 6 : 4;
    const rows = Math.ceil(22 / cols);
    watchers = [];
    for (let i = 0; i < 22; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cellW = usableW / cols;
      const cellH = (H - 120) / rows;
      const jx = (hash(i * 4.3 + 2) - 0.5) * cellW * 0.48;
      const jy = (hash(i * 7.1 + 9) - 0.5) * cellH * 0.44;
      const x = Math.max(58, Math.min(usableW - 44, 34 + (col + 0.5) * cellW + jx));
      const y = Math.max(92, Math.min(H - 64, 78 + (row + 0.5) * cellH + jy));
      const scale = 0.72 + hash(i * 9.3) * 0.52;
      watchers.push({
        id: i,
        x, y, scale,
        r: 13.5 * scale,
        sep: 32 * scale,
        blink: 0,           // 0 = open, 1 = closed
        blinkTimer: 1.5 + hash(i * 11.7) * 4.5,
        slowBlinkPhase: 0,
        glare: 0,
        shyShut: i % 2 === 1,
        lookX: 0, lookY: 0,
        hueShift: hash(i * 13.1) * 18 - 9,
        emerge: 0
      });
    }
  }
  layout();
  window.addEventListener("resize", layout);

  toggleBtn.addEventListener("click", () => {
    const collapsed = panel.classList.toggle("collapsed");
    toggleBtn.setAttribute("aria-expanded", String(!collapsed));
  });

  const pointer = {
    x: W * 0.38, y: H * 0.5,
    px: W * 0.38, py: H * 0.5,
    speed: 0,
    stillTime: 0,
    blinkHeld: false,
    blinkHoldTime: 0,
    inside: false
  };

  const state = {
    mode: "watching", // watching | slowblink | glare | chorus
    whipAccum: 0,
    glareRecover: 0,
    blinksReturned: 0,
    slowBlinkCool: 0,
    wavePhase: 0
  };

  function setMode(next) {
    if (state.mode === next) return;
    state.mode = next;
    stateChip.dataset.state = next;
    const labels = {
      watching: "WATCHING",
      slowblink: "SLOW BLINK GREETING",
      glare: "GLARE / STAREDOWN",
      chorus: "CANOPY WAVE"
    };
    stateChip.textContent = labels[next];
    cards.forEach(c => c.classList.toggle("active", c.dataset.card === next));
  }

  function triggerGlare(msg) {
    setMode("glare");
    state.glareRecover = 0;
    state.whipAccum = 0;
    state.blinksReturned = 0;
    liveNote.textContent = msg;
  }

  function triggerSlowBlink() {
    if (state.slowBlinkCool > 0) return;
    state.slowBlinkCool = 2.0;
    state.blinksReturned += 1;
    setMode("slowblink");
    for (const w of watchers) {
      const d = Math.hypot(w.x - pointer.x, w.y - pointer.y);
      if (d < 360 || state.blinksReturned >= 2) {
        w.slowBlinkPhase = 1.0;
      }
    }
    if (state.blinksReturned >= 2) {
      liveNote.textContent = "Two gentle slow-blinks traded! The entire canopy opens into a synchronized wave.";
    } else {
      liveNote.textContent = "Nearby owls returned your slow blink—offer one more calm blink to harmonize the whole forest.";
    }
  }

  canvas.addEventListener("pointermove", e => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.inside = true;
  });
  canvas.addEventListener("pointerdown", e => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.inside = true;
    // Direct poke right on an owl's eyes provokes a Glare!
    const poked = watchers.find(w => Math.hypot(w.x - e.clientX, w.y - e.clientY) < w.sep * 0.95);
    if (poked && state.mode !== "glare") {
      triggerGlare("You poked straight at a watcher's eyes! Hold still & slow-blink (hold click/touch) for 2s to mend trust.");
      return;
    }
    pointer.blinkHeld = true;
    pointer.blinkHoldTime = 0;
  });
  window.addEventListener("pointerup", () => { pointer.blinkHeld = false; pointer.blinkHoldTime = 0; });
  window.addEventListener("pointercancel", () => { pointer.blinkHeld = false; pointer.blinkHoldTime = 0; });

  function step(dt, t) {
    const instSpd = Math.hypot(pointer.x - pointer.px, pointer.y - pointer.py) / Math.max(dt, 0.001);
    pointer.speed += (instSpd - pointer.speed) * Math.min(1, dt * 11);
    pointer.px = pointer.x;
    pointer.py = pointer.y;

    if (pointer.speed < 32) pointer.stillTime += dt;
    else pointer.stillTime = 0;

    if (pointer.blinkHeld) pointer.blinkHoldTime += dt;
    state.slowBlinkCool = Math.max(0, state.slowBlinkCool - dt);

    // Detect fast whipping across branches
    if (pointer.speed > 920 && !pointer.blinkHeld) {
      state.whipAccum += dt;
      if (state.whipAccum > 0.16 && state.mode !== "glare") {
        triggerGlare("Aggressive sweeping startled the canopy into a Glare! Hold click/touch or pause calmly for 2s.");
      }
    } else {
      state.whipAccum = Math.max(0, state.whipAccum - dt * 2.0);
    }

    // State machine
    if (state.mode === "glare") {
      const soothing = pointer.blinkHeld || pointer.speed < 30;
      if (soothing) {
        state.glareRecover += dt * (pointer.blinkHeld ? 1.45 : 0.85);
        const left = Math.max(0, 2.0 - state.glareRecover);
        liveNote.textContent = `Offering calm slow-blink... brows softening (${left.toFixed(1)}s).`;
        if (state.glareRecover >= 2.0) {
          setMode("watching");
          liveNote.textContent = "Trust restored—the canopy relaxes back into a calm watch.";
        }
      } else {
        state.glareRecover = Math.max(0, state.glareRecover - dt * 0.9);
        liveNote.textContent = "Glare! Stop sweeping and hold click/touch (slow blink) for 2s to soften their gaze.";
      }
    } else if (state.mode === "slowblink") {
      if (state.slowBlinkCool <= 0.4) {
        if (state.blinksReturned >= 2) {
          setMode("chorus");
          liveNote.textContent = "Canopy Wave! All 22 pairs ripple in a synchronized golden blink across the forest.";
        } else {
          setMode("watching");
        }
      }
    } else if (state.mode === "chorus") {
      state.wavePhase += dt * 1.65;
    } else {
      // Watching mode: hold click/touch for 0.55s OR stand very still for 2.2s to trigger Slow Blink Greeting
      if ((pointer.blinkHeld && pointer.blinkHoldTime > 0.52) || (pointer.inside && pointer.stillTime > 2.2)) {
        pointer.stillTime = 0;
        triggerSlowBlink();
      }
    }

    // Update every owl watcher
    for (const w of watchers) {
      const dx = pointer.x - w.x;
      const dy = pointer.y - w.y;
      const d = Math.hypot(dx, dy) || 1;
      const maxOffset = w.r * 0.42;
      const tx = (dx / d) * Math.min(maxOffset, d * 0.04);
      const ty = (dy / d) * Math.min(maxOffset, d * 0.04);
      w.lookX += (tx - w.lookX) * Math.min(1, dt * 8.5);
      w.lookY += (ty - w.lookY) * Math.min(1, dt * 8.5);

      const targetGlare = state.mode === "glare" ? 1 : 0;
      w.glare += (targetGlare - w.glare) * Math.min(1, dt * 6);

      const targetEmerge = state.mode === "chorus" || state.mode === "slowblink" ? 1 : (d < 220 && state.mode === "watching" ? 0.55 : 0);
      w.emerge += (targetEmerge - w.emerge) * Math.min(1, dt * 3);

      if (state.mode === "glare" && w.shyShut && d > 210) {
        // Outer nervous pairs shut tightly during Glare
        w.blink += (1 - w.blink) * Math.min(1, dt * 8);
      } else if (w.slowBlinkPhase > 0) {
        // Long warm trusting slow-blink curve
        w.slowBlinkPhase = Math.max(0, w.slowBlinkPhase - dt * 0.72);
        w.blink = Math.sin(w.slowBlinkPhase * Math.PI);
      } else if (state.mode === "chorus") {
        // Synchronized wave rippling from left to right!
        const wave = Math.sin(state.wavePhase - w.x * 0.0065);
        w.blink = wave > 0.78 ? (wave - 0.78) / 0.22 : 0;
      } else {
        // Natural organic blinking
        w.blinkTimer -= dt;
        if (w.blinkTimer <= 0) {
          w.blink = Math.min(1, w.blink + dt * 14);
          if (w.blink >= 1) w.blinkTimer = 2.6 + Math.random() * 4.5;
        } else {
          w.blink = Math.max(0, w.blink - dt * 11);
        }
      }
    }
  }

  function drawWatcher(w) {
    const r = w.r;
    const openAmt = Math.max(0, 1 - w.blink);

    ctx.save();
    ctx.translate(w.x, w.y);

    // Subtle owl silhouette emerging softly from shadows when trusting
    if (w.emerge > 0.05) {
      ctx.fillStyle = `rgba(18, 30, 31, ${(w.emerge * 0.85).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.4, w.sep * 0.92, r * 2.1, 0, 0, Math.PI * 2);
      ctx.fill();
      // Ear tufts
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * w.sep * 0.45, -r * 1.1);
        ctx.lineTo(s * w.sep * 0.85, -r * 2.25);
        ctx.lineTo(s * w.sep * 0.12, -r * 1.45);
        ctx.closePath();
        ctx.fill();
      }
    }

    for (const side of [-1, 1]) {
      const ex = side * (w.sep * 0.5);
      ctx.save();
      ctx.translate(ex, 0);

      // Soft nocturnal eye glow
      if (openAmt > 0.08) {
        const glowR = r * (2.5 + w.emerge * 0.8);
        const g = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, glowR);
        if (w.glare > 0.4) {
          g.addColorStop(0, `rgba(255, 118, 72, ${(0.45 * openAmt).toFixed(2)})`);
          g.addColorStop(1, "rgba(255, 118, 72, 0)");
        } else if (state.mode === "slowblink" || state.mode === "chorus") {
          g.addColorStop(0, `rgba(134, 236, 212, ${(0.38 * openAmt).toFixed(2)})`);
          g.addColorStop(1, "rgba(134, 236, 212, 0)");
        } else {
          g.addColorStop(0, `rgba(248, 198, 96, ${(0.34 * openAmt).toFixed(2)})`);
          g.addColorStop(1, "rgba(248, 198, 96, 0)");
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, glowR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Eyelid almond clip
      ctx.save();
      const lidH = Math.max(0.8, r * openAmt * (1 - w.glare * 0.22));
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.04, lidH, 0, 0, Math.PI * 2);
      ctx.clip();

      // Luminous iris
      const irisHue = w.glare > 0.4 ? 18 : (state.mode === "slowblink" ? 168 : 40 + w.hueShift);
      const irisGrad = ctx.createRadialGradient(w.lookX * 0.4, w.lookY * 0.4, r * 0.15, 0, 0, r * 1.1);
      irisGrad.addColorStop(0, `hsl(${irisHue}, 95%, 74%)`);
      irisGrad.addColorStop(0.75, `hsl(${irisHue - 8}, 86%, 48%)`);
      irisGrad.addColorStop(1, `hsl(${irisHue - 14}, 70%, 24%)`);
      ctx.fillStyle = irisGrad;
      ctx.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 2.4);

      // Pupil (wide trusting circle vs narrow fierce slit during Glare!)
      ctx.fillStyle = "#06080a";
      const pw = r * (0.50 - w.glare * 0.33);
      const ph = r * (0.52 + w.glare * 0.28);
      ctx.beginPath();
      ctx.ellipse(w.lookX, w.lookY, Math.max(2, pw), ph, 0, 0, Math.PI * 2);
      ctx.fill();

      // Catchlight sparkle
      ctx.fillStyle = "rgba(255, 252, 240, 0.9)";
      ctx.beginPath();
      ctx.arc(w.lookX - r * 0.22, w.lookY - r * 0.24, r * 0.16, 0, Math.PI * 2);
      ctx.fill();

      // Furrowed V-brow eyelid overlay during Glare
      if (w.glare > 0.08) {
        ctx.fillStyle = "#070c0d";
        ctx.beginPath();
        ctx.moveTo(-r * 1.2, -r * 1.2);
        ctx.lineTo(r * 1.2, -r * 1.2);
        ctx.lineTo(r * 1.2, side === -1 ? -r * (0.85 - w.glare * 0.95) : -r * (0.95 - w.glare * 0.3));
        ctx.lineTo(-r * 1.2, side === -1 ? -r * (0.95 - w.glare * 0.3) : -r * (0.85 - w.glare * 0.95));
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Closed eyelid curved lash line
      if (openAmt < 0.22) {
        ctx.strokeStyle = w.glare > 0.4 ? "rgba(242, 116, 87, 0.45)" : "rgba(245, 194, 102, 0.38)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-r * 0.85, 0);
        ctx.quadraticCurveTo(0, r * 0.35, r * 0.85, 0);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function draw() {
    // Deep pine twilight backdrop
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#050a0c");
    sky.addColorStop(0.55, "#091416");
    sky.addColorStop(1, "#05090a");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Layered dark pine silhouettes for depth
    for (const tr of trees) {
      ctx.fillStyle = tr.depth === 0 ? "#060e10" : tr.depth === 1 ? "#081315" : "#040809";
      ctx.beginPath();
      ctx.moveTo(tr.x, H - tr.h);
      ctx.lineTo(tr.x - tr.w * 0.55, H);
      ctx.lineTo(tr.x + tr.w * 0.55, H);
      ctx.closePath();
      ctx.fill();
    }

    // Soft glowing aura around your presence (dimming gently when you hold a slow-blink!)
    if (pointer.inside) {
      const r = pointer.blinkHeld ? 55 : 95;
      const pg = ctx.createRadialGradient(pointer.x, pointer.y, 4, pointer.x, pointer.y, r);
      pg.addColorStop(0, pointer.blinkHeld ? "rgba(124, 226, 209, 0.25)" : "rgba(245, 194, 102, 0.16)");
      pg.addColorStop(1, "rgba(245, 194, 102, 0)");
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const w of watchers) drawWatcher(w);
  }

  let prev = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    step(dt, now / 1000);
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
