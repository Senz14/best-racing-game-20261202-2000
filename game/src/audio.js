// Synthesised sound, no audio files: a tiny WebAudio kit — an engine hum whose pitch
// follows the speed, countdown beeps, a lap chime, a boost whoosh and a finish fanfare.
// Everything waits for the first user gesture, as browsers require.

import { createRandom } from './random.js';

export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let enabled = true;
  // Seeded noise so the boost whoosh is identical every run.
  const rng = createRandom(20261202);

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      return true;
    } catch {
      return false;
    }
  }

  function unlock() {
    if (ensure() && context.state === 'suspended') context.resume();
  }

  function beep(freq, seconds, type, volume, when = 0) {
    if (!enabled || !ensure()) return;
    const start = context.currentTime + when;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume || 0.16, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  return {
    unlock,
    setEnabled(value) {
      enabled = value;
      if (engineGain) engineGain.gain.value = 0;
    },
    /** The engine hum, called every frame with speed 0..1. */
    engine(ratio, racing) {
      if (!enabled || !context || !engineGain) return;
      const target = racing ? 0.028 + ratio * 0.05 : 0;
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(52 + ratio * 150, context.currentTime, 0.1);
    },
    count(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.22, 'square', 0.12);
    },
    lap() {
      beep(660, 0.16, 'sine', 0.16);
      beep(990, 0.28, 'sine', 0.16, 0.12);
    },
    boost() {
      if (!enabled || !ensure()) return;
      const start = context.currentTime;
      const noise = context.createBufferSource();
      const buffer = context.createBuffer(1, context.sampleRate * 0.5, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = rng.range(-1, 1) * (1 - i / data.length);
      noise.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1400;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.12, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.5);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(context.destination);
      noise.start(start);
    },
    bump() {
      beep(140, 0.12, 'triangle', 0.18);
    },
    finish(win) {
      const notes = win ? [523, 659, 784, 1047] : [392, 494, 587];
      notes.forEach((freq, i) => beep(freq, 0.35, 'triangle', 0.16, i * 0.16));
    },
  };
}
