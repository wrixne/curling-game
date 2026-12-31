// Synthesised rink sound, no audio files: the low rumble of granite on
// pebbled ice, the clack of a take-out, brush swish while sweeping, and a
// soft chime when an end is scored. Everything is WebAudio oscillators and
// filtered noise, started on the first user gesture.

export function createSoundBank() {
  let ctx = null;
  let master = null;
  let rumble = null;
  let swish = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return true;
  }

  function noiseBuffer(seconds) {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function loopedNoise(filterType, frequency, q) {
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer(2);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(master);
    source.start();
    return { source, filter, gain };
  }

  return {
    unlock() {
      ensure();
    },
    setMuted(muted) {
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    /** Stone rumble, pitched and loud with speed; call every frame. */
    slide(speed) {
      if (!ensure()) return;
      if (!rumble) rumble = loopedNoise('lowpass', 220, 0.6);
      const level = Math.min(0.34, speed * 0.055);
      rumble.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.08);
      rumble.filter.frequency.setTargetAtTime(140 + speed * 55, ctx.currentTime, 0.08);
    },
    stopSlide() {
      if (rumble && ctx) rumble.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
      if (swish && ctx) swish.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
    },
    /** Brush swish while sweeping; intensity 0..1. */
    sweep(intensity) {
      if (!ensure()) return;
      if (!swish) swish = loopedNoise('bandpass', 2600, 0.8);
      swish.gain.gain.setTargetAtTime(intensity * 0.12, ctx.currentTime, 0.05);
      swish.filter.frequency.setTargetAtTime(2000 + intensity * 1400, ctx.currentTime, 0.05);
    },
    /** Granite on granite. Strength 0..1 from the collision impulse. */
    clack(strength) {
      if (!ensure() || strength < 0.04) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1900 + strength * 900, t);
      osc.frequency.exponentialRampToValueAtTime(620, t + 0.09);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.05 + strength * 0.3, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + 0.18);
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer(0.06);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 3200;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(strength * 0.16, t);
      nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      noise.connect(hp).connect(nGain).connect(master);
      noise.start(t);
    },
    release() {
      if (!ensure()) return;
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, t);
      osc.frequency.exponentialRampToValueAtTime(180, t + 0.14);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + 0.18);
    },
    score(good) {
      if (!ensure()) return;
      const notes = good ? [523.25, 659.25, 783.99] : [392, 329.63];
      notes.forEach((freq, i) => {
        const t = ctx.currentTime + i * 0.13;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.14, t + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        osc.connect(gain).connect(master);
        osc.start(t);
        osc.stop(t + 0.55);
      });
    },
  };
}
