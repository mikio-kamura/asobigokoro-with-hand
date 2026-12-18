import { PEOPLE, WORDS, GRASPS, HAND_MAME, BOOK, ERASE_PAGE, LAYERS, REFS } from "./content.js";
import { startHand } from "./hand.js";
import { BASE } from "./base.js";

const VER = +document.body.dataset.version || 1;
const V2 = VER >= 2;
const ANNOT = VER >= 3;

for (const weight of [500, 900]) {
  const face = new FontFace("Zen Kaku Gothic New", `url(${BASE}fonts/zen-kaku-gothic-new-${weight}.woff2) format("woff2")`, { weight: String(weight), display: "swap" });
  document.fonts.add(face);
  face.load().catch(() => {});
}

const MODES = [
  {
    id: "grip", label: "にぎる", sub: "遊びとは",
    title: "遊びとは", lead: "握るたびに、誰かの定義をつかむ",
    frames: 16, src: i => `${BASE}img/grip/${i}.png`, cutout: true,
    sizes: [[799,1163],[802,1163],[800,1163],[760,1117],[743,1082],[739,1053],[709,932],[706,924],
            [704,924],[680,909],[679,921],[692,924],[683,903],[702,860],[702,866],[659,837]],
    dir: +1, accent: "var(--red)",
  },
  {
    id: "point", label: "さす", sub: "ひと",
    title: "ひと", lead: "指した先の人を読む",
    frames: 8, src: i => `${BASE}img/point-cut/${i}.png`,
    dir: -1, accent: "var(--blue)",
  },
  {
    id: "snip", label: "きる", sub: "ことば",
    title: "ことば", lead: "ひらいて、とじて、ことばを切りだす",
    frames: 14, src: i => `${BASE}img/snip-cut-ana/${i}.png`,
    dir: +1, accent: "var(--red)",
  },
  {
    id: "flip", label: "めくる", sub: "ほん",
    title: "ほん", lead: "めくるたびに、遊戯論の一頁",
    frames: 12, src: i => `${BASE}img/flip-cut/${i}.png`,
    dir: -1, accent: "var(--red)",
  },
  {
    id: "erase", label: "けす", sub: "あなあけ", hand: "point",
    title: "けす", lead: "指をさしきるたびに、ことばが一つ消える",
    frames: 8, src: i => `${BASE}img/point-cut/${i}.png`,
    dir: -1, accent: "var(--ink)",
  },
  {
    id: "write", label: "かく", sub: "あなうめ", hand: "point",
    title: "かく", lead: "左から右へ動かすと、空いたところに書きもどす",
    frames: 8, src: i => `${BASE}img/point-cut/${i}.png`,
    rev: true,
    dir: +1, accent: "var(--blue)",
  },
  {
    id: "count", label: "かぞえる", sub: "0〜5", hand: "grip",
    title: "かぞえる", lead: "ひらいた指の数で、時代を切りかえる",
    frames: 72, src: i => `${BASE}img/count-72/${i}.png`, cutout: true,
    sizes: Array.from({ length: 72 }, () => [761, 1069]),
    dir: +1, accent: "var(--red)",
  },
];

const POINT_TIPS = [[500,250],[465,250],[412,260],[352,270],[308,290],[278,310],[255,330],[240,350]];
const pointAngle = f => -90 - 50 * f / 7;
const MARK_Y = 110;

const FLIP_TIPS = [[610,425],[480,415],[418,418],[342,426],[284,428],[202,460],
                   [160,457],[123,469],[97,465],[81,484],[79,473],[84,472]];

const SNIP_KEYS = [
  { f: 0,  pivot: [275, 598], up: -142, lo: -142 },
  { f: 6,  pivot: [299, 551], up: -109, lo: -137 },
  { f: 13, pivot: [343, 472], up: -93,  lo: -146 },
];
const BLADE_POSE = [
  [125.0, 491.2, 0.7894, 0.6139], [131.0, 465.8, 0.7516, 0.6596],
  [142.0, 455.7, 0.7507, 0.6606], [152.0, 449.3, 0.7459, 0.6660],
  [162.0, 438.7, 0.7486, 0.6630], [169.0, 440.9, 0.7863, 0.6178],
  [171.0, 438.1, 0.8019, 0.5975], [181.0, 422.2, 0.8000, 0.6000],
  [181.0, 414.1, 0.8057, 0.5924], [190.0, 404.7, 0.8099, 0.5865],
  [190.0, 407.1, 0.8288, 0.5595], [193.0, 408.3, 0.8412, 0.5408],
  [212.0, 398.9, 0.8074, 0.5900], [217.0, 392.2, 0.8064, 0.5914],
];
const BLADE_W = [[-2, 0], [4, 6], [10, 10], [20, 13], [105, 30], [180, 45]];
const RIBBON = { at: 85, width: 70, seg: 230 };

const edge = () => matchMedia("(max-width: 820px)").matches ? 0.18 : m.id === "count" ? 0.12 : 0.3;

const $ = id => document.getElementById(id);
const body = document.body;
const photo = $("photo"), under = $("under"), over = $("over"), marks = $("marks");
const ono = $("ono"), card = $("card"), pile = $("pile"), frameEl = $("frame"), mame = $("mame"), book = $("book");
const sheet = Object.assign(document.createElement("section"), { className: "book sheet", hidden: true });
$("stage").before(sheet);
if (ANNOT) frameEl.append(mame);
const panel = $("panel"), scrim = $("scrim"), panelBody = $("panelBody");

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = v => Math.max(0, Math.min(1, v));
const person = id => PEOPLE.find(x => x.id === id);
const word = id => WORDS.find(x => x.id === id);

let layer = 0;
try { layer = Math.max(0, Math.min(5, +localStorage.getItem("te-layer") || 0)); } catch {}
const inLayer = l => layer === 0 || l === layer;
const layerPeople = () => PEOPLE.filter(pe => inLayer(pe.layer));
const layerWords = () => WORDS.filter(wd => inLayer(person(wd.by[0]).layer));
const layerGrasps = () => GRASPS.filter(g => inLayer(person(g.by).layer));
const layerPages = () => BOOK.filter(b => inLayer(b.layer));
const coarse = matchMedia("(pointer: coarse)").matches;

let m = MODES[0];
let p = 0;
let frame = -1;
let armed = true;
let graspIdx = 0;
let cutCount = 0;
let lastCut = 0;
let fed = 1;
let mameIdx = 0;
let pageIdx = 0;
let countN = -1;
let countLocked = false;
let lastTurn = 0;

