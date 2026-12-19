(() => {
  const canvas = document.getElementById("scene");
  const ctx = canvas.getContext("2d");
  const stateChip = document.getElementById("state-chip");
  const liveNote = document.getElementById("live-note");
  const toggleBtn = document.getElementById("toggle-panel");
  const panel = document.getElementById("rules-panel");
  const cards = [...document.querySelectorAll(".rule-card")];

  let W = 0, H = 0, dpr = 1;
  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener("resize", resize);

  toggleBtn.addEventListener("click", () => {
    const collapsed = panel.classList.toggle("collapsed");
    toggleBtn.setAttribute("aria-expanded", String(!collapsed));
  });

  const lantern = {
    x: W * 0.44, y: H * 0.5,
    tx: W * 0.44, ty: H * 0.5,
    px: W * 0.44, py: H * 0.5,
    speed: 0,
    dimHeld: false,
    brightness: 1,
    flash: 0
  };

  const state = {
    mode: "orbiting", // orbiting | scatter | eclipse
    panicTimer: 0,
    calmTime: 0,
    dimTime: 0,
    whipAccum: 0
  };

  function setMode(next) {
    if (state.mode === next) return;
    state.mode = next;
    stateChip.dataset.state = next;
    const labels = {
      orbiting: "ORBITING",
      scatter: "SCATTER / PANIC",
      eclipse: "ECLIPSE LUMINESCENCE"
    };
    stateChip.textContent = labels[next];
    cards.forEach(c => c.classList.toggle("active", c.dataset.card === next));
  }

  // Dust / pollen particles
  const dust = [];
  function emitDust(x, y, hue, count = 1, boost = 1) {
    for (let i = 0; i < count; i++) {
      if (dust.length > 340) dust.shift();
      const a = Math.random() * Math.PI * 2;
      const sp = (12 + Math.random() * 44) * boost;
      dust.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 6,
        r: 1 + Math.random() * 2.2,
        hue,
        life: 0.9 + Math.random() * 1.1,
        maxLife: 2.0
      });
    }
  }

  // 38 articulated moths (mix of luna teal-gold & atlas amber-ivory)
  const MOTH_COUNT = 38;
  const moths = Array.from({ length: MOTH_COUNT }, (_, i) => {
    const ang = (Math.PI * 2 * i) / MOTH_COUNT;
    const rad = 85 + (i % 5) * 44;
    const cx = W * 0.44 + Math.cos(ang) * rad;
    const cy = H * 0.5 + Math.sin(ang) * rad;
    const isLuna = i % 3 === 0;
    return {
      x: cx, y: cy,
      vx: -Math.sin(ang) * 50,
      vy: Math.cos(ang) * 50,
      angle: ang + Math.PI / 2,
      size: 7.5 + (i % 4) * 2.6,
      orbitR: 58 + (i % 6) * 26,
      orbitDir: i % 2 === 0 ? 1 : -1,
      wingPhase: i * 1.1,
      wingFreq: 13 + (i % 5) * 2.2,
      glow: 0,
      scout: i < 5,
      isLuna,
      panicVec: { x: Math.cos(ang), y: Math.sin(ang) }
    };
  });

  function triggerScatter(reason) {
    state.panicTimer = 3.2;
    state.calmTime = 0;
    state.whipAccum = 0;
    setMode("scatter");
    liveNote.textContent = reason;
    for (const m of moths) {
      const dx = m.x - lantern.x;
      const dy = m.y - lantern.y;
      const d = Math.hypot(dx, dy) || 1;
      const jitter = (Math.random() - 0.5) * 0.8;
      const a = Math.atan2(dy, dx) + jitter;
      m.vx = Math.cos(a) * (240 + Math.random() * 190);
      m.vy = Math.sin(a) * (240 + Math.random() * 190);
      m.panicVec.x = Math.cos(a);
      m.panicVec.y = Math.sin(a);
      emitDust(m.x, m.y, "amber", 3, 1.8);
    }
  }

  let lastTap = 0;
  canvas.addEventListener("pointermove", e => {
    lantern.tx = e.clientX;
    lantern.ty = e.clientY;
  });
  canvas.addEventListener("pointerdown", e => {
    lantern.tx = e.clientX;
    lantern.ty = e.clientY;
    const now = performance.now();
    if (now - lastTap < 310) {
      lantern.flash = 1.0;
      lantern.dimHeld = false;
      triggerScatter("Harsh lantern flare startled the swarm! Dim the wick or stay still to earn them back.");
    } else {
      lantern.dimHeld = true;
    }
    lastTap = now;
  });
  window.addEventListener("pointerup", () => { lantern.dimHeld = false; });
  window.addEventListener("pointercancel", () => { lantern.dimHeld = false; });

  function step(dt, t) {
    lantern.x += (lantern.tx - lantern.x) * Math.min(1, dt * 15);
    lantern.y += (lantern.ty - lantern.y) * Math.min(1, dt * 15);
    const instSpd = Math.hypot(lantern.x - lantern.px, lantern.y - lantern.py) / Math.max(dt, 0.001);
    lantern.speed += (instSpd - lantern.speed) * Math.min(1, dt * 10);
    lantern.px = lantern.x;
    lantern.py = lantern.y;

    lantern.flash = Math.max(0, lantern.flash - dt * 2.4);
    const targetBright = lantern.dimHeld ? 0.14 : 1.0;
    lantern.brightness += (targetBright - lantern.brightness) * Math.min(1, dt * 5.5);

    // Detect whipping motion
    if (lantern.speed > 920 && !lantern.dimHeld) {
      state.whipAccum += dt;
      if (state.whipAccum > 0.14 && state.mode !== "scatter") {
        triggerScatter("Rapid lantern whip scattered the swarm! Hold still or dim your flame so scouts return.");
      }
    } else {
      state.whipAccum = Math.max(0, state.whipAccum - dt * 2.2);
    }

    // State transitions
    if (state.mode === "scatter") {
      const calm = lantern.speed < 110 || lantern.dimHeld;
      if (calm) {
        state.calmTime += dt * (lantern.dimHeld ? 1.55 : 1.0);
        state.panicTimer = Math.max(0, state.panicTimer - dt * (lantern.dimHeld ? 1.6 : 1.0));
      } else if (lantern.speed > 560) {
        state.panicTimer = Math.min(3.2, state.panicTimer + dt * 0.9);
      }

      if (state.panicTimer <= 0) {
        if (lantern.dimHeld) {
          setMode("eclipse");
          liveNote.textContent = "Eclipse Luminescence — your light dimmed, so the swarm ignites its own wings for you.";
        } else {
          setMode("orbiting");
          liveNote.textContent = "Scouts signaled safety—the swarm returns to orbit your lantern.";
        }
      } else {
        liveNote.textContent = state.panicTimer < 1.3
          ? "Hesitant scout moths are testing your stillness..."
          : `Swarm scattered — hold still or dim your wick (${state.panicTimer.toFixed(1)}s).`;
      }
    } else if (lantern.dimHeld) {
      state.dimTime += dt;
      if (state.dimTime > 0.55) {
        setMode("eclipse");
        liveNote.textContent = "Eclipse Luminescence — your dimmed wick invited the moths to glow as your constellation.";
      }
    } else {
      state.dimTime = Math.max(0, state.dimTime - dt * 2);
      setMode("orbiting");
      liveNote.textContent = "Orbiting calmly — hold click/touch to dim your lantern, or whip fast to test Panic.";
    }

    // Update moths
    for (const m of moths) {
      const dx = lantern.x - m.x;
      const dy = lantern.y - m.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;

      let ax = 0, ay = 0;

      if (state.mode === "scatter") {
        // Scouts creep back cautiously once panicTimer < 1.5
        if (m.scout && state.panicTimer < 1.5 && (lantern.speed < 120 || lantern.dimHeld)) {
          ax += nx * 120 - ny * 70 * m.orbitDir;
          ay += ny * 120 + nx * 70 * m.orbitDir;
        } else {
          // Flee toward outer edges
          if (dist < 320) {
            ax -= nx * 360;
            ay -= ny * 360;
          }
          ax += Math.cos(t * 5 + m.wingPhase) * 95;
          ay += Math.sin(t * 5.7 + m.wingPhase) * 95;
        }
        m.glow += (0.05 - m.glow) * Math.min(1, dt * 4);
      } else if (state.mode === "eclipse") {
        // Tight breathing constellation around your dark cursor, glowing brightly!
        const desiredR = m.orbitR * 0.72 + Math.sin(t * 1.4 + m.wingPhase) * 14;
        const radialErr = dist - desiredR;
        ax += nx * radialErr * 2.1 - ny * 72 * m.orbitDir;
        ay += ny * radialErr * 2.1 + nx * 72 * m.orbitDir;
        m.glow += (1.0 - m.glow) * Math.min(1, dt * 2.4);
        if (Math.random() < dt * 2.5) emitDust(m.x, m.y, m.isLuna ? "cyan" : "amber", 1, 0.55);
      } else {
        // Warm organic lantern orbit
        const desiredR = m.orbitR + Math.sin(t * 1.8 + m.wingPhase) * 18;
        const radialErr = dist - desiredR;
        ax += nx * radialErr * 2.2 - ny * 118 * m.orbitDir;
        ay += ny * radialErr * 2.2 + nx * 118 * m.orbitDir;
        m.glow += (0.28 - m.glow) * Math.min(1, dt * 3);
        if (dist < 140 && Math.random() < dt * 1.8) emitDust(m.x, m.y, "amber", 1, 0.6);
      }

      // Soft screen boundary containment
      const pad = 42;
      if (m.x < pad) ax += 260;
      if (m.x > W - pad) ax -= 260;
      if (m.y < pad) ay += 260;
      if (m.y > H - pad) ay -= 260;

      m.vx = (m.vx + ax * dt) * Math.pow(0.24, dt);
      m.vy = (m.vy + ay * dt) * Math.pow(0.24, dt);
      const maxSpd = state.mode === "scatter" ? 390 : (state.mode === "eclipse" ? 140 : 210);
      const sp = Math.hypot(m.vx, m.vy);
      if (sp > maxSpd) {
        m.vx = (m.vx / sp) * maxSpd;
        m.vy = (m.vy / sp) * maxSpd;
      }

      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (sp > 6) {
        const targetAng = Math.atan2(m.vy, m.vx);
        let da = targetAng - m.angle;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        m.angle += da * Math.min(1, dt * 10);
      }
      const flapBoost = state.mode === "scatter" ? 1.8 : (state.mode === "eclipse" ? 0.65 : 1.0);
      m.wingPhase += dt * m.wingFreq * flapBoost;
    }

    // Update dust
    for (const d of dust) {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= Math.pow(0.35, dt);
      d.vy *= Math.pow(0.35, dt);
      d.life -= dt;
    }
    while (dust.length && dust[0].life <= 0) dust.shift();
  }

  function drawMoth(m) {
    const flap = 0.28 + 0.72 * Math.abs(Math.sin(m.wingPhase));
    const s = m.size;
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.angle + Math.PI / 2);

    // Bioluminescent halo in Eclipse mode
    if (m.glow > 0.12) {
      const r = s * (2.6 + m.glow * 2.2);
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, r);
      if (m.isLuna) {
        g.addColorStop(0, `rgba(130, 240, 232, ${(0.52 * m.glow).toFixed(2)})`);
        g.addColorStop(1, "rgba(130, 240, 232, 0)");
      } else {
        g.addColorStop(0, `rgba(255, 206, 126, ${(0.48 * m.glow).toFixed(2)})`);
        g.addColorStop(1, "rgba(255, 206, 126, 0)");
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Articulated upper + lower wings
    const wingCol = m.isLuna
      ? (m.glow > 0.5 ? "rgba(155, 242, 232, 0.88)" : "rgba(135, 194, 185, 0.76)")
      : (m.glow > 0.5 ? "rgba(255, 218, 152, 0.88)" : "rgba(218, 182, 134, 0.76)");

    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side * flap, 1);
      ctx.fillStyle = wingCol;
      // Forewing
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.25);
      ctx.bezierCurveTo(s * 1.15, -s * 1.05, s * 1.65, -s * 0.15, s * 1.05, s * 0.45);
      ctx.bezierCurveTo(s * 0.6, s * 0.55, s * 0.25, s * 0.25, 0, s * 0.15);
      ctx.fill();
      // Hindwing with luna tail
      ctx.beginPath();
      ctx.moveTo(0, s * 0.1);
      ctx.bezierCurveTo(s * 0.88, s * 0.35, s * 0.78, s * 1.15, s * 0.25, s * 1.35);
      ctx.bezierCurveTo(s * 0.12, s * 0.9, 0, s * 0.6, 0, s * 0.3);
      ctx.fill();
      // Glowing eyespot
      ctx.fillStyle = m.isLuna
        ? `rgba(220, 255, 250, ${(0.45 + m.glow * 0.55).toFixed(2)})`
        : `rgba(255, 244, 200, ${(0.45 + m.glow * 0.55).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(s * 0.72, -s * 0.08, s * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Thorax
    ctx.fillStyle = "#2b241d";
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.16, s * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function draw(t) {
    // Deep velvet glasshouse night backdrop with soft motion trail
    ctx.fillStyle = "rgba(6, 8, 13, 0.34)";
    ctx.fillRect(0, 0, W, H);

    // Subtle botanical glasshouse mullions in deep background
    ctx.strokeStyle = "rgba(130, 165, 190, 0.035)";
    ctx.lineWidth = 1;
    const stepX = Math.max(110, W / 8);
    for (let x = stepX; x < W; x += stepX) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }

    // Lantern ambient glow
    const b = lantern.brightness + lantern.flash * 1.4;
    const rad = 220 * b + 65;
    const lg = ctx.createRadialGradient(lantern.x, lantern.y, 4, lantern.x, lantern.y, rad);
    lg.addColorStop(0, `rgba(255, 232, 178, ${Math.min(0.85, 0.42 * b).toFixed(2)})`);
    lg.addColorStop(0.32, `rgba(242, 172, 86, ${Math.min(0.45, 0.16 * b).toFixed(2)})`);
    lg.addColorStop(1, "rgba(242, 172, 86, 0)");
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lantern.x, lantern.y, rad, 0, Math.PI * 2);
    ctx.fill();

    // Pollen dust
    for (const d of dust) {
      const a = Math.max(0, d.life / d.maxLife);
      ctx.fillStyle = d.hue === "cyan"
        ? `rgba(130, 238, 230, ${(a * 0.72).toFixed(2)})`
        : `rgba(248, 206, 126, ${(a * 0.68).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Moths
    for (const m of moths) drawMoth(m);

    // Brass lantern core at cursor
    const coreR = 7 + lantern.brightness * 5 + Math.sin(t * 7) * 0.8;
    ctx.fillStyle = lantern.dimHeld ? "rgba(255, 168, 92, 0.45)" : "rgba(255, 246, 214, 0.96)";
    ctx.beginPath();
    ctx.arc(lantern.x, lantern.y, coreR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(246, 196, 120, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(lantern.x, lantern.y, 17, 0, Math.PI * 2);
    ctx.stroke();
  }

  let prev = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    step(dt, now / 1000);
    draw(now / 1000);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
