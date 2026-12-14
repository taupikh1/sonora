// Main page views (Home, Library, Search, Playlists, Settings), Queue sheet, and Now Playing visual helpers.
import * as E from './audio-engine.js';
import {quality,short} from './metadata.js';
import {esc,fmt,hue} from './utils.js';
import {akey,gv,tsum,mb,qual} from './lib.js';
import {ui,st,$,L,toast,curl,cover,A,HEX_COLOR,THEMES,bpOn,speedText,gaplessText,xfText} from './state.js';
import {saveFocus,closeSheet,ok} from './modals.js';

export const row=t=>`<div class="row${st.cur()?.id===t.id?' playing':''}" data-tid="${esc(t.id)}"><button class="pl" data-play="${esc(t.id)}">${cover(t)}<span><b>${esc(t.title)}</b><small>${esc(t.artist)}${t.album?' · '+esc(t.album):''}</small><small class="m">${[t.duration?fmt(t.duration):'',esc(short(t.info)),t.fav?'♥':''].filter(Boolean).join(' · ')}</small></span></button><button data-more="${esc(t.id)}" aria-label="Menu untuk ${esc(t.title)}">⋯</button></div>`;

const TT={home:'Beranda',lib:'Pustaka',search:'Cari',pl:'Playlist',set:'Pengaturan'};
const sorted=()=>{
  const o=L('sort')||'added',a=[...st.lib.values()];
  return a.sort(o==='title'?(x,y)=>x.title.localeCompare(y.title):o==='artist'?(x,y)=>x.artist.localeCompare(y.artist)||x.title.localeCompare(y.title):(x,y)=>y.added-x.added);
};

export const visible=()=>{
  let a=sorted();
  if(ui.plOpen){const p=ui.pls.find(x=>x.id===ui.plOpen);a=p?p.ids.map(i=>st.lib.get(i)).filter(Boolean):[]}
  else if(ui.grp){a=a.filter(t=>gv(t,ui.grp.k)===ui.grp.v);if(ui.grp.k==='album'){const pi=(t,k)=>parseInt(t.info?.tags?.[k])||0;a.sort((x,y)=>pi(x,'disc')-pi(y,'disc')||pi(x,'track')-pi(y,'track'))}}
  else if(ui.nav==='lib'&&ui.tab==='fav')a=a.filter(t=>t.fav);
  else if(ui.nav==='lib'&&ui.tab==='recent')a=a.filter(t=>t.played).sort((x,y)=>y.played-x.played);
  const k=ui.nav==='search'?ui.q.toLowerCase():'';
  return ui.nav==='search'&&!k?[]:k?a.filter(t=>[t.title,t.artist,t.album].join(' ').toLowerCase().includes(k)):a;
};

const addBtn='<button class="btn pri" data-add>Tambah lagu pertama</button>';
const emptyAll=`<div class="empty"><h2>Musikmu ada di sini.</h2><p>Tambahkan file musik dari perangkat. Semua tetap tersimpan lokal.</p>${addBtn}</div>`;
const skel='<div class="sk"></div>'.repeat(6);
const sec=(t,a)=>`<h3 class="sec">${t}</h3>`+a.map(row).join('');
const letter=nm=>`<div class="cv" style="--h:${hue(nm)}">${esc((nm[0]||'?').toUpperCase())}</div>`;

const groups=k=>{
  const m=new Map();for(const t of sorted()){const v=gv(t,k);(m.get(v)||m.set(v,[]).get(v)).push(t)}
  if(!m.size)return emptyAll;
  const g=[...m].map(([v,a])=>({v,a,nm:k==='album'?(a[0].album||'Album tidak diketahui'):(v||'Unknown Artist')})).sort((x,y)=>x.nm.localeCompare(y.nm));
  return `<div class="grid${k==='artist'?' ar':''}">`+g.map(({v,a,nm})=>{
    const c=a.find(t=>t.cover),sub=k==='album'?(a[0].info?.tags?.albumArtist||a[0].artist):'';
    return `<button class="cd" data-grp="${k}" data-v="${esc(v)}" data-n="${esc(nm)}">${c&&L('art')!=='0'?cover(c):letter(nm)}<b>${esc(nm)}</b><small>${a.length} lagu${sub?' · '+esc(sub):''} · ${tsum(a)}</small></button>`;
  }).join('')+'</div>';
};

