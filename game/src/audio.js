// audio.js — synthesized harbour sounds, no audio files.
// WebAudio oscillators shaped into water, wood and bells. Every
// call is guarded: a browser without audio (or a headless shot)
// simply stays silent instead of throwing.

let ctx = null;

function ensure() {
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq, dur, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.05, delay = 0) {
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const amp = ac.createGain();
  amp.gain.value = gain;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.06, 'triangle', 0.04); },
  play() { noise(0.18, 0.06); tone(220, 0.22, 'sine', 0.07, 330); },
  flood() { noise(0.4, 0.08); tone(160, 0.4, 'sine', 0.06, 90); },
  drain() { noise(0.3, 0.05); tone(320, 0.3, 'sine', 0.05, 140); },
  clash() { noise(0.15, 0.1); tone(90, 0.25, 'square', 0.05, 60); },
  damage() { tone(140, 0.3, 'sawtooth', 0.06, 70); },
  bell() { tone(880, 0.5, 'sine', 0.06); tone(1318, 0.4, 'sine', 0.03, null, 0.05); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.07, null, i * 0.13)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.07, null, i * 0.16)); },
  coin() { tone(988, 0.09, 'square', 0.03); tone(1319, 0.16, 'square', 0.03, null, 0.08); },
};
