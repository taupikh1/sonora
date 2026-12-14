// JSON Backup/Restore (with strict settings & metadata sanitization) and M3U playlist import.
import * as S from './storage.js';
import * as D from './dsp.js';
import {ui,hooks,st,toast,HEX_COLOR,THEMES,SPEEDS,applyTheme,applySpeed,refreshCfg,dspOn,sync} from './state.js';
import {ok} from './modals.js';

const SAFE_ID=/^[a-zA-Z0-9_-]{8,64}$/;
const safeId=id=>{const s=String(id??'');return SAFE_ID.test(s)?s:crypto.randomUUID()};
const ALLOWED_SETTINGS=new Set(['theme','themeMode','accent','accentCustom','art','sort','reduce','autoresume','rempos','resume','dsp_eq','dsp_rg','eq_bands','eq_name','eq_pre','eq_profiles','viz','viz_mode','xf','gapless','bp','speed','repeat','shuffle']);
const ACCENTS=new Set(['coral','blue','purple','green','orange','custom']);
const SORTS=new Set(['added','title','artist']);
const RG_MODES=new Set(['off','track','album']);
const VIZ_MODES=new Set(['spec','wave']);
const XF_VALS=new Set(['0','3','6','10']);
const REP_VALS=new Set(['off','all','one']);
const BOOL_KEYS=new Set(['art','reduce','autoresume','rempos','resume','dsp_eq','viz','gapless','bp','shuffle']);
const FORBID_PROTO=new Set(['__proto__','constructor','prototype']);
const SKIPKEY=new Set(['dsp_note','alog','lp','wh']);

const cleanEqBands=a=>{
  if(!Array.isArray(a)||a.length!==10)return null;
  const o=[];for(const x of a){const n=+x;if(!Number.isFinite(n)||n<-12||n>12)return null;o.push(Math.round(n*2)/2)}
  return o;
};

export function cleanSetting(k,v){
  if(!ALLOWED_SETTINGS.has(k)||typeof v!=='string'||v.length>=8000)return null;
  if(BOOL_KEYS.has(k))return v==='0'||v==='1'?v:null;
  if(k==='theme'||k==='themeMode')return THEMES.has(v)?v:null;
  if(k==='accent')return ACCENTS.has(v)?v:null;
  if(k==='accentCustom')return HEX_COLOR.test(v)?v:null;
  if(k==='sort')return SORTS.has(v)?v:null;
  if(k==='dsp_rg')return RG_MODES.has(v)?v:null;
  if(k==='viz_mode')return VIZ_MODES.has(v)?v:null;
  if(k==='xf')return XF_VALS.has(v)?v:null;
  if(k==='repeat')return REP_VALS.has(v)?v:null;
  if(k==='speed'){const n=+v;return Number.isFinite(n)&&SPEEDS.includes(n)?String(n):null}
  if(k==='eq_name'){const s=v.trim();return s&&s.length<=60?s:null}
  if(k==='eq_pre'){const n=+v;return Number.isFinite(n)&&n>=-12&&n<=6?String(n):null}
  if(k==='eq_bands'){try{const b=cleanEqBands(JSON.parse(v));return b?JSON.stringify(b):null}catch{return null}}
  if(k==='eq_profiles'){
    try{
      const raw=JSON.parse(v);if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
      const out={};let cnt=0;
      for(const[nm,val]of Object.entries(raw)){
        if(cnt>=50)break;
        if(FORBID_PROTO.has(nm)||!nm.trim()||nm.length>60||!val||typeof val!=='object'||Array.isArray(val))continue;
        const b=cleanEqBands(val.b);if(!b)continue;
        const p=val.p==null?0:+val.p;if(!Number.isFinite(p)||p<-12||p>6)continue;
        out[nm]={b,p};cnt++;
      }
      if(Object.keys(raw).length&&!cnt)return null;
      return JSON.stringify(out);
    }catch{return null}
  }
  return null;
}

export function buildBackup(){
  const ls={};
  for(let i=0;i<localStorage.length;i++){
    const k=localStorage.key(i);
    if(!SKIPKEY.has(k)&&ALLOWED_SETTINGS.has(k))ls[k]=localStorage.getItem(k);
  }
  return{
    app:'sonora',version:2,created:new Date().toISOString(),
    tracks:[...st.lib.values()].map(({cover,ovCover,info,...t})=>t),
    playlists:ui.pls.map(({id,name,ids})=>({id,name,ids})),
    settings:ls
  };
}

