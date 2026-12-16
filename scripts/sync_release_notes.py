#!/usr/bin/env python3
"""从 GitHub Release body 提取用户向更新说明，写入 data/releases.json。

用法：
    python3 scripts/sync_release_notes.py <release.json>
    python3 scripts/sync_release_notes.py --withdraw-beta <tag>

--withdraw-beta：测试版撤回时调用，不读 Release（它的包可能已删、Release 可能已不可取），
只把 beta 正是 <tag> 的 data/latest*.json 里的 `beta` 清掉（有无开头的 v 都认），
data/releases-beta.json 里同版本的更新说明一并删掉。

<release.json> 是 `gh api repos/huanfeng/WindInput/releases/...` 的原始输出。

约定：
- 预发布（版本号带 `-`）只写三份 data/latest*.json 的 `beta` 子对象与 data/releases-beta.json
  （测试版更新说明），不碰 releases.json、顶层字段与安卓数据；正式版发布时按
  「beta.version <= 正式版」清掉已转正的 beta 与它们的更新说明。
- Release body 中用 `<!-- user-facing:start -->` / `<!-- user-facing:end -->`
  包裹面向用户的更新说明（主仓侧的既有约定，本脚本不改变它）。
- 标记块是 Markdown。站点的 notes 是字符串数组：标题行保留 `#` 前缀（前端渲染成
  小节标题），列表项转为纯文本条目。嵌套层级被拍平，行内标记（粗体/代码/链接）被剥掉。
  Release notes 写成「## 小节 + 单层列表」时无损。
- 同版本重复同步会覆盖原条目，不会重复插入（幂等）。
- 没有标记块时仍写入版本条目，只是 notes 为空——下载页的直链只依赖版本号，
  不应被更新说明的有无卡住。但空 notes 不会覆盖已有的非空内容。
"""

import json
import os
import re
import sys
from datetime import datetime

DATA_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "data",
)
RELEASES_JSON = os.path.join(DATA_DIR, "releases.json")

# 在线更新元信息。构建期原样拷进 out/latest.json，对外仍以
# dl.windinput.com/latest.json 提供（见 scripts/gen-dist-files.mjs）。
#
# 从前这个文件由主仓 CI 推到 R2。挪到文档站是因为：它只有几百字节，却让 R2
# 变成了在线更新的必经之路——而 R2 在部分区域完全不可达时，用户不是「更新慢」
# 而是「永远收不到新版本」。内容全部来自 GitHub Release JSON（本脚本已有的
# 输入），不需要任何额外网络请求，那就没有理由让它单独占一条存储链路。
LATEST_JSON = os.path.join(DATA_DIR, "latest.json")

# macOS 的那一份。**两平台合不成一个文件**：版本号、大小、sha256 都是每平台各一份，
# 而在野的老 Windows 客户端只认顶层的那组字段，改不动（详见 wind-setting 的
# update::Artifact 注释）。
#
# 缺了它的后果不是 404 而是更坏的形态：文档站对未匹配路径**返回 200 加首页 HTML**
# （静态托管的 SPA 回落），mac 客户端会把 47KB 的 HTML 当 JSON 解析。
LATEST_MAC_JSON = os.path.join(DATA_DIR, "latest-mac.json")

# Linux 的那一份，结构与主仓 release-published.yml 推到 R2 的 latest-linux.json 一致：
# 两个架构各一个 .deb，放在 `debs` 下按架构给出（键名与 exeUrl / pkgUrl 都不同，串档会在
# 客户端解析阶段被拒）。下载页据此决定要不要给出 Linux 入口；两个架构缺一个就不写。
LATEST_LINUX_JSON = os.path.join(DATA_DIR, "latest-linux.json")