const layerInd = Object.assign(document.createElement("button"), { className: "layer-ind", title: "かぞえる で層を切りかえる" });
$("logo").after(layerInd);

const tabs = $("tabs");
for (const mo of MODES) {
  const b = document.createElement("button");
  b.className = "tab"; b.dataset.id = mo.id;
  b.innerHTML = `${mo.label}<small>${mo.sub}</small>`;
  b.addEventListener("click", () => select(mo.id));
  tabs.append(b);
}
layerInd.addEventListener("click", () => select("count"));
for (const el of document.querySelectorAll(".top, .card, .mame, .pile, .panel, .scrim"))
  el.addEventListener("pointermove", e => { if (!(el === card && m.id === "count" && !coarse)) e.stopPropagation(); });

const imgs = {};
for (const mo of MODES) {
  imgs[mo.id] = Array.from({ length: mo.frames }, (_, i) => {
    const im = new Image();
    im.src = mo.src(i + 1);
    im.draggable = false; im.alt = "";
    if (mo.cutout) im.style.width = (mo.sizes[i][0] / 802 * 100) + "%";
    return im;
  });
}

function select(id) {
  m = MODES.find(x => x.id === id);
  body.dataset.mode = m.id;
  for (const b of tabs.children) b.setAttribute("aria-pressed", b.dataset.id === id);
  document.documentElement.style.setProperty("--accent", m.accent);
  $("modeTitle").innerHTML = `<b>${m.title}</b>${m.lead}`;
  $("hint").textContent = (coarse ? "指で左右になぞる" : "カーソルを左右に動かす")
    + (m.id === "point" ? (coarse ? " ・ 名前をタップでひらく" : " ・ クリックでひらく") : "")
    + (m.id === "snip" ? " ・ 落ちたことばをクリック" : "")
    + (m.id === "flip" ? " ・ 赤と青の字をクリック" : "")
    + (m.id === "erase" ? " ・ 赤字が消えて空欄になる" : "")
    + (m.id === "write" ? " ・ 右へ動かすほど空欄に書ける" : "")
    + (m.id === "count" ? " ・ クリックで、その数に決める" : "");
  if (handOn) $("hint").textContent = HAND_HINT[m.id];
  handP = null; fingerHist = []; spreadHist = []; countHist = []; eraseX = null; eraseP = 0;

  photo.className = "photo " + (m.cutout ? "cutout" : "full");
  photo.replaceChildren();
  const holder = m.cutout ? Object.assign(document.createElement("div"), { className: "box" }) : photo;
  if (m.cutout) photo.append(holder);
  imgs[m.id].forEach(im => { im.classList.remove("on"); holder.append(im); });

  card.hidden = true;
  mame.hidden = true; mameIdx = 0; mameHtml = "";
  pile.replaceChildren();
  marks.replaceChildren();
  armed = true; frame = -1; cutCount = 0; fed = 1;
  abandonWriting();
  countN = -1;
  countLocked = false;
  if (id === "count") p = (5 - layer + 0.5) / 6;
  book.hidden = m.id !== "flip";
  sheet.hidden = m.id !== "erase" && m.id !== "write";
  if (m.id === "flip") { pageIdx = 0; renderPage(); }
  if (!sheet.hidden && sheetLayer !== layer) renderErasePage();
  if (m.id === "point") buildMarks();
  render();
}

function onMove(clientX) {
  if (handOn) return;
  if (!panel.hidden) return;
  if (m.id === "count" && countLocked) return;
  const e = edge(), raw = clamp01((clientX / window.innerWidth - e) / (1 - e * 2));
  p = m.dir > 0 ? raw : 1 - raw;
  step();
  render();
}
window.addEventListener("pointermove", e => onMove(e.clientX));
window.addEventListener("pointerdown", e => { if (e.target.closest(".top, .card, .pile, .book, .panel, .scrim, .mark")) return; onMove(e.clientX); });

$("stage").addEventListener("click", () => {
  if (m.id === "point" && !coarse) open("hito", pointed().id);
  if (m.id === "count") { countLocked = !countLocked; showCount(countN); render(); }
});

function step() {
  if (m.id === "grip") {
    if (armed && p >= 0.92) { armed = false; showGrasp(); }
    if (p <= 0.2) armed = true;
  } else if (m.id === "point") {
    if (armed && p >= 0.92) { armed = false; showMame(); }
    if (p <= 0.2) armed = true;
  } else if (m.id === "snip") {
    if (p >= 0.8) armed = false;
    if (!armed && p <= 0.15) { armed = true; snip(); showMame(); }
  } else if (m.id === "flip" || m.id === "erase") {
    if (armed && p >= 0.92) { armed = false; m.id === "flip" ? turnPage() : eraseNext(); showMame(); }
    if (p <= 0.2) armed = true;
  } else if (m.id === "write") {
    stepWrite();
  } else if (m.id === "count") {
    if (armed && p >= 0.92) { armed = false; showMame(); }
    if (p <= 0.2) armed = true;
  }
}

const HAND_HINT = {
  grip:  "手をひらく・にぎる",
  point: "人差し指を左右に ・ つまむと、その人がひらく",
  snip:  "人差し指と中指をひらいて、とじて、チョキチョキ",
  flip:  "人差し指を右から左へ払うと、めくれる",
  erase: "人差し指を左右に小さく、ごしごし。左へ動くたびに1つ消える",
  write: "人差し指を左から右へ。空欄に書ける",
  count: "指を1本ずつ立てる・折る ・ つまむと、その数に決める",
};
let handOn = false, stopHand = null, handP = null, fingerHist = [], wasPinch = false;
let spreadHist = [];
let countHist = [];
const ERASE_STROKE = 0.1;
let eraseX = null, eraseP = 0;