const dhead=(v,nm)=>{
  const c=v.find(t=>t.cover),q=qual(v),fm=[...new Set(v.map(t=>(t.format||'').toUpperCase()).filter(Boolean))].join(' / ');
  return `<div class="dh">${c&&L('art')!=='0'?cover(c):letter(nm||'♫')}<div><b>${esc(nm||'Playlist')}</b><small>${v.length} lagu · ${tsum(v)} · ${mb(v)}</small><small>${esc(fm)}${q[0]?' · '+q[0]+' Hi-Res':''}${q[1]?' · '+q[1]+' lossless':''}${q[2]?' · '+q[2]+' lossy':''}</small></div></div>`;
};

let winObs=null,winState=null;
const rowsChunk=(v,from,to,so,az,p0)=>{
  let p=p0,h='';
  for(let i=from;i<to&&i<v.length;i++){
    const t=v[i];
    if(az){const c=((so==='artist'?t.artist:t.title)[0]||'#').toUpperCase();if(c!==p){p=c;h+=`<h4 class="az">${esc(c)}</h4>`}}
    h+=row(t);
  }
  return[h,p];
};
const rows=v=>{
  const so=L('sort')||'added',az=ui.nav==='lib'&&!ui.grp&&!ui.plOpen&&ui.tab==='songs'&&so!=='added';
  if(v.length<=200){winState=null;return rowsChunk(v,0,v.length,so,az,'')[0]}
  const CHUNK=120,[h,p]=rowsChunk(v,0,CHUNK,so,az,'');
  winState={v,so,az,p,next:CHUNK};
  return h+'<div id="more-rows" aria-hidden="true" style="height:1px"></div>';
};

export const SH={
  added:()=>[...st.lib.values()].sort((x,y)=>y.added-x.added),
  top:()=>[...st.lib.values()].filter(t=>t.plays).sort((x,y)=>y.plays-x.plays||(y.played||0)-(x.played||0)),
  recent:()=>[...st.lib.values()].filter(t=>t.played).sort((x,y)=>y.played-x.played),
  fav:()=>[...st.lib.values()].filter(t=>t.fav)
};
const shelf=(t,k,lim=12)=>{
  const a=SH[k]();
  return a.length?`<h3 class="sec">${t}</h3><div class="shelf">${a.slice(0,lim).map(x=>`<button class="cd" data-play="${esc(x.id)}" data-sh="${k}">${cover(x)}<b>${esc(x.title)}</b><small>${esc(x.artist)}${k==='top'?' · '+x.plays+'×':''}</small></button>`).join('')}</div>`:'';
};

const homeHtml=()=>{
  const all=[...st.lib.values()];if(!all.length)return emptyAll;
  const c=st.cur(),[hr,ll,ly]=qual(all),fm=new Map();
  for(const t of all){const f=(t.format||'?').toUpperCase();fm.set(f,(fm.get(f)||0)+1)}
  const cell=(b,s)=>`<div><b>${b}</b><small>${s}</small></div>`;
  return `<div class="stats s4">${cell(all.length,'lagu')}${cell(new Set(all.map(t=>t.artist)).size,'artis')}${cell(new Set(all.map(akey)).size,'album')}${cell(ui.pls.length,'playlist')}</div>`
   +`<div class="stats s4">${cell(tsum(all),'durasi')}${cell(mb(all),'ukuran')}${cell(hr,'Hi-Res')}${cell(ll+' / '+ly,'lossless / lossy')}</div>`
   +`<div class="fmts">${[...fm].sort((x,y)=>y[1]-x[1]).map(([f,n])=>`<span>${esc(f)} <b>${n}</b></span>`).join('')}</div>`
   +(c?sec('Lanjutkan',[c]):'')+shelf('Baru ditambahkan','added')+shelf('Sering diputar','top')+shelf('Terakhir diputar','recent')+shelf('Favorit','fav');
};