# 测试版的更新说明（新到旧），更新日志页据此列出测试版条目。只收比最新正式版新的测试版，
# 转正或撤回即删。不并进 latest.json 的 beta：那份清单原样发给全体客户端检查更新，
# 塞几十行说明只会让每次检查多下载一截；一个周期里也可能连发几个测试版，列表更合适。
RELEASES_BETA_JSON = os.path.join(DATA_DIR, "releases-beta.json")
LINUX_ARCHES = ("amd64", "arm64")
# rpm（试验性）按 rpm 自己的架构名给出，放在 `rpms` 下。不是硬依赖：缺了不写这个键，
# deb 照常发；已有的 `rpms` 也会随这次组装一并刷新（见 build_latest_linux）。
RPM_ARCHES = ("x86_64", "aarch64")

# 对外的下载域名。安装包仍在 R2（经 EdgeOne 前置），latest.json 与发布说明
# 改由文档站产出，但**对外 URL 一律保持不变**——老版本客户端里这些地址是
# 硬编码的，换域名等于把存量用户的在线更新一次性切断。
DL_BASE = "https://dl.windinput.com"

USER_START = "<!-- user-facing:start -->"
USER_END = "<!-- user-facing:end -->"

# 标记行前允许有缩进或列表符号：v0.118.0 的 Release body 把结束标记写成了
# `- <!-- user-facing:end -->`（编辑时并进了上一条列表项），严格匹配整段落空，
# 最终只同步到版本号。标记是 HTML 注释，前面挂什么都不改变它的语义。
_LEAD = r"[ \t]*(?:[-*+]\s+)?"
MARKER_BLOCK_RE = re.compile(
    rf"{re.escape(USER_START)}[ \t]*\n(.*?)\n{_LEAD}{re.escape(USER_END)}",
    re.DOTALL,
)


def main():
    if len(sys.argv) == 3 and sys.argv[1] == "--withdraw-beta":
        withdraw_beta(sys.argv[2])
        return
    if len(sys.argv) < 2:
        print(
            f"Usage: {sys.argv[0]} <release.json> | --withdraw-beta <tag>",
            file=sys.stderr,
        )
        sys.exit(1)

    with open(sys.argv[1], encoding="utf-8") as f:
        release = json.load(f)

    version = release.get("tag_name", "").lstrip("v")
    if not version:
        print("ERROR: release 缺少 tag_name", file=sys.stderr)
        sys.exit(1)

    # 预发布（beta / rc 等）只写 latest*.json 的 beta 子对象：安装包在 dl.windinput.com，
    # 但 releases.json（更新记录、版本徽章、下载直链）只认正式版，不能写进去。
    # 判据与主仓各关卡一致：版本号带 `-` 即预发布。
    if is_prerelease(version):
        sync_beta(release, version)
        upsert_beta_notes(release, version)
        return

    date = release_date(release)

    # 更新说明可能缺失（Release 未填标记块，或占位文本未替换），此时仍要写入版本
    # 条目：下载页的直链只依赖 version，不该被"更新日志写没写"卡住。
    body = release.get("body") or ""
    section = extract_user_section(body)
    notes = to_notes(section) if section else []
    if not notes:
        print(f"v{version} 没有可用的用户向更新说明，只写版本号。")
        if marker_block_broken(body):
            report_malformed(version)

    entry = {"version": version}
    if date:
        entry["date"] = date
    entry["notes"] = notes

    changed, written = upsert(entry)
    print(f"{'已更新' if changed else '无变化'}：v{version}（{len(written['notes'])} 条）")

    sync_latest(release, version)
    prune_beta_notes()