function onHand(h) {
  if (!h) { wasPinch = false; eraseX = null; return; }
  const pinchStart = h.pinch && !wasPinch;
  wasPinch = h.pinch;
  if (!panel.hidden) { if (pinchStart) closePanel(); return; }

  let target;
  if (m.id === "grip") target = h.close;
  else if (m.id === "snip") {
    spreadHist = [...spreadHist, h.spread].slice(-90);
    const lo = Math.min(12, ...spreadHist), hi = Math.max(24, ...spreadHist), R = hi - lo;
    target = clamp01((h.spread - lo - R * 0.15) / (R * 0.7));
  }
  else if (m.id === "count") {
    if (pinchStart) {
      if (!countLocked && countHist.length) { p = handP = countHist[0]; render(); }
      countLocked = !countLocked; showCount(countN); countHist = [];
    }
    if (countLocked || h.pinch) { render(); return; }
    const n = Math.round(h.open), d = h.open - n;
    const s = n + Math.sign(d) * 0.5 * (2 * Math.abs(d)) ** 1.5;
    target = clamp01((5.5 - s) / 6);
    countHist = [...countHist, handP ?? target].slice(-12);
  } else if (m.id === "erase") {
    if (eraseX != null) eraseP = clamp01(eraseP + (eraseX - h.x) / ERASE_STROKE);
    eraseX = h.x;
    target = eraseP;
  } else {
    const raw = clamp01((h.x - 0.2) / 0.6);
    target = m.dir > 0 ? raw : 1 - raw;
  }
  handP = handP == null ? target : handP + (target - handP) * 0.5;
  p = handP;
  step();
  render();
  if (pinchStart && m.id === "point") open("hito", pointed().id);
}

let camOk = false;
const camNote = $("camNote");

async function toggleHand() {
  const btn = $("handBtn");
  if (handOn) {
    stopHand?.(); stopHand = null; handOn = false;
    btn.textContent = "✋ 手でうごかす"; btn.classList.remove("on");
    select(m.id);
    return;
  }
  if (!camOk) { camNote.hidden = !camNote.hidden; return; }
  handOn = true;
  btn.textContent = "手をやめる"; btn.classList.add("on");
  select(m.id);
  try { stopHand = await startHand(onHand); }
  catch (e) {
    console.error(e);
    handOn = false; btn.textContent = "✋ 手でうごかす"; btn.classList.remove("on");
    alert(e?.userMessage || "カメラか、手の読みとりが使えませんでした");
    select(m.id);
  }
}
$("handBtn").addEventListener("click", e => { e.stopPropagation(); toggleHand(); });
$("handBtn").addEventListener("pointermove", e => e.stopPropagation());
for (const ev of ["click", "pointermove", "pointerdown"]) camNote.addEventListener(ev, e => e.stopPropagation());
$("camGo").addEventListener("click", () => { camOk = true; camNote.hidden = true; toggleHand(); });
$("camNo").addEventListener("click", () => { camNote.hidden = true; });

const svg = (tag, attrs, text) => {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const k in attrs) el.setAttribute(k, attrs[k]);
  if (text) el.textContent = text;
  return el;
};

function render() {
  const f = Math.min(m.frames - 1, Math.floor(p * m.frames));
  const shown = m.rev ? m.frames - 1 - f : f;
  if (f !== frame) {
    imgs[m.id].forEach((im, i) => im.classList.toggle("on", i === shown));
    frame = f;
    if (m.id === "point") showPointed();
  }
  under.replaceChildren(); over.replaceChildren();
  ono.textContent = ""; ono.style.cssText = "";
  ({ grip: drawGrip, point: drawPoint, snip: drawSnip, flip: drawFlip, erase: drawErase, write: drawWrite, count: drawCount })[m.id](f);
  drawLeader(shown);
}

function setOno(text, x, y, size, color = "var(--accent)", rot = 0) {
  ono.textContent = text;
  ono.style.left = (x / 750 * 100) + "%";
  ono.style.top = (y / 1000 * 100) + "%";
  ono.style.fontSize = `calc(var(--fh) * ${size})`;
  ono.style.color = color;
  ono.style.transform = `translate(-50%, -50%) rotate(${rot}deg)`;
  ono.style.marginLeft = "";
  const r = ono.getBoundingClientRect(), pad = 8;
  const push = r.right > innerWidth - pad ? innerWidth - pad - r.right : r.left < pad ? pad - r.left : 0;
  if (push) ono.style.marginLeft = push + "px";
  ono.style.marginTop = "";
  if (narrow() && r.top < 100) ono.style.marginTop = (100 - r.top) + "px";
}

function popCard(html) {
  card.innerHTML = html;
  card.hidden = false;
  card.style.animation = "none"; void card.offsetWidth; card.style.animation = "";
}

function onoTop(y) {
  ono.style.marginTop = "";
  ono.style.marginTop = (y - ono.getBoundingClientRect().top) + "px";
}

function drawGrip() {
  const t = Math.pow(p, 0.8);
  under.append(svg("circle", { cx: lerp(360, 470, t), cy: lerp(470, 440, t), r: lerp(330, 190, t), fill: "var(--red)" }));
  if (p < 0.4)      setOno("ぱっ", 540, 160, lerp(0.11, 0.05, p / 0.4), "var(--ink)", -8);
  else if (p > 0.6) setOno("ぎゅっ", 400, 150, lerp(0.05, 0.11, (p - 0.6) / 0.4), "var(--ink)", 6);
  if (narrow() && p < 0.4) {
    const im = photo.querySelector("img.on");
    if (im) onoTop(Math.max(im.getBoundingClientRect().top - ono.getBoundingClientRect().height - 4,
                            card.hidden ? 100 : card.getBoundingClientRect().bottom + 6));
  }
}

function showGrasp() {
  const list = layerGrasps();
  const g = list[graspIdx % list.length];
  const who = person(g.by);
  popCard(`
    <p class="card-no">つかんだ ${graspIdx % list.length + 1} / ${list.length}</p>
    <p class="card-quote">${g.t}</p>
    <p class="card-by">── ${who.name}　${who.book}</p>
    <button class="card-go" data-hito="${who.id}">${who.name}を読む →</button>`);
  graspIdx++;
  showMame();
}

const MAME_AT = {
  grip:  { at: [-40, 400], side: "left" },
  point: { at: [700, 500], side: "right" },
  snip:  { at: [-100, 280], side: "left" },
  flip:  { at: [700, 560], side: "right" },
  erase: { at: [700, 560], side: "right" },
  write: { at: [700, 560], side: "right" },
  count: { at: [760, 800], side: "right" },
};
function mameAnchor(f) {
  if ((m.hand || m.id) === "grip") return [lerp(380, 450, p), lerp(600, 560, p)];
  if ((m.hand || m.id) === "point") {
    const [x, y] = POINT_TIPS[f], a = pointAngle(f) * Math.PI / 180;
    return [x - Math.cos(a) * 110, y - Math.sin(a) * 110];
  }
  if (m.id === "flip") { const [x, y] = FLIP_TIPS[f]; return [x + 150, y + 90]; }
  return snipPose(f).pivot;
}

