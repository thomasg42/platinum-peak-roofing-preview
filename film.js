'use strict';
/* Phones: seeking inside a <video> stutters there, so the clip's own frames are decoded ahead and drawn to a canvas.
   Ported from the approved Triple Creek walkthrough player (frames()); only the wrapper changed.
   Needs an H.264 MP4 at 24 fps with frequent keyframes (-g 8) and faststart. */
(()=>{const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),FPS=24;
function frames(url,sc,kick,dead){const q={at:0,on:-1,total:0,fps:FPS,stats:{drawn:0,made:0}},stop=new AbortController(),keep=new Map(),busy=new Set(),spare=[];let buf=new Uint8Array(0),have=0,X=null,dec=null,cfg=null,fed=-99,dir=1,quiet=0,fails=0,gone=false,flushing=false;const ctx=sc.getContext('2d',{alpha:false});
const bad=e=>{if(!gone){q.close();dead(e)}};
const parse=()=>{const D=new DataView(buf.buffer,0,have),tag=o=>String.fromCharCode(buf[o],buf[o+1],buf[o+2],buf[o+3]);
const kid=(a,b,n)=>{for(let o=a;o+8<=b;){const z=D.getUint32(o);if(z<8)return null;if(tag(o+4)===n)return o+z<=b?[o+8,o+z]:null;o+=z}return null};
let m=kid(0,have,'moov');if(!m)return null;for(const n of ['trak','mdia','minf','stbl'])m=kid(m[0],m[1],n);const g=n=>kid(m[0],m[1],n)[0],u=o=>D.getUint32(o);
const e=g('stsd')+8,w=D.getUint16(e+32),h=D.getUint16(e+34),c=kid(e+86,e+u(e),'avcC'),z=g('stsz'),n=u(z+8),k=g('stss'),t=g('stsc'),o=g('stco'),size=[],off=[],key=new Uint8Array(n);
for(let i=0;i<n;i++)size.push(u(z+4)||u(z+12+i*4));for(let i=0;i<u(k+4);i++)key[u(k+8+i*4)-1]=1;
for(let j=0,i=0,row=0;j<u(o+4);j++){while(row+1<u(t+4)&&u(t+8+(row+1)*12)<=j+1)row++;let a=u(o+8+j*4);for(let q=u(t+12+row*12);q--&&i<n;i++){off.push(a);a+=size[i]}}
if(off.length!==n||!key[0])throw Error('film layout');
return{w,h,n,size,off,key,avc:buf.slice(c[0],c[1])}};
const start=()=>{busy.clear();fed=-99;flushing=false;dec=new VideoDecoder({output:made,error:e=>{if(gone)return;if(++fails>3)return bad(e);start();kick()}});dec.configure(cfg)};
const made=f=>{const i=Math.round(f.timestamp*FPS/1e6);busy.delete(i);quiet=0;q.stats.made++;
if(!gone&&!keep.has(i)){let c=spare.pop();if(!c&&keep.size>=18){/* frames behind the direction of travel go first */const cost=k=>Math.abs(k-q.at)*((k-q.at)*dir<0?3:1);let far=-1,d=cost(i);for(const k of keep.keys()){const e=cost(k);if(e>d){d=e;far=k}}if(far>=0){c=keep.get(far);keep.delete(far)}}else if(!c){c=document.createElement('canvas');c.width=sc.width;c.height=sc.height}
if(c){c.getContext('2d',{alpha:false}).drawImage(f,0,0,c.width,c.height);keep.set(i,c)}}f.close();if(!gone){pump();kick()}};
const pump=()=>{if(!dec||flushing||dec.state!=='configured')return;while(dec.decodeQueueSize<6&&busy.size<12){let d=-1;for(let j=0;j<10;j++){const i=q.at+j*dir;if(i<0||i>=X.n)break;if(!keep.has(i)&&!busy.has(i)){d=i;break}}if(d<0)return;
let a=d;while(!X.key[a])a--;if(fed<d&&fed+1>=a)a=fed+1;if(X.off[d]+X.size[d]>have)return;
for(let i=a;i<=d;i++){busy.add(i);dec.decode(new EncodedVideoChunk({type:X.key[i]?'key':'delta',timestamp:Math.round(i*1e6/FPS),duration:Math.round(1e6/FPS),data:buf.subarray(X.off[i],X.off[i]+X.size[i])}))}fed=d}};
/* show the wanted frame, or the closest one ready on the way to it */
q.want=(t,dt)=>{if(!X||!dec)return false;const n=clamp(Math.round(t*FPS),0,X.n-1);if(n!==q.at)dir=n>q.at?1:-1;q.at=n;let b=-1;for(const k of keep.keys())if(b<0||Math.abs(k-n)<Math.abs(b-n))b=k;
if(b>=0&&b!==q.on&&(b===n||q.on<0||Math.abs(b-n)<Math.abs(q.on-n))){ctx.drawImage(keep.get(b),0,0);q.on=b;q.stats.drawn++}
pump();quiet=q.on===n?0:quiet+dt;if(quiet>250&&busy.size&&!flushing){quiet=0;flushing=true;const me=dec;me.flush().catch(()=>{}).then(()=>{if(me===dec){flushing=false;fed=-99;busy.clear();pump();kick()}})}return q.on===n};
q.near=t=>q.on>=0&&Math.abs(Math.round(t*FPS)-q.on)<4;
q.close=()=>{gone=true;stop.abort();try{dec&&dec.close()}catch{}keep.clear();spare.length=0};
(async()=>{const a=await fetch(url,{signal:stop.signal});if(!a.ok||!a.body)throw Error('film');buf=new Uint8Array(+a.headers.get('content-length')||1<<22);const rd=a.body.getReader();
for(;;){const {done,value}=await rd.read();if(gone)return;if(done)break;if(have+value.length>buf.length){const b=new Uint8Array(Math.max(buf.length*2,have+value.length));b.set(buf.subarray(0,have));buf=b}buf.set(value,have);have+=value.length;
if(!X&&(X=parse())){const k=Math.min(1,1600/Math.max(X.w,X.h));sc.width=Math.round(X.w*k);sc.height=Math.round(X.h*k);q.total=X.n;cfg={codec:'avc1.'+[1,2,3].map(i=>X.avc[i].toString(16).padStart(2,'0')).join(''),description:X.avc,codedWidth:X.w,codedHeight:X.h,optimizeForLatency:true};if(!(await VideoDecoder.isConfigSupported(cfg)).supported)throw Error('codec');if(gone)return;start()}
if(X)kick()}if(!X)throw Error('film');kick()})().catch(bad);return q}
window.PPFilm={frames,FPS};})();