def sync_latest(release: dict, version: str) -> None:
    """把最新版的在线更新元信息写进 data/latest.json 与 data/latest-mac.json。

    只在同步的**确实是最新版**时才写：workflow_dispatch 可以指定任意 tag 补同步
    某个旧版本的更新说明，那种情况下改 latest.json 会把全体用户的在线更新指回旧版。
    判据取 upsert 之后的 releases.json 首项——排序规则（正式版压过同号预发布版）
    只实现在 version_key 一处，这里复用它而不是另写一遍比较。
    """
    with open(RELEASES_JSON, encoding="utf-8") as f:
        newest = json.load(f)[0].get("version")
    if version != newest:
        print(f"v{version} 不是最新版（当前 v{newest}），跳过 latest.json。")
        return

    # 两平台各写各的文件、各用各的 URL 键。一方缺包不影响另一方 —— macOS 与
    # Windows 是两条独立构建流水线，一边慢一步不该拖住另一边发版。
    for path, asset_name, url_key in (
        (LATEST_JSON, setup_name(version), "exeUrl"),
        (LATEST_MAC_JSON, pkg_name(version), "pkgUrl"),
    ):
        write_latest(release, version, path, asset_name, url_key)
    write_latest_linux(release, version)
    reconcile_beta(version)


def release_date(release: dict) -> str | None:
    raw = release.get("published_at", "")
    if not raw:
        return None
    return datetime.fromisoformat(raw.replace("Z", "+00:00")).strftime("%Y-%m-%d")


def _newest_stable() -> str | None:
    if not os.path.exists(RELEASES_JSON):
        return None
    releases = _read_json(RELEASES_JSON)
    return releases[0].get("version") if releases else None


def _write_beta_notes(entries: list) -> None:
    entries.sort(key=lambda e: semver_key(e.get("version", "0")), reverse=True)
    _write_json(RELEASES_BETA_JSON, entries)


def upsert_beta_notes(release: dict, version: str) -> None:
    """测试版的更新说明写进 data/releases-beta.json，解析方式同正式版。

    不比最新正式版新的测试版不收（已转正的旧 tag 被补同步时会走到这里）。
    空说明不覆盖已有的非空说明，同 upsert 的取舍。
    """
    stable = _newest_stable()
    if stable and semver_key(version) <= semver_key(stable):
        print(f"v{version} 不比正式版 v{stable} 新，不写测试版更新说明。")
        return
    body = release.get("body") or ""
    section = extract_user_section(body)
    notes = to_notes(section) if section else []
    if not notes and marker_block_broken(body):
        report_malformed(version)

    entry = {"version": version}
    date = release_date(release)
    if date:
        entry["date"] = date
    entry["notes"] = notes

    entries = _read_json(RELEASES_BETA_JSON) if os.path.exists(RELEASES_BETA_JSON) else []
    existing = next((e for e in entries if e.get("version") == version), None)
    if existing and not notes and existing.get("notes"):
        entry["notes"] = existing["notes"]
    if existing == entry:
        print(f"{os.path.basename(RELEASES_BETA_JSON)} 无变化。")
        return
    entries = [e for e in entries if e.get("version") != version] + [entry]
    _write_beta_notes(entries)
    print(f"已更新测试版更新说明：v{version}（{len(entry['notes'])} 条）")


def prune_beta_notes() -> None:
    """正式版发布后：删掉不比最新正式版新的测试版说明（已转正，或是更早周期的残留）。"""
    stable = _newest_stable()
    if not stable or not os.path.exists(RELEASES_BETA_JSON):
        return
    entries = _read_json(RELEASES_BETA_JSON)
    kept = []
    for e in entries:
        try:
            if semver_key(e.get("version", "")) > semver_key(stable):
                kept.append(e)
        except (ValueError, AttributeError):
            pass  # 解析不了的条目留着只会排错位置
    if len(kept) != len(entries):
        _write_beta_notes(kept)
        print(f"已清除 {len(entries) - len(kept)} 条已转正的测试版更新说明（v{stable} 已发布）。")


def semver_key(v: str) -> tuple:
    """semver 排序键（与主仓 merge_update_manifest.semver_key 同语义）。

    预发布段按 `.` 分，纯数字段按数值比；正式版大于同号预发布；`+build` 忽略。
    不复用 version_key：那个只保证「正式版排在同号预发布前」，beta.10 与 beta.2 会比错。
    """
    core, _, pre = v.split("+", 1)[0].partition("-")
    nums = tuple(int(x) for x in core.split("."))
    if not pre:
        return (nums, (1,))
    ids = tuple((0, int(x), "") if x.isdigit() else (1, 0, x) for x in pre.split("."))
    return (nums, (0, ids))


