import { createScene } from "./scene.js";
import { createSnow } from "./snow.js";
import { sound } from "./sound.js";
import { bigGift } from "./art.js";
import { strings, clock, minutes } from "./i18n.js";

const $ = (s) => document.querySelector(s);
const root = document.documentElement;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const store = (area) => ({
  get(k) { try { return window[area].getItem(k); } catch { return null; } },
  set(k, v) { try { v === null ? window[area].removeItem(k) : window[area].setItem(k, v); } catch { /* private mode */ } },
});
const session = store("sessionStorage"), local = store("localStorage");
const KEY = { game: "bilisimbaba.game", pending: "bilisimbaba.pending", number: "bilisimbaba.number", lang: "bilisimbaba.lang" };

const IDLE_MS = 90_000, COUNTDOWN_S = 15, CONFIRM_GUARD_MS = 400, HURRY_S = 30, RANK_REFRESH_MS = 20_000;

let config = { club: { name: "", tagline: {} }, turns: 8, seconds: 360, max_chars: 500, stand_in: false };
let lang = local.get(KEY.lang) || ((navigator.language || "tr").toLowerCase().startsWith("tr") ? "tr" : "en");
let playerName = "";
let game = null;              // last state from the server
let run = 0;                  // goes up whenever the current game is left; stale async work checks it
let rank = null;              // last answer from /api/ranking
let rankFrom = null, rankTimer = 0;
let talking = false;          // a message is on its way or being answered
let clockBase = { left: 0, at: 0, running: false };

const scene = createScene($("#scene"), sound);
const snow = createSnow($("#snow"), scene.lightArea, scene.reduced);
const t = () => strings[lang];

/* ---------- text that follows the language ---------- */

const live = new Map();
function say(el, fn) { live.set(el, fn); el.textContent = fn(t()); }
function list(el, items) {
  el.replaceChildren(...items.map((x) => Object.assign(document.createElement("li"), { textContent: x })));
}
function setLang(next, remember) {
  lang = next;
  root.lang = next;
  if (remember) local.set(KEY.lang, next);
  const s = t();
  document.querySelectorAll("[data-t]").forEach((el) => (el.textContent = s[el.dataset.t]));
  document.querySelectorAll("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.lang === next));
  $("#langs").setAttribute("aria-label", s.language);
  $("#name").placeholder = s.nameHint;
  $("#number").placeholder = s.numberHint;
  list($("#intro"), s.intro(config));
  list($("#works"), s.works);
  list($("#fails"), s.fails);
  $("#rule-turns").textContent = config.turns;
  $("#rule-minutes").textContent = minutes(config.seconds);
  $("#club-name").textContent = config.club.name;
  $("#club-tagline").textContent = config.club.tagline?.[next] || "";
  $("#test-mode").textContent = s.testMode;
  $("#test-mode").hidden = !config.stand_in;
  for (const [el, fn] of live) el.isConnected ? (el.textContent = fn(s)) : live.delete(el);
  labelSound();
  paintPath();
  paintCase();
  paintTurns();
  paintClock();
  paintComposer();
  if (game && game.status !== "playing") paintEnd();
  if (rank) paintRanking();
}
function labelSound() {
  $("#sound").setAttribute("aria-pressed", sound.on);
  $("#sound").setAttribute("aria-label", sound.on ? t().soundOn : t().soundOff);
  $("#sound").title = sound.on ? t().soundOn : t().soundOff;
}

/* ---------- screens ---------- */

function show(screen) {
  root.dataset.screen = screen;
  for (const s of ["start", "rules", "play", "ranking"]) $(`#screen-${s}`).hidden = s !== screen;
  paintPath();
  fit();
}
function paintPath() {
  const s = t(), screen = root.dataset.screen, st = game?.status;
  $("#path").textContent = screen === "ranking" ? s.pathRanking : screen === "rules" ? s.pathRules : screen !== "play" ? "" : st === "won" ? s.pathWin : st?.startsWith("lost") ? s.pathLost : s.pathGame;
}

function goStart(clean) {
  run++;
  game = null; talking = false;
  session.set(KEY.game, null); session.set(KEY.pending, null);
  if (clean) { playerName = ""; $("#name").value = ""; $("#number").value = ""; session.set(KEY.number, null); $("#field-problem").hidden = true; }
  clearBoard();
  scene.setTurns(config.turns, config.turns);
  show("start");
}
function goRules() {
  $("#start-problem").hidden = true;
  show("rules");
  $("#screen-rules").scrollTop = 0;
  $("#rules-title").focus({ preventScroll: true });
}
function clearBoard() {
  stopIdle();
  leaveRanking();
  rank = null;
  document.querySelectorAll("[data-your-rank]").forEach((el) => (el.hidden = true));
  closeConfirm();
  goInside(false); $("#flash").classList.remove("on");
  $("#ticket").hidden = true; $("#win-actions").hidden = true; $("#unwrap").hidden = false;
  $("#gift-code").textContent = ""; $("#gift-title").textContent = ""; $("#gift-note").textContent = "";
  $("#present").classList.remove("open", "done");
  $("#lost").hidden = true; $("#composer").hidden = false;
  $("#log").replaceChildren(); $("#say").textContent = "";
  $("#text").value = ""; grow();
  $("#case").classList.remove("closed"); $("#case-toggle").setAttribute("aria-expanded", "true");
  delete root.dataset.status;
  clockBase = { left: config.seconds, at: 0, running: false };
  hurry(false);
  scene.setSign(""); scene.setLit(true); scene.setGift(false); scene.setReading(false); scene.force(null);
  scene.setMood("stern"); scene.setTrust(10);
}

/* ---------- talking to the server ---------- */

const csrf = $('meta[name="csrf-token"]').content;
const post = (url, body) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "X-CSRFToken": csrf }, body: JSON.stringify(body) });