const onoff=v=>v?'ON':'OFF';
const seg=(k,o,c)=>`<div class="seg" role="group">${o.map(([v,l])=>`<button data-${k}="${v}" aria-pressed="${c===v}">${l}</button>`).join('')}</div>`;
function settingsHtml(){
  const rawTh=L('themeMode')||L('theme')||'system',th=THEMES.has(rawTh)?rawTh:'system',ac=L('accent')||'coral',bp=bpOn(),rg=L('dsp_rg')||'off',
    rawCc=L('accentCustom')||'',cc=HEX_COLOR.test(rawCc)?rawCc:'#ff6f61';
  const r=(k,l,v)=>`<button class="srow" data-s="${k}"><span>${l}</span><small>${esc(v)}</small></button>`,
    i=(l,v)=>`<div class="srow"><span>${l}</span><small>${esc(v)}</small></div>`,
    g=(t,x)=>`<section class="grp"><h3 class="sec">${t}</h3><div class="card2">${x}</div></section>`;
  return g('Umum',i('Bahasa','Indonesia')+`<div class="srow col"><span>Tema</span>${seg('th',[['dark','Dark'],['light','Light'],['amoled','AMOLED'],['system','System']],th)}</div><div class="srow col"><span>Warna aksen</span><div class="sw">${A.map(([n,c])=>`<button class="dot" data-ac="${n}" style="--c:${c}" aria-label="${n}" aria-pressed="${ac===n}"></button>`).join('')}<label class="dot cust" aria-label="Warna kustom"><input type="color" id="cc" value="${esc(cc)}"></label></div></div>`+r('reduce','Appearance: kurangi animasi',onoff(L('reduce')==='1')))
  +g('Pemutaran',r('speed','Kecepatan Putar',speedText(1))+r('gapless','Gapless',gaplessText())+r('xf','Crossfade',xfText())+r('autoresume','Lanjut otomatis setelah interupsi',onoff(L('autoresume')!=='0'))+r('resume','Lanjutkan pemutaran terakhir',onoff(L('resume')!=='0'))+r('rempos','Ingat posisi terakhir',onoff(L('rempos')!=='0'))+r('sleep','Timer tidur',ui.timer?'ON':'OFF'))
  +g('Audio',r('bp','Mode Bit-Perfect',onoff(bp))+r('eq','Equalizer 10-band',bp?'Nonaktif (Bit-Perfect)':onoff(L('dsp_eq')==='1')+' · '+(L('eq_name')||'Flat'))+r('rg','ReplayGain (normalisasi volume)',bp?'Nonaktif (Bit-Perfect)':rg)+r('viz','Visualizer',bp?'Nonaktif (Bit-Perfect)':onoff(L('viz')==='1'))+r('vizm','Mode visualizer',L('viz_mode')==='wave'?'Waveform':'Spectrum')+r('ainfo','Informasi audio','Lihat'))
  +g('Pustaka',r('scan','Pindai musik','Pilih file')+r('sort','Urutan',{added:'Terbaru',title:'Judul',artist:'Artis'}[L('sort')||'added'])+r('art','Artwork album',onoff(L('art')!=='0'))+r('meta','Kelola metadata','Baca ulang tag · edit via ⋯'))
  +g('Penyimpanan',r('usage','Pemakaian penyimpanan',ui.usage)+r('persist','Penyimpanan persisten','Minta')+r('tmp','Bersihkan data sementara','Bersihkan')+r('backup','Ekspor backup (daftar lagu, playlist, pengaturan)','Unduh')+r('restore','Pulihkan dari backup','Pilih file')+r('diag','Diagnostik perangkat','Lihat')+r('wipe','Hapus seluruh pustaka','Hapus'))
  +g('Tentang',i('Versi aplikasi',ui.appVer)+i('Pengembang','Proyek pribadi SONORA')+i('Format didukung','MP3, AAC, M4A, WAV, FLAC, OGG, OPUS, AIFF (tergantung browser)')+i('Privasi','Data lokal di perangkat ini, tanpa akun & telemetri'));
}

