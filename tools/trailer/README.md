# 宣传片摄制工具 ·《肇垠纪事 · 第十四号界石》

成片：[media/zhaoyin-trailer.mp4](../../media/zhaoyin-trailer.mp4)（1280×720，24 fps，48 s，2.39:1 遮幅，H.264 + AAC）。
全部画面由 `public/` 里的 three.js 世界**离线逐帧**摄制，无任何外部素材；配乐由 `score.mjs` 纯代码合成。

## 分镜（7 镜，共 48 s）

| 时间 | 镜头 | 画面 | 字幕 |
| --- | --- | --- | --- |
| 0.0–6.6 | 壹 | 黄昏高空推近丰水盆地：森哈城、丰水渠与十二闸桥、远海落日（叠开篇标题） | 丰水盆地 · 河渠纵横 |
| 6.6–15.2 | 贰 | 绕森哈城一周后俯冲低掠北门，看中央圣坛与落日在南墙后 | 森哈城 · 六门重楼 |
| 15.2–23.2 | 叁 | 沿丰水渠低空越闸飞行，穿过水轮、漕船与闸桥 | 丰水渠 · 十二闸桥 |
| 23.2–28.4 | 肆 | 越过村口木牌坊，落到塔氏宗祠、香炉与第八号闸碑前 | 塔氏村 · 宗祠 |
| 28.4–34.4 | 伍 | 沿古河床带东行，掠过十二至十七号界石与坍岸残基 | 古河床带 · 十二至十七号界石 |
| 34.4–39.4 | 肆→陆 | 开启连线重勘（T13—T15 连线 + R14 中分环/光柱/orb）绕行第十四号界石 | 依宪重勘 · 第十四号界石 |
| 39.4–48.0 | 柒 | 入夜，自 R14 升起俯瞰盆地；双月近合（忒米尔与索卢）高悬，叠片尾标题 | — |

- `film.js`：注入页面的摄制脚本（镜头轨迹 `SHOTS`、两套调色 `LOOKS`、字幕 `CAPS`、2.39:1 黑边/暗角/颗粒/叠化/标题合成），挂到 `window.__film`。
- `capture.mjs`：通过 Chrome DevTools Protocol 驱动无头 Chrome 逐帧调用 `__film.frame(i)` 并写出 JPEG（可断点续跑）。
- `score.mjs`：纯 Node 合成 48 s 立体声配乐（铺底和声 pad、拨弦 pluck、钟磬 bell、低鼓、风、水声、riser、Schroeder 混响）。

## 复现步骤

```bash
# 1) 静态服务（仓库根目录执行）
npx serve public -l 8765        # 或 python -m http.server 8765 --directory public

# 2) 无头 Chrome（另开一个终端，需 Chrome 112+）
chrome --headless=new --remote-debugging-port=9333 --window-size=1280,720 about:blank

# 3) 先出几张静帧核对构图（shotIdx:u，可加 ":0" 关掉字幕）
node tools/trailer/capture.mjs stills 0:0.5 3:0.5 5:0.5 6:0.8

# 4) 全片 1152 帧（约 20 分钟，可中断后重跑续渲）
node tools/trailer/capture.mjs render 0 1152 tools/trailer/frames

# 5) 配乐
node tools/trailer/score.mjs tools/trailer/score.wav

# 6) 混流编码
ffmpeg -framerate 24 -i tools/trailer/frames/f_%05d.jpg -i tools/trailer/score.wav \
  -c:v libx264 -pix_fmt yuv420p -crf 20 -preset slow -c:a aac -b:a 192k \
  -movflags +faststart -shortest media/zhaoyin-trailer.mp4
```

> `capture.mjs` 结束时默认会关闭它连上的页面；如与日常调试共用无头 Chrome，请先保存其他标签页。
> 字体：标题用楷体（STKaiti / KaiTi），字幕用思源宋体（Noto Serif SC / STSong / SimSun），缺失时回退到系统衬线体。
