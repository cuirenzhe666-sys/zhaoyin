#!/usr/bin/env python3
"""PANDECTA 索引与 ref_ids 同步器（CON-I-05 / CON-I-02 / CON-I-07）。

纯 Python 标准库实现，零第三方依赖。
职责：
1. 从每篇 canon 正文（首尾独立 `---` 分隔线之间）扫描 ID_RE，派生排序后的 ref_ids
   并写回文首 `- **ref_ids**：` 行；正文引用与 ref_ids 一一对应，杜绝手填。
2. 生成机器可读索引 `world/index.json`（schema_version = "2.0"），收录宪法、
   33 篇 canon 与独立成文的 COM 汇编；不内嵌未经实算的 quality_score。
3. 同步生成 `world/README.md`（目录、体例与 33 条单史料张力一览）。

用法：
    python tools/sync_index.py           # 写盘同步
    python tools/sync_index.py --check   # 只检查是否与磁盘一致，不一致退出码 1
"""

from __future__ import annotations

import argparse
import json
import pathlib
import re
import sys

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent

ID_RE = re.compile(
    r"(?<![A-Za-z0-9\-])"
    r"(?:CON-[A-Z]-\d{2}|CON-1\.1|COM-\d{3}|(?:GEO|INS|LEX|CHR|BIO|TEC|FOL|AUD)-[A-Z]+\d*-\d{3,5})"
    r"(?![A-Za-z0-9\-])"
)
CON_RULE_RE = re.compile(r"^CON-[A-Z]-\d{2}$")
CANON_ID_RE = re.compile(r"^(GEO|INS|LEX|CHR|BIO|TEC|FOL|AUD)-[A-Z]+\d*-\d{3,5}$")
FOOTER = "*PANDECTA 文明语料工程 · 肇垠纪事*"
TENSION_CATEGORIES = ("互斥", "异文", "数值歧义", "缺页", "评价分歧")

CONSTITUTION_REL = "world/constitution/世界宪法-1.1.md"
ARCHIVE_10_REL = "world/archive/v1.0/世界宪法-1.0-锚点汇编.md"

MODULE_RULE_COUNTS = {
    "A": 7, "B": 8, "C": 8, "D": 6, "E": 5,
    "F": 6, "G": 10, "H": 6, "I": 8, "J": 20,
}

