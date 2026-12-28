# 概念片摄制工具 ·《肇垠纪事 · 世界框架 v1.1》

成片：[media/zhaoyin-framework-v1.1-film.mp4](../../media/zhaoyin-framework-v1.1-film.mp4)（1920×1080，24 fps，128 s，2.39:1 遮幅，H.264 High + AAC 256k，约 44 MB）。
主题：**把文明写成可以被校验的文字**。全片 10 章画面由 Canvas 2D **纯程序化逐帧**渲染，无任何外部图片、视频或音频素材；配乐由 `score-v2.mjs` 纯代码合成。事实、数字、坐标、名称全部取自本仓库 v1.1 的世界宪法与 canon 语料；人物对白为演绎，画面内逐段标注「依据原文演绎」与出处。

## 分镜（10 章，共 128 s）

| 时间 | 章节 | 画面 | 数据来源 |
| --- | --- | --- | --- |
| 0–8 | 序 | 开篇提问「如果文明可以被书写，它能否同时被计算、质疑、校验？」 | — |
| 8–19 | 01 宇宙 | 安提拉恒星系、爱利拉与双月、31.1 / 17.5 / 5,442.5 天 | CON-A |
| 19–31 | 02 历法 | 十二月名、16 时制、384 日、1,440 分、五年一闰 | CON-B · LEX |
| 31–42 | 03 法度 | 度量衡与 `CON-A`…`CON-J` 条文结构 | CON |
| 42–53 | 04 疆域 | 五区多边形与面积合计 317,070 km² | GEO · REK-1 |
| 53–64 | 05 城郭 | 森哈城轴测全景：城楼六门、鼓楼、官渠 2 条、官仓 4 座、城壕、丰水渠；11,000 户 / 55,000 口 | GEO-P1-002 |
| 64–78 | 06 人物 A《界石书》 | 森哈户曹书吏塔·伏兰·阿苏 × 科拉德田曹主簿（原文未载其名）对白；旁注 CON-I-06、校记 CON-C-08 | FOL-P1-002（演绎） |
| 78–92 | 06 人物 B《穆拉港》 | 沙桥船主鲁卡·穆拉 × 其女米娜（演绎称谓）对白；官册「雨足月二十日卒于家」与《风涛余话》「闭户月卒于舵楼」定疑 | BIO-P1-005（演绎） |
| 92–102 | 07 史料 | 异文三序裁决与「存疑」印：文本层级 → 距时远近 → 多证互证 | CON-I-04 |
| 102–114 | 08 案例 | 第十四号界石 R14 中分复原：R14 = T13—T15 中点，C14 / S14 两说并陈，1,769 / 1,980 / 3,748 m | 勘界案例 |
| 114–128 | 09 校验 | 终审 PASS：84 条 CON、33 篇 canon、782 个去重引用、28 类变异测试，片尾链接 | index.json · 终审报告 |

## 文件

- `index.html` + `data.js`：1920×1080 画布页面与 v1.1 真实数据（五区多边形、森哈六石、R14/C14/S14、十二月名、章节表）。
- `film.js`：核心画面脚本（10 章场景、人物绘制 `drawPerson`、舞台对白 `scenePeople`、胶片颗粒/暗角/顶底状态栏）。
- `capture.mjs`：通过 Chrome DevTools Protocol 驱动无头 Chrome 逐帧调用 `__film.frameAt(t)` 并写出 JPEG（可断点续跑）。
- `score-v2.mjs`：纯 Node 合成 128 s 44.1 kHz 立体声 WAV（D 小调；铺底 pad、Karplus-Strong 拨弦、钟磬、鼓、气声 riser、海潮、微光、Schroeder 混响）。

## 复现步骤

```bash
# 1) 静态服务（仓库根目录执行；capture.mjs 默认连接 127.0.0.1:8766）
python -m http.server 8766 --bind 127.0.0.1 --directory tools/film-v1.1

# 2) 无头 Chrome（另开一个终端，需 Chrome 112+）
chrome --headless=new --remote-debugging-port=9334 --window-size=1920,1080 --hide-scrollbars --mute-audio about:blank

# 3) 先出几张静帧核对（时间单位：秒）
node tools/film-v1.1/capture.mjs stills 4 13 25 59 72 85 97.5 121

# 4) 全片 3072 帧（可中断后重跑续渲）
node tools/film-v1.1/capture.mjs render 0 3072 tools/film-v1.1/frames

# 5) 配乐
node tools/film-v1.1/score-v2.mjs tools/film-v1.1/score-v2.wav

# 6) 混流编码
ffmpeg -y -framerate 24 -i tools/film-v1.1/frames/f_%05d.jpg -i tools/film-v1.1/score-v2.wav \
  -c:v libx264 -pix_fmt yuv420p -crf 16 -preset slow -c:a aac -b:a 256k \
  -movflags +faststart -shortest media/zhaoyin-framework-v1.1-film.mp4
```

> 字体：标题用楷体（STKaiti / KaiTi），正文用宋体（Noto Serif SC / STSong / SimSun），西文与数字用系统无衬线体；缺失时回退到系统衬线体，字形会略有差异。
> `capture.mjs` 结束时默认会关闭它连上的页面；如与日常调试共用无头 Chrome，请先保存其他标签页。
> `frames/`、`stills/`、`score-v2.wav` 为中间产物，不入库。
