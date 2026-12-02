// Synthesised sound: engine hum, tyre skid, countdown beeps, finish fanfare.
// No audio assets — everything is an oscillator or filtered noise, made on
// the first user gesture (browsers block audio before one).

export function makeAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      // Engine: two detuned saws through a lowpass.
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const osc2 = ctx.createOscillator();
      osc2.type = 'square';
      osc2.frequency.value = 28;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 700;
      engineOsc.connect(lp);
      osc2.connect(lp);
      lp.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      osc2.start();
      // Skid: looped noise through a bandpass.
      const len = ctx.sampleRate;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900;
      bp.Q.value = 0.8;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      noise.connect(bp);
      bp.connect(skidGain);
      skidGain.connect(ctx.destination);
      noise.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function beep(freq, dur, when = 0, vol = 0.16) {
    if (!ctx || muted) return;
    try {
      const t = ctx.currentTime + when;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch { /* audio is decoration, never fatal */ }
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    setMuted(m) {
      muted = m;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
    },
    isMuted() {
      return muted;
    },
    // Called every frame with the player car's state.
    update(speed, maxSpeed, drifting, offTrack, racing) {
      if (!ctx || muted) return;
      try {
        const t = ctx.currentTime;
        const load = racing ? 0.05 + 0.05 * (speed / maxSpeed) : 0;
        engineGain.gain.setTargetAtTime(load, t, 0.08);
        engineOsc.frequency.setTargetAtTime(52 + (speed / maxSpeed) * 165, t, 0.06);
        skidGain.gain.setTargetAtTime(drifting || offTrack ? 0.05 : 0, t, 0.05);
      } catch { /* ignore */ }
    },
    count(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.18, 0, 0.2);
    },
    fanfare() {
      [523, 659, 784, 1046].forEach((f, i) => beep(f, 0.28, i * 0.13, 0.18));
    },
    bump() {
      beep(140, 0.1, 0, 0.12);
    },
  };
}