# 33 篇 canon 的核准摘要（新条目若未在表中登记，自动退用正文首段撮述，并由 audit 检查非空）。
SUMMARIES = {
    "AUD-C-00001": "森哈赋律与方志互证：补界费与亩赋折色复算；第四条官授田折纳官本残行与传抄补文依 CON-I-06 列存疑",
    "AUD-P1-001": "第十四号镇界石考：法定补石位置 R14 依 CON-C-02 定于 (97.0, 10.2) 行政先行；旧石历史原位 C14/S14 三序不裁列存疑",
    "AUD-P1-002": "肇垠元年双魄合璧月日考：官历启元月一日日中（一级官历与二级《天象簿》）依第一序胜五级残卷三日说",
    "AUD-P1-003": "承祀田与析产覆算考：350/220/100 亩按 CON-G-02 重算、嫁资上限与未成丁折役；过割亩数 60.3/39.7 依第二序近时压远时断各 50 亩",
    "BIO-P1-001": "垦长塔·岑禾·乌里（生元年启元月十二日、卒五十七年闭户月十六日，享年 56 周岁）：十九年十八周岁中试吏，垦长任期十五年；考课上功从官册，水沙因果存疑",
    "BIO-P1-002": "塔氏岑禾家支三房世系与析产：阔兰 350 亩析 150/100/100，乌里 220 亩再析 132/88（承祀额各代重定），支房百亩二子均分各五十；承祀田长房世守",
    "BIO-P1-003": "乌尔梅克族志：阔尔玛在册 138,000 人，均寿 78 岁；本名＋氏族名连写规则（Tulasalan、Tulandantu）与高原畜牧、矿冶、婚俗及族际交往",
    "BIO-P1-004": "曾卡族志：族称 Sengka（seŋ·ka），善航海晒盐，均寿 54 岁与出海先立养嗣、抚恤先给本船之俗；船籍港名非血缘私姓",
    "BIO-P1-005": "沙桥船主鲁卡·穆拉（生肇垠前八年芽月九日、卒四十四年雨足月二十日，51 周岁）：曾卡船籍港名制度、私船小海燕号与《风涛余话》晚卒于舵楼讹闻之辨",
    "CHR-P1-001": "肇垠三年大旱与裂谷沙桥之役：下种月六日启衅至三十日《沙桥互市约》、初霖月三日封桥；窄颈 18 公尺分道之制与三方伤亡 37 亡 92 伤复算",
    "CHR-Y0001-001": "肇垠元年启元月一日日中双魄合璧定纪：观象、漏刻、司晨、史馆与颁历使二十七人仪注；同日颁历、颁律、定疆域，后世闰周与合璧链条",
    "FOL-P1-001": "《双魄合璧谣》六章民谣本体与采录题注：采录者塔·岑禾·苏里于肇垠五十年三月四日采录，闰周异文「五年添一日」正「四年」讹字",
    "FOL-P1-002": "界石书（森哈户曹书吏塔·伏兰·阿苏致科拉德田曹主簿，肇垠三十三年雁月二日）：补界费 43.75 科朗、沙洲连线谬议存真校驳与钞尾阙文不补",
    "FOL-P1-003": "祠祀与双魄俗信录：《迎双魄》《送船灯》等四首歌辞本体、双魄与祠祀俗信；「双灯照水各西东」依第三序多证压孤证裁断",
    "GEO-P1-002": "森哈城志：城中心 (150, -46)，四至交点距离与山川水系；城内 1,100 户、关外 9,900 户合 11,000 户 55,000 口，城郊田 68,000 亩与官仓储备",
    "GEO-P1-003": "阿舒恩裂谷与旱季沙桥志：硬沙脊 86 公里与浅涉段 58.897 公里（合 144.897 公里），接岸木栈引桥 108 公尺、常驻戍卒 240 名与桥西栈镇 500 户编赋",
    "GEO-P1-004": "三陆七岛海道总志：雷坎、奥瓦斯、忒伦三陆 875 万 km² 概略与占安珂拉表面积约 1.81%，七岛面积港市与另册 1,500 农户赋税、深海绳测歧义",
    "GEO-R1-001": "森哈大区（第一大区）方志：实测净陆 21,864 km²（外接框 216×148 km＝31,968 km²），编户 355,000 户 177.5 万口、耕田 1,420 万亩、岁赋粮 1.704 亿公斤折 5,325,000 科朗，第十四号界石与沙洲之争",
    "GEO-R1-003": "科拉德大区方志：都城所在（圭表石心 REK-1 原点 (0,0)），官署中枢、编户配额与古观象台圭表石心城址未迁考",
    "GEO-R1-004": "维洛尔大区方志：维洛尔河上游与清津渡 (-10, 110) 通航起点、河谷航道里程、一千二百公里通航段起算之争与编户赋役",
    "GEO-R1-005": "阔尔玛大区方志：主峰阔尔玛峰 4,720 公尺与雪线 2,000 公尺上无常住人口、乌尔梅克牧户另册与铁砂矿带编赋",
    "GEO-R1-006": "阿舒恩大区方志：裂谷北支沙桥东岸通道、沙嘴起点 (432, 152) 实测坐标与丘陵灌田编赋、沙桥西端起止之争",
    "INS-L-001": "《首纪田赋律》全律辑本九条：补界每三里一科朗、亩十二公斤折三记七岑五分、授田析产、第四条官授田折纳阙文、丁役六科朗、垦长与起科罚则、元年启元月一日施行",
    "INS-P1-001": "《官署与试吏条格》十条：五曹官署、出身三途、禁流籍应试限制、除三余一年收禾月会试、十六周岁核验、考课、罚则四等与肇垠四年收禾月一日施行",
    "INS-P1-002": "《军戍与边备条略》九条：常备戍卒与民丁协防分途、禁火器、三季换防与沙桥 1,200 名兵额、工造上限、军粮年额与四年启元月一日施行",
    "LEX-P1-002": "词条：科朗（Kolan，ko·lan）：名词、十进四级币制 1 科朗＝10 记＝100 岑＝1,000 分＝32 公斤粮；词源「地名说／记数说」三序不裁并存待勘",
    "LEX-P1-003": "词条：肇垠历十二月名：十二月汉语名与拉丁转写 Kila 至 Kora 十二词音系校记（含月名豁免 Luma/Ruma 后缀）、纪月用例与启元／启原语源存疑",
    "LEX-W-00001": "词条：森哈（Senha）：sen·ha 两音节，CON-E-04 历时音变 nh 唯一豁免词，末音节 ha 非四后缀故为专名；连写省符异说存校",
    "LEX-W-00002": "词条：安珂拉（Angkara）：aŋ·ka·ra 三音节、首音节零声母 aŋ 与 ŋk 白名单辅音丛；时刻换算与正字 Angkara 胜脱 g 异写 Ankara 之考",
    "TEC-P1-001": "丰水渠：渠闸与漕运：折线四点总长 96.0 公里（300 里）、十二闸、渠深 3.2 公尺、底宽 8 公尺水面宽 12.2 公尺、青石砌块与砌体 3.84 m³/m 定额、水轮 11 公尺与复明之防",
    "TEC-P1-002": "阔尔玛北坡铁砂炉：含铁 32%–41% 按 32% 下限、实收率 75% 得每火 192 斤铁（24% 砂铁比），十二炉年产 1,382,400 斤＝829.44 吨铁；煤饼薪柴炉料与 1,200℃／1,350℃ 温控红线",
    "TEC-P1-003": "漏刻台恒水漏壶志：受水壶 25×24 公分、容 96 升，日漏 86.4 升、每分钟 60 cm³ 流量升 144 公分、浮箭 160 小格每格九息；一日 1,440 息与 16 刻制闭合",
    "TEC-P1-004": "岑岭海盐晒法：十八所盐场年产 360 万斗（3.6 万吨），滩晒 270 万斗与薪煎 90 万斗；每吨盐耗海水 50 吨、滩晒年耗海水 135 万吨、薪耗与工日 466,560 复算",
}

