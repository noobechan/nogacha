"""Eligibility is independent of sheet usage. All keys are zero-based JDB IDs."""
from __future__ import annotations

import csv
import io
import json
import re
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB = 'https://battlecats-db.com/unit/list/unlock/'
BCI = 'https://raw.githubusercontent.com/battlecatsinfo/battlecatsinfo.github.io/master/data/cat.tsv'
TABLES = ('GatyaDataSetR1', 'GatyaDataSetE1', 'GatyaDataSetN1', 'unitbuy', 'Mission_Data')
UNLOCKS = ('character-sale', 'login-bonus', 'stage-drop', 'gamatoto')
# These include rare-capsule 11-draw bonuses which are not in the ordinary R1 pool.
BONUS_ONLY = {624, 721, 874}
UNAVAILABLE = {673}
# A Taiwan anniversary gift documented in the regional acquisition table.
REGIONAL_GIFTS = {285}
# Independently verified in-game alternatives for old promotion rewards.
FREE_ALTERNATIVES = {108, 133, 141}


def seed_data():
    js = (ROOT / 'unit-catalog.js').read_text(encoding='utf-8')
    seed = json.JSONDecoder().raw_decode(js[js.index('{'):])[0]
    audit = json.loads((ROOT / 'unit-catalog-audit.json').read_text(encoding='utf-8'))
    denied = BONUS_ONLY | UNAVAILABLE | {int(i) for i in audit['correction']}
    for key in ('excludedPaid', 'excludedUnreleased', 'excludedByUser', 'excludedPackageKR'):
        denied.update(audit[key])
    return seed, denied


def official_family(uid, regions, usable):
    final, icons, aliases, rarity = {}, {}, {}, None
    for cc, indexed in regions.items():
        unit = indexed.get(uid, {})
        for form in unit.get('forms', []):
            name, code = form.get('name'), form.get('form')
            if form.get('valid') is False or not usable(name):
                continue
            final[cc] = name.strip()
            aliases[name.strip()] = None
            if code in ('f', 'c', 's', 'u'):
                icons[cc] = f'uni{uid:03d}_{code}00.png'
            else:
                icons.pop(cc, None)
        value = unit.get('rarity')
        if cc in final and rarity is None and isinstance(value, int) and 0 <= value <= 5:
            rarity = value
    if not final:
        return None
    result = dict(id=uid, final=final, aliases=list(aliases), icons=icons, locales=list(final))
    if rarity is not None:
        result['rarity'] = rarity
    return result


def merge_family(previous, current):
    """A blank regional table must not erase published names or search aliases."""
    if not previous or previous['id'] != current['id']:
        return current
    merged = {**previous, **current}
    for field in ('final', 'icons'):
        merged[field] = {**previous.get(field, {}), **current.get(field, {})}
    merged['aliases'] = list(dict.fromkeys(current['aliases'] + previous.get('aliases', [])))
    merged['locales'] = list(merged['final'])
    return merged


def region_sources(tables):
    # E1 and N1 list units. E2 and N2 are items, not unit IDs.
    def pool(kind):
        rows = csv.reader(io.StringIO(tables['GatyaDataSet' + kind + '1']))
        return {int(cell) for row in rows for cell in row if cell.isdecimal()}
    rare, event, normal = pool('R'), pool('E'), pool('N')
    purchases = list(csv.reader(io.StringIO(tables['unitbuy'])))
    missions = csv.DictReader(io.StringIO(tables['Mission_Data']))
    rewards = {int(r['item']) for r in missions if r['item_category'] == '1' and r['item'].isdecimal()}
    if (len(rare) < 400 or len(event) < 30 or not set(range(9)) <= normal or
            len(purchases) < 800 or not rewards or any(len(r) < 15 for r in purchases)):
        raise ValueError('Unexpected JDB acquisition table')
    # Type 1 is a cat-food unlock. Type 0 alone is *not* proof of a free unit.
    food = {i for i, r in enumerate(purchases) if r[12] == '1' and r[14] != '-1'}
    return rare, {'ticket': event | normal, 'mission': rewards, 'catfood': food}


