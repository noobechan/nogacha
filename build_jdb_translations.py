#!/usr/bin/env python3
"""Build verified four-language name overlays from JDB and the existing sheet snapshot.

JDB repository: https://github.com/JarJarBlink/JDB
Does not modify the original sheet, original JP names, record keys, or unit counts.
Requires Python 3.11+ and internet access for initial download.
"""
from __future__ import annotations

import csv
import jdb_catalog as catalog
import json
import re
import time
import unicodedata
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from difflib import SequenceMatcher
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CC = ('ja', 'kr', 'en', 'tw')
SUFFIX = {'ja': 'ja', 'kr': 'ko', 'en': 'en', 'tw': 'tw'}
BASES = ('https://raw.githubusercontent.com/JarJarBlink/JDB/main/static/data/',
         'https://cdn.jsdelivr.net/gh/JarJarBlink/JDB@main/static/data/')
OFFSETS = {'N': 0, 'S':1000, 'C':2000, 'E':4000, 'T':6000, 'V':7000,
           'R':11000, 'M':12000, 'NA':13000, 'B':14000, 'D':16000,
           'A':24000, 'H':25000, 'CA':27000, 'Q':31000, 'ND':34000,
           'SR':36000, 'G':37000, 'PR':39000, 'DM':30000, 'L':33000,
           '0':3000, '1':3003, '2':3006, '0Z':20000, '1Z':21000,
           '2Z':22000, '2_Inv':23000, '2Z_Inv':38000}
REGION_ONLY = {'推定', '不明', 'Not Found'}


def normalize(value):
    """NFKC + whitespace, punctuation normalization, without translating words."""
    return re.sub(r"[\s・!！,，'’‘”“\"「」()（）\-‐–—.\[\]【】?？☆★]+", "",
                  unicodedata.normalize('NFKC', str(value or '')).lower())


def usable(value):
    s = str(value or '').strip()
    return bool(s and s not in {'＠','@','?','-'} and not re.fullmatch(r'\d{3,}[-_]\d{1,2}', s))