TYPE_NAMES = {
    "GEO": "地理方志",
    "INS": "律令制度",
    "LEX": "词典著录",
    "CHR": "纪元与编年大事",
    "BIO": "人物与族志",
    "TEC": "工技物产",
    "FOL": "民俗文书与谣辞",
    "AUD": "考据校勘",
}


def extract_body(text: str) -> str:
    """Return canon/COM body strictly between first and last standalone `---` lines."""
    lines = text.splitlines()
    idx = [i for i, l in enumerate(lines) if l.strip() == "---"]
    if len(idx) < 2:
        return ""
    return "\n".join(lines[idx[0] + 1:idx[-1]]).strip()


def char_count(text: str) -> int:
    return len(re.sub(r"\s+", "", text))


def meta_value(lines, prefix):
    vals = [l for l in lines if l.startswith(prefix)]
    if not vals:
        return None
    v = vals[0][len(prefix):].strip()
    return v or None


def parse_canon(path: pathlib.Path, root: pathlib.Path) -> dict:
    text = path.read_text(encoding="utf-8")
    lines = text.splitlines()
    h1 = lines[0] if lines and lines[0].startswith("# ") else ""
    if " · " in h1[2:]:
        cid, title = h1[2:].split(" · ", 1)
        cid, title = cid.strip(), title.strip()
    else:
        cid, title = path.stem, h1[2:].strip()
    rel_file = path.relative_to(root / "world").as_posix()
    body = extract_body(text)
    ref_ids = sorted(set(ID_RE.findall(body)))

    typ = ""
    for l in lines[:5]:
        if l.startswith("> ") and "类型" in l:
            m = re.search(r"类型\s*([A-Z]+)", l)
            if m:
                typ = m.group(1)
    if not typ and CANON_ID_RE.match(cid):
        typ = cid.split("-")[0]

    ten_raw = meta_value(lines, "- **史料张力**：") or ""
    category, ten_text = "", ten_raw
    for cat in TENSION_CATEGORIES:
        if ten_raw.startswith(cat + " · "):
            category = cat
            ten_text = ten_raw[len(cat) + 3:].strip()
            break

    risks_raw = meta_value(lines, "- **risks**：") or ""
    risks = [seg.strip() for seg in re.split(r"[；;]", risks_raw) if seg.strip()]

    return {
        "id": cid,
        "type": typ,
        "title": title,
        "file": rel_file,
        "summary": SUMMARIES.get(cid, (re.sub(r"\s+", " ", body)[:90] + "……") if body else ""),
        "ref_ids": ref_ids,
        "char_count": char_count(body),
        "tension": {"category": category, "text": ten_text},
        "risks": risks,
        "revision_note": meta_value(lines, "- **修订记**：") or "",
        "_ref_ids_line_ok": True,
    }


