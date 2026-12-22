// The scene: door, light, Noel Baba's face and hands, fairy lights.
// Everything eases towards a target; one requestAnimationFrame loop drives it.
import * as art from "./art.js";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Faces. Angles in degrees, positive = inner end of the brow down.
// up/low: upper and lower eyelid (0 open, 1 shut). hx/hy: hands.
const REST = { aL: 0, aR: 0, yL: 0, yR: 0, upL: 0.18, upR: 0.18, low: 0.05, px: 0, py: 0, smile: 0, open: 0, lift: 0, cheek: 0.55, flush: 0, tilt: 0, headY: 0, hx: 74, hy: 262, note: 0, gift: 0, raise: 0 };
const FACES = {
  stern: { aL: 17, aR: 17, yL: 5, yR: 5, upL: 0.3, upR: 0.3, smile: -0.45, cheek: 0.4 },
  suspicious: { aL: -10, aR: 20, yL: -13, yR: 8, upL: 0.14, upR: 0.5, low: 0.2, px: 0.35, smile: -0.2, tilt: -6 },
  softening: { aL: -9, aR: -9, yL: -5, yR: -5, upL: 0.14, upR: 0.14, low: 0.2, smile: 0.5, lift: 5, cheek: 0.85, tilt: 4 },
  angry: { aL: 30, aR: 30, yL: 11, yR: 11, upL: 0.32, upR: 0.32, low: 0.24, smile: -1, open: 0.25, lift: -5, cheek: 1, flush: 0.34, headY: 5, hx: 118, hy: 214 },
  happy: { aL: -13, aR: -13, yL: -15, yR: -15, upL: 0, upR: 0, low: 0.52, smile: 1, open: 0.55, lift: 11, cheek: 1, headY: -4 },
  sad: { aL: -28, aR: -28, yL: 1, yR: 1, upL: 0.36, upR: 0.36, py: 0.45, smile: -0.85, lift: -8, cheek: 0.25, tilt: 7, headY: 7 },
  cheer: { aL: -13, aR: -13, yL: -15, yR: -15, upL: 0, upR: 0, low: 0.5, smile: 1, open: 0.5, lift: 11, cheek: 1, headY: -4, hx: 172, hy: 20, raise: 1 },
  reading: { aL: 6, aR: -8, yL: 0, yR: -9, upL: 0.36, upR: 0.3, py: 0.85, smile: -0.1, headY: 4, hx: 66, hy: 196, note: 1 },
};
const FACE_SPEED = { note: 7, gift: 5, hx: 7, hy: 7 };

