// Modal dialogs, bottom sheets, focus management, audio info, diagnostics, and resume banner.
import * as E from './audio-engine.js';
import * as D from './dsp.js';
import {quality} from './metadata.js';
import {esc,fmt,MIME} from './utils.js';
import {ui,hooks,st,audio,$,L,bpStatus,rgGain,rgText,speedText,xfText,gaplessText,gapText,ios} from './state.js';

let lastFocus=null,lastFocusSel='';
export const saveFocus=()=>{
  const a=document.activeElement;
  if(a instanceof HTMLElement&&!a.closest('#sheet,#dlg')){
    lastFocus=a;
    lastFocusSel=a.id?'#'+CSS.escape(a.id):a.dataset.s?`[data-s="${CSS.escape(a.dataset.s)}"]`:a.dataset.more?`[data-more="${CSS.escape(a.dataset.more)}"]`:'';
  }
};
export const restoreFocus=()=>{
  if(!$('#sheet').hidden||!$('#dlg').hidden)return;
  const t=lastFocus?.isConnected?lastFocus:(lastFocusSel?$(lastFocusSel):null);
  if(t)t.focus();
  lastFocus=null;lastFocusSel='';
};
export const closeSheet=()=>{const s=$('#sheet');s.hidden=true;restoreFocus()};

export const sheet=(title,items)=>{
  saveFocus();const s=$('#sheet');s.hidden=false;
  s.innerHTML=`<div class="card" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h3>${esc(title)}</h3>${items.map((x,i)=>`<button data-i="${i}">${esc(x[0])}</button>`).join('')}<button data-i="x">Tutup</button></div>`;
  s.querySelector('button')?.focus();
  s.onclick=async e=>{
    const b=e.target.closest('button');
    if(e.target===s||b?.dataset.i==='x'){closeSheet();return}
    if(b){s.hidden=true;await items[+b.dataset.i][1]();restoreFocus()}
  };
};