const cleanOv=o=>{
  if(!o||typeof o!=='object')return null;
  const r={};for(const k of['title','artist','album','genre','year'])if(typeof o[k]==='string')r[k]=o[k].slice(0,120);
  return Object.keys(r).length?r:null;
};

export async function restoreBackup(txt){
  let d;try{d=JSON.parse(txt)}catch{return toast('Gagal: file bukan JSON yang valid.')}
  if(!d||d.app!=='sonora'||!Array.isArray(d.tracks)||!Array.isArray(d.playlists))return toast('Gagal: ini bukan file backup SONORA.');
  const key=t=>t.fname+'|'+t.size,have=new Map([...st.lib.values()].map(t=>[key(t),t])),map=new Map();
  let n=0,miss=0;
  for(const b of d.tracks){
    const t=b&&have.get(key(b));if(!t){miss++;continue}
    map.set(b.id,t.id);
    const m={};
    for(const k of['title','artist','album','genre','year','played','plays','lrc'])
      if(typeof b[k]==='string'&&b[k]||(k==='played'||k==='plays')&&typeof b[k]==='number')
        m[k]=typeof b[k]==='string'?b[k].slice(0,k==='lrc'?2e5:200):b[k];
    const c={...t,...m,fav:!!b.fav};const ov=cleanOv(b.ov);if(ov)c.ov=ov;
    await S.put('tracks',c);st.lib.set(c.id,c);n++;
  }
  let np=0;const cur=new Map(ui.pls.map(p=>[p.id,p]));
  for(const p of d.playlists){
    if(!p||typeof p.name!=='string'||!Array.isArray(p.ids))continue;
    const pid=safeId(p.id),ids=p.ids.map(i=>map.get(i)).filter(Boolean),ex=cur.get(pid)||ui.pls.find(x=>x.name===p.name);
    await S.put('playlists',ex?{...ex,ids:[...new Set([...ex.ids,...ids])]}:{id:pid,name:String(p.name).slice(0,60),ids});np++;
  }
  ui.pls=await S.all('playlists');hooks.syncPls?.(ui.pls);
  let setN=0;
  if(d.settings&&typeof d.settings==='object'&&await ok('Pulihkan juga pengaturan (tema, EQ, kecepatan, dll)?')){
    for(const[k,v]of Object.entries(d.settings)){const cv=cleanSetting(k,v);if(cv!==null){localStorage.setItem(k,cv);setN++}}
    const spv=+(localStorage.getItem('speed')||1);ui.speed=SPEEDS.includes(spv)?spv:1;
    applyTheme();applySpeed();refreshCfg();
  }
  hooks.render();hooks.drawTrack();
  toast(`${n} lagu dan ${np} playlist dipulihkan${setN?', pengaturan dipulihkan':''}.${miss?` ${miss} lagu belum ada di library: impor file audionya lalu pulihkan lagi.`:''}`,miss?9000:5000);
  if(setN&&dspOn()!==D.active())sync();
}

export function importM3u(){
  const i=document.createElement('input');i.type='file';i.accept='.m3u,.m3u8,audio/x-mpegurl,text/plain';
  i.onchange=async()=>{
    const f=i.files[0];if(!f)return;
    const dec=s=>{try{return decodeURIComponent(s)}catch{return s}};
    const ln=(await f.text()).split(/\r?\n/).map(s=>s.trim()).filter(s=>s&&!s.startsWith('#'));
    const by=new Map([...st.lib.values()].map(t=>[(t.fname||'').toLowerCase(),t.id]));
    const ids=[...new Set(ln.map(s=>by.get(dec(s.split(/[\\/]/).pop()).toLowerCase())).filter(Boolean))];
    if(!ids.length)return toast('Gagal: tidak ada lagu di m3u yang cocok dengan pustaka (dicocokkan lewat nama file).');
    await S.put('playlists',{id:crypto.randomUUID(),name:f.name.replace(/\.[^.]+$/,'').slice(0,60),ids});
    ui.pls=await S.all('playlists');hooks.syncPls?.(ui.pls);hooks.render();
    toast(`${ids.length} dari ${ln.length} lagu cocok.`);
  };
  i.click();
}