def unlock_ids(html):
    ids = {int(x) for x in re.findall(r'''\bdata-list-number=["'](\d+)["']''', html)}
    if not ids:
        raise ValueError('Empty unlock list')
    return ids


def regional_metadata(text):
    rows = list(csv.DictReader(io.StringIO(text), delimiter='\t'))
    if len(rows) < 800 or rows[0].get('name_fandom') != 'Cat_(Normal_Cat)' or rows[28].get('rarity') != '1':
        raise ValueError('Regional unit index changed')
    paid, external, stage = set(), set(), set()
    for uid, row in enumerate(rows):
        how = row['obtain']
        if re.search('課金|禮包|付費|儲值|稀有轉蛋', how):
            paid.add(uid)
        if re.search('外部特典|序號|兌換碼|シリアル', how):
            external.add(uid)
        if re.fullmatch(r'\d+\|\d+\|\d+', row['obtain_stage']):
            stage.add(uid)
    return paid, external, stage


def acquisition(ccs, read_jdb, read_url):
    """Use explicit in-game unlocks. A name, rarity or missing gacha entry is insufficient."""
    evidence = defaultdict(set)
    rare, denied, external = set(), set(), set()
    def note(ids, source):
        for uid in ids:
            evidence[uid].add(source)
    def fetch_region(cc):
        return region_sources({t: read_jdb(cc, 'DataLocal/' + t + '.csv') for t in TABLES})
    with ThreadPoolExecutor(max_workers=8) as pool:
        regional = {cc: pool.submit(fetch_region, cc) for cc in ccs}
        lists = {k: pool.submit(read_url, DB + k + '.html') for k in UNLOCKS}
        info = pool.submit(read_url, BCI)
        for cc, task in regional.items():
            pool_ids, sources = task.result()
            rare.update(pool_ids)
            for kind, ids in sources.items():
                note(ids, cc + ':' + kind)
        for key, task in lists.items():
            try:
                ids = unlock_ids(task.result())
                if key == 'character-sale':
                    if not {479, 558, 608} <= ids:
                        raise ValueError('Sale index changed')
                    denied.update(ids)
                else:
                    note(ids, 'db:' + key)
            except (OSError, ValueError, RuntimeError) as exc:
                if key == 'character-sale':
                    raise
                print(f'::warning::Unavailable {key} list: {exc}')
        paid, external, stage = regional_metadata(info.result())
        denied.update(paid)
        note(stage, 'regional:stage')
    note(REGIONAL_GIFTS, 'regional:anniversary')
    denied.update(external - FREE_ALTERNATIVES)
    return rare, denied, evidence


def compile_catalog(families, seed, previous, denied, sources):
    """A failed eligibility refresh can still update the names of approved families."""
    rare, blocked, evidence = sources
    blocked = denied | blocked
    known = {**seed, **previous}
    catalog, added, pending, removed = {}, {}, [], []
    for uid in sorted(set(families) | {v['id'] for v in known.values()}):
        key = f'catalog:{uid}'
        old, live = known.get(key), families.get(uid)
        if uid in blocked or uid in rare:
            if old:
                removed.append(uid)
            continue
        if not old and (uid not in evidence or not live or not live.get('icons')):
            if live:
                pending.append({'name': next(iter(live['final'].values())), 'unitId': uid,
                                'reason': f'ID {uid}: no verified in-game unlock or icon'})
            continue
        catalog[key] = merge_family(old, live) if live else old
        if key not in seed:
            added[str(uid)] = sorted(evidence.get(uid, [])) or ['previously verified']
    report = {'count': len(catalog), 'addedToSeed': added,
              'excludedFromSeed': removed, 'rarePoolCount': len(rare), 'pending': len(pending)}
    return catalog, report, pending