async function startGame() {
  const mine = ++run;
  $("#start-problem").hidden = true;
  document.querySelectorAll("#knock, [data-again]").forEach((b) => (b.disabled = true));
  sound.knock(); scene.knock();
  try {
    const [r] = await Promise.all([post("/api/games", { lang, name: playerName, student_number: session.get(KEY.number) || $("#number").value }), wait(scene.reduced.matches ? 0 : 450)]);
    if (!r.ok) throw new Error(r.status);
    const state = await r.json();
    if (mine !== run) return;
    clearBoard();
    session.set(KEY.game, state.id); session.set(KEY.pending, null);
    game = null;
    show("play"); grow();
    apply(state);
    if (matchMedia("(pointer: fine)").matches) $("#text").focus();
    announce(state.messages.at(-1)?.text);
  } catch {
    if (mine !== run) return;
    if (root.dataset.screen === "play") { goStart(false); goRules(); }
    say($("#start-problem"), (s) => s.startFailed);
    $("#start-problem").hidden = false;
  } finally {
    document.querySelectorAll("#knock, [data-again]").forEach((b) => (b.disabled = false));
  }
}

async function fetchGame(id) {
  const r = await fetch(`/api/games/${id}`, { cache: "no-store" });
  if (r.status === 404) return "gone";
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

function gone() {
  goStart(false);
  goRules();
  say($("#start-problem"), (s) => s.gone);
  $("#start-problem").hidden = false;
}

async function send(text) {
  const mine = run, id = game.id, had = game.messages.length;
  talking = true;
  session.set(KEY.pending, text);
  pauseClock();
  sound.send();
  flyNote();
  $("#text").value = ""; grow(); paintComposer();
  const line = addMessage("player", text);
  paintTurns(game.turns_left - 1);
  const status = addStatus();
  let reply = null, beat = null, finished = null;

  const onEvent = (e) => {
    if (e.type === "queued") status.queued(e.ahead);
    else if (e.type === "thinking") status.thinking();
    else if (e.type === "verdict") {
      status.remove();
      scene.setReading(false); scene.setMood(e.mood); scene.setTrust(e.trust);
      if (e.trust >= 100) { scene.force(0.93); scene.setGift(true); sound.chime(); }
      beat = addBeat(e.delta, e.trust);
    } else if (e.type === "token") {
      status.remove();
      reply ||= addMessage("noel", "");
      reply.lastChild.append(e.text);
      scene.talk(); toBottom();
    } else if (e.type === "done" || e.type === "error") finished = e;
  };

  try {
    const r = await post(`/api/games/${id}/say`, { text });
    if (mine !== run) return;
    if (!r.ok) {
      const body = await r.json().catch(() => null);
      if (body?.error === "not_found") return gone();
      if (body?.error === "busy") finished = null; // fall through to polling
      else if (body?.state) finished = { type: "rejected", code: body.error, state: body.state };
    } else {
      await readLines(r.body, (e) => mine === run && onEvent(e));
    }
  } catch { /* the connection dropped: the server finishes the turn, so poll below */ }
  if (mine !== run) return;

  if (!finished) {
    status.offline();
    const state = await pollUntilFree(id, mine);
    if (mine !== run) return;
    if (state === "gone") return gone();
    finished = { type: state.messages.length > had ? "done" : "error", state };
  }

  status.remove(); scene.hush(); scene.setReading(false);
  talking = false;
  session.set(KEY.pending, null);
  if (finished.type === "done") {
    const words = finished.state.messages.at(-1);
    if (reply) reply.lastChild.textContent = words.text;
    announce(words.text);
  } else {
    // The turn was not used: take the message back out of the chat and into the box.
    line.remove(); reply?.remove(); beat?.remove();
    if (finished.state.status === "playing") {
      $("#text").value = text; grow();
      if (finished.type === "error") notice((s) => s.refunded);
      else if (finished.code === "too_long") notice((s) => s.tooLong(config.max_chars));
    }
  }
  apply(finished.state);
  if (game.status === "playing" && matchMedia("(pointer: fine)").matches) $("#text").focus();
}

// NDJSON: a line may arrive in pieces, and a multi-byte letter may be split too.
async function readLines(body, onEvent) {
  const reader = body.getReader(), decoder = new TextDecoder();
  let rest = "";
  const take = (line) => { if (line.trim()) onEvent(JSON.parse(line)); };
  for (;;) {
    const { done, value } = await reader.read();
    rest += decoder.decode(value || new Uint8Array(), { stream: !done });
    const lines = rest.split("\n");
    rest = lines.pop();
    lines.forEach(take);
    if (done) { take(rest); return; }
  }
}

async function pollUntilFree(id, mine) {
  for (let pause = 700; ; pause = Math.min(4000, pause * 1.3)) {
    await wait(pause);
    if (mine !== run) return null;
    try {
      const state = await fetchGame(id);
      if (state === "gone" || !state.busy) return state;
    } catch { /* still offline */ }
  }
}

/* ---------- showing a state ---------- */

function apply(state) {
  const first = !game;
  game = state;
  root.dataset.status = state.status;
  clockBase = { left: state.seconds_left, at: performance.now(), running: state.clock_running };
  const shown = [...$("#log").querySelectorAll(".msg")].map((m) => m.lastChild.textContent);
  if (shown.length !== state.messages.length || shown.some((x, i) => x !== state.messages[i].text)) {
    $("#log").replaceChildren();
    state.messages.forEach((m) => addMessage(m.role, m.text));
  }
  scene.setMood(state.mood); scene.setTrust(state.trust);
  paintCase(); paintTurns(); paintClock(); paintComposer(); paintPath();
  if (state.status !== "playing") end(first);
}

async function resume() {
  const id = session.get(KEY.game), mine = run;
  if (!id) return;
  let state;
  try { state = await fetchGame(id); } catch { state = null; }
  if (mine !== run) return;
  if (!state || state === "gone") { if (state === "gone") session.set(KEY.game, null); return; }
  playerName = state.name || "";
  $("#name").value = playerName;
  $("#number").value = session.get(KEY.number) || "";
  show("play"); grow();
  if (!state.busy) return apply(state);
  // Reloaded while Noel Baba was answering: show the waiting state, then the result.
  const pending = session.get(KEY.pending), had = state.messages.length;
  apply(state);
  talking = true; paintComposer();
  if (pending) addMessage("player", pending);
  const status = addStatus(); status.thinking();
  state = await pollUntilFree(id, mine);
  if (mine !== run) return;
  status.remove(); scene.setReading(false); talking = false; session.set(KEY.pending, null);
  if (state === "gone") return gone();
  apply(state);
  if (state.messages.length === had && state.status === "playing") {
    if (pending) $("#text").value = pending;
    grow(); notice((s) => s.refunded);
  }
}

function announce(text) { if (text) $("#say").textContent = `${t().noel} ${text}`; }

/* ---------- chat ---------- */

const log = $("#log");
function toBottom() { log.scrollTop = log.scrollHeight; }
// The result panel and the keyboard both resize the chat; keep his latest words in view.
new ResizeObserver(() => { if (root.dataset.screen === "play") toBottom(); }).observe(log);
function put(el) { log.append(el); toBottom(); return el; }
function make(tag, cls, text) { const el = document.createElement(tag); if (cls) el.className = cls; if (text) el.textContent = text; return el; }

function addMessage(role, text) {
  const el = make("div", `msg ${role}`), who = make("span", "label");
  if (role === "player" && playerName) who.textContent = `${playerName}:`;
  else say(who, (s) => (role === "noel" ? s.noel : s.you));
  el.append(who, make("p", "", text));
  log.querySelectorAll(".notice").forEach((n) => n.remove());
  return put(el);
}
function addBeat(delta, trust) {
  const el = make("div", `beat ${delta > 0 ? "up" : delta < 0 ? "down" : ""}`), a = make("span"), b = make("span");
  say(a, (s) => (trust >= 100 ? s.doorWon : delta >= 12 ? s.doorUpBig : delta > 0 ? s.doorUp : delta < 0 ? s.doorDown : s.doorSame));
  say(b, (s) => s.trust(trust));
  el.append(a, b);
  return put(el);
}
function notice(fn) {
  log.querySelectorAll(".notice").forEach((n) => n.remove());
  const el = make("p", "notice");
  el.setAttribute("role", "alert");
  // after apply() may have rebuilt the log
  queueMicrotask(() => { put(el); say(el, fn); });
}
const PERSON = '<svg viewBox="0 0 24 30" aria-hidden="true"><circle cx="12" cy="8" r="5.5"/><path d="M2.5 28v-4q0-7 9.5-7t9.5 7v4z"/></svg>';
function addStatus() {
  const el = put(make("div", "status")), row = make("div", "people"), text = make("p"), note = make("small");
  el.append(row, text, note);
  el.hidden = true;
  const set = (a, b) => { el.hidden = false; say(text, a); say(note, b); toBottom(); };
  return {
    queued(n) {
      row.innerHTML = PERSON.repeat(Math.min(n, 9) + 1); // constant markup, the last one is the player
      row.hidden = false;
      set((s) => s.queued(n), (s) => s.queuedNote);
      $("#say").textContent = t().queued(n);
    },
    thinking() { row.hidden = true; set((s) => s.thinking, (s) => s.thinkingNote); scene.setReading(true); $("#say").textContent = t().thinking; },
    offline() { row.hidden = true; set((s) => s.offline, () => ""); },
    remove() { el.remove(); },
  };
}
function flyNote() {
  if (scene.reduced.matches) return;
  const from = $("#composer").getBoundingClientRect(), to = scene.gapPoint(), el = make("div", "fly");
  $("#window").append(el);
  const x = from.left + from.width / 2 - 70, y = from.top;
  el.animate([
    { transform: `translate(${x}px,${y}px) rotate(0) scale(1)`, opacity: 0 },
    { opacity: 1, offset: 0.15 },
    { transform: `translate(${(x + to.x) / 2 - 70}px,${Math.min(y, to.y) - 40}px) rotate(-14deg) scale(.8)`, opacity: 1, offset: 0.55 },
    { transform: `translate(${to.x - 70}px,${to.y - 45}px) rotate(6deg) scale(.22)`, opacity: 0 },
  ], { duration: 800, easing: "cubic-bezier(.45,.05,.4,1)" }).finished.finally(() => el.remove());
}

/* ---------- case, turns, clock ---------- */

function paintCase() {
  if (!game) return;
  $("#case-title").textContent = game.case.title[lang];
  $("#case-charge").textContent = game.case.charge[lang];
}
$("#case-toggle").addEventListener("click", () => foldCase(!$("#case").classList.contains("closed")));
function foldCase(closed) {
  $("#case").classList.toggle("closed", closed);
  $("#case-toggle").setAttribute("aria-expanded", !closed);
}
function paintTurns(left = talking && game ? game.turns_left - (game.busy ? 0 : 1) : game?.turns_left) {
  if (!game) return;
  scene.setTurns(game.turns_total, left);
  $("#turns-n").textContent = left;
  $("#turns-note").textContent = t().turnsLeft(left);
  $("#turns").classList.toggle("last", left <= 1);
}
const secondsLeft = () => Math.max(0, clockBase.left - (clockBase.running ? (performance.now() - clockBase.at) / 1000 : 0));
function pauseClock() { clockBase = { left: secondsLeft(), at: 0, running: false }; paintClock(); }
let lastSecond = -1, asking = false;
function hurry(on) {
  root.classList.toggle("hurry", on);
  scene.setUrgent(on); snow.gust(on);
}
function paintClock() {
  if (!game) return;
  const left = secondsLeft(), n = Math.ceil(left), on = game.status === "playing";
  $("#clock").textContent = clock(left);
  $("#time").classList.toggle("stopped", on && !clockBase.running);
  const urgent = on && clockBase.running && left <= HURRY_S;
  $("#clock-note").textContent = !on ? "" : !clockBase.running ? t().timeStopped : urgent ? t().hurry : "";
  if (urgent !== root.classList.contains("hurry")) { hurry(urgent); if (urgent) $("#say").textContent = t().hurry; }
  if (urgent && n !== lastSecond) sound.tick();
  lastSecond = n;
}
setInterval(async () => {
  if (!game || game.status !== "playing") return;
  paintClock();
  if (clockBase.running && secondsLeft() <= 0 && !asking && !talking) {
    asking = true;
    const mine = run;
    try {
      const state = await fetchGame(game.id);
      if (mine === run && !talking) state === "gone" ? gone() : apply(state);
    } catch { /* try again on the next tick */ }
    await wait(700);
    asking = false;
  }
}, 200);

/* ---------- composer: nothing is ever sent by one key press ---------- */

const box = $("#text"), confirmBox = $("#confirm");
let confirmAt = 0, enterDownAt = 0, freshEnter = true;

// Know whether an Enter is a new press. A held or bouncing key must never count
// twice, even in browsers that forget to set event.repeat.
addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  freshEnter = !e.repeat && (!enterDownAt || performance.now() - enterDownAt > 1500);
  enterDownAt = performance.now();
}, true);
addEventListener("keyup", (e) => { if (e.key === "Enter") enterDownAt = 0; }, true);
addEventListener("blur", () => (enterDownAt = 0));

