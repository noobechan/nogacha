#!/usr/bin/env python3
"""Read public Google Sheets records, validate them and safely refresh static data.
The source spreadsheet is never modified. Curated translations.json is not overwritten.
"""
import csv
import io
import json
import re
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SHEET_ID = "12bhVk1tfC9N-U2eU9xie-XoW2gw85acQAukR-W2k3KY"
TABS = ["旧レ", "真レ", "零レ", "塔", "降臨", "強襲", "超獣", "開眼", "コラボ", "他"]


def read_tab(tab):
    q = urllib.parse.urlencode({"tqx": "out:csv", "sheet": tab,
                                "_": datetime.now(timezone.utc).timestamp()})
    url = f"https://docs.google.com/spreadsheets/d/{SHEET_ID}/gviz/tq?{q}"
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; NyankoRecordsBot/1.1)",
                                                        "Cache-Control": "no-cache", "Pragma": "no-cache"})
    with urllib.request.urlopen(req, timeout=40) as response:
        content = response.read().decode("utf-8-sig")
    if content.lstrip().lower().startswith(("<!doctype", "<html")):
        raise ValueError(f"{tab}: expected CSV but received HTML")
    rows = list(csv.reader(io.StringIO(content)))
    if not rows:
        raise ValueError(f"{tab}: empty CSV")
    return rows


def validate_records(records):
    if len(records) < 1500:
        raise ValueError(f"Only {len(records)} records, refusing to overwrite snapshot")
    if {r["category"] for r in records} != set(TABS):
        raise ValueError("Not all expected stage categories were parsed")
    ids = set()
    for r in records:
        rid = r["id"]
        if rid in ids:
            raise ValueError(f"Duplicate record ID: {rid}")
        ids.add(rid)
        if not isinstance(r["slots"], int) or not 1 <= r["slots"] <= 11:
            raise ValueError(f"Invalid slot count in {rid}")
        if not r["stage"] or not r["map"] or not isinstance(r["units"], list):
            raise ValueError(f"Incomplete core fields in {rid}")


def build():
    records = []
    stats = {}
    for tab in TABS:
        rows = read_tab(tab)
        header = rows[0]
        blocks = []
        for j in range(1, len(header) - 2):
            if (header[j] == "冠" and header[j + 1] in ("ステージ", "マップ")
                    and header[j + 2] == "枠" and header[j - 1] == "マップ"):
                blocks.append(dict(base=j - 1, crown=j, stage=j + 1, slots=j + 2,
                                   url=j + 3, unit=j + 4, date=j + 9, player=j + 10))
        if not blocks:
            raise ValueError(f"{tab}: record blocks missing")
        locale_col = next((j for j in range(len(header) - 2)
                           if header[j:j + 3] == ["Chinese", "English", "Korean"]), -1)
        maps = {}
        start = len(records)
        for row_id, row in enumerate(rows[1:], start=2):
            def value(j):
                return row[j].strip() if 0 <= j < len(row) else ""
            for block_index, b in enumerate(blocks):
                # Preserve map headers even on rows without a completed record.
                if value(b["base"]):
                    maps[block_index] = value(b["base"])
                stage, slot = value(b["stage"]), value(b["slots"])
                if not stage or not re.fullmatch(r"\d+(?:\.0+)?", slot):
                    continue
                map_name = maps.get(block_index, "")
                if not map_name:
                    continue
                names = {"jp": stage}
                if locale_col >= 0:
                    if value(locale_col + 1):
                        names["en"] = value(locale_col + 1)
                    if value(locale_col + 2):
                        names["kr"] = value(locale_col + 2)
                records.append({
                    "id": f"{tab}-{row_id}-{block_index}",
                    "category": tab, "map": map_name, "stage": stage,
                    "crown": value(b["crown"]) or "1",
                    "slots": int(float(slot)), "url": value(b["url"]),
                    "units": [u.strip() for j in range(b["unit"], b["unit"] + 5) for u in re.split(r"[,，]", value(j)) if u.strip()],
                    "date": value(b["date"]), "player": value(b["player"]),
                    "names": names,
                    "subCategory": value(0) if tab in ("コラボ", "他") else "",
                    "sourceRow": row_id, "sourceBlock": block_index,
                })
        stats[tab] = len(records) - start
    validate_records(records)
    return {
        "updated": datetime.now(timezone.utc).isoformat(),
        "records": records,
        "source": f"https://docs.google.com/spreadsheets/d/{SHEET_ID}/edit",
        "stats": stats,
    }


def create_audit(data):
    translations = json.loads((ROOT / "translations.json").read_text(encoding="utf-8"))
    jdb_path = ROOT / "jdb-translations.json"
    jdb = {}
    if jdb_path.is_file():
        try:
            jdb = json.loads(jdb_path.read_text(encoding="utf-8")).get("translations", {})
        except (ValueError, OSError):
            jdb = {}
    rows = data["records"]
    valid = [r for r in rows if not (r["slots"] == 11 and r["url"] == "未出")]
    maps = {r["map"] for r in rows}
    manual = json.loads((ROOT / "manual-review.json").read_text(encoding="utf-8"))
    overlays = translations.get("stages", {})
    jdb_stages = jdb.get("stages", {})
    jdb_maps = jdb.get("maps", {})

    def translated(r, language):
        if r["names"].get(language):
            return True
        key = f'{r["category"]}|{r["map"]}|{r["stage"]}'
        return bool(manual["translations"]["stages"].get(key, {}).get(language) or overlays.get(key, {}).get(language) or jdb_stages.get(key, {}).get(language))

    return {
        "updated": data["updated"], "source": data["source"],
        "total_rows": len(rows), "valid_rows": len(valid),
        "placeholders": len(rows) - len(valid), "unique_maps": len(maps),
        "missing_kr_stage_rows": sum(not translated(r, "kr") and f'{r["category"]}|{r["map"]}|{r["stage"]}' not in manual["excluded"]["stages"] for r in valid),
        "missing_en_stage_rows": sum(not translated(r, "en") and f'{r["category"]}|{r["map"]}|{r["stage"]}' not in manual["excluded"]["stages"] for r in valid),
        "missing_kr_maps": sum(m not in manual["excluded"]["maps"] and not (manual["translations"]["maps"].get(m, {}).get("kr") or translations.get("maps", {}).get(m, {}).get("kr") or
                                    jdb_maps.get(m, {}).get("kr")) for m in maps),
        "missing_post_links": sum(not r["url"].startswith(("http://", "https://")) for r in valid),
        "categories": data["stats"],
        "jdb_overlay_available": bool(jdb),
    }


def atomic_json(path, data, indent=None):
    temp = path.with_suffix(path.suffix + ".tmp")
    temp.write_text(json.dumps(data, ensure_ascii=False, indent=indent,
                               separators=(",", ":") if indent is None else None), encoding="utf-8")
    temp.replace(path)


if __name__ == "__main__":
    snapshot = build()
    report = create_audit(snapshot)
    # Validate everything before either write. A failed sync leaves the old data in place.
    atomic_json(ROOT / "data.json", snapshot)
    atomic_json(ROOT / "audit.json", report, indent=2)
    print("Updated", report["valid_rows"], "records across", report["unique_maps"], "maps")
