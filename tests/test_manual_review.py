import json,sys,csv
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from test_jdb_matching import dataset
from build_jdb_translations import build
m=json.loads((ROOT/'manual-review.json').read_text())
assert json.loads((ROOT/'manual-review.js').read_text().removeprefix('window.NogachaManualReview = ').strip().removesuffix(';'))==m
rows=list(csv.DictReader((ROOT/'manual-review-audit.csv').open(encoding='utf-8-sig')))
assert len(rows)==56
for kind,expected in [('stages',19),('maps',8),('units',1)]:
 assert len(m['translations'][kind])==expected
 assert not set(m['translations'][kind])&set(m['excluded'][kind])
files,units,records=dataset()
for key in list(m['translations']['stages'])+m['excluded']['stages']:
 cat,mp,stage=key.split('|',2)
 records.append(dict(category=cat,map=mp,stage=stage,slots=2,url='x',names={'jp':stage},units=[]))
for mp in list(m['translations']['maps'])+m['excluded']['maps']:
 records.append(dict(category='他',map=mp,stage='test',slots=2,url='x',names={'jp':'test'},units=[]))
records[0]['units']+=['タマゴ',m['compound'],*m['excluded']['units']]
out=build(records,files,units,manual=m)
for kind,entries in m['translations'].items():
 for k,v in entries.items(): assert out['translations'][kind][k]['kr']==v['kr'],k
assert out['report']['excludedCount']=={'maps':5,'stages':17,'units':5}
assert out['report']['unitCount']==16 # 3 fixture + 1 egg + 7 split + 5 excluded
assert m['compound'] not in [r['unit'] for r in out['review']['units']]
assert 'ごろにゃん' in [r['unit'] for r in out['review']['units']]
assert all(r['unit'] not in m['excluded']['units'] for r in out['review']['units'])
assert all('|'.join((r['category'],r['map'],r['stage'])) not in m['excluded']['stages'] for r in out['review']['stages'])
assert all(r['map'] not in m['excluded']['maps'] for r in out['review']['maps'])
print('PASS: all 28 supplied names, 27 exemptions, 7-way split and JSON/JS parity')
