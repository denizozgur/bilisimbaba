// Optional sounds, synthesised. Off until the player turns them on.
let ctx = null, on = false;
const now = () => ctx.currentTime;

function env(node, t, a, peak, d) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  node.connect(g).connect(ctx.destination);
}
function tone(type, freq, t, a, peak, d) {
  const o = ctx.createOscillator();
  o.type = type; o.frequency.value = freq;
  env(o, t, a, peak, d);
  o.start(t); o.stop(t + a + d + 0.05);
  return o;
}
function thud(t, freq, peak) {
  const o = tone("sine", freq, t, 0.004, peak, 0.18);
  o.frequency.exponentialRampToValueAtTime(freq * 0.45, t + 0.16);
}

export const sound = {
  get on() { return on; },
  toggle(v) {
    const AC = window.AudioContext || window.webkitAudioContext;
    on = v && !!AC;
    if (on) { ctx ||= new AC(); ctx.resume(); }
    return on;
  },
  creak(opening) {
    if (!on) return;
    // stick-slip: a saw whose pitch wanders through a narrow band
    const t = now(), o = ctx.createOscillator(), b = ctx.createBiquadFilter();
    o.type = "sawtooth"; b.type = "bandpass"; b.Q.value = 9;
    let f = opening ? 62 : 88;
    for (let i = 0; i < 14; i++) {
      f *= opening ? 1.03 : 0.965;
      o.frequency.setValueAtTime(f * (0.85 + Math.random() * 0.3), t + i * 0.055);
      b.frequency.setValueAtTime(700 + Math.random() * 700, t + i * 0.055);
    }
    o.connect(b); env(b, t, 0.08, 0.16, 0.7);
    o.start(t); o.stop(t + 0.9);
  },
  knock() { if (on) for (const d of [0, 0.17, 0.42]) thud(now() + d, 170, 0.5); },
  slam() { if (on) thud(now() + 0.15, 95, 0.9); },
  tick() { if (on) tone("square", 1500, now(), 0.002, 0.02, 0.03); },
  send() { if (on) { tone("sine", 660, now(), 0.01, 0.06, 0.12); tone("sine", 990, now() + 0.07, 0.01, 0.05, 0.14); } },
  chime() {
    if (!on) return;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      tone("sine", f, now() + i * 0.13, 0.006, 0.14, 1.6);
      tone("sine", f * 2.76, now() + i * 0.13, 0.004, 0.035, 0.7);
    });
  },
};
