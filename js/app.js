// SONORA application orchestrator: wires ES modules, DOM events, audio-engine lifecycle, file import, and boot.
import * as S from './storage.js';
import * as E from './audio-engine.js';
import * as D from './dsp.js';
import {esc,fmt,probe,parseName,dur,ext} from './utils.js';
import {ui,hooks,st,audio,$,L,W,set,toast,urls,dropUrl,cover,IC,svg,applyTheme,ios,bpOn,dspOn,applyDsp,sync,refreshCfg,xfText,SPEEDS,applySpeed,setSpeedV} from './state.js';
import {closeSheet,sheet,ask,ok,audioInfo,outputStatus,resumeBanner,diagSheet} from './modals.js';
import {lyLoad,lyDraw,lyTick,bindLyrics} from './lyrics-ui.js';
import {eqSheet,startViz,bindViz} from './eq-ui.js';
import {ensureInfo,editMeta} from './meta-ui.js';
import {buildBackup,restoreBackup,importM3u} from './backup.js';
import {visible,SH,render,loadUsage,showQueue,npLine,npBadge,npBg,npGrid} from './views.js';

const APP_VER='SONORA 1.15';ui.appVer=APP_VER;

const sleepFire=()=>{if(!ui.timer)return;clearTimeout(ui.timer);ui.timer=null;ui.timerEnd=0;audio.pause();render()};

let hid=null;
document.addEventListener('visibilitychange',()=>{if(!D.active())return;if(document.hidden)hid={play:!audio.paused};
  else{D.resume();if(ios&&hid?.play)setTimeout(()=>{if(D.state()!=='running'){['dsp_eq','dsp_rg'].forEach(k=>localStorage.setItem(k,k==='dsp_eq'?'0':'off'));localStorage.setItem('viz','0');localStorage.setItem('dsp_note','1');location.reload()}},800)}});

const savePl=async p=>{await S.put('playlists',p);ui.pls=await S.all('playlists');render()};
const saveTrack=async t=>{await S.put('tracks',t);st.lib.set(t.id,t);render();drawTrack()};
Object.assign(hooks,{render,drawTrack,drawState,ensureInfo,saveTrack});

function addToPl(t){sheet('Tambah ke playlist',[['+ Playlist baru',async()=>{const n=await ask('Nama playlist');if(n?.trim())await savePl({id:crypto.randomUUID(),name:n.trim(),ids:[t.id]})}],...ui.pls.map(p=>[p.name,()=>savePl({...p,ids:[...new Set([...p.ids,t.id])]})])])}
async function removeTrack(t){if(!await ok(`Hapus "${t.title}" dari library?`))return;
  await S.delTrackWithBlob(t.id);st.lib.delete(t.id);
  for(const p of ui.pls)if(p.ids.includes(t.id))await S.put('playlists',{...p,ids:p.ids.filter(i=>i!==t.id)});
  ui.pls=await S.all('playlists');dropUrl(t.id);let qi;while((qi=st.queue.indexOf(t.id))>=0)await E.removeAt(qi);render()}
const more=t=>sheet(t.title,[['Putar berikutnya',()=>E.playNext(t.id)],['Tambah ke antrean',()=>E.addQueue(t.id)],['Tambah ke playlist',()=>addToPl(t)],[t.fav?'Hapus dari Favorit':'Tambah ke Favorit',()=>saveTrack({...t,fav:!t.fav})],['Informasi audio',()=>audioInfo(t)],['Lirik',()=>{$('#np').hidden=false;$('#ly').hidden=false;if(st.cur()?.id!==t.id)E.setQueue([t.id],0);lyDraw()}],['Edit metadata',()=>editMeta(t)],['Hapus dari pustaka',()=>removeTrack(t)]]);