const narrow = () => matchMedia("(max-width: 820px)").matches;
let mameHtml = "";

function showMame() {
  if (!V2 || m.id !== "grip") return;
  if (narrow() && (!book.hidden || !sheet.hidden)) return;
  const list = HAND_MAME[m.id];
  mameHtml = `<p class="mame-no">手のまめ ${mameIdx % list.length + 1} / ${list.length}</p><p class="mame-text">${list[mameIdx % list.length]}</p>`;
  mameIdx++;
  mame.innerHTML = mameHtml;
  if (narrow()) {
    if (mame.parentNode !== document.body) document.body.append(mame);
    mame.className = "mame strip"; mame.style.left = mame.style.top = "";
    mame.hidden = false;
    mame.style.animation = "none"; void mame.offsetWidth; mame.style.animation = "";
    return;
  }
  if (ANNOT) {
    if (mame.parentNode !== frameEl) frameEl.append(mame);
    mame.className = `mame annot ${MAME_AT[m.id].side}`;
  } else {
    mame.className = "mame boxed";
  }
  mame.hidden = false;
  mame.style.animation = "none"; void mame.offsetWidth; mame.style.animation = "";
  render();
}

function placeMame() {
  const { at, side } = MAME_AT[m.id];
  const r = frameEl.getBoundingClientRect();
  const sx = r.width / 750, sy = r.height / 1000;
  const w = mame.offsetWidth, h = mame.offsetHeight, pad = 16;
  let px = r.left + at[0] * sx, py = r.top + at[1] * sy;
  if (side === "left") px = Math.min(Math.max(px, pad + w), innerWidth - pad);
  else                 px = Math.max(Math.min(px, innerWidth - pad - w), pad);
  py = Math.min(Math.max(py, 84), innerHeight - pad - h + 12);
  const placed = [(px - r.left) / sx, (py - r.top) / sy];
  mame.style.left = (placed[0] / 750 * 100) + "%";
  mame.style.top = (placed[1] / 1000 * 100) + "%";
  return { at: placed, side };
}

function drawLeader(f) {
  if (!ANNOT || mame.hidden || narrow()) return;
  const [ax, ay] = mameAnchor(f);
  const { at, side } = placeMame();
  const ex = at[0] + (side === "left" ? 14 : -14);
  over.append(svg("polyline", { points: `${ax},${ay} ${lerp(ax, ex, .6)},${at[1]} ${ex},${at[1]}`,
    fill: "none", stroke: "var(--ink)", "stroke-width": 2.5 }));
  over.append(svg("circle", { cx: ax, cy: ay, r: 9, fill: "var(--yellow)", stroke: "var(--ink)", "stroke-width": 2.5 }));
}

function hit(i) {
  const [x, y] = POINT_TIPS[i];
  const a = pointAngle(i) * Math.PI / 180;
  const t = (MARK_Y - y) / Math.sin(a);
  return [x + Math.cos(a) * t, MARK_Y];
}

const pointable = () => (LAYERS[layer].point || layerPeople().map(x => x.id)).slice(0, 8).map(person);
const pointIndex = f => Math.floor(Math.max(0, f) * pointable().length / 8);
const pointed = () => pointable()[pointIndex(frame)];
const markFrame = i => Math.floor((i + 0.5) * 8 / pointable().length);

function buildMarks() {
  pointable().forEach((pe, i) => {
    const [x, y] = hit(markFrame(i));
    const el = document.createElement("a");
    el.className = "mark"; el.href = `#hito/${pe.id}`; el.textContent = pe.name;
    el.style.setProperty("--len", [...pe.name].length);
    el.style.left = (x / 750 * 100) + "%";
    el.style.top = (y / 1000 * 100) + "%";
    el.dataset.id = pe.id;
    el.addEventListener("click", e => e.stopPropagation());
    marks.append(el);
  });
}

function showPointed() {
  const pe = pointed();
  for (const el of marks.children) el.classList.toggle("on", el.dataset.id === pe.id);
  popCard(`
    <p class="card-no">ゆびさした先</p>
    <p class="card-name">${pe.name}<small>${pe.en}</small></p>
    <p class="card-q">${pe.q}</p>
    <span class="card-go">${coarse ? "名前をタップで読む" : "クリックで読む"} →</span>`);
}

function drawPoint(f) {
  const [x, y] = POINT_TIPS[f];
  const [ex, ey] = hit(markFrame(pointIndex(f)));
  over.append(svg("line", { x1: x, y1: y, x2: ex, y2: ey, stroke: "var(--blue)", "stroke-width": 10, "stroke-linecap": "round" }));
  over.append(svg("circle", { cx: x, cy: y, r: 14, fill: "var(--blue)" }));
  over.append(svg("circle", { cx: ex, cy: ey, r: 9, fill: "var(--blue)" }));
}

function snipPose(f) {
  let i = 0;
  while (i < SNIP_KEYS.length - 2 && f > SNIP_KEYS[i + 1].f) i++;
  const a = SNIP_KEYS[i], b = SNIP_KEYS[i + 1];
  const t = clamp01((f - a.f) / (b.f - a.f));
  const pivot = [lerp(a.pivot[0], b.pivot[0], t), lerp(a.pivot[1], b.pivot[1], t)];
  const mid = lerp((a.up + a.lo) / 2, (b.up + b.lo) / 2, t);
  const [tx, ty, ux, uy] = BLADE_POSE[Math.max(0, Math.min(BLADE_POSE.length - 1, Math.round(f)))];
  const nx = uy, ny = -ux;
  const [s0, w0] = BLADE_W[BLADE_W.length - 3], [s1, w1] = BLADE_W[BLADE_W.length - 2];
  const sd = RIBBON.at, w = w0 + (w1 - w0) * (sd - s0) / (s1 - s0);
  const cut = [tx + ux * sd + nx * w, ty + uy * sd + ny * w];
  return { cut, pivot, along: mid + 90 };
}