def is_prerelease(v: str) -> bool:
    return "-" in v.split("+", 1)[0]


def _read_json(path: str):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def _write_json(path: str, data: dict) -> None:
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def _carry_beta(path: str, latest: dict) -> None:
    """正式版整份重写清单时，沿用旧清单里的 beta（是否已转正由 reconcile_beta 判）。"""
    if os.path.exists(path):
        beta = _read_json(path).get("beta")
        if isinstance(beta, dict):
            latest["beta"] = beta


def _beta_valid(entry: dict) -> bool:
    """包字段的最低校验：宁可不写 beta，也不写出校验值为空的条目。"""
    sha_ok = lambda v: isinstance(v, str) and re.fullmatch(r"[0-9a-f]{64}", v)  # noqa: E731
    size_ok = lambda v: isinstance(v, int) and not isinstance(v, bool) and v > 0  # noqa: E731
    if "exeUrl" in entry or "pkgUrl" in entry:
        if not (sha_ok(entry.get("sha256")) and size_ok(entry.get("size"))):
            return False
    for key in ("exes", "debs", "rpms", "storeDebs"):
        for e in entry.get(key, {}).values():
            if not (sha_ok(e.get("sha256")) and size_ok(e.get("size"))):
                return False
    return True


def build_beta_entry(
    release: dict, version: str, asset_name: str, url_key: str
) -> dict | None:
    """同 build_latest，但不带 `channel`（beta 子对象不需要）。缺包返回 None。"""
    entry = build_latest(release, version, asset_name, url_key)
    if entry is None:
        return None
    entry.pop("channel", None)
    return entry


def _write_beta(path: str, entry: dict | None, version: str) -> None:
    """把 beta 写进某平台清单顶层之外的 `beta` 键。

    缺包、无正式版底座、校验值不全、版本不合不变量，都只告警并保持原文件：
    beta 不能让清单变成客户端会拒收或下载 404 的形态。顶层字段一律不动。
    """
    name = os.path.basename(path)
    if entry is None or not _beta_valid(entry):
        print(
            f"::warning::v{version} 的 Release 里没有完整可用的 {name} 对应安装包，"
            f"{name} 的 beta 保持不变。",
            file=sys.stderr,
        )
        return
    if not os.path.exists(path):
        print(f"::warning::{name} 不存在（没有正式版底座），跳过该平台 beta。", file=sys.stderr)
        return
    base = _read_json(path)
    if not is_prerelease(version) or semver_key(version) <= semver_key(base.get("version", "0")):
        print(
            f"::warning::beta v{version} 不大于 {name} 的正式版 v{base.get('version')}，不写入。",
            file=sys.stderr,
        )
        return
    if base.get("beta") == entry:
        print(f"{name} 的 beta 无变化。")
        return
    base["beta"] = entry
    _write_json(path, base)
    print(f"已更新 {name} 的 beta → v{version}")


def sync_beta(release: dict, version: str) -> None:
    """预发布：只写三份 latest*.json 的 `beta`，不碰 releases.json / 顶层字段 / 安卓数据。"""
    _write_beta(
        LATEST_JSON,
        build_beta_entry(release, version, setup_name(version), "exeUrl"),
        version,
    )
    _write_beta(
        LATEST_MAC_JSON,
        build_beta_entry(release, version, pkg_name(version), "pkgUrl"),
        version,
    )
    linux = build_latest_linux(release, version)
    if linux is not None:
        linux.pop("channel", None)
    _write_beta(LATEST_LINUX_JSON, linux, version)