def read_url(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Nogacha-JDB-Translation/1.0'})
    with urllib.request.urlopen(req, timeout=22) as resp:
        return resp.read().decode('utf-8-sig')


def jdb_revision():
    # Pin all names and pool tables to the same revision when GitHub is available.
    try:
        rev = json.loads(read_url('https://api.github.com/repos/JarJarBlink/JDB/commits/main'))['sha']
        if re.fullmatch(r'[0-9a-f]{40}', rev):
            return rev
    except (OSError, ValueError, KeyError):
        pass
    return 'main'


def download(locale, path, revision='main'):
    for base in BASES:
        url = base.replace('main/', revision + '/') + locale + '/' + path
        try:
            text = read_url(url)
            return json.loads(text) if path.endswith('.json') else text
        except (OSError, ValueError) as ex:
            last_error = ex
    raise RuntimeError(f'Cannot fetch JDB resource {locale}/{path}: {last_error}')


def parse_row(line, cc):
    return [x.strip() for x in str(line or '').strip().split(',' if cc == 'ja' else '|')]


def map_names(files, cc):
    key = next((key for key in files if key.endswith('/resLocal/Map_Name.csv')), None)
    if key is None:
        raise ValueError(f'JDB {cc} Map_Name.csv missing')
    result = {}
    for line in files[key].splitlines():
        a = parse_row(line, cc)
        if not a[0].isdigit():
            continue
        name = (',' if cc == 'ja' else '|').join(a[1:]).strip()
        if name:
            result[int(a[0])] = name
    return result


def stage_parts(files, cc, map_id, cache):
    key = (cc, map_id)
    if key in cache:
        return cache[key]
    ty = next(((name, offset) for name, offset in OFFSETS.items()
               if offset <= map_id < offset + (1 if name in ('DM','L','2_Inv','2Z_Inv') else 3 if name in ('0','1','2','0Z','1Z','2Z') else 1000)), None)
    if not ty:
        return []
    name, offset = ty
    # Chapters use StageName0/1/2 (one stage per line), not StageName_R2Z.
    if name in ('0','1','2','0Z','1Z','2Z','2_Inv','2Z_Inv'):
        chapter=name[0]
        path=f'static/data/{cc}/resLocal/StageName{chapter}_{SUFFIX[cc]}.csv'
        txt=files.get(path, '')
        cache[key]=[parse_row(line,cc)[0] for line in txt.splitlines() if line.strip()]
        return cache[key]
    stage_prefix = name if name in ('G','DM','L') else 'R'+name
    path = f'static/data/{cc}/resLocal/StageName_{stage_prefix}_{SUFFIX[cc]}.csv'
    txt = files.get(path)
    if not txt:
        cache[key] = []
        return []
    rows = txt.splitlines()
    at = map_id - offset
    cache[key] = parse_row(rows[at], cc) if at < len(rows) else []
    return cache[key]


def safe_names(guesses):
    return {cc:str(guesses[cc]).strip() for cc in CC if usable(guesses.get(cc))}


def locale_consensus(candidates):
    """Reuse only locale values supported without contradictions across candidates.

    Some JDB map IDs represent the same JP event in multiple categories.
    Their TW translations may differ in spacing or spelling while KR/EN agree.
    Do not discard safe KR/EN merely because another locale differs.
    """
    resolved={}
    for cc in CC:
        values=[c['names'][cc] for c in candidates if usable(c['names'].get(cc))]
        if not values:
            continue
        variants={normalize(v) for v in values}
        if len(variants)==1:
            resolved[cc]=values[0]
    return resolved


def unit_guesses(raw, candidates):
    n = normalize(raw)
    scored = []
    for row in candidates:
        jp = normalize(row['jp'])
        if not jp:
            continue
        similarity = SequenceMatcher(None, n, jp).ratio()
        if len(n) >= 3 and n in jp:
            similarity = max(similarity, .65+.30*len(n)/len(jp))
        if similarity >= .37:
            scored.append((similarity, row))
    scored.sort(key=lambda row:-row[0])
    return [{'id':x['id'], 'form':x['form'], 'jp':x['jp'],
             'kr':x['names'].get('kr'), 'en':x['names'].get('en'),
             'score':round(score,3)} for score, x in scored[:5]]


def build(records, file_map, udata, aliases=None, alias_reviews=None,
          map_aliases=None, stage_aliases=None, manual=None, previous=None):
    manual=manual or {}
    aliases=aliases or {}
    alias_reviews=alias_reviews or {}
    map_aliases=map_aliases or {}
    stage_aliases=stage_aliases or {}
    m_names = {cc:map_names(file_map[cc], cc) for cc in CC}
    id_by_name = defaultdict(list)
    for map_id, name in m_names['ja'].items():
        id_by_name[normalize(name)].append(map_id)
    grouped = defaultdict(list)
    for r in records:
        grouped[r['map']].append(r)
    result = {'translations': {'maps':{}, 'stages':{}, 'units':{}},
              'meta': {'maps':{}, 'stages':{}, 'units':{}},
              'review': {'maps':[], 'stages':[], 'units':[], 'localeGaps':[], 'aliasReview':[]}}
    trans, meta, review = (result[k] for k in ('translations','meta','review'))
    cache={}
    for map_jp, group in grouped.items():
        ids = id_by_name.get(normalize(map_jp), [])
        alias_id=map_aliases.get(map_jp)
        if not ids and isinstance(alias_id,int) and alias_id in m_names['ja']:
            ids=[alias_id]
        if not ids:
            review['maps'].append({'map':map_jp,'reason':'JP map name not found'})
            for r in {('|'.join((r['category'],r['map'],r['stage']))):r for r in group}.values():
                review['stages'].append({'category':r['category'],'map':r['map'],
                    'stage':r['stage'],'reason':'parent map missing in JDB','candidates':[]})
            continue
        options=[]
        for mid in ids:
            jp_stages={normalize(s) for s in stage_parts(file_map['ja'],'ja',mid,cache) if usable(s)}
            score=sum(normalize(r['stage']) in jp_stages for r in group)
            options.append({'id':mid,'count':score,'names':safe_names({cc:m_names[cc].get(mid) for cc in CC})})
        options.sort(key=lambda p:-p['count'])
        distinct={json.dumps(x['names'], ensure_ascii=False, sort_keys=True) for x in options}
        chosen=(options[0] if len(options)==1 or options[0]['count']>options[1]['count'] or len(distinct)==1 else None)
        if not chosen and options:
            common=locale_consensus(options)
            if any(common.get(cc) for cc in ('kr','en','tw')):
                chosen={**options[0],'names':common,'consensus':True}
        if chosen and chosen['names']:
            trans['maps'][map_jp]=chosen['names']
            meta['maps'][map_jp]={'id':chosen['id'],'rule':'locale-consensus-map' if chosen.get('consensus') else 'exact-map'}
            missing=[cc for cc in ('kr','en','tw') if not chosen['names'].get(cc)]
            if missing: review['localeGaps'].append({'kind':'map','name':map_jp,'missing':missing})
        else:
            review['maps'].append({'map':map_jp,'reason':'ambiguous map IDs or locale missing','candidates':options})
        seen=set()
        for r in group:
            key='|'.join((r['category'],r['map'],r['stage']))
            if key in seen:
                continue
            seen.add(key)
            found=[]
            for option in options:
                mid=option['id']
                jp_stages=stage_parts(file_map['ja'],'ja',mid,cache)
                for n, name in enumerate(jp_stages):
                    if usable(name) and normalize(name)==normalize(r['stage']):
                        locale_names=safe_names({cc:(stage_parts(file_map[cc],cc,mid,cache)+['']*(n+1))[n]
                                                 for cc in CC})
                        found.append({'id':mid,'index':n,'names':locale_names})
            distinct_stage={json.dumps(x['names'], ensure_ascii=False, sort_keys=True) for x in found}
            stage=(found[0] if len(found)==1 or len(distinct_stage)==1 else None) if found else None
            if not stage and found:
                common=locale_consensus(found)
                if any(common.get(cc) for cc in ('kr','en','tw')):
                    stage={**found[0],'names':common,'consensus':True}
            if stage and stage['names']:
                trans['stages'][key]=stage['names']
                meta['stages'][key]={'id':stage['id'],'index':stage['index'],'rule':'locale-consensus-stage' if stage.get('consensus') else 'exact-stage'}
                missing=[cc for cc in ('kr','en','tw') if not stage['names'].get(cc) and not r.get('names',{}).get(cc)]
                if missing: review['localeGaps'].append({'kind':'stage','category':r['category'],'map':r['map'],
                    'name':r['stage'],'missing':missing})
            else:
                review['stages'].append({'category':r['category'],'map':r['map'],'stage':r['stage'],
                   'reason':'JP stage not found' if not found else 'locale missing / ambiguous ID',
                   'candidates':found[:5]})

    # For a regional first release, pair the map AND stage in the same
    # edition. Never attach a JP label using a shared stage title alone.
    for key, r in {'|'.join((r['category'],r['map'],r['stage'])):r for r in records}.items():
        if key in trans['stages'] or not normalize(r['stage']):
            continue
        hits=set()
        parent=meta['maps'].get(r['map'],{}).get('id')
        for cc in CC[1:]:
            for mid, label in m_names[cc].items():
                if parent is not None and parent != mid:
                    continue
                if not usable(label) or normalize(label)!=normalize(r['map']):
                    continue
                for pos, name in enumerate(stage_parts(file_map[cc],cc,mid,cache)):
                    if usable(name) and normalize(name)==normalize(r['stage']):
                        hits.add((mid,pos))
        if len(hits)!=1:
            continue
        mid,pos=hits.pop()
        local=safe_names({cc: (stage_parts(file_map[cc],cc,mid,cache)+['']*(pos+1))[pos] for cc in CC})
        trans['stages'][key]=local
        meta['stages'][key]={'id':mid,'index':pos,'rule':'regional-pair'}
        trans['maps'].setdefault(r['map'],safe_names({cc:m_names[cc].get(mid) for cc in CC}))
        meta['maps'].setdefault(r['map'],{'id':mid,'rule':'regional-pair'})
        missing=[cc for cc in CC if cc not in local and not r.get('names',{}).get(cc)]
        if missing:
            review['localeGaps'].append({'kind':'stage','category':r['category'],'map':r['map'],
                                        'name':r['stage'],'missing':missing})
    review['maps']=[row for row in review['maps'] if row['map'] not in trans['maps']]

    # A stage can reappear in different maps (advent, carnivals, combined challenges).
    # Reuse a cross-map localization ONLY if all same-JP-name JDB occurrences have
    # the identical four-locale name tuple. This never guesses a different JP name.
    global_exact=defaultdict(list)
    for mid in m_names['ja']:
        jp_names=stage_parts(file_map['ja'],'ja',mid,cache)
        for position,jp in enumerate(jp_names):
            if not usable(jp):
                continue
            local=safe_names({cc:(stage_parts(file_map[cc],cc,mid,cache)+['']*(position+1))[position]
                              for cc in CC})
            if any(local.get(cc) for cc in ('kr','en','tw')):
                global_exact[normalize(jp)].append((mid,position,local))
    for r in {('|'.join((r['category'],r['map'],r['stage']))):r for r in records}.values():
        key='|'.join((r['category'],r['map'],r['stage']))
        if key in trans['stages']:
            continue  # Never override a specific map-ID match.
        stage_label=r['stage']
        ex_suffix=re.search(r'(?i)(\[EX\])$',stage_label)
        match_label=stage_label[:-4] if ex_suffix else stage_label
        candidates=global_exact.get(normalize(match_label),[])
        distinct={json.dumps(row[2],ensure_ascii=False,sort_keys=True) for row in candidates}
        if candidates:
            common=locale_consensus([{'names':c[2]} for c in candidates])
            if not any(common.get(cc) for cc in ('kr','en','tw')):
                continue
            mid,position,_=candidates[0]
            local=common
            if ex_suffix:
                local={cc:(value+'[EX]' if cc!='ja' else r['stage']) for cc,value in local.items()}
            trans['stages'][key]=local
            meta['stages'][key]={'id':mid,'index':position,'rule':'global-identical-jp-stage'+('-ex-suffix' if ex_suffix else ''),
                                 'occurrences':len(candidates)}
    # Curated pair (map-id, stage-index) is permitted only when the source
    # map itself is known and the target's Japanese stage has a nonempty name.
    # This resolves documented typos and kanji variants, not fuzzy guesses.
    source_keys={'|'.join((r['category'],r['map'],r['stage'])) for r in records}
    source_map_names={r['map'] for r in records}
    for key, pair in stage_aliases.items():
        if key not in source_keys or not isinstance(pair,list) or len(pair)!=2:
            continue
        mid, position=pair
        if not isinstance(mid,int) or not isinstance(position,int) or position<0:
            continue
        if mid not in m_names['ja']:
            continue
        jp_rows=stage_parts(file_map['ja'],'ja',mid,cache)
        if position>=len(jp_rows) or not usable(jp_rows[position]):
            continue
        # A manually checked stage alias must be in an already matched source
        # map or appear in the explicit map aliases, to avoid cross-map drift.
        category, srcmap, srcstage=key.split('|',2)
        if not id_by_name.get(normalize(srcmap)) and srcmap not in map_aliases:
            continue
        local=safe_names({cc:(stage_parts(file_map[cc],cc,mid,cache)+['']*(position+1))[position]
                          for cc in CC})
        if local:
            trans['stages'][key]=local
            meta['stages'][key]={'id':mid,'index':position,'rule':'curated-stage-alias'}
    # Any cases resolved by safe cross-map reuse are no longer unmatched entries.
    review['stages']=[x for x in review['stages']
                      if '|'.join((x['category'],x['map'],x['stage'])) not in trans['stages']]

    by_id={cc:{int(x['id']):x for x in udata[cc]} for cc in CC}
    exact,regional=defaultdict(list),defaultdict(list)
    all_units=[]
    for uid in sorted(set().union(*by_id.values())):
        # Match by form code when present, including regions with fewer forms.
        forms=defaultdict(dict)
        for cc in CC:
            for i, form in enumerate(by_id[cc].get(uid,{}).get('forms',[])):
                name,code=form.get('name'),form.get('form')
                if not usable(name) or form.get('valid') is False:
                    continue
                idx=('f','c','s','u').index(code) if code in ('f','c','s','u') else i
                forms[idx][cc]=name.strip()
        for index,localized in forms.items():
            entry={'id':uid,'form':index,'jp':localized.get('ja',''),'names':localized}
            if entry['jp']:
                exact[normalize(entry['jp'])].append(entry)
            for name in set(normalize(v) for k,v in localized.items() if k!='ja'):
                regional[name].append(entry)
            all_units.append(entry)
    source_units={v.strip() for r in records for cell in r.get('units',[]) for v in re.split(r'[,，]',cell) if usable(v) and v.strip() not in REGION_ONLY}
    for unit in sorted(source_units):
        if unit in alias_reviews:
            review['aliasReview'].append({'unit':unit,'reason':alias_reviews[unit]})
        n=normalize(unit);candidates=exact.get(n,[])
        matched=candidates[0] if len(candidates)==1 else None
        rule='exact-unit'
        if unit == 'キュウべぇ':
            matched=next((x for x in all_units if x['id']==301 and x['form']==1),None)
            rule='user-corrected-tank-kyubey'
        if not matched and unit in aliases:
            aid, af = aliases[unit]
            matched=next((x for x in all_units if x['id']==aid and x['form']==af),None)
            if matched: rule='reviewed-alias-unit'
        if not matched and not candidates and n and len(regional[n])==1:
            matched=regional[n][0]
            rule='regional-exact-unit'
        if not matched and not candidates and len(n)>=4:
            subs=[x for x in all_units if n in normalize(x['jp'])]
            if len(subs)==1:
                matched=subs[0];rule='unique-substring-unit'
        if matched and matched['names']:
            trans['units'][unit]=matched['names']
            meta['units'][unit]={'id':matched['id'],'nameIndex':matched['form'],'rule':rule}
            missing=[cc for cc in CC if not matched['names'].get(cc)]
            if missing: review['localeGaps'].append({'kind':'unit','name':unit,'missing':missing})
        else:
            review['units'].append({'unit':unit,'reason':'requires alias review / unavailable locale',
                                    'candidates':unit_guesses(unit,all_units)})
    # A delayed regional upload may temporarily blank a locale. Carry over
    # published values only for the same verified map/stage/character form.
    for kind, entries in (previous or {}).get('meta', {}).items():
        if kind not in meta:
            continue
        for key, old in entries.items():
            current=meta[kind].get(key)
            if not current or 'id' not in current or old.get('manualKr'):
                continue
            if any(current.get(k)!=old.get(k) for k in ('id','index','nameIndex')):
                continue
            for cc, label in previous['translations'][kind].get(key, {}).items():
                if usable(label):
                    trans[kind][key].setdefault(cc, label)
    source_keys_by_kind={'maps':set(grouped),'stages':source_keys,'units':source_units}
    for kind, entries in manual.get('translations',{}).items():
        for key, names in entries.items():
            if key in source_keys_by_kind[kind]:
                trans[kind].setdefault(key,{ }).update(names)
                meta[kind].setdefault(key,{})['manualKr']=True
    excluded={kind:set(manual.get('excluded',{}).get(kind,[])) for kind in source_keys_by_kind}
    def review_key(kind,row):
        return row['map'] if kind=='maps' else '|'.join((row['category'],row['map'],row['stage'])) if kind=='stages' else row['unit']
    for kind in source_keys_by_kind:
        review[kind]=[row for row in review[kind] if review_key(kind,row) not in excluded[kind] and review_key(kind,row) not in manual.get('translations',{}).get(kind,{})]
    def gap_key(row):
        return '|'.join((row['category'],row['map'],row['name'])) if row['kind']=='stage' else row['name']
    # Retain other language gaps, but remove the confirmed Korean field.
    for row in review['localeGaps']:
        key=gap_key(row);kind=row['kind']+'s'
        row['missing']=[cc for cc in row['missing'] if not trans[kind].get(key,{}).get(cc)]
    review['localeGaps']=[row for row in review['localeGaps'] if row['missing'] and gap_key(row) not in excluded[row['kind']+'s']]
    review['aliasReview']=[row for row in review['aliasReview'] if row['unit'] not in excluded['units'] and row['unit'] not in manual.get('translations',{}).get('units',{}) and row['unit']!=manual.get('compound')]
    # Include gaps for manually localized entries without any other language match.
    for kind, entries in manual.get('translations',{}).items():
        for key in entries:
            if key not in source_keys_by_kind[kind]: continue
            missing=[cc for cc in ('kr','en','tw') if not trans[kind][key].get(cc)]
            if kind=='stages':
                category,mp,name=key.split('|',2)
                row={'kind':'stage','category':category,'map':mp,'name':name,'missing':missing}
            else: row={'kind':kind[:-1],'name':key,'missing':missing}
            if missing and not any(x['kind']==row['kind'] and gap_key(x)==key for x in review['localeGaps']): review['localeGaps'].append(row)
    valid=[r for r in records if not (int(r['slots'])==11 and r['url']=='未出')]
    before={cc:sum(not r['names'].get(cc) for r in valid) for cc in ('kr','en')}
    after={cc:sum(not r['names'].get(cc) and not trans['stages'].get('|'.join((r['category'],r['map'],r['stage'])),{}).get(cc)
                  for r in valid) for cc in ('kr','en')}
    unique_stages = {'|'.join((r['category'],r['map'],r['stage'])):r for r in valid}
    coverage = {
        'maps': {cc:sum(bool(x.get(cc)) for x in trans['maps'].values()) for cc in ('kr','en','tw')},
        'stages': {cc:sum(bool(r.get('names',{}).get(cc) or trans['stages'].get(k,{}).get(cc))
                           for k,r in unique_stages.items()) for cc in ('kr','en','tw')},
        'stageRows': {cc:sum(bool(r.get('names',{}).get(cc) or trans['stages'].get(
                '|'.join((r['category'],r['map'],r['stage'])),{}).get(cc))
                for r in valid) for cc in ('kr','en','tw')},
        'units': {cc:sum(bool(x.get(cc)) for x in trans['units'].values()) for cc in ('ja','kr','en','tw')},
    }
    result['report']={'source':'https://github.com/JarJarBlink/JDB',
                      'generatedUtc':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime()),
                      'rows':len(records),'mapCount':len(grouped),'unitCount':len(source_units),
                      'stageCount':len(source_keys),'recordedStageCount':len(unique_stages),
                      'manualVersion':manual.get('version'), 'excludedCount':{k:len(v & source_keys_by_kind[k]) for k,v in excluded.items()},
                      'mapsMatched':len(trans['maps']),'stagesMatched':len(trans['stages']),
                      'unitsMatched':len(trans['units']),'before':before,'after':after,'coverage':coverage,
                      'reviewCount':{k:len(v) for k,v in review.items()}}
    result['unitFamilies'] = {}
    for key, match in meta['units'].items():
        if 'id' in match:
            family = catalog.official_family(match['id'], by_id, usable)
            if family:
                result['unitFamilies'][key] = family
    return result


