// ————————————————————————————————————————————————
// 肇垠纪事 · 第十四号界石（PANDECTA 世界框架 v1.1）
// 入口：渲染器 / 镜头 / 状态机 / HUD / 小地图 / 检视 / 法典 / 重勘 / 终裁
// ————————————————————————————————————————————————
import * as THREE from "three";
import { createWorld, SUNDIAL, WAREHOUSE, FORGE, SALEN, VILLAGE, BRIDGES, bridgeLocal, rk } from "./world.js";
import { createPlayer } from "./player.js";
import { createAudio } from "./audio.js";
import { SHARDS, AUDIT_ENTRY, DISPUTE_SPOTS, CASE, WORLD_META, SITES } from "./data.js";

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const CN = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二", "十三", "十四", "十五", "十六", "十七"];

// 卷轴残篇的触发半径与界面半径（与 world.js 的摆放一致）
const SHARD_TAKE_R = 2.35;

const ui = {
  title: $("title-screen"), start: $("btn-start"), geoStats: $("geo-stats"),
  trailer: $("trailer-panel"), trailerBtn: $("btn-trailer"), trailerVideo: $("trailer-video"), trailerClose: $("trailer-close"),
  hud: $("hud"), stones: $("chip-stones"), shards: $("chip-shards"), survey: $("chip-survey"),
  objs: $("obj-list"), caseYear: $("case-year"), minimap: $("minimap"),
  prompt: $("interact-prompt"), promptText: $("interact-text"),
  inspect: $("inspect-panel"), insKicker: $("inspect-kicker"), insTitle: $("inspect-title"), insBody: $("inspect-body"), insMeta: $("inspect-meta"),
  codex: $("codex-panel"), codexList: $("codex-list"), codexEntry: $("codex-entry"), codexClose: $("codex-close"), codexFloat: $("btn-codex-float"),
  verdict: $("verdict-panel"), verdictLead: $("verdict-lead"),
  end: $("end-screen"), endKicker: $("end-kicker"), endTitle: $("end-title"), endText: $("end-text"), endStats: $("end-stats"), endQuote: $("end-quote"), again: $("btn-again"),
  toastWrap: $("toast-wrap"), fallback: $("fallback"), endCodex: $("btn-end-codex")
};

function showFallback(err) {
  console.error(err);
  if (ui.fallback) ui.fallback.hidden = false;
  if (ui.title) ui.title.hidden = true;
}

// —— 渲染器与场景 ——
const canvas = $("scene");
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
} catch (err) { showFallback(err); throw err; }
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.12, 4600);

window.addEventListener("resize", () => {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
});

// —— 文本与提示 ——
let audio = null, world = null, player = null;
let state = "title";
let elapsed = 0, playTime = 0, frameN = 0;
let codexActive = null, unlockedAudit = false, verdictKey = null, codexReturn = "playing";
let currentInteract = null;
const _clock = new THREE.Clock();
let timeT = 0;
let ready = false;

function toast(html, ms = 3400) {
  const d = document.createElement("div");
  d.className = "toast"; d.innerHTML = html;
  ui.toastWrap.appendChild(d);
  while (ui.toastWrap.children.length > 4) ui.toastWrap.removeChild(ui.toastWrap.firstChild);
  setTimeout(() => { d.classList.add("out"); setTimeout(() => d.remove(), 460); }, ms);
}
function pulseChip(el) {
  el.classList.remove("pulse"); void el.offsetWidth; el.classList.add("pulse");
  setTimeout(() => el.classList.remove("pulse"), 2600);
}
function hidePrompt() { ui.prompt.hidden = true; currentInteract = null; }

// —— 数据查询 ——
const stoneByNum = (n) => world.stones.find((s) => s.num === n);
const takenCount = () => world.shards.filter((s) => s.taken).length;
const inspectedStones = () => world.stones.filter((s) => s.inspected).length;
function canSurvey() {
  const a = stoneByNum(13), b = stoneByNum(15), r = stoneByNum(14);
  return !!(a && b && r && a.inspected && b.inspected && r.inspected);
}

// —— HUD / 案牍 ——
function syncHUD() {
  ui.stones.textContent = inspectedStones() + " / 6";
  ui.shards.textContent = takenCount() + " / 8";
  ui.survey.textContent = world.surveyOn ? "已重勘" : (canSurvey() ? "可重勘 · R" : "未启");
  renderObjectives();
}
function renderObjectives() {
  const five = [12, 13, 15, 16, 17].filter((n) => stoneByNum(n) && stoneByNum(n).inspected).length;
  const r14 = stoneByNum(14);
  const sh = takenCount();
  const rows = [
    { done: five === 5, t: "验看五座存石", s: five + " / 5 · 十二、十三、十五、十六、十七号" },
    { done: !!(r14 && r14.inspected), t: "勘验第十四号法定补位 R14", s: world.surveyOn ? "新石已依宪补立 · 碑阴「依宪补立」" : "古河床中线 · 基槽、榫槽、标桩朱绳" },
    { done: sh === 8, t: "寻回八页语料残篇", s: sh + " / 8 · 按 Tab 查阅法典" },
    { done: world.surveyOn, t: "连线重勘（R）", s: world.surveyOn ? "T13—T15 连线中点 = R14 (97.0, 10.2)" : (canSurvey() ? "条件已备，按 R 起线" : "先验看十三号、十五号与 R14 基槽") },
    { done: state === "end", t: "勘界台终裁（V）", s: world.surveyOn ? "重勘已毕，可赴裁" : "须先完成连线重勘" }
  ];
  ui.objs.innerHTML = rows.map((r) => '<li class="' + (r.done ? "done" : "") + '"><span>' + r.t + '</span><small>' + r.s + '</small></li>').join("");
}

