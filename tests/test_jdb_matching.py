import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from build_jdb_translations import build,normalize


def dataset():
    langs={'ja':('伝説のはじまり','大地を揺るがす','ネコ','ネコモヒカン'),
           'kr':('전설의 시작','대지를 흔들다','고양이','고양이 모히칸'),
           'en':('The Legend Begins','Earthshaker','Cat','Mohawk Cat'),
           'tw':('傳說的開始','天搖地動','貓咪','摩西根貓')}
    files={};units={}
    for cc,(m,s,u0,u1) in langs.items():
        sep=',' if cc=='ja' else '|'
        suffix={'ja':'ja','kr':'ko','en':'en','tw':'tw'}[cc]
        files[cc]={
          'static/data/'+cc+'/resLocal/Map_Name.csv':'0'+sep+m+'\n',
          'static/data/'+cc+'/resLocal/StageName_RN_'+suffix+'.csv':s+sep+'＠\n'
        }
        units[cc]=[{'id':0,'forms':[{'name':u0},{'name':u1}]}]
    record={'category':'旧レ','map':'伝説のはじまり','stage':'大地を揺るがす','slots':1,
            'url':'https://example.com','names':{'jp':'大地を揺るがす'},'units':['ネコ','モヒ','ムート']}
    return files,units,[record]


def test_exact_and_verified_alias():
    files,units,records=dataset()
    result=build(records,files,units,aliases={'モヒ':[0,1]})
    assert result['translations']['maps']['伝説のはじまり']['kr']=='전설의 시작'
    assert result['translations']['stages']['旧レ|伝説のはじまり|大地を揺るがす']['tw']=='天搖地動'
    assert result['translations']['units']['ネコ']['en']=='Cat'
    assert result['translations']['units']['モヒ']['kr']=='고양이 모히칸'
    assert 'ムート' not in result['translations']['units']
    assert result['report']['after']['kr']==0


def test_normalize_and_duplicate_map_ambiguity():
    assert normalize('警戒 Lv.10') == normalize('警戒Lv．10')
    files,units,records=dataset()
    for cc in files:
        key=next(k for k in files[cc] if k.endswith('Map_Name.csv'))
        sep=',' if cc=='ja' else '|'
        name=files[cc][key].split(sep,1)[1].strip()
        files[cc][key]+= '1'+sep+name+'\n'
        skey=next(k for k in files[cc] if 'StageName_' in k)
        files[cc][skey]+='different stage'+sep+'＠\n'
    result=build(records,files,units)
    assert result['translations']['maps']['伝説のはじまり']['kr']=='전설의 시작'
    assert result['translations']['stages']['旧レ|伝説のはじまり|大地を揺るがす']['en']=='Earthshaker'



def test_partial_locale_and_source_integrity():
    import copy
    files,units,records=dataset()
    before=copy.deepcopy(records)
    files['kr']['static/data/kr/resLocal/StageName_RN_ko.csv']='＠|\n'
    files['en']['static/data/en/resLocal/StageName_RN_en.csv']='＠|\n'
    units['kr'][0]['forms'][0]['name']=''
    units['en'][0]['forms'][0]['name']=''
    out=build(records,files,units)
    key='旧レ|伝説のはじまり|大地を揺るがす'
    assert out['translations']['stages'][key]['tw']=='天搖地動'
    assert out['translations']['stages'][key].get('kr') is None
    assert out['translations']['units']['ネコ']['tw']=='貓咪'
    assert out['translations']['units']['ネコ'].get('en') is None
    assert out['report']['coverage']['stages']['kr']==0
    assert out['report']['coverage']['stages']['tw']==1
    assert records==before, 'Matcher must never modify the original sheet records'
    assert out['review']['localeGaps'], 'Missing locales must be made visible'


def test_missing_parent_map_is_reviewed():
    files,units,records=dataset()
    records[0]['map']='まだ未登録'
    records[0]['stage']='どこにもない'
    out=build(records,files,units)
    assert not out['translations']['stages']
    assert any(x.get('stage')=='どこにもない' and 'parent map' in x.get('reason','') for x in out['review']['stages'])


def test_global_exact_stage_reuse_does_not_need_map_match():
    files,units,records=dataset()
    records[0]['map']='map-alias-missing'
    out=build(records,files,units)
    key='旧レ|map-alias-missing|大地を揺るがす'
    assert out['translations']['stages'][key]['kr']=='대지를 흔들다'
    assert out['meta']['stages'][key]['rule']=='global-identical-jp-stage'


def test_ex_suffix_preserved_in_localized_name():
    files,units,records=dataset()
    records[0]['map']='old-legend-special-mode'
    records[0]['stage']='大地を揺るがす[EX]'
    out=build(records,files,units)
    key='旧レ|old-legend-special-mode|大地を揺るがす[EX]'
    assert out['translations']['stages'][key]['kr']=='대지를 흔들다[EX]'
    assert out['translations']['stages'][key]['en']=='Earthshaker[EX]'
    assert out['translations']['stages'][key]['ja']=='大地を揺るがす[EX]'