function openConfirm() {
  if (talking || !game || game.status !== "playing") return;
  if (!box.value.trim()) { notice((s) => s.empty); box.focus(); return; }
  confirmAt = performance.now();
  say($("#confirm-text"), (s) => s.confirm(game.turns_left));
  confirmBox.hidden = false; $("#foot").hidden = true;
  $("#composer").classList.add("asking");
  $("#say").textContent = `${t().confirm(game.turns_left)} ${t().confirmHint}`;
  if (matchMedia("(pointer: fine)").matches) box.focus();
  toBottom();
}
function closeConfirm(refocus) {
  if (confirmBox.hidden) return;
  confirmBox.hidden = true; $("#foot").hidden = false;
  $("#composer").classList.remove("asking");
  if (refocus) box.focus(); // the caret stays where it was
}
function confirmSend() {
  if (confirmBox.hidden || talking || performance.now() - confirmAt < CONFIRM_GUARD_MS) return;
  const text = box.value.trim();
  closeConfirm();
  if (text) { foldCase(innerWidth < 960); send(text); }
}
box.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !confirmBox.hidden) { e.preventDefault(); return closeConfirm(true); }
  if (e.key !== "Enter" || e.shiftKey || e.isComposing || e.keyCode === 229) return;
  e.preventDefault();
  if (!freshEnter) return;
  confirmBox.hidden ? openConfirm() : confirmSend();
});
box.addEventListener("input", () => { closeConfirm(); grow(); paintCount(); });
$("#composer").addEventListener("submit", (e) => { e.preventDefault(); openConfirm(); });
for (const b of [$("#send"), $("#confirm-yes")]) b.addEventListener("keydown", (e) => { if (e.key === "Enter" && !freshEnter) e.preventDefault(); });
$("#confirm-yes").addEventListener("click", (e) => { if (e.detail < 2) confirmSend(); });
$("#confirm-no").addEventListener("click", () => closeConfirm(true));
confirmBox.addEventListener("keydown", (e) => { if (e.key === "Escape") closeConfirm(true); });

