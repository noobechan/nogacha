'use strict';
// Match sync_sheet.py. Only commit when every original sheet tab has passed validation.
const SheetSource=(()=>{
 const source='https://docs.google.com/spreadsheets/d/12bhVk1tfC9N-U2eU9xie-XoW2gw85acQAukR-W2k3KY';
 const gids={'旧レ':1209456375,'真レ':1913066504,'零レ':588557375,'塔':1096806616,'降臨':289308723,'強襲':1741395133,'超獣':65109993,'開眼':1184677509,'コラボ':1480890968,'他':770089735};
 function csv(text){
  if(/^\s*</.test(text))throw Error('Sheet is unavailable');
  const rows=[];let row=[],field='',quoted=false;
  text=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  for(let i=0;i<text.length;i++){
   const ch=text[i];
   if(ch==='"'){
    if(quoted&&text[i+1]==='"'){field+='"';i++}
    else quoted=!quoted;
   }else if(!quoted&&(ch===','||ch==='\n')){
    row.push(field);field='';
    if(ch==='\n'){rows.push(row);row=[]}
   }else field+=ch;
  }
  if(quoted)throw Error('Truncated CSV');
  if(row.length||field)rows.push([...row,field]);
  return rows;
 }
 function parse(tab,rows){
  // Sheets' JSON endpoint can retain empty spacer rows omitted from the CSV export.
  rows=rows.filter(row=>row?.some(v=>String(v??'').trim()));
  const header=rows[0]?.map(v=>String(v??'').trim())||[],blocks=[],records=[];
  const locale=header.findIndex((v,i)=>v==='Chinese'&&header[i+1]==='English'&&header[i+2]==='Korean');
  header.forEach((v,i)=>{
   if(v==='マップ'&&header[i+1]==='冠'&&['ステージ','マップ'].includes(header[i+2])&&header[i+3]==='枠')blocks.push(i);
  });
  if(!blocks.length)throw Error('Missing columns in '+tab);
  const mapNames=[];
  for(let i=1;i<rows.length;i++){
   const value=j=>String(rows[i]?.[j]??'').trim();
   blocks.forEach((b,k)=>{
    if(value(b))mapNames[k]=value(b);
    const map=mapNames[k],stage=value(b+2),slots=value(b+3);
    if(!stage||!map||!/^\d+(?:\.0+)?$/.test(slots))return;
    const names={jp:stage};
    if(locale>=0){
     if(value(locale+1))names.en=value(locale+1);
     if(value(locale+2))names.kr=value(locale+2);
    }
    const units=[];
    for(let col=b+5;col<=b+9;col++)units.push(...value(col).split(/[,，]/).map(u=>u.trim()).filter(Boolean));
    records.push({id:tab+'-'+(i+1)+'-'+k,category:tab,map,stage,crown:value(b+1)||'1',slots:+slots,
     url:value(b+4),units,date:value(b+10),player:value(b+11),names,subCategory:['コラボ','他'].includes(tab)?value(0):'',
     sourceRow:i+1,sourceBlock:k});
   });
  }
  if(!records.length)throw Error('Empty sheet '+tab);
  return records;
 }
 // Public visualization endpoint fallback for browsers blocking cross-origin CSV downloads.
 let sequence=0;
 function table(tab){
  return new Promise((resolve,reject)=>{
   const callback='ngcTable'+Date.now()+'_'+(++sequence),script=document.createElement('script');
   const finish=()=>{clearTimeout(timer);script.remove();delete window[callback]};
   const fail=()=>{finish();reject(Error('Could not load '+tab))};
   const timer=setTimeout(fail,14000);
   window[callback]=result=>{
    const t=result?.table;
    if(result.status!=='ok'||!Array.isArray(t?.rows)||!Array.isArray(t.cols)){fail();return}
    finish();
    resolve([t.cols.map(col=>col.label),...t.rows.map(row=>row.c?.map(cell=>cell?.f??cell?.v??'')||[])]);
   };
   script.onerror=fail;script.referrerPolicy='no-referrer';
   script.src=source+'/gviz/tq?'+new URLSearchParams({gid:gids[tab],headers:'1',tqx:'out:json;responseHandler:'+callback,_:Date.now()});
   document.head.append(script);
  });
 }
 async function read(tab){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
  try{
   const q=new URLSearchParams({sheet:tab,tqx:'out:csv',headers:'1',_:Date.now()});
   const res=await fetch(source+'/gviz/tq?'+q,{cache:'no-store',credentials:'omit',signal:controller.signal});
   if(res.ok)return parse(tab,csv(await res.text()));
  }catch(_){}finally{clearTimeout(timer)}
  return parse(tab,await table(tab));
 }
 async function load(tabs,previous,validate){
  const stamp=new Date().toISOString();
  const groups=await Promise.all(tabs.map(read));
  const data={updated:stamp,records:groups.flat(),source:source+'/edit',stats:{},direct:true};
  tabs.forEach((t,i)=>{
   data.stats[t]=groups[i].length;
   if(groups[i].length<previous.filter(r=>r.category===t).length*.9)throw Error('Incomplete tab '+t);
  });
  if(!validate(data))throw Error('Invalid public sheet');
  return data;
 }
 return {load,parse,csv};
})();
if(typeof module!=='undefined')module.exports=SheetSource;