function drawSnip(f) {
  const { cut, along } = snipPose(f);
  const W = RIBBON.width, S = RIBBON.seg;
  fed = armed ? Math.max(fed, clamp01((p - 0.15) / 0.65)) : 1;
  const back = (1 - fed) * S;
  const g = svg("g", { transform: `translate(${cut[0]} ${cut[1]}) rotate(${along}) translate(${back} 0)` });
  g.append(svg("rect", { x: -S, y: -W / 2, width: S + 4000, height: W, fill: "var(--red)" }));
  for (let k = 0; k < 14; k++) {
    const list = layerWords();
    const wd = list[(cutCount + k) % list.length];
    g.append(svg("text", { x: -S / 2 + k * S, y: 0, "text-anchor": "middle", "dominant-baseline": "central",
      fill: "#fff", "font-size": ribbonFont(wd.w), "font-weight": 900, "letter-spacing": 1 }, wd.w));
    g.append(svg("line", { x1: k * S, y1: -W / 2, x2: k * S, y2: W / 2, stroke: "#fff", "stroke-width": 2, "stroke-dasharray": "6 6", opacity: .6 }));
  }
  under.append(g);

  const [tx, ty, ux, uy] = BLADE_POSE[Math.max(0, Math.min(BLADE_POSE.length - 1, f))];
  const nx = uy, ny = -ux;
  const at = (sd, w) => `${(tx + ux * sd + nx * w).toFixed(1)},${(ty + uy * sd + ny * w).toFixed(1)}`;
  const blade = [...BLADE_W.map(([sd, w]) => at(sd, w + 1)), at(180, -2), at(-2, -2)];
  const clip = svg("clipPath", { id: "snipClip", clipPathUnits: "userSpaceOnUse" });
  clip.append(svg("path", { d: `M-3000,-3000H6000V6000H-3000Z M${blade.join(" L")}Z`, "clip-rule": "evenodd" }));
  const top = svg("g", { "clip-path": "url(#snipClip)" });
  top.append(g.cloneNode(true));
  over.append(clip, top);

  const [sx, sy] = narrow() ? [170, 170] : [600, 330];
  if (performance.now() - lastCut < 500) setOno("チョキ", sx, sy, 0.1, "var(--red)", -10);
  else if (p > 0.5) setOno("ひらいて…", sx, sy, 0.045, "var(--ink)", 0);
}

function ribbonFont(text) {
  const len = [...text].reduce((n, c) => n + (c.charCodeAt(0) < 0x2000 ? 0.6 : 1), 0);
  return Math.min(30, (RIBBON.seg - 36) / len);
}

function snip() {
  const list = layerWords();
  const wd = list[cutCount % list.length];
  cutCount++; lastCut = performance.now(); fed = 0;

  const { cut, along } = snipPose(Math.max(0, frame));
  const r = frameEl.getBoundingClientRect();
  const a = along * Math.PI / 180;
  const cx = cut[0] - Math.cos(a) * RIBBON.seg / 2, cy = cut[1] - Math.sin(a) * RIBBON.seg / 2;
  const fx = r.left + cx / 750 * r.width, fy = r.top + cy / 1000 * r.height;

  const el = document.createElement("a");
  el.className = "piece" + ([...wd.w].length > 10 ? " long" : ""); el.href = `#kotoba/${wd.id}`;
  el.innerHTML = wd.w + (wd.sub ? `<small>${wd.sub}</small>` : "");
  pile.append(el);
  const w = el.offsetWidth, h = el.offsetHeight;
  el.style.transition = "none";
  el.style.transform = `translate(${fx - w / 2}px, ${fy - h / 2}px) rotate(${along}deg)`;
  void el.offsetWidth;
  el.style.transition = "";

  const COL = 250, ROW = 58;
  const left = 24, right = Math.max(left + COL, fx - 40);
  const cols = Math.max(1, Math.floor((right - left) / COL));
  const FLOOR = narrow() ? 176 : 110;
  const rows = Math.max(1, Math.floor((window.innerHeight - FLOOR - window.innerHeight * 0.5) / ROW) + 1);
  const slot = (cutCount - 1) % (cols * rows);
  pile.querySelector(`[data-slot="${slot}"]`)?.remove();
  el.dataset.slot = slot;
  const col = slot % cols, row = Math.floor(slot / cols);
  const tx = left + col * COL + (Math.random() * 30 - 15);
  const ty = window.innerHeight - FLOOR - row * ROW + (Math.random() * 10 - 5);
  el.style.transform = `translate(${tx}px, ${ty}px) rotate(${Math.random() * 16 - 8}deg)`;
}

function pageHTML(i) {
  const pages = layerPages();
  const pg = pages[i % pages.length];
  const text = pg.text.replace(/\{([a-z-]+)\}/g, (_, id) => {
    if (word(id)) return `<a class="w" href="#kotoba/${id}">${word(id).w}</a>`;
    if (person(id)) return `<a class="h" href="#hito/${id}">${person(id).name}</a>`;
    return id;
  });
  return `
    <p class="book-no">${LAYERS[layer].name} ・ 第${i % pages.length + 1}頁 / ${pages.length}</p>
    <h3>${pg.title}</h3>
    <p class="book-text">${text}</p>
    <p class="book-foot">めくると、次の頁 →</p>`;
}

let leaf = null;
function renderPage() {
  fitPageHeight();
  book.innerHTML = `
    ${pageIdx > 0 ? `<div class="leaf done back"><div class="pg">${pageHTML(pageIdx - 1)}</div></div>` : ""}
    <div class="pg under-page" aria-hidden="true">${pageHTML(pageIdx + 1)}</div>
    <div class="leaf"><div class="pg">${pageHTML(pageIdx)}</div></div>`;
  leaf = book.querySelector(".leaf:not(.done)");
  bendLeaf(0);
}

function fitPageHeight() {
  const probe = Object.assign(document.createElement("div"), { className: "pg" });
  probe.style.cssText = "position:absolute; left:0; top:0; width:100%; visibility:hidden; min-height:0";
  book.append(probe);
  let h = 0;
  layerPages().forEach((_, i) => { probe.innerHTML = pageHTML(i); h = Math.max(h, probe.offsetHeight); });
  probe.remove();
  book.style.setProperty("--pg-h", h + "px");
}

function bendLeaf(t) {
  const s = Math.cos(Math.PI * t);
  const lift = Math.sin(Math.PI * t);
  leaf.style.transform = `scaleX(${s.toFixed(3)}) skewY(${(-7 * lift).toFixed(2)}deg) translateY(${(-14 * lift).toFixed(1)}px)`;
  leaf.classList.toggle("back", s < 0);
  leaf.classList.toggle("lifting", t > 0);
  leaf.style.setProperty("--curl", `${Math.round(Math.min(t, 0.5) * 2 * 70)}px`);
}