def test_conflicting_global_locale_is_not_forced():
    files,units,records=dataset()
    records[0]['map']='map-unknown'
    for cc in files:
        map_key=next(x for x in files[cc] if x.endswith('Map_Name.csv'))
        stage_key=next(x for x in files[cc] if 'StageName_RN_' in x)
        sep=',' if cc=='ja' else '|'
        files[cc][map_key]+='1'+sep+'different map\n'
        files[cc][stage_key]+= ('대지를 흔들다 (별개)' if cc=='kr' else
             '大地を揺るがす' if cc=='ja' else
             'Alternative Earthshaker' if cc=='en' else '不同的天搖地動')+sep+'＠\n'
    out=build(records,files,units)
    assert '旧レ|map-unknown|大地を揺るがす' not in out['translations']['stages']


def test_reviewed_nickname_metadata_without_count_grouping():
    files,units,records=dataset()
    out=build(records,files,units,aliases={'モヒ':[0,1]},alias_reviews={'モヒ':'only a nickname'})
    assert out['translations']['units']['モヒ']['en']=='Mohawk Cat'
    assert out['meta']['units']['モヒ']['nameIndex']==1
    assert len(out['review']['aliasReview'])==1



def test_chapter_zombie_name_tables():
    from build_jdb_translations import stage_parts
    files,units,records=dataset()
    for cc in ('ja','kr','en','tw'):
        suffix='ko' if cc=='kr' else cc
        sep=',' if cc=='ja' else '|'
        files[cc][f'static/data/{cc}/resLocal/StageName2_{suffix}.csv']='火星'+sep+'\nビッグバン'+sep+'\n' if cc=='ja' else ('화성'+sep+'\n빅뱅'+sep+'\n' if cc=='kr' else ('Mars'+sep+'\nBig Bang'+sep+'\n' if cc=='en' else '火星'+sep+'\n大霹靂'+sep+'\n'))
    records[0]['map']='宇宙編3章ゾンビ';records[0]['stage']='ビッグバン'
    for cc in files:
        key=next(k for k in files[cc] if k.endswith('Map_Name.csv'))
        sep=',' if cc=='ja' else '|'
        files[cc][key]+=f'22002{sep}'+{'ja':'宇宙編第3章（ゾンビ）','kr':'우주편 제3장 (좀비)','en':'Cats of the Cosmos Ch. 3 (Zombie)','tw':'宇宙篇第3章（不死生物）'}[cc]+'\n'
    out=build(records,files,units,map_aliases={'宇宙編3章ゾンビ':22002})
    key='旧レ|宇宙編3章ゾンビ|ビッグバン'
    assert out['translations']['maps']['宇宙編3章ゾンビ']['kr']=='우주편 제3장 (좀비)'
    assert out['translations']['stages'][key]['kr']=='빅뱅'
    assert out['translations']['stages'][key]['en']=='Big Bang'


def test_curated_japanese_kanji_variant_uses_exact_verified_id():
    files,units,records=dataset()
    records[0]['map']='ネコムート大試練';records[0]['stage']='本能開放への道'
    for cc in files:
        sep=',' if cc=='ja' else '|'
        suffix='ko' if cc=='kr' else cc
        key=next(k for k in files[cc] if k.endswith('Map_Name.csv'))
        new_name={'ja':'ネコムート大試練','kr':'고양이 무트의 대시련','en':"Bahamut Cat's Trial",'tw':'姆特貓大試煉'}[cc]
        files[cc][key]+=f'1395{sep}{new_name}\n'
        stagekey=f'static/data/{cc}/resLocal/StageName_RS_{suffix}.csv'
        old=files[cc].get(stagekey,'').splitlines()
        old.extend(['＠'+sep]*(395-len(old)))
        old.append({'ja':'本能解放への道','kr':'본능 해방의 길','en':'Journey to Talent','tw':'本能解放之路'}[cc]+sep+'＠')
        files[cc][stagekey]='\n'.join(old)+'\n'
    key='旧レ|ネコムート大試練|本能開放への道'
    out=build(records,files,units,stage_aliases={key:[1395,0]})
    assert out['translations']['stages'][key]['kr']=='본능 해방의 길'
    assert out['meta']['stages'][key]['rule']=='curated-stage-alias'


def test_locale_consensus_keeps_safe_languages_only():
    from build_jdb_translations import locale_consensus
    v=[{'names':{'ja':'試験','kr':'동일','en':'Same','tw':'測試'}},
       {'names':{'ja':'試験','kr':'동일','en':'Same','tw':'不同'}}]
    out=locale_consensus(v)
    assert out['kr']=='동일' and out['en']=='Same'
    assert 'tw' not in out

if __name__=='__main__':
    test_exact_and_verified_alias()
    test_normalize_and_duplicate_map_ambiguity()
    test_partial_locale_and_source_integrity()
    test_missing_parent_map_is_reviewed()
    test_global_exact_stage_reuse_does_not_need_map_match()
    test_ex_suffix_preserved_in_localized_name()
    test_conflicting_global_locale_is_not_forced()
    test_reviewed_nickname_metadata_without_count_grouping()
    test_chapter_zombie_name_tables()
    test_curated_japanese_kanji_variant_uses_exact_verified_id()
    test_locale_consensus_keeps_safe_languages_only()
    print('PASS: JDB Python matcher (11 cases)')


if __name__=='__main__':
    files, units, records = dataset()
    units['ja'].append({'id':99,'forms':[{'name':'ネコ店長＆ネコ店員'}]})
    records[0]['units']=['店長']
    result=build(records,files,units,aliases={'店長':[99,0]})
    assert result['translations']['units']['店長']['ja']=='ネコ店長＆ネコ店員'
    assert result['report']['coverage']['units']['ja']==1
    print('PASS: Japanese-only official unit name')