def _manifests() -> list[str]:
    return [p for p in (LATEST_JSON, LATEST_MAC_JSON, LATEST_LINUX_JSON) if os.path.exists(p)]


def reconcile_beta(version: str) -> None:
    """正式版 V 发布后：beta.version <= V 的 beta 已转正，删；更新的 beta 保留（热修不清它）。"""
    for path in _manifests():
        data = _read_json(path)
        beta = data.get("beta")
        if not isinstance(beta, dict):
            continue
        try:
            stale = semver_key(beta.get("version", "")) <= semver_key(version)
        except (ValueError, AttributeError):
            stale = True  # 解析不了的 beta 留着只会误导客户端
        if stale:
            del data["beta"]
            _write_json(path, data)
            print(f"已清除 {os.path.basename(path)} 的 beta（v{version} 已发布）。")


def _strip_v(tag):
    return tag[1:] if isinstance(tag, str) and tag.startswith("v") else tag


def withdraw_beta(tag: str) -> None:
    """测试版撤回：清掉 beta 正是 tag 的清单里的 beta，其余原样，没有匹配也不报错。

    两边都去掉开头的 `v` 再比（R2 侧同样按 `${TAG#v}` 比），也认 beta.version。
    """
    want = _strip_v(tag.strip())
    if not want:
        raise SystemExit("--withdraw-beta 缺少 tag")
    for path in _manifests():
        data = _read_json(path)
        beta = data.get("beta")
        if isinstance(beta, dict) and want in (_strip_v(beta.get("tag")), beta.get("version")):
            del data["beta"]
            _write_json(path, data)
            print(f"已撤回 {os.path.basename(path)} 的 beta {tag}。")
    if os.path.exists(RELEASES_BETA_JSON):
        entries = _read_json(RELEASES_BETA_JSON)
        kept = [e for e in entries if e.get("version") != want]
        if len(kept) != len(entries):
            _write_beta_notes(kept)
            print(f"已撤回测试版更新说明 {tag}。")


def deb_name(version: str, arch: str) -> str:
    """Linux 安装包文件名。口径与主仓 linux-build.yml / WindInputSite worker/src/env.ts 一致。"""
    return f"WindInput-{version}-linux-{arch}.deb"


def rpm_name(version: str, arch: str) -> str:
    """rpm 文件名。口径与主仓 linux-build.yml / worker/src/env.ts 一致。"""
    return f"WindInput-{version}-linux-{arch}.rpm"


def store_deb_name(version: str, arch: str) -> str:
    """deepin / UOS 商店包文件名。口径与主仓 linux-build.yml / release-published.yml 一致。"""
    return f"WindInput-{version}-linux-store-{arch}.deb"


def _pkg_entry(asset: dict, name: str) -> dict:
    digest = asset.get("digest") or ""
    return {
        "url": f"{DL_BASE}/{name}",
        "sha256": digest.split(":", 1)[1] if digest.startswith("sha256:") else "",
        "size": asset.get("size", 0),
    }


def build_latest_linux(release: dict, version: str) -> dict | None:
    """组装 Linux 元数据；两个架构的 .deb 缺任何一个都返回 None（只来一个等于没发）。"""
    assets = {a.get("name"): a for a in release.get("assets", [])}
    debs = {}
    for arch in LINUX_ARCHES:
        name = deb_name(version, arch)
        asset = assets.get(name)
        if asset is None:
            return None
        debs[arch] = _pkg_entry(asset, name)
    # rpm 两个架构都在才给 rpms，缺一个整组不写（同 deb 的取舍）。
    rpms = {}
    for arch in RPM_ARCHES:
        name = rpm_name(version, arch)
        asset = assets.get(name)
        if asset is None:
            rpms = {}
            break
        rpms[arch] = _pkg_entry(asset, name)
    # 商店包（只有正式版才有）两个架构都在才给 storeDebs，缺一个整组不写；商店版设置程序只取它。
    store_debs = {}
    for arch in LINUX_ARCHES:
        name = store_deb_name(version, arch)
        asset = assets.get(name)
        if asset is None:
            store_debs = {}
            break
        store_debs[arch] = _pkg_entry(asset, name)
    latest = {
        "version": version,
        "tag": release.get("tag_name") or f"v{version}",
        "channel": channel_of(version),
        "debs": debs,
    }
    if rpms:
        latest["rpms"] = rpms
    if store_debs:
        latest["storeDebs"] = store_debs
    latest["releaseNotesUrl"] = f"{DL_BASE}/WindInput-{version}-Release.md"
    latest["publishedAt"] = release.get("published_at", "")
    return latest