def with_synced_ref_ids(text: str) -> str:
    body = extract_body(text)
    ref_ids = sorted(set(ID_RE.findall(body)))
    new_line = "- **ref_ids**：" + ("、".join(ref_ids) if ref_ids else "（无）")
    out, n = re.subn(r"(?m)^- \*\*ref_ids\*\*：.*$", lambda _: new_line, text, count=1)
    if n == 0:
        return text
    return out.rstrip() + "\n"


def parse_compilation(path: pathlib.Path, root: pathlib.Path, canon_ids, all_ids) -> dict:
    text = path.read_text(encoding="utf-8")
    lines = text.splitlines()
    h1 = lines[0][2:].strip() if lines and lines[0].startswith("# ") else path.stem
    cid, title = (h1.split(" · ", 1) + [""])[:2] if " · " in h1 else (path.stem, h1)
    cid, title = cid.strip(), title.strip()
    items = re.findall(r"(?m)^### 第 (\d+) 条 · (.+)$", text)
    mode = ""
    for l in lines[:5]:
        m = re.search(r"编次方式\s*([^\s｜]+)", l)
        if m:
            mode = m.group(1)
            break
    body = extract_body(text)
    full_corpus = "\n".join(lines[lines.index("---") + 1:]) if "---" in lines else body
    refs = sorted(set(ID_RE.findall(full_corpus)))
    return {
        "id": cid,
        "title": title,
        "file": path.relative_to(root / "world").as_posix(),
        "item_count": len(items),
        "mode": mode,
        "ref_ids": refs,
        "char_count": char_count(full_corpus),
        "previous_label": "首纪编年" if cid == "COM-001" else ("首纪编年·续编" if cid == "COM-002" else None),
    }