// —— 检视面板 ——
function openInspect(kicker, title, body, refs) {
  state = "inspect"; player.setEnabled(false); hidePrompt();
  ui.insKicker.textContent = kicker; ui.insTitle.textContent = title; ui.insBody.textContent = body;
  ui.insMeta.innerHTML = (refs || []).map((r) => "<span><b>依据</b>" + r + "</span>").join("");
  ui.inspect.hidden = false;
  if (audio) audio.open();
  syncHUD();
}
function closeInspect() {
  if (state !== "inspect") return;
  ui.inspect.hidden = true; state = "playing"; player.setEnabled(true);
  if (audio) audio.close();
}
function inspectStone(st) {
  const info = st.info;
  const isNew = !st.isR14 && st.inspected && world.surveyOn && st.num === 14;
  if (!st.inspected) {
    st.inspected = true; pulseChip(ui.stones);
    toast("<b>界石第" + CN[st.num] + "号</b>已记入案牍（" + inspectedStones() + " / 6）", 2600);
  }
  if (audio) audio.inspect();
  openInspect(
    "界石第" + CN[st.num] + "号 · " + info.place,
    "界石第" + CN[st.num] + "号",
    info.body + (info.note ? "\n\n" + info.note : ""),
    info.refs
  );
}
function inspectSpot(key) {
  const sp = DISPUTE_SPOTS[key];
  if (key === "R14") {
    const r = stoneByNum(14);
    if (r && !r.inspected) {
      r.inspected = true; pulseChip(ui.stones);
      toast("<b>R14 法定补位</b>已勘：基槽、榫槽、标桩朱绳与木牌俱全。", 2800);
    }
  }
  if (audio) audio.inspect();
  const refs = key === "R14" ? ["CON-C-02", "CON-I-04", "AUD-P1-001"] : ["GEO-R1-001", "CON-I-04", "FOL-P1-002"];
  openInspect(sp.kicker, sp.title, sp.body + "\n\n" + sp.note, refs);
}
function inspectNewStone() {
  if (audio) audio.inspect();
  openInspect(
    "界石第十四号 · R14 法定补位（已立）",
    "第十四号 · 新立界石",
    "依 CON-C-02，取现存两邻石实测坐标 T13 (89.0, 9.6) 与 T15 (105.0, 10.8) 连线中分，法定补位 R14 = (97.0, 10.2)。新石于肇垠三十三年竖立：碑阳刻「森哈·科拉德 第十四号」，碑阴刻「依宪补立·肇垠三十三年」，玉色环光标示法定位。\n\n依 CON-I-04 法定先行之例外款：现行补石位置明确，不存疑；失石前旧石之历史原位仍列存疑，C14 与 S14 两志旧位标牌并存，不因新石而立废，亦不得以旧位存疑拦阻会勘或拒认界线。",
    ["CON-C-02", "CON-I-04", "AUD-P1-001"]
  );
}
function inspectRemnant() {
  if (audio) audio.inspect();
  openInspect(
    "古河床带 · 无铭残石",
    "坍岸残基",
    "肇垠三十年前后大水坍岸，第十四号旧石失落，此处仅余坍岸碎石，无铭无载。科拉德志与森哈志于此各有旧位之说（C14 北堤 / S14 南堤），然残基既无刻字、亦无旧册明证，依 CON-I-06 阙文不补断，不可据以定旧位。\n\n现行补立位置仍依 CON-C-02 另取 R14 (97.0, 10.2)，距此残基甚远；历史原位的两说仍须依 CON-I-04 三序并考。",
    ["CON-I-04", "CON-I-06", "CON-C-02"]
  );
}
function inspectSpotText(kicker, title, body, refs) { if (audio) audio.inspect(); openInspect(kicker, title, body, refs); }

// —— 残篇拾取 ——
function takeShard(s) {
  if (s.taken) return;
  s.taken = true;
  s.group.visible = false; if (s.halo) s.halo.visible = false;
  const meta = SHARDS.find((x) => x.key === s.key);
  if (audio) audio.pickup();
  pulseChip(ui.shards);
  const n = takenCount();
  toast("<b>拾得残篇 " + n + " / 8</b> · " + meta.id + " " + meta.title + "<br>已收入法典（Tab 查阅）", 3600);
  if (codexActive === s.key) renderCodex(s.key);
  syncHUD();
}

