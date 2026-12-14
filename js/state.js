// Shared UI state, theme, cover URL cache, and DSP/speed helpers (leaf UI module, no circular imports).
import * as E from './audio-engine.js';
import * as D from './dsp.js';
import {esc,hue} from './utils.js';

export const {st,audio}=E;
export const $=s=>document.querySelector(s);
export const L=k=>localStorage.getItem(k);
export const W=(k,v)=>localStorage.setItem(k,v);
export const set=(s,v)=>{$(s).textContent=v};

export const SPEEDS=[0.5,0.75,1,1.25,1.5,1.75,2];
const _sp0=+(localStorage.getItem('speed')||1);

export const ui={
  appVer:'SONORA 1.15',
  nav:'home',grp:null,loaded:false,tab:'songs',q:'',plOpen:null,pls:[],
  seeking:false,timer:null,timerEnd:0,lastSave:0,lastLp:0,
  speed:SPEEDS.includes(_sp0)?_sp0:1,
  usage:'...',vColor:'#FF6F61'
};

// Late-bound callbacks populated by app.js to avoid circular imports across UI modules.
export const hooks={render(){},drawTrack(){},drawState(){},ensureInfo:async()=>null,saveTrack:async()=>{}};

export const toast=(m,ms=4000)=>{
  const t=$('#toast');t.textContent=m;t.dataset.k=/^(Gagal|Tidak)/.test(m)?'err':'';
  t.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove('on'),ms);
};

export const URL_MAX=250;
export const urls=new Map();
export const curl=t=>{
  if(!t?.cover)return null;
  const ex=urls.get(t.id);
  if(ex){urls.delete(t.id);urls.set(t.id,ex);return ex}
  if(urls.size>=URL_MAX){
    const cid=st.cur()?.id;
    for(const[k,u]of urls){if(k!==cid){URL.revokeObjectURL(u);urls.delete(k);if(urls.size<URL_MAX)break}}
  }
  const u=URL.createObjectURL(t.cover);urls.set(t.id,u);return u;
};
st.art=curl;
export const dropUrl=id=>{const u=urls.get(id);if(u)URL.revokeObjectURL(u);urls.delete(id)};
export const cover=t=>L('art')!=='0'&&curl(t)?`<img class="cv" src="${curl(t)}" alt="" loading="lazy" decoding="async">`:`<div class="cv" style="--h:${hue(t.title+t.artist)}">${esc((t.title[0]||'♪').toUpperCase())}</div>`;

export const IC={
  play:'M8 5v14l11-7z',
  pause:'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z',
  heart:'M12 20.5S3.5 15.4 3.5 9.2C3.5 6.4 5.6 4.5 8 4.5c1.6 0 3 .8 4 2.2 1-1.4 2.4-2.2 4-2.2 2.4 0 4.5 1.9 4.5 4.7 0 6.2-8.5 11.3-8.5 11.3z',
  rep:'M17 3l4 4-4 4M3 11V9.5A2.5 2.5 0 0 1 5.5 7H21M7 21l-4-4 4-4M21 13v1.5a2.5 2.5 0 0 1-2.5 2.5H3'
};
export const svg=(d,f)=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="${f?'currentColor':'none'}" stroke="currentColor" stroke-width="${f?1.4:1.9}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;

export const A=[['coral','#FF6F61'],['blue','#3D8BFF'],['purple','#9B6BFF'],['green','#2FC77A'],['orange','#FF9F2E']];
export const HEX_COLOR=/^#[0-9a-f]{6}$/i;
export const THEMES=new Set(['dark','light','amoled','system']);
export const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.substr(i,2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
export function applyTheme(){
  const rawM=L('themeMode')||L('theme')||'system',m=THEMES.has(rawM)?rawM:'system',
    r=m==='system'?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):m,
    ac=L('accent')==='custom'&&HEX_COLOR.test(L('accentCustom')||'')?L('accentCustom'):(A.find(a=>a[0]===L('accent'))||A[0])[1],
    d=document.documentElement;
  d.dataset.theme=r;d.style.setProperty('--ac',ac);ui.vColor=ac;
  d.style.setProperty('--on',lum(ac)>.18?'#101116':'#fff');
  d.dataset.motion=L('reduce')==='1'?'off':'';
  document.querySelector('meta[name=theme-color]').content={light:'#F5F5F7',amoled:'#000',dark:'#0E0F13'}[r]||'#0E0F13';
}