def build_index(root: pathlib.Path) -> dict:
    root = pathlib.Path(root)
    con_path = root / CONSTITUTION_REL
    con_text = con_path.read_text(encoding="utf-8")
    con_rule_ids = sorted(x for x in set(ID_RE.findall(con_text)) if CON_RULE_RE.match(x))

    canon_files = sorted((root / "world" / "canon").glob("*.md"), key=lambda p: p.name)
    entries = [parse_canon(p, root) for p in canon_files]
    entries.sort(key=lambda e: e["id"])
    canon_ids = {e["id"] for e in entries}

    comp_files = sorted((root / "world" / "compilations").glob("*.md"), key=lambda p: p.name)
    compilations = [parse_compilation(p, root, canon_ids, set()) for p in comp_files]
    compilations.sort(key=lambda c: c["id"])
    comp_ids = {c["id"] for c in compilations}

    all_ids = set(con_rule_ids) | {"CON-1.1"} | canon_ids | comp_ids

    by_type = {}
    for t in TYPE_NAMES:
        by_type[t] = sum(1 for e in entries if e["type"] == t)

    con_j_coverage = {}
    for i in range(1, 21):
        anchor = f"CON-J-{i:02d}"
        users = []
        for p in canon_files:
            t = p.read_text(encoding="utf-8")
            b = extract_body(t)
            cid = t.splitlines()[0].lstrip("# ").split(" · ")[0].strip()
            if anchor in ID_RE.findall(b):
                users.append(cid)
        con_j_coverage[anchor] = users

    covered_count = sum(1 for v in con_j_coverage.values() if v)
    uncovered = [k for k, v in con_j_coverage.items() if not v]

    # Check ref_ids closure in body citations across canon + COM.
    dangling = {}
    for p in canon_files:
        t = p.read_text(encoding="utf-8")
        cid = t.splitlines()[0].lstrip("# ").split(" · ")[0].strip()
        bad = sorted(set(ID_RE.findall(extract_body(t))) - all_ids)
        if bad:
            dangling[cid] = bad
    for p in comp_files:
        t = p.read_text(encoding="utf-8")
        cid = t.splitlines()[0].lstrip("# ").split(" · ")[0].strip()
        bad = sorted(set(ID_RE.findall(extract_body(t))) - all_ids)
        if bad:
            dangling[cid] = bad

    return {
        "schema_version": "2.0",
        "project": "PANDECTA",
        "title": "肇垠纪事",
        "era": "肇垠",
        "license": "CC BY 4.0",
        "generated_by": "tools/sync_index.py",
        "file_path_note": "entries[].file 与 compilations[].file 相对于 world/ 目录；constitution.file 相对于仓库根目录",
        "constitution": {
            "id": "CON-1.1",
            "title": "世界宪法",
            "file": CONSTITUTION_REL,
            "version": "1.1",
            "modules": list("ABCDEFGHIJ"),
            "module_rule_counts": MODULE_RULE_COUNTS,
            "con_rule_ids": con_rule_ids,
            "con_rule_count": len(con_rule_ids),
            "anchors": [f"CON-J-{i:02d}" for i in range(1, 21)],
            "ambiguity_slots": 3,
            "previous_version": "CON-1.0",
            "previous_version_archive": ARCHIVE_10_REL,
        },
        "compilations": compilations,
        "entries": [
            {k: v for k, v in e.items() if not k.startswith("_")}
            for e in entries
        ],
        "coverage": {
            "constitution": 1,
            "compilations": len(compilations),
            "canon": len(entries),
            "by_type": by_type,
            "total_documents": 1 + len(compilations) + len(entries),
            "con_j_anchors_total": 20,
            "con_j_anchors_covered": covered_count,
            "con_j_coverage_ratio": round(covered_count / 20.0, 4),
            "con_j_uncovered": uncovered,
            "con_j_covered_by": con_j_coverage,
            "dangling_references": dangling,
        },
        "verification": {
            "sync_check": "python tools/sync_index.py --check",
            "audit_command": "python tools/audit.py",
            "tests_command": "python -m unittest discover -s tests",
            "ci_workflow": ".github/workflows/audit.yml",
            "report": "world/audit/终审报告.md",
            "note": "本索引只记录由条目正文与数据文件实算的字段；终审结论与复算结果以 tools/audit.py 实时运行及 CI 为准，不内嵌静态 quality_score。",
        },
    }