$('#main').onclick=async e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.play){const v=d.sh?SH[d.sh]():visible();E.setQueue(v.map(t=>t.id),v.findIndex(t=>t.id===d.play))}
  else if(d.more)more(st.lib.get(d.more));
  else if('add' in d)$('#file').click();
  else if('m3u' in d)importM3u();
  else if('newpl' in d){const n=await ask('Nama playlist');if(n?.trim())savePl({id:crypto.randomUUID(),name:n.trim(),ids:[]})}
  else if(d.openpl){ui.plOpen=d.openpl;render()}
  else if('back' in d){ui.plOpen=null;ui.grp=null;render()}
  else if(d.grp){ui.grp={k:d.grp,v:d.v,n:d.n};render();scrollTo(0,0)}
  else if(d.th){localStorage.setItem('themeMode',d.th);applyTheme();render()}
  else if(d.ac){localStorage.setItem('accent',d.ac);applyTheme();render()}
  else if(d.s){await SA[d.s]?.();render()}
  else if('playall' in d){const v=visible();if(v.length)E.setQueue(v.map(t=>t.id),0)}
  else if(d.plmenu){const p=ui.pls.find(x=>x.id===d.plmenu);sheet(p.name,[['Ubah nama',async()=>{const n=await ask('Nama baru',p.name);if(n?.trim())await savePl({...p,name:n.trim()})}],['Hapus playlist',async()=>{if(await ok('Hapus playlist ini? Lagu tetap ada di library.')){await S.del('playlists',p.id);ui.pls=await S.all('playlists');render()}}]])}};

document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>{ui.tab=b.dataset.t;ui.plOpen=null;ui.grp=null;render()});
let qT=0;$('#q').oninput=e=>{ui.q=e.target.value.trim();clearTimeout(qT);if(!ui.q)render();else qT=setTimeout(render,130)};
$('#add').onclick=()=>$('#file').click();
$('#file').onchange=async e=>{const bad=[],fl=[...e.target.files],seen=new Set([...st.lib.values()].map(x=>x.fname+'\0'+x.size));let n=0,dup=0,k=0;
  for(const f of fl){if(fl.length>4&&++k%5===0)toast(`Mengimpor ${k}/${fl.length}...`);const mime=probe(f);if(!mime){bad.push(f.name);continue}
    const fk=f.name+'\0'+f.size;if(seen.has(fk)){dup++;continue}
    try{const d=await dur(f),id=crypto.randomUUID(),{title,artist}=parseName(f.name);
      const t={id,title,artist,album:'',duration:d,fname:f.name,format:ext(f.name),size:f.size,added:Date.now(),fav:false};
      await S.putTrackWithBlob(t,new Blob([f],{type:mime.split(';')[0]}));seen.add(fk);st.lib.set(id,t);await ensureInfo(t);n++}catch(err){bad.push(f.name)}}
  e.target.value='';render();
  if(n||dup)toast(`${n} lagu ditambahkan${dup?`, ${dup} dilewati (sudah ada)`:''}.`);if(n)navigator.storage?.persist?.();
  if(bad.length)setTimeout(()=>toast(`Tidak bisa dibaca atau tidak didukung browser ini: ${bad.slice(0,3).join(', ')}${bad.length>3?` (+${bad.length-3})`:''}`),n?4200:0)};

function drawTrack(){const t=st.cur();document.querySelectorAll('#main .row').forEach(r=>r.classList.toggle('playing',!!t&&r.dataset.tid===t.id));if(!t)return;$('#mini').hidden=false;$('#mc').innerHTML=cover(t);$('#npc').innerHTML=cover(t);
  set('#mt',t.title);set('#ma',t.artist);set('#npt',t.title);set('#npa',t.artist);$('#fv').innerHTML=svg(IC.heart,t.fav);$('#fv').classList.toggle('act',!!t.fav);$('#npi').innerHTML=t.info?.codec?`<span>${esc(npLine(t.info))}</span><span class="bd">${esc(npBadge(t.info))}</span>`:'';npBg(t);npGrid(t);lyLoad(t);drawTime();drawState();applyDsp()}
function drawState(){markPlayed();const p=svg(audio.paused?IC.play:IC.pause,1);$('#pp').innerHTML=p;$('#mpp').innerHTML=p;$('#pp').dataset.s=audio.paused?'play':'pause';startViz();$('#np').classList.toggle('play',!audio.paused);
  $('#sh').classList.toggle('act',st.shuffle);$('#rp').classList.toggle('act',st.repeat!=='off');$('#rp').innerHTML=svg(IC.rep)+(st.repeat==='one'?'<b class="one">1</b>':'')}
const sp=()=>{const s=$('#seek');s.style.setProperty('--p',s.value/10+'%')};
function drawTime(){lyTick();const d0=audio.duration,d=isFinite(d0)&&d0?d0:(st.cur()?.duration||0),p=E.pos();if(d)$('#mpg').style.width=Math.min(100,p/d*100)+'%';if(!ui.seeking&&d){$('#seek').value=Math.min(1000,p/d*1000);sp()}if(!ui.seeking)set('#cur',fmt(p));set('#tot',fmt(d))}

