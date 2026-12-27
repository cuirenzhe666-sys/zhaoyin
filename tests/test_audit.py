"""PANDECTA 终审与音系模块变异测试（纯 unittest 标准库）。

安全约束：所有破坏性修改一律发生在 tempfile 临时目录的仓库完整副本中，
绝不修改当前工作区的真实文件；每个测试独立建副本、结束后自动清理。
"""

from __future__ import annotations

import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "tools"))

import audit as audit_mod  # noqa: E402
import phonology as phon  # noqa: E402


def replace_in_body(text: str, old: str, new: str, count: int = 1) -> str:
    lines = text.splitlines()
    idx = [i for i, l in enumerate(lines) if l.strip() == "---"]
    assert len(idx) >= 2, "测试目标缺少 --- 分隔线"
    head = "\n".join(lines[: idx[0] + 1])
    body = "\n".join(lines[idx[0] + 1: idx[-1]])
    tail = "\n".join(lines[idx[-1]:])
    assert old in body, f"正文中未找到待替换字符串：{old!r}"
    body = body.replace(old, new, count)
    return head + "\n" + body + "\n" + tail


class AuditMutationTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory(prefix="pandecta_test_")
        self.addCleanup(self._tmp.cleanup)
        self.repo = pathlib.Path(self._tmp.name) / "repo"
        shutil.copytree(
            REPO_ROOT,
            self.repo,
            ignore=shutil.ignore_patterns(".git", "__pycache__", "*.pyc", ".pytest_cache"),
        )
        self.assertNotEqual(self.repo.resolve(), REPO_ROOT.resolve())

    # ---- 辅助 ----

    def canon_path(self, prefix: str) -> pathlib.Path:
        hits = list((self.repo / "world" / "canon").glob(f"{prefix}-*.md"))
        self.assertEqual(len(hits), 1, f"canon 前缀 {prefix} 匹配异常：{hits}")
        return hits[0]

    def edit_canon(self, prefix: str, fn):
        p = self.canon_path(prefix)
        t = p.read_text(encoding="utf-8")
        t2 = fn(t)
        self.assertNotEqual(t, t2, f"{prefix} 测试变异未产生任何文本变化")
        p.write_text(t2, encoding="utf-8")

    def assert_fails_with(self, needle: str):
        errors = audit_mod.run_audit(self.repo)
        self.assertTrue(errors, f"期望终审报错（含 {needle!r}），实际 PASS")
        joined = "\n".join(errors)
        self.assertIn(needle, joined, f"期望错误包含 {needle!r}，实际错误：\n{joined}")

    # ---- 基线与 CLI ----

    def test_00_baseline_copy_passes(self):
        self.assertEqual(audit_mod.run_audit(self.repo), [])

    def test_01_cli_exit_codes_on_clean_and_dirty(self):
        clean = subprocess.run(
            [sys.executable, str(self.repo / "tools" / "audit.py"), "--root", str(self.repo)],
            capture_output=True, text=True,
        )
        self.assertEqual(clean.returncode, 0, clean.stdout + clean.stderr)

        self.edit_canon("LEX-P1-002", lambda t: t.replace("词头：科朗。", "词头：科朗。仿佛不错。", 1))
        dirty = subprocess.run(
            [sys.executable, str(self.repo / "tools" / "audit.py"), "--root", str(self.repo)],
            capture_output=True, text=True,
        )
        self.assertEqual(dirty.returncode, 1)
        self.assertIn("仿佛", dirty.stderr)

    # ---- 引用闭合与 ref_ids ----

    def test_02_dangling_reference_caught_even_after_sync(self):
        self.edit_canon("BIO-P1-001", lambda t: replace_in_body(t, "史馆总评：", "补记假典 GEO-P9-999 所载，史馆总评："))
        # 先跑 sync 让 ref_ids / index.json 与正文「同步」，证明悬空检测独立于同步检测
        r = subprocess.run([sys.executable, str(self.repo / "tools" / "sync_index.py")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assert_fails_with("GEO-P9-999")
        self.assert_fails_with("悬空")

    def test_03_manual_ref_ids_tamper_detected(self):
        def tamper(t):
            lines = t.splitlines()
            for i, l in enumerate(lines):
                if l.startswith("- **ref_ids**："):
                    lines[i] = "- **ref_ids**：CON-A-01、CON-A-02、CON-A-03"
                    break
            return "\n".join(lines) + "\n"
        self.edit_canon("BIO-P1-002", tamper)
        self.assert_fails_with("不一一对应")

    def test_04_ref_ids_self_citation_detected(self):
        self.edit_canon("LEX-W-00001", lambda t: replace_in_body(t, "词头：森哈", "词头：森哈（参 LEX-W-00001 自条）", 1))
        self.assert_fails_with("自指")

    def test_05_con_i_07_backref_missing_detected(self):
        # LEX-P1-002 原正文不含「打更簿」，注入该 risks 称谓且不引 TEC-P1-003 必触发 CON-I-07
        self.edit_canon("LEX-P1-002", lambda t: replace_in_body(t, "词头：科朗。", "词头：科朗。（此处妄引更夫《打更簿》私记而不标源条目。）", 1))
        self.assert_fails_with("CON-I-07")
        self.assert_fails_with("TEC-P1-003")

    # ---- 体例、禁语、字数、专属要件 ----

    def test_06_banned_phrase_in_canon_and_com(self):
        self.edit_canon("TEC-P1-003", lambda t: t.replace("- **修订记**：", "- **修订记**：众所周知，", 1))
        com_p = next((self.repo / "world" / "compilations").glob("COM-001-*.md"))
        com_t = com_p.read_text(encoding="utf-8")
        com_p.write_text(com_t.replace("## 编纂说明", "## 编纂说明\n\n总而言之，本篇如下。\n", 1), encoding="utf-8")
        self.assert_fails_with("众所周知")
        self.assert_fails_with("总而言之")

    def test_07_double_tension_marker_detected(self):
        self.edit_canon("GEO-P1-004", lambda t: replace_in_body(t, "【张力】", "【张力】另立第二张力题：多立一事。\n\n【张力】", 1))
        self.assert_fails_with("应恰出现 1 次")

    def test_08_short_body_fails_hard_limit(self):
        def cut_body(t):
            lines = t.splitlines()
            idx = [i for i, l in enumerate(lines) if l.strip() == "---"]
            new_body = "\n\n".join([
                "森哈丰水渠。" * 30,
                "渠长九十六公里，水深二点八公尺，故可用。",
                "【张力】测试压缩段，仍留一处标记以免混淆字数判据。",
            ])
            return "\n".join(lines[: idx[0] + 1]) + "\n" + new_body + "\n" + "\n".join(lines[idx[-1]:]) + "\n"
        self.edit_canon("TEC-P1-001", cut_body)
        self.assert_fails_with("低于 TEC 类下限")

    def test_09_question_mark_and_monologue_detected(self):
        self.edit_canon("CHR-P1-001", lambda t: replace_in_body(t, "【张力】", "此处编者注：此句存疑。\n\n【张力】", 1))
        self.assert_fails_with("含问号或自语残句")
        # 反问句问号亦须拦截
        self.edit_canon("CHR-Y0001-001", lambda t: replace_in_body(t, "是日敕下三事", "岂能有二日？是日敕下三事", 1))
        self.assert_fails_with("含问号或自语残句")

    def test_10_lex_phonology_note_requirement(self):
        self.edit_canon("LEX-P1-002", lambda t: replace_in_body(t, "音系校记（构词与地名后缀之辨）", "音韵附谈（构词与地名后缀之辨）"))
        self.assert_fails_with("音系校记")

    def test_11_ins_article_numbering_gap_detected(self):
        self.edit_canon("INS-P1-002", lambda t: replace_in_body(t, "**第五条（军粮与刍秣配给）**", "**第六条（军粮与刍秣配给）**"))
        self.assert_fails_with("编号条文不足五条或不连续")

    # ---- 索引与 COM ----

    def test_12_index_json_tamper_detected(self):
        p = self.repo / "world" / "index.json"
        idx = json.loads(p.read_text(encoding="utf-8"))
        idx["audit"] = {"verdict": "PASS", "quality_score": 0.92}
        p.write_text(json.dumps(idx, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        self.assert_fails_with("index.json")

    def test_13_sync_index_check_cli_fails_on_unsynced(self):
        self.edit_canon("GEO-R1-004", lambda t: replace_in_body(t, "【张力】", "补引一条宪法天象规则 CON-A-07 而暂不同步索引。【张力】", 1))
        r = subprocess.run(
            [sys.executable, str(self.repo / "tools" / "sync_index.py"), "--check"],
            capture_output=True, text=True,
        )
        self.assertEqual(r.returncode, 1)
        self.assert_fails_with("不同步")

    def test_14_com_item_number_tamper(self):
        p = next((self.repo / "world" / "compilations").glob("COM-002-*.md"))
        t = p.read_text(encoding="utf-8")
        self.assertIn("### 第 20 条 · ", t)
        p.write_text(t.replace("### 第 20 条 · ", "### 第 21 条 · ", 1), encoding="utf-8")
        self.assert_fails_with("条目序号应为 1..20 连续")

    # ---- 音系模块 ----

    def test_15_phonology_unit_rules(self):
        for w in ["Angkara", "Sengka", "Senha", "Tulandantu", "Tulasalan", "Owas", "Uremes"]:
            ok, errs, _ = phon.check_word(w)
            self.assertTrue(ok, f"{w} 应合法：{errs}")
        for w in ["Tulandanlan", "Ankara", "Saen", "Ngara", "Kamp"]:
            ok, _, _ = phon.check_word(w)
            self.assertFalse(ok, f"{w} 应非法")
        self.assertEqual(phon.place_suffix_class("Koloma"), "ma")
        self.assertIsNone(phon.place_suffix_class("Kolan"))
        self.assertIsNone(phon.place_suffix_class("Lekan"))
        # Luma 作为纯词法末音节是 ma，但 CON-F-01 月名豁免不在后缀函数层报错（由使用方豁免）
        self.assertEqual(phon.place_suffix_class("Luma"), "ma")

    def test_16_gutted_phonology_module_detected_by_audit(self):
        # 把 phonology.py 篡改为永远放行，audit 内置负例必须抓获
        pp = self.repo / "tools" / "phonology.py"
        src = pp.read_text(encoding="utf-8")
        src = src.replace("def check_word(word: str, zero_onset: bool | None = None):", "def check_word(word: str, zero_onset: bool | None = None):\n    return True, [], ['ka', 'ra']", 1)
        pp.write_text(src, encoding="utf-8")
        self.assert_fails_with("音系")

    # ---- 宪法与锚点 ----

    def test_17_constitution_module_gap_detected(self):
        cp = self.repo / "world" / "constitution" / "世界宪法-1.1.md"
        t = cp.read_text(encoding="utf-8")
        self.assertIn("- **CON-C-04**", t)
        cp.write_text(t.replace("- **CON-C-04**", "- **CON-C-14**", 1), encoding="utf-8")
        self.assert_fails_with("C 模块条文编号不连续")

    def test_18_constitution_j_anchor_removed_detected(self):
        cp = self.repo / "world" / "constitution" / "世界宪法-1.1.md"
        t = cp.read_text(encoding="utf-8")
        lines = [l for l in t.splitlines() if not l.startswith("| CON-J-15 |")]
        cp.write_text("\n".join(lines) + "\n", encoding="utf-8")
        self.assert_fails_with("锚点表不完整")

    def test_19_con_j_canon_coverage_loss_detected(self):
        # 删去全部正文中对 CON-J-08 的引用，模拟锚点失去 canon 覆盖
        count_removed = 0
        for p in (self.repo / "world" / "canon").glob("*.md"):
            t = p.read_text(encoding="utf-8")
            lines = t.splitlines()
            idx = [i for i, l in enumerate(lines) if l.strip() == "---"]
            body = "\n".join(lines[idx[0] + 1: idx[-1]])
            if "CON-J-08" in body:
                body = body.replace("CON-J-08", "补界旧章")
                lines[idx[0] + 1: idx[-1]] = body.splitlines()
                p.write_text("\n".join(lines) + "\n", encoding="utf-8")
                count_removed += 1
        self.assertGreater(count_removed, 0)
        self.assert_fails_with("CON-J-08")

    def test_20_constitution_core_value_tamper(self):
        cp = self.repo / "world" / "constitution" / "世界宪法-1.1.md"
        t = cp.read_text(encoding="utf-8")
        cp.write_text(t.replace("**31.1 日**", "**31.0 日**", 1), encoding="utf-8")
        self.assert_fails_with("宪法关键锚点字面缺失")

    # ---- 空间几何与算术回归 ----

    def test_21_r14_coordinate_tamper(self):
        jp = self.repo / "world" / "geo" / "senha_survey.json"
        d = json.loads(jp.read_text(encoding="utf-8"))
        d["stone_14_dispute"]["legal_backfill_pos_R14"] = [96.0, 10.2]
        jp.write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding="utf-8")
        self.assert_fails_with("R14")

    def test_22_region_polygon_overlap_detected(self):
        jp = self.repo / "world" / "geo" / "lekan_regions.json"
        d = json.loads(jp.read_text(encoding="utf-8"))
        for r in d["regions"]:
            if r["name"] == "森哈大区":
                # 把北界上 (164, 28) 顶点拉进科拉德腹地 (40, 30)，造成跨区域穿插重叠
                r["boundary"] = [[40.0, 30.0] if p == [164.0, 28.0] else p for p in r["boundary"]]
        jp.write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding="utf-8")
        self.assert_fails_with("重叠")

    def test_23_canal_surface_width_regression(self):
        jp = self.repo / "world" / "geo" / "senha_survey.json"
        d = json.loads(jp.read_text(encoding="utf-8"))
        d["fenshui_canal"]["water_surface_width_m"] = 6.0
        jp.write_text(json.dumps(d, ensure_ascii=False, indent=2), encoding="utf-8")
        self.assert_fails_with("水面宽小于渠底宽")

    def test_24_iron_output_without_recovery_rate_caught(self):
        self.edit_canon("TEC-P1-002", lambda t: replace_in_body(t, "1,382,400", "1,843,200", count=10))
        self.assert_fails_with("1,382,400")

    def test_25_leap_cycle_anchor_tamper_in_canon(self):
        # 在宪法内把关键周期 10,885 改掉也会被宪法锚点字面核验抓住
        cp = self.repo / "world" / "constitution" / "世界宪法-1.1.md"
        t = cp.read_text(encoding="utf-8")
        cp.write_text(t.replace("**10,885 日**", "**10,800 日**", 1), encoding="utf-8")
        self.assert_fails_with("10,885")

    def test_26_report_stale_after_entry_length_change(self):
        # 改变某条正文篇幅后先用 sync_index 同步索引/README，只留终审报告未更新：
        # 此时错误应仅剩终审报告不同步一项，证明报告同步检查独立生效。
        self.edit_canon("FOL-P1-001", lambda t: replace_in_body(t, "【张力】", "补记采风余闻一段以增字数。\n\n【张力】", 1))
        r = subprocess.run([sys.executable, str(self.repo / "tools" / "sync_index.py")], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        errors = audit_mod.run_audit(self.repo)
        self.assertTrue(errors, "索引已同步但报告未同步时，audit 不应判 PASS")
        self.assertTrue(all("终审报告" in e for e in errors), f"不应有其他错误：{errors}")

    def test_27_archive_eol_normalization_and_tamper(self):
        # 模拟 Windows core.autocrlf=true 检出：存档在磁盘上为 CRLF 时仍应 PASS
        ap = self.repo / "world" / "archive" / "v1.0" / "世界宪法-1.0-锚点汇编.md"
        raw = ap.read_bytes().replace(b"\r\n", b"\n")
        ap.write_bytes(raw.replace(b"\n", b"\r\n"))
        self.assertEqual(audit_mod.run_audit(self.repo), [], "CRLF 换行不应触发存档哈希误报")
        # 真正改动一个非换行字符则必须被哈希锁拦截
        ap.write_bytes(raw.replace("宪法".encode("utf-8"), "宪章".encode("utf-8"), 1))
        self.assert_fails_with("存档")


if __name__ == "__main__":
    unittest.main()
