import json
import pathlib
import re
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent
REPO = ROOT.parents[5]
ALLOW = json.loads((ROOT / "audit_allowlist.json").read_text(encoding="utf-8"))
ALLOWED = {e["value"] for e in ALLOW["entries"]}
PLACEHOLDER_RE = re.compile(r"\{[^{}]+\}|\{\{[^{}]+\}\}|%[sd]|:[A-Za-z_][A-Za-z0-9_]*|<[^>]+>")
INDONESIAN_RE = re.compile(r"\b(?:Apakah|Pencalonan|Kampanye|Pajak|Pembangunan|Pemerintah|Kementerian|Kabinet|Masyarakat|Misi|Tawaran|Penawaran|Perubahan|Negara|Militer|Ekonomi|Populasi|Sistem|Tidak|Masukkan|Dibangun|Sedang|Sudah|Yakin|Berhasil|Gagal)\b", re.I)
LATIN_RE = re.compile(r"[A-Za-z]{2,}")


def flat(value, prefix="", out=None):
    if out is None:
        out = {}
    if isinstance(value, dict):
        for key, child in value.items():
            flat(child, f"{prefix}.{key}" if prefix else key, out)
    else:
        out[prefix] = value
    return out


def set_path(root, path, value):
    cur = root
    parts = path.split(".")
    for part in parts[:-1]:
        cur = cur[part]
    cur[parts[-1]] = value


def baseline(rel):
    git_rel = "apps/src/app/page/paused_menu/terjemahan_paused_menu/ar/" + rel.replace("/", "/")
    try:
        raw = subprocess.check_output(["git", "-C", str(REPO), "show", "HEAD:" + git_rel], stderr=subprocess.DEVNULL)
        return json.loads(raw.decode("utf-8"))
    except Exception:
        return None


def valid_baseline(value):
    if not isinstance(value, str) or "????" in value:
        return False
    if not re.search(r"[ء-ي]", value):
        return False
    if INDONESIAN_RE.search(value):
        return False
    residual = value
    for allowed in ALLOWED:
        residual = residual.replace(allowed, " ")
    residual = PLACEHOLDER_RE.sub(" ", residual)
    for word in LATIN_RE.findall(residual):
        if len(word) >= 4:
            return False
    return True


report = json.loads((ROOT / "audit-ar-report.json").read_text(encoding="utf-8"))
changed = 0
for rel, findings in report["files"].items():
    keys = set()
    for category in ("b", "c", "d", "g", "h"):
        keys.update(x["key"] for x in findings[category] if "key" in x)
    if not keys:
        continue
    ar_path = ROOT / "ar" / rel
    id_path = ROOT / "id" / rel
    target = json.loads(ar_path.read_text(encoding="utf-8"))
    source = json.loads(id_path.read_text(encoding="utf-8"))
    base = baseline(rel)
    tf, sf = flat(target), flat(source)
    bf = flat(base) if base is not None else {}
    for key in keys:
        candidate = bf.get(key)
        if valid_baseline(candidate):
            tf[key] = candidate
            set_path(target, key, candidate)
            changed += 1
    ar_path.write_text(json.dumps(target, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

print(f"[INFO] baseline_values_restored={changed}")