// —— 法典 ——
function codexItems() {
  const out = [];
  for (const s of SHARDS) {
    const got = world.shards.find((x) => x.key === s.key);
    out.push({ key: s.key, locked: !(got && got.taken), id: s.id, type: s.type, kind: s.kind, title: s.title, hint: s.hint, entry: s });
  }
  out.push({ key: "aud", locked: !unlockedAudit, id: AUDIT_ENTRY.id, type: "AUD", kind: "一级考据", title: AUDIT_ENTRY.title, hint: "终裁之后开放", entry: AUDIT_ENTRY });
  return out;
}
function renderCodex(activeKey) {
  const items = codexItems();
  if (activeKey !== undefined) codexActive = activeKey;
  if (codexActive === undefined || codexActive === null) codexActive = null;
  const cur = items.find((i) => i.key === codexActive && !i.locked);
  if (!cur) {
    const first = items.find((i) => !i.locked);
    codexActive = first ? first.key : null;
  }
  ui.codexList.innerHTML = items.map((it) => {
    if (it.locked) {
      return '<button type="button" class="codex-item locked" disabled><b>' + (it.type === "AUD" ? it.title : "未拾残篇 · " + it.type) + '</b><small>' + it.id + ' · ' + it.hint + '</small></button>';
    }
    return '<button type="button" class="codex-item' + (it.key === codexActive ? " active" : "") + '" data-key="' + it.key + '"><b>' + it.title + '</b><small>' + it.id + ' · ' + it.kind + '</small></button>';
  }).join("");
  const active = items.find((i) => i.key === codexActive && !i.locked);
  if (!active) {
    ui.codexEntry.innerHTML = '<p class="codex-empty">尚未拾得残篇。地图上发光的卷轴与石碑旁，散落着八页语料；终裁之后另有一级考据开放。</p>';
    return;
  }
  const e = active.entry;
  const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  let html = '<span class="cid">' + esc(e.id) + ' · ' + esc(e.kind) + '</span><h3>' + esc(e.title) + '</h3>';
  const paras = String(e.body).split("\n");
  for (const p of paras) { if (p.trim() === "") continue; html += "<p>" + esc(p) + "</p>"; }
  html += '<div class="tension"><b>' + (active.key === "aud" ? "案牍" : "存疑") + '</b>' + esc(e.tension) + '</div>';
  if (e.refs && e.refs.length) html += '<p style="margin-top:12px;font-size:12px;color:#b7a98c;letter-spacing:.06em">关联：' + esc(e.refs.join(" · ")) + '</p>';
  ui.codexEntry.innerHTML = html;
}
function openCodex() {
  if (state !== "playing" && state !== "end") return;
  codexReturn = state;
  state = "codex"; player.setEnabled(false); hidePrompt();
  if (audio) audio.open();
  renderCodex();
  ui.codex.hidden = false;
}
function closeCodex() {
  if (state !== "codex") return;
  ui.codex.hidden = true; state = codexReturn; player.setEnabled(state === "playing");
  if (audio) audio.close();
}

// —— 重勘（R）——
function doSurvey() {
  if (state !== "playing") return;
  if (world.surveyOn) {
    toast("连线重勘已毕：中分环已现于 R14，可按 <b>V</b> 赴裁。", 2600);
    if (audio) audio.ui();
    return;
  }
  if (!canSurvey()) {
    const miss = [];
    if (!stoneByNum(13).inspected) miss.push("第十三号石");
    if (!stoneByNum(15).inspected) miss.push("第十五号石");
    if (!stoneByNum(14).inspected) miss.push("R14 法定补位基槽");
    if (audio) audio.ui();
    toast("<b>尚不能重勘</b>：须先验看 " + miss.join("、") + "。", 3400);
    return;
  }
  world.setSurvey(true);
  // 若玩家正站在立石处，轻轻推出，避免与新石碰撞体叠在一起
  const r14 = SITES.R14;
  const dx = player.pos.x - r14[0], dz = player.pos.z - r14[1], d = Math.hypot(dx, dz);
  if (d < 3.6) {
    const nx = d > 0.01 ? dx / d : 1, nz = d > 0.01 ? dz / d : 0;
    const tx = r14[0] + nx * 4.4, tz = r14[1] + nz * 4.4;
    if (winwalk(tx, tz)) { player.pos.x = tx; player.pos.z = tz; }
  }
  if (audio) audio.survey();
  pulseChip(ui.stones); pulseChip(ui.survey);
  toast("<b>连线重勘</b>：T13 (89.0, 9.6) 与 T15 (105.0, 10.8) 连线取中 → R14 (97.0, 10.2)；两邻距离各 1.769 与 1.980 公里。", 4400);
  setTimeout(() => toast("<b>第十四号新石已立于 R14</b> · 碑阴刻「依宪补立·肇垠三十三年」。按 V 赴勘界台终裁。", 4200), 700);
  syncHUD();
  renderObjectives();
}
// 轻量包装：避免额外导入 walkable 造成的循环（player 已导出可行走判定；此处直接询问 player 模块的 world）
import { walkable as _walkable } from "./world.js";
function winwalk(x, z) { return _walkable(x, z); }

