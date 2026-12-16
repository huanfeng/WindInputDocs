"""sync_release_notes.py 的 beta 子对象单测（契约同主仓 merge_update_manifest.py）。
运行：python3 -m unittest discover -s scripts/tests -p 'test_*.py'
"""
import contextlib
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
import sync_release_notes as s  # noqa: E402

SCRIPT = HERE.parent / "sync_release_notes.py"
SHA = "c" * 64
STABLE_V = "0.135.0"
BETA_V = "0.136.0-beta.2"


def _asset(name, sha=SHA, size=1000):
    return {"name": name, "size": size, "digest": f"sha256:{sha}"}


def _release(version, *, win=True, arm=True, mac=True, linux=True, rpm=True, store=False, prerelease=None):
    names = []
    if win:
        names.append(s.setup_name(version))
    if win and arm:
        names.append(s.setup_arm64_name(version))
    if mac:
        names.append(s.pkg_name(version))
    if linux:
        names += [s.deb_name(version, a) for a in s.LINUX_ARCHES]
        if rpm:
            names += [s.rpm_name(version, a) for a in s.RPM_ARCHES]
        if store:
            names += [s.store_deb_name(version, a) for a in s.LINUX_ARCHES]
    return {
        "tag_name": "v" + version,
        "prerelease": "-" in version if prerelease is None else prerelease,
        "published_at": "2026-12-03T00:00:00Z",
        "body": "",
        "assets": [_asset(n) for n in names],
    }