def write_latest_linux(release: dict, version: str) -> None:
    """写 data/latest-linux.json；缺包时保留旧文件（同 write_latest 的取舍）。"""
    name = os.path.basename(LATEST_LINUX_JSON)
    latest = build_latest_linux(release, version)
    if latest is None:
        print(
            f"::warning::v{version} 的 Release 里没有完整的 Linux 安装包（amd64 + arm64），"
            f"{name} 保持不变。",
            file=sys.stderr,
        )
        return
    _carry_beta(LATEST_LINUX_JSON, latest)
    if os.path.exists(LATEST_LINUX_JSON):
        with open(LATEST_LINUX_JSON, encoding="utf-8") as f:
            if json.load(f) == latest:
                print(f"{name} 无变化。")
                return
    with open(LATEST_LINUX_JSON, "w", encoding="utf-8", newline="\n") as f:
        json.dump(latest, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"已更新 {name} → v{version}")


def write_latest(
    release: dict, version: str, path: str, asset_name: str, url_key: str
) -> None:
    """组装并写入单个平台的元数据文件。内容无变化时不落盘（避免无意义的 diff）。"""
    name = os.path.basename(path)

    latest = build_latest(release, version, asset_name, url_key)
    if latest is None:
        # 安装包还没传完就触发了 dispatch 时会走到这里。保留旧文件：指向上一个
        # 可用版本，远好过写出一个下载地址 404 的新文件。
        print(
            f"::warning::v{version} 的 Release 里找不到 {asset_name}，"
            f"{name} 保持不变。安装包上传完成后重跑本工作流即可。",
            file=sys.stderr,
        )
        return

    _carry_beta(path, latest)
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            if json.load(f) == latest:
                print(f"{name} 无变化。")
                return

    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(latest, f, ensure_ascii=False, indent=2)
        f.write("\n")
    print(f"已更新 {name} → v{version}")


def setup_name(version: str) -> str:
    """Windows 安装包文件名。口径与 WindInputSite 仓 worker/src/env.ts 的 ARTIFACTS 一致。"""
    return f"WindInput-Setup-{version}.exe"


def setup_arm64_name(version: str) -> str:
    """Windows ARM64 安装包文件名。口径与主仓 dev.ps1 / worker/src/env.ts 一致。"""
    return f"WindInput-Setup-{version}-arm64.exe"


def pkg_name(version: str) -> str:
    """macOS 安装包文件名。口径取自线上 latest-mac.json 的实际 pkgUrl。"""
    return f"WindInput-{version}-macOS.pkg"


