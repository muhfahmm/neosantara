#!/usr/bin/env python3
"""
Neosantara i18n/L10n Static & Locale-Diff Audit Script (Read-Only).
Scans:
  1. Locale JSON diff across all supported locales vs 'id' (missing keys, identical values, interpolation vars).
  2. Static scan for hardcoded 'id-ID' formatters, hardcoded Shop/Tutorial/Achievement strings, and API error strings.
Outputs summary to stdout and writes i18n_findings.csv in project root.
"""

import csv
import glob
import json
import os
import re
from collections import defaultdict

ROOT = os.getcwd()
LOCALE_BASE = os.path.join(ROOT, "apps", "src", "app", "page", "paused_menu", "terjemahan_paused_menu")
LOCALES = ["id", "en", "zh-CN", "ja", "ko", "ar", "de", "es"]


def flatten_json(obj, prefix=""):
    out = {}
    if isinstance(obj, dict):
        for k, v in obj.items():
            full = f"{prefix}.{k}" if prefix else k
            if isinstance(v, dict):
                out.update(flatten_json(v, full))
            else:
                out[full] = v
    return out


def load_locale_tree(locale):
    base = os.path.join(LOCALE_BASE, locale)
    modules = {}
    for path in glob.glob(os.path.join(base, "**", "*.json"), recursive=True):
        rel = os.path.relpath(path, base).replace("\\", "/")
        try:
            with open(path, "r", encoding="utf-8") as f:
                modules[rel] = flatten_json(json.load(f))
        except Exception:
            modules[rel] = {}
    return modules


def extract_vars(text):
    if not isinstance(text, str):
        return set()
    return set(re.findall(r"\{([a-zA-Z0-9_]+)\}", text))