let vk='';
export function render(){
  const m=$('#main'),pn=ui.plOpen&&ui.pls.find(x=>x.id===ui.plOpen);
  document.body.dataset.nav=ui.nav;
  document.querySelectorAll('#nav button').forEach(b=>{const on=b.dataset.n===ui.nav;b.classList.toggle('on',on);on?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current')});
  document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===ui.tab));
  $('#ttl').textContent=ui.grp?(ui.grp.n||ui.grp.v||'Tanpa nama'):pn?pn.name:TT[ui.nav];
  $('#ttl').hidden=ui.nav==='search';$('#q').hidden=ui.nav!=='search';$('#tabs').hidden=ui.nav!=='lib'||!!ui.grp;$('#add').hidden=ui.nav==='set';
  let h='';
  if(!ui.loaded)h=skel;
  else if(ui.nav==='set')h=settingsHtml();
  else if(ui.nav==='home')h=homeHtml();
  else if(ui.nav==='pl'&&!ui.plOpen)h=`<button class="btn" data-newpl>+ Playlist baru</button><button class="btn" data-m3u>Impor m3u</button>`+(ui.pls.map(p=>`<div class="row"><button class="pl" data-openpl="${esc(p.id)}"><div class="cv" style="--h:${hue(p.name)}">♫</div><span><b>${esc(p.name)}</b><small>${p.ids.length} lagu</small></span></button><button data-plmenu="${esc(p.id)}" aria-label="Menu playlist ${esc(p.name)}">⋯</button></div>`).join('')||'<div class="empty"><h2>Belum ada playlist</h2><p>Kelompokkan lagu favoritmu.</p></div>');
  else if(ui.nav==='lib'&&!ui.grp&&(ui.tab==='albums'||ui.tab==='artists'))h=groups(ui.tab==='albums'?'album':'artist');
  else{
    const v=visible();
    if(pn||ui.grp)h=`<div class="bar"><button class="btn" data-back>← Kembali</button><button class="btn pri" data-playall>Putar semua</button></div>`+(v.length?dhead(v,ui.grp?(ui.grp.n||ui.grp.v):pn?pn.name:''):'');
    if(ui.nav==='lib'&&ui.tab==='songs'&&!ui.grp&&v.length)h+=`<p class="sum">${v.length} lagu · ${tsum(v)} · ${mb(v)}</p>`;
    h+=v.length?rows(v):ui.nav==='search'?`<p class="empty">${ui.q?'Tidak ada hasil untuk “'+esc(ui.q)+'”.':'Ketik judul, artis, atau album.'}</p>`:st.lib.size?'<p class="empty">Tidak ada lagu di sini.</p>':emptyAll;
  }
  winObs?.disconnect();winObs=null;m.innerHTML=h;
  if(winState){
    const sen=$('#more-rows');
    if(sen&&'IntersectionObserver'in window){
      winObs=new IntersectionObserver(es=>{
        if(!es[0]?.isIntersecting||!winState)return;
        const ws=winState,to=Math.min(ws.v.length,ws.next+120),[ch,np]=rowsChunk(ws.v,ws.next,to,ws.so,ws.az,ws.p);
        ws.p=np;ws.next=to;sen.insertAdjacentHTML('beforebegin',ch);
        if(ws.next>=ws.v.length){winObs.disconnect();winObs=null;sen.remove();winState=null}
      },{rootMargin:'400px'});
      winObs.observe(sen);
    }
  }
  const k=[ui.nav,ui.tab,ui.plOpen,ui.grp&&ui.grp.v,ui.loaded].join();
  if(k!==vk){vk=k;m.classList.remove('in');void m.offsetWidth;m.classList.add('in')}
}

export async function loadUsage(){
  const e=await navigator.storage?.estimate?.()||{},toMb=x=>((x||0)/1048576).toFixed(0)+' MB';
  ui.usage=e.quota?`${toMb(e.usage)} / ${toMb(e.quota)}`:'Tidak tersedia';
  if(ui.nav==='set')render();
}

