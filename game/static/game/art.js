// All artwork, as SVG strings built from constants (never from server or player text).
// One coordinate system for the whole scene: 1000 units tall, the doorway spans
// x 215..585, y 235..880. Colours come from theme.css through CSS variables.

const f = (n) => Math.round(n * 10) / 10;
const css = (o) => ` style="${Object.entries(o).map(([k, v]) => `${k}:${v}`).join(";")}"`;
const fill = (c, more = {}) => css({ fill: `var(--${c})`, ...more });
const stop = (o, c, a = 1) => `<stop offset="${o}" style="stop-color:var(--${c});stop-opacity:${a}"/>`;

function rng(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

export const DOOR = { x: 215, y: 235, w: 370, h: 645, cut: 46 };
const DOORWAY = "M215 880V281L261 235H539L585 281V880Z";

/* ---------- circuit traces ---------- */

function traces(seed, count, box, dir = 1) {
  const r = rng(seed);
  let d = "", pads = "";
  for (let i = 0; i < count; i++) {
    let x = box.x + r() * box.w, y = box.y + (i / count) * box.h;
    d += `M${f(x)} ${f(y)}`;
    pads += `<circle cx="${f(x)}" cy="${f(y)}" r="4"/>`;
    for (let k = 0; k < 3; k++) {
      const run = 40 + r() * 130, jog = (r() > 0.5 ? 1 : -1) * (14 + r() * 46);
      d += `h${f(run * dir)}l${f(Math.abs(jog) * dir)} ${f(jog)}`;
    }
    d += `h${f(300 * dir)}`;
  }
  return `<g class="traces"><path d="${d}"/>${pads}</g>`;
}

/* ---------- fir trees: a circuit when cold, a real tree when warm ---------- */

function firCold(x, y, h) {
  const levels = 6, w = h * 0.36;
  let d = `M0 0V${f(-h)}`, leds = "";
  for (let i = 0; i < levels; i++) {
    const t = i / levels, by = -h * 0.12 - t * h * 0.74, len = w * (1 - t * 0.86);
    for (const s of [-1, 1]) {
      const run = len * 0.55, drop = len * 0.45;
      d += `M0 ${f(by - drop)}l${f(s * drop)} ${f(drop)}h${f(s * run)}`;
      leds += `<circle cx="${f(s * (run + drop))}" cy="${f(by)}" r="${f(h * 0.013 + 1.4)}"/>`;
      if (i < 4) d += `M${f(s * (drop + run * 0.4))} ${f(by)}l${f(s * run * 0.28)} ${f(h * 0.045)}`;
    }
  }
  return `<g class="fir-cold" transform="translate(${x} ${y})"><path d="${d}"/>${leds}
    <path class="hot" d="M0 ${f(-h - 14)}v28M-12 ${f(-h - 7)}l24 14M-12 ${f(-h + 7)}l24-14"/></g>`;
}

function firWarm(x, y, h, seed) {
  const r = rng(seed), w = h * 0.4;
  const colours = ["gold", "red", "cyan", "glow"];
  let out = `<rect x="${f(-h * 0.03)}" y="${f(-h * 0.1)}" width="${f(h * 0.06)}" height="${f(h * 0.1)}" fill="#5b3420"/>`;
  let balls = "";
  for (let i = 0; i < 4; i++) {
    const base = -h * 0.08 - i * h * 0.2, top = base - h * 0.36, half = w * (1 - i * 0.22);
    // scalloped lower edge
    let edge = "", n = 6;
    for (let k = 0; k < n; k++) {
      const x1 = half - ((k + 1) * 2 * half) / n, xm = half - ((k + 0.5) * 2 * half) / n;
      edge += `Q${f(xm)} ${f(base + h * 0.05)} ${f(x1)} ${f(base + (k % 2 ? 0 : -h * 0.012))}`;
    }
    out += `<path d="M0 ${f(top)}Q${f(half * 0.35)} ${f(base - h * 0.12)} ${f(half)} ${f(base)}${edge}Q${f(-half * 0.35)} ${f(base - h * 0.12)} 0 ${f(top)}Z"${fill(i % 2 ? "fir" : "fir-deep")}/>
      <path d="M0 ${f(top)}Q${f(half * 0.35)} ${f(base - h * 0.12)} ${f(half)} ${f(base)}Q${f(half * 0.5)} ${f(base - h * 0.03)} ${f(half * 0.3)} ${f(base - h * 0.1)}Q${f(half * 0.12)} ${f(base - h * 0.16)} 0 ${f(top)}Z"${fill("snow", { opacity: 0.85 })}/>`;
    for (let k = 0; k < 4 - (i >> 1); k++) {
      const bx = (r() * 1.5 - 0.85) * half, by = base - h * 0.01 - r() * h * 0.05;
      balls += `<circle cx="${f(bx)}" cy="${f(by)}" r="${f(h * 0.022)}"${fill(colours[(k + i) % 4])}/>`;
    }
  }
  const s = h * 0.06;
  return `<g transform="translate(${x} ${y})">${out}${balls}
    <path transform="translate(0 ${f(-h * 1.04)}) scale(${f(s) / 10})" d="M0-12L3.4-4 12-3.4 5.4 2.4 7.6 11 0 6.2-7.6 11-5.4 2.4-12-3.4-3.4-4Z"${fill("gold")}/></g>`;
}

/* ---------- presents ---------- */

function giftCold(x, y, w, h) {
  return `<g class="gift-cold" transform="translate(${x} ${y})"><path d="M0 0V${-h}H${w}V0ZM${-5} ${-h}v-14H${w + 5}v14ZM${w / 2} 0V${-h - 14}M${w / 2} ${-h - 14}c-26-26-40-6 0 0c26-26 40-6 0 0"/></g>`;
}
function giftWarm(x, y, w, h, box, ribbon) {
  const m = w / 2;
  return `<g transform="translate(${x} ${y})"><rect y="${-h}" width="${w}" height="${h}"${fill(box)}/><rect x="${w * 0.72}" y="${-h}" width="${w * 0.28}" height="${h}" fill="#000" opacity=".16"/>
    <rect x="-5" y="${-h - 14}" width="${w + 10}" height="16"${fill(box)}/><rect x="-5" y="${-h}" width="${w + 10}" height="4" fill="#000" opacity=".22"/>
    <rect x="${m - 7}" y="${-h - 14}" width="14" height="${h + 14}"${fill(ribbon)}/>
    <path d="M${m} ${-h - 14}c-34-34-52-6 0 0c34-34 52-6 0 0"${css({ fill: "none", stroke: `var(--${ribbon})`, "stroke-width": 8 })}/>
    <path d="M-5 ${-h - 14}q${w * 0.2}-12 ${w * 0.42}-5q${w * 0.3}-10 ${w * 0.62} 5z"${fill("snow")}/></g>`;
}

/* ---------- landscape: a cold layer and its coloured twin ---------- */

const TREES = [[-14, 906, 350, 5], [812, 908, 250, 9], [902, 928, 160, 14], [-190, 930, 420, 21], [1050, 920, 120, 33], [1200, 932, 150, 41], [1390, 926, 130, 52]];
const GIFTS = [[104, 926, 74, 58, "red", "gold"], [58, 948, 56, 44, "gold", "red"], [700, 944, 84, 62, "red", "glow"], [778, 958, 50, 40, "gold", "red"], [-96, 958, 78, 60, "cyan", "red"]];

export function landCold() {
  return `<svg class="layer" viewBox="0 0 1000 1000" aria-hidden="true">
  <defs>
    <linearGradient id="gSnowGround" x1="0" y1="0" x2="0" y2="1">${stop(0, "snow-dark")}${stop(0.16, "ground-3")}${stop(1, "ground")}</linearGradient>
    <linearGradient id="gHouse" x1="0" y1="0" x2="0" y2="1">${stop(0, "house")}${stop(1, "house-2")}</linearGradient>
    <linearGradient id="gRoofSnow" x1="0" y1="0" x2="0" y2="1">${stop(0, "snow")}${stop(0.55, "snow-shade")}${stop(1, "snow-dark")}</linearGradient>
    <linearGradient id="gLine" x1="0" y1="0" x2="1" y2="1">${stop(0, "cyan")}${stop(1, "blue")}</linearGradient>
  </defs>
  ${traces(7, 13, { x: 690, y: 300, w: 380, h: 560 })}${traces(29, 9, { x: 60, y: 260, w: 90, h: 560 }, -1)}
  <path d="M-3000 838Q-900 800-300 846T500 850T1200 836T2100 812T4000 840V1000H-3000Z"${fill("ground-2")}/>
  <path class="ridge" d="M-3000 838Q-900 800-300 846T500 850T1200 836T2100 812T4000 840"/>
  ${TREES.map((t) => firCold(...t)).join("")}
  </svg>`;
}

export function ground() {
  return `<svg class="layer" viewBox="0 0 1000 1000" aria-hidden="true">
  <path d="M-3000 905Q-1200 880-420 912Q-120 930 90 900Q240 884 400 892T760 902Q960 924 1180 906T1900 916T4000 900V2600H-3000Z" fill="url(#gSnowGround)"/>
  <path class="snowline" d="M-3000 905Q-1200 880-420 912Q-120 930 90 900Q240 884 400 892T760 902Q960 924 1180 906T1900 916T4000 900"/>
  ${GIFTS.map((g) => giftCold(...g)).join("")}</svg>`;
}

// Items sit in groups numbered by distance from the door: they gain colour in that order.
export function landWarm() {
  const items = [
    [GIFTS[0], GIFTS[2]], [TREES[0], TREES[1], GIFTS[1], GIFTS[3]], [TREES[2], TREES[3], GIFTS[4]], [TREES[4], TREES[5], TREES[6]],
  ];
  return `<svg class="layer" viewBox="0 0 1000 1000" aria-hidden="true">${items
    .map((set) => `<g class="warmth" opacity="0">${set.sort((a, b) => a[1] - b[1]).map((t) => (t.length === 4 ? firWarm(...t) : giftWarm(...t))).join("")}</g>`)
    .join("")}</svg>`;
}

/* ---------- house front, with a hole where the doorway is ---------- */

const ROOF_L = [-6, 232], APEX = [400, 14], ROOF_R = [806, 232];

function icicles() {
  const r = rng(77);
  let d = "";
  for (let i = 0; i < 26; i++) {
    const t = (i + 0.3 + r() * 0.4) / 13, s = t < 1 ? 1 - t : t - 1;
    const x = t < 1 ? ROOF_L[0] + 14 + t * 380 : 412 + (t - 1) * 380;
    const y = APEX[1] + s * 218 + 38, l = 9 + r() * 25;
    d += `M${f(x - 4)} ${f(y - 6)}L${f(x)} ${f(y + l)}L${f(x + 4)} ${f(y - 6)}Z`;
  }
  return `<path d="${d}"${fill("snow-shade", { opacity: 0.8 })}/>`;
}

export function houseFront() {
  let ticks = "";
  for (let i = 0; i < 10; i++) ticks += `<rect class="tick" x="597" y="${f(846 - i * 57)}" width="7" height="40" rx="2"/>`;
  let studs = "";
  for (const x of [198, 602]) for (const y of [262]) studs += `<circle cx="${x}" cy="${y}" r="3.5"/>`;
  return `<svg class="layer" viewBox="0 0 1000 1000" aria-hidden="true">
  <path fill-rule="evenodd" fill="url(#gHouse)" d="M56 905V206L400 20L744 206V905ZM215 880V281L261 235H539L585 281V880Z"/>
  <g class="siding"><path d="M56 330H181M56 440H181M56 550H181M56 660H181M56 770H181M619 330H744M619 440H744M619 550H744M619 660H744M619 770H744"/>
    <path class="faint" d="M92 330v110M140 440v110M78 550v110M150 660v110M100 770v130M700 330v110M650 440v110M722 550v110M670 660v110M708 770v130"/></g>
  <path class="wire" d="M56 905V214M744 905V214"/>
  <!-- chimney -->
  <path d="M588 118V46H646V150Z"${fill("house")}/><path class="wire" d="M588 112V46H646V144"/>
  <path d="M580 48q4-22 36-22t38 22q2 10-10 9q-28-6-52 1q-12 2-12-10z" fill="url(#gRoofSnow)"/>
  <!-- roof snow -->
  <path d="M-22 246Q-34 224-8 210L386 0Q400-8 414 0L808 210Q834 224 822 246Q812 262 792 252Q770 236 748 238Q724 240 700 216Q676 206 654 202Q630 200 606 172Q584 160 560 158Q536 158 514 130Q492 118 468 114Q440 112 422 86Q410 74 400 74Q390 74 380 86Q362 110 334 112Q308 116 288 136Q266 158 240 158Q216 160 196 178Q172 202 146 202Q122 206 100 222Q76 242 52 238Q30 236 8 252Q-12 262-22 246Z" fill="url(#gRoofSnow)"/>
  <path d="M-8 214L386 4Q400-4 414 4L808 214Q640 140 414 22Q400 14 386 22Q160 140-8 214Z" fill="#fff" opacity=".75"/>
  ${icicles()}
  <!-- door frame: the poster's cut-corner neon line -->
  <path fill-rule="evenodd"${fill("ground-3")} d="M181 905V262L242 201H558L619 262V905H585V281L539 235H261L215 281V905Z"/>
  <path fill="none" stroke="#000" stroke-opacity=".5" stroke-width="5" d="M215 880V281L261 235H539L585 281V880"/>
  <g class="neon">
    <path class="halo3" d="M181 884V262L242 201H558L619 262V884"/><path class="halo2" d="M181 884V262L242 201H558L619 262V884"/>
    <path class="line" d="M181 884V262L242 201H558L619 262V884"/>
    <path class="core" d="M181 520V262L242 201H410"/>
    <path class="slashes" d="M168 830l-14 14M168 850l-14 14M168 870l-14 14M632 290l14-14M632 310l14-14M632 330l14-14"/>
    ${studs}
  </g>
  <g class="ticks">${ticks}</g>
  <!-- lantern -->
  <g transform="translate(682 392)"><path class="wire" d="M-24-46h24v14"/>
    <circle class="lamp-glow" r="92" fill="url(#gLamp)"/>
    <path d="M-15-22L0-34L15-22V-18H-15Z"${fill("cyan")}/><path class="wire" d="M-13-18V20H13V-18M-17 20H17V25H-17Z"/><rect class="lamp" x="-8" y="-12" width="16" height="28" rx="5"/>
    <path d="M-18-22q4-14 18-16q14 2 18 16q-9-5-18-2q-9-3-18 2z"${fill("snow")}/></g>
  <!-- steps -->
  <path d="M168 880H632L650 912H150Z"${fill("snow-dark")}/><path d="M150 912H650V926H150Z"${fill("house-2")}/>
  <path d="M142 926H658L682 964H118Z"${fill("snow-dark")}/><path d="M118 964H682V982H118Z"${fill("house-2")}/>
  <path d="M168 880H280Q240 888 236 900Q190 896 158 912H146Q150 890 168 880ZM632 880H540Q566 886 572 898Q612 898 642 912H656Q650 890 632 880ZM142 926H262Q214 934 196 950Q150 946 118 966H104Q112 930 142 926ZM658 926H552Q590 936 602 952Q650 946 682 966H696Q690 930 658 926Z" fill="url(#gRoofSnow)"/>
  <defs><radialGradient id="gLamp">${stop(0, "cyan", 0.5)}${stop(0.35, "cyan", 0.14)}${stop(1, "cyan", 0)}</radialGradient></defs>
  </svg>`;
}

/* ---------- warm room behind the door ---------- */

export function room() {
  let books = "";
  const r = rng(5), cols = ["red", "gold", "fir", "red-deep", "glow", "blue"];
  for (const y of [470, 580]) for (let x = 222; x < 300;) {
    const w = 9 + r() * 9, h = 44 + r() * 26;
    books += `<rect x="${f(x)}" y="${f(y - h)}" width="${f(w)}" height="${f(h)}"${fill(cols[Math.floor(r() * 6)])}/>`;
    x += w + 2;
  }
  const flags = (x0, x1, top, sag, n, size) => {
    let line = `M${x0} ${top}`, out = "";
    for (let i = 1; i < n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, y = top + Math.sin(t * Math.PI) * sag;
      line += `L${f(x)} ${f(y)}`;
      out += `<path d="M${f(x - size * 0.46)} ${f(y)}h${f(size * 0.92)}l${f(-size * 0.46)} ${size}z"${fill(["red", "glow", "fir"][i % 3])}/>`;
    }
    return `<path d="${line}L${x1} ${top}" fill="none" stroke="#7a3513" stroke-width="3"/>${out}`;
  };
  let paper = "", boards = "";
  for (let row = 0; row < 7; row++) for (let i = -8; i < 26; i++) {
    const x = i * 110 + (row % 2) * 55, y = 90 + row * 104;
    paper += `M${x} ${y - 13}v26M${x - 11} ${y - 6.5}l22 13M${x - 11} ${y + 6.5}l22-13`;
  }
  for (let i = -14; i < 34; i++) boards += `M${400 + i * 90} 800L${400 + i * 190} 1100`;
  // .room-wide is the whole room, seen once you are inside (the win screen); .door-only is the slice seen from outside
  return `<svg class="layer" viewBox="0 0 1000 1000" aria-hidden="true">
  <defs><clipPath id="doorclip"><path d="${DOORWAY}"/></clipPath>
    <radialGradient id="gRoom" gradientUnits="userSpaceOnUse" cx="420" cy="470" r="430"><stop offset="0" stop-color="#fff4cf"/>${stop(0.3, "glow")}${stop(0.62, "gold")}${stop(1, "amber")}</radialGradient>
    <radialGradient id="gWall" gradientUnits="userSpaceOnUse" cx="420" cy="430" r="1500"><stop offset="0" stop-color="#fff4cf"/>${stop(0.2, "glow")}${stop(0.62, "gold")}${stop(1, "amber")}</radialGradient></defs>
  <g class="room-wide"><rect x="-3000" y="-800" width="7000" height="1700" fill="url(#gWall)"/><path d="${paper}" fill="none"${css({ stroke: "var(--amber)", "stroke-width": 3, opacity: 0.22, "stroke-linecap": "round" })}/>
    <path d="M-3000 800H4000V2600H-3000Z" fill="#a4501f"/><path d="${boards}" stroke="#7a3513" stroke-width="4"/><path d="M-3000 786H4000V804H-3000Z" fill="#fbf4e8"/>
    <ellipse cx="400" cy="884" rx="330" ry="46"${fill("red-deep")}/><ellipse cx="400" cy="882" rx="296" ry="36" fill="none"${css({ stroke: "var(--gold)", "stroke-width": 5 })}/>
    ${flags(-330, 330, 34, 52, 13, 40)}${flags(330, 1010, 34, 52, 13, 40)}${flags(1010, 1700, 34, 52, 13, 40)}
    ${firWarm(52, 872, 600, 91)}${firWarm(728, 866, 520, 17)}${firWarm(-250, 850, 420, 7)}
    ${giftWarm(96, 902, 104, 80, "cyan", "red")}${giftWarm(20, 926, 88, 66, "red", "glow")}${giftWarm(-70, 916, 76, 92, "gold", "red")}${giftWarm(640, 906, 90, 100, "blue", "gold")}${giftWarm(716, 930, 96, 62, "red", "gold")}
  </g>
  <g class="cut" clip-path="url(#doorclip)"><g class="door-only"><rect x="200" y="220" width="400" height="670" fill="url(#gRoom)"/>
    <path d="M200 800H600V890H200Z" fill="#a4501f"/><path d="M200 800H600M280 800L240 890M400 800V890M520 800L560 890" stroke="#7a3513" stroke-width="4" fill="none"/>
    <path d="M212 470H306V480H212ZM212 580H306V590H212Z" fill="#7a3513"/>${books}
    <g opacity=".96">${firWarm(548, 852, 380, 88)}</g>
    ${flags(184, 616, 292, 40, 10, 30)}
    ${giftWarm(222, 868, 66, 56, "blue", "glow")}${giftWarm(268, 878, 52, 36, "red", "gold")}</g>
  </g></svg>`;
}

/* ---------- door leaf: a snowflake etched like a circuit board ---------- */

export function leaf() {
  let flake = "", pads = "";
  for (let a = 0; a < 6; a++) {
    flake += `<g transform="rotate(${a * 60})"><path d="M0-22V-124M0-52l22-22v-22M0-52l-22-22v-22M0-84l15-15v-15M0-84l-15-15v-15M9-16l12-21"/>
      <circle cy="-129" r="5"/><circle cx="22" cy="-100" r="4"/><circle cx="-22" cy="-100" r="4"/><circle cx="15" cy="-118" r="3.2"/><circle cx="-15" cy="-118" r="3.2"/></g>`;
  }
  for (const y of [446, 470, 494]) pads += `<circle cx="40" cy="${y}" r="3.4"/>`;
  const outline = "M0 645V46L46 0H324L370 46V645Z";
  return `<svg viewBox="0 0 370 645" preserveAspectRatio="none" aria-hidden="true">
  <defs><linearGradient id="gLeaf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#123c70"/><stop offset=".5" stop-color="#0a2850"/><stop offset="1" stop-color="#061a38"/></linearGradient>
    <linearGradient id="gEdge" x1="0" y1="0" x2="1" y2="0">${stop(0, "gold", 0)}${stop(1, "gold", 0.55)}</linearGradient></defs>
  <path d="${outline}" fill="url(#gLeaf)"/>
  <path d="M96 0V645M185 0V645M274 0V645" stroke="#02102a" stroke-width="3" opacity=".55"/><path d="M99 0V645M188 0V645M277 0V645" stroke="#2a63a6" stroke-width="1.2" opacity=".6"/>
  <path d="M24 60L62 22H308L346 60V400H24ZM24 520H346V622H24Z" fill="#041630" opacity=".72"/>
  <g class="etch-line"><path d="M24 60L62 22H308L346 60V400H24ZM24 520H346V622H24Z"/><path class="thin" d="M36 66L68 34H302L334 66V388H36ZM36 532H334V610H36Z"/></g>
  <g class="etch"><g transform="translate(185 208)"><path class="glow" d="M0-124V124M-107-62L107 62M-107 62L107-62"/>${flake}<path d="M0-20L17-10V10L0 20L-17 10V-10Z"/><circle r="6"/></g>
    <path d="M24 446H40M24 470H40M24 494H40M44 446h52l14 14h60M44 470h38l24 24h100l12-12h30M44 494h22l10 10h70"/>${pads}<circle cx="174" cy="460" r="4"/><circle cx="252" cy="482" r="4"/><circle cx="150" cy="504" r="4"/>
    <path d="M60 571H128l16-16H226l16 16H310M144 587H226"/><circle cx="56" cy="571" r="4"/><circle cx="314" cy="571" r="4"/></g>
  <!-- wreath ribbon and handle: the only warm notes outside -->
  <rect x="312" y="424" width="30" height="72" rx="6" fill="#0b1f3e"${css({ stroke: "var(--cyan)", "stroke-width": 2 })}/><circle cx="327" cy="444" r="9"${fill("gold")}/><path d="M327 452v26" ${css({ stroke: "var(--gold)", "stroke-width": 7, "stroke-linecap": "round" })}/>
  <path class="leaf-rim" d="M300 0H324L370 46V645H300Z" fill="url(#gEdge)"/><path d="M324 0L370 46V645" fill="none"${css({ stroke: "var(--glow)", "stroke-width": 5 })} class="leaf-rim"/>
  <!-- snow caught on the rails -->
  <path d="M24 520q30-13 70-7q30 5 60-4q40-8 80 3q50 8 112-2v10z"${fill("snow", { opacity: 0.9 })}/>
  <g class="sign" transform="translate(185 330)"><path d="M-62 0L0-66L62 0"${css({ fill: "none", stroke: "var(--snow-shade)", "stroke-width": 3 })}/><path d="M-104 0H92L104 12V74H-92L-104 62Z" fill="#041025"${css({ stroke: "var(--alert)", "stroke-width": 4 })}/><text class="sign-text" y="50" text-anchor="middle"></text></g>
  </svg>`;
}

/* ---------- fairy lights along the eaves ---------- */

export function lights(n) {
  const at = (t) => {
    // t 0..1 left eave to right eave, skipping the badge in the gable
    const left = t < 0.5, s = left ? t * 2 : 2 - t * 2;
    const x = left ? 30 + s * 290 : 770 - s * 290;
    return [x, 262 - s * 158];
  };
  const cols = ["red", "gold", "fir-lit", "blue-lit"];
  let wire = "M-2 250", out = "", prev = [-2, 250];
  for (let i = 0; i < n; i++) {
    const [x, y] = at(n === 1 ? 0.25 : i / (n - 1));
    const lift = i === Math.ceil(n / 2) ? -150 : 20;
    wire += `Q${f((prev[0] + x) / 2)} ${f((prev[1] + y) / 2 + lift)} ${f(x)} ${f(y)}`;
    prev = [x, y];
    out += `<g class="bulb" data-i="${i}" transform="translate(${f(x)} ${f(y)})"${css({ "--b": `var(--bulb-${cols[i % 4]})` })}>
      <circle class="halo" r="60" cy="24" fill="url(#gBulb-${cols[i % 4]})"/><rect x="-7" y="-4" width="14" height="13" rx="3" fill="#12305a"/>
      <path class="glass" d="M-8 9H8Q17 22 11 34Q5 45 0 48Q-5 45-11 34Q-17 22-8 9Z"/><path class="shine" d="M-6 15q-5 9-1 19"/></g>`;
  }
  wire += `Q${f((prev[0] + 802) / 2)} ${f((prev[1] + 250) / 2 + 20)} 802 250`;
  const glows = cols.map((c) => `<radialGradient id="gBulb-${c}">${[[0, 0.75], [0.35, 0.3], [1, 0]].map(([o, a]) => `<stop offset="${o}" style="stop-color:var(--bulb-${c});stop-opacity:${a}"/>`).join("")}</radialGradient>`).join("");
  return `<defs>${glows}</defs><path class="light-wire" d="${wire}"/>${out}`;
}

/* ---------- Noel Baba. Origin is between his eyes; rig.js moves the ids ---------- */

const BROW = "M-31 7C-31-7-14-17 5-16C22-15 33-7 39 6C33 2 29 4 25 9C21 3 16 4 12 10C7 4 1 5-4 11C-9 6-15 7-18 12C-23 9-28 10-31 7Z";

export function noel() {
  const eye = (s, id) => `<g transform="translate(${s * 35} 3)">
      <ellipse rx="19" ry="20.5" fill="#fffdf6"/>
      <g clip-path="url(#eyeclip)"><g id="${id}-ball"><circle r="11" fill="#2c6f94"/><circle r="11" fill="none" stroke="#174560" stroke-width="2.5"/><circle r="5.6" fill="#10151f"/><circle cx="3.6" cy="-4" r="3" fill="#fff"/></g>
        <ellipse rx="19" ry="8" cy="-19" fill="#5b2a1a" opacity=".22"/>
        <g id="${id}-lid"><path d="M-30-60H30V0Q0 9-30 0Z" fill="#e79f78"/><path d="M-30 0Q0 9 30 0" fill="none" stroke="#8a4630" stroke-width="3"/></g>
        <g id="${id}-low"><path d="M-30 50H30V0Q0-11-30 0Z" fill="#efae88"/><path d="M-30 0Q0-11 30 0" fill="none" stroke="#b56a4c" stroke-width="2.4"/></g></g></g>`;
  return `<svg class="layer" viewBox="0 0 1000 1000" aria-hidden="true">
  <defs>
    <clipPath id="eyeclip"><ellipse rx="19" ry="20.5"/></clipPath>
    <linearGradient id="gCoat" x1="0" y1="0" x2="1" y2="0">${stop(0, "red-deep")}${stop(0.32, "red")}${stop(0.62, "red")}${stop(1, "red-deep")}</linearGradient>
    <linearGradient id="gHat" x1="0" y1="0" x2="1" y2=".4">${stop(0, "red")}${stop(0.6, "red")}${stop(1, "red-deep")}</linearGradient>
    <radialGradient id="gFace" cx=".5" cy=".4" r=".65"><stop offset="0" stop-color="#ffd0a8"/><stop offset=".6" stop-color="#f2b088"/><stop offset="1" stop-color="#d98a63"/></radialGradient>
    <linearGradient id="gBeard" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf7"/><stop offset=".55" stop-color="#f3eadb"/><stop offset="1" stop-color="#cdbfae"/></linearGradient>
    <radialGradient id="gCheek"><stop offset="0" stop-color="#e8503f" stop-opacity=".75"/><stop offset="1" stop-color="#e8503f" stop-opacity="0"/></radialGradient>
    <radialGradient id="gNose" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#ffb394"/><stop offset=".5" stop-color="#ec7a5c"/><stop offset="1" stop-color="#c04c3b"/></radialGradient>
  </defs>
  <g class="cut" clip-path="url(#doorclip)"><g id="noel">
    <g id="n-body">
      <path d="M-70 424H-12V446H-92Q-96 428-70 424ZM70 424H12V446H92Q96 428 70 424Z" fill="#23120f"/>
      <path d="M-74 96C-142 118-166 250-176 418Q0 440 176 418C166 250 142 118 74 96Z" fill="url(#gCoat)"/>
      <path d="M-120 200Q-134 300-138 410M118 200Q134 300 138 410M-70 330Q-78 370-80 412M70 330Q78 370 80 412"${css({ fill: "none", stroke: "var(--red-deep)", "stroke-width": 5, opacity: 0.6 })}/>
      <path d="M-17 180H17V420H-17Z" fill="#f6eee0"/>
      <path d="M-184 404q20-14 40-2q22-12 44 1q24-11 48 2q26-10 52 0q24-12 48-1q24-13 46-1q22-11 40 4q8 24-6 34q-20 10-40 2q-24 10-46 1q-22 10-46 2q-24 9-48 0q-24 9-48-1q-24 8-44-2q-24 6-40-6q-10-14 0-33z" fill="#fbf4e8"/>
      <path d="M-158 288Q0 312 158 288L162 324Q0 350-162 324Z" fill="#2a1713"/><rect x="-32" y="293" width="64" height="48" rx="8" fill="none"${css({ stroke: "var(--gold)", "stroke-width": 9 })}/><path d="M0 306v22"${css({ stroke: "var(--gold)", "stroke-width": 6 })}/>
    </g>
    <g id="n-head">
      <path d="M-88-20Q-128 0-116 48Q-128 84-94 96L-60 30ZM88-20Q128 0 116 48Q128 84 94 96L60 30Z" fill="#f1e8da"/>
      <path d="M-90-34Q-96 40-66 78Q0 118 66 78Q96 40 90-34Q0-76-90-34Z" fill="url(#gFace)"/>
      <circle id="n-flush" cy="10" r="100" fill="#e0301f" opacity="0"/>
      <g id="n-beard">
        <path d="M-94-14C-88 34-78 52-52 58Q0 74 52 58C78 52 88 34 94-14C116 4 124 48 120 82C132 100 124 124 116 136C122 158 104 176 94 182C94 206 72 216 60 218C54 238 32 242 24 246Q8 262-6 250C-22 252-40 240-46 226C-70 224-84 206-86 192C-108 184-118 162-112 144C-128 128-130 104-120 84C-126 46-116 4-94-14Z" fill="url(#gBeard)"/>
        <path d="M-96 60q-6 40 8 68M-74 96q-6 50 14 84M-40 130q-6 50 14 88M96 60q6 40-8 68M74 96q6 50-14 84M40 130q6 50-14 88M-8 150q-4 50 6 84M14 148q6 40 0 70" fill="none" stroke="#bfae9b" stroke-width="3.6" stroke-linecap="round" opacity=".75"/>
      </g>
      <path id="n-mouth" fill="#5a1720"/><path id="n-tongue" fill="#d9605c"/>
      <circle cx="-62" cy="42" r="27" fill="url(#gCheek)" class="cheek"/><circle cx="62" cy="42" r="27" fill="url(#gCheek)" class="cheek"/>
      ${eye(-1, "eyeL")}${eye(1, "eyeR")}
      <g fill="none"${css({ stroke: "var(--gold)", "stroke-width": 4.2 })}><circle cx="-35" cy="5" r="29"/><circle cx="35" cy="5" r="29"/><path d="M-6 3Q0-4 6 3M-64 2L-90-6M64 2L90-6"/></g>
      <path d="M-52-9q8-10 20-9M18-9q8-10 20-9" stroke="#fff" stroke-width="3.5" stroke-linecap="round" fill="none" opacity=".7"/>
      <g id="n-stacheL"><path d="M2 54C-16 44-38 52-52 66C-64 78-80 78-92 66C-94 88-76 104-54 100C-30 98-8 88 2 72Z" fill="#fffdf8"/><path d="M-8 66q-24 2-40 18M-10 76q-18 10-34 13" stroke="#cbbba8" stroke-width="3" fill="none" stroke-linecap="round"/></g>
      <g id="n-stacheR"><path d="M-2 54C16 44 38 52 52 66C64 78 80 78 92 66C94 88 76 104 54 100C30 98 8 88-2 72Z" fill="#fffdf8"/><path d="M8 66q24 2 40 18M10 76q18 10 34 13" stroke="#cbbba8" stroke-width="3" fill="none" stroke-linecap="round"/></g>
      <ellipse cy="38" rx="23" ry="19" fill="url(#gNose)"/><ellipse cx="-7" cy="31" rx="7" ry="5" fill="#fff" opacity=".55"/>
      <g id="browL"><path transform="scale(-1 1)" d="${BROW}" fill="#fffdf8" stroke="#d5c7b5" stroke-width="1.6"/></g>
      <g id="browR"><path d="${BROW}" fill="#fffdf8" stroke="#d5c7b5" stroke-width="1.6"/></g>
      <g id="n-hat"><path d="M-92-46C-92-110-52-166 6-170C62-172 112-140 134-84C140-66 136-46 130-34C122-58 104-78 84-84C94-70 96-58 94-46Z" fill="url(#gHat)"/><path d="M84-84C66-104 40-114 14-112M60-136C86-126 108-108 120-84"${css({ fill: "none", stroke: "var(--red-deep)", "stroke-width": 4, "stroke-linecap": "round", opacity: 0.7 })}/>
        <path d="M-104-62q10-16 28-10q12-14 30-6q14-12 30-3q16-11 32 0q16-9 31 4q18-8 28 5q20-3 28 13q8 20-8 28q-14 4-26-3q-14 8-28 0q-16 8-30 0q-16 7-30 0q-16 8-30 0q-14 8-28 3q-18 4-27-9q-6-12 0-22z" fill="#fbf4e8"/><path d="M-84-46q12 6 24 1M-34-48q12 6 26 0M18-48q14 6 26 0M64-46q10 5 22 0" stroke="#d5c7b5" stroke-width="3" fill="none" stroke-linecap="round"/>
        <circle cx="130" cy="-20" r="23" fill="#fbf4e8"/><path d="M118-14q10 12 24 4" stroke="#d5c7b5" stroke-width="3" fill="none" stroke-linecap="round"/></g>
    </g>
    <g id="n-note"><path d="M-62-46H50L62-34V46H-62Z" fill="#f8fbff"/><path d="M50-46V-34H62Z" fill="#b9d3ea"/><path d="M-46-22H34M-46-5H44M-46 12H40M-46 29H8" stroke="#0b7dff" stroke-width="4" opacity=".6"/></g>
    <g id="n-gift">${giftWarm(-58, 50, 116, 92, "blue", "gold")}</g>
    <g id="n-arms"><path id="armL" class="arm"/><path id="armR" class="arm"/>
      ${["L", "R"].map((s) => `<g id="hand${s}"><g transform="scale(${s === "L" ? 1 : -1} 1)"><path d="M-21-20q21-9 42 0l4 40q-25 11-50 0z" fill="#fbf4e8"/><path d="M-22 16Q-30 46-14 58Q4 66 18 54Q27 44 21 16Z"${fill("fir")}/><path d="M16 22Q38 20 36 38Q32 50 18 44Z"${fill("fir")}/><path d="M-20 28q20 8 42 0"${css({ fill: "none", stroke: "var(--fir-deep)", "stroke-width": 4 })}/></g></g>`).join("")}</g>
  </g></g></svg>`;
}

/* ---------- things in front of the door ---------- */

export function front() {
  return `<svg class="layer" viewBox="0 0 1000 1000" aria-hidden="true">
  <g id="grip"><path d="M14-30Q-26-34-28-14Q-34 2-28 14Q-32 30-20 38Q-4 46 14 40Z"${fill("fir")}/><path d="M-26-12Q-10-8 10-10M-28 14Q-10 18 10 16"${css({ fill: "none", stroke: "var(--fir-deep)", "stroke-width": 4, "stroke-linecap": "round" })}/></g>
  <g id="chain"><path class="link a"/><path class="link b"/><circle id="chain-pin" r="9"${fill("snow-shade")}/><g transform="translate(603 352)"><rect x="-12" y="-17" width="24" height="34" rx="4" fill="#5d7fa6"/><circle r="6" fill="#0a1f40"/></g></g></svg>`;
}

export function spill() {
  return `<svg class="layer spill" viewBox="0 0 1000 1000" aria-hidden="true"><defs>
    <linearGradient id="gSpill" gradientUnits="userSpaceOnUse" x1="0" y1="880" x2="0" y2="1120">${stop(0, "glow", 0.95)}${stop(0.4, "gold", 0.6)}${stop(1, "amber", 0)}</linearGradient></defs>
    <path id="spill" fill="url(#gSpill)"/></svg>`;
}

/* ---------- big present on the win screen ---------- */

export function bigGift() {
  let flakes = "";
  for (const [x, y, s] of [[70, 170, 1], [232, 150, 0.8], [90, 262, 0.7], [246, 246, 1.1]]) {
    flakes += `<g transform="translate(${x} ${y}) scale(${s})">${[0, 60, 120].map((a) => `<path transform="rotate(${a})" d="M0-22V22M-6-17L0-11L6-17M-6 17L0 11L6 17"/>`).join("")}</g>`;
  }
  return `<svg viewBox="0 -60 320 380" aria-hidden="true">
    <ellipse cx="160" cy="306" rx="150" ry="13" fill="#000" opacity=".28"/>
    <g class="g-box"><path d="M26 118H294V304H26Z"${fill("red")}/><path d="M232 118H294V304H232Z" fill="#000" opacity=".14"/>
      <g class="g-flakes">${flakes}</g><rect x="140" y="118" width="40" height="186"${fill("gold")}/><rect x="140" y="118" width="7" height="186" fill="#fff" opacity=".35"/><rect x="26" y="118" width="268" height="12" fill="#000" opacity=".2"/></g>
    <g class="g-lid"><path d="M12 72H308V122H12Z"${fill("red")}/><path d="M12 72H308V80H12Z" fill="#fff" opacity=".22"/><rect x="140" y="72" width="40" height="50"${fill("gold")}/>
      <g class="g-bow"><path d="M160 72C110 8 44 6 52 42C58 74 122 74 160 72ZM160 72C210 8 276 6 268 42C262 74 198 74 160 72Z"${fill("gold")}/><path d="M150 66C120 34 78 26 74 44C74 60 118 66 150 66ZM170 66C200 34 242 26 246 44C246 60 202 66 170 66Z"${fill("amber")}/><path d="M144 54H176L180 80H140Z"${fill("glow")}/></g></g></svg>`;
}