E.setOnChange(k=>{if(k==='track')drawTrack();else if(k==='state'){drawState();if(audio.paused)saveLast()}else if(k==='time'){drawTime();if(ui.timer&&Date.now()>=ui.timerEnd)sleepFire();if(Date.now()-ui.lastLp>2000)lpSave();if(Date.now()-ui.lastSave>5000)saveLast()}
  else if(k==='cleared'){$('#mini').hidden=true;$('#np').hidden=true;S.del('kv','last');try{localStorage.removeItem('lp')}catch{}render()}
  else if(k==='blocked')toast('Pemutaran ditahan oleh sistem. Ketuk tombol play sekali lagi.')
  else if(k==='seekfail')toast('Tidak bisa melompat ke posisi tersimpan. Geser slider untuk memilih posisi.')
  else if(k==='resumefail')toast('Tidak bisa melanjutkan otomatis setelah interupsi. Ketuk tombol play.')
  else if(k==='error'){const t=st.cur();toast(t?`Gagal memutar "${t.title}" (${t.format}). File rusak atau format tidak didukung browser ini.`:'Gagal memutar lagu.')}});

// Phase 17: posisi disimpan ganda. localStorage (sinkron, tidak hilang bila halaman ditangguhkan iOS) tiap 2 dtk + saat pause/background; IndexedDB (antrean) tiap 5 dtk.
const lpSave=()=>{ui.lastLp=Date.now();try{const t=st.cur();if(t&&audio.src)localStorage.setItem('lp',JSON.stringify({id:t.id,pos:+E.pos().toFixed(1),ts:Date.now()}))}catch{}};
const saveLast=()=>{if(st.i>=0&&st.queue.length&&audio.src){ui.lastSave=Date.now();lpSave();S.put('kv',{ids:st.queue,i:st.i,pos:E.pos(),ts:Date.now()},'last').catch(()=>{})}};
setInterval(()=>{if(!audio.paused&&!document.hidden&&!$('#np').hidden)drawTime()},500);
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveLast();else{drawState();drawTime();if(ui.timer&&Date.now()>=ui.timerEnd)sleepFire()}});
addEventListener('pagehide',saveLast);document.addEventListener('freeze',saveLast);

$('#mo').onclick=()=>{$('#np').hidden=false;drawTime()};$('#npb').onclick=()=>$('#np').hidden=true;
$('#pp').onclick=$('#mpp').onclick=E.toggle;$('#nx').onclick=$('#mnx').onclick=E.next;$('#pv').onclick=E.prev;
$('#sh').onclick=()=>{E.toggleShuffle();drawState()};$('#rp').onclick=()=>{E.cycleRepeat();drawState()};
$('#ninfo').onclick=()=>audioInfo(st.cur());
$('#fv').onclick=()=>{const t=st.cur();if(t)saveTrack({...t,fav:!t.fav})};

let seekT=0;const endSeek=()=>{clearTimeout(seekT);ui.seeking=false;drawTime()};
$('#seek').oninput=e=>{sp();ui.seeking=true;clearTimeout(seekT);seekT=setTimeout(endSeek,5000);set('#cur',fmt(e.target.value/1000*(audio.duration||0)))};
$('#seek').onchange=e=>{if(isFinite(audio.duration))audio.currentTime=e.target.value/1000*audio.duration;endSeek()};
['pointercancel','touchcancel','blur'].forEach(ev=>$('#seek').addEventListener(ev,endSeek));
$('#seek').addEventListener('pointerup',()=>setTimeout(()=>ui.seeking&&endSeek(),400));

if(dspOn())D.init(E.raw());refreshCfg();if(L('dsp_note')){localStorage.removeItem('dsp_note');setTimeout(()=>toast('EQ/ReplayGain/Visualizer dimatikan otomatis: iOS menangguhkan Web Audio saat layar terkunci.'),900)}
audio.addEventListener('play',D.resume);