function turnPage() {
  lastTurn = performance.now();
  pageIdx++;
  renderPage();
}

function drawFlip(f) {
  if (leaf) bendLeaf(armed ? f / (MODES.find(x => x.id === "flip").frames - 1) : 0);
  const [fx2, fy2] = narrow() ? [40, 480] : [690, 300];
  if (performance.now() - lastTurn < 500) setOno("ぺらっ", fx2, fy2, 0.1, "var(--red)", -8);
  else if (armed && f > 0) setOno("ぺら…", fx2, fy2, 0.05, "var(--ink)", 0);
  else return;
  if (narrow()) onoTop(book.getBoundingClientRect().bottom + 10);
}

let lastErase = 0, eraseNoMore = false;
let erased = null;
let feedPos = null;
let writing = null, lastWrite = 0;

let sheetLayer = -1;
function renderErasePage() {
  sheetLayer = layer;
  feedPos = null;
  const src = layer === 0 ? ERASE_PAGE.text : layerPages().map(b => b.text).join("");
  const text = src.replace(/\{([a-z-]+)\}/g, (_, id) => word(id)
    ? `<a class="w" data-id="${id}" href="#kotoba/${id}"><span>${word(id).w}</span></a>`
    : person(id).name);
  sheet.innerHTML = `
    <p class="book-no">けして、かく</p>
    <h3>${layer === 0 ? ERASE_PAGE.title : `${LAYERS[layer].name}のための一頁`}</h3>
    <p class="book-text erase-text">${text}</p>
    <p class="book-foot">けす：指をさしきると1つ消える ・ かく：左から右へ動かすと空欄に書ける</p>`;
}

function eraseNext(instant = false) {
  const el = sheet.querySelector(".erase-text a.w:not(.gone):not(.erasing):not(.writing)");
  lastErase = performance.now();
  eraseNoMore = !el;
  if (!el) return;
  erased = el;
  if (instant) { el.classList.replace("written", "gone") || el.classList.add("gone"); return; }
  el.classList.add("erasing");
  setTimeout(() => { el.classList.remove("erasing", "written"); el.classList.add("gone"); }, 450);
}

sheet.addEventListener("click", e => { if (e.target.closest(".erase-text a.gone, .erase-text a.writing")) e.preventDefault(); });

function unsplit(el) { const sp = el.querySelector("span"); sp.textContent = sp.textContent; }

function stepWrite() {
  if (!writing) {
    if (!armed) { if (p <= 0.2) armed = true; return; }
    writing = sheet.querySelector(".erase-text a.gone");
    if (!writing) return;
    writing.classList.replace("gone", "writing");
    const sp = writing.querySelector("span");
    sp.replaceChildren(...[...sp.textContent].map(c => Object.assign(document.createElement("i"), { textContent: c })));
  }
  const f = Math.min(m.frames - 1, Math.floor(p * m.frames));
  const q = f / (m.frames - 1);
  const cs = writing.querySelectorAll("span i"), n = Math.round(q * cs.length);
  cs.forEach((c, i) => c.classList.toggle("off", i >= n));
  if (q >= 1) {
    writing.classList.replace("writing", "written");
    unsplit(writing);
    writing = null; armed = false; lastWrite = performance.now();
    showMame();
  }
}

function abandonWriting() {
  if (!writing) return;
  unsplit(writing);
  writing.classList.replace("writing", "gone");
  writing = null;
}

const sheetRot = () => narrow() ? 0 : -8;
const FEED_TIP = 7;
const WRITE_TIP = 0;

function feedTarget() {
  if (m.id === "write") return writing || sheet.querySelector(".erase-text a.gone");
  if (!armed && erased) return erased;
  return sheet.querySelector(".erase-text a.w:not(.gone):not(.erasing):not(.writing)")
      || sheet.querySelector(".erase-text a.erasing");
}

function feedSheet() {
  const el = feedTarget();
  if (!el && feedPos) return;
  const r = frameEl.getBoundingClientRect();
  const [tx, ty] = POINT_TIPS[m.id === "write" && narrow() ? WRITE_TIP : FEED_TIP];
  const ax = r.left + tx / 750 * r.width - 6, ay = r.top + ty / 1000 * r.height - 4;
  let ox = 0, oy = 0;
  if (el) {
    for (let n = el; n && n !== sheet; n = n.offsetParent) { ox += n.offsetLeft; oy += n.offsetTop; }
    ox += el.offsetWidth; oy += el.offsetHeight;
  }
  const a = sheetRot() * Math.PI / 180;
  const want = [ax - (ox * Math.cos(a) - oy * Math.sin(a)), ay - (ox * Math.sin(a) + oy * Math.cos(a))];
  if (narrow()) {
    let ox2 = ox;
    if (el) {
      const rs = el.getClientRects(), last = rs[rs.length - 1], sr = sheet.getBoundingClientRect();
      if (last) {
        ox2 = last.right - sr.left - Math.min(last.width / 2, 40);
        want[1] = ay - (last.bottom - sr.top);
      }
    }
    want[0] = Math.max(16 - 34, Math.min(16 + 12, ax - ox2));
  } else {
    const t = sheet.querySelector(".erase-text");
    if (t) {
      const cx = t.offsetLeft + t.offsetWidth / 2, cy = t.offsetTop + t.offsetHeight / 2;
      want[0] = ax - (cx * Math.cos(a) - cy * Math.sin(a));
      want[1] = ay - (cx * Math.sin(a) + (el ? oy : cy) * Math.cos(a));
    }
  }
  if (!feedPos) feedPos = want;
  feedPos = feedPos.map((v, i) => Math.abs(want[i] - v) < 0.5 ? want[i] : v + (want[i] - v) * 0.45);
  sheet.style.transform = `translate(${feedPos[0]}px, ${feedPos[1]}px) rotate(${sheetRot()}deg)`;
}

function drawErase() {
  feedSheet();
  const since = performance.now() - lastErase;
  if (since < 600) setOno(eraseNoMore ? "まっしろ" : "ごしごし", 480, 180, eraseNoMore ? 0.06 : 0.08, "var(--ink)", -6);
}