export const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
export const bpOn=()=>localStorage.getItem('bp')==='1';
export const bpStatus=()=>!bpOn()?'OFF (normal playback)':ios?'BIT-PERFECT UNAVAILABLE (iOS)':D.active()?'BIT-PERFECT UNAVAILABLE (Web Audio aktif)':'DIRECT PLAYBACK (output hardware tidak bisa diverifikasi)';
export const dspOn=()=>!bpOn()&&(L('dsp_eq')==='1'||L('viz')==='1'||(L('dsp_rg')||'off')!=='off');
export const rgGain=t=>{const m=L('dsp_rg')||'off',r=t?.info?.tags?.rg;if(m==='off'||!r)return 0;const g=m==='album'?(r.album??r.track):r.track;return g==null?0:(r.peak>0?Math.min(g,-20*Math.log10(r.peak)):g)};
export const eqBands=()=>{try{const b=JSON.parse(L('eq_bands'));if(Array.isArray(b)&&b.length===10)return b.map(v=>+v||0)}catch{}return Array(10).fill(0)};
export const eqProfiles=()=>{try{const p=JSON.parse(L('eq_profiles'));return p&&typeof p==='object'?p:{}}catch{return{}}};
export const applyDsp=()=>D.apply({eq:L('dsp_eq')==='1',bands:eqBands(),pre:+L('eq_pre')||0,gain:rgGain(st.cur())});
export const eqSet=(b,p,n)=>{W('eq_bands',JSON.stringify(b));W('eq_pre',p);W('eq_name',n);applyDsp()};
export const sync=()=>{if(dspOn()!==D.active()){toast('Memuat ulang untuk mengganti jalur audio...');setTimeout(()=>location.reload(),1200)}else applyDsp()};
export const refreshCfg=()=>Object.assign(E.cfg,{xf:bpOn()||ios||D.active()?0:+L('xf')||0,gapless:L('gapless')==='1',allow:!ios&&!D.active(),auto:L('autoresume')!=='0'});
export const xfText=()=>ios?'Tidak tersedia di iOS':bpOn()?'Nonaktif (Bit-Perfect)':D.active()?'Nonaktif (Web Audio aktif)':+L('xf')?L('xf')+' detik':'OFF';
export const gapText=()=>st.gap==null?'belum diukur':st.gap<0?`tumpang tindih ${-st.gap} ms`:`jeda ${st.gap} ms`;
export const gaplessText=()=>L('gapless')==='1'?(E.cfg.allow?'ON (2 elemen)':'ON (muat-cepat)')+', '+gapText():'OFF';
export const rgText=r=>!r||(r.track==null&&r.album==null)?'Tidak ada tag di file':[r.track!=null&&`Track ${r.track.toFixed(1)} dB`,r.album!=null&&`Album ${r.album.toFixed(1)} dB`,r.peak>0&&`Peak ${r.peak}`].filter(Boolean).join(' · ');

export const effSpeed=()=>bpOn()?1:ui.speed;
export const fx=v=>+v.toFixed(2)+'x';
export const speedText=short=>bpOn()?'1x (dikunci Bit-Perfect)':fx(ui.speed)+(ui.speed!==1&&!short?' (diproses browser, bukan bit-perfect)':'');
export function applySpeed(){E.setSpeed(effSpeed());const b=$('#sp');if(b){b.textContent=fx(effSpeed());b.classList.toggle('act',effSpeed()!==1)}}
export function setSpeedV(v){ui.speed=v;localStorage.setItem('speed',v);applySpeed();if(ui.nav==='set')hooks.render();if(!$('#np').hidden)toast('Kecepatan '+fx(v))}