class _Base(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp, ignore_errors=True)
        self.saved = {k: getattr(s, k) for k in
                      ("DATA_DIR", "RELEASES_JSON", "RELEASES_BETA_JSON",
                       "LATEST_JSON", "LATEST_MAC_JSON", "LATEST_LINUX_JSON")}
        self.addCleanup(lambda: [setattr(s, k, v) for k, v in self.saved.items()])
        s.DATA_DIR = str(self.tmp)
        s.RELEASES_JSON = str(self.tmp / "releases.json")
        s.RELEASES_BETA_JSON = str(self.tmp / "releases-beta.json")
        s.LATEST_JSON = str(self.tmp / "latest.json")
        s.LATEST_MAC_JSON = str(self.tmp / "latest-mac.json")
        s.LATEST_LINUX_JSON = str(self.tmp / "latest-linux.json")
        (self.tmp / "releases.json").write_text(
            json.dumps([{"version": STABLE_V, "date": "2026-12-01", "notes": ["x"]}], ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8")
        stable = _release(STABLE_V)
        with contextlib.redirect_stdout(io.StringIO()):
            s.write_latest(stable, STABLE_V, s.LATEST_JSON, s.setup_name(STABLE_V), "exeUrl")
            s.write_latest(stable, STABLE_V, s.LATEST_MAC_JSON, s.pkg_name(STABLE_V), "pkgUrl")
            s.write_latest_linux(stable, STABLE_V)
        # 被测函数的日志也静音，保持测试输出干净
        out, err = io.StringIO(), io.StringIO()
        so, se = contextlib.redirect_stdout(out), contextlib.redirect_stderr(err)
        so.__enter__(), se.__enter__()
        self.addCleanup(lambda: (se.__exit__(None, None, None), so.__exit__(None, None, None)))
        self.stable_snapshot = self.files()

    def files(self):
        return {p.name: p.read_bytes() for p in self.tmp.glob("*.json")}

    def load(self, name):
        return json.loads((self.tmp / name).read_text(encoding="utf-8"))


class SyncBetaTest(_Base):
    def test_beta_written_to_all_platforms_top_level_untouched(self):
        s.sync_beta(_release(BETA_V), BETA_V)
        for name in ("latest.json", "latest-mac.json", "latest-linux.json"):
            d = self.load(name)
            self.assertEqual(d["beta"]["version"], BETA_V, name)
            self.assertEqual(d["beta"]["tag"], "v" + BETA_V)
            self.assertNotIn("channel", d["beta"])
            old = json.loads(self.stable_snapshot[name])
            self.assertEqual({k: v for k, v in d.items() if k != "beta"}, old, name)
        win = self.load("latest.json")["beta"]
        self.assertEqual(win["exeUrl"], f"{s.DL_BASE}/WindInput-Setup-{BETA_V}.exe")
        self.assertIn("arm64", win["exes"])
        self.assertIn("pkgUrl", self.load("latest-mac.json")["beta"])
        lin = self.load("latest-linux.json")["beta"]
        self.assertEqual(set(lin["debs"]), {"amd64", "arm64"})
        self.assertEqual(set(lin["rpms"]), {"x86_64", "aarch64"})

    def test_prerelease_does_not_touch_releases_json(self):
        before = (self.tmp / "releases.json").read_bytes()
        s.sync_beta(_release(BETA_V), BETA_V)
        self.assertEqual((self.tmp / "releases.json").read_bytes(), before)

    def test_beta_skipped_when_package_missing(self):
        s.sync_beta(_release(BETA_V, mac=False, linux=False), BETA_V)
        self.assertIn("beta", self.load("latest.json"))
        self.assertEqual(self.files()["latest-mac.json"], self.stable_snapshot["latest-mac.json"])
        self.assertEqual(self.files()["latest-linux.json"], self.stable_snapshot["latest-linux.json"])

    def test_beta_skipped_when_only_one_deb_arch(self):
        rel = _release(BETA_V, win=False, mac=False)
        rel["assets"] = [a for a in rel["assets"] if "arm64.deb" not in a["name"]]
        s.sync_beta(rel, BETA_V)
        self.assertEqual(self.files()["latest-linux.json"], self.stable_snapshot["latest-linux.json"])

    def test_beta_skipped_without_stable_manifest(self):
        os.remove(s.LATEST_MAC_JSON)
        s.sync_beta(_release(BETA_V), BETA_V)
        self.assertFalse(Path(s.LATEST_MAC_JSON).exists())
        self.assertIn("beta", self.load("latest.json"))

    def test_beta_skipped_when_digest_missing(self):
        rel = _release(BETA_V)
        for a in rel["assets"]:
            if a["name"] == s.pkg_name(BETA_V):
                a["digest"] = ""
        s.sync_beta(rel, BETA_V)
        self.assertEqual(self.files()["latest-mac.json"], self.stable_snapshot["latest-mac.json"])

    def test_beta_not_written_if_not_greater_than_stable(self):
        for v in ("0.135.0-beta.1", "0.134.0-beta.5"):
            s.sync_beta(_release(v), v)
        self.assertEqual(self.files(), self.stable_snapshot)

    def test_non_prerelease_version_rejected(self):
        s.sync_beta(_release("0.136.0"), "0.136.0")
        self.assertEqual(self.files(), self.stable_snapshot)

    def test_beta_overwrites_previous_beta(self):
        s.sync_beta(_release("0.136.0-beta.2"), "0.136.0-beta.2")
        s.sync_beta(_release("0.136.0-beta.10"), "0.136.0-beta.10")
        self.assertEqual(self.load("latest.json")["beta"]["version"], "0.136.0-beta.10")
        s.sync_beta(_release("0.136.0-beta.3"), "0.136.0-beta.3")
        self.assertEqual(self.load("latest.json")["beta"]["version"], "0.136.0-beta.3")

    def test_idempotent_no_rewrite(self):
        s.sync_beta(_release(BETA_V), BETA_V)
        snap = self.files()
        mtimes = {p.name: p.stat().st_mtime_ns for p in self.tmp.glob("*.json")}
        s.sync_beta(_release(BETA_V), BETA_V)
        self.assertEqual(self.files(), snap)
        self.assertEqual({p.name: p.stat().st_mtime_ns for p in self.tmp.glob("*.json")}, mtimes)

    def test_semver_numeric_prerelease(self):
        self.assertGreater(s.semver_key("0.136.0-beta.10"), s.semver_key("0.136.0-beta.2"))
        self.assertGreater(s.semver_key("0.136.0"), s.semver_key("0.136.0-beta.9"))
        self.assertGreater(s.semver_key("0.136.0-beta.2"), s.semver_key("0.135.9"))
        self.assertEqual(s.semver_key("0.136.0+build5"), s.semver_key("0.136.0"))
        self.assertTrue(s.is_prerelease("0.136.0-beta.2"))
        self.assertFalse(s.is_prerelease("0.136.0"))

    def test_build_beta_entry_has_no_channel(self):
        e = s.build_beta_entry(_release(BETA_V), BETA_V, s.setup_name(BETA_V), "exeUrl")
        self.assertNotIn("channel", e)
        self.assertIsNone(s.build_beta_entry(_release(BETA_V, win=False), BETA_V, s.setup_name(BETA_V), "exeUrl"))


class StoreDebsTest(unittest.TestCase):
    """商店包（storeDebs）只在两个架构都在时才写；缺任一个整组不写，不影响 debs。"""

    def test_store_debs_written_when_both_arches_present(self):
        lin = s.build_latest_linux(_release("0.137.0", store=True), "0.137.0")
        self.assertEqual(set(lin["storeDebs"]), {"amd64", "arm64"})
        self.assertTrue(lin["storeDebs"]["arm64"]["url"].endswith("WindInput-0.137.0-linux-store-arm64.deb"))
        self.assertEqual(set(lin["debs"]), {"amd64", "arm64"})

    def test_store_debs_absent_without_store_assets(self):
        lin = s.build_latest_linux(_release("0.137.0"), "0.137.0")
        self.assertNotIn("storeDebs", lin)

    def test_store_debs_dropped_when_one_arch_missing(self):
        rel = _release("0.137.0", store=True)
        rel["assets"] = [a for a in rel["assets"] if a["name"] != s.store_deb_name("0.137.0", "arm64")]
        lin = s.build_latest_linux(rel, "0.137.0")
        self.assertNotIn("storeDebs", lin)
        self.assertIn("debs", lin)


class ReconcileTest(_Base):
    def setUp(self):
        super().setUp()
        s.sync_beta(_release(BETA_V), BETA_V)

    def _all(self):
        return [self.load(n) for n in ("latest.json", "latest-mac.json", "latest-linux.json")]

    def test_keeps_beta_when_newer_hotfix(self):
        s.reconcile_beta("0.135.1")
        for d in self._all():
            self.assertIn("beta", d)

    def test_removes_beta_on_promotion(self):
        s.reconcile_beta("0.136.0")
        for d in self._all():
            self.assertNotIn("beta", d)

    def test_removes_beta_on_higher_stable(self):
        s.reconcile_beta("0.136.1")
        for d in self._all():
            self.assertNotIn("beta", d)

    def test_sync_latest_reconciles_after_stable_release(self):
        # 正式版 0.135.1：新 beta 保留，顶层升级
        (self.tmp / "releases.json").write_text(
            json.dumps([{"version": "0.135.1", "notes": []}, {"version": STABLE_V, "notes": []}]), encoding="utf-8")
        s.sync_latest(_release("0.135.1"), "0.135.1")
        d = self.load("latest.json")
        self.assertEqual(d["version"], "0.135.1")
        self.assertEqual(d["beta"]["version"], BETA_V)

    def test_sync_latest_promotion_clears_beta(self):
        (self.tmp / "releases.json").write_text(
            json.dumps([{"version": "0.136.0", "notes": []}, {"version": STABLE_V, "notes": []}]), encoding="utf-8")
        s.sync_latest(_release("0.136.0"), "0.136.0")
        for d in self._all():
            self.assertEqual(d["version"], "0.136.0")
            self.assertNotIn("beta", d)


class WithdrawTest(_Base):
    def setUp(self):
        super().setUp()
        s.sync_beta(_release(BETA_V), BETA_V)

    def test_withdraw_matching_tag_clears_beta_only(self):
        before = (self.tmp / "releases.json").read_bytes()
        s.withdraw_beta("v" + BETA_V)
        self.assertEqual(self.files(), {**self.stable_snapshot})
        self.assertEqual((self.tmp / "releases.json").read_bytes(), before)

    def test_withdraw_other_tag_is_noop(self):
        snap = self.files()
        s.withdraw_beta("v0.136.0-beta.1")
        self.assertEqual(self.files(), snap)

    def test_withdraw_only_matching_platform(self):
        d = self.load("latest-mac.json")
        d["beta"].update(version="0.136.0-beta.1", tag="v0.136.0-beta.1")
        (self.tmp / "latest-mac.json").write_text(json.dumps(d), encoding="utf-8")
        s.withdraw_beta("v" + BETA_V)
        self.assertIn("beta", self.load("latest-mac.json"))
        self.assertNotIn("beta", self.load("latest.json"))

    def test_withdraw_tag_without_v_prefix(self):
        s.withdraw_beta(BETA_V)
        self.assertEqual(self.files(), {**self.stable_snapshot})

    def test_withdraw_matches_stored_tag_without_v(self):
        d = self.load("latest.json")
        d["beta"]["tag"] = BETA_V
        (self.tmp / "latest.json").write_text(json.dumps(d), encoding="utf-8")
        s.withdraw_beta("v" + BETA_V)
        self.assertNotIn("beta", self.load("latest.json"))

    def test_withdraw_matches_on_version_when_tag_missing(self):
        d = self.load("latest.json")
        del d["beta"]["tag"]
        (self.tmp / "latest.json").write_text(json.dumps(d), encoding="utf-8")
        s.withdraw_beta("v" + BETA_V)
        self.assertNotIn("beta", self.load("latest.json"))

    def test_withdraw_mismatch_without_v_is_noop(self):
        snap = self.files()
        s.withdraw_beta("0.136.0-beta.1")
        self.assertEqual(self.files(), snap)

    def test_withdraw_without_beta_noop(self):
        s.withdraw_beta("v" + BETA_V)
        snap = self.files()
        s.withdraw_beta("v" + BETA_V)
        self.assertEqual(self.files(), snap)


BETA_BODY = """前言
<!-- user-facing:start -->
## ⚠️ 测试版提示

> **这是测试版**
> - **升级前先备份**：先备份
> - 已知问题：暂无

## ✨ 新功能
- 增加 `设备互联`（[文档](https://example.com)）

## 🐛 问题修复
- 修正某问题
<!-- user-facing:end -->
尾巴
"""


def _beta_release(version, body=BETA_BODY):
    rel = _release(version)
    rel["body"] = body
    rel["published_at"] = "2026-12-11T05:58:26Z"
    return rel


class BetaNotesTest(_Base):
    def test_prerelease_writes_beta_notes(self):
        s.upsert_beta_notes(_beta_release(BETA_V), BETA_V)
        entries = self.load("releases-beta.json")
        self.assertEqual(len(entries), 1)
        e = entries[0]
        self.assertEqual(e["version"], BETA_V)
        self.assertEqual(e["date"], "2026-12-11")
        self.assertEqual(e["notes"], [
            "## ⚠️ 测试版提示",
            "这是测试版",
            "升级前先备份：先备份",
            "已知问题：暂无",
            "## ✨ 新功能",
            "增加 设备互联（文档）",
            "## 🐛 问题修复",
            "修正某问题",
        ])

    def test_cli_prerelease_writes_manifest_beta_and_notes(self):
        rel = self.tmp / "rel.json"
        rel.write_text(json.dumps(_beta_release(BETA_V), ensure_ascii=False), encoding="utf-8")
        before = (self.tmp / "releases.json").read_bytes()
        argv = sys.argv
        sys.argv = ["x", str(rel)]
        try:
            s.main()
        finally:
            sys.argv = argv
        self.assertEqual(self.load("latest.json")["beta"]["version"], BETA_V)
        self.assertNotIn("notes", self.load("latest.json")["beta"])
        self.assertEqual(self.load("releases-beta.json")[0]["version"], BETA_V)
        self.assertEqual((self.tmp / "releases.json").read_bytes(), before)

    def test_multiple_betas_sorted_newest_first(self):
        for v in ("0.136.0-beta.2", "0.136.0-beta.10", "0.136.0-beta.3"):
            s.upsert_beta_notes(_beta_release(v), v)
        self.assertEqual([e["version"] for e in self.load("releases-beta.json")],
                         ["0.136.0-beta.10", "0.136.0-beta.3", "0.136.0-beta.2"])

    def test_idempotent(self):
        s.upsert_beta_notes(_beta_release(BETA_V), BETA_V)
        snap = self.files()
        s.upsert_beta_notes(_beta_release(BETA_V), BETA_V)
        self.assertEqual(self.files(), snap)

    def test_empty_notes_do_not_overwrite(self):
        s.upsert_beta_notes(_beta_release(BETA_V), BETA_V)
        s.upsert_beta_notes(_beta_release(BETA_V, body=""), BETA_V)
        self.assertTrue(self.load("releases-beta.json")[0]["notes"])

    def test_not_newer_than_stable_is_skipped(self):
        s.upsert_beta_notes(_beta_release("0.135.0-beta.1"), "0.135.0-beta.1")
        self.assertFalse((self.tmp / "releases-beta.json").exists())

    def test_stable_release_prunes_promoted_betas(self):
        for v in ("0.136.0-beta.2", "0.137.0-beta.1"):
            s.upsert_beta_notes(_beta_release(v), v)
        (self.tmp / "releases.json").write_text(
            json.dumps([{"version": "0.136.0", "notes": []}, {"version": STABLE_V, "notes": []}]),
            encoding="utf-8")
        s.prune_beta_notes()
        self.assertEqual([e["version"] for e in self.load("releases-beta.json")], ["0.137.0-beta.1"])

    def test_cli_stable_release_prunes(self):
        s.upsert_beta_notes(_beta_release(BETA_V), BETA_V)
        rel = self.tmp / "rel.json"
        stable = _release("0.136.0")
        stable["body"] = "<!-- user-facing:start -->\n- 正式版\n<!-- user-facing:end -->"
        rel.write_text(json.dumps(stable, ensure_ascii=False), encoding="utf-8")
        argv = sys.argv
        sys.argv = ["x", str(rel)]
        try:
            s.main()
        finally:
            sys.argv = argv
        self.assertEqual(self.load("releases-beta.json"), [])
        self.assertEqual(self.load("releases.json")[0]["version"], "0.136.0")

    def test_withdraw_removes_beta_notes(self):
        for v in ("0.136.0-beta.1", BETA_V):
            s.upsert_beta_notes(_beta_release(v), v)
        s.withdraw_beta("v" + BETA_V)
        self.assertEqual([e["version"] for e in self.load("releases-beta.json")], ["0.136.0-beta.1"])

    def test_withdraw_without_notes_file_is_noop(self):
        s.withdraw_beta("v" + BETA_V)
        self.assertFalse((self.tmp / "releases-beta.json").exists())


class ToNotesTest(unittest.TestCase):
    def test_quote_and_list_markers_stripped_together(self):
        self.assertEqual(s.to_notes("> - **a**\n- > b\n> c\n- d"), ["a", "b", "c", "d"])

    def test_bold_at_line_start_kept(self):
        self.assertEqual(s.to_notes("**粗体**开头"), ["粗体开头"])


class CliTest(unittest.TestCase):
    def test_withdraw_cli_does_not_need_release_file(self):
        env = {**os.environ, "PYTHONIOENCODING": "utf-8"}
        r = subprocess.run([sys.executable, str(SCRIPT), "--withdraw-beta", "v9.9.9-beta.1"],
                           capture_output=True, text=True, encoding="utf-8", env=env)
        self.assertEqual(r.returncode, 0, r.stderr)


if __name__ == "__main__":
    unittest.main()