function drawWrite() {
  feedSheet();
  if (performance.now() - lastWrite < 600) setOno("かけた", 480, 180, 0.07, "var(--blue)", -6);
  else if (writing && p > 0.1) setOno("かきかき", 480, 180, 0.05, "var(--blue)", 0);
  else if (!writing && !sheet.querySelector(".erase-text a.gone")) {
    setOno("けしてから、かこう", 440, 180, 0.035, "var(--ink)", 0);
    if (!narrow()) {
      const sr = sheet.getBoundingClientRect(), r = ono.getBoundingClientRect();
      ono.style.marginLeft = (parseFloat(ono.style.marginLeft) || 0) + Math.max(16 - r.left, sr.left - 28 - r.right) + "px";
      onoTop(sr.top + sr.height * 0.42);
    }
  }
}

const countOf = () => Math.max(0, Math.min(5, 5 - Math.floor(p * 6)));

function setLayer(n) {
  layer = n;
  try { localStorage.setItem("te-layer", n); } catch {}
  layerInd.innerHTML = `層 ${n}<span class="dots">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? "on" : ""}"></i>`).join("")}</span>${LAYERS[n].name}`;
}

function showCount(n) {
  const L = LAYERS[n];
  const people = n === 0 ? [] : layerPeople();
  popCard(`
    <p class="card-no">層 ${n} ── ${L.name}${L.span ? `　${L.span}` : ""}</p>
    <p class="card-quote">${L.lead}</p>
    ${people.length ? `<div class="chips">${people.map(pe => `<a class="chip" href="#hito/${pe.id}">${pe.name}</a>`).join("")}</div>` : `<p class="card-q">11人と、その周辺の人たち。ことばも、ぜんぶ。</p>`}
    <p class="card-q layer-note">ほかの動作でも、この層の人とことばが出てくる</p>
    <p class="lock ${countLocked ? "on" : ""}">${countLocked ? "決定 ── もう一度クリックで解除" : "クリックで、この層に決める"}</p>`);
}

function drawCount() {
  const n = countOf();
  if (n !== countN) { countN = n; setLayer(n); showCount(n); }
  const [nx, ny] = narrow() ? [575, 180] : [-170, 400];
  setOno(String(n), nx, ny, narrow() ? 0.22 : 0.42, "var(--red)", 0);
  for (let i = 0; i < 5; i++) {
    over.append(svg("circle", { cx: nx - 92 + i * 46, cy: ny + (narrow() ? 150 : 250), r: 14,
      fill: i < n ? "var(--red)" : "none", stroke: "var(--ink)", "stroke-width": 3 }));
  }
  if (countLocked) {
    const w = narrow() ? 150 : 250, h = narrow() ? 200 : 330;
    over.append(svg("rect", { x: nx - w / 2, y: ny - h * 0.55, width: w, height: h, rx: 24,
      fill: "none", stroke: "var(--red)", "stroke-width": 6, transform: `rotate(-6 ${nx} ${ny})` }));
    over.append(svg("text", { x: nx, y: ny - h * 0.55 - 22, "text-anchor": "middle", "font-size": 34, "font-weight": 900,
      fill: "var(--red)", "letter-spacing": 6 }, "決定"));
  }
}

function chipsHito(ids) {
  return `<div class="chips">${ids.map(id => person(id)).filter(Boolean)
    .map(pe => `<a class="chip" href="#hito/${pe.id}">${pe.name}</a>`).join("")}</div>`;
}
function chipsKotoba(ids) {
  return `<div class="chips">${ids.map(id => word(id)).filter(Boolean)
    .map(wd => `<a class="chip" href="#kotoba/${wd.id}">${wd.w}</a>`).join("")}</div>`;
}
const DRAFT = `<p class="draft">※ Claude(AI)で集めた情報をもとにまとめています。作者もまだ学んでいる途中で、まちがいが残っているかもしれません。</p>`;

const CC = [["CC BY-SA 3.0 IGO", "by-sa/3.0/igo/"], ["CC BY-SA 4.0", "by-sa/4.0/"], ["CC BY-SA 3.0", "by-sa/3.0/"], ["CC BY-SA 2.0", "by-sa/2.0/"],
            ["CC BY 3.0 DE", "by/3.0/de/"], ["CC BY 4.0", "by/4.0/"], ["CC BY 3.0", "by/3.0/"], ["CC BY 2.5", "by/2.5/"], ["CC BY 2.0", "by/2.0/"],
            ["CC0", "publicdomain/zero/1.0/"]];
const ext = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
function creditHtml(pt) {
  let s = pt.credit;
  const lic = CC.find(([name]) => s.includes(name));
  if (lic) s = s.replace(lic[0], ext(`https://creativecommons.org/${lic[1].startsWith("publicdomain") ? "" : "licenses/"}${lic[1]}`, lic[0]));
  if (pt.url) s = s.includes("Wikimedia Commons") ? s.replace("Wikimedia Commons", ext(pt.url, "Wikimedia Commons")) : `${s} / ${ext(pt.url, "出典")}`;
  return s;
}

function articleHito(pe) {
  return `
    <p class="kicker">ひと</p>
    <h2>${pe.name}<small>${pe.en}${pe.life ? `　${pe.life}` : ""}</small></h2>
    <p class="lead">${pe.q}</p>
    ${pe.portrait ? `<div class="portraits">${[pe.portrait, pe.portrait2].filter(Boolean).map(pt => `<figure class="portrait${pt.small ? " small" : ""}"><img src="${BASE}${pt.src}" alt="${pe.name}の肖像"><figcaption>${creditHtml(pt)}</figcaption></figure>`).join("")}</div>`
      : `<figure class="portrait none"><div class="mono">${pe.name[0]}</div><figcaption>使える肖像が見つからなかったので、名前の一文字で</figcaption></figure>`}
    ${pe.body.map(t => `<p class="t">${t}</p>`).join("")}
    <dl class="meta">
      <dt>主な著作</dt><dd>${pe.book}</dd>
      <dt>この人のことば</dt><dd>${chipsKotoba(pe.words)}</dd>
    </dl>
    ${DRAFT}`;
}

function articleKotoba(wd) {
  return `
    <p class="kicker">ことば</p>
    <h2>${wd.w}${wd.sub ? `<small>${wd.sub}</small>` : ""}</h2>
    ${wd.body.map(t => `<p class="t">${t}</p>`).join("")}
    <dl class="meta">
      <dt>このことばの人</dt><dd>${chipsHito(wd.by)}</dd>
    </dl>
    ${DRAFT}`;
}