// —— 终裁（V）——
function openVerdict() {
  if (state !== "playing") return;
  if (!world.surveyOn) {
    if (audio) audio.ui();
    toast("<b>尚不能赴裁</b>：须先完成连线重勘——验看 T13、T15 与 R14 后按 <b>R</b>。", 3400);
    return;
  }
  state = "verdict"; player.setEnabled(false); hidePrompt();
  ui.verdictLead.textContent = "四十二公里平地陆界，六石之位。R14 连线中点已明，C14 与 S14 两志旧位并存待勘。你以森哈大区勘界吏之身，当以何说为断？";
  document.querySelectorAll(".verdict-opt").forEach((b) => { b.classList.remove("picked"); b.disabled = false; });
  ui.verdict.hidden = false;
  if (audio) audio.open();
}
function closeVerdict() {
  if (state !== "verdict") return;
  ui.verdict.hidden = true; state = "playing"; player.setEnabled(true);
  if (audio) audio.close();
}
function finishVerdict(v) {
  const ok = v === CASE.verdictOK;
  verdictKey = v; unlockedAudit = true;
  ui.verdict.hidden = true;
  if (audio) audio.verdict(ok);
  state = "end";
  ui.endKicker.textContent = ok ? "勘界录 · 依宪重勘 · 终" : "勘界录 · 终裁 · 于宪无据";
  ui.endTitle.textContent = ok ? "一明一疑，两轨并行" : CASE.verdictWrong[v].title;
  if (ok) {
    ui.endText.textContent = "你依 CON-C-02 与 CON-I-04 法定先行之例外款裁断：现行补石位置明确固定于 R14 (97.0, 10.2)，行政界线与地图皆以 R14 为准，不存疑，不得以旧位存疑拦阻会勘或拒认界线；失石前旧石之历史原位（科拉德志 C14 北堤 / 森哈志 S14 南堤）两说并存，列存疑，不擅断。第十四号新石已竖于 R14，碑阴刻「依宪补立·肇垠三十三年」。补界公费四十三科朗七记五岑，两区各半各出二十一科朗八记七岑五分。";
    ui.endQuote.innerHTML = "<b>CON-C-08</b>　维洛尔河下游三段沙洲（沙头洲、中泓洲、南尾洲），以主泓线与田契沿革勘定，禁垦禁筑；不得援引陆地镇界石连线之例裁决水中沙洲。<br><b>CON-I-06</b>　阙文不补断。";
  } else {
    ui.endText.textContent = CASE.verdictWrong[v].text + "\n\n依宪正解：CON-C-02 连线补位所得 R14 (97.0, 10.2) 明确不存疑；C14 与 S14 同为一级官修方志所记，三序走尽不能相压，历史原位只能列存疑。两轨并行，方是第十四号界石之定论。";
    ui.endQuote.innerHTML = "<b>AUD-P1-001</b>　结论：一明一疑，两轨并行。——现行补石位置依 CON-C-02 固定于 R14；失石前旧石之历史原位依 CON-I-04 列存疑。";
  }
  ui.endQuote.classList.add("show");
  const secs = Math.floor(playTime), mm = String(Math.floor(secs / 60)).padStart(2, "0"), ss = String(secs % 60).padStart(2, "0");
  ui.endStats.innerHTML =
    "<li><b>界石</b><span>" + inspectedStones() + " / 6 验看</span></li>" +
    "<li><b>残篇</b><span>" + takenCount() + " / 8 拾得</span></li>" +
    "<li><b>重勘</b><span>R14 (97.0, 10.2) 连线中分</span></li>" +
    "<li><b>终裁</b><span>" + (ok ? "依宪重勘" : (v === "ke" ? "科拉德说" : "森哈说")) + " · 用时 " + mm + ":" + ss + "</span></li>";
  ui.hud.hidden = true; ui.codexFloat.hidden = true;
  ui.end.hidden = false;
  syncHUD();
}

// —— 重开 ——
function restartCase() {
  world.setSurvey(false);
  for (const s of world.stones) s.inspected = false;
  for (const s of world.shards) { s.taken = false; s.group.visible = true; if (s.halo) s.halo.visible = true; }
  unlockedAudit = false; verdictKey = null; codexActive = null; codexReturn = "playing"; playTime = 0;
  ui.end.hidden = true; ui.verdict.hidden = true; ui.inspect.hidden = true; ui.codex.hidden = true;
  ui.hud.hidden = false; ui.codexFloat.hidden = false;
  hidePrompt();
  state = "playing"; player.reset(); player.setEnabled(true);
  if (audio) audio.open();
  syncHUD();
  toast("<b>案牍重启</b>：再勘一遍。五座存石、R14 基槽与八页残篇皆已复位。", 3200);
}