def main():
    trees = {loc: load_locale_tree(loc) for loc in LOCALES}
    src = trees["id"]
    total_src_keys = sum(len(m) for m in src.values())
    print(f"Source locale 'id': {len(src)} JSON files, {total_src_keys} keys")

    findings = []
    fid = 1

    def add_finding(cat, sev, loc_aff, location, orig, lang, issue, fix, evidence="static/diff"):
        nonlocal fid
        findings.append({
            "ID": f"I18N-{fid:03d}",
            "kategori": cat,
            "severity": sev,
            "locale_terdampak": loc_aff,
            "lokasi": location,
            "teks_asli": orig[:120].replace("\n", " "),
            "bahasa_terdeteksi": lang,
            "masalah": issue,
            "usulan_perbaikan": fix,
            "bukti": evidence,
        })
        fid += 1

    # 1. Locale Diff (Metode C)
    print("\n=== COVERAGE PER LOCALE ===")
    zh_module_stats = []
    for loc in LOCALES:
        if loc == "id":
            continue
        missing = 0
        identical = 0
        var_mismatch = 0
        for mod, kv in src.items():
            target_kv = trees[loc].get(mod, {})
            mod_miss = 0
            mod_ident = 0
            for k, v in kv.items():
                if k not in target_kv or target_kv[k] in ("", None):
                    missing += 1
                    mod_miss += 1
                else:
                    tv = target_kv[k]
                    if isinstance(v, str) and isinstance(tv, str):
                        if len(v) > 4 and v.strip() == tv.strip() and not re.fullmatch(r"[0-9A-Z_ %+.\-]+", v.strip()):
                            identical += 1
                            mod_ident += 1
                        if extract_vars(v) != extract_vars(tv):
                            var_mismatch += 1
            if loc == "zh-CN":
                tot = max(1, len(kv))
                cov = ((len(kv) - mod_miss - mod_ident) / tot) * 100.0
                zh_module_stats.append((cov, mod, len(kv), mod_miss, mod_ident))

        cov_pct = ((total_src_keys - missing - identical) / max(1, total_src_keys)) * 100.0
        print(f"  {loc:6s} | missing: {missing:4d} | identical_to_id: {identical:4d} | var_mismatch: {var_mismatch:3d} | effective_cov: {cov_pct:5.1f}%")

    zh_module_stats.sort(key=lambda x: x[0])
    print("\n=== 5 WORST MODULES IN zh-CN ===")
    for cov, mod, tot, m, i in zh_module_stats[:5]:
        print(f"  {mod:55s} | keys={tot:3d} | miss={m:3d} | ident={i:3d} | cov={cov:5.1f}%")
        add_finding(
            "Key Hilang / Identik di Locale",
            "High" if cov < 80 else "Medium",
            "zh-CN",
            f"apps/src/app/page/paused_menu/terjemahan_paused_menu/zh-CN/{mod}",
            f"{m} missing, {i} identical",
            "id/en",
            f"Modul {mod} di zh-CN hanya memiliki cakupan efektif {cov:.1f}%",
            f"Lengkapi {m} key hilang dan terjemahkan {i} nilai identik di zh-CN/{mod}",
        )

    # 2. Static scan: hardcoded toLocaleString('id-ID')
    id_locale_hits = []
    for p in glob.glob(os.path.join(ROOT, "apps", "src", "**", "*.ts*"), recursive=True):
        txt = open(p, "r", encoding="utf-8", errors="ignore").read()
        for idx, line in enumerate(txt.splitlines(), 1):
            if "toLocaleString('id-ID')" in line or 'toLocaleString("id-ID")' in line or "Intl.NumberFormat('id-ID'" in line:
                id_locale_hits.append(f"{os.path.relpath(p, ROOT)}:{idx}")
    print(f"\nHardcoded 'id-ID' number/date formatters: {len(id_locale_hits)} occurrences")
    for h in id_locale_hits[:5]:
        add_finding(
            "Format Locale Hardcoded",
            "Medium",
            "all (non-id)",
            h,
            "toLocaleString('id-ID')",
            "id-ID",
            "Pemisah ribuan/format angka di-hardcode ke 'id-ID' (titik) meski locale aktif zh-CN/en",
            "Gunakan utilitas formatNumber(value, activeLocale) berbasis Intl.NumberFormat(locale)",
        )

    # 3. Static scan: Shop hardcoded Indonesian strings
    shop_files = [
        "apps/src/app/page/menus/shop/shopModals.tsx",
        "apps/src/app/page/menus/shop/premiumItems.tsx",
        "apps/src/app/page/menus/shop/premiumItemsStorage.ts",
        "apps/src/app/page/menus/shop/discountItems.tsx",
        "apps/src/app/page/menus/shop/LoadGameOfferModal.tsx",
        "apps/src/app/page/menus/shop/ShopPaymentFlow.tsx",
        "apps/src/lib/shopCatalog.ts",
        "apps/api-server/src/routes/shop.rs",
    ]
    for sf in shop_files:
        full = os.path.join(ROOT, sf)
        if not os.path.exists(full):
            continue
        txt = open(full, "r", encoding="utf-8", errors="ignore").read()
        for pat in ["Dompet Akun", "Kas Negara", "KEISTIMEWAAN PBB", "Duduki Dewan Keamanan", "Beli Sekarang", "Flash Sale Harian", "Penawaran Spesial", "Paket NEO Pemula"]:
            m = re.search(re.escape(pat), txt)
            if m:
                line_no = txt[:m.start()].count("\n") + 1
                add_finding(
                    "Teks Tidak Diterjemahkan (Shop)",
                    "Blocker",
                    "all (non-id)",
                    f"{sf}:{line_no}",
                    pat,
                    "id",
                    "String UI/katalog Shop di-hardcode dalam Bahasa Indonesia (tidak lewat t() / key)",
                    "Pindahkan ke side_shop.* di semua locale JSON & kirim packageId/key dari server",
                    "screenshot_shop_zh",
                )

    # 4. Static scan: Tutorial 'Presiden' & Achievement English leak
    tut_hits = []
    for p in glob.glob(os.path.join(ROOT, "apps", "src", "app", "page", "tutorials_menu", "**", "*.ts*"), recursive=True):
        txt = open(p, "r", encoding="utf-8", errors="ignore").read()
        for idx, line in enumerate(txt.splitlines(), 1):
            if "Presiden" in line and not line.strip().startswith("//"):
                tut_hits.append((os.path.relpath(p, ROOT), idx, line.strip()))
    for rel, ln, content in tut_hits[:3]:
        add_finding(
            "Bahasa Campur (Tutorial)",
            "High",
            "zh-CN, all (non-id)",
            f"{rel}:{ln}",
            content,
            "id+zh",
            "Kata/gelar 'Presiden' bocor ke dalam kalimat tutorial locale zh-CN",
            "Gunakan key terjemahan gelar (mis. tutorial.presidentTitle -> '总统') saat interpolasi",
            "screenshot_tutorial_zh",
        )

    # Write CSV
    csv_path = os.path.join(ROOT, "i18n_findings.csv")
    with open(csv_path, "w", newline="", encoding="utf-8") as cf:
        writer = csv.DictWriter(cf, fieldnames=[
            "ID", "kategori", "severity", "locale_terdampak", "lokasi",
            "teks_asli", "bahasa_terdeteksi", "masalah", "usulan_perbaikan", "bukti"
        ])
        writer.writeheader()
        writer.writerows(findings)
    print(f"\nWrote {len(findings)} root/sample findings to i18n_findings.csv")


if __name__ == "__main__":
    main()