def render_world_readme(index: dict) -> str:
    entries = index["entries"]
    comps = index["compilations"]
    cov = index["coverage"]
    out = []
    out.append("# PANDECTA · 世界框架定稿（宪法 1.1）")
    out.append("")
    out.append("> 本文件由 `tools/sync_index.py` 自动生成，请勿手工改表；修改条目后运行 `python tools/sync_index.py` 同步，并以 `python tools/audit.py` 核验。")
    out.append("")
    out.append(f"本目录收录《世界宪法》1.1 定稿全文（`CON-1.1`，A–I 九模块公理 64 条、J 模块锚点 `CON-J-01` 至 `CON-J-20` 共 20 条、异文存目 3 组，另 84 个正式 `CON-*` 条文编号全齐）、**{cov['canon']} 篇 canon 语料条目**与 **{len(comps)} 篇独立成文的 COM 汇编**，合计 `{cov['total_documents']}` 份设定文献（1 + {cov['canon']} + {len(comps)}）。1.0 旧宪法移存 `archive/v1.0/` 仅作校勘存证。")
    out.append("")
    out.append("所有 canon 条目均按宪法附则与 `CON-I-08` 体例写成，并由 `tools/audit.py` 实测核验：专名 ≥3、数值 ≥2、因果链连接词 ≥1、`ref_ids` ≥3 且由正文实际引用自动派生（一一对应、无悬空 ID）、主史料张力**每篇恰好一处**（元数据「史料张力」行与正文 `【张力】` 段互见）、十项禁语命中 0、无反问与自语残句，并按类型满足专属要件。终审不设无公式的静态质量分；终审结论与几何、算术复算结果以 `python tools/audit.py` 与 GitHub Actions 实跑记录为准，详见 `audit/终审报告.md` 与 `audit/1.1修订与勘误总录.md`。")
    out.append("")
    out.append("## 目录与分目结构")
    out.append("")
    out.append("| 路径 | 内容 |")
    out.append("| --- | --- |")
    out.append("| [constitution/世界宪法-1.1.md](constitution/世界宪法-1.1.md) | 现行最高设定法源《世界宪法》1.1 逐条定稿全文（`CON-1.1`） |")
    out.append("| archive/v1.0/世界宪法-1.0-锚点汇编.md | 1.0 旧宪法锚点汇编（仅校勘存证，不具现行法源效力） |")
    out.append("| canon/ | canon 语料条目全文（共 33 篇，分目计数见下） |")
    out.append("| compilations/ | 独立成文的编年汇编 `COM-001`、`COM-002` |")
    out.append("| geo/ | REK-1 空间数据（`lekan_regions.json`、`senha_survey.json`、`space_reference.json` 与 GIS 预览用 `lekan_map.geojson`） |")
    out.append("| index.json | 机器可读索引 schema 2.0（由 `tools/sync_index.py` 生成） |")
    out.append("| audit/终审报告.md | 1.1 终审报告（实算结果、三序裁断说明与存疑清单） |")
    out.append("| audit/1.1修订与勘误总录.md | 1.0 → 1.1 硬伤与体例问题逐项勘误总录 |")
    out.append("| [../LICENSE](../LICENSE) / [LICENSE.md](LICENSE.md) | CC BY 4.0 许可全文与说明 |")
    out.append("")
    out.append("### canon 类型覆盖统计")
    out.append("")
    out.append("| 类型 | 含义 | 篇数 | 最低正文字数（非空白字符） |")
    out.append("| --- | --- | --- | --- |")
    min_c = {"GEO": 1200, "BIO": 1200, "TEC": 1200, "CHR": 1200, "INS": 1000, "LEX": 1000, "AUD": 1000, "FOL": 800}
    for t, label in TYPE_NAMES.items():
        out.append(f"| {t} | {label} | {cov['by_type'][t]} | ≥ {min_c[t]:,} |")
    out.append(f"| **合计** | canon 条目（不含宪法与 COM） | **{cov['canon']}** | — |")
    out.append("")
    out.append("### canon 条目全目（按 ID 排序）")
    out.append("")
    out.append("| ID | 题名 | 字数 | ref_ids 数 | 摘要 |")
    out.append("| --- | --- | ---: | ---: | --- |")
    for e in entries:
        out.append(f"| [{e['id']}]({e['file']}) | {e['title']} | {e['char_count']:,} | {len(e['ref_ids'])} | {e['summary']} |")
    out.append("")
    out.append("## 编年汇编（COM，已独立成文）")
    out.append("")
    for c in comps:
        out.append(f"- **[{c['id']}]({c['file']})《{c['title']}》**：{c['item_count']} 条，编次方式「{c['mode']}」，正文 {c['char_count']:,} 字符。旧索引曾暂称《{c['previous_label']}》而未独立成文，1.1 版已回录为正式 Markdown 全文并通过禁语与引用闭合校验。")
    out.append("")
    out.append("## 体例要点")
    out.append("")
    out.append("- **条目编号**：`<类型>-<阶段>-<序号>`，如 `GEO-R1-001`、`LEX-W-00001`；宪法条文 `CON-<模块>-<序号>`（A–J），锚点 `CON-J-01` 至 `CON-J-20`；汇编 `COM-001`、`COM-002`。")
    out.append("- **引用与伪引（CON-I-02、CON-I-07）**：`ref_ids` 由 `tools/sync_index.py` 从正文（首尾 `---` 之间，不含文首元数据行）扫描 `ID_RE` 自动派生，支持引用宪法条文、他条目乃至 COM 汇编；正文引用 `ID_RE` 集合与 `ref_ids` 必须完全相等。凡沿用他条目 `risks` 已登记的新立边数或称谓，正文必须回引源条目编号。")
    out.append("- **史料五级与三序（CON-I-03、CON-I-04）**：一级官修方志律条，二级官册簿籍，三级词典正名录，四级口传私记私谱私撰舟簿，五级无考残卷。三序依次行使：第一序官修压私记（类级）→ 第二序近时压远时（原始撰成或实测年月较近者胜，重抄之年不算近时）→ 第三序多证压孤证（来源独立方计多证）；前序能裁则不启动后序。三序皆不能裁者列**存疑**，现行法令与历法行政**法定先行**。")
    out.append("- **阙文与禁技（CON-I-06、CON-I-01）**：底本阙残句义两可者只书省略号并注明约残字数，他本补文仅并列备考、不补入残句定断；禁技图样与升温秘法不入册。")
    out.append("- **音系与命名（CON-E、CON-F）**：14 辅音 5 元音，`ng` 为单音位 /ŋ/；音节 CV/CVC，韵尾限 m、n、ng、s、l、r，重音恒在倒数第二音节，辅音丛仅限 `{mp,mb,nt,nd,ŋk,ŋg,sp,st,sk}`；`Senha` 的 `nh` 为历时音变唯一豁免。地名后缀按独立末音节判 `or/ma/an/un`（月名、人名、币名豁免）。")
    out.append("- **度量与币制（CON-H-04、CON-H-06、CON-G-06..08）**：1 里＝320 公尺；1 亩＝5,000 平方尺＝512 平方公尺；1 斗准十公斤。常田每亩正赋一斗二升＝十二公斤（二十斤），折 0.375 科朗＝三记七岑五分（375 分）；1 科朗＝10 记＝100 岑＝1,000 分（无厘位），常平折粮 32 公斤；丁役每户岁 30 日，一丁日折 0.2 科朗（二记），一户全折 6 科朗。")
    out.append("")
    out.append("## 史料张力一览（每篇恰好 1 处主张力）")
    out.append("")
    out.append("下表逐条对应 33 篇 canon 元数据 `史料张力` 行与正文唯一 `【张力】` 段；每条目仅列一类一处主张力，不重复立项，其余版本校勘参证均在校记内记述而不另立张力题。裁断严格遵循三序或阙文、法定先行例外；列「存疑」或「并存待勘」者，是依 `CON-I-04` 刻意保留的史学不确定性，并非未检硬伤。")
    out.append("")
    out.append("| 条目 | 类别 | 史料张力与裁断结论 |")
    out.append("| --- | --- | --- |")
    for e in entries:
        cat = e["tension"]["category"]
        txt = e["tension"]["text"].replace("|", "\\|").replace("\n", " ")
        out.append(f"| [{e['id']}]({e['file']}) | {cat} | {txt} |")
    out.append("")
    out.append("## 空间数据与程序接口")
    out.append("")
    out.append("- **REK-1 坐标系**：雷坎基准平面直角坐标系（公里制），原点为都城科拉德城古观象台圭表石心 `(0, 0)`，x 正东为正、y 正北为正（详见 `CON-C-07` 与 `geo/space_reference.json` 的 `crs` 说明）。3D 引擎按 1 公尺＝1 单位接入时，将 REK-1 公里坐标乘 1,000 即得米制世界坐标；`lekan_map.geojson` 仅供 GIS 快速预览（局部等距圆柱近似经纬映射，非地球真实地点）。")
    out.append("- **五大区多边形**：科拉德、维洛尔、阔尔玛、阿舒恩、森哈五区面积合计 **317,070 km²**（125,078 / 84,076 / 62,700 / 23,352 / 21,864 km²），由 `tools/audit.py` 实算 shoelace 面积、两两无重叠、共享边界与首府点严格内含。")
    out.append("- **第十四号镇界石任务逻辑**：法定补石位置 `R14 = (97.0, 10.2)`（第十三号石 `(89.0, 9.6)` 与第十五号石 `(105.0, 10.8)` 之中点，依 `CON-C-02` 法定先行）与两志旧石历史原位 `C14 = (95.8, 11.5)`、`S14 = (98.4, 8.8)` 分离建模：玩家补石施工坐标固定为 R14，而 C14/S14 所在古河床堤岸涉及失石前旧田赋课与责任追偿的历史存疑调查。")
    out.append("- **其他空间锚点**：沙桥沙脊折线长 **144.897 km**，裂谷窄槽 `(560, 210)`–`(602, 210)` 宽 **42.0 km**；森哈西界维洛尔河段与丰水渠折线长均 **96.0 km**；七岛面积合计 **107,660 km²**（最大为雾屿岛 31,200 km²）。")
    out.append("")
    out.append("## 工具链、测试与许可")
    out.append("")
    out.append("```bash")
    out.append("# 1. 同步 ref_ids、world/index.json 与本 README")
    out.append("python tools/sync_index.py")
    out.append("# 2. 仅检查同步状态（CI 与 audit 使用，不写盘）")
    out.append("python tools/sync_index.py --check")
    out.append("# 3. 全库终审：体例、音系、空间几何、算术常量、三序与张力、索引同步")
    out.append("python tools/audit.py")
    out.append("# 4. 变异测试（在临时目录副本上注入错误，验证 audit 必报错）")
    out.append("python -m unittest discover -s tests")
    out.append("```")
    out.append("")
    out.append("以上工具均为 Python 3.10+ 纯标准库实现（音系模块为 `tools/phonology.py`），无需安装第三方依赖。GitHub Actions 工作流 `.github/workflows/audit.yml` 在每次 push / PR 时自动执行终审与测试。")
    out.append("")
    out.append("## 许可")
    out.append("")
    out.append(f"本目录内世界设定文本与空间数据以 **CC BY 4.0** 发布（许可全文见仓库根目录 `LICENSE` 与 `LICENSE.md`）：可自由复制、分发、改编，须署名「{FOOTER.strip('*')}」并标明修改。")
    out.append("")
    return "\n".join(out)


