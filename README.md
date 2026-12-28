# PANDECTA · 肇垠纪事

![audit](https://github.com/cuirenzhe666-sys/zhaoyin/actions/workflows/audit.yml/badge.svg)

**一套自洽、可机器校验、可直接接入游戏与写作的架空世界设定工程（世界宪法 + canon 语料 + COM 编年 + REK-1 空间数据 + 自动终审工具链）**

世界：行星**安珂拉**（Angkara，半径 6,200 公里），主恒星**哈兰**（Halan），双月**忒米尔**（Temir）与**索卢**（Solu）；纪元名「**肇垠**」，元年即双魄大合璧之年。本仓库是这套世界框架的 **1.1 定稿版**，可作为小说、设定集、历史语料研究或 3D 勘界游戏的世界圣经使用。

> 3D 勘界游戏《肇垠纪事 · 第十四号界石》所需的几何坐标、多边形辖区、界石法定补位与存疑历史原位已整理在 `world/geo/`，详见下文「空间数据与 3D 勘界接口」。

## 下载

**一键打包下载（ZIP）：**

- **完整工程最新版**：[main 分支源码 ZIP](https://github.com/cuirenzhe666-sys/zhaoyin/archive/refs/heads/main.zip) —— 含宪法、全部语料、空间数据、工具脚本、测试与 CI 配置
- **v1.1 正式版发布页**：[Releases / tag v1.1](https://github.com/cuirenzhe666-sys/zhaoyin/releases/tag/v1.1) —— 各正式版本存档与分类附件
- **v1.1 完整工程包**：[固定版本源码 ZIP](https://github.com/cuirenzhe666-sys/zhaoyin/archive/refs/tags/v1.1.zip)
- **v1.1 纯世界语料包**：[zhaoyin-1.1-world-corpus.zip](https://github.com/cuirenzhe666-sys/zhaoyin/releases/download/v1.1/zhaoyin-1.1-world-corpus.zip) —— 世界宪法 1.1＋33 篇 canon＋2 篇 COM＋索引与审校文档，适合小说写作与设定阅读
- **v1.1 空间数据包**：[zhaoyin-1.1-geo-rek1.zip](https://github.com/cuirenzhe666-sys/zhaoyin/releases/download/v1.1/zhaoyin-1.1-geo-rek1.zip) —— REK-1 四大测绘文件＋index.json＋地图说明，适合直接导入 3D 勘界游戏

**单文件直接下载（点击链接进入原始文件后右键另存为，或使用直链）：**

| 文件 | 直接下载直链 |
| --- | --- |
| 世界宪法 1.1 全文（Markdown） | [世界宪法-1.1.md](https://github.com/cuirenzhe666-sys/zhaoyin/raw/main/world/constitution/世界宪法-1.1.md) |
| 机器可读总索引（schema 2.0） | [index.json](https://github.com/cuirenzhe666-sys/zhaoyin/raw/main/world/index.json) |
| 五大区多边形与首府坐标 | [lekan_regions.json](https://github.com/cuirenzhe666-sys/zhaoyin/raw/main/world/geo/lekan_regions.json) |
| 森哈详测与第十四号界石争议坐标 | [senha_survey.json](https://github.com/cuirenzhe666-sys/zhaoyin/raw/main/world/geo/senha_survey.json) |
| 行星、三陆七岛与沙桥参考坐标 | [space_reference.json](https://github.com/cuirenzhe666-sys/zhaoyin/raw/main/world/geo/space_reference.json) |
| GIS 预览地图（GeoJSON） | [lekan_map.geojson](https://github.com/cuirenzhe666-sys/zhaoyin/raw/main/world/geo/lekan_map.geojson) |
| 1.1 修订与勘误总录 | [1.1修订与勘误总录.md](https://github.com/cuirenzhe666-sys/zhaoyin/raw/main/world/audit/1.1修订与勘误总录.md) |
| 终审报告（实测生成） | [终审报告.md](https://github.com/cuirenzhe666-sys/zhaoyin/raw/main/world/audit/终审报告.md) |

命令行克隆完整仓库：

```bash
git clone https://github.com/cuirenzhe666-sys/zhaoyin.git
```

## 目录结构

| 路径 | 内容 |
| --- | --- |
| [world/README.md](world/README.md) | 世界框架总览：体例、33 篇 canon 全目与单史料张力一览表、空间数据说明 |
| [world/constitution/世界宪法-1.1.md](world/constitution/世界宪法-1.1.md) | 现行最高设定法源《世界宪法》1.1 **逐条定稿全文**（A–J 模块、异文存目 3 组、附则体例表） |
| [world/archive/v1.0/](world/archive/v1.0/) | 1.0 旧宪法锚点汇编存档（SHA-256 固定校验，仅作校勘存证） |
| [world/canon/](world/canon/) | **33 篇 canon 语料条目全文**（GEO / INS / LEX / CHR / BIO / TEC / FOL / AUD 八类齐备） |
| [world/compilations/](world/compilations/) | **独立成文的 COM 编年汇编**：`COM-001`（13 条，时序正编）、`COM-002`（20 条，层级编次） |
| [world/geo/](world/geo/) | **REK-1 空间测绘底本**：五大区多边形、森哈详测、行星海陆与三陆七岛参数、GeoJSON 预览图 |
| [world/index.json](world/index.json) | 机器可读索引（schema 2.0，由 `tools/sync_index.py` 自动生成） |
| [world/audit/终审报告.md](world/audit/终审报告.md) | 1.1 终审报告：由 `tools/audit.py` 实算生成，逐项记录复算结果与保留的存疑清单 |
| [world/audit/1.1修订与勘误总录.md](world/audit/1.1修订与勘误总录.md) | 1.0 → 1.1 全部硬伤、数值失衡、伪引与体例问题的逐项勘误对照 |
| `tools/` | 纯 Python 标准库工具：`phonology.py`、`sync_index.py`、`audit.py` |
| `tests/` | `unittest` 变异测试：在临时目录副本中注入错误，验证终审必定拦截 |
| `.github/workflows/audit.yml` | GitHub Actions CI：每次 push / PR 自动跑同步检查、全库终审与变异测试 |
| [LICENSE](LICENSE) | 官方 **CC BY 4.0** 许可全文 |

## 世界设定的根（1.1 核心锚点速查）

- **天象与历制**：忒米尔朔望月 **31.1 日**、索卢 **17.5 日**（修正 1.0 把「31 日又 1/10」误写成 31.0 的小数笔误）；大合璧周期 **5,442.5 日**（含半日之尾，日中与子夜交替），白昼可见大合璧周期 **10,885 日**，正朔大合璧下一次在 **肇垠五千四百六十九年·启元月·一日日中**。
- **一年与闰周**：回归岁实 **384.2 日**，常年 **384 日**（十二月 × **32 日**），五年一闰周于闭户月后加**闰晷日**（闰晷日为岁余空候，不签约、不婚配、不开市）。一日 **16 刻**、一刻 **90 息**，共 **1,440 息**（一息合标准时一分钟）。十二月名全齐：启元月、芽月、下种月、初霖月、涨水月、丰渠月、穗月、雁月、雨足月、收禾月、敛仓月、闭户月；分旱季（1–3 月）、雨季（4–9 月）、凉季（10–12 月）。
- **海陆与政区**：三大陆**雷坎、奥瓦斯、忒伦**，大岛七；**阿舒恩裂谷**为雷坎与奥瓦斯之界（最窄处 42 公里，旱季北支沙桥得通）。雷坎东南设五大治区：**森哈、科拉德、维洛尔、阔尔玛、阿舒恩**，五区实测多边形面积合计 **317,070 km²**（雷坎全陆概略约 312 万 km²）；都城**科拉德**，森哈大区首府**森哈城**（森哈实测净领陆 **21,864 km²**，外接框 31,968 km² 非实土面积）。
- **度量、币制与赋役**：1 里＝320 公尺；1 亩＝5,000 平方尺＝512 平方公尺；1 斗＝12 升、准十公斤。常田每亩岁纳正赋一斗二升＝**十二公斤**（二十斤），按 1 科朗折粮 32 公斤折 **0.375 科朗＝三记七岑五分（375 分）**。币制四级十进：**1 科朗＝10 记＝100 岑＝1,000 分**（无「厘」位）。丁役每户岁 **30 日**，一丁日折钱 **0.2 科朗（二记）**，一户全折 **6 科朗**。授田口均八亩、户均四十亩；里—乡—邑按十户、十里、五乡递进。
- **工造与禁技**：水轮径 ≤ 12 公尺、渠深 ≤ 4 公尺、城墙高 ≤ 15 公尺、帆高 ≤ 18 公尺、桥单跨 ≤ 40 公尺、路宽 ≤ 12 公尺；渠面宽不得小于底宽。冶铸火料限**薪柴、干草、煤饼**三物（**木炭不入冶炉**），炉温法定上限 **1,200℃**；逾 1,200℃ 未逾 1,350℃ 为「过火」，逾 1,350℃ 入禁技。禁技四项：蒸汽压力机械、火药类爆燃物、**发条坠锤之自动机械**（水力漏刻、直轴水轮磨等直动之器豁免）、炉温逾 1,350℃ 之冶炼。
- **民人与三族**：塔伦人均寿 62 岁、乌尔梅克人 78 岁、曾卡人 54 岁；年满十六周岁成丁，六十周岁以上老免。人物年齿一律按**周岁**计算（无「肇垠〇年」，肇垠前一年紧接元年）。婚姻之禁为**同家支不婚、五服内不婚**（「塔」为族称非私姓）；曾卡船籍港名非血缘私姓。
- **史料五级与裁决三序（CON-I-03、CON-I-04）**：一级官修方志律条（官修残本可验来历仍属一级），二级官册簿籍，三级词典正名录，四级口传私记私谱，五级无考残卷。三序**依次**行使：官修压私记 → 近时压远时（原始撰成或实测年月，重抄不算近时）→ 多证压孤证（同源传抄不算多证）；前序能裁则不启动后序，皆不能裁列**存疑**。底本阙残依 `CON-I-06` **不补断**，现行法令与历法行政**法定先行**。

## 内容清单与规模

| 模块 | 内容与规模 |
| --- | --- |
| CON | 《世界宪法》1.1 全文：`CON-A` 至 `CON-I` 连续编号公理 64 条（A7 B8 C8 D6 E5 F6 G10 H6 I8）＋ `CON-J-01`–`CON-J-20` 锚点 20 条，共 **84 个正式条文编号**；异文存目 3 组 |
| GEO（8 篇） | 森哈大区方志（GEO-R1-001）、科拉德大区（GEO-R1-003）、维洛尔大区（GEO-R1-004）、阔尔玛大区（GEO-R1-005）、阿舒恩大区（GEO-R1-006）、森哈城志（GEO-P1-002）、阿舒恩裂谷与旱季沙桥志（GEO-P1-003）、三陆七岛海道总志（GEO-P1-004） |
| INS（3 篇） | 首纪田赋律九条全律辑本（INS-L-001）、官署与试吏条格十条（INS-P1-001）、军戍与边备条略九条（INS-P1-002） |
| LEX（4 篇） | 森哈（LEX-W-00001）、科朗（LEX-P1-002）、肇垠历十二月名（LEX-P1-003）、安珂拉（LEX-W-00002） |
| CHR（2 篇） | 纪元元年双魄合璧定纪（CHR-Y0001-001）、肇垠三年大旱与裂谷沙桥之役（CHR-P1-001） |
| BIO（5 篇） | 垦长乌里（BIO-P1-001）、岑禾家支三房（BIO-P1-002）、乌尔梅克族志（BIO-P1-003）、曾卡族志（BIO-P1-004）、沙桥船主鲁卡·穆拉（BIO-P1-005） |
| TEC（4 篇） | 丰水渠（TEC-P1-001）、阔尔玛北坡铁砂炉（TEC-P1-002）、恒水漏壶（TEC-P1-003）、岑岭海盐晒法（TEC-P1-004） |
| FOL（3 篇） | 双魄合璧谣（FOL-P1-001）、界石书（FOL-P1-002）、祠祀与双魄俗信录（FOL-P1-003） |
| AUD（4 篇） | 赋律方志互证补边（AUD-C-00001）、第十四号界石考（AUD-P1-001）、双魄合璧月日考（AUD-P1-002）、承祀田与析产覆算考（AUD-P1-003） |
| COM（2 篇） | 《肇垠编年》13 条时序正编（COM-001）、《肇垠编年·续编》20 条层级编次（COM-002），均已独立成文 |

全部 33 篇 canon 的主史料张力及裁断结论见 [world/README.md](world/README.md#史料张力一览每篇恰好-1-处主张力)。

## 工具链与验证（零第三方依赖）

环境要求：Python **3.10+**（本机与 CI 均直接可跑，无需 `pip install`）。

```bash
# 1. 同步派生 ref_ids、world/index.json 与 world/README.md
python tools/sync_index.py

# 2. 只检查索引与 ref_ids 是否同步（不写盘）
python tools/sync_index.py --check

# 3. 全库终审：体例、禁语、单张力、引用闭合、CON-I-07 回引、音系、空间几何、历法算术、索引与报告同步
python tools/audit.py

# 4. 变异测试（在 tempfile 临时副本上注入 28 类错误与边界场景，验证终审与测试必拦截）
python -m unittest discover -s tests
```

### 工具设计要点

- **`ref_ids` 自动派生**：正文引用（首尾 `---` 之间）用 `ID_RE` 扫描，与头部 `ref_ids` 严格一一对应；手改 `ref_ids` 或改正文不跑同步都会被 `audit.py` 拦下。
- **音系模块 `tools/phonology.py`**：实现 `CON-E-01..04` 与 `CON-F-01` 的辅音、韵尾、CV/CVC 音节、白名单辅音丛、`Senha` 历时豁免、零声母白名单与重音规则；`audit.py` 同时跑正例清单和内置负例防模块被掏空。
- **终审报告可复现**：`终审报告.md` 不含无公式的主观质量分，也不靠手工改分；运行 `python tools/audit.py --write-report` 只在其馀检查全绿时按实算指标重写报告，`audit.py` 会核对报告与当前语料指标同步。
- **变异测试隔离**：所有测试均把仓库复制到系统临时目录再改坏，绝不触碰工作区真实文件。

## 空间数据与 3D 勘界接口（REK-1）

`world/geo/` 为游戏与程序提供法定测绘底本（`CON-C-07`）：

- **坐标系 `REK-1`**：平面直角坐标，单位公里；原点 `(0, 0)` 为都城科拉德城古观象台圭表石心，`x` 正东为正、`y` 正北为正。3D 引擎若 1 公尺＝1 单位，把 REK-1 坐标乘 **1,000** 即得米制世界坐标。
- **文件说明**：
  - `lekan_regions.json`：五大区多边形顶点、面积、首府坐标与邻区关系（相互无重叠、共边一致）。
  - `senha_survey.json`：森哈边界分段长度、维洛尔河界河与丰水渠折线、第十二至十七号镇界石（T13 `(89.0, 9.6)`、T15 `(105.0, 10.8)` 等）、第十四号石争议结构、三段沙洲多边形、聚落与盐场、北渔场暂捕线。
  - `space_reference.json`：行星与恒星、双月周期、三季、三陆、泽伦洋、七岛中心与港市坐标、阔尔玛峰／岑顶／裂谷窄槽／旱季沙桥关键坐标。
  - `lekan_map.geojson`：供 GIS 预览的经纬度近似映射要素（`properties.kind` 区分 region / capital / river / canal / boundary_stone / legal_backfill / recorded_old_pos / sandbar / island）；精确逻辑请读上述 `.json` 中的 REK-1 公里坐标。
- **第十四号界石核心玩法数据**：`stone_14_dispute` 将**法定补石施工位置** `R14 = (97.0, 10.2)`（T13–T15 中点，`CON-C-02` 法定先行）与**失石前历史原位** `C14 = (95.8, 11.5)`（科拉德志记）、`S14 = (98.4, 8.8)`（森哈志记，三序存疑）分离存储。游戏可让玩家按 R14 合法立石通关行政任务，同时勘查 C14/S14 古河床堤岸证据解开旧田赋追偿之谜。

## 3D 勘界游戏《肇垠纪事 · 第十四号界石》

仓库内的 [public/index.html](public/index.html) 是按 **1.1 定稿世界框架**制作的 three.js 程序化 3D 勘界游戏：几何坐标、界石位次、残篇落点全部由 `world/geo/senha_survey.json`、`world/canon/` 与 `world/constitution/世界宪法-1.1.md` 换算而来，three.js r170 已随仓库放在 `public/vendor/`，无需联网或安装依赖。

**在线试玩（GitHub Pages）**：<https://cuirenzhe666-sys.github.io/zhaoyin/> —— 由 `.github/workflows/pages.yml` 在每次 `public/` 更新时自动发布。

**运行**（ES 模块需经本机 HTTP 服务打开，不能直接双击 `file://`）：

```bash
python -m http.server 8080 --directory public
# 或：npx serve public -l 8080
# 浏览器访问 http://127.0.0.1:8080/index.html
```

**玩法**：自森哈城北门启程 → 验看五座存界石（第十二、十三、十五、十六、十七号）与 R14 基槽 → 寻回八篇语料残篇（Tab 开合法典）→ 按 `CON-C-02`、`CON-I-04` 在 R14 法定补位重勘立石 → 勘界台终裁：科拉德说（C14）、森哈说（S14）或依宪重勘（正解，解锁终裁附录 `AUD-P1-001`）。操作：WASD 行走、Shift 疾行、空格跳、E 检视、Tab 法典、R 连线重勘、V 裁决；鼠标拖动转向、滚轮缩放。

**缩尺与建模说明**：

- 世界坐标按 **REK-1：1 公里 = 4 公尺**换算（原点即科拉德古观象台，游戏世界以森哈测区为中心），界石与残篇相对方位严格对应测绘底本；河道、丰水渠槽、城墙、街巷等**横向尺寸为适合第三人称行走视角已按比例放大**，非 1:1 还原。
- 全部场景为程序化高模：圆角块面砌筑的森哈城（六门重檐城楼、角楼、鼓楼、女墙雉堞、城内环街民居与郭厢）、测影台圭表十二石柱、古河床带五石与坍岸残基、丰水渠十二闸桥与水面着色器、漕船、水轮磨坊、盐场、冶炉、128 株林木与草石，以及双月、晚霞与实时阴影；贴图均由 Canvas 程序化生成。
- 建模细节：所有四坡屋顶为反宇凹曲面（近脊陡、近檐缓）并带翼角起翘与檐角外翘，配四条戗脊与翘角宝珠；民居带台基阶条石、柱础与檐下托木、石门套＋木门框＋门槛＋双铺首门环＋两级石阶，前后与山墙为带窗楣小披檐的格棂窗；树木为根部外扩的旋成树干＋三支主枝＋五团树冠，柳树另加冠缘下垂柳条。民居、桥栏与绞盘均用带朝向的矩形碰撞体，镜头遇墙自动拉近。

## 游戏简介 · 宣传片《肇垠纪事 · 第十四号界石》

[![《肇垠纪事 · 第十四号界石》48 秒宣传片封面](media/poster.jpg)](media/zhaoyin-trailer.mp4)

**点上方封面观看 48 秒宣传片**（[media/zhaoyin-trailer.mp4](media/zhaoyin-trailer.mp4)，1280×720 · 24 fps · 2.39:1 遮幅 · 14.2 MB）。

- 在线试玩页 <https://cuirenzhe666-sys.github.io/zhaoyin/> 的标题屏新增了 **「▶ 观看宣传片 48″」** 按钮：点开即在弹层内播放（成片副本位于 [public/media/zhaoyin-trailer.mp4](public/media/zhaoyin-trailer.mp4)，随 Pages 一起发布），按 Esc 或点遮罩关闭，点「受命启程」会自动停片。
- 全片画面由本仓库 `public/` 的 three.js 世界**离线逐帧**摄制（1152 帧），无任何外部素材；配乐由 `tools/trailer/score.mjs` 纯代码合成。
- 七镜分镜：丰水盆地远景 → 森哈城绕城低掠 → 丰水渠越闸飞行 → 塔氏村宗祠 → 古河床带六石 → R14 连线重勘 → 双月夜俯瞰盆地。摄制脚本（`film.js`、`capture.mjs`、`score.mjs`）与复现步骤见 [tools/trailer/README.md](tools/trailer/README.md)。

## 概念片 ·《肇垠纪事 · 世界框架 v1.1》

[![《肇垠纪事 · 世界框架 v1.1》128 秒原创概念片封面（森哈城轴测全景）](media/poster-framework-v1.1.jpg)](media/zhaoyin-framework-v1.1-film.mp4)

**点上方封面观看 128 秒原创概念片**（[media/zhaoyin-framework-v1.1-film.mp4](media/zhaoyin-framework-v1.1-film.mp4)，1920×1080 · 24 fps · 2.39:1 遮幅 · H.264 + AAC · 44.0 MB）。

- 与 48 秒游戏宣传片相互独立：不复用其镜头、配乐或分镜，只按 v1.1 世界宪法与 canon 语料重新制作。主题是「把文明写成可以被校验的文字」。
- 全片画面由 Canvas 2D 纯程序化逐帧渲染（3,072 帧），无任何外部图片、视频或音频素材；配乐由 `score-v2.mjs` 纯代码合成。
- 十章：序 → 01 宇宙 → 02 历法 → 03 法度 → 04 疆域 → 05 城郭（森哈城轴测全景）→ 06 人物（两段舞台式对白《界石书》《穆拉港》）→ 07 史料（三序裁决与「存疑」印）→ 08 案例（第十四号界石 R14 中分复原）→ 09 校验（终审 PASS）→ 片尾。
- 事实、数字、坐标、名称均出自 v1.1 语料与数据；人物对白为演绎，画面内逐段标注「依据原文演绎」与出处（`FOL-P1-002`、`BIO-P1-005`，其中「米娜」为演绎称谓）。
- 摄制脚本（`film.js`、`data.js`、`index.html`、`capture.mjs`、`score-v2.mjs`）与复现步骤见 [tools/film-v1.1/README.md](tools/film-v1.1/README.md)。

## 许可

本仓库世界设定文本、空间数据与配套校验工具以 **CC BY 4.0** 发布（全文见根目录 [LICENSE](LICENSE) 与 [world/LICENSE.md](world/LICENSE.md)）：可自由复制、分发、改编，须署名「PANDECTA 文明语料工程 · 肇垠纪事」并标明修改。