function grow() { box.style.height = "auto"; box.style.height = `${Math.min(box.scrollHeight, innerHeight * 0.2)}px`; paintCount(); }
function paintCount() {
  const n = box.value.length;
  $("#count").textContent = `${n}/${config.max_chars}`;
  $("#count").classList.toggle("near", n > config.max_chars * 0.9);
}
function paintComposer() {
  box.maxLength = config.max_chars;
  box.readOnly = talking; $("#send").disabled = talking;
  $("#composer").classList.toggle("locked", talking);
  box.placeholder = talking ? t().waiting : t().placeholder;
  paintCount();
}

/* ---------- endings ---------- */

function paintEnd() {
  const s = t(), won = game.status === "won";
  if (won) {
    $("#win-lead").textContent = s.winLead(game.name);
    $("#gift-title").textContent = game.gift?.title[lang] || "";
    $("#gift-note").textContent = game.gift?.note[lang] || "";
    $("#gift-code").textContent = game.gift?.code || "";
    $("#copy-text").textContent = s.copy;
  } else {
    const time = game.status === "lost_time";
    $("#lost-title").textContent = time ? s.lostTimeTitle : s.lostTurnsTitle;
    $("#lost-text").textContent = time ? s.lostTime : s.lostTurns;
    $("#lost-trust").textContent = s.finalTrust(game.trust);
    scene.setSign(time ? s.signTime : s.signTurns);
  }
}