(async()=>{try{const ts=await S.all('tracks');st.lib=new Map(ts.map(t=>[t.id,t]));ui.pls=await S.all('playlists');ui.loaded=true;render();
  const l=await S.get('kv','last');if(L('resume')!=='0'&&l&&Array.isArray(l.ids)){const ids=l.ids.filter(i=>st.lib.has(i)),k=ids.indexOf(l.ids[l.i]);if(ids.length&&k>=0){let p=+l.pos||0;try{const z=JSON.parse(L('lp'));if(z&&z.id===ids[k]&&z.ts>=(l.ts||0))p=+z.pos||0}catch{}await E.restore(ids,k,L('rempos')==='0'?0:p)}}render();drawTrack();resumeBanner();(async()=>{let ch=0;for(const t of[...st.lib.values()])if(t.info?.v!==4){await ensureInfo(t);ch=1}if(ch){render();drawTrack()}})()}catch(e){ui.loaded=true;render();toast('Penyimpanan lokal tidak tersedia (mode privat?).')}
  if('serviceWorker'in navigator){const had=!!navigator.serviceWorker.controller;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had)toast('SONORA diperbarui. Tutup dan buka lagi untuk memakai versi baru.')});navigator.serviceWorker.register('service-worker.js').catch(()=>{})}})();

// Tema, navigasi, pengaturan
applyTheme();matchMedia('(prefers-color-scheme: light)').addEventListener?.('change',()=>(L('themeMode')||'system')==='system'&&applyTheme());
document.addEventListener('input',e=>{if(e.target.id==='cc'){W('accent','custom');W('accentCustom',e.target.value);applyTheme()}});
document.addEventListener('change',e=>{if(e.target.id==='cc')render()});

let lastP;const markPlayed=()=>{const t=st.cur();if(!t||audio.paused||lastP===t.id)return;lastP=t.id;t.played=Date.now();t.plays=(t.plays||0)+1;S.put('tracks',t);if(ui.nav==='home')render()};
document.querySelectorAll('#nav button').forEach(b=>b.onclick=()=>{ui.nav=b.dataset.n;ui.plOpen=null;ui.grp=null;render();scrollTo(0,0);if(ui.nav==='search')$('#q').focus();if(ui.nav==='set')loadUsage()});

const SA={reduce:()=>W('reduce',L('reduce')==='1'?'0':'1')||applyTheme(),
  gapless:()=>{W('gapless',L('gapless')==='1'?'0':'1');refreshCfg()},
  xf:()=>{if(ios||bpOn()||D.active())return toast(xfText());W('xf',{0:3,3:6,6:10,10:0}[+L('xf')||0]);refreshCfg()},
  autoresume:()=>{W('autoresume',L('autoresume')==='0'?'1':'0');refreshCfg()},resume:()=>W('resume',L('resume')==='0'?'1':'0'),rempos:()=>W('rempos',L('rempos')==='0'?'1':'0'),
  sleep:()=>sheet('Timer tidur',[...[15,30,45,60].map(m=>[`${m} menit`,()=>{clearTimeout(ui.timer);ui.timerEnd=Date.now()+m*6e4;ui.timer=setTimeout(sleepFire,m*6e4);toast(`Musik berhenti dalam ${m} menit (best-effort saat background).`);render()}]),['Matikan',()=>{clearTimeout(ui.timer);ui.timer=null;render()}]]),
  bp:()=>{W('bp',bpOn()?'0':'1');refreshCfg();applySpeed();if(dspOn()!==D.active())sync()},
  eq:()=>bpOn()?toast('Dinonaktifkan karena Bit-Perfect Mode aktif.'):eqSheet(),
  rg:()=>{if(bpOn())return toast('Dinonaktifkan karena Bit-Perfect Mode aktif.');W('dsp_rg',{off:'track',track:'album',album:'off'}[L('dsp_rg')||'off']);toast('ReplayGain memakai tag di file; lagu tanpa tag tidak diubah.');sync()},
  viz:()=>{if(bpOn())return toast('Dinonaktifkan karena Bit-Perfect Mode aktif.');W('viz',L('viz')==='1'?'0':'1');sync()},
  vizm:()=>W('viz_mode',L('viz_mode')==='wave'?'spec':'wave'),
  ainfo:outputStatus,scan:()=>$('#file').click(),
  sort:()=>W('sort',{added:'title',title:'artist',artist:'added'}[L('sort')||'added']),art:()=>W('art',L('art')==='0'?'1':'0'),
  meta:async()=>{toast('Membaca ulang tag...');for(const t of st.lib.values()){if(t.info)t.info.v=0;await ensureInfo(t)}toast('Metadata diperbarui.');drawTrack()},
  persist:async()=>toast(await navigator.storage?.persist?.()?'Penyimpanan persisten aktif.':'Browser tidak memberi penyimpanan persisten.'),
  tmp:async()=>{if(!await ok('Bersihkan data sementara (cache cover, posisi terakhir & sisa blob)? Library tetap aman.'))return;urls.forEach(u=>URL.revokeObjectURL(u));urls.clear();await S.del('kv','last');const orph=await S.cleanOrphanBlobs().catch(()=>0);try{localStorage.removeItem('lp')}catch{}toast(orph?`Data sementara dibersihkan (${orph} sisa blob dihapus).`:'Data sementara dibersihkan.');drawTrack()},
  backup:()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(buildBackup())],{type:'application/json'}));a.download='sonora-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e4);toast('Backup berisi daftar lagu, playlist, favorit, edit metadata, dan pengaturan. File audio tidak ikut.',6000)},
  restore:()=>{const i=document.createElement('input');i.type='file';i.accept='application/json,.json';i.onchange=async()=>{const f=i.files[0];if(f)await restoreBackup(await f.text())};i.click()},
  diag:()=>diagSheet(),
  speed:()=>{if(bpOn())return toast('Dinonaktifkan karena Bit-Perfect Mode aktif.');sheet('Kecepatan putar',SPEEDS.map(v=>[+v.toFixed(2)+'x'+(v===1?' (normal)':'')+(v===ui.speed?'  ✓':''),()=>setSpeedV(v)]))},
  wipe:async()=>{if(!await ok('Hapus SEMUA lagu dan playlist dari browser ini? Tindakan ini tidak bisa dibatalkan.'))return;E.clearAll();for(const s of['tracks','blobs','playlists','kv'])await S.clear(s);st.lib.clear();urls.forEach(u=>URL.revokeObjectURL(u));urls.clear();ui.pls=[];try{localStorage.removeItem('lp')}catch{}$('#mini').hidden=true;$('#np').hidden=true;toast('Library dihapus.')}};

