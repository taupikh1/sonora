// Lyrics overlay UI (.lrc timed sync, plain text, embedded tags, import/delete).
import {esc} from './utils.js';
import {parseLrc,lyText} from './lrc.js';
import {hooks,st,audio,$,toast} from './state.js';

let LY={id:null,src:'',lines:[],plain:[],cur:-1,has:false};

export function lyLoad(t){
  const x=lyText(t);if(LY.id===t.id&&LY.src===x)return;
  const l=x?parseLrc(x):[];
  LY={id:t.id,src:x,lines:l,plain:l.length?[]:x.split(/\r?\n/),cur:-1,has:!!x};
  lyDraw();
}

export function lyDraw(){
  const t=st.cur();if($('#ly').hidden||!t)return;
  $('#lyt').textContent=t.title;$('#lyd').hidden=!t.lrc;
  $('#lys').innerHTML=LY.lines.length
    ?LY.lines.map((l,i)=>`<button class="ll" data-i="${i}">${esc(l.s||'♪')}</button>`).join('')
    :LY.has?LY.plain.map(l=>`<p class="ll p">${esc(l)||'&nbsp;'}</p>`).join('')
    :'<p class="lyn">Belum ada lirik.<br>Impor file .lrc (berwaktu) atau .txt, atau pakai file yang sudah menyimpan lirik di tag.</p>';
  LY.cur=-1;lyTick();
}

export function lyTick(){
  if(!LY.lines.length||$('#ly').hidden)return;
  const c=audio.currentTime+.15;let i=-1;
  for(let k=0;k<LY.lines.length&&LY.lines[k].t<=c;k++)i=k;
  if(i===LY.cur)return;LY.cur=i;
  const s=$('#lys');s.querySelector('.ll.on')?.classList.remove('on');
  const e=s.children[i];if(e){e.classList.add('on');e.scrollIntoView({block:'center',behavior:'smooth'})}
}

export function bindLyrics(){
  $('#sly').onclick=()=>{$('#ly').hidden=false;lyDraw()};
  $('#lyx').onclick=()=>$('#ly').hidden=true;
  $('#lys').onclick=e=>{const b=e.target.closest('.ll[data-i]');if(b&&isFinite(audio.duration))audio.currentTime=LY.lines[+b.dataset.i].t};
  $('#lyi').onclick=()=>{
    const i=document.createElement('input');i.type='file';i.accept='.lrc,.txt,text/plain';
    i.onchange=async()=>{
      const f=i.files[0],t=st.cur();if(!f||!t)return;
      if(f.size>2e5)return toast('Gagal: file lirik terlalu besar.');
      const x=(await f.text()).trim();if(!x)return toast('Gagal: file lirik kosong.');
      await hooks.saveTrack({...t,lrc:x});
      toast(parseLrc(x).length?'Lirik berwaktu dipasang.':'Lirik teks dipasang (tanpa waktu).');
    };
    i.click();
  };
  $('#lyd').onclick=async()=>{
    const t=st.cur();if(!t?.lrc)return;
    const{lrc,...r}=t;await hooks.saveTrack(r);toast('Lirik impor dihapus.');
  };
}
