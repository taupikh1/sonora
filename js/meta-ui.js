// Metadata extraction, cover thumbnailing, and Metadata Editor dialog.
import * as S from './storage.js';
import * as E from './audio-engine.js';
import {readInfo} from './metadata.js';
import {safeImgMime} from './tags.js';
import {esc,parseName,hue} from './utils.js';
import {hooks,st,$,toast,curl,dropUrl} from './state.js';
import {saveFocus,restoreFocus} from './modals.js';

export const thumb=async b=>{
  const sm=safeImgMime(b?.type);if(!b||!sm)return null;
  try{
    const m=await createImageBitmap(b),k=Math.min(1,512/Math.max(m.width,m.height));
    if(k>=1&&b.size<15e4){m.close?.();return b.type===sm?b:new Blob([b],{type:sm})}
    const c=document.createElement('canvas');c.width=Math.round(m.width*k);c.height=Math.round(m.height*k);
    c.getContext('2d').drawImage(m,0,0,c.width,c.height);m.close?.();
    return await new Promise(r=>c.toBlob(x=>r(x||null),'image/jpeg',.85));
  }catch{return null}
};

export async function ensureInfo(t){
  const c=st.lib.get(t.id)||t;if(c.info?.v===4)return c.info;
  const b=await S.get('blobs',c.id);if(!b)return null;
  const i=await readInfo(b),g=i.tags||{};
  if(i.cover){const cv=await thumb(i.cover);if(cv)c.cover=cv;delete i.cover}
  if(g.title)c.title=g.title;if(g.artist)c.artist=g.artist;if(g.album)c.album=g.album;
  if(c.ov)Object.assign(c,c.ov);if('ovCover'in c)c.cover=c.ovCover||undefined;
  i.v=4;c.info=i;await S.put('tracks',c);st.lib.set(c.id,c);return i;
}

export function editMeta(t){
  return new Promise(res=>{
    saveFocus();const d=$('#dlg');let art,clr=0,inp,pvUrl=null;
    const dropPv=()=>{if(pvUrl){URL.revokeObjectURL(pvUrl);pvUrl=null}};
    const f=(k,l,v,m=120)=>`<label class="mf">${l}<input data-k="${k}" value="${esc(v||'')}" maxlength="${m}"></label>`;
    const pv=u=>{const el=d.querySelector('.mart>:first-child');const i=document.createElement('img');i.alt='';i.src=u;el.replaceWith(i)};
    d.hidden=false;
    d.innerHTML=`<div class="dbox mbox" role="dialog" aria-modal="true" aria-label="Edit Metadata"><h3>Edit Metadata</h3>${f('title','Judul',t.title)}${f('artist','Artis',t.artist)}${f('album','Album',t.album)}${f('genre','Genre',t.genre)}${f('year','Tahun',t.year,4)}
    <div class="mart">${t.cover?`<img alt="" src="${curl(t)}">`:`<div class="cv" style="--h:${hue(t.title)}">♪</div>`}<div><button data-m="pic">Pilih artwork…</button><button data-m="nopic">Hapus artwork</button><small id="mst">${t.cover?'Artwork saat ini':'Tanpa artwork'}</small></div></div>
    ${t.album?'<label class="chk"><input type="checkbox" id="mall"> Terapkan album &amp; artwork ke semua lagu di album ini</label>':''}<p class="note">Perubahan hanya disimpan di library SONORA. File audio asli tidak diubah.</p>
    <div class="dbt"><button data-m="reset">Tag asli</button><button data-m="x">Batal</button><button class="pri" data-m="ok">Simpan</button></div></div>`;
    let rstArm=0,rstT=0;
    const end=()=>{clearTimeout(rstT);dropPv();d.hidden=true;d.onclick=d.onkeydown=null;restoreFocus();res()};
    d.querySelector('input').focus();
    d.onkeydown=e=>{if(e.key==='Escape')end()};
    d.onclick=async e=>{
      const m=e.target.dataset.m;if(e.target===d||m==='x')return end();if(!m)return;
      if(m==='pic'){
        inp=document.createElement('input');inp.type='file';inp.accept='image/jpeg,image/png,image/webp,image/gif';
        inp.onchange=async()=>{
          const g=inp.files[0];if(!g)return;
          try{if(!safeImgMime(g.type)||g.size>15e6)throw 0;(await createImageBitmap(g)).close?.()}catch{return toast('Gagal: gambar tidak valid atau terlalu besar.')}
          const cv=await thumb(g);if(!cv)return toast('Gagal: gambar tidak valid atau terlalu besar.');
          art=cv;clr=0;dropPv();pvUrl=URL.createObjectURL(art);pv(pvUrl);$('#mst').textContent='Artwork baru dipilih';
        };
        inp.click();return;
      }
      if(m==='nopic'){art=null;clr=1;dropPv();$('#mst').textContent='Artwork akan dihapus';return}
      if(m==='reset'){
        const rb=e.target;
        if(!rstArm){rstArm=1;rb.textContent='Ketuk lagi untuk reset';clearTimeout(rstT);rstT=setTimeout(()=>{rstArm=0;if(rb.isConnected)rb.textContent='Tag asli'},4000);return}
        clearTimeout(rstT);
        const c={...st.lib.get(t.id),...parseName(t.fname||t.title),album:''};
        delete c.ov;delete c.ovCover;delete c.genre;delete c.year;c.cover=undefined;dropUrl(t.id);
        if(c.info)c.info.v=0;st.lib.set(c.id,c);await ensureInfo(c);
        hooks.render();hooks.drawTrack();E.refreshMeta();toast('Metadata dikembalikan ke tag asli.');return end();
      }
      const v=k=>d.querySelector(`[data-k=${k}]`).value.trim();
      if(!v('title'))return toast('Gagal: judul tidak boleh kosong.');
      const ov={title:v('title'),artist:v('artist')||'Unknown Artist',album:v('album')};
      if(v('genre'))ov.genre=v('genre');if(/^\d{4}$/.test(v('year')))ov.year=v('year');
      const tg=$('#mall')?.checked?[...st.lib.values()].filter(x=>x.album===t.album):[st.lib.get(t.id)];
      for(const c of tg){
        const n={...c};
        if(c.id===t.id){n.ov=ov;Object.assign(n,ov);if(!ov.genre)delete n.genre;if(!ov.year)delete n.year}
        else{n.ov={...(c.ov||{}),album:ov.album};n.album=ov.album}
        if(art||clr){n.ovCover=art||null;n.cover=art||undefined;dropUrl(c.id)}
        await S.put('tracks',n);st.lib.set(n.id,n);
      }
      hooks.render();hooks.drawTrack();E.refreshMeta();toast('Metadata disimpan.');end();
    };
  });
}
