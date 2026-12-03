// audio.js — every sound is synthesised in code with WebAudio: no audio files.
// Engine hum (sawtooth through a low-pass, pitch follows speed), skid (looped
// noise through a band-pass, loud only while drifting), countdown beeps and the
// lap chime (short sine notes). Audio starts only after a user gesture.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let skidSource = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      ctx = new AudioContext();
    } catch {
      return false;
    }
    // Engine: a sawtooth whose pitch and loudness follow the car.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();

    // Skid: white noise looped through a band-pass.
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    skidSource = ctx.createBufferSource();
    skidSource.buffer = buffer;
    skidSource.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 900;
    skidFilter.Q.value = 0.8;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    skidSource.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(ctx.destination);
    skidSource.start();
    return true;
  }

  /** Short sine note. `when` is seconds from now. */
  function note(freq, when, dur, vol) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    const t = ctx.currentTime + when;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  return {
    ensure,
    /** Engine follows speed (0..1) and drift state; call every frame. */
    engine(speed01, drifting, racing) {
      if (!ctx) return;
      const target = muted || !racing ? 0 : 0.028 + speed01 * 0.05;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(52 + speed01 * 165 + (drifting ? 22 : 0), ctx.currentTime, 0.06);
      engineFilter.frequency.setTargetAtTime(380 + speed01 * 900, ctx.currentTime, 0.1);
      skidGain.gain.setTargetAtTime(muted || !drifting ? 0 : 0.06, ctx.currentTime, 0.05);
    },
    /** Countdown beep: low for 1-2-3, high for GO. */
    beep(final) {
      if (!ctx || muted) return;
      note(final ? 880 : 440, 0, final ? 0.5 : 0.18, 0.22);
    },
    /** Two-note chime when a lap is completed. */
    chime() {
      if (!ctx || muted) return;
      note(660, 0, 0.22, 0.2);
      note(990, 0.12, 0.35, 0.2);
    },
    /** Little fanfare for the finish. */
    fanfare() {
      if (!ctx || muted) return;
      note(523, 0, 0.2, 0.2);
      note(659, 0.15, 0.2, 0.2);
      note(784, 0.3, 0.45, 0.22);
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
  };
}