async function end(atOnce) {
  const mine = run;
  hurry(false); closeConfirm();
  if (game.status === "won") {
    scene.force(0.93); scene.setMood("happy"); scene.setGift(true);
    $("#composer").hidden = true;
    await wait(atOnce ? 300 : 2600);
    if (mine !== run) return;
    $("#flash").classList.add("on");
    await wait(scene.reduced.matches ? 0 : 520);
    if (mine !== run) return;
    paintEnd();
    goInside(true);
    $("#flash").classList.remove("on");
    $("#win-title").focus({ preventScroll: true });
    $("#say").textContent = `${t().winTitle}. ${t().winLead(game.name)}`;
  } else {
    await wait(atOnce || game.status === "lost_time" ? 200 : 1900);
    if (mine !== run) return;
    scene.force(0); sound.slam();
    await wait(atOnce || scene.reduced.matches ? 0 : 420);
    if (mine !== run) return;
    scene.setLit(false); scene.setTurns(game.turns_total, 0);
    paintEnd();
    $("#composer").hidden = true; $("#lost").hidden = false;
    toBottom();
    $("#lost-title").focus({ preventScroll: true });
    $("#say").textContent = `${$("#lost-title").textContent}. ${$("#lost-text").textContent}`;
  }
  startIdle();
  loadRanking();
}

