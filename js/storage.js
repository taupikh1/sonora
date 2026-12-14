let db,opening;
const open=()=>{
  if(db)return Promise.resolve(db);
  if(opening)return opening;
  opening=new Promise((res,rej)=>{
    const r=indexedDB.open('sonora',1);
    r.onupgradeneeded=()=>{
      const d=r.result;
      if(!d.objectStoreNames.contains('tracks'))d.createObjectStore('tracks',{keyPath:'id'});
      if(!d.objectStoreNames.contains('playlists'))d.createObjectStore('playlists',{keyPath:'id'});
      if(!d.objectStoreNames.contains('blobs'))d.createObjectStore('blobs');
      if(!d.objectStoreNames.contains('kv'))d.createObjectStore('kv');
    };
    r.onsuccess=()=>{
      const d=r.result;
      d.onclose=()=>{if(db===d)db=null};
      d.onversionchange=()=>{d.close();if(db===d)db=null};
      db=d;opening=null;res(d);
    };
    r.onerror=()=>{opening=null;rej(r.error)};
    r.onblocked=()=>{opening=null;rej(new Error('IndexedDB blocked'))};
  });
  return opening;
};
const runTx=async(stores,m,f,retry=true)=>{
  const d=await open();
  let t;
  try{t=d.transaction(stores,m)}
  catch(e){
    if(retry&&(e?.name==='InvalidStateError'||/closing|closed/i.test(e?.message||''))){
      if(db===d)db=null;
      return runTx(stores,m,f,false);
    }
    throw e;
  }
  return new Promise((res,rej)=>{
    let q;
    try{q=f(t)}catch(e){try{t.abort()}catch{}return rej(e)}
    t.oncomplete=()=>res(q&&q.result);
    t.onerror=t.onabort=()=>rej(t.error||new Error('IndexedDB transaction aborted'));
  });
};
const tx=(s,m,f)=>runTx(s,m,t=>f(t.objectStore(s)));
export const txMulti=(stores,m,f)=>runTx(stores,m,f);
export const put=(s,v,k)=>tx(s,'readwrite',o=>k===undefined?o.put(v):o.put(v,k));
export const get=(s,k)=>tx(s,'readonly',o=>o.get(k));
export const all=s=>tx(s,'readonly',o=>o.getAll());
export const del=(s,k)=>tx(s,'readwrite',o=>o.delete(k));
export const clear=s=>tx(s,'readwrite',o=>o.clear());
export const putTrackWithBlob=(track,blob)=>txMulti(['tracks','blobs'],'readwrite',t=>{
  t.objectStore('blobs').put(blob,track.id);
  return t.objectStore('tracks').put(track);
});
export const delTrackWithBlob=id=>txMulti(['tracks','blobs'],'readwrite',t=>{
  t.objectStore('tracks').delete(id);
  return t.objectStore('blobs').delete(id);
});
export const cleanOrphanBlobs=()=>txMulti(['tracks','blobs'],'readwrite',t=>{
  const ts=t.objectStore('tracks'),bs=t.objectStore('blobs'),out={result:0};
  ts.getAllKeys().onsuccess=e=>{
    const valid=new Set(e.target.result);
    bs.getAllKeys().onsuccess=ev=>{
      for(const k of ev.target.result)if(!valid.has(k)){bs.delete(k);out.result++}
    };
  };
  return out;
});
