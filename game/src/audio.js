// Synthesised sound, no audio files: a sawtooth engine whose pitch follows the
// player's speed, a filtered-noise skid, countdown beeps and a finish fanfare.
// The AudioContext is created only after the first user gesture, as browsers require.

export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let skidSrc = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 60;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engine.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engine.start();
      // Skid: looped white noise through a bandpass.
      const len = ctx.sampleRate * 1;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      skidSrc = ctx.createBufferSource();
      skidSrc.buffer = buffer;
      skidSrc.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 900;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSrc.connect(band);
      band.connect(skidGain);
      skidGain.connect(ctx.destination);
      skidSrc.start();
    } catch {
      ctx = null;
    }
  }

  function beep(freq, when, dur, vol) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, ctx.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + dur + 0.02);
  }

  return {
    unlock() {
      ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    },
    setMuted(value) {
      muted = value;
      if (engineGain) engineGain.gain.value = 0;
    },
    isMuted() {
      return muted;
    },
    /** Call every frame with the player's speed (px/s) and skid amount 0..1. */
    update(speed, skid, racing) {
      if (!ctx || muted) return;
      const target = racing ? 0.045 + Math.min(0.05, Math.abs(speed) / 9000) : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engine.frequency.setTargetAtTime(55 + Math.abs(speed) * 0.22, ctx.currentTime, 0.08);
      skidGain.gain.setTargetAtTime(skid > 0.35 ? (skid - 0.35) * 0.12 : 0, ctx.currentTime, 0.05);
    },
    countdown(final) {
      beep(final ? 880 : 440, 0, final ? 0.5 : 0.18, 0.25);
    },
    lap() {
      beep(660, 0, 0.12, 0.2);
      beep(880, 0.12, 0.18, 0.2);
    },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.14, 0.3, 0.22));
    },
  };
}
