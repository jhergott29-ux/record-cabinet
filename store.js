/* On-device storage: records, edits and covers live in this browser's IndexedDB. Nothing is sent anywhere. */
const COVERS={},STORE=(()=>{
  const wrap=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
  const done=t=>new Promise((ok,no)=>{t.oncomplete=()=>ok();t.onerror=t.onabort=()=>no(t.error)});
  let docs={},subs=[];
  const open=()=>{const r=indexedDB.open('record-cabinet',1);r.onupgradeneeded=()=>{r.result.createObjectStore('albums');r.result.createObjectStore('covers');r.result.createObjectStore('meta')};return wrap(r)};
  const readAll=async(d,s)=>{const t=d.transaction(s).objectStore(s),[k,v]=await Promise.all([wrap(t.getAllKeys()),wrap(t.getAll())]);return k.map((x,i)=>[x,v[i]])};
  const show=(id,buf)=>{if(COVERS[id])URL.revokeObjectURL(COVERS[id]);COVERS[id]=URL.createObjectURL(new Blob([buf],{type:'image/jpeg'}))};
  const ready=(async()=>{
    const d=await open();
    for(const [k,v] of await readAll(d,'covers'))show(k,v);
    if(!await wrap(d.transaction('meta').objectStore('meta').get('seeded'))){
      const a=await fetch('albums.json').then(r=>{if(!r.ok)throw r.status;return r.json()}),t=d.transaction(['albums','meta'],'readwrite');
      for(const k in a)t.objectStore('albums').put(a[k],k);t.objectStore('meta').put(1,'seeded');await done(t);
    }
    docs=Object.fromEntries(await readAll(d,'albums'));navigator.storage?.persist?.().catch(()=>{});return d;
  })();
  ready.catch(()=>{});
  const tell=()=>subs.forEach(f=>f({docs:Object.keys(docs).map(id=>({id,data:()=>({...docs[id]})})),metadata:{fromCache:false}}));
  const put=async(store,k,v)=>{const d=await ready,t=d.transaction(store,'readwrite');v===undefined?t.objectStore(store).delete(k):t.objectStore(store).put(v,k);await done(t)};
  const strip=({id,photo,...v})=>v;
  const db={
    collection:()=>({limit:()=>({onSnapshot:f=>{subs.push(f);tell()}})}),
    doc:p=>{const id=p.slice(p.indexOf('/')+1);return{
      update:async v=>{const n={...docs[id],...strip(v)};await put('albums',id,n);docs[id]=n;tell()},
      set:async v=>{const n=strip(v);await put('albums',id,n);docs[id]=n;tell()},
      delete:async()=>{await put('albums',id);delete docs[id];tell()}}}
  };
  const assets={upload:async b=>{const id='p'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),buf=await b.arrayBuffer();await put('covers',id,buf);show(id,buf);return{id}}};
  /* zip files: read stored or deflated entries, write stored ones */
  async function unzip(file){
    const u=new Uint8Array(await file.arrayBuffer()),v=new DataView(u.buffer);let e=u.length-22;while(e>=0&&v.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw Error('not a zip');
    const out=[];let p=v.getUint32(e+16,true);
    for(let n=v.getUint16(e+10,true);n--;){
      const m=v.getUint16(p+10,true),cs=v.getUint32(p+20,true),nl=v.getUint16(p+28,true),o=v.getUint32(p+42,true),name=new TextDecoder().decode(u.subarray(p+46,p+46+nl));
      p+=46+nl+v.getUint16(p+30,true)+v.getUint16(p+32,true);if(name.endsWith('/')||/(^|\/)(\.|__MACOSX)/.test(name))continue;
      const s=o+30+v.getUint16(o+26,true)+v.getUint16(o+28,true);let b=u.slice(s,s+cs);
      if(m===8)b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());else if(m)throw Error('zip method');
      out.push([name,b]);
    }return out}
  const TB=Array.from({length:256},(_,i)=>{for(let k=8;k--;)i=i&1?0xedb88320^i>>>1:i>>>1;return i>>>0}),crc=b=>{let c=~0;for(const x of b)c=TB[(c^x)&255]^c>>>8;return~c>>>0};
  function zip(files){
    const parts=[],dir=[];let off=0;
    for(const [name,b] of files){
      const nm=new TextEncoder().encode(name),c=crc(b),h=new DataView(new ArrayBuffer(30)),g=new DataView(new ArrayBuffer(46));
      const both=(w,o)=>{w.setUint16(o,20,true);w.setUint16(o+2,2048,true);w.setUint16(o+8,33,true);w.setUint32(o+10,c,true);w.setUint32(o+14,b.length,true);w.setUint32(o+18,b.length,true);w.setUint16(o+22,nm.length,true)};
      h.setUint32(0,0x04034b50,true);both(h,4);g.setUint32(0,0x02014b50,true);g.setUint16(4,20,true);both(g,6);g.setUint32(42,off,true);
      parts.push(h,nm,b);dir.push(g,nm);off+=30+nm.length+b.length;
    }
    const sz=dir.reduce((n,x)=>n+x.byteLength,0),z=new DataView(new ArrayBuffer(22));z.setUint32(0,0x06054b50,true);z.setUint16(8,files.length,true);z.setUint16(10,files.length,true);z.setUint32(12,sz,true);z.setUint32(16,off,true);
    return new Blob([...parts,...dir,z],{type:'application/zip'})}
  /* covers named "Artist - Album.jpg" are matched to records by how alike the names are */
  const pairs=t=>{t=t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/electric light orchestra/g,'elo').replace(/[^a-z0-9]/g,'');const m=new Map();for(let i=0;i<t.length-1;i++){const k=t.slice(i,i+2);m.set(k,(m.get(k)||0)+1)}m.n=Math.max(1,t.length-1);return m};
  const alike=(a,b)=>{let n=0;for(const [k,v] of a)n+=Math.min(v,b.get(k)||0);return 2*n/(a.n+b.n)};
  function match(names,recs){
    const R=Object.entries(recs).map(([id,d])=>[id,pairs(d.artist+' '+d.title),pairs(d.title)]),all=[],out={},used=new Set();
    names.forEach(n=>{const b=n.replace(/^.*\//,'').replace(/\.jpe?g$/i,''),f=pairs(b),t=pairs(b.split(' - ').slice(1).join(' ')||b);R.forEach(([id,x,y])=>{const s=(alike(f,x)+alike(t,y))/2;if(s>.45)all.push([s,n,id])})});
    all.sort((a,b)=>b[0]-a[0]).forEach(([,n,id])=>{if(!out[n]&&!used.has(id)){out[n]=id;used.add(id)}});return out}
  const small=async b=>{const m=await createImageBitmap(new Blob([b])),s=Math.min(m.width,m.height),z=Math.min(900,s),c=document.createElement('canvas');c.width=c.height=z;c.getContext('2d').drawImage(m,(m.width-s)/2,(m.height-s)/2,s,s,0,0,z,z);m.close?.();return new Uint8Array(await(await new Promise(r=>c.toBlob(r,'image/jpeg',.85))).arrayBuffer())};
  return{use:async n=>{try{await ready}catch(e){return null}return n==='db'?db:n==='assets'?assets:null},
    async load(file){
      const d=await ready;let es=await unzip(file);const own=n=>/(^|\/)covers\/[\w-]+\.jpe?g$/i.test(n)||!/\.jpe?g$/i.test(n),ms=match(es.map(e=>e[0]).filter(n=>!own(n)),docs),ez=[];
      for(const [n,b] of es)if(own(n))ez.push([n,b]);else if(ms[n])ez.push([`covers/${ms[n]}.jpg`,await small(b)]);es=ez;let covers=0,albums=0;const t=d.transaction(['albums','covers'],'readwrite'),pics=[];let next=null;
      for(const [n,b] of es){const m=n.match(/([\w-]+)\.jpe?g$/i);
        if(m){t.objectStore('covers').put(b.buffer,m[1]);pics.push([m[1],b.buffer]);covers++}
        else if(/(^|\/)albums\.json$/.test(n)){next=JSON.parse(new TextDecoder().decode(b));t.objectStore('albums').clear();for(const k in next){t.objectStore('albums').put(next[k],k);albums++}}}
      await done(t);pics.forEach(p=>show(...p));if(next)docs=next;tell();return{covers,albums}},
    async save(){
      const d=await ready,f=zip([['albums.json',new TextEncoder().encode(JSON.stringify(docs))],...(await readAll(d,'covers')).map(([k,b])=>[`covers/${k}.jpg`,new Uint8Array(b)])]);
      const n=new Date(),name=`record-cabinet-backup-${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}.zip`,file=new File([f],name,{type:'application/zip'});
      if(navigator.canShare?.({files:[file]})&&matchMedia('(pointer:coarse)').matches)return navigator.share({files:[file]});
      const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}};
})();
window.claude={use:STORE.use};
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