export function showQueue(){
  const s=$('#sheet');
  const draw=first=>{
    const n=st.queue.length,old=s.querySelector('.card')?.scrollTop||0;s.hidden=false;
    if(first)saveFocus();
    s.innerHTML=`<div class="card" role="dialog" aria-modal="true" aria-label="Antrean"><h3>Antrean · ${n} lagu</h3>${n?st.queue.map((id,i)=>{const t=st.lib.get(id);return `<div class="qrow${i===st.i?' cur':''}"><button class="qt" data-q="play" data-i="${i}"><b>${i===st.i?'▶ ':''}${esc(t?t.title:'(lagu dihapus)')}</b><small>${esc(t?t.artist:'')}</small></button><button data-q="up" data-i="${i}" aria-label="Naikkan"${i?'':' disabled'}>▲</button><button data-q="dn" data-i="${i}" aria-label="Turunkan"${i<n-1?'':' disabled'}>▼</button><button data-q="rm" data-i="${i}" aria-label="Hapus dari antrean">✕</button></div>`}).join(''):'<p class="note">Antrean kosong.</p>'}${st.i>=0&&n>st.i+1?'<button data-q="cu">Kosongkan yang akan datang</button>':''}${n?'<button data-q="ca">Hentikan dan kosongkan semua</button>':''}<button data-q="x">Tutup</button></div>`;
    const c=s.querySelector('.card');if(!first)c.style.animation='none';c.scrollTop=old;
    if(first)c.querySelector('.cur')?.scrollIntoView({block:'center'});
  };
  s.onclick=async e=>{
    const b=e.target.closest('button'),q=b?.dataset.q,i=+b?.dataset.i;
    if(e.target===s||q==='x'){closeSheet();return}if(!q||b.disabled)return;
    if(q==='play'){closeSheet();if(i!==st.i)E.playAt(i);return}
    if(q==='up')E.moveQ(i,i-1);else if(q==='dn')E.moveQ(i,i+1);else if(q==='rm')await E.removeAt(i);
    else if(q==='cu')E.clearUpcoming();
    else if(q==='ca'){if(!await ok('Hentikan pemutaran dan kosongkan seluruh antrean? Library tidak berubah.'))return showQueue();E.clearAll();closeSheet();toast('Antrean dikosongkan.');return}
    draw(false);
  };
  draw(true);
}

export const npLine=i=>[i.codec,i.lossless&&i.bits&&i.sr?`${i.bits}-bit / ${+(i.sr/1000).toFixed(1)} kHz`:i.br?Math.round(i.br/1000)+' kbps':''].filter(Boolean).join(' · ');
export const npBadge=i=>{const q=quality(i);return i.lossless===true?'LOSSLESS'+(q==='Hi-Res'?' · HI-RES':q==='CD Quality'?' · CD':''):i.lossless===false?'LOSSY':''};
export const npBg=t=>{const b=$('#npbg'),h=hue(t.title+t.artist);b.style.setProperty('--bgi',t.cover&&L('art')!=='0'?`url(${curl(t)})`:`linear-gradient(135deg,hsl(${h} 70% 60%),hsl(${h+50} 60% 40%))`)};
export const npGrid=t=>{
  const i=t.info||{},g=i.tags||{},f=(t.format||'').toUpperCase(),x=(k,v)=>v?`<div><small>${k}</small><b>${esc(v)}</b></div>`:'';
  $('#ng').innerHTML=x('FORMAT',[f,i.codec&&i.codec!==f?i.codec:''].filter(Boolean).join(' · '))
   +x('SAMPLE',i.sr?(i.sr/1000).toFixed(1).replace(/\.0$/,'')+' kHz':'')+x('BIT',i.bits?i.bits+'-bit':'')
   +x('BITRATE',i.br?Math.round(i.br/1000)+' kbps':'')+x('KANAL',i.ch?({1:'Mono',2:'Stereo'}[i.ch]||i.ch+' ch'):'')
   +x('UKURAN',t.size?(t.size/1048576).toFixed(1)+' MB':'')+x('GAIN',g.rg&&g.rg.track!=null?g.rg.track.toFixed(1)+' dB':'')+x('TAHUN',t.year||g.year);
};