function goInside(on) {
  root.classList.toggle("won", on);
  scene.setInside(on); snow.indoors(on);
  $("#win").hidden = !on;
  if (on) $("#screen-play").hidden = true;
}

$("#present").innerHTML = bigGift();
$("#unwrap").addEventListener("click", async () => {
  const mine = run;
  $("#present").classList.add("open");
  $("#unwrap").hidden = true;
  sound.chime();
  const r = $("#present").getBoundingClientRect();
  await wait(scene.reduced.matches ? 0 : 380);
  if (mine !== run) return;
  snow.burst(r.left + r.width / 2, r.top + r.height * 0.4);
  await wait(scene.reduced.matches ? 0 : 350);
  if (mine !== run) return;
  $("#present").classList.add("done");
  $("#ticket").hidden = false; $("#win-actions").hidden = false;
  $("#say").textContent = `${$("#gift-title").textContent}. ${t().codeLabel} ${$("#gift-code").textContent}`;
  $("#ticket").scrollIntoView({ block: "nearest" });
});

// navigator.clipboard does not exist on plain http, which is how phones arrive.
$("#copy").addEventListener("click", async () => {
  const code = $("#gift-code"), s = t();
  let ok = false;
  try { if (navigator.clipboard) { await navigator.clipboard.writeText(code.textContent); ok = true; } } catch { /* fall back */ }
  if (!ok) {
    const range = document.createRange();
    range.selectNodeContents(code);
    getSelection().removeAllRanges(); getSelection().addRange(range);
    try { ok = document.execCommand("copy"); } catch { /* leave it selected */ }
  }
  $("#copy-text").textContent = ok ? s.copied : s.copyManual;
  $("#say").textContent = $("#copy-text").textContent;
});