def build_latest(
    release: dict, version: str, asset_name: str, url_key: str
) -> dict | None:
    """从 Release 的 assets 组装某一平台的元数据；找不到对应安装包时返回 None。

    **字段与线上现有的 latest.json 逐字段对齐，一个都不能少、不能改名**——
    存量客户端按这个结构解析，多写无妨，少写或改名就是解析失败。

    `url_key` 是下载地址的键名：Windows 用 `exeUrl`，macOS 用 `pkgUrl`。两平台
    **故意不共用一个键**——共用的话，「mac 客户端读到了 Windows 的元数据」这类
    串档会静默通过，用户最后下到一个装不上的文件；各用各的键，串档在客户端的
    解析阶段就被挡住，报错还能点名缺的是哪个字段。

    sha256 与 size 直接取 GitHub 给的 asset 元数据：`digest` 字段的值形如
    `sha256:657893…`，与主仓打包时算出、随 .sha256 文件一同发布的值同源。
    因此本脚本不需要下载任何 asset，纯从传入的 Release JSON 组装。
    """
    asset = next(
        (a for a in release.get("assets", []) if a.get("name") == asset_name), None
    )
    if asset is None:
        return None

    digest = asset.get("digest") or ""
    sha256 = digest.split(":", 1)[1] if digest.startswith("sha256:") else ""

    # 键的插入顺序即输出顺序（Python 3.7+），与线上现有文件保持一致
    latest = {
        "version": version,
        "tag": release.get("tag_name") or f"v{version}",
        "channel": channel_of(version),
        url_key: f"{DL_BASE}/{asset_name}",
        "sha256": sha256,
        "size": asset.get("size", 0),
    }
    # Windows ARM64 以 exes.arm64 并入（顶层 x64 字段不动）。ARM64 客户端只认这一项，
    # 缺了就收不到更新；下载页也以它是否存在决定给不给 ARM64 入口。
    if url_key == "exeUrl":
        arm64 = next(
            (
                a
                for a in release.get("assets", [])
                if a.get("name") == setup_arm64_name(version)
            ),
            None,
        )
        if arm64 is not None and (arm64.get("digest") or "").startswith("sha256:"):
            latest["exes"] = {
                "arm64": _pkg_entry(arm64, setup_arm64_name(version)),
            }
    latest["releaseNotesUrl"] = f"{DL_BASE}/WindInput-{version}-Release.md"
    latest["publishedAt"] = release.get("published_at", "")
    return latest


def channel_of(version: str) -> str:
    """发布通道。取自版本号后缀，不用 Release 的 prerelease 标记——与主仓各发版关卡
    同一判据（版本号是 tag 定的，标记可以在网页上随手改）。"""
    _, _, pre = version.partition("-")
    if not pre:
        return "stable"
    head = re.split(r"[.\-]", pre)[0].lower()
    return head if head in ("alpha", "beta", "rc") else "stable"


def extract_user_section(body: str) -> str | None:
    """取出 Release body 中的用户向段落。"""
    m = MARKER_BLOCK_RE.search(normalize(body))
    if m:
        content = m.group(1).strip()
        # 主仓的 Release 模板里留了占位文本，未编辑时不应同步
        if re.match(r"^\s*>?\s*暂未填写", content):
            return None
        return content

    # 旧格式兼容：`## 更新记录` 到 `---` 分隔符
    m = re.search(r"\n## 更新记录\n(.*?)(?:\n---(?:\n|$)|$)", normalize(body), re.DOTALL)
    if m:
        return m.group(1).strip()

    return None


def normalize(body: str) -> str:
    return (body or "").replace("\r\n", "\n").replace("\r", "\n")


def marker_block_broken(body: str) -> bool:
    """body 里有 user-facing 标记，却拼不出一个成对的标记块。

    区别于"标记块在、内容是占位文本"——那是主仓还没写更新说明的正常状态，
    标记块本身完好，MARKER_BLOCK_RE 能匹配上，不算故障。
    """
    body = normalize(body)
    if USER_START not in body and USER_END not in body:
        return False
    return not MARKER_BLOCK_RE.search(body)


def report_malformed(version: str) -> None:
    """标记块坏了：照常写版本条目，但要让 CI 显式报出来。

    这里不 exit 1——版本号仍要进仓库，下载页的直链不该被更新日志的格式问题卡住。
    workflow 拿 malformed 标志在建完 PR 之后再失败，告警和直链两头都不耽误。

    v0.118.0 就是缺了这一步：解析失败只 print 了一行普通日志，workflow 全绿、
    PR 自动合并，故障只在页面上表现为"有版本号、点开没内容"。
    """
    print(
        f"::error::v{version} 的 Release body 里有 user-facing 标记，却解析不出成对的"
        "标记块（缺一侧、顺序颠倒，或标记被并进了别的行）。更新说明未同步，"
        "请检查 Release 正文后重跑本工作流。",
        file=sys.stderr,
    )
    github_output = os.environ.get("GITHUB_OUTPUT")
    if github_output:
        with open(github_output, "a", encoding="utf-8") as f:
            f.write("malformed=true\n")