function articleAbout() {
  const credits = PEOPLE.flatMap(x => [x.portrait, x.portrait2]).filter(Boolean).map(pt => `<li>${creditHtml(pt)}</li>`).join("");
  return `
    <p class="kicker">このサイトについて</p>
    <h2>てであそぶ<small>遊び心の哲学を、手を動かしながら学ぶ</small></h2>
    <p class="lead">遊び心の哲学を、手を動かしながら遊ぶように学べるサイトです。</p>
    <p class="t">「遊び心」が学問のなかでどう扱われてきたかを、かんたんにながめられます。</p>
    <p class="t">画面の中で<b>手</b>を使いたいと思ったことはありませんか？</p>
    <p class="t">難しいことを、<b>手に取るように</b>理解したい。<b>手遊び</b>をしていたら、気づいたら身についていた。そんなふうに体得できないかなぁと想像しながら作りました。</p>
    <p class="t">右下の<b>手でうごかす</b>を押すと、カメラにうつした自分の手で動かせます。映像はどこにも送らず、保存もしません。</p>
    <p class="t">手の動きは、これからも足していく予定です。</p>
    <div class="folds">
    <details class="fold">
      <summary>ひと</summary>
      ${chipsHito(PEOPLE.map(x => x.id))}
    </details>
    <details class="fold">
      <summary>ことば</summary>
      ${chipsKotoba(WORDS.map(x => x.id))}
    </details>
    <details class="fold refs">
      <summary>参考文献</summary>
      ${REFS.map(g => `<h4>${g.title}</h4><ul class="t">${g.items.map(x => `<li>${x.url ? ext(x.url, x.t) : x}</li>`).join("")}</ul>`).join("")}
    </details>
    <details class="fold">
      <summary>肖像のクレジット</summary>
      <ul class="t credits">${credits}</ul>
    </details>
    </div>
    ${DRAFT}
    <p class="t by">作者：${ext("https://mikio-kamura.github.io/biolink/", "ミキオ")}<small>(岡村美紀)</small></p>`;
}

function open(kind, id) {
  location.hash = id ? `${kind}/${id}` : kind;
}

function route() {
  const [kind, id] = location.hash.slice(1).split("/");
  let html = null;
  if (kind === "hito" && person(id)) html = articleHito(person(id));
  else if (kind === "kotoba" && word(id)) html = articleKotoba(word(id));
  else if (kind === "about") html = articleAbout();

  if (!html) { panel.hidden = true; scrim.hidden = true; return; }
  const who = kind === "hito" ? "var(--blue)" : kind === "kotoba" ? "var(--red)" : "var(--ink)";
  panel.style.setProperty("--accent", who);
  panelBody.innerHTML = html;
  panel.hidden = false; scrim.hidden = false;
  panel.scrollTop = 0;
  panel.style.animation = "none"; void panel.offsetWidth; panel.style.animation = "";
}

function closePanel() {
  history.pushState("", document.title, location.pathname + location.search);
  route();
}

window.addEventListener("hashchange", route);
$("close").addEventListener("click", closePanel);
scrim.addEventListener("click", closePanel);
window.addEventListener("keydown", e => { if (e.key === "Escape") closePanel(); });
card.addEventListener("click", e => {
  const b = e.target.closest("[data-hito]");
  if (b) open("hito", b.dataset.hito);
});
$("logo").addEventListener("click", e => { e.preventDefault(); closePanel(); });

{
  let sx = 0, sy = 0, st = 0, dx = 0, dir = "";
  panel.addEventListener("touchstart", e => {
    dir = e.touches.length === 1 && !String(getSelection()) ? "?" : "";
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = e.timeStamp; dx = 0;
  }, { passive: true });
  panel.addEventListener("touchmove", e => {
    if (!dir) return;
    const mx = e.touches[0].clientX - sx, my = e.touches[0].clientY - sy;
    if (dir === "?") {
      if (e.touches.length > 1) { dir = ""; return; }
      if (Math.hypot(mx, my) < 10) return;
      if (mx <= 0 || Math.abs(mx) < Math.abs(my) * 1.5) { dir = ""; return; }
      dir = "x";
      panel.style.animation = "none";
      panel.style.transition = scrim.style.transition = "none";
    }
    if (e.cancelable) e.preventDefault();
    dx = Math.max(0, mx);
    panel.style.transform = `translateX(${dx}px)`;
    scrim.style.opacity = 1 - dx / panel.offsetWidth;
  }, { passive: false });
  const end = e => {
    if (dir !== "x") { dir = ""; return; }
    dir = "";
    const fast = dx / Math.max(1, e.timeStamp - st) > 0.5;
    const go = e.type === "touchend" && (dx > panel.offsetWidth * 0.3 || (fast && dx > 30));
    panel.style.transition = "transform .2s steps(4)"; scrim.style.transition = "opacity .2s";
    panel.style.transform = go ? "translateX(100%)" : "none"; scrim.style.opacity = go ? 0 : 1;
    setTimeout(() => {
      if (go && !panel.hidden) closePanel();
      panel.style.transition = panel.style.transform = scrim.style.transition = scrim.style.opacity = "";
    }, 220);
  };
  panel.addEventListener("touchend", end);
  panel.addEventListener("touchcancel", end);
}

window.addEventListener("resize", () => { if (m.id === "flip") fitPageHeight(); render(); });

const fit = () => frameEl.style.setProperty("--fh", frameEl.clientHeight + "px");
new ResizeObserver(fit).observe(frameEl);

setInterval(() => { if (["snip", "flip", "erase", "write"].includes(m.id)) render(); }, 120);

setLayer(layer);
const q = new URLSearchParams(location.search);
if (q.has("layer")) setLayer(+q.get("layer"));
select(q.get("m") || "grip");
if (q.has("p")) {
  p = +q.get("p"); frame = -1; render();
  if (m.id === "snip") for (let i = 0; i < +(q.get("cuts") || 0); i++) snip();
  if (q.has("grasp")) showGrasp();
  if (q.has("mame")) showMame();
  if (!sheet.hidden) for (let i = 0; i < +(q.get("erase") || 0); i++) eraseNext(true);
  if (m.id === "write") { step(); render(); }
  if (m.id === "count" && q.has("lock")) { countLocked = true; render(); showCount(countN); }
}
if (q.has("hand")) toggleHand();

route();