def attach_catalog(out, udata, prior, sources):
    seed, denied = catalog.seed_data()
    regions = {cc: {int(row['id']): row for row in udata[cc]} for cc in CC}
    families = {uid: f for uid in set().union(*regions.values())
                if (f := catalog.official_family(uid, regions, usable))}
    previous = prior.get('unitCatalog', {})
    # A source outage must never reintroduce an already rejected seed entry.
    if sources is None:
        if not previous:
            raise RuntimeError('Cannot initialize a catalog without acquisition evidence')
        entries = {key: catalog.merge_family(old, families[old['id']]) if old['id'] in families else old
                   for key, old in previous.items()}
        report = prior['report']['catalog']
        pending = prior['review']['catalog']
    else:
        entries, report, pending = catalog.compile_catalog(families, seed, previous, denied, sources)
    if len(entries) < max(300, len(previous) * .92):
        raise RuntimeError('Unexpected catalog shrinkage, retaining last good snapshot')
    out['unitCatalog'] = entries
    out['report']['catalog'] = report
    out['review']['catalog'] = pending
    out['report']['reviewCount']['catalog'] = len(pending)
    for key, family in out['unitFamilies'].items():
        entry = entries.get('catalog:' + str(family['id']))
        if entry:
            out['unitFamilies'][key] = entry