export function createScene(root, sound) {
  const $ = (s) => root.querySelector(s);
  $("#land-cold").innerHTML = art.landCold();
  $("#land-warm").innerHTML = art.landWarm();
  $("#ground").innerHTML = art.ground();
  $("#behind").innerHTML = art.room() + art.noel();
  $("#leaf").innerHTML = art.leaf();
  $("#house").innerHTML = art.houseFront();
  $("#front").innerHTML = art.spill() + art.front();

  const ids = ["noel", "n-head", "n-body", "n-beard", "n-mouth", "n-tongue", "n-flush", "n-stacheL", "n-stacheR", "browL", "browR",
    "eyeL-ball", "eyeR-ball", "eyeL-lid", "eyeR-lid", "eyeL-low", "eyeR-low", "n-note", "n-gift", "armL", "armR", "handL", "handR",
    "grip", "chain", "chain-pin", "spill"];
  const el = Object.fromEntries(ids.map((id) => [id, $(`#${id}`)]));
  const cheeks = root.querySelectorAll(".cheek"), links = root.querySelectorAll(".link");
  const warmth = root.querySelectorAll(".warmth"), ticks = root.querySelectorAll(".tick"), rims = root.querySelectorAll(".leaf-rim");
  const leaf = $("#leaf"), doorway = $("#doorway"), halo = $("#halo"), dark = $("#dark");
  const lamps = root.querySelectorAll(".lamp, .lamp-glow");
  const wash = document.querySelector("#wash");

  const s = { mood: "stern", trust: 10, reading: false, forced: null, talkUntil: 0, look: { x: 0, y: 0 }, lit: 1, urgent: false, gift: false, podium: false, dirty: true };
  const face = { ...REST, ...FACES.stern };
  let gap = 0, gapV = 0, grip = 0, shake = 0, blinkAt = 1500, blink = 0, last = 0, raf = 0, lastGap = -1, creakAt = 0;

  const gapTarget = () => s.forced ?? clamp(0.12 + 0.0072 * s.trust, 0, 0.86);

  // Angle that leaves exactly this share of the doorway open, seen in perspective.
  const P = 1150;
  function angleFor(g) {
    const edge = 370 * (1 - g);
    let lo = 0, hi = 118;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2, a = (mid * Math.PI) / 180;
      const x = 185 + (370 * Math.cos(a) - 185) * (P / (P + 370 * Math.sin(a)));
      if (x > edge) lo = mid; else hi = mid;
    }
    return lo;
  }

  function drawDoor(now, dt) {
    const g = clamp(gap, 0, 0.93), edge = 215 + 370 * (1 - g);
    leaf.style.transform = `rotateY(${angleFor(g).toFixed(2)}deg)`;
    const light = s.lit * smooth(0, 0.8, g);
    // floor light fans out towards the viewer
    const y0 = 882, y1 = 1130, fan = (x, k) => x + (x - 400) * k;
    el.spill.setAttribute("d", g < 0.01 ? "" : `M${edge} ${y0}H585L${fan(585, 1.25) + 60} ${y1}H${fan(edge, 0.9) - 30}Z`);
    el.spill.style.opacity = s.lit * (0.45 + 0.55 * light);
    halo.style.opacity = light;
    wash.style.opacity = light * 0.9;
    for (const x of rims) x.style.opacity = s.lit * clamp(g * 4);
    warmth.forEach((w, i) => w.setAttribute("opacity", (s.lit * smooth(0.24 + i * 0.13, 0.46 + i * 0.13, g)).toFixed(2)));
    // chain
    const chained = clamp((0.3 - g) / 0.05) * clamp(g * 30);
    el.chain.style.opacity = chained;
    if (chained > 0) {
      const x0 = edge - 26, y = 352, sag = 16 + 190 * Math.max(0, 0.26 - g), d = `M${x0} ${y}Q${(x0 + 603) / 2} ${y + sag * 1.6} 603 ${y}`;
      links.forEach((p) => p.setAttribute("d", d));
      el["chain-pin"].setAttribute("cx", x0);
      el["chain-pin"].setAttribute("cy", y);
    }
    // his mitten on the edge of the door
    const gripping = s.reading || s.gift ? 0 : clamp(g * 14) * clamp((0.66 - g) / 0.1);
    grip = lerp(grip, gripping, reduced.matches ? 1 : 1 - Math.exp(-dt * 12));
    el.grip.style.opacity = grip > 0.02 ? 1 : 0;
    el.grip.setAttribute("transform", `translate(${(edge + 2 + (1 - grip) * 40).toFixed(1)} ${(598 + Math.sin(now / 900) * 2).toFixed(1)}) scale(${(0.6 + 0.4 * grip).toFixed(2)})`);
  }

  function drawFace(now, dt) {
    const still = reduced.matches;
    const want = { ...REST, ...FACES[s.podium ? "cheer" : s.reading ? "reading" : s.mood] };
    if (s.gift && !s.podium) Object.assign(want, { gift: 1, hx: 70, hy: 226 });
    const talking = now < s.talkUntil;
    if (talking) want.open = still ? 0.35 : 0.25 + 0.55 * Math.abs(Math.sin(now / 74) * Math.sin(now / 131 + 1));
    if (s.reading) want.px = still ? 0 : Math.sin(now / 330) * 0.6;
    else { want.px = clamp(want.px + s.look.x * 0.75, -1, 1); want.py = clamp(want.py + s.look.y * 0.7, -1, 1); }
    for (const k in face) {
      const speed = talking && k === "open" ? 30 : FACE_SPEED[k] ?? 9;
      face[k] += (want[k] - face[k]) * (still ? 1 : 1 - Math.exp(-dt * speed));
    }
    if (now > blinkAt) { blink = 1; blinkAt = now + 2200 + Math.random() * 3600; }
    blink = Math.max(0, blink - dt * 7);
    const shut = still ? 0 : Math.sin(blink * Math.PI);
    const f = face, breathe = still ? 0 : Math.sin(now / 1100);

    const g = clamp(gap, 0, 0.93);
    const nx = s.podium ? 402 : lerp(526, 402, smooth(0.1, 0.82, g)), rattle = still ? 0 : Math.sin(now / 28) * f.flush * 3;
    el.noel.setAttribute("transform", `translate(${nx + rattle} 432)`);
    const nod = talking && !still ? Math.sin(now / 170) * 1.6 : 0;
    el["n-head"].setAttribute("transform", `translate(0 ${f.headY + breathe * 1.6 + nod}) rotate(${f.tilt + (1 - g) * -3} 0 120)`);
    el["n-body"].setAttribute("transform", `translate(0 ${breathe}) scale(${1 + breathe * 0.004} 1)`);
    for (const [side, sign] of [["L", -1], ["R", 1]]) {
      const a = f[`a${side}`], y = f[`y${side}`], up = Math.max(f[`up${side}`], shut);
      el[`brow${side}`].setAttribute("transform", `translate(${sign * 37} ${-31 + y - nod}) rotate(${-sign * a})`);
      el[`eye${side}-ball`].setAttribute("transform", `translate(${f.px * 7} ${f.py * 6.5 + 1})`);
      el[`eye${side}-lid`].setAttribute("transform", `translate(0 ${-24 + up * 42}) rotate(${-sign * a * 0.45})`);
      el[`eye${side}-low`].setAttribute("transform", `translate(0 ${23 - f.low * 32})`);
      el[`n-stache${side}`].setAttribute("transform", `translate(0 ${-f.open * 3}) rotate(${-sign * (f.lift + f.open * 3)} 0 58)`);
      // arms: shoulder to mitten with a loose elbow
      const hx = sign * f.hx, hy = f.hy + breathe * 1.5, sx = sign * 104, sy = 158;
      el[`arm${side}`].setAttribute("d", `M${sx} ${sy}Q${sign * Math.max(150, f.hx + 48)} ${(sy + hy) / 2 + 40} ${hx + sign * 14} ${hy - 6}`);
      el[`hand${side}`].setAttribute("transform", `translate(${hx} ${hy}) rotate(${sign * (62 - f.note * 40 - f.gift * 20 + f.raise * 138)})`);
      // he has two hands: while one holds the door, it isn't also on his belly
      if (side === "L") el.armL.style.opacity = el.handL.style.opacity = s.podium ? 1 : 1 - clamp(grip * 1.5);
    }
    const w = 21 + f.open * 6 + Math.abs(f.smile) * 5, c = f.smile * 9, o = 2.5 + f.open * 24, my = 92;
    el["n-mouth"].setAttribute("d", `M${-w} ${my - c}Q0 ${my + c * 0.7} ${w} ${my - c}Q${w * 0.8} ${my + o + c * 0.6} 0 ${my + o + c * 0.9}Q${-w * 0.8} ${my + o + c * 0.6} ${-w} ${my - c}Z`);
    el["n-tongue"].setAttribute("d", f.open > 0.14 ? `M${-w * 0.5} ${my + o * 0.72 + c * 0.7}Q0 ${my + o * 0.35 + c * 0.7} ${w * 0.5} ${my + o * 0.72 + c * 0.7}Q0 ${my + o * 1.15 + c * 0.9} ${-w * 0.5} ${my + o * 0.72 + c * 0.7}Z` : "");
    el["n-beard"].setAttribute("transform", `translate(0 ${f.open * 5}) scale(1 ${1 + f.open * 0.012})`);
    el["n-flush"].setAttribute("opacity", f.flush.toFixed(2));
    cheeks.forEach((x) => x.setAttribute("opacity", f.cheek.toFixed(2)));
    el["n-note"].setAttribute("transform", `translate(0 ${lerp(330, 206, f.note)}) rotate(-3)`);
    el["n-note"].setAttribute("opacity", clamp(f.note * 3 - 0.4).toFixed(2));
    el["n-gift"].setAttribute("transform", `translate(0 ${lerp(360, 226, f.gift)})`);
    el["n-gift"].setAttribute("opacity", clamp(f.gift * 3 - 0.4).toFixed(2));
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - last < 15) return;
    const dt = Math.min(1.5, (now - last) / 1000 || 0.016);
    last = now;
    const target = gapTarget();
    if (reduced.matches) { gap = target; gapV = 0; }
    else {
      // heavy door on a spring: overshoots a little, settles slowly
      const shutting = s.forced === 0, bursting = s.forced > 0.9;
      const k = shutting ? 90 : bursting ? 60 : 26, c = shutting ? 15 : bursting ? 9 : 7.2;
      // small fixed steps, so a laptop dropping frames still sees the door arrive on time
      for (let left = dt; left > 0; left -= 1 / 60) {
        const h = Math.min(left, 1 / 60);
        gapV += ((target - gap) * k - gapV * c) * h;
        gap += gapV * h;
        if (gap < 0) { if (gapV < -0.3) shake = 1; gap = 0; gapV *= -0.15; }
      }
      if (Math.abs(gapV) > 0.03 && now > creakAt) { sound.creak(gapV > 0); creakAt = now + 900; }
    }
    if (shake > 0.01) { shake *= 0.86; doorway.style.translate = reduced.matches ? "" : `${Math.sin(now / 16) * shake * 5}px 0`; }
    else if (shake) { shake = 0; doorway.style.translate = ""; }
    if (Math.abs(gap - lastGap) > 0.0004 || grip > 0.02 || s.dirty) { drawDoor(now, dt); lastGap = gap; s.dirty = false; }
    drawFace(now, dt);
    if (s.urgent && !reduced.matches) lamps.forEach((l) => (l.style.opacity = 0.35 + 0.65 * Math.abs(Math.sin(now / 90) * Math.sin(now / 370))));
  }

  document.addEventListener("visibilitychange", () => {
    cancelAnimationFrame(raf);
    if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); }
  });
  raf = requestAnimationFrame(frame);

  const lightsBox = $("#lights");
  let bulbs = [];
  return {
    reduced,
    setTrust(t) { s.trust = t; ticks.forEach((x, i) => x.classList.toggle("on", t >= (i + 1) * 10)); s.dirty = true; },
    setMood(m) { s.mood = FACES[m] ? m : "stern"; },
    setReading(on) { s.reading = on; s.dirty = true; },
    talk() { s.talkUntil = performance.now() + 260; },
    hush() { s.talkUntil = 0; },
    force(g) { s.forced = g; s.dirty = true; },
    setLit(on) { s.lit = on ? 1 : 0; dark.style.opacity = on ? 0 : 1; root.classList.toggle("unlit", !on); s.dirty = true; },
    setGift(on) { s.gift = on; s.dirty = true; },
    setPodium(on) { s.podium = on; root.classList.toggle("podium-on", on); s.dirty = true; },
    setInside(on) { root.classList.toggle("inside", on); },
    setUrgent(on) { s.urgent = on; if (!on) lamps.forEach((l) => (l.style.opacity = "")); },
    setSign(text) { $(".sign").classList.toggle("on", !!text); $(".sign-text").textContent = text || ""; },
    knock() { shake = 1; },
    look(x, y) {
      const r = doorway.getBoundingClientRect(), d = Math.max(innerWidth, 700) * 0.4;
      s.look.x = clamp((x - (r.left + r.width * 0.7)) / d, -1, 1);
      s.look.y = clamp((y - (r.top + r.height * 0.3)) / d, -1, 1);
    },
    setTurns(total, left) {
      if (bulbs.length !== total) { lightsBox.innerHTML = art.lights(total); bulbs = [...lightsBox.querySelectorAll(".bulb")]; }
      bulbs.forEach((b, i) => b.classList.toggle("off", i >= left));
    },
    // Where a note should fly to, in page pixels.
    gapPoint() { const r = doorway.getBoundingClientRect(); return { x: r.right - (r.width * Math.max(gap, 0.12)) / 2, y: r.top + r.height * 0.58 }; },
    lightArea() { const r = doorway.getBoundingClientRect(); return { x: r.left + r.width * (1 - gap * 0.5), y: r.top + r.height * 0.5, r: r.height * (0.25 + gap) * s.lit }; },
  };
}