def to_notes(section: str) -> list[str]:
    """Markdown 段落 → 条目数组。

    标题行（`#`~`######`）**保留** `#` 前缀，供前端识别并渲染为小节标题；
    其余列表项 / 引用去掉行首符号，行内标记一律剥掉，得到纯文本条目。
    列表层级仍被拍平（站点按扁平结构渲染，标题分组即可）。
    """
    notes = []
    for raw in section.split("\n"):
        line = raw.strip()
        if not line:
            continue
        if re.match(r"^#{1,6}\s+", line):
            # 保留 # 前缀（前端据此分组），仅剥掉行内标记
            line = strip_inline(line)
            if line:
                notes.append(line)
            continue
        # 列表项与引用：去掉项目符号与 > 前缀，层级被拍平。两者可叠用（测试版说明开头的
        # 提示框写成 `> - **升级前先备份**…`），所以反复剥到不剩为止。
        line = re.sub(r"^(?:[-*+]\s+|>\s*)+", "", line)
        line = strip_inline(line)
        if line:
            notes.append(line)
    return notes


def strip_inline(text: str) -> str:
    """剥掉行内 Markdown 标记，保留可读文字。"""
    text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", text)  # [文字](链接) → 文字
    text = re.sub(r"`([^`]+)`", r"\1", text)  # `代码` → 代码
    text = re.sub(r"\*\*([^*]+)\*\*", r"\1", text)  # **粗体** → 粗体
    text = re.sub(r"__([^_]+)__", r"\1", text)
    text = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"\1", text)  # *斜体* → 斜体
    return text.strip()


def version_key(version: str):
    """语义化版本排序键；无法解析时退化为字符串比较，保证不抛异常。

    同版本号的正式版须排在预发布版之前：只按数字排会让 0.111.0-rc.1 解析成
    [0,111,0,1] 从而压过 0.111.0 的 [0,111,0]，令 rc 长期占据列表首位、把
    下载直链指向预发布包。
    """
    core, _, pre = version.partition("-")
    nums = [int(p) for p in re.findall(r"\d+", core)]
    return (nums, 0 if pre else 1, version)


def upsert(entry: dict) -> tuple[bool, dict]:
    """插入或覆盖版本条目，按版本号降序保存。

    返回 (是否有实际变更, 最终落库的条目)。后者供日志区分"只写了版本号"与
    "空 notes 被保护、沿用了旧内容"这两种同样是 0 条解析结果的情况。
    """
    with open(RELEASES_JSON, encoding="utf-8") as f:
        releases = json.load(f)

    existing = next((r for r in releases if r.get("version") == entry["version"]), None)

    # 空的更新说明不覆盖已有内容：定时兜底每天都会重跑同一个 tag，若那次没能
    # 解析出标记块（body 被改动、格式变化等），不该把先前同步到的条目抹空。
    if existing and not entry["notes"] and existing.get("notes"):
        entry = {**entry, "notes": existing["notes"]}

    if existing == entry:
        return False, entry

    releases = [r for r in releases if r.get("version") != entry["version"]]
    releases.append(entry)
    releases.sort(key=lambda r: version_key(r.get("version", "")), reverse=True)

    with open(RELEASES_JSON, "w", encoding="utf-8", newline="\n") as f:
        json.dump(releases, f, ensure_ascii=False, indent=2)
        f.write("\n")
    return True, entry


if __name__ == "__main__":
    main()