// —— 宣传片（标题页简介）——
function openTrailer() {
  if (!ui.trailer || !ui.trailerVideo) return;
  ui.trailer.hidden = false;
  try { ui.trailerVideo.currentTime = 0; const p = ui.trailerVideo.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
}
function closeTrailer() {
  if (!ui.trailer) return;
  ui.trailer.hidden = true;
  try { ui.trailerVideo.pause(); } catch (e) {}
}

// —— 出发 ——
function startGame() {
  if (state !== "title" || !ready) return;
  closeTrailer();
  if (audio) { audio.resume(); audio.open(); }
  ui.title.hidden = true; ui.hud.hidden = false; ui.codexFloat.hidden = false;
  state = "playing"; player.setEnabled(true);
  playTime = 0;
  syncHUD();
  toast("<b>受命启程</b>：自森哈城北门启程，先至左近测影台，再沿丰水渠西北行，直至古河床带。五石与 R14 基槽在十二号至十七号位次。", 4600);
}

// —— 交互目标 ——
function nearInteractables() {
  const arr = [];
  for (const st of world.stones) {
    if (st.isR14) {
      if (world.surveyOn) arr.push({ id: "stone14", x: st.x, z: st.z, r: 5.0, prompt: "验看 第十四号新立界石", act: () => inspectNewStone() });
      else arr.push({ id: "R14", x: st.x, z: st.z, r: 5.0, prompt: "勘验 R14 法定补位基槽", act: () => inspectSpot("R14") });
    } else {
      arr.push({ id: "stone" + st.num, x: st.x, z: st.z, r: 5.0, prompt: "验看 界石第" + CN[st.num] + "号", act: () => inspectStone(st) });
    }
  }
  arr.push({ id: "C14", x: DISPUTE_SPOTS.C14.x, z: DISPUTE_SPOTS.C14.z, r: 4.3, prompt: "查看 科拉德志载旧位 C14", act: () => inspectSpot("C14") });
  arr.push({ id: "S14", x: DISPUTE_SPOTS.S14.x, z: DISPUTE_SPOTS.S14.z, r: 4.3, prompt: "查看 森哈志载旧位 S14", act: () => inspectSpot("S14") });
  arr.push({ id: "remnant", x: world.remnant.x, z: world.remnant.z, r: 4.4, prompt: "验看 坍岸残基", act: () => inspectRemnant() });

  // 说明碑与处所
  const signs = [
    { x: SUNDIAL.x + 5.6, z: SUNDIAL.z - 2.1, r: 3.4, prompt: "查看 森哈测影台石碣", kicker: "城北小阜 · 观象台", title: "森哈测影台",
      body: "肇垠元年·启元月·一日日中，双魄大合璧正临哈兰过中天，纪元肇始。忒米尔朔望月 31.1 日，索卢 17.5 日；两月同日而朔、同合于哈兰视线方向之大合璧周期 5,442.5 日。是日观象台主测官率台员十二人、漏刻台正副漏官八人、司晨四人、起居注吏二人、颁历使一人，合二十七人；漏刻台以恒水位基准漏壶候时，一日十六刻、一刻九十息。同日颁《肇垠历》：岁实 384.2 日，常年 384 日，十二月各 32 日，五年一闰，闰晷日加在闭户月末。",
      refs: ["CHR-Y0001-001", "CON-A-01"] },
    { x: -157.4, z: 230.6, r: 3.6, prompt: "查看 盐场旧仓门额", kicker: "南湾盐场 · 旧仓", title: "盐场旧仓与词条「科朗」",
      body: "南湾盐场为森哈大区海盐产区，沿海摊涂筑池晒盐。此处旧仓半塌，仓前散落零星盐堆。顾炎按：币制本位「科朗」——1 科朗 = 10 记 = 100 岑 = 1,000 分，四级十进，不得再立「厘」位；法定常平折粮率一科朗折粮 32 公斤。词源两说并存：地名说（铸局设于科拉德）与记数说（古塔伦语记数），皆无同代一级词典确证，依 CON-I-04 三序不能裁。",
      refs: ["LEX-P1-002", "CON-J-14", "CON-J-15"] },
    { x: FORGE.x - 4.9, z: FORGE.z + 6.0, r: 3.2, prompt: "查看 铁砂炉告示碑", kicker: "盆地北缘 · 铁砂炉代办", title: "铁砂炉 · 工造有禁",
      body: "阔尔玛北坡炉场，以本地铁砂炼铁，供丰水渠石砌工具与农具。依 CON-H-01 与 CON-H-02：炉温不得过 1,200℃（过火 1,200–1,350℃，禁技逾 1,350℃）；发条坠锤之自动机械列为禁技，惟水力漏刻、直轴水轮磨、绞盘、皮囊鼓风四者豁免。此处风箱即皮囊鼓风。",
      refs: ["TEC-P1-002", "CON-H-01", "CON-H-02"] },
    { x: VILLAGE.x + 1.0, z: VILLAGE.z + 12.0, r: 3.6, prompt: "查看 塔氏村牌坊", kicker: "丰水盆地 · 编户农家", title: "塔氏村 · 承祀田三房",
      body: "塔·岑禾氏，塔伦人岑禾家支，世居森哈大区丰水盆地丰水渠下游灌区，编户为农户。始祖塔·岑禾·阔兰卒于肇垠二十年，遗田宅三百五十亩；依 CON-G-02，均分额 x = 350 ÷ (3 + 1/2) = 100 亩，长房宗子得 1.5x = 150 亩（内五十亩为承祀额），次房、三房各得 100 亩。承祀田惟长房世守抑或三房轮祀，户曹旧册与支谱各执一说；依 CON-I-04 官修压私记，从户曹册。",
      refs: ["BIO-P1-002", "CON-G-02", "CON-G-03"] },
    { x: SALEN.x, z: SALEN.z, r: 5.0, prompt: "查看 萨伦渡", kicker: "维洛尔河曲 · 东岸渡口", title: "萨伦渡与《界石书》",
      body: "萨伦渡在维洛尔河河曲东岸，为森哈西境商埠。肇垠三十三年·雁月·二日，森哈户曹书吏塔·伏兰·阿苏致书科拉德田曹：补界之费依 INS-L-001 第一条，四十二公里当 131.25 里，计 43.75 科朗（四十三科朗七记五岑），两区各半，森哈愿先纳其半（21.875 科朗）。书吏又议援陆地连线之例分割河中三段沙洲——史馆校记：此议违法。CON-C-08 明定沙洲以主泓线与田契沿革勘定，禁垦禁筑，不得援引陆界连线。",
      refs: ["FOL-P1-002", "INS-L-001", "CON-C-08"] }
  ];
  // 第三闸石碣（tec 残篇旁）
  {
    const b = BRIDGES[2];
    const [wx, wz] = bridgeLocal(b, 11.8, 1.0);
    signs.push({ x: wx, z: wz, r: 3.4, prompt: "查看 丰水渠第三闸石碣", kicker: "丰水渠 · 十二闸", title: "丰水渠第三闸",
      body: "丰水渠自维洛尔河左岸渠首引水，长 96 公里合 300 里（1 里 = 320 公尺）。上游土渠 20 公里、中游石砌 56 公里、下游土石相间 20 公里。中游断面：渠深 3.2 公尺（正常水深 2.8、超高 0.4），底宽 8 公尺，边坡「深四展三」，顶宽 12.8 公尺，正常水面宽 12.2 公尺。全渠十二闸，沿渠每 25 里（8 公里）一闸，每闸绞盘二具，每具用四人、耕牛一头。漕船标准载量 200 斗（折粮 2,000 公斤，吃水 1.2 公尺以内）。",
      refs: ["TEC-P1-001", "CON-H-01", "CON-H-05"] });
  }
  for (let i = 0; i < signs.length; i++) {
    const s = signs[i];
    arr.push({ id: "sign" + i, x: s.x, z: s.z, r: s.r, prompt: s.prompt, act: () => inspectSpotText(s.kicker, s.title, s.body, s.refs) });
  }
  return arr;
}

function scanInteract() {
  if (state !== "playing") { hidePrompt(); return; }
  // 残篇自动拾取
  for (const s of world.shards) {
    if (s.taken) continue;
    const d = Math.hypot(player.pos.x - s.x, player.pos.z - s.z);
    if (d < SHARD_TAKE_R && Math.abs(player.pos.y - s.baseY) < 4.5) takeShard(s);
  }
  // 最近可检视物
  let best = null, bestD = 1e9;
  for (const it of nearInteractables()) {
    const d = Math.hypot(player.pos.x - it.x, player.pos.z - it.z);
    if (d < it.r && d < bestD) { best = it; bestD = d; }
  }
  currentInteract = best;
  if (best) { ui.promptText.textContent = best.prompt; ui.prompt.hidden = false; }
  else ui.prompt.hidden = true;
}

// —— 小地图 ——
const mapCtx = ui.minimap.getContext("2d");
const MAP = { cx: -110, cz: 0, s: 0.478, px: 180, py: 180 };
function W2M(x, z) { return [MAP.px + (x - MAP.cx) * MAP.s, MAP.py + (z - MAP.cz) * MAP.s]; }
function drawMap() {
  const ctx = mapCtx, w = 360, h = 360;
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  ctx.beginPath(); ctx.arc(180, 180, 179, 0, Math.PI * 2); ctx.clip();
  // 底
  const bg = ctx.createRadialGradient(180, 160, 20, 180, 180, 185);
  bg.addColorStop(0, "#16212b"); bg.addColorStop(1, "#0b1117");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  // 大区边界
  ctx.beginPath();
  WORLD_META.boundaries.forEach((p, i) => { const [x, y] = W2M(p[0], p[1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
  ctx.closePath();
  ctx.fillStyle = "rgba(232,180,90,.07)"; ctx.fill();
  ctx.strokeStyle = "rgba(232,180,90,.55)"; ctx.lineWidth = 1.3; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);
  // 地名
  ctx.font = "600 11px 'Noto Serif SC','SimSun',serif"; ctx.fillStyle = "rgba(232,180,90,.72)"; ctx.textAlign = "center";
  let p = W2M(-22, 50); ctx.fillText("阿舒恩湾", p[0], p[1] - 56);
  p = W2M(-300, 150); ctx.fillText("科拉德", p[0], p[1]);
  // 河
  const poly = (P, style, width, close = false) => {
    ctx.beginPath();
    P.forEach((q, i) => { const [x, y] = W2M(q[0], q[1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    if (close) ctx.closePath();
    ctx.strokeStyle = style; ctx.lineWidth = width; ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.stroke();
  };
  poly(WORLD_META.boundaries, "rgba(232,180,90,.5)", 1.2, true);
  poly([[ -486, 340], [-486, -344]], "rgba(76,150,190,.9)", 5);
  // 实际河折线（只画大区附近段）
  ctx.beginPath();
  const R2 = [[-486, -176], [-432, -176], [-408, -144], [-360, -80], [-408, -16], [-360, 48], [-400, 144], [-412, 196], [-442, 262], [-486, 340]];
  R2.forEach((q, i) => { const [x, y] = W2M(q[0], q[1]); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
  ctx.strokeStyle = "rgba(90,175,210,.95)"; ctx.lineWidth = 3.6; ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.stroke();
  // 丰水渠（CANAL 从 world.mapData）
  poly(world.mapData.canal, "rgba(110,205,205,.9)", 2.2);
  // 古河床带
  {
    const [x1, y1] = W2M(-436, -176.5), [x2, y2] = W2M(-256, -176.5);
    ctx.strokeStyle = "rgba(232,180,90,.35)"; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  // 森哈城
  {
    const C = world.mapData.city, [x, y] = W2M(C.x, C.z);
    ctx.beginPath(); ctx.arc(x, y, C.r * MAP.s + 1.5, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(232,180,90,.22)"; ctx.fill(); ctx.strokeStyle = "rgba(232,180,90,.9)"; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.font = "600 10px 'Noto Serif SC',serif"; ctx.fillStyle = "rgba(240,204,124,.95)"; ctx.fillText("森哈城", x, y - C.r * MAP.s - 4);
  }
  // 闸桥
  for (const b of world.mapData.bridges) {
    const [x, y] = W2M(b.x, b.z);
    ctx.fillStyle = "rgba(232,180,90,.8)"; ctx.fillRect(x - 1.2, y - 1.2, 2.4, 2.4);
  }
  // 界石
  for (const st of world.stones) {
    const [x, y] = W2M(st.x, st.z);
    if (st.isR14) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = world.surveyOn ? "#8ff0dc" : (st.inspected ? "rgba(143,240,220,.75)" : "#0e1a1f");
      ctx.strokeStyle = "#8ff0dc"; ctx.lineWidth = 1.6; ctx.fillRect(-4, -4, 8, 8); ctx.strokeRect(-4, -4, 8, 8);
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(x, y, 3.3, 0, Math.PI * 2);
      ctx.fillStyle = st.inspected ? "#f0cc7c" : "#101820"; ctx.fill();
      ctx.strokeStyle = "#f0cc7c"; ctx.lineWidth = 1.4; ctx.stroke();
    }
  }
  // C14 / S14
  for (const k of ["C14", "S14"]) {
    const sp = DISPUTE_SPOTS[k], [x, y] = W2M(sp.x, sp.z);
    ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = k === "C14" ? "rgba(216,160,122,.95)" : "rgba(143,216,200,.95)"; ctx.fill();
  }
  // 沙洲
  for (const sb of world.sandbars) {
    const [x, y] = W2M(sb.x, sb.z);
    ctx.beginPath(); ctx.ellipse(x, y, 3.2, 1.5, 0.6, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(222,203,160,.75)"; ctx.fill();
  }
  // 残篇
  for (const s of world.shards) {
    const [x, y] = W2M(s.x, s.z);
    ctx.beginPath(); ctx.arc(x, y, s.taken ? 1.6 : 2.8, 0, Math.PI * 2);
    ctx.fillStyle = s.taken ? "rgba(232,180,90,.3)" : "#ffd27a"; ctx.fill();
    if (!s.taken) { ctx.strokeStyle = "rgba(255,210,122,.45)"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, 5.2, 0, Math.PI * 2); ctx.stroke(); }
  }
  // 玩家
  {
    const [x, y] = W2M(player.pos.x, player.pos.z);
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 2 - player.P.yaw);
    ctx.beginPath(); ctx.moveTo(0, -7.5); ctx.lineTo(5, 5.5); ctx.lineTo(0, 2.6); ctx.lineTo(-5, 5.5); ctx.closePath();
    ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#16222c"; ctx.lineWidth = 1.6; ctx.fill(); ctx.stroke();
    ctx.restore();
    // 视野扇形（镜头朝向）
    const ang = Math.atan2(-Math.cos(player.orbit.yaw), -Math.sin(player.orbit.yaw)); // 世界 xz 方向角
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.arc(x, y, 26, ang - 0.42, ang + 0.42); ctx.closePath();
    ctx.fillStyle = "rgba(255,255,255,.07)"; ctx.fill();
  }
  ctx.restore();
  // 圆周刻度
  ctx.strokeStyle = "rgba(232,180,90,.22)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(180, 180, 177, 0, Math.PI * 2); ctx.stroke();
  ctx.font = "700 11px Georgia,serif"; ctx.fillStyle = "rgba(232,180,90,.75)"; ctx.textAlign = "center"; ctx.fillText("N", 180, 22);
}

// —— 键盘 ——
window.addEventListener("keydown", (e) => {
  if (!ready) return;
  if (e.code === "Tab") {
    e.preventDefault();
    if (state === "playing") openCodex(); else if (state === "codex") closeCodex();
    return;
  }
  if (e.code === "Escape") {
    if (ui.trailer && !ui.trailer.hidden) { closeTrailer(); return; }
    if (state === "inspect") closeInspect();
    else if (state === "codex") closeCodex();
    else if (state === "verdict") closeVerdict();
    return;
  }
  if (state === "playing") {
    if (e.code === "KeyE") { if (currentInteract) currentInteract.act(); else if (audio) audio.ui(); }
    else if (e.code === "KeyR") doSurvey();
    else if (e.code === "KeyV") openVerdict();
  } else if (state === "inspect" && (e.code === "KeyE" || e.code === "Enter")) {
    e.preventDefault(); closeInspect();
  }
});

// —— 按钮事件 ——
ui.start.addEventListener("click", startGame);
if (ui.trailerBtn) ui.trailerBtn.addEventListener("click", openTrailer);
if (ui.trailerClose) ui.trailerClose.addEventListener("click", closeTrailer);
if (ui.trailer) ui.trailer.addEventListener("click", (e) => { if (e.target === ui.trailer) closeTrailer(); });
ui.codexFloat.addEventListener("click", () => { if (audio) audio.resume(); if (state === "playing") openCodex(); });
ui.codexClose.addEventListener("click", closeCodex);
if (ui.endCodex) ui.endCodex.addEventListener("click", () => { if (audio) audio.resume(); openCodex(); });
ui.codexList.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-key]");
  if (!btn || btn.disabled) return;
  if (audio) audio.ui();
  renderCodex(btn.dataset.key);
});
document.querySelectorAll("[data-close=inspect]").forEach((b) => b.addEventListener("click", closeInspect));
document.querySelectorAll(".verdict-opt").forEach((b) => b.addEventListener("click", () => {
  if (state !== "verdict" || b.disabled) return;
  b.classList.add("picked");
  if (audio) audio.ui();
  document.querySelectorAll(".verdict-opt").forEach((x) => { if (x !== b) x.disabled = true; });
  const v = b.dataset.verdict;
  setTimeout(() => finishVerdict(v), 320);
}));
ui.again.addEventListener("click", restartCase);
canvas.addEventListener("pointerdown", () => { if (audio) audio.resume(); });

// —— 后台静音：标签页隐藏或窗口最小化时挂起音频，回到前台自动恢复（进度与游玩计时照常暂停由页面自身处理）——
document.addEventListener("visibilitychange", () => {
  if (audio) audio.setActive(!document.hidden);
});

// —— 主循环 ——
function frame() {
  requestAnimationFrame(frame);
  if (!ready) return;
  const dt = Math.min(_clock.getDelta(), 0.05);
  timeT += dt; frameN++;
  if (state !== "title" && state !== "end") playTime += dt;
  if (state === "title") player.idleOrbit(dt);
  const cam = player.update(dt, timeT);
  camera.position.copy(cam.camPos);
  camera.lookAt(cam.camLook);
  world.update(dt, timeT, camera);
  if (state === "playing") scanInteract();
  renderer.render(scene, camera);
  if (frameN % 2 === 0) drawMap();
  if (frameN === 2) showGeoStats();
}

let statsShown = false;
function showGeoStats() {
  if (statsShown) return; statsShown = true;
  const tri = renderer.info.render.triangles;
  const fmt = (n) => Math.round(n / 1000) + " k";
  ui.geoStats.innerHTML = "<b>场景已就绪</b> · 三角面 " + fmt(tri) + " / 帧 · 树木 " + world.stats.trees + " 株 · 碰撞体 " + world.colliders.length + " · 1 km = 4 m（REK-1 缩尺）";
}

// —— 启动（先让标题屏完成一帧绘制，再同步构筑场景）——
requestAnimationFrame(() => setTimeout(() => {
  try {
    world = createWorld(scene);
    audio = createAudio();
    player = createPlayer(scene, world, { dom: renderer.domElement, audio });
    ui.caseYear.textContent = CASE.year;
    ready = true;
    syncHUD();
    _clock.getDelta();
    frame();
  } catch (err) { showFallback(err); }
}, 40));

// 供自动测试与调试读取（不用于游戏逻辑）
window.__zhaoyin = {
  get world() { return world; }, get player() { return player; }, get state() { return state; }, get ready() { return ready; },
  get verdict() { return verdictKey; }, get auditUnlocked() { return unlockedAudit; }, get camera() { return camera; }, get scene() { return scene; }, get audio() { return audio; }, get renderer() { return renderer; },
  openCodex, closeCodex, doSurvey, openVerdict, finishVerdict, takeShard, inspectStone, inspectSpot, inspectSpotText, inspectRemnant, inspectNewStone, closeInspect, closeVerdict, restartCase, startGame, toast, openTrailer, closeTrailer
};
