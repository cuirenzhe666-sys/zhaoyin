#!/usr/bin/env python3
"""PANDECTA 1.1 全库自动终审（CON-I-05 / 宪法附则第 6 条）。

纯 Python 标准库实现，零第三方依赖。
设计原则：
- 机器实测，不以旧校记自证替代实校；不内嵌无公式的静态 quality_score。
- run_audit(root) 返回错误字符串列表；空列表即终审 PASS，任何单项异常均归入错误而不抛出崩溃，
  以便在临时目录副本上进行变异测试。
- 不全局封禁勘误文字引用的旧错误字面（如「三岑七分五厘」「七十五岑」「为里十一」），
  只做正向正确算式与常量复算、结构化要件与特定错误状态检查。

命令行：
    python tools/audit.py                 # 全库终审（含 index/README/ref_ids/终审报告同步检查）
    python tools/audit.py --json          # 以 JSON 输出结果与指标
    python tools/audit.py --write-report  # 全库其余检查通过后，写盘更新 world/audit/终审报告.md
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import math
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
BANNED = [
    "仿佛", "似乎", "某种程度上", "不由得", "众所周知",
    "值得一提的是", "总而言之", "在这个瞬间", "命运的车轮", "古老的传说",
]
MONO_RE = re.compile(r"[?？]|停笔|校算留痕|正算：|更正为|大谬|不对，|直接改写干净|编者注：此句")
CAUSAL_WORDS = ("故", "因此", "遂", "由是", "以致", "因而", "所以", "盖因", "致使")
TENSION_CATEGORIES = ("互斥", "异文", "数值歧义", "缺页", "评价分歧")

MIN_CHARS = {
    "GEO": 1200, "BIO": 1200, "TEC": 1200, "CHR": 1200,
    "INS": 1000, "LEX": 1000, "AUD": 1000, "FOL": 800,
}
EXPECTED_MODULE_COUNTS = {"A": 7, "B": 8, "C": 8, "D": 6, "E": 5, "F": 6, "G": 10, "H": 6, "I": 8, "J": 20}

LICENSE_SHA256 = "9ba9550ad48438d0836ddab3da480b3b69ffa0aac7b7878b5a0039e7ab429411"
ARCHIVE_10_SHA256 = "865eacbc33a529743566c45cf4af861e0be8393b6a9ff3c7c675088e2027bca3"

CONSTITUTION_REL = "world/constitution/世界宪法-1.1.md"
ARCHIVE_10_REL = "world/archive/v1.0/世界宪法-1.0-锚点汇编.md"

# 受 CON-I-07 约束的高特异 risks 特征串 → 源条目 ID（避免「七十五岑」等勘误泛用词）。
RISK_SOURCE_RULES = [
    ("图兰丹图", "BIO-P1-003"), ("Tulandantu", "BIO-P1-003"), ("Harusalan", "BIO-P1-003"),
    ("穆鲁萨兰", "BIO-P1-003"), ("Mulusalan", "BIO-P1-003"), ("萨兰祖帐歌", "BIO-P1-003"),
    ("帆寿录", "BIO-P1-004"), ("风涛余话", "BIO-P1-005"), ("小海燕号", "BIO-P1-005"), ("妮萨", "BIO-P1-005"),
    ("图鲁哈丹", "CHR-P1-001"), ("Tuluhadan", "CHR-P1-001"), ("车旅日录", "CHR-P1-001"), ("沙桥互市约", "CHR-P1-001"),
    ("远针簿", "GEO-P1-004"), ("沙程簿", "GEO-P1-003"), ("选仕私议", "INS-P1-001"), ("阵中杂抄", "INS-P1-002"),
    ("沙桥戍守册", "INS-P1-002"), ("打更簿", "TEC-P1-003"), ("盐枭账", "TEC-P1-004"), ("圭台记", "GEO-R1-003"),
    ("桨声记", "GEO-R1-004"), ("栈路谈", "GEO-R1-006"), ("月名训诂残叶", "LEX-P1-003"),
    ("Bula", "LEX-P1-003"), ("Kila", "LEX-P1-003"), ("Ruma", "LEX-P1-003"),
    ("138,000", "BIO-P1-003"), ("六年又八个月", "BIO-P1-002"), ("塔·伏兰·阿苏", "FOL-P1-002"),
    ("一灯分影落双瞳", "FOL-P1-003"), ("双灯照水各西东", "FOL-P1-003"), ("Nara", "FOL-P1-002"),
]

# 音系核验清单：(拉丁词, 期望音切或 None, 期望地名后缀或 "SKIP" / None)
PHONOLOGY_CASES = [
    ("Angkara", "aŋ·ka·ra", None), ("Temir", "te·mir", None), ("Solu", "so·lu", None), ("Halan", "ha·lan", None),
    ("Lekan", "le·kan", None), ("Owas", "o·was", None), ("Telun", "te·lun", None), ("Talun", "ta·lun", None),
    ("Uremes", "u·re·mes", None), ("Sengka", "seŋ·ka", None), ("Senha", "sen·ha", None),
    ("Kolan", "ko·lan", None), ("Kolader", "ko·la·der", None), ("Koloma", "ko·lo·ma", "ma"),
    ("Welur", "we·lur", None), ("Arusen", "a·ru·sen", None),
    ("Tulasalan", "tu·la·sa·lan", None), ("Tulandantu", "tu·lan·dan·tu", None),
    ("Harusalan", "ha·ru·sa·lan", None), ("Mulusalan", "mu·lu·sa·lan", None),
    ("Tuluhadan", "tu·lu·ha·dan", None), ("Lalu", "la·lu", None), ("Luka", "lu·ka", None),
    ("Mula", "mu·la", None), ("Kolo", "ko·lo", None), ("Mina", "mi·na", None),
    # 十二月拉丁转写（CON-F-01 豁免月名，Luma/Ruma 只验音系不验后缀为 None）
    ("Kila", "ki·la", "SKIP"), ("Bula", "bu·la", "SKIP"), ("Sena", "se·na", "SKIP"),
    ("Luma", "lu·ma", "SKIP"), ("Tana", "ta·na", "SKIP"), ("Ruma", "ru·ma", "SKIP"),
    ("Sila", "si·la", "SKIP"), ("Nara", "na·ra", "SKIP"), ("Lula", "lu·la", "SKIP"),
    ("Kana", "ka·na", "SKIP"), ("Tala", "ta·la", "SKIP"), ("Kora", "ko·ra", "SKIP"),
]

PHONOLOGY_NEGATIVE = ["Ankara", "Tulandanlan", "Saen", "Ngara", "Kamp"]


# ---------------------------------------------------------------------------
# 通用几何与历法辅助（纯标准库）
# ---------------------------------------------------------------------------

def shoelace(poly) -> float:
    n = len(poly)
    if n < 3:
        return 0.0
    return abs(sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n))) / 2.0


def polyline_length(pts) -> float:
    return sum(math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) for i in range(len(pts) - 1))


def orient(a, b, c) -> float:
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def on_seg(a, b, p, eps=1e-9) -> bool:
    return (
        abs(orient(a, b, p)) <= eps
        and min(a[0], b[0]) - eps <= p[0] <= max(a[0], b[0]) + eps
        and min(a[1], b[1]) - eps <= p[1] <= max(a[1], b[1]) + eps
    )


def proper_intersect(a, b, c, d) -> bool:
    o1, o2, o3, o4 = orient(a, b, c), orient(a, b, d), orient(c, d, a), orient(c, d, b)
    return ((o1 > 1e-9 and o2 < -1e-9) or (o1 < -1e-9 and o2 > 1e-9)) and (
        (o3 > 1e-9 and o4 < -1e-9) or (o3 < -1e-9 and o4 > 1e-9)
    )


def pt_in_poly_strict(p, poly) -> bool:
    n = len(poly)
    for i in range(n):
        if on_seg(poly[i], poly[(i + 1) % n], p):
            return False
    inside = False
    x, y = p
    for i in range(n):
        x1, y1 = poly[i]
        x2, y2 = poly[(i + 1) % n]
        if (y1 > y) != (y2 > y):
            xin = x1 + (y - y1) * (x2 - x1) / (y2 - y1)
            if xin > x:
                inside = not inside
    return inside


def seg_overlap_len(a, b, c, d) -> float:
    """Length of collinear overlap of segments AB and CD (0 if not collinear or disjoint)."""
    if abs(orient(a, b, c)) > 1e-7 or abs(orient(a, b, d)) > 1e-7:
        return 0.0
    use_x = abs(b[0] - a[0]) >= abs(b[1] - a[1])
    k = 0 if use_x else 1
    lo = max(min(a[k], b[k]), min(c[k], d[k]))
    hi = min(max(a[k], b[k]), max(c[k], d[k]))
    if hi <= lo:
        return 0.0
    # Project 1D overlap length onto Euclidean distance along AB
    span = abs(a[k] - b[k])
    full = math.hypot(b[0] - a[0], b[1] - a[1])
    return (hi - lo) * (full / span) if span > 0 else 0.0


def pt_seg_dist(p, a, b) -> float:
    ax, ay = a
    bx, by = b
    px, py = p
    dx, dy = bx - ax, by - ay
    l2 = dx * dx + dy * dy
    if l2 == 0:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / l2))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def day_index(y: int, m: int, d: int) -> int:
    """肇垠历日序：肇垠元年启元月一日（m=1, d=1）为第 0 日。闰日加在逢五之年闭户月后。"""
    days = 0
    for yy in range(1, y):
        days += 384 + (1 if yy % 5 == 0 else 0)
    if m == 0:  # 闰晷日
        return days + 384
    return days + (m - 1) * 32 + (d - 1)


def from_day_index(idx: int):
    y = 1
    while True:
        yl = 384 + (1 if y % 5 == 0 else 0)
        if idx < yl:
            break
        idx -= yl
        y += 1
    if idx == 384 and y % 5 == 0:
        return (y, 0, 0)
    return (y, idx // 32 + 1, idx % 32 + 1)


def extract_body(text: str) -> str:
    lines = text.splitlines()
    idx = [i for i, l in enumerate(lines) if l.strip() == "---"]
    if len(idx) < 2:
        return ""
    return "\n".join(lines[idx[0] + 1:idx[-1]]).strip()


def char_count(text: str) -> int:
    return len(re.sub(r"\s+", "", text))


def cn_to_int(s: str) -> int:
    digits = {"一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9}
    if s == "十":
        return 10
    if s.startswith("十"):
        return 10 + digits[s[1:]]
    if "十" in s:
        a, b = s.split("十", 1)
        return digits[a] * 10 + (digits[b] if b else 0)
    return digits.get(s, 0)


def load_module(path: pathlib.Path, name_prefix: str):
    mod_name = f"{name_prefix}_{hashlib.md5(str(path.resolve()).encode('utf-8')).hexdigest()[:10]}"
    spec = importlib.util.spec_from_file_location(mod_name, path)
    if spec is None or spec.loader is None:
        raise ImportError(f"无法加载模块：{path}")
    mod = importlib.util.module_from_spec(spec)
    sys.modules[mod_name] = mod
    spec.loader.exec_module(mod)
    return mod


def sha256_of(path: pathlib.Path) -> str:
    # 先归一化为 LF 再哈希：避免 Windows autocrlf 工作区（CRLF）与 Linux CI（LF）哈希不一致
    data = path.read_bytes().replace(b"\r\n", b"\n")
    return hashlib.sha256(data).hexdigest()


# ---------------------------------------------------------------------------
# 主审计逻辑
# ---------------------------------------------------------------------------

def _run(root: pathlib.Path):
    errors: list[str] = []
    metrics: dict = {}

    def err(msg: str):
        errors.append(msg)

    root = pathlib.Path(root).resolve()

    def read_rel(rel: str) -> str | None:
        p = root / rel
        if not p.is_file():
            err(f"缺少必要文件：{rel}")
            return None
        try:
            return p.read_text(encoding="utf-8")
        except Exception as e:
            err(f"读取文件失败 {rel}：{e}")
            return None

    def read_json_rel(rel: str):
        txt = read_rel(rel)
        if txt is None:
            return None
        try:
            return json.loads(txt)
        except Exception as e:
            err(f"JSON 解析失败 {rel}：{e}")
            return None

    # 0) 固定资产完整性与仓库文件齐备
    lic_p = root / "LICENSE"
    if lic_p.is_file():
        try:
            if sha256_of(lic_p) != LICENSE_SHA256:
                err("根目录 LICENSE 被改动或不完整（应为官方 CC BY 4.0 全文，SHA-256 不符）")
        except Exception as e:
            err(f"校验 LICENSE 失败：{e}")
    arch_p = root / ARCHIVE_10_REL
    if arch_p.is_file():
        try:
            if sha256_of(arch_p) != ARCHIVE_10_SHA256:
                err("1.0 旧宪法存档被改动（archive/v1.0 只读存证，SHA-256 不符）")
        except Exception as e:
            err(f"校验 1.0 存档失败：{e}")

    for rel in [
        ".github/workflows/audit.yml",
        "tests/test_audit.py",
        "tools/phonology.py",
        "tools/sync_index.py",
        "tools/audit.py",
        "world/LICENSE.md",
        "world/audit/1.1修订与勘误总录.md",
        "world/geo/lekan_regions.json",
        "world/geo/senha_survey.json",
        "world/geo/space_reference.json",
        "world/geo/lekan_map.geojson",
        CONSTITUTION_REL,
        ARCHIVE_10_REL,
    ]:
        if not (root / rel).is_file():
            err(f"缺少必要工程文件：{rel}")

    lic_md = read_rel("world/LICENSE.md")
    if lic_md is not None and ("CC BY 4.0" not in lic_md or "../LICENSE" not in lic_md):
        err("world/LICENSE.md 未正确声明 CC BY 4.0 或链接根目录 ../LICENSE")

    wf = read_rel(".github/workflows/audit.yml")
    if wf is not None and not all(s in wf for s in ["tools/audit.py", "unittest", "tools/sync_index.py"]):
        err(".github/workflows/audit.yml 未包含 audit.py、sync_index.py 与 unittest 步骤")

    for rel in ["README.md", "world/README.md"]:
        t = read_rel(rel)
        if t is None:
            continue
        for bad in BANNED:
            if bad in t:
                err(f"{rel} 命中禁语「{bad}」")
        for stale in ["31.0 日", "1.2 公斤", "0.5 科朗", "钟表外自动机械", "quality_score 0.92", "互斥 ×2"]:
            if stale in t:
                err(f"{rel} 残留 1.0 错误表述：「{stale}」")

    root_readme = (root / "README.md").read_text(encoding="utf-8") if (root / "README.md").is_file() else ""
    for must in ["31.1", "CC BY 4.0", "tools/audit.py"]:
        if must not in root_readme:
            err(f"根 README.md 缺少 1.1 关键信息「{must}」")

    # 1) 载入 phonology 与 sync_index 模块（按 root 路径动态加载，支持临时副本测试）
    phon = None
    sync = None
    try:
        phon = load_module(root / "tools" / "phonology.py", "audit_phon")
    except Exception as e:
        err(f"加载 tools/phonology.py 失败：{e}")
    try:
        sync = load_module(root / "tools" / "sync_index.py", "audit_sync")
    except Exception as e:
        err(f"加载 tools/sync_index.py 失败：{e}")

    # 2) 宪法核验
    con_text = read_rel(CONSTITUTION_REL)
    con_ids = set()
    con_rule_ids = set()
    all_ids = set()
    canon_texts: dict[str, str] = {}
    canon_bodies: dict[str, str] = {}
    canon_meta: dict[str, dict] = {}

    if con_text is not None:
        modules_found = set(re.findall(r"(?m)^## ([A-J]) 模块", con_text))
        if modules_found != set("ABCDEFGHIJ"):
            err(f"宪法模块标题缺失：{sorted(set('ABCDEFGHIJ') - modules_found)}")

        def_lines = re.findall(r"(?m)^- \*\*(CON-[A-I]-\d{2})\*\*", con_text)
        if len(def_lines) != len(set(def_lines)):
            err("宪法 A–I 条文编号存在重复定义行")
        for letter, expected_n in EXPECTED_MODULE_COUNTS.items():
            if letter == "J":
                continue
            nums = sorted(int(m.split("-")[2]) for m in def_lines if m.startswith(f"CON-{letter}-"))
            if nums != list(range(1, expected_n + 1)):
                err(f"宪法 {letter} 模块条文编号不连续或数量错误：得到 {nums}，应为 1..{expected_n}")

        j_table = sorted(set(re.findall(r"(?m)^\| (CON-J-\d{2}) \|", con_text)))
        expected_j = [f"CON-J-{i:02d}" for i in range(1, 21)]
        if j_table != expected_j:
            err(f"宪法 J 模块锚点表不完整或编号异常：{j_table}")

        con_ids = {m for m in ID_RE.findall(con_text) if CON_RULE_RE.match(m)}
        if len(con_ids) != 84:
            err(f"宪法正式 CON-X-nn 编号集合应为 84 个，实测 {len(con_ids)} 个")

        for slot in ["第 1 组", "第 2 组", "第 3 组"]:
            if slot not in con_text:
                err(f"宪法异文存目缺少「{slot}」")
        if "第 4 组" in con_text:
            err("宪法异文存目出现第 4 组（应为 3 组）")

        if not all(b in con_text for b in BANNED):
            err("宪法附则禁语表未完整列出十项禁语")
        for phrase in [
            "**31.1 日**", "**17.5 日**", "**5,442.5 日**", "**10,885 日**",
            "**384.2 日**", "十二公斤（二十斤）", "**0.375 科朗**", "发条坠锤之自动机械",
            "重抄之年不算近时", "前序能裁则不启动后序", "不得援引陆地镇界石连线裁决水中沙洲",
            "317,070 平方公里",
        ]:
            if phrase not in con_text:
                err(f"宪法关键锚点字面缺失或被篡改：「{phrase}」")
    all_ids |= con_ids | {"CON-1.1"}

    # 3) 收集 canon 与 COM 文件、ID 唯一性
    canon_dir = root / "world" / "canon"
    comp_dir = root / "world" / "compilations"
    canon_files = sorted(canon_dir.glob("*.md")) if canon_dir.is_dir() else []
    comp_files = sorted(comp_dir.glob("*.md")) if comp_dir.is_dir() else []
    if not canon_dir.is_dir():
        err("缺少目录 world/canon/")
    if not comp_dir.is_dir():
        err("缺少目录 world/compilations/")

    seen_cid = set()
    for p in canon_files:
        try:
            t = p.read_text(encoding="utf-8")
        except Exception as e:
            err(f"读取 canon 失败 {p.name}：{e}")
            continue
        h1 = t.splitlines()[0] if t.splitlines() else ""
        cid = h1[2:].split(" · ")[0].strip() if h1.startswith("# ") and " · " in h1[2:] else ""
        if not cid or not CANON_ID_RE.match(cid):
            err(f"canon 文件 {p.name} 首行标题不规范：{h1!r}")
            cid = p.stem
        if cid in seen_cid:
            err(f"canon 条目 ID 重复：{cid}")
        seen_cid.add(cid)
        if not p.name.startswith(cid + "-"):
            err(f"canon 文件名与 H1 ID 不一致：{p.name} vs {cid}")
        canon_texts[cid] = t
        canon_bodies[cid] = extract_body(t)
        canon_meta[cid] = {"path": p}

    com_texts: dict[str, str] = {}
    for p in comp_files:
        try:
            t = p.read_text(encoding="utf-8")
        except Exception as e:
            err(f"读取 COM 失败 {p.name}：{e}")
            continue
        h1 = t.splitlines()[0] if t.splitlines() else ""
        cid = h1[2:].split(" · ")[0].strip() if h1.startswith("# COM-") and " · " in h1[2:] else p.stem
        com_texts[cid] = t

    all_ids |= set(canon_texts.keys()) | set(com_texts.keys())
    expected_canon_set = {
        "AUD-C-00001", "AUD-P1-001", "AUD-P1-002", "AUD-P1-003",
        "BIO-P1-001", "BIO-P1-002", "BIO-P1-003", "BIO-P1-004", "BIO-P1-005",
        "CHR-P1-001", "CHR-Y0001-001",
        "FOL-P1-001", "FOL-P1-002", "FOL-P1-003",
        "GEO-P1-002", "GEO-P1-003", "GEO-P1-004", "GEO-R1-001", "GEO-R1-003", "GEO-R1-004", "GEO-R1-005", "GEO-R1-006",
        "INS-L-001", "INS-P1-001", "INS-P1-002",
        "LEX-P1-002", "LEX-P1-003", "LEX-W-00001", "LEX-W-00002",
        "TEC-P1-001", "TEC-P1-002", "TEC-P1-003", "TEC-P1-004",
    }
    if set(canon_texts.keys()) != expected_canon_set:
        diff_missing = sorted(expected_canon_set - set(canon_texts.keys()))
        diff_extra = sorted(set(canon_texts.keys()) - expected_canon_set)
        err(f"canon 33 篇名录不符：缺少 {diff_missing}；多出 {diff_extra}")

    if set(com_texts.keys()) != {"COM-001", "COM-002"}:
        err(f"COM 汇编应为 COM-001、COM-002 两篇，实测 {sorted(com_texts.keys())}")

    # 4) 逐条 canon 体例与专属要件
    type_counts = {}
    char_by_type: dict[str, list[int]] = {}
    tension_cat_counts = {c: 0 for c in TENSION_CATEGORIES}
    ref_counts = []

    for cid, t in sorted(canon_texts.items()):
        body = canon_bodies[cid]
        lines = t.splitlines()
        sep_idx = [i for i, l in enumerate(lines) if l.strip() == "---"]
        tag = cid

        if len(sep_idx) != 2:
            err(f"{tag}：首尾独立 `---` 分隔线应恰好 2 条，实测 {len(sep_idx)} 条")
        if not lines or not lines[0].startswith(f"# {cid} · "):
            err(f"{tag}：首行 H1 格式应为 `# {cid} · <标题>`")

        # 类型与文件名
        type_m = re.search(r"(?m)^> 类型 ([A-Z]+) ", t)
        typ = type_m.group(1) if type_m else cid.split("-")[0]
        if typ not in MIN_CHARS:
            err(f"{tag}：未知类型 {typ}")
            continue
        type_counts[typ] = type_counts.get(typ, 0) + 1

        # 尾部署名
        nonempty = [l.strip() for l in lines if l.strip()]
        if not nonempty or nonempty[-1] != FOOTER or t.count(FOOTER) != 1:
            err(f"{tag}：尾部署名行缺失或不唯一（应为 {FOOTER}）")

        # 头部元数据 4 行
        ref_lines = [l for l in lines if l.startswith("- **ref_ids**：")]
        ten_lines = [l for l in lines if l.startswith("- **史料张力**：")]
        risk_lines = [l for l in lines if l.startswith("- **risks**：")]
        rev_lines = [l for l in lines if l.startswith("- **修订记**：")]
        for name, arr in [("ref_ids", ref_lines), ("史料张力", ten_lines), ("risks", risk_lines), ("修订记", rev_lines)]:
            if len(arr) != 1:
                err(f"{tag}：元数据 {name} 行应恰好 1 行，实测 {len(arr)} 行")

        # 禁语与自语/问号（全文，含元数据与校记）
        for b in BANNED:
            if b in t:
                err(f"{tag}：命中禁语「{b}」")
        m_mono = MONO_RE.search(t)
        if m_mono:
            err(f"{tag}：含问号或自语残句「{m_mono.group(0)}」")
        if "CON-XX-XX" in body or re.search(r"CON-[A-Z]-X+", body):
            err(f"{tag}：正文含占位伪引 CON-XX-XX 类编号")

        # 字数
        n_chars = char_count(body)
        char_by_type.setdefault(typ, []).append(n_chars)
        if n_chars < MIN_CHARS[typ]:
            err(f"{tag}：正文字数 {n_chars} 低于 {typ} 类下限 {MIN_CHARS[typ]}")

        # 史料张力恰一处
        ten_lit = t.count("【张力】")
        if ten_lit != 1 or not any(l.startswith("【张力】") and l.strip() in body for l in body.splitlines()):
            err(f"{tag}：「【张力】」字面应恰出现 1 次且位于正文行首（出现 {ten_lit} 次）")
        if ten_lines:
            tm = re.match(r"^- \*\*史料张力\*\*：([^ ·]+) · (.+)$", ten_lines[0])
            if not tm or tm.group(1) not in TENSION_CATEGORIES or len(tm.group(2).strip()) < 10:
                err(f"{tag}：史料张力行格式不合「<五类之一> · <内容>」：{ten_lines[0][:80]}")
            else:
                tension_cat_counts[tm.group(1)] += 1
        if risk_lines and (len(risk_lines[0][len("- **risks**："):].strip()) < 5):
            err(f"{tag}：risks 为空或过短")
        if rev_lines and (len(rev_lines[0][len("- **修订记**："):].strip()) < 5):
            err(f"{tag}：修订记为空或过短")

        # 通用要件
        if len(ID_RE.findall(body)) < 2:
            err(f"{tag}：正文可识别引用编号过少")
        nums = re.findall(r"\d+(?:\.\d+)?", body)
        if len(nums) < 2:
            err(f"{tag}：数值要件不足（少于 2 个数字）")
        qterms = set(re.findall(r"「([^」]{1,20})」", body))
        books = set(re.findall(r"《([^》]{1,20})》", body))
        lats = set(re.findall(r"(?<![A-Za-z])[A-Z][a-z]{2,}", body))
        cn_names = set(re.findall(r"塔·[一-龥]{2}·[一-龥]{2}", body))
        proper_score = len(qterms | books | lats | cn_names)
        if proper_score < 3:
            err(f"{tag}：专名要件不足（专名指标 {proper_score} < 3）")
        if not any(w in body for w in CAUSAL_WORDS):
            err(f"{tag}：缺少因果链连接词")

        # ref_ids 与正文引用一一对应、无悬空、>=3，且不自引
        body_refs = set(ID_RE.findall(body))
        if cid in body_refs:
            err(f"{tag}：正文引用自身 ID（自指不应列入 ref_ids）")
        bad_refs = sorted(body_refs - all_ids)
        if bad_refs:
            err(f"{tag}：正文引用悬空/非法 ID：{bad_refs}")
        if len(body_refs) < 3:
            err(f"{tag}：正文引用 ID 数 {len(body_refs)} < 3")
        if ref_lines:
            listed_refs = set(ID_RE.findall(ref_lines[0]))
            if listed_refs != body_refs:
                missing_in_line = sorted(body_refs - listed_refs)
                extra_in_line = sorted(listed_refs - body_refs)
                err(f"{tag}：ref_ids 与正文实际引用不一一对应（漏列 {missing_in_line}；多列 {extra_in_line}）")
            if len(listed_refs) < 3:
                err(f"{tag}：ref_ids 数量 {len(listed_refs)} < 3")
            ref_counts.append(len(body_refs))

        # 类型专属要件（宪法附则第 3 条）
        if typ == "GEO":
            req = {
                "东至": r"东至|东界|东滨|东以|正东",
                "南至": r"南至|南界|南尽|南以|正南",
                "西至": r"西至|西界|西以|正西",
                "北至": r"北至|北界|北以|正北",
                "山川": r"山川|山岭|山脊",
                "水系": r"水系|水网|河川|河流|水渠|丰水渠|河道",
                "编户": r"编户",
                "田赋": r"田赋|正赋",
                "地界": r"地界|界线|界石|疆界|边界|争界|邻界",
            }
            for k, pat in req.items():
                if not re.search(pat, body):
                    err(f"{tag}（GEO）缺专属要件：{k}")
        elif typ == "BIO":
            if "族志" in lines[0]:
                req = {
                    "族源": r"族源",
                    "分布": r"分布|聚居",
                    "寿数": r"寿数|均寿",
                    "语言命名": r"语言|语音|命名",
                    "婚俗": r"婚俗",
                    "族际交往": r"族际交往|族际",
                }
            else:
                req = {
                    "生卒": r"生[于肇]?[\s\S]{0,80}卒",
                    "周岁": r"周岁",
                    "亲族": r"父|母|妻|子|女|兄|弟",
                    "仕履事迹": r"仕履|生平|事迹|履历|垦长|任内",
                    "所系事件": r"所系事件|系于下列|事件|所系",
                    "评价": r"评价|总评|史馆评",
                }
            for k, pat in req.items():
                if not re.search(pat, body):
                    err(f"{tag}（BIO）缺专属要件：{k}")
        elif typ == "TEC":
            req = {
                "材料": r"材料|炉料|物料|原料",
                "工序": r"工序|流程",
                "能耗工力": r"能耗|工力|工日|耗薪",
                "工造限核验": r"工造限|法定上限|炉温上限|上限|未逾",
                "扩散或失传之防": r"失传|扩散|外传|秘法|复明|CON-H-03",
            }
            for k, pat in req.items():
                if not re.search(pat, body):
                    err(f"{tag}（TEC）缺专属要件：{k}")
        elif typ == "CHR":
            req = {
                "纪年月日": r"肇垠[\s\S]{1,15}年[\s\S]{1,10}月[\s\S]{1,5}日",
                "地点": r"地点|事发|会于|战于|观象台|沙桥",
                "参与者": r"参与|在场|率领|领队|在事",
                "因果经过": r"经过|始末",
                "结果": r"结果",
                "后续链": r"后续",
            }
            for k, pat in req.items():
                if not re.search(pat, body):
                    err(f"{tag}（CHR）缺专属要件：{k}")
        elif typ == "LEX":
            req = {
                "词头": r"词头",
                "拉丁转写": r"拉丁.{0,4}(?:转写|正字)",
                "读音切分": r"切分",
                "词性": r"词性|名词",
                "构词": r"构词",
                "最早出处": r"最早出处",
                "用例句": r"用例句",
                "音系校记": r"音系校记",
            }
            for k, pat in req.items():
                if not re.search(pat, body):
                    err(f"{tag}（LEX）缺专属要件：{k}")
        elif typ == "INS":
            arts = re.findall(r"\*\*第([一二三四五六七八九十]+)条[（(]", body)
            nums_a = [cn_to_int(a) for a in arts]
            if len(nums_a) < 5 or nums_a != list(range(1, len(nums_a) + 1)):
                err(f"{tag}（INS）编号条文不足五条或不连续：{nums_a}")
            if "施行" not in body:
                err(f"{tag}（INS）缺施行日期")
            if not re.search(r"罚|裁断|裁处|科断", body):
                err(f"{tag}（INS）缺罚则或裁断规则")
        elif typ == "AUD":
            for label, cond in [
                ("甲方证据", "甲方" in body or "甲说" in body),
                ("乙方证据", "乙方" in body or "乙说" in body),
                ("史级判定", bool(re.search(r"[一二三四五]级", body))),
                ("第一序", "第一序" in body),
                ("第二序", "第二序" in body),
                ("第三序", "第三序" in body),
                ("明确结论", "结论" in body),
            ]:
                if not cond:
                    err(f"{tag}（AUD）缺专属要件：{label}")
        elif typ == "FOL":
            if "本体" not in body:
                err(f"{tag}（FOL）缺本体")
            if "题注" not in body and "采录" not in body:
                err(f"{tag}（FOL）缺题注或采录记")
            if "异本" not in body and "校记" not in body:
                err(f"{tag}（FOL）缺异本（校）记")

    # 5) CON-J 锚点覆盖率（20/20）
    con_j_cov = {}
    for i in range(1, 21):
        a = f"CON-J-{i:02d}"
        con_j_cov[a] = sorted(cid for cid, b in canon_bodies.items() if a in ID_RE.findall(b))
    uncovered_j = [a for a, users in con_j_cov.items() if not users]
    if uncovered_j:
        err(f"以下 CON-J 锚点未被任何 canon 正文引用：{uncovered_j}")
    metrics["con_j_anchors_covered"] = sum(1 for u in con_j_cov.values() if u)

    # 6) CON-I-07 risks 回引检查
    for tok, src in RISK_SOURCE_RULES:
        if src not in canon_bodies:
            err(f"CON-I-07 规则源条目不存在：{src}")
            continue
        is_ascii = tok[0].isascii()
        pat = re.compile(r"(?<![A-Za-z])" + re.escape(tok) + r"(?![A-Za-z])") if is_ascii else None
        for cid, body in sorted(canon_bodies.items()):
            if cid == src:
                continue
            hit = bool(pat.search(body)) if pat else (tok in body)
            if hit and src not in ID_RE.findall(body):
                err(f"{cid}：正文沿用 {src} 已登记的 risks 特征「{tok}」却未回引源条目编号（CON-I-07）")

    # 7) COM 汇编检查
    expected_com = {"COM-001": (13, "时序正编"), "COM-002": (20, "层级编次")}
    for cid, (exp_n, exp_mode) in expected_com.items():
        t = com_texts.get(cid)
        if t is None:
            continue
        lines = t.splitlines()
        if not lines[0].startswith(f"# {cid} · "):
            err(f"{cid}：H1 标题不规范：{lines[0]!r}")
        sep_idx = [i for i, l in enumerate(lines) if l.strip() == "---"]
        if len(sep_idx) < 2:
            err(f"{cid}：缺少分隔线结构")
        items = list(re.finditer(r"(?m)^### 第 (\d+) 条 · (.+)$", t))
        nums_i = [int(m.group(1)) for m in items]
        if nums_i != list(range(1, exp_n + 1)):
            err(f"{cid}：条目序号应为 1..{exp_n} 连续，实测 {nums_i}")
        if f"条目数 {exp_n} 条" not in t:
            err(f"{cid}：元数据未标明「条目数 {exp_n} 条」")
        if f"编次方式 {exp_mode}" not in t:
            err(f"{cid}：编次方式应为「{exp_mode}」")
        if len(lines) < 3 or f"类型 COM" not in lines[2]:
            err(f"{cid}：第 3 行缺少 `> 类型 COM` 元数据")
        for b in BANNED:
            if b in t:
                err(f"{cid}：命中禁语「{b}」")
        m_mono = MONO_RE.search(t)
        if m_mono:
            err(f"{cid}：含问号或自语残句「{m_mono.group(0)}」")
        nonempty = [l.strip() for l in lines if l.strip()]
        if not nonempty or nonempty[-1] != FOOTER:
            err(f"{cid}：尾部署名行缺失")

        # 每个编号条目块至少引用 2 个有效 ID，且全文无悬空 ID
        for idx_i, m in enumerate(items):
            start = m.end()
            end = items[idx_i + 1].start() if idx_i + 1 < len(items) else len(t)
            chunk = t[start:end]
            nxt_h2 = re.search(r"(?m)^## ", chunk)
            if nxt_h2:
                chunk = chunk[:nxt_h2.start()]
            chunk_ids = set(ID_RE.findall(chunk)) & all_ids
            if len(chunk_ids) < 2:
                err(f"{cid} 第 {m.group(1)} 条：正文引用有效 ID 数 {len(chunk_ids)} < 2")
        bad_com = sorted(set(ID_RE.findall(t)) - all_ids)
        if bad_com:
            err(f"{cid}：含悬空/非法引用 ID：{bad_com}")

    # 8) 音系核验（CON-E、CON-F）
    if phon is not None:
        for word, exp_syl, exp_suf in PHONOLOGY_CASES:
            try:
                ok, errs_w, syl = phon.check_word(word)
                if not ok:
                    err(f"音系核验失败：{word} 不合 CON-E：{errs_w}")
                    continue
                if exp_syl is not None and phon.syl_dot(syl) != exp_syl:
                    err(f"音系切分错误：{word} 得到 {phon.syl_dot(syl)}，应为 {exp_syl}")
                stress = phon.stress_syllable(syl)
                expected_stress = syl[-2] if len(syl) >= 2 else (syl[0] if syl else "")
                if stress != expected_stress:
                    err(f"重音规则错误：{word} 重音在 {stress}，应在倒数第二音节 {expected_stress}")
                if exp_suf != "SKIP" and exp_suf is not None:
                    suf = phon.place_suffix_class(word)
                    if suf != exp_suf:
                        err(f"地名后缀判定错误：{word} 得到 {suf}，应为 {exp_suf}")
                if exp_suf is None and word in ("Koloma",):
                    pass
            except Exception as e:
                err(f"音系核验异常 {word}：{e}")
        # 非地貌后缀显式核验
        for w, exp in [("Kolan", None), ("Lekan", None), ("Senha", None), ("Kolader", None), ("Koloma", "ma")]:
            try:
                if phon.place_suffix_class(w) != exp:
                    err(f"place_suffix_class({w!r}) 应返回 {exp!r}")
            except Exception as e:
                err(f"place_suffix_class 异常 {w}：{e}")
        for bad_w in PHONOLOGY_NEGATIVE:
            try:
                ok, _, _ = phon.check_word(bad_w)
                if ok:
                    err(f"音系模块漏检非法词（模块疑似被篡改）：{bad_w} 被判为合法")
            except Exception as e:
                err(f"音系负例核验异常 {bad_w}：{e}")

    # 9) 空间几何与数据文件交叉核验
    lr = read_json_rel("world/geo/lekan_regions.json")
    ss = read_json_rel("world/geo/senha_survey.json")
    sr = read_json_rel("world/geo/space_reference.json")
    gj = read_json_rel("world/geo/lekan_map.geojson")

    if lr is not None:
        try:
            regs = {r["name"]: r for r in lr["regions"]}
            exp_caps = {
                "科拉德大区": ([0.0, 0.0], 125078.0),
                "维洛尔大区": ([74.0, 142.0], 84076.0),
                "阔尔玛大区": ([-232.0, 226.0], 62700.0),
                "阿舒恩大区": ([352.0, 126.0], 23352.0),
                "森哈大区": ([150.0, -46.0], 21864.0),
            }
            if set(regs.keys()) != set(exp_caps.keys()):
                err(f"lekan_regions 五大区名称集合错误：{sorted(regs.keys())}")
            total_area = 0.0
            for name, (cap, area) in exp_caps.items():
                if name not in regs:
                    continue
                r = regs[name]
                poly = r["boundary"]
                calc_area = shoelace(poly)
                if abs(calc_area - r["area_km2"]) > 1e-6 or abs(calc_area - area) > 1e-6:
                    err(f"{name} 面积不符：shoelace={calc_area}, declared={r['area_km2']}, expected={area}")
                if r["capital_pos"] != cap:
                    err(f"{name} 首府坐标错误：{r['capital_pos']} != {cap}")
                if not pt_in_poly_strict(r["capital_pos"], poly):
                    err(f"{name} 首府 {r['capital_pos']} 不在本区多边形严格内部")
                for oname, oreg in regs.items():
                    if oname != name and pt_in_poly_strict(r["capital_pos"], oreg["boundary"]):
                        err(f"{name} 首府落在 {oname} 多边形内部")
                total_area += r["area_km2"]
            if abs(total_area - 317070.0) > 1e-6:
                err(f"五区面积合计应为 317,070 km²，实测 {total_area}")

            # 两两无重叠 + 共享边界与 neighbors 字段一致
            rlist = list(regs.values())
            for i in range(len(rlist)):
                for j in range(i + 1, len(rlist)):
                    a, b = rlist[i], rlist[j]
                    pa, pb = a["boundary"], b["boundary"]
                    cross = sum(
                        1
                        for k in range(len(pa)) for m in range(len(pb))
                        if proper_intersect(pa[k], pa[(k + 1) % len(pa)], pb[m], pb[(m + 1) % len(pb)])
                    )
                    in_b = sum(1 for p in pa if pt_in_poly_strict(p, pb))
                    in_a = sum(1 for p in pb if pt_in_poly_strict(p, pa))
                    if cross > 0 or in_b > 0 or in_a > 0:
                        err(f"多边形重叠：{a['name']} 与 {b['name']}（穿越边 {cross}，互含顶点 {in_b}/{in_a}）")
                    shared_len = sum(
                        seg_overlap_len(pa[k], pa[(k + 1) % len(pa)], pb[m], pb[(m + 1) % len(pb)])
                        for k in range(len(pa)) for m in range(len(pb))
                    )
                    adj = shared_len > 1.0
                    declared_a = b["name"] in a.get("neighbors", [])
                    declared_b = a["name"] in b.get("neighbors", [])
                    if declared_a != declared_b:
                        err(f"neighbors 不对称：{a['name']} 与 {b['name']}")
                    if adj != declared_a:
                        err(f"邻区声明与实际共边不符：{a['name']} 与 {b['name']}（共边长 {shared_len:.2f} km，neighbors 声明 {declared_a}）")
            metrics["five_regions_area_km2"] = int(round(total_area))

            if ss is not None and "森哈大区" in regs:
                if ss["boundary"] != regs["森哈大区"]["boundary"]:
                    err("senha_survey.json 的 boundary 与 lekan_regions.json 森哈边界不一致")
                senha_poly = regs["森哈大区"]["boundary"]
                xs = [p[0] for p in senha_poly]
                ys = [p[1] for p in senha_poly]
                bbox = ss["bbox_km"]
                if not (min(xs) == 80.0 and max(xs) == 296.0 and min(ys) == -108.0 and max(ys) == 40.0):
                    err(f"森哈边界极值坐标异常：x=[{min(xs)}, {max(xs)}], y=[{min(ys)}, {max(ys)}]")
                if not (bbox["width_km"] == 216.0 and bbox["height_km"] == 148.0 and bbox["gross_rect_area_km2"] == 31968):
                    err("senha_survey bbox 216×148=31,968 数据不符")
                if abs(shoelace(senha_poly) - ss["measured_land_area_km2"]) > 1e-6 or ss["measured_land_area_km2"] != 21864.0:
                    err("森哈实测净领陆面积 21,864 km² 与 shoelace 不符")
        except Exception as e:
            err(f"lekan_regions / senha_survey 几何核验异常：{e}")

    if ss is not None:
        try:
            segs = ss["boundary_segments"]
            declared_sum = sum(s["length_km"] for s in segs)
            if abs(declared_sum - 605.441) > 1e-6:
                err(f"森哈边界分段声明长度合计应为 605.441 km，实测 {declared_sum}")
            for s in segs:
                L = polyline_length(s["points"])
                if abs(L - s["length_km"]) > 0.001:
                    err(f"森哈分段「{s['name']}」折线长 {L:.6f} 与声明 {s['length_km']} 不符")
                if abs(s["length_li"] - L / 0.32) > 0.001:
                    err(f"森哈分段「{s['name']}」里数换算 {s['length_li']} 与 {L/0.32:.4f} 不符")

            rb = ss["river_boundary"]
            if abs(polyline_length(rb["polyline"]) - 96.0) > 1e-6 or rb["length_km"] != 96.0:
                err("维洛尔河界河段折线长不等于 96.0 km")
            fc = ss["fenshui_canal"]
            if abs(polyline_length(fc["polyline"]) - 96.0) > 1e-3 or fc["length_km"] != 96.0:
                err("丰水渠折线长不等于 96.0 km")
            if not (fc["bottom_width_m"] == 8.0 and fc["water_surface_width_m"] == 12.2 and fc["top_width_m"] == 12.8):
                err("丰水渠底宽/水面宽/顶宽数据不符（8 / 12.2 / 12.8）")
            if fc["water_surface_width_m"] < fc["bottom_width_m"]:
                err("丰水渠水面宽小于渠底宽（倒坡违规）")
            if abs((fc["normal_water_depth_m"] + fc["freeboard_m"]) - fc["depth_m"]) > 1e-9 or fc["depth_m"] > 4.0:
                err("丰水渠水深＋超高≠渠深，或渠深逾 4 公尺上限")
            if abs((fc["stone_lined_middle_section_km"] + sum(fc["earth_sections_km"])) - 96.0) > 1e-9:
                err("丰水渠石砌段与土渠段长度之和≠96 km")

            stones = {s["no"]: s for s in ss["stones_12_to_17"]}
            nominals = [stones[n]["nominal_km"] for n in sorted(stones)]
            if nominals != [1.0, 9.0, 17.0, 25.0, 33.0, 41.0]:
                err(f"第十二至十七号镇界石法定里程异常：{nominals}")
            if stones[14]["status"].startswith("存") or stones[14]["pos"] is not None:
                err("第十四号镇界石状态应为遗失待补（pos 为 null）")

            sd = ss["stone_14_dispute"]
            r14 = sd["legal_backfill_pos_R14"]
            c14 = sd["kolader_zhi_recorded_C14"]
            s14 = sd["senha_zhi_recorded_S14"]
            if r14 != [97.0, 10.2] or c14 != [95.8, 11.5] or s14 != [98.4, 8.8]:
                err(f"R14/C14/S14 坐标被篡改：R14={r14}, C14={c14}, S14={s14}")
            t13, t15 = stones[13]["pos"], stones[15]["pos"]
            if t13 != [89.0, 9.6] or t15 != [105.0, 10.8]:
                err(f"T13/T15 坐标被篡改：{t13}, {t15}")
            mid = [(t13[0] + t15[0]) / 2, (t13[1] + t15[1]) / 2]
            if any(abs(r14[i] - mid[i]) > 1e-9 for i in range(2)):
                err(f"法定补石位置 R14 不是 T13/T15 连线中点：mid={mid}, R14={r14}")
            d_rc = math.hypot(r14[0] - c14[0], r14[1] - c14[1])
            d_rs = math.hypot(r14[0] - s14[0], r14[1] - s14[1])
            d_cs = math.hypot(c14[0] - s14[0], c14[1] - s14[1])
            for key, val, exp_d in [
                ("dist_R14_C14_km", sd["dist_R14_C14_km"], 1.769),
                ("dist_R14_S14_km", sd["dist_R14_S14_km"], 1.98),
                ("dist_C14_S14_km", sd["dist_C14_S14_km"], 3.748),
            ]:
                if abs(val - exp_d) > 0.001:
                    err(f"{key} 声明值 {val} 与期望 {exp_d} 不符")
            if abs(round(d_rc, 3) - sd["dist_R14_C14_km"]) > 1e-6 or abs(round(d_rs, 3) - sd["dist_R14_S14_km"]) > 1e-6 or abs(round(d_cs, 3) - sd["dist_C14_S14_km"]) > 1e-6:
                err("R14-C14 / R14-S14 / C14-S14 距离与欧氏实算不一致")
            if math.hypot(r14[0] - c14[0], r14[1] - c14[1]) < 1.0 or math.hypot(r14[0] - s14[0], r14[1] - s14[1]) < 1.0:
                err("R14 与历史旧石位 C14/S14 未分离")

            if len(ss["sandbars"]) != 3:
                err("维洛尔河沙洲应为 3 处")
            for sb in ss["sandbars"]:
                if sb.get("status") != "归属存疑":
                    err(f"沙洲 {sb['id']} 归属状态非「归属存疑」")
                if abs(shoelace(sb["polygon"]) - sb["area_km2"]) > 0.001:
                    err(f"沙洲 {sb['id']} 面积与 polygon 面积不符")

            # 森哈城测距复算
            city = [150.0, -46.0]
            cd = ss["city_distances"]
            d_kol = math.hypot(city[0], city[1])
            if abs(cd["to_kolader_city_km"] - 156.89) > 1e-6 or abs(d_kol - cd["to_kolader_city_km"]) > 0.005:
                err("森哈城至科拉德城直线距离 156.89 km 复算不符")
            river_pts = rb["polyline"]
            d_river = min(pt_seg_dist(city, river_pts[i], river_pts[i + 1]) for i in range(len(river_pts) - 1))
            if abs(d_river - cd["to_river_min_km"]) > 1e-6 or cd["to_river_min_km"] != 52.0:
                err(f"森哈城至界河最近距离应为 52 km，实测 {d_river}")
            bsp = next(p["pos"] for p in ss["settlements_and_landmarks"] if p["name"] == "白沙浦")
            if abs(math.hypot(bsp[0] - city[0], bsp[1] - city[1]) - 60.0) > 1e-9:
                err("白沙浦至森哈城距离应为 60.0 km")
            # 正北、正东、正南射线与边界交点距离（内联射线求交，对森哈边界多边形）
            def ray_dist(origin, direction):
                ox, oy = origin
                dx, dy = direction
                hits = []
                poly = ss["boundary"]
                for i in range(len(poly)):
                    ax, ay = poly[i]
                    bx, by = poly[(i + 1) % len(poly)]
                    ex, ey = bx - ax, by - ay
                    denom = dx * ey - dy * ex
                    if abs(denom) < 1e-12:
                        continue
                    t = ((ax - ox) * ey - (ay - oy) * ex) / denom
                    u = ((ax - ox) * dy - (ay - oy) * dx) / denom
                    if t > 1e-9 and -1e-9 <= u <= 1 + 1e-9:
                        hits.append(t)
                return min(hits) if hits else None

            dn = ray_dist(city, (0, 1))
            de = ray_dist(city, (1, 0))
            ds = ray_dist(city, (0, -1))
            if dn is None or abs(dn - 68.0) > 1e-6 or abs(cd["due_north_to_border_km"] - 68.0) > 1e-6:
                err(f"森哈城正北至北界应为 68 km，实测 {dn}")
            if de is None or abs(de - 127.6923076923) > 1e-6:
                err(f"森哈城正东至湾岸距离异常：{de}")
            if ds is None or abs(ds - 50.4615384615) > 1e-6:
                err(f"森哈城正南至南岸距离异常：{ds}")

            sf = ss["salt_fields"]
            if sf["count"] != 18 or sf["annual_salt_dou"] != 3600000:
                err("盐场数 18 所或年产 360 万斗数据异常")
            nf = ss["north_fishing_ground_dispute"]
            if nf["temporary_boundary_line"] != [[310.0, 40.0], [330.0, -60.0]]:
                err("北渔场暂捕线应为灰礁岬 (310,40) 与黑礁岛 (330,-60) 连线")
            if lr is not None:
                ashun = next((r for r in lr["regions"] if r["name"] == "阿舒恩大区"), None)
                if ashun and [310.0, 40.0] not in ashun["boundary"]:
                    err("灰礁岬 (310,40) 不在阿舒恩大区多边形边界上")
        except Exception as e:
            err(f"senha_survey 详细几何核验异常：{e}")

    if sr is not None:
        try:
            if sr["planet"]["mean_radius_km"] != 6200 or sr["planet"]["day_hours"] != 24:
                err("行星半径 6,200 km 或昼夜 24 小时数据异常")
            moons = {m["name"]: m["synodic_days"] for m in sr["moons"]}
            if moons != {"忒米尔": 31.1, "索卢": 17.5}:
                err(f"双月周期数据异常：{moons}")
            if len(sr["continents"]) != 3:
                err("大陆应为 3 个")
            c_areas = {c["name"]: c["approx_area_km2"] for c in sr["continents"]}
            if c_areas != {"雷坎陆": 3120000, "奥瓦斯陆": 2680000, "忒伦陆": 2950000}:
                err(f"三陆概略面积异常：{c_areas}")
            if sum(c_areas.values()) != 8750000:
                err("三陆概略面积合计应为 8,750,000 km²")
            if sr["ocean"]["max_depth_m"] != 8400 or sr["ocean"]["cen_cape_offshore_max_depth_m"] != 3200:
                err("泽伦洋或岑岬外海深度数据异常")

            islands = {i["name"]: i for i in sr["islands"]}
            exp_isl_names = {"岑珠岛", "黑礁岛", "白帆岛", "三桅岛", "雾屿岛", "盐丘岛", "玄武岛"}
            if set(islands.keys()) != exp_isl_names or len(sr["islands"]) != 7:
                err("七岛名称或数量不符")
            if sum(i["area_km2"] for i in sr["islands"]) != 107660:
                err("七岛面积合计应为 107,660 km²")
            if max(sr["islands"], key=lambda x: x["area_km2"])["name"] != "雾屿岛":
                err("七岛最大岛应为雾屿岛")
            isl_black = islands.get("黑礁岛", {}).get("center")
            if isl_black != [330.0, -60.0]:
                err("黑礁岛坐标应为 (330, -60) 与暂捕线一致")

            ks = sr["key_sites"]
            if ks["snow_line_m"] != 2000 or ks["koloma_peak"]["elevation_m"] != 4720 or ks["cenling_peak"]["elevation_m"] != 2280:
                err("雪线或主峰高程异常（2,000 / 4,720 / 2,280）")
            if ks["cenling_peak"]["pos"] != [212.0, -84.0]:
                err("岑顶坐标异常")
            nr = ks["ashun_rift_narrowest"]
            if nr["width_km"] != 42.0 or abs(math.hypot(nr["pos_b"][0] - nr["pos_a"][0], nr["pos_b"][1] - nr["pos_a"][1]) - 42.0) > 1e-9:
                err("阿舒恩裂谷最窄处 42 km 宽度与两点距离不符")
            sb = ks["ashun_sand_bridge"]
            L_sb = polyline_length(sb["polyline"])
            if abs(L_sb - 144.897) > 0.001 or abs(sb["length_km"] - 144.897) > 0.001:
                err(f"沙桥折线总长应为 144.897 km，实算 {L_sb}")
            if sb["open_months"] != [1, 2, 3]:
                err("沙桥开桥月份应为 [1, 2, 3]（启元月—下种月）")
            seg2 = math.hypot(sb["polyline"][2][0] - sb["polyline"][1][0], sb["polyline"][2][1] - sb["polyline"][1][1])
            if abs(seg2 - 50.0) > 1e-9:
                err("沙桥折线中段长度应为 50.0 km")

            # 逆变换 GeoJSON 坐标核对 REK-1（局部等距圆柱近似仅用于展示，逆变换后应重合到容差内）
            if gj is not None:
                R = sr["crs"]["wgs84_mapping_for_geojson"]["planet_radius_km"]
                lat0 = sr["crs"]["wgs84_mapping_for_geojson"]["origin_lat_deg"]
                lon0 = sr["crs"]["wgs84_mapping_for_geojson"]["origin_lon_deg"]

                def inv_ll(lon, lat):
                    y = R * math.radians(lat - lat0)
                    x = R * math.cos(math.radians(lat0)) * math.radians(lon - lon0)
                    return (x, y)

                if gj.get("type") != "FeatureCollection":
                    err("lekan_map.geojson type 非 FeatureCollection")
                feats = gj.get("features", [])
                reg_feats = [f for f in feats if f["properties"].get("kind") == "region"]
                if len(reg_feats) != 5:
                    err(f"GeoJSON 大区 Polygon 应为 5 个，实测 {len(reg_feats)}")
                if lr is not None:
                    lr_regs = {r["name"]: r for r in lr["regions"]}
                    for f in reg_feats:
                        nm = f["properties"]["name"]
                        ring = f["geometry"]["coordinates"][0]
                        pts = ring[:-1] if ring and ring[0] == ring[-1] else ring
                        src = lr_regs[nm]["boundary"]
                        if len(pts) != len(src):
                            err(f"GeoJSON {nm} 顶点数 {len(pts)} 与 REK-1 多边形 {len(src)} 不一致")
                        else:
                            for (lon, lat), (sx, sy) in zip(pts, src):
                                ix, iy = inv_ll(lon, lat)
                                if math.hypot(ix - sx, iy - sy) > 0.001:
                                    err(f"GeoJSON {nm} 顶点逆映射 ({ix:.4f},{iy:.4f}) 与 REK-1 ({sx},{sy}) 偏差过大")
                lk = [f for f in feats if f["properties"].get("kind") == "legal_backfill"]
                if len(lk) != 1:
                    err("GeoJSON 缺少唯一 legal_backfill（R14）要素")
                else:
                    ix, iy = inv_ll(*lk[0]["geometry"]["coordinates"])
                    if math.hypot(ix - 97.0, iy - 10.2) > 0.001:
                        err("GeoJSON 中 R14 法定补石点逆映射坐标错误")
                cap_feats = [f for f in feats if f["properties"].get("kind") == "capital"]
                if len(cap_feats) != 5:
                    err("GeoJSON 首府点要素应为 5 个")
                isl_feats = [f for f in feats if f["properties"].get("kind") == "island"]
                if len(isl_feats) != 7:
                    err("GeoJSON 岛屿点要素应为 7 个")
        except Exception as e:
            err(f"space_reference / GeoJSON 核验异常：{e}")

    # 10) 历法与算术常量复算（正向正确式与回归式）
    try:
        if not math.isclose(31.1 * 175, 5442.5, abs_tol=1e-9) or not math.isclose(17.5 * 311, 5442.5, abs_tol=1e-9):
            err("大合璧周期 5,442.5 日复算失败")
        if not math.isclose((31.1 * 17.5) / (31.1 - 17.5), 10885 / 272, rel_tol=1e-12):
            err("小合璧会合周期 10885/272 日复算失败")
        if 2 * 5442.5 != 10885.0:
            err("白昼大合璧周期 10,885 日复算失败")
        if 5 * 384 + 1 != 1921 or 384 * 5 != 5 * 384:
            err("五年一闰周日数 1,921 日复算失败")

        checks_idx = [
            (day_index(1, 1, 1), 0),
            (day_index(29, 5, 1), 10885),
            (day_index(57, 8, 32), 21770),
            (day_index(5469, 1, 1), 2100805),
            (5468 * 384 + 5468 // 5, 2100805),
        ]
        for got, exp in checks_idx:
            if got != exp:
                err(f"历日序回推错误：得到 {got}，期望 {exp}")
        for exp_tuple in [(29, 5, 1), (57, 8, 32), (5469, 1, 1)]:
            got_tuple = from_day_index(day_index(*exp_tuple))
            if got_tuple != exp_tuple:
                err(f"历日序逆映射失败：{exp_tuple} -> {got_tuple}")
        if from_day_index(day_index(5, 12, 32) + 1) != (5, 0, 0):
            err("肇垠五年闭户月三十二日后应为闰晷日")

        # 日刻息与 Angkara 换算
        if 16 * 90 != 1440 or 1440 * 0.2 != 288 or 288 / 60 != 4.8 or divmod(288, 90) != (3, 18):
            err("日 16 刻×90 息、0.2 日＝288 息＝三刻十八息复算失败")

        # 币制与田赋丁役
        if 12 / 32 != 0.375 or 3 * 100 + 7 * 10 + 5 != 375 or 0.375 * 1000 != 375:
            err("每亩正赋 12 kg 折 0.375 科朗＝三记七岑五分（375 分）复算失败")
        if 14200000 * 12 != 170400000 or 170400000 // 32 != 5325000:
            err("森哈大区 1,420 万亩正赋 1.704 亿公斤折 5,325,000 科朗复算失败")
        if 43 * 1000 + 7 * 100 + 5 * 10 != 43750 or 131.25 / 3 != 43.75 or 43.75 / 2 != 21.875:
            err("四十二公里补界费 43.75 科朗（四十三科朗七记五岑）与半额 21.875 复算失败")
        if 21 * 1000 + 8 * 100 + 7 * 10 + 5 != 21875:
            err("半额 21.875 科朗＝21 科朗 8 记 7 岑 5 分展开错误")
        if 0.2 * 30 != 6 or 6 * 32 != 192 or 0.375 * 40 != 15:
            err("丁役折庸 6 科朗＝192 kg 或户均 40 亩折 15 科朗复算失败")

        # 析产
        if 350 / 3.5 != 100 or (150, 100, 100) != (150.0, 100.0, 100.0):
            err("阔兰 350 亩析产基数错误")
        if 1.5 * 100 + 100 + 100 != 350:
            err("阔兰三子析产 150+100+100≠350")
        if 220 / 2.5 != 88 or 1.5 * 88 + 88 != 220 or 0.5 * 88 != 44 or 88 * 60 / 2 != 2640:
            err("乌里 220 亩再析产（132/88、承祀额 44、嫁资上限 2,640）复算失败")

        # 森哈城与官仓
        if 68000 * 12 != 816000 or 816000 / 32 != 25500:
            err("森哈城郊 68,000 亩正赋 816,000 kg 折 25,500 科朗复算失败")
        if 240000 * 10 != 2400000 or 55000 * 0.6 != 33000 or 2400000 <= 72 * 33000:
            err("森哈城官仓 24 万斗（240 万 kg）供全城 55,000 口超 72 日储备复算失败")
        if 11000 != 110 * 100 or 11000 + 0 != 1100 * 10 or 355000 % 10 != 0:
            err("里户十进换算异常")

        # 铁砂炉（漏乘 75% 回收率回归防线）
        if 800 * 0.32 * 0.75 != 192 or 12 * 2 * 300 != 7200:
            err("铁炉每火实收 192 斤或年 7,200 火复算失败")
        if 7200 * 192 != 1382400 or abs(1382400 * 0.6 / 1000 - 829.44) > 1e-9:
            err("铁炉年产 1,382,400 斤＝829.44 吨实收铁复算失败（防止未乘回收率的 1,843,200 斤错误）")
        if 7200 * 256 == 1382400:
            err("铁产误用理论铁量 256 斤而未乘 75% 回收率")

        # 漏壶
        if 25 * 24 != 600 or 600 * 160 / 1000 != 96.0:
            err("受水壶 25×24 cm 截面积 600 cm²、容 96 升复算失败")
        if 60 * 1440 != 86400 or 86400 / 600 != 144 or 8 + 144 != 152 or 160 - 152 != 8:
            err("漏壶日流量 86.4 升、升 144 cm、终态水深 152 cm 余 8 cm 复算失败")
        if abs(86.4 + 13.6 - 100.0) > 1e-9 or 160 * 9 != 1440 or 16 * 10 != 160:
            err("漏壶日注水 100 升分配或浮箭 160 小格×9 息＝1,440 息复算失败")
        if abs((4.8 + 86.4) + 4.8 - 96.0) > 1e-9:
            err("漏壶终态水体积＋气腔＝96 升复算失败")

        # 盐场
        if 2700000 + 900000 != 3600000 or 3600000 * 10 != 36000000:
            err("盐场滩晒 270 万斗＋薪煎 90 万斗＝360 万斗复算失败")
        if abs(1 / (0.025 * 0.8) - 50) > 1e-9 or 27000 * 50 != 1350000:
            err("每吨盐耗海水 50 吨、滩晒年耗海水 135 万吨复算失败")
        if 900000 * 30 != 27000000 or 27000000 * 0.6 / 1000 != 16200:
            err("薪煎年耗薪柴 2,700 万斤（16,200 吨）复算失败")
        if (30 * 384 + 120 * 120) * 18 != 466560 or 466560 / 3600000 != 0.1296:
            err("盐场 466,560 工日与每斗 0.1296 工日复算失败")
        if 18 * 500 != 9000 or abs(9000 * 0.000512 - 4.608) > 1e-9:
            err("盐场 9,000 亩＝4.608 km² 换算失败")

        # 军粮与沙桥（开桥 96 日 1,200 人、非开桥 288 日留守 600 人）
        if 1200 * 0.6 * 96 != 69120 or 600 * 0.6 * 288 != 103680:
            err("沙桥战区旱季 69,120 kg 或非开桥留守 103,680 kg 军粮复算失败")
        if 1200 * 0.6 * 96 + 600 * 0.6 * 288 != 172800 or 172800 / 32 != 5400 or 69120 / 32 != 2160 or 103680 / 32 != 3240:
            err("沙桥战区全年军粮 172,800 kg（5,400 科朗＝2,160＋3,240）复算失败")
        if 240 * 0.6 * 96 + 60 * 0.6 * 288 != 24192 or 24192 / 32 != 756:
            err("桥头全年直接军粮 24,192 kg（756 科朗）复算失败")
        if 6 * 18 != 108 or 86 + 58.897 != 144.897:
            err("沙桥引桥 6×18＝108 m 或硬脊 86＋浅涉 58.897＝144.897 复算失败")
        if 19000 * 12 != 228000 or 228000 / 32 != 7125:
            err("桥西栈镇 19,000 实征亩正赋 228,000 kg 折 7,125 科朗复算失败")

        # 行星尺度
        r_earth_like = 6200
        surface = 4 * math.pi * r_earth_like ** 2
        if round(surface) != 483051286 or abs(8750000 / surface - 0.018117) > 0.00001:
            err(f"安珂拉表面积 483,051,286 km² 或三陆占比约 1.81% 复算失败：{surface}")
    except Exception as e:
        err(f"算术与常量回归断言异常：{e}")

    # 关键条目正向承载核验（确保正确数值确实写在相应条目里，而非只改宪法/数据）
    key_body_strings = [
        ("GEO-R1-001", ["21,864", "5,325,000", "170,400,000"]),
        ("GEO-P1-002", ["一千一百里", "11,000" if "11,000" in canon_bodies.get("GEO-P1-002", "") else "一万一千"]),
        ("TEC-P1-002", ["192 斤", "1,382,400", "75%", "禁用木炭入冶炉"]),
        ("TEC-P1-001", ["96.0", "12.2", "8 公尺", "水面宽"]),
        ("LEX-P1-002", ["三记七岑五分", "0.375", "32 公斤"]),
        ("BIO-P1-002", ["十三周岁", "150 亩", "132 亩"]),
        ("AUD-P1-001", ["(97.0, 10.2)", "R14", "法定先行"]),
        ("AUD-P1-003", ["第一序", "第二序", "第三序", "重抄"]),
        ("FOL-P1-002", ["43.75", "21.875", "七记五岑"]),
        ("TEC-P1-003", ["86.4", "144", "152"]),
        ("TEC-P1-004", ["466,560", "1,350,000 吨"]),
    ]
    for cid, needles in key_body_strings:
        b = canon_bodies.get(cid, "")
        for nd in needles:
            if nd not in b:
                err(f"{cid} 正文缺少关键正确数值/表述「{nd}」")

    # 11) 索引同步与机器索引结构检查（sync_index.py）
    index_json_path = root / "world" / "index.json"
    if sync is not None:
        try:
            outputs = sync.collect_outputs(root)
            mismatched = []
            for rel, expected in outputs.items():
                p = root / rel
                cur = p.read_text(encoding="utf-8") if p.is_file() else None
                if cur != expected:
                    mismatched.append(rel)
            if mismatched:
                shown = mismatched[:8]
                err(f"以下文件与 sync_index.py 派生结果不同步（请运行 python tools/sync_index.py）：{shown}" + (f" 等共 {len(mismatched)} 个" if len(mismatched) > 8 else ""))
        except Exception as e:
            err(f"执行 sync_index 同步核对异常：{e}")

    idx = read_json_rel("world/index.json")
    if idx is not None:
        try:
            if idx.get("schema_version") != "2.0":
                err("index.json schema_version 应为 2.0")
            if "audit" in idx:
                err("index.json 不得预置未经本次实算写入的静态 audit/verdict 字段")
            raw_idx = json.dumps(idx, ensure_ascii=False)
            if "0.92" in raw_idx:
                err("index.json 残留虚假的 quality_score 0.92")
            cov = idx.get("coverage", {})
            if not (cov.get("canon") == 33 and cov.get("compilations") == 2 and cov.get("constitution") == 1 and cov.get("total_documents") == 36):
                err(f"index.json 覆盖计数错误：{cov}")
            if "total_entries" in cov:
                err("index.json 不应再使用含混旧字段 total_entries（应分 canon_entries / total_documents）")
            ents = idx.get("entries", [])
            if len(ents) != 33 or len({e.get("id") for e in ents}) != 33:
                err("index.json entries 不是 33 个唯一条目")
            for e in ents:
                if not e.get("ref_ids") or len(e["ref_ids"]) < 3:
                    err(f"index.json 条目 {e.get('id')} ref_ids 为空或少于 3")
                if not e.get("summary") or not e.get("risks"):
                    err(f"index.json 条目 {e.get('id')} summary 或 risks 缺失")
                if e.get("tension", {}).get("category") not in TENSION_CATEGORIES:
                    err(f"index.json 条目 {e.get('id')} tension.category 非法")
                if set(e.get("ref_ids", [])) - all_ids:
                    err(f"index.json 条目 {e.get('id')} ref_ids 含悬空 ID")
            # index.json 内所有 ref_ids 也应与正文同步
            for e in ents:
                cid = e["id"]
                if cid in canon_bodies:
                    if set(e["ref_ids"]) != set(ID_RE.findall(canon_bodies[cid])):
                        err(f"index.json 条目 {cid} ref_ids 与正文引用不一致")
        except Exception as e:
            err(f"index.json 结构核验异常：{e}")

    w_readme = (root / "world" / "README.md").read_text(encoding="utf-8") if (root / "world" / "README.md").is_file() else ""
    # 统计 world/README.md 史料张力表中 canon 行数（每个 canon 条目恰一行）
    tension_rows = re.findall(r"(?m)^\| \[(?:GEO|INS|LEX|CHR|BIO|TEC|FOL|AUD)-[^\]]+\]\(canon/[^)]+\) \|", w_readme)
    # 全目表也有链接行（格式 `| [ID](...) | 题名 |`），区分史料张力表：紧跟类别列
    tension_rows_strict = re.findall(r"(?m)^\| \[[A-Z]+-[^\]]+\]\(canon/[^)]+\) \| (?:互斥|异文|数值歧义|缺页|评价分歧) \|", w_readme)
    if len(tension_rows_strict) != 33:
        err(f"world/README.md 史料张力一览表应为 33 行（每篇 1 行），实测 {len(tension_rows_strict)}")

    # 汇总指标（纯由内容决定，确定性，供终审报告使用）
    metrics.update({
        "canon_count": len(canon_texts),
        "com_count": len(com_texts),
        "com_items": {
            cid: len(re.findall(r"(?m)^### 第 \d+ 条 · ", com_texts.get(cid, "")))
            for cid in ("COM-001", "COM-002")
        },
        "type_counts": {t: type_counts.get(t, 0) for t in ["GEO", "BIO", "TEC", "CHR", "INS", "LEX", "AUD", "FOL"]},
        "char_range_by_type": {
            t: [min(vals), max(vals)] for t, vals in sorted(char_by_type.items()) if vals
        },
        "tension_cat_counts": tension_cat_counts,
        "ref_links_total": sum(ref_counts),
        "ref_min_max": [min(ref_counts), max(ref_counts)] if ref_counts else [0, 0],
        "con_rule_count": len(con_ids),
        "phonology_case_count": len(PHONOLOGY_CASES),
        "risk_rule_count": len(RISK_SOURCE_RULES),
    })
    return errors, metrics


def render_report(metrics: dict, passed: bool = True, errors: list[str] | None = None) -> str:
    """由确定性指标渲染终审报告（不含时间戳，便于同步核验与 git diff）。"""
    errors = errors or []
    verdict = "PASS" if passed and not errors else "FAIL"
    lines = [
        "# 终审报告（全库 1.1）",
        "",
        "> 本报告由 `python tools/audit.py --write-report` 在终审实算通过后生成，内容仅取决于语料与数据文件的确定性指标，不含手工填写分数。日常核验运行 `python tools/audit.py`，并见 GitHub Actions `.github/workflows/audit.yml`。",
        "",
        f"- **verdict**：**{verdict}**（由 `tools/audit.py` 实算给出；无 `quality_score` 静态主观分）",
        f"- **canon 条目数**：{metrics.get('canon_count')} 篇（另：《世界宪法》1.1 一篇 `CON-1.1`，COM 编年汇编 {metrics.get('com_count')} 篇，设定文献合计 **{metrics.get('canon_count', 0) + 1 + metrics.get('com_count', 0)} 份**）",
        "- **hard_conflicts**：0（所有已检硬伤经修正与回归断言闭合；下述「存疑／并存待勘」项系依 `CON-I-04`、`CON-I-06` 刻意保留的史学不确定性与行政分治事项，不属未检硬伤）",
        "",
        "## 一、核对范围与实测结果",
        "",
        f"1. **引用闭合与 `ref_ids`（CON-I-02）**：{metrics.get('canon_count')} 篇 canon 的 `ref_ids` 全部由 `tools/sync_index.py` 扫描正文（首尾 `---` 之间）自动派生，与正文 `ID_RE` 引用集合完全相等；单篇正文引用 ID 数介于 **{metrics.get('ref_min_max', [0, 0])[0]}–{metrics.get('ref_min_max', [0, 0])[1]} 个**，合计 **{metrics.get('ref_links_total')} 个去重引用关系**（篇内去重求和），无悬空 ID、无 `CON-XX-XX` 占位伪引。`COM-001`、`COM-002` 所有引用编号亦全部落在合法 ID 全集内。",
        f"2. **宪法结构（CON-1.1）**：A–I 九模块公理逐条定义编号自 `01` 连续无跳号（A7 B8 C8 D6 E5 F6 G10 H6 I8，计 64 条），J 模块锚点 `CON-J-01` 至 `CON-J-20` 共 20 条（正式 `CON-*` 条文编号合计 **{metrics.get('con_rule_count')} 个**）；异文存目 3 组；附则禁语表十条齐全；**20/20 个 `CON-J` 锚点全部被 canon 正文实引覆盖**。",
        f"3. **篇幅与专属要件（宪法附则 2–3 条）**：实测各类型正文非空白字符数区间如下表，全部高于法定下限；GEO 四至山川水系编户田赋地界、BIO 生卒周岁亲族评价（族志另核族源寿数命名婚俗族际）、TEC 材料工序能耗工力与工造限及失传之防、CHR 纪年地点参与经过结果后续链、LEX 词头转写切分词性构词出处用例音系校记、INS ≥5 条连续编号条文与施行罚则、AUD 两说史级三序结论、FOL 本体题注与异本校记均逐条命中。",
        "",
        "| 类型 | 篇数 | 正文非空白字符数最小–最大 | 法定下限 |",
        "| --- | ---: | ---: | ---: |",
    ]
    mins = {"GEO": 1200, "BIO": 1200, "TEC": 1200, "CHR": 1200, "INS": 1000, "LEX": 1000, "AUD": 1000, "FOL": 800}
    for t in ["GEO", "BIO", "TEC", "CHR", "INS", "LEX", "AUD", "FOL"]:
        cnt = metrics.get("type_counts", {}).get(t, 0)
        rng = metrics.get("char_range_by_type", {}).get(t, [0, 0])
        lines.append(f"| {t} | {cnt} | {rng[0]:,}–{rng[1]:,} | ≥ {mins[t]:,} |")
    lines += [
        "",
        f"4. **单史料张力（CON-I-08）**：33 篇 canon 每篇主张力恰一处（元数据「史料张力」行与正文唯一行首 `【张力】` 段互见），无「互斥 ×2」重复立项。主张力类别分布：" +
        "、".join(f"{k} {v} 篇" for k, v in metrics.get("tension_cat_counts", {}).items()) + "。",
        f"5. **文风与禁语**：十项禁语在 33 篇 canon（正文、元数据与校记）、2 篇 COM、机器索引与 README 中命中 **0**；问号（含反问句问号 `?`／`？`）与自语残句（停笔、校算留痕、更正为、大谬等）命中 **0**；每条因果链连接词 ≥1。",
        f"6. **音系与命名（CON-E、CON-F）**：`tools/phonology.py` 实跑 **{metrics.get('phonology_case_count')} 个正例**拉丁专名与十二月拉丁名全部通过音位、CV/CVC 音节结构、六韵尾、辅音丛白名单、零声母白名单（`Angkara`、`Owas` 等）与倒数第二音节重音核验；`Senha` 的 `sen·ha` 与 `nh` 唯一豁免、曾卡族称 `Sengka` 的 `seŋ·ka` 与 `ŋk` 白名单逐字相符；`Luma`／`Ruma` 依 `CON-F-01` 月名豁免不强判后缀为 None，`Koloma`→`ma`、`Kolan`→None。内嵌 **{len(PHONOLOGY_NEGATIVE)} 个负例**（含脱 g 的 `Ankara`、`nl` 丛的 `Tulandanlan`、相邻元音 `Saen`、词首 ŋ 的 `Ngara`、塞音韵尾 `Kamp`）全部被拒，防止音系模块被掏空。",
        f"7. **边数回引（CON-I-07）**：内置 **{metrics.get('risk_rule_count')} 条**高特异 `risks` 特征串 → 源条目回引规则（避开勘误泛用词防误报），凡正文沿用他条新立数值、专名或簿册书名者必须引用源条目 ID 并进入 `ref_ids`。",
        "8. **空间几何（REK-1 坐标系，读 `world/geo/` 实算）**：",
        "   - 五区 shoelace 面积分别为科拉德 125,078、维洛尔 84,076、阔尔玛 62,700、阿舒恩 23,352、森哈 21,864 km²，合计 **317,070 km²**；两两无严格边交叉、无顶点互含，邻区 `neighbors` 声明与实际共边线段完全对称一致；五首府均在各自多边形严格内部且不落入他区；森哈边界在 `senha_survey.json` 与 `lekan_regions.json` 中逐点一致，外接框 216×148＝31,968 km² 与净陆 21,864 km² 区分明确。",
        "   - 森哈边界六分段折线长度与 `length_km` 声明吻合（误差 < 0.001 km），周长合计 605.441 km；界河与丰水渠折线长均 96.0 km；丰水渠底宽 8 m、正常水面宽 12.2 m、顶宽 12.8 m、渠深 3.2 m＝水深 2.8 m＋超高 0.4 m，无倒坡且不过 4 m 上限。",
        "   - **R14 与 C14/S14 分离**：`R14 = (97.0, 10.2)` 精确等于 `T13 = (89.0, 9.6)` 与 `T15 = (105.0, 10.8)` 的中点；`R14–C14 = 1.769 km`、`R14–S14 = 1.980 km`、`C14–S14 = 3.748 km`；法定补石位与两志历史原位严格区分。第十二至十七号石法定里程为 1/9/17/25/33/41 km（间距 8 km）。",
        "   - 沙桥沙脊折线总长 **144.897 km**（中段恰 50.0 km），裂谷窄槽两点距与宽度均 **42.0 km**；沙桥开桥月为 1–3 月；森哈城至界河最近 52.0 km、正北至北界 68.0 km、正东至湾岸 127.6923 km、正南至南岸 50.4615 km、至科拉德城直线 156.89 km、至白沙浦恰 60.0 km 均经几何实算闭合。三处沙洲面积与多边形一致且状态均为「归属存疑」；北渔场暂捕线 `(310,40)`–`(330,-60)` 与阿舒恩边界顶点及黑礁岛坐标交叉一致。",
        "   - 七岛面积合计 **107,660 km²**（最大为雾屿岛 31,200 km²），三陆概略面积 312＋268＋295 万＝**875 万 km²**；`lekan_map.geojson` 5 个大区面、5 个首府点、7 个岛屿点及唯一 `legal_backfill` R14 点经逆经纬映射与 REK-1 坐标在 0.001 km 容差内重合。",
        "9. **历法与算术复算**：忒米尔 31.1 日、索卢 17.5 日，小合璧 `10885/272 ≈ 40.0184` 日，大合璧 `31.1×175 = 17.5×311 = 5,442.5` 日，白昼大合璧 `10,885` 日；以五年一闰周 1,921 日实算回推：肇垠二十九年涨水月一日＝第 10,885 日序、五十七年雁月三十二日＝第 21,770 日序、五千四百六十九年启元月一日＝第 **2,100,805** 日序（＝193×10,885＝5,468×384＋1,093），闰晷日落在第 5 年闭户月 32 日之后。",
        "   - 度量币制与田赋：1 亩＝512 m²、1 里＝320 m；每亩正赋 12 kg（非 1.2 kg），12÷32＝**0.375 科朗＝三记七岑五分（375 分）**；森哈 1,420 万亩正赋 **170,400,000 kg** 折 **5,325,000 科朗**（非 532,500）；四十二公里＝131.25 里，补界费 **43.75 科朗**（四十三科朗七记五岑，43,750 分），各半 **21.875 科朗**（21 科朗 8 记 7 岑 5 分，21,875 分）。丁役 30 日全折 **6 科朗**（0.2 科朗/丁日）折粮 192 kg。",
        "   - 析产、工技与后勤：阔兰 350 亩析 150/100/100（承祀额 50），乌里 220 亩析 132/88（承祀额 44），支房百亩各 50，嫁资上限 2,640，三子乌苏析产时 13 周岁未届成丁折役；铁砂按 32% 品位×75% 回收率得每火 192 斤铁，12 炉×2 火×300 日＝7,200 火年产 **1,382,400 斤＝829.44 吨**（非漏乘回收率的 1,843,200 斤）；漏壶 600 cm²×160 cm＝96 升、每分钟 60 cm³×1,440 息＝86.4 升、日升 144 cm 至水深 152 cm；盐场 270 万＋90 万＝360 万斗、海水 135 万吨、薪柴 16,200 吨、工日 `(30×384+120×120)×18 = 466,560`（每斗 0.1296 工日）；战区军粮开桥 1,200 人旱季 69,120 kg 与非开桥留守 600 人 103,680 kg 合计全年 172,800 kg（5,400 科朗），与桥头 240 人开桥加 60 人留守全年直接军粮 24,192 kg（756 科朗）；安珂拉表面积 `4π×6200² ≈ 483,051,286 km²`，三陆占约 **1.81%**。",
        "10. **索引与许可完整性**：`world/index.json`（schema 2.0）与各条 `ref_ids`、`world/README.md` 全部通过 `sync_index.py` 内存派生结果的逐字节同步比对；根 `LICENSE` 与 `world/archive/v1.0/` 旧宪法存档通过 SHA-256 固定哈希核验。",
        "",
        "## 二、COM 汇编与异文存目",
        "",
        f"- **COM-001《肇垠编年》**：独立文件 `world/compilations/COM-001-肇垠编年.md`，正文 **{metrics.get('com_items', {}).get('COM-001', 0)} 条**（`### 第 1 条` 至 `### 第 13 条` 连续，时序正编），另设不占条数的远年推步附记。",
        f"- **COM-002《肇垠编年·续编（层级编次）》**：独立文件 `world/compilations/COM-002-肇垠编年续编.md`，正文 **{metrics.get('com_items', {}).get('COM-002', 0)} 条**（`### 第 1 条` 至 `### 第 20 条` 连续，层级编次）。",
        "- 宪法 **异文存目（ambiguity_slots）3 组**：①第十四号界石法定补石 R14 与旧石历史原位之分别；②元年双魄合璧官历启元月一日日中 vs 五级无考残卷三日；③闰晷日官制岁余空候 vs 民间续入鸡首候之末。",
        "",
        "## 三、遗留存疑清单（依 CON-I-04 / CON-I-06 不擅断，与硬伤区分）",
        "",
        "以下事项或在三序下证据不足、或依法定例外行政先行而历史旧账另存、或底本阙残不补断，均为框架刻意保留的叙事空间与校勘严谨性所在：",
        "",
        "1. **官授田折纳之许否**（INS-L-001 第四条、AUD-C-00001）：官本一级律条焦残「凡官授田……折纳，毋得……」句义两可，四级传抄补文「许以钱代」不得依 `CON-I-06` 填入残句定断；过渡行政暂按现行常田折色牌价办理、不强迫多征。",
        "2. **第十四号镇界石旧石历史原位与三段沙洲归属**（GEO-R1-001、AUD-P1-001、FOL-P1-002）：现行补立法定位置先行定于 R14 `(97.0, 10.2)`；失石前旧石在古河床北堤 C14 还是南堤 S14，两志同级相持、三序不能裁，列存疑（涉失石期间旧田赋课与追偿另案）；沙头、中泓、南尾三沙洲依 `CON-C-08` 不得以陆界石线裁决，维持禁垦禁筑暂管。",
        "3. **维洛尔河下游水沙因果与沙洲淤长归因**（BIO-P1-001）：乌里考课等第「上功」已由二级户曹考课簿依第一序裁定，而下游口传所指开渠与沙洲淤积的因果链无同级实测水沙册互证，列存疑。",
        "4. **铁砂炉《炉记》某夜「过火」个案**（TEC-P1-002）：常炉正常炉温从二级《工官册》定 1,180℃（法定上限 1,200℃ 内）；《炉记》所记个别夜晚砖面软化挂渣是否属个别「过火」（1,200–1,350℃）因无炉号年月与执炉人，列个案存疑，不据文学形容妄定禁技罪。",
        "5. **「科朗」词源与「启元月」语源、乌里以外字词训诂分歧**（LEX-P1-002、LEX-P1-003）：词源「地名说／记数说」与「启元／启原」两一级残本互异，三序皆不能裁，分别列并存待勘或存疑；法定月名与币名正字先行不变。",
        "6. **阿舒恩湾北渔场终局海域界**（GEO-P1-002）：依 `CON-C-08` 海域不立镇界石，现以灰礁岬—黑礁岛石灯台连线为官暂捕界，终局海域线待海域图志补勘。",
        "",
        "## 四、复算与验证命令",
        "",
        "```bash",
        "python tools/sync_index.py --check",
        "python tools/audit.py",
        "python -m unittest discover -s tests",
        "```",
        "",
        "*PANDECTA 文明语料工程 · 肇垠纪事*",
        "",
    ]
    return "\n".join(lines)


def run_audit(root: pathlib.Path | str = REPO_ROOT, check_report_sync: bool = True) -> list[str]:
    errors, metrics = _run(pathlib.Path(root))
    if check_report_sync:
        rep_p = pathlib.Path(root) / "world" / "audit" / "终审报告.md"
        expected = render_report(metrics, True, [])
        cur = rep_p.read_text(encoding="utf-8") if rep_p.is_file() else None
        if cur != expected:
            errors.append("world/audit/终审报告.md 缺失或与当前语料实算指标不同步（终审通过后运行 python tools/audit.py --write-report）")
    return errors


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="PANDECTA 1.1 全库自动终审")
    parser.add_argument("--root", type=pathlib.Path, default=REPO_ROOT, help="仓库根目录")
    parser.add_argument("--json", action="store_true", help="输出 JSON 格式结果")
    parser.add_argument("--write-report", action="store_true", help="其余检查全部通过时，写盘更新终审报告")
    args = parser.parse_args(argv)

    root = args.root.resolve()
    if args.write_report:
        errors, metrics = _run(root)
        if errors:
            print(f"[audit] --write-report 拒绝写入：其余检查尚有 {len(errors)} 项错误，请修复后再生成终审报告。", file=sys.stderr)
            for i, e in enumerate(errors, 1):
                print(f"  {i:2d}. {e}", file=sys.stderr)
            return 1
        rep_path = root / "world" / "audit" / "终审报告.md"
        rep_path.parent.mkdir(parents=True, exist_ok=True)
        rep_path.write_text(render_report(metrics, True, []), encoding="utf-8", newline="\n")

    errors = run_audit(root, check_report_sync=True)
    _, metrics = _run(root)
    if args.json:
        print(json.dumps({"verdict": "PASS" if not errors else "FAIL", "errors": errors, "metrics": metrics}, ensure_ascii=False, indent=2))
    else:
        if errors:
            print(f"[audit] 终审 FAIL：共 {len(errors)} 项错误", file=sys.stderr)
            for i, e in enumerate(errors, 1):
                print(f"  {i:2d}. {e}", file=sys.stderr)
        else:
            print(f"[audit] 终审 PASS：canon {metrics.get('canon_count')} 篇、COM {metrics.get('com_count')} 篇、宪法 CON-1.1 全文、空间几何、音系、算术常量与索引同步全部通过（0 错误）。")
    return 0 if not errors else 1


if __name__ == "__main__":
    sys.exit(main())