/* ---------- ranking ---------- */

function addPiece(parent, tag, cls, text) { const el = make(tag, cls, text); parent.append(el); return el; }

async function loadRanking() {
  const id = game && game.status !== "playing" ? game.id : null, mine = run;
  try {
    const r = await fetch(`/api/ranking${id ? `?game=${id}` : ""}`, { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    const data = await r.json();
    if (mine !== run) return;
    rank = data;
  } catch {
    if (mine !== run) return;
    rank ||= { entries: [], total: 0, you: null, failed: true };
  }
  paintRanking();
}

function openRanking() {
  rankFrom = { screen: root.dataset.screen, won: root.classList.contains("won") };
  if (rankFrom.won) { root.classList.remove("won"); $("#win").hidden = true; }
  snow.indoors(false);
  scene.setPodium(true);
  show("ranking");
  $("#ranking-title").focus({ preventScroll: true });
  $("#rows").scrollTop = 0;
  if (rank) paintRanking();
  loadRanking();
  clearInterval(rankTimer);
  rankTimer = setInterval(() => { if (!document.hidden) loadRanking(); }, RANK_REFRESH_MS);
}
function leaveRanking() {
  clearInterval(rankTimer); rankTimer = 0; rankFrom = null;
  scene.setPodium(false);
}
function closeRanking() {
  const from = rankFrom || { screen: "start" };
  leaveRanking();
  show(from.screen);
  if (from.won) { goInside(true); $("#win-title").focus({ preventScroll: true }); }
}

function paintRanking() {
  const s = t(), { entries, total, you, failed } = rank;
  // one line on the end screens; the ranking keeps a student's best game, which may be an earlier one
  const older = !!you && !!game && (you.trust !== game.trust || you.won !== (game.status === "won"));
  document.querySelectorAll("[data-your-rank]").forEach((el) => {
    el.textContent = you && total ? s.yourRank(you.rank, total, older) : "";
    el.hidden = !el.textContent || !game || game.status === "playing";
  });
  $("#ranking-sub").textContent = failed ? s.rankingFailed : s.rankingSub(total);
  $("#ranking-back-text").textContent = rankFrom && rankFrom.screen === "play" ? s.backToGame : s.toStart;
  const mine = (e) => !!you && e.rank === you.rank;

  $("#podium").replaceChildren(...[0, 1, 2].map((i) => {
    const e = entries[i], li = make("li", `box place${i + 1}${e ? "" : " free"}${e && mine(e) ? " mine" : ""}`);
    const tag = addPiece(li, "div", "tag");
    addPiece(tag, "b", "", String(i + 1));
    addPiece(tag, "span", "name", e ? e.name : s.free);
    if (e) addPiece(tag, "small", "", e.won ? s.used(e.messages, clock(e.seconds)) : `${s.trustWord} ${e.trust}/100`);
    if (e && mine(e)) addPiece(li, "span", "you-tag", s.youTag);
    return li;
  }));

  const rest = entries.slice(3), top = $("#rows").scrollTop;
  $("#rows").replaceChildren(...rest.map((e) => row("li", e, mine(e))));
  $("#rows").hidden = !rest.length; $("#rows").scrollTop = top;
  const outside = you && !entries.some(mine);
  $("#you-row").hidden = !outside;
  if (outside) $("#you-row").replaceChildren(row("div", you, true));
  $("#rank-empty").hidden = failed || rest.length > 0 || !!outside;
  $("#rank-empty").textContent = total ? s.rankingShort : s.rankingEmpty;

  function row(tag, e, me) {
    const el = make(tag, `row${me ? " mine" : ""}`);
    addPiece(el, "b", "", `${e.rank}.`);
    const who = addPiece(el, "div", "who"), line = addPiece(who, "span", "name", e.name);
    if (me) addPiece(line, "em", "", s.youTag);
    addPiece(who, "small", "", `${s.used(e.messages, clock(e.seconds))}${e.won ? `, ${s.wonTag}` : ""}`);
    const meter = addPiece(el, "div", "meter");
    meter.setAttribute("aria-hidden", "true");
    for (let i = 1; i <= 10; i++) addPiece(meter, "i", e.trust >= i * 10 ? "on" : "");
    const n = addPiece(el, "span", "trust");
    addPiece(n, "span", "sr", s.trustWord + " "); n.append(String(e.trust));
    return el;
  }
}
document.querySelectorAll("[data-ranking]").forEach((b) => b.addEventListener("click", openRanking));
$("#ranking-back").addEventListener("click", closeRanking);

/* ---------- shared computer: an abandoned end screen clears itself ---------- */

let idleTimer = 0, idleFor = 0, lastTick = 0;
const active = () => { if (idleTimer) { idleFor = 0; $("#reset").hidden = true; } };
function startIdle() {
  stopIdle();
  idleFor = 0; lastTick = performance.now();
  idleTimer = setInterval(() => {
    const now = performance.now();
    if (!document.hidden) idleFor += Math.min(1500, now - lastTick); // a phone in a pocket is not counted
    lastTick = now;
    const left = Math.ceil((IDLE_MS - idleFor) / 1000);
    if (left <= 0) return goStart(true);
    if (left <= COUNTDOWN_S) { $("#reset").hidden = false; $("#reset-text").textContent = t().resetIn(left); }
  }, 500);
}
function stopIdle() { clearInterval(idleTimer); idleTimer = 0; $("#reset").hidden = true; }
for (const e of ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"]) addEventListener(e, active, { passive: true });

/* ---------- wiring ---------- */

$("#start-form").addEventListener("submit", (e) => {
  e.preventDefault();
  playerName = $("#name").value.trim().replace(/\s+/g, " ").slice(0, 40);
  const number = $("#number").value.replace(/\s/g, "");
  const wrong = !playerName ? ["#name", "nameMissing"] : !/^[0-9]{5,15}$/.test(number) ? ["#number", "numberMissing"] : null;
  $("#field-problem").hidden = !wrong;
  if (wrong) { say($("#field-problem"), (s) => s[wrong[1]]); $(wrong[0]).focus(); return; }
  session.set(KEY.number, number);
  goRules();
});
for (const id of ["#name", "#number"]) $(id).addEventListener("input", () => { $("#field-problem").hidden = true; });
$("#rules-back").addEventListener("click", () => { show("start"); $("#name").focus({ preventScroll: true }); });
$("#knock").addEventListener("click", startGame);
document.querySelectorAll("[data-again]").forEach((b) => b.addEventListener("click", startGame));
document.querySelectorAll("[data-new]").forEach((b) => b.addEventListener("click", () => goStart(true)));
document.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => setLang(b.dataset.lang, true)));
$("#sound").addEventListener("click", () => { if (sound.toggle(!sound.on)) sound.knock(); labelSound(); });
addEventListener("pointermove", (e) => scene.look(e.clientX, e.clientY), { passive: true });
box.addEventListener("focus", () => setTimeout(() => { fit(); toBottom(); }, 250));

// Keep the layout inside what is really visible, so the phone keyboard never covers the composer.
function fit() {
  const vv = window.visualViewport, h = vv ? vv.height : innerHeight;
  root.style.setProperty("--app-h", `${Math.round(h)}px`);
  root.style.setProperty("--app-top", `${Math.round(vv ? vv.offsetTop : 0)}px`);
  root.classList.toggle("tight", innerWidth < 960 && h < 560 && root.dataset.screen === "play");
  // Phones have no room for the door beside the rules: he looks out of a round window instead.
  const peephole = innerWidth < 960 && root.dataset.screen === "rules";
  root.classList.toggle("peephole", peephole);
  if (peephole || ["start", "rules"].includes(root.dataset.screen)) scene.force(peephole ? 0.86 : null);
  if (root.dataset.screen === "play") toBottom();
}
(window.visualViewport || window).addEventListener("resize", fit);
window.visualViewport?.addEventListener("scroll", fit);

async function boot() {
  scene.setTurns(config.turns, config.turns);
  scene.setTrust(10);
  setLang(lang);
  fit();
  for (;;) {
    try {
      const r = await fetch("/api/config");
      if (r.ok) { config = await r.json(); break; }
    } catch { /* server not up yet */ }
    await wait(2000);
  }
  if (!game) { scene.setTurns(config.turns, config.turns); clockBase.left = config.seconds; }
  setLang(lang);
  resume();
}
boot();