def save_report(out):
    # Avoid a commit (and redundant client refresh) for a timestamp alone.
    path = ROOT/'jdb-translations.json'
    if path.exists():
        previous = json.loads(path.read_text(encoding='utf-8'))
        previous['report']['generatedUtc'] = out['report']['generatedUtc']
        if previous == out and all((ROOT / f).exists() for f in ('jdb-report.json', 'jdb-review.csv')):
            return
    path.write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    (ROOT/'jdb-report.json').write_text(json.dumps(out['report'],ensure_ascii=False,indent=2),encoding='utf-8')
    with (ROOT/'jdb-review.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f, lineterminator='\n')
        w.writerow(['type','category','map','name','reason','candidates'])
        for t in out['review']:
            for row in out['review'][t]:
                w.writerow([t,row.get('category',''),row.get('map',''),row.get('stage',row.get('unit',row.get('name',''))),
                            row.get('reason','/'.join(row.get('missing',[]))),
                            json.dumps(row.get('candidates',[]),ensure_ascii=False)])


def run():
    data=json.loads((ROOT/'data.json').read_text(encoding='utf-8'))
    prior=json.loads((ROOT/'jdb-translations.json').read_text(encoding='utf-8'))
    revision=jdb_revision()
    def read_jdb(cc, path):
        return download(cc, path, revision)
    def fetch(cc):
        shared=read_jdb(cc,'MapData/_shared.json')
        units=read_jdb(cc,'UnitData/search.json')
        if shared.get('v')!=1 or not isinstance(shared.get('files'),dict) or not isinstance(units,list):
            raise ValueError('Unknown JDB data schema for '+cc)
        return cc,shared['files'],units
    with ThreadPoolExecutor(max_workers=4) as pool:
        items=list(pool.map(fetch,CC))
    file_map={cc:f for cc,f,_ in items}
    udata={cc:u for cc,_,u in items}
    aliases=json.loads((ROOT/'jdb-unit-aliases.json').read_text(encoding='utf-8'))
    alias_reviews=json.loads((ROOT/'jdb-alias-review.json').read_text(encoding='utf-8'))
    map_aliases=json.loads((ROOT/'jdb-map-aliases.json').read_text(encoding='utf-8'))
    stage_aliases=json.loads((ROOT/'jdb-stage-aliases.json').read_text(encoding='utf-8'))
    manual=json.loads((ROOT/'manual-review.json').read_text(encoding='utf-8'))
    output=build(data['records'],file_map,udata,aliases,alias_reviews,map_aliases,stage_aliases,manual,prior)
    if len(data['records']) > 1000 and any(len(map_names(file_map[cc],cc)) < 300 or
            sum(any(usable(f.get('name')) and f.get('valid') is not False for f in u.get('forms',[]))
                for u in udata[cc]) < 600 for cc in CC):
        raise RuntimeError('Incomplete regional feed, retaining the previous snapshot')
    if len(data['records']) > 1000 and (output['report']['mapsMatched'] < 300 or
              output['report']['stagesMatched'] < 900 or output['report']['unitsMatched'] < 80):
        raise RuntimeError('JDB matches fell below baseline; preserving previous translations')
    try:
        sources = catalog.acquisition(CC, read_jdb, read_url)
    except (OSError, RuntimeError, ValueError, KeyError) as exc:
        print(f'::warning::New unit eligibility deferred. Existing labels will still refresh. {exc}')
        sources = None
    attach_catalog(output, udata, prior, sources)
    save_report(output)
    print(json.dumps(output['report'],ensure_ascii=False,indent=2))

if __name__=='__main__':
    run()
