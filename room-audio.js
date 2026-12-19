// Synthesized 90s–00s bedroom soundscape (switches, blinds, TV pop, lo-fi boombox).
// Zero external audio files; uses Web Audio API on first user gesture.

export function createRoomAudio() {
  let ctx = null;
  let noiseBuf = null;
  let enabled = true;

  // Boombox lo-fi cassette loop state
  let tapePlaying = false;
  let tapeTimer = null;
  let tapeGain = null;
  let hissSrc = null;
  let stepIdx = 0;

  // Shelf plasma globe buzz state
  let plasmaGain = null;
  let plasmaTone = null;
  let plasmaBuzzInit = false;

  // Warm nostalgic late-90s maj7 / min9 chord progression (Hz)
  const CHORDS = [
    [220.0, 261.63, 329.63, 392.0, 493.88], // Am9
    [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
    [196.0, 246.94, 293.66, 349.23, 440.0], // G9sus
    [164.81, 196.0, 246.94, 293.66, 392.0]  // Em7
  ];

  function ensure() {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    const len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return true;
  }

  function click(pitch = 950, vol = 0.14, dur = 0.032) {
    if (!enabled || !ensure()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.25, now + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.005);
  }

  function burst(freq = 1800, q = 1.2, vol = 0.08, dur = 0.11) {
    if (!enabled || !ensure()) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = freq;
    bp.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    src.connect(bp).connect(g).connect(ctx.destination);
    src.start(now, Math.random() * 1.4, dur + 0.02);
  }

  function playChord() {
    if (!tapePlaying || !ctx || !tapeGain) return;
    const now = ctx.currentTime;
    const notes = CHORDS[stepIdx % CHORDS.length];
    stepIdx++;

    // Warm Rhodes-like detuned electric piano pad through a lowpass filter
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(1350, now);
    lp.frequency.exponentialRampToValueAtTime(520, now + 2.3);
    lp.connect(tapeGain);

    notes.forEach((hz, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? "triangle" : "sine";
      // Subtle cassette wow/flutter detune
      osc.frequency.setValueAtTime(hz * (1 + (Math.random() - 0.5) * 0.006), now);
      const ng = ctx.createGain();
      const delay = i * 0.028;
      ng.gain.setValueAtTime(0.0001, now + delay);
      ng.gain.linearRampToValueAtTime(i === 0 ? 0.11 : 0.065, now + delay + 0.06);
      ng.gain.exponentialRampToValueAtTime(0.0008, now + 2.5);
      osc.connect(ng).connect(lp);
      osc.start(now + delay);
      osc.stop(now + 2.55);
    });
  }

  function startTape() {
    if (!ensure()) return;
    if (tapePlaying) return;
    tapePlaying = true;
    click(620, 0.16, 0.045);

    tapeGain = ctx.createGain();
    tapeGain.gain.value = enabled ? 0.36 : 0;
    tapeGain.connect(ctx.destination);

    // Cassette tape hiss
    hissSrc = ctx.createBufferSource();
    hissSrc.buffer = noiseBuf;
    hissSrc.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = "bandpass";
    hp.frequency.value = 3400;
    hp.Q.value = 0.7;
    const hg = ctx.createGain();
    hg.gain.value = 0.022;
    hissSrc.connect(hp).connect(hg).connect(tapeGain);
    hissSrc.start();

    playChord();
    tapeTimer = setInterval(playChord, 2600);
  }

  function stopTape() {
    if (!tapePlaying) return;
    tapePlaying = false;
    click(420, 0.14, 0.04);
    clearInterval(tapeTimer);
    tapeTimer = null;
    try { hissSrc?.stop(); } catch {}
    hissSrc = null;
    if (tapeGain && ctx) {
      tapeGain.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
    }
  }

  function toggleTape() {
    if (tapePlaying) stopTape();
    else startTape();
    return tapePlaying;
  }

  function setPlasmaTouch(strength) {
    if (!enabled || strength <= 0.01) {
      if (plasmaGain && ctx) plasmaGain.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
      return;
    }
    if (!ensure()) return;
    if (!plasmaBuzzInit) {
      plasmaBuzzInit = true;
      const saw = ctx.createOscillator();
      saw.type = "sawtooth";
      saw.frequency.value = 120;
      const hum = ctx.createOscillator();
      hum.type = "sine";
      hum.frequency.value = 60;
      plasmaTone = ctx.createBiquadFilter();
      plasmaTone.type = "bandpass";
      plasmaTone.frequency.value = 920;
      plasmaTone.Q.value = 0.85;
      plasmaGain = ctx.createGain();
      plasmaGain.gain.value = 0;
      const humG = ctx.createGain();
      humG.gain.value = 0.5;
      saw.connect(plasmaTone).connect(plasmaGain).connect(ctx.destination);
      hum.connect(humG).connect(plasmaGain);
      saw.start();
      hum.start();
    }
    if (ctx.state !== "running") return;
    const now = ctx.currentTime;
    plasmaGain.gain.setTargetAtTime(Math.min(0.16, strength * 0.14), now, 0.05);
    plasmaTone.frequency.setTargetAtTime(780 + strength * 580, now, 0.06);
  }

  function setEnabled(on) {
    enabled = on;
    if (tapeGain && ctx) {
      tapeGain.gain.setTargetAtTime(on && tapePlaying ? 0.36 : 0, ctx.currentTime, 0.06);
    }
    if (!on && plasmaGain && ctx) {
      plasmaGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    }
  }

  return {
    switchClick: () => click(1150, 0.13, 0.025),
    blindsRattle: () => { burst(2400, 1.4, 0.07, 0.14); click(780, 0.08, 0.03); },
    tvPop: () => { click(340, 0.14, 0.04); burst(3600, 0.9, 0.08, 0.12); },
    chairSit: () => burst(420, 1.5, 0.06, 0.16),
    plasmaTick: () => burst(3100, 1.8, 0.065, 0.035),
    setPlasmaTouch,
    toggleTape,
    isTapePlaying: () => tapePlaying,
    setEnabled
  };
}