document.addEventListener('keydown',e=>{if(e.key!=='Escape'||!$('#dlg').hidden)return;if(!$('#sheet').hidden)closeSheet();else if(!$('#np').hidden)$('#np').hidden=true});

// Visualizer, kecepatan, antrean, keyboard shortcuts, swipe, lirik
bindViz();
applySpeed();
$('#sp').onclick=()=>{if(bpOn())return toast('Dinonaktifkan karena Bit-Perfect Mode aktif.');setSpeedV(SPEEDS[(SPEEDS.indexOf(ui.speed)+1)%SPEEDS.length])};
$('#npq').onclick=showQueue;

document.addEventListener('keydown',e=>{
  if(e.target.matches('input,textarea')||!$('#dlg').hidden||!$('#sheet').hidden)return;
  if(e.key===' '||e.code==='Space'){e.preventDefault();E.toggle()}
  else if(e.key==='ArrowRight'){e.preventDefault();if(isFinite(audio.duration))audio.currentTime=Math.min(audio.duration,audio.currentTime+10)}
  else if(e.key==='ArrowLeft'){e.preventDefault();audio.currentTime=Math.max(0,audio.currentTime-10)}
  else if(e.key==='n'||e.key==='N')E.next()
  else if(e.key==='p'||e.key==='P')E.prev()
  else if(e.key==='s'||e.key==='S'){E.toggleShuffle();drawState()}
  else if(e.key==='r'||e.key==='R'){E.cycleRepeat();drawState()}
  else if(e.key==='f'||e.key==='F'){const t=st.cur();if(t)saveTrack({...t,fav:!t.fav})}
  else if(e.key==='q'||e.key==='Q')showQueue()
  else if(e.key==='Escape'&&!$('#np').hidden)$('#np').hidden=true;
});

const swipe=(el,f)=>{let x=0,y=0;el.addEventListener('touchstart',e=>{x=e.touches[0].clientX;y=e.touches[0].clientY},{passive:true});el.addEventListener('touchend',e=>{const p=e.changedTouches[0];f(p.clientX-x,p.clientY-y)},{passive:true})};
swipe($('#mini'),(dx,dy)=>{if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.5)dx<0?E.next():E.prev();else if(dy<-50&&Math.abs(dy)>Math.abs(dx))$('#mo').click()});
swipe($('#npw'),(dx,dy)=>{if(dy>80&&dy>Math.abs(dx)*1.5)$('#np').hidden=true;else if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.5)dx<0?E.next():E.prev()});
swipe($('#np .top'),(dx,dy)=>{if(dy>60&&dy>Math.abs(dx))$('#np').hidden=true});
bindLyrics();
$('#seq').onclick=()=>SA.eq();$('#stm').onclick=()=>SA.sleep();
