// 10-band Equalizer UI sheet and Web Audio Visualizer (Spectrum & Waveform).
import * as D from './dsp.js';
import {PRE} from './eq-data.js';
import {esc} from './utils.js';
import {ui,hooks,audio,$,L,W,toast,ios,bpOn,eqBands,eqProfiles,eqSet,applyDsp,sync} from './state.js';
import {saveFocus,closeSheet,ask,ok} from './modals.js';

const FL=['31','62','125','250','500','1k','2k','4k','8k','16k'];
const fdb=v=>(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(1)+' dB';

export function eqSheet(){
  const on=L('dsp_eq')==='1',b=eqBands(),pre=+L('eq_pre')||0,nm=L('eq_name')||'Flat',pf=eqProfiles(),s=$('#sheet'),
    o=(n,x)=>`<option${x?' selected':''}>${esc(n)}</option>`;
  s.hidden=false;
  saveFocus();
  s.innerHTML=`<div class="card eq" role="dialog" aria-modal="true" aria-label="Equalizer"><div class="eqh"><h3>Equalizer 10-band</h3><button class="btn ${on?'pri':''}" data-a="t" aria-pressed="${on}">${on?'ON':'OFF'}</button></div>
  <label class="eqs">Preset<select id="eqp" aria-label="Preset"><optgroup label="Preset bawaan">${Object.keys(PRE).map(n=>o(n,n===nm)).join('')}</optgroup>${Object.keys(pf).length?`<optgroup label="Profil saya">${Object.keys(pf).map(n=>o(n,n===nm)).join('')}</optgroup>`:''}${nm==='Custom'?o('Custom',1):''}</select></label>
  <div class="eqg">${FL.map((f,i)=>`<div class="eqc"><b>${b[i]}</b><div class="eqt" data-i="${i}" role="slider" tabindex="0" aria-label="${D.FREQ[i]} Hz" aria-valuemin="-12" aria-valuemax="12" aria-valuenow="${b[i]}" style="--v:${b[i]}"><i class="fl"></i><i class="th"></i></div><small>${f}</small></div>`).join('')}</div>
  <label class="eqs">Pre-amp<input id="eqpre" type="range" min="-12" max="6" step="0.5" value="${pre}" aria-label="Pre-amp"><b id="eqprv">${fdb(pre)}</b></label>
  <p class="note">${on&&D.active()?'':'EQ belum aktif: tekan OFF untuk menyalakan (halaman dimuat ulang agar jalur audio berubah). '}Preset menurunkan pre-amp otomatis untuk mencegah clipping.${ios?' Di iOS EQ memakai Web Audio; jika audio berhenti saat layar terkunci, EQ dimatikan otomatis.':''}</p>
  <div class="eqa"><button data-a="save">Simpan profil…</button><button data-a="r">Reset (Flat)</button>${Object.hasOwn(pf,nm)?'<button data-a="del">Hapus profil ini</button>':''}<button data-a="x">Tutup</button></div></div>`;
  s.querySelectorAll('.eqt').forEach(t=>{
    const i=+t.dataset.i,setBand=v=>{
      v=Math.max(-12,Math.min(12,Math.round(v*2)/2));b[i]=v;t.style.setProperty('--v',v);
      t.setAttribute('aria-valuenow',v);t.previousElementSibling.textContent=v;eqSet(b,+L('eq_pre')||0,'Custom');
      const p=$('#eqp');if(![...p.options].some(x=>x.text==='Custom'))p.add(new Option('Custom'));p.value='Custom';
    },y=e=>12-(e.clientY-t.getBoundingClientRect().top)/t.getBoundingClientRect().height*24;
    t.onpointerdown=e=>{t.setPointerCapture(e.pointerId);setBand(y(e));t.onpointermove=ev=>setBand(y(ev))};
    t.onpointerup=t.onpointercancel=()=>{t.onpointermove=null};
    t.onkeydown=e=>{const d={ArrowUp:.5,ArrowRight:.5,ArrowDown:-.5,ArrowLeft:-.5,PageUp:2,PageDown:-2}[e.key];if(d){e.preventDefault();setBand(b[i]+d)}};
  });
  $('#eqp').onchange=e=>{const n=e.target.value,v=PRE[n]||(Object.hasOwn(pf,n)?pf[n]?.b:null);if(!v)return;eqSet([...v],PRE[n]?-Math.max(0,...v):+pf[n].p||0,n);eqSheet()};
  $('#eqpre').oninput=e=>{W('eq_pre',e.target.value);applyDsp();$('#eqprv').textContent=fdb(+e.target.value)};
  s.onclick=async e=>{
    const a=e.target.dataset.a;if(e.target===s||a==='x'){closeSheet();return}
    if(a==='t'){W('dsp_eq',on?'0':'1');s.hidden=true;sync();hooks.render()}
    else if(a==='r'||a==='r2'){eqSet(Array(10).fill(0),0,'Flat');eqSheet()}
    else if(a==='save'){const n=(await ask('Nama profil EQ',PRE[nm]||nm==='Custom'?'':nm))?.trim();if(!n)return;if(PRE[n]||n==='Custom')return toast('Gagal: nama itu dipakai preset bawaan.');pf[n]={b:[...b],p:pre};W('eq_profiles',JSON.stringify(pf));W('eq_name',n);toast(`Profil "${n}" disimpan.`);eqSheet()}
    else if(a==='del'){if(!await ok(`Hapus profil "${nm}"?`))return;delete pf[nm];W('eq_profiles',JSON.stringify(pf));eqSet(Array(10).fill(0),0,'Flat');eqSheet()}
  };
}

let vraf=0,vt=0,vWave=null,vFreq=null;
export const vizOn=()=>L('viz')==='1'&&D.active()&&!bpOn();
export function startViz(){
  const c=$('#viz');if(!c)return;c.hidden=!vizOn();
  const go=vizOn()&&!audio.paused&&!$('#np').hidden&&!document.hidden;
  if(go&&!vraf)vraf=requestAnimationFrame(vloop);
  if(!go){cancelAnimationFrame(vraf);vraf=0}
}
function vloop(ts){
  if(!vizOn()||audio.paused||$('#np').hidden||document.hidden){vraf=0;return}
  if(ts-vt>=33){vt=ts;vdraw()}
  vraf=requestAnimationFrame(vloop);
}
export function vdraw(){
  const c=$('#viz'),x=c.getContext('2d'),A=D.analyser(),r=Math.min(devicePixelRatio||1,2),w=c.clientWidth*r|0,h=c.clientHeight*r|0;
  if(!A||!w)return;if(c.width!==w||c.height!==h){c.width=w;c.height=h}
  x.clearRect(0,0,w,h);x.fillStyle=x.strokeStyle=ui.vColor||'#fff';
  if(L('viz_mode')==='wave'){
    if(!vWave||vWave.length!==A.fftSize)vWave=new Uint8Array(A.fftSize);
    const d=vWave;A.getByteTimeDomainData(d);x.lineWidth=2*r;x.lineJoin='round';x.beginPath();
    for(let j=0;j<256;j++){const px=j*w/255,py=d[j*d.length/256|0]/255*h;j?x.lineTo(px,py):x.moveTo(px,py)}
    x.stroke();
  }else{
    if(!vFreq||vFreq.length!==A.frequencyBinCount)vFreq=new Uint8Array(A.frequencyBinCount);
    const d=vFreq;A.getByteFrequencyData(d);const n=40,mx=Math.min(d.length-1,Math.floor(d.length*16000/((D.rate()||48000)/2))),bw=w/n;
    for(let i=0;i<n;i++){
      const a=Math.floor(2*(mx/2)**(i/n)),b=Math.max(a+1,Math.floor(2*(mx/2)**((i+1)/n)));
      let m=0;for(let k=a;k<b;k++)m=Math.max(m,d[k]);
      const bh=Math.max(2*r,m/255*h*.95);
      x.beginPath();x.roundRect?x.roundRect(i*bw+bw*.15,h-bh,bw*.7,bh,bw*.2):x.rect(i*bw+bw*.15,h-bh,bw*.7,bh);x.fill();
    }
  }
}
export function bindViz(){
  new MutationObserver(startViz).observe($('#np'),{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',startViz);
  $('#viz').onclick=()=>{W('viz_mode',L('viz_mode')==='wave'?'spec':'wave');vdraw?.()};
  $('#viz').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('#viz').click()}};
}