export const infoSheet=(title,rows,note)=>{
  saveFocus();const s=$('#sheet');s.hidden=false;
  s.innerHTML=`<div class="card" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h3>${esc(title)}</h3>${rows.map(r=>r.length<2?`<h4>${esc(r[0])}</h4>`:`<div class="kv"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('')}<p class="note">${esc(note||'')}</p><button data-i="x">Tutup</button></div>`;
  s.querySelector('[data-i=x]')?.focus();
  s.onclick=e=>{if(e.target===s||e.target.dataset.i==='x')closeSheet()};
};

export function dlg(title,val){
  return new Promise(r=>{
    saveFocus();const d=$('#dlg');d.hidden=false;
    d.innerHTML=`<div class="dbox" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h3>${esc(title)}</h3>${val==null?'':`<input id="dv" value="${esc(val)}" maxlength="60" aria-label="${esc(title)}">`}<div class="dbt"><button data-r="0">Batal</button><button class="pri" data-r="1">${val==null?'Ya, lanjutkan':'Simpan'}</button></div></div>`;
    const i=$('#dv');(i||d.querySelector('.pri')).focus();
    const end=v=>{d.hidden=true;restoreFocus();r(v)};
    d.onclick=e=>{const x=e.target.dataset.r;if(x==='0'||e.target===d)end(null);else if(x==='1')end(i?i.value:true)};
    d.onkeydown=e=>{if(e.key==='Escape')end(null);if(e.key==='Enter'&&i)end(i.value)};
  });
}
export const ask=(t,v='')=>dlg(t,v);
export const ok=m=>dlg(m,null);

const NA='Not Available on This Platform',U='Tidak terbaca dari file';
const srcRows=(t,i)=>{
  const Lf=i.lossless,g=i.tags||{};
  return[['File name',t.fname||U],['File extension','.'+t.format],['Codec',i.codec||U],['Container',i.container||U],['Encoding',Lf===true?'Lossless':Lf===false?'Lossy':U],
    ['Sample rate',i.sr?i.sr.toLocaleString('en-US')+' Hz':U],['Bit depth',i.bits?i.bits+'-bit':Lf===false?'Tidak berlaku (lossy)':U],
    ['Bitrate',i.br?Math.round(i.br/1000)+' kbps'+(i.vbr===true?' (VBR, rata-rata)':i.vbr===false?' (CBR)':i.codec==='PCM'?' (konstan)':' (rata-rata file)'):U],
    ['Channels',i.ch?({1:'Mono',2:'Stereo'}[i.ch]||i.ch+' channel'):U],['Duration',i.dur?fmt(i.dur):U],['File size',(t.size/1048576).toFixed(1)+' MB'],
    ['Album artist',g.albumArtist||'-'],['Album',t.album||g.album||'-'],['Track',g.track||'-'],['Disc',g.disc||'-'],['Genre',t.genre||g.genre||'-'],['Year',t.year||g.year||'-'],
    ['Cover art',t.cover?'Ada':'Tidak ada'],['Quality',quality(i)||U],['ReplayGain (tag)',rgText(g.rg)]];
};

export async function audioInfo(t){
  if(!t)return;const i=await hooks.ensureInfo(t)||{};
  infoSheet(t.title,[['SOURCE AUDIO INFORMATION'],...srcRows(t,i),['PLAYBACK OUTPUT INFORMATION'],['Playback engine','HTMLAudioElement'],['Kecepatan putar',speedText()],['Output sample rate',NA],['Playback route',NA],['Bit-perfect status',bpStatus()]],
    'Data dibaca dari header file, bukan dari ekstensi. Aplikasi tidak bisa membuktikan apakah file lossless berasal dari konversi file lossy.');
}

export function outputStatus(){
  const t=st.cur(),i=t?.info||{};
  infoSheet('Audio Output Status',[['SOURCE AUDIO INFORMATION'],['Sample rate',i.sr?i.sr.toLocaleString('en-US')+' Hz':t?U:'-'],['Bit depth',i.bits?i.bits+'-bit':t?U:'-'],['Bitrate',i.br?Math.round(i.br/1000)+' kbps':t?U:'-'],
    ['PLAYBACK OUTPUT INFORMATION'],['Playback engine',D.active()?'HTMLAudioElement + Web Audio API':'HTMLAudioElement (tanpa Web Audio)'],['Kecepatan putar',speedText()],['Output sample rate',NA],['Playback route',NA],['Audio processing',D.active()?'Web Audio aktif':'Tidak ada (jalur langsung)'],['EQ',D.active()&&L('dsp_eq')==='1'?'ON ('+(L('eq_name')||'Flat')+')':'OFF'],['ReplayGain',D.active()&&(L('dsp_rg')||'off')!=='off'?L('dsp_rg')+' ('+rgGain(t).toFixed(1)+' dB)':'OFF'],['Crossfade',xfText()],['Gapless',gaplessText()],['Transisi lagu terakhir',gapText()],['Visualizer',D.active()&&L('viz')==='1'?'ON (Web Audio)':'OFF'],['Bit-perfect status',bpStatus()]],
    ios?'iOS/Safari memproses audio lewat mixer sistem dan bisa me-resample; bit-perfect tidak bisa dijamin atau diverifikasi dari browser.':'Browser/OS tetap bisa me-resample atau mencampur audio di luar kendali aplikasi, sehingga output hardware tidak bisa diverifikasi.');
}

export function resumeBanner(){
  const lo=E.lostInfo();if(!lo||!st.cur())return;E.clearLost();
  const p=E.pos()||lo.pos,b=document.createElement('div');
  b.id='rb';b.innerHTML=`<span>Terhenti di background. Lanjut dari ${fmt(p)}?</span><button>Lanjut</button><button data-x aria-label="Tutup">✕</button>`;
  document.body.appendChild(b);
  const done=()=>b.remove();
  b.querySelector('button').onclick=()=>{audio.play().catch(()=>{});done()};
  b.querySelector('[data-x]').onclick=done;
  setTimeout(done,30000);
  E.note('banner lanjut ditampilkan di '+fmt(p));
}

const lpText=()=>{try{const z=JSON.parse(L('lp'));if(!z)return'-';return fmt(z.pos)+' ('+Math.round((Date.now()-z.ts)/1000)+' dtk lalu)'+(E.pending()?' · menunggu seek ke '+fmt(E.pending()):'')}catch{return'-'}};

export async function diagSheet(){
  const q=(f,d)=>{try{return f()}catch{return d}};
  const sw=await q(()=>navigator.serviceWorker.getRegistration(),null),ck=await q(()=>caches.keys(),[]),pe=await q(()=>navigator.storage.persisted(),null),a=new Audio();
  const fm=[...new Set(Object.entries(MIME).map(([e,m])=>[e,a.canPlayType(m)||'tidak']))].map(([e,v])=>[e.toUpperCase(),v==='probably'?'Didukung':v==='maybe'?'Mungkin':'Tidak didukung']);
  infoSheet('Diagnostik perangkat',[['LINGKUNGAN'],['Browser',navigator.userAgent.replace(/^Mozilla\/5\.0 /,'').slice(0,90)],['Layar',`${innerWidth}×${innerHeight} @${devicePixelRatio}x`],
    ['Mode',navigator.standalone||matchMedia('(display-mode: standalone)').matches?'Terpasang (Home Screen)':'Tab browser'],['Koneksi',navigator.onLine?'Online':'Offline'],
    ['PWA / OFFLINE'],['Service worker',sw?(sw.active?'Aktif':'Terdaftar'):'Tidak ada'],['Cache',ck.join(', ')||'-'],['Penyimpanan persisten',pe===null?'Tidak diketahui':pe?'Ya':'Tidak (minta di Pengaturan)'],
    ['FITUR'],['Media Session (lock screen)',navigator.mediaSession?'Ada':'Tidak ada'],['Web Audio',window.AudioContext||window.webkitAudioContext?'Ada':'Tidak ada'],['Audio Session API',navigator.audioSession?'Ada (type '+navigator.audioSession.type+', state '+navigator.audioSession.state+')':'Tidak ada'],['Web Audio saat ini',D.active()?'Aktif ('+D.state()+')':'Tidak dibuat'],
    ['FORMAT (canPlayType)'],...fm,['LIBRARY'],['Jumlah lagu',st.lib.size+''],['Posisi tersimpan',lpText()],['Transisi lagu terakhir',gapText()],['LOG AUDIO (terbaru di bawah)'],...E.events().slice(-30).map(([t,m])=>[new Date(t).toTimeString().slice(0,8),m])],
    'Hasil ini dari browser, bukan uji suara. Background playback, lock screen, dan gapless tetap harus dicoba langsung (lihat TESTING_IPHONE.md).');
  const cd=$('#sheet .card'),bt=document.createElement('button');bt.textContent='Salin log';bt.dataset.i='copy';cd.insertBefore(bt,cd.querySelector('[data-i=x]'));
  bt.onclick=async()=>{
    const pad=n=>String(n).padStart(3,'0'),T=t=>{const d=new Date(t);return d.toTimeString().slice(0,8)+'.'+pad(d.getMilliseconds())};
    const txt=[ui.appVer+' | cache '+ck.join(', '),navigator.userAgent,'audioSession: '+(navigator.audioSession?'ada, type '+navigator.audioSession.type+', state '+navigator.audioSession.state:'tidak ada'),'Posisi tersimpan: '+lpText(),'--- LOG AUDIO ('+E.events().length+' baris) ---',...E.events().map(([t,m])=>T(t)+'  '+m)].join('\n');
    let copied=false;try{await navigator.clipboard.writeText(txt);copied=true}catch{try{const ta=document.createElement('textarea');ta.value=txt;ta.style.cssText='position:fixed;opacity:0';document.body.appendChild(ta);ta.select();copied=document.execCommand('copy');ta.remove()}catch{}}
    bt.textContent=copied?'Tersalin ✓':'Gagal menyalin';setTimeout(()=>{bt.textContent='Salin log'},2500);
  };
}
