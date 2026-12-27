// 肇垠纪事 · 第十四号界石 —— 离线逐帧摄制驱动（无依赖，Node 18+）
// 用法：
//   1) 起静态服务：  npx serve public -l 8765      （或 python -m http.server 8765 --directory public）
//   2) 起无头 Chrome：chrome --headless=new --remote-debugging-port=9333 --window-size=1280,720 about:blank
//   3) 静帧检查：    node tools/trailer/capture.mjs stills 0:0.5 6:0.8 6:0.95
//   4) 全片捕获：    node tools/trailer/capture.mjs render 0 1152 tools/trailer/frames
//   5) 配乐：        node tools/trailer/score.mjs tools/trailer/score.wav
//   6) 编码：        ffmpeg -framerate 24 -i tools/trailer/frames/f_%05d.jpg -i tools/trailer/score.wav \
//                      -c:v libx264 -pix_fmt yuv420p -crf 20 -preset slow -c:a aac -b:a 192k \
//                      -movflags +faststart -shortest media/zhaoyin-trailer.mp4
// 可选环境变量：CDP_PORT（默认 9333）、PAGE_URL（默认 http://127.0.0.1:8765/index.html）
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = +(process.env.CDP_PORT || 9333);
const PAGE_URL = process.env.PAGE_URL || "http://127.0.0.1:8765/index.html";
const W = 1280, H = 720;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
class CDP {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map();
    ws.addEventListener("message", (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && this.pending.has(m.id)) { const { res, rej } = this.pending.get(m.id); this.pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
    });
  }
  send(method, params = {}) { const id = ++this.id; return new Promise((res, rej) => { this.pending.set(id, { res, rej }); this.ws.send(JSON.stringify({ id, method, params })); }); }
  async eval(expr, awaitPromise = true) {
    const r = await this.send("Runtime.evaluate", { expression: expr, awaitPromise, returnByValue: true });
    if (r.exceptionDetails) throw new Error("EVAL: " + (r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text));
    return r.result.value;
  }
}
async function connect() {
  const list = await (await fetch("http://127.0.0.1:" + PORT + "/json/list")).json();
  const t = list.find((x) => x.type === "page");
  if (!t) throw new Error("Chrome CDP 上没有可用页面，请确认无头 Chrome 已用 --remote-debugging-port 启动");
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener("open", res); ws.addEventListener("error", rej); });
  const c = new CDP(ws);
  await c.send("Runtime.enable"); await c.send("Page.enable");
  return c;
}
const [mode, ...args] = process.argv.slice(2);
const c = await connect();
const ev = (x) => c.eval(x);
await c.send("Page.addScriptToEvaluateOnNewDocument", { source: "window.__errs=[];window.addEventListener('error',e=>window.__errs.push('ERR:'+e.message+' @'+(e.filename||'')+':'+e.lineno));window.addEventListener('unhandledrejection',e=>window.__errs.push('REJ:'+(e.reason&&e.reason.stack||e.reason)));" });
await c.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await c.send("Page.navigate", { url: PAGE_URL + "?t=" + Date.now() });
let ok = false;
for (let i = 0; i < 120; i++) { await sleep(500); try { if (await ev("!!(window.__zhaoyin && window.__zhaoyin.ready)")) { ok = true; break; } } catch (e) {} }
if (!ok) { console.log("page not ready: " + PAGE_URL); process.exit(1); }
const filmSrc = fs.readFileSync(path.join(HERE, "film.js"), "utf8");
const t0 = Date.now();
console.log("init:", await ev(filmSrc));
console.log("initMs:", Date.now() - t0);
const save = (file, dataUrl) => fs.writeFileSync(file, Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64"));
if (mode === "stills") {
  const specs = args.length ? args : ["0:0", "0:0.5", "0:1"];
  const dir = path.join(HERE, "stills"); fs.mkdirSync(dir, { recursive: true });
  for (const sp of specs) {
    const [s, u, ov] = sp.split(":");
    const t1 = Date.now();
    const du = await ev("__film.still(" + s + "," + u + "," + (ov === "0" ? "false" : "true") + ")");
    const f = path.join(dir, s + "_" + String(Math.round(+u * 100)).padStart(3, "0") + ".jpg");
    save(f, du);
    console.log("still", sp, "->", path.basename(f), (Date.now() - t1) + "ms");
  }
  console.log("errs:", await ev("JSON.stringify(window.__errs||[])"));
} else if (mode === "render") {
  const from = +args[0], to = +args[1];
  const dir = path.resolve(args[2] || path.join(HERE, "frames"));
  fs.mkdirSync(dir, { recursive: true });
  const t00 = Date.now(); let n = 0;
  for (let i = from; i < to; i++) {
    const f = path.join(dir, "f_" + String(i).padStart(5, "0") + ".jpg");
    if (fs.existsSync(f) && fs.statSync(f).size > 5000) continue;   // 断点续跑：跳过已存在帧
    const du = await ev("__film.frame(" + i + ")");
    save(f, du); n++;
    if (n % 24 === 0) { const el = (Date.now() - t00) / 1000; console.log("frame", i, "done", n, "avg", (el / n).toFixed(2) + "s", "eta", (((to - i - 1) * el) / n / 60).toFixed(1) + "m"); }
  }
  console.log("render done", from, "-", to, "frames", n, "in", ((Date.now() - t00) / 1000).toFixed(0) + "s");
  console.log("errs:", await ev("JSON.stringify(window.__errs||[])"));
} else {
  console.log("usage: node capture.mjs stills <shot:u...> | render <from> <to> [outDir]");
}
await c.send("Browser.close").catch(() => {});
process.exit(0);