def collect_outputs(root: pathlib.Path):
    """Return dict {relative_posix_path: expected_text} of all files owned by sync."""
    root = pathlib.Path(root)
    outputs = {}
    canon_dir = root / "world" / "canon"
    for p in sorted(canon_dir.glob("*.md"), key=lambda x: x.name):
        text = p.read_text(encoding="utf-8")
        outputs[p.relative_to(root).as_posix()] = with_synced_ref_ids(text)

    index = build_index(root)
    idx_text = json.dumps(index, ensure_ascii=False, indent=2) + "\n"
    outputs["world/index.json"] = idx_text
    outputs["world/README.md"] = render_world_readme(index)
    return outputs


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="同步 PANDECTA ref_ids、index.json 与 world/README.md")
    parser.add_argument("--check", action="store_true", help="只检查是否已同步，不写盘；不一致退出码 1")
    parser.add_argument("--root", type=pathlib.Path, default=REPO_ROOT, help="仓库根目录（默认取脚本所在仓库根）")
    args = parser.parse_args(argv)

    root = args.root.resolve()
    outputs = collect_outputs(root)
    diffs = []
    for rel, expected in sorted(outputs.items()):
        p = root / rel
        current = p.read_text(encoding="utf-8") if p.exists() else None
        if current != expected:
            diffs.append(rel)

    if args.check:
        if diffs:
            print("[sync_index] 以下文件未同步（请运行 python tools/sync_index.py）：", file=sys.stderr)
            for d in diffs:
                print(f"  - {d}", file=sys.stderr)
            return 1
        print(f"[sync_index] OK：ref_ids、world/index.json 与 world/README.md 全部同步（{len(outputs)} 个文件核对一致）。")
        return 0

    for rel, expected in sorted(outputs.items()):
        (root / rel).write_text(expected, encoding="utf-8", newline="\n")
    print(f"[sync_index] 已写盘同步 {len(outputs)} 个文件（canon ref_ids + index.json + world/README.md）。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
