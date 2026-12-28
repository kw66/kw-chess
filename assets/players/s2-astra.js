// Season 2 · Astra · browser worker entry
function kwAstraS2(createXiangqi) {
'use strict'
// Square numbers include two rows and columns of padding.
// The only loose stack reachable for a non-pawn is [1,1].
const K=1,R=2,H=3,C=4,B=5,A=6,P=7, BLACK=8, LOOSE=512, EDGE=1024
const types=' KRHCBAP'
const orth=[1,-1,13,-13], diag=[12,-12,14,-14], bigdiag=[24,-24,28,-28]
const jumps=[-27,-26,-25,-15,-11,-2,2,11,15,25,26,27]
const b=new Uint16Array(192), king=new Uint8Array(9), counts=new Int32Array(16)
const occ=new Int32Array(11), mask=new Int32Array(192), group=new Uint8Array(192)
const sq=new Uint8Array(96), row=new Int8Array(192), col=new Int8Array(192)
const h0=new Int32Array(192), h1=new Int32Array(192), h2=new Int32Array(192)
const kMoves=[], aHits=[], bHits=[], blast=[], small=[]
const dist=new Uint8Array(65536)
const gradient=new Int16Array(1024)
const value=new Int32Array(1024), psq=new Int32Array(262144), z1=new Int32Array(262144), z2=new Int32Array(262144)
// Mirrored square corrections from the games played in this seat.
const offset=[[],[5,3,-3,0,5,12,-1,2,-8,2,7,-4,1,-32,-6,6,0,1,0,0,2,4,0,0,0,3,1,1,0,0,0,0,0,1,1,-3,0,0,0,1,1,0,0,0,-1,0,0,-2,0,-2],[26,14,38,34,13,20,-1,4,2,14,-23,1,-14,-2,-8,-25,-5,-3,-6,-3,-15,-9,-4,-1,-3,-18,-4,-6,-5,-12,-5,-2,-6,-3,-1,-2,1,-4,0,4,-5,-1,2,7,2,7,-6,-11,-3,3],[-2,5,0,2,0,-8,1,-4,4,-4,-3,-1,0,4,-11,17,-3,0,-4,-14,2,-6,-11,-3,-25,-1,7,14,2,9,-6,2,-3,17,-2,3,-1,13,0,2,1,-2,1,2,0,-1,-2,-2,-1,1],[0,1,0,15,10,2,8,1,-8,5,35,15,-12,1,5,0,-2,-7,5,-5,3,-16,-3,-9,10,0,-2,-1,-1,-3,2,1,0,-3,-3,3,-4,0,-2,-4,-1,-15,-2,-7,-2,1,-2,7,-3,-6],[-2,-1,-56,27,3,0,0,0,0,1,-37,9,-4,18,-9,9,0,2,-1,3,6,1,-9,13,0,1,0,2,0,8,-33,1,1,5,-12,1,0,14,0,3,-1,0,-13,2,0,18,0,12,0,0],[-5,-9,-2,-24,-5,-3,-2,-39,3,12,-2,-32,-1,2,-2,-7,-2,8,2,22,2,-11,2,30,3,0,0,11,-1,-3,0,-2,-2,0,-5,0,0,10,-1,-10,0,-1,-1,-10,2,0,-1,-7,0,-14],[0,-1,-1,-1,2,-1,-3,0,-3,2,0,-9,-21,-7,-7,-21,-5,-7,15,20,-22,-2,-9,28,7,-19,0,4,12,10,-35,-22,-1,26,14,-11,0,-1,5,11,-16,-2,5,9,2,-59,-6,22,10,-4]]
const unit=[0,300,861,747,408,293,307,184]
let seed=8753219
function rand(){
 seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed|0
}
function square(x,y){return 28+13*y+x}
function layers(p){return (p>>4)&31}
function top(p){return p&LOOSE?1:p>>4}
function init(){
 b.fill(EDGE)
 for(let i=0;i<90;i++){
  const x=i%9,y=i/9|0,s=square(x,y)
  sq[i]=s;row[s]=y;col[s]=x;b[s]=0;mask[s]=1<<i;group[s]=i>>5
  aHits[s]=[];bHits[s]=[]
 }
 for(let i=0;i<90;i++){
  const s=sq[i],x=col[s],y=row[s]
  for(let j=0;j<90;j++){
   const t=sq[j]
   dist[s*256+t]=Math.max(Math.abs(x-col[t]),Math.abs(y-row[t]))
  }
  for(const d of jumps){
   const t=s+d
   if(group[t]===0)h0[s]|=mask[t]
   else if(group[t]===1)h1[s]|=mask[t]
   else h2[s]|=mask[t]
  }
  for(let r=1;r<=5;r++){
   const ls=[]
   for(let j=0;j<90;j++)if(i!==j&&dist[s*256+sq[j]]<=r)ls.push(sq[j])
   blast[r*256+s]=Uint8Array.from(ls)
  }
  for(const side of [0,8]){
   const pal=q=>col[q]>=3&&col[q]<=5&&(side?row[q]<=2:row[q]>=7)
   kMoves[side*256+s]=Int16Array.from(pal(s)?orth.concat(diag).filter(d=>pal(s+d)&&b[s+d]!==EDGE):orth)
  }
  for(const t of [A,B]){
   const ls=t===A?diag:bigdiag, waves=t===A?diag:orth, hits=t===A?aHits:bHits
   for(const d of ls){
    const m=s+d
    if(b[m]===EDGE)continue
    hits[m].push(s,0,1)
    for(const w of waves)for(let r=1;r<=2;r++){
     const q=m+w*r
     if(b[q]!==EDGE&&q!==s)hits[q].push(s,m,r)
    }
   }
  }
 }
 small[P]=orth;small[A]=diag;small[B]=bigdiag
 for(let p=16;p<1024;p++){
  const t=p&7,r=layers(p),side=p&8
  if(!r||!t||r>(t===K?17:t===P?5:2)||(p&LOOSE&&r!==2))continue
  let v=unit[t]*r
  if(t===K)v=r===1?0:481+Math.min(3,r-2)*218
  if(r===2&&t!==K&&t!==P)v=2*unit[t]+(p&LOOSE?19: [0,0,145,146,149,167,305][t])
  if(t===P&&r>1)v+=126*(r-1)
  value[p]=v
  gradient[p]=(side?-1:1)*r*[0,2,9,-4,14,54,66,-9][t]
  for(let j=0;j<90;j++){
   const s=sq[j],cx=4-Math.abs(col[s]-4),y=side?row[s]:9-row[s]
   const center=5-Math.abs(4.5-y)
   let bonus=0
   if(t===K)bonus=(r>1?18:-20)*y+cx*2
   if(t===R)bonus=2*cx+center
   if(t===H)bonus=3*cx+5*y+8*center
   if(t===C)bonus=4*cx+2*center+y
   if(t===B)bonus=11*cx+11*center+13*y
   if(t===A)bonus=11*cx+11*center+3*y
   if(t===P)bonus=17*cx+8*y+(y>=6?22:0)
   bonus+=offset[t][y*5+cx]
   const k=p*256+s
   psq[k]=(side?-1:1)*(v+Math.round(bonus))
   z1[k]=rand();z2[k]=Math.imul(rand(),-1640531527)
  }
 }
}
init()
// Activity of the short-range pieces depends on the remaining material.

let mass=0,slope=0
const horses=new Int32Array(11),pawns=new Int32Array(3)
let hash=0,lock=0,mat=0,sp=0
const log=new Int32Array(8192)
function replace(s,p){
 const old=b[s],a=old*256+s,c=p*256+s
 hash^=z1[a]^z1[c];lock^=z2[a]^z2[c];mat+=psq[c]-psq[a]
 if(old){
  counts[old&15]--;mass--;slope-=gradient[old]
  if((old&7)===P)pawns[group[s]]^=mask[s]
  if((old&7)===H)horses[(old&8)+group[s]]^=mask[s]
  occ[(old&8)+group[s]]^=mask[s]
  if((old&7)===K)king[old&8]=0
 }
 if(p){
  counts[p&15]++;mass++;slope+=gradient[p]
  if((p&7)===P)pawns[group[s]]^=mask[s]
  if((p&7)===H)horses[(p&8)+group[s]]^=mask[s]
  occ[(p&8)+group[s]]^=mask[s]
  if((p&7)===K)king[p&8]=s
 }
 b[s]=p
}
function put(s,p){log[sp++]=(b[s]<<8)|s;replace(s,p)}
function undo(mark){
 while(sp>mark){const z=log[--sp];replace(z&255,z>>8)}
}
function load(board){
 mass=slope=mat=hash=lock=sp=0;horses.fill(0);pawns.fill(0);counts.fill(0);occ.fill(0);king.fill(0)
 for(let i=0;i<90;i++){
  const s=sq[i],c=board[row[s]][col[s]]
  b[s]=0
  if(c)replace(s,types.indexOf(c.type)+(c.owner==='red'?0:8)+(c.layer<<4)+(c.groups.length>1?LOOSE:0))
 }
}
function encode(m){return square(m.srcCol,m.srcRow)|(square(m.col,m.row)<<8)|(m.layers<<16)}
function damage(s,n){
 const p=b[s]
 put(s,layers(p)<=n?0:(p&511)-(n<<4))
}
const sources=new Int32Array(16)
function explode(s){
 let first=0,last=1
 sources[0]=s+layers(b[s])*256
 put(s,0)
 while(first<last){
  const end=last
  while(first<end){
   const cells=blast[sources[first++]]
   for(let j=0;j<cells.length;j++){
    const a=cells[j],p=b[a]
    if(!p)continue
    if((p&7)===P){
     let found=false
     for(let z=end;z<last;z++)if((sources[z]&255)===a)found=true
     if(!found)sources[last++]=a+layers(p)*256
    }else damage(a,1)
   }
  }
  if(!king[0]||!king[8])break
  for(let j=first;j<last;j++)put(sources[j]&255,0)
 }
}
function dir(s,t){return row[s]===row[t]?(t>s?1:-1):(t>s?13:-13)}
function pushedTo(t,d){
 let q=t+d
 while(!b[q])q+=d
 const e=b[q]
 if(e===EDGE||(!((e^b[t])&8)&&(e&7)!==(b[t]&7)))q-=d
 return q
}
function land(t,p){
 const e=b[t]
 if(!e){put(t,p);return}
 const l=layers(p)
 if(!((p^e)&8)){
  put(t,((p&7)===P?0:LOOSE)|((Math.min(5,l+layers(e))<<4)+(p&15)))
 }else if(l>=layers(e))put(t,(p&7)===K?p+16:p)
 else damage(t,l)
}
function make(m){
 const s=m&255,t=(m>>8)&255,l=m>>16
 const p=b[s],f=p&7,side=p&8
 if(s===t){
  if(f===P)explode(s)
  else put(s,p&511)
  return
 }
 const q=b[t]
 put(s,l===layers(p)?0:(p&511)-(l<<4))
 const mover=(p&15)+(l<<4)
 if(!q)put(t,mover)
 else if(!((q^p)&8)&&f===R&&(q&7)!==R){
  const d=dir(s,t),a=pushedTo(t,d)
  put(t,q&LOOSE?(q&15)+16:0)
  put(t-d,mover)
  land(a,(q&15)+top(q)*16)
  return
 }else land(t,mover)
 if((f===B||f===A)&&(!q||(((q^p)&8)&&l>=layers(q)))){
  const ds=f===B?orth:diag
  for(let i=0;i<4;i++){
   const d=ds[i]
   for(let j=1;j<=l;j++){
    const a=t+d*j,e=b[a]
    if(e&&e!==EDGE&&((e^side)&8))damage(a,l)
   }
  }
 }
}
// Boolean reachability on the graph of friendly stepping stones.
let reach0=0,reach1=0,reach2=0
function reach(s,side){
 let u=h0[s],v=h1[s],w=h2[s],a=occ[side],c=occ[side+1],d=occ[side+2]
 for(;;){
  let r
  if(u&a){r=31-Math.clz32(u&a);a^=1<<r}
  else if(v&c){r=63-Math.clz32(v&c);c^=1<<r}
  else if(w&d){r=95-Math.clz32(w&d);d^=1<<r}
  else break
  const q=sq[r];u|=h0[q];v|=h1[q];w|=h2[q]
 }
 reach0=u;reach1=v;reach2=w
}
function rayCheck(k,ds,enemy,lv){
 for(let i=0;i<4;i++){
  const d=ds[i]
  let s=k+d
  while(!b[s])s+=d
  const p=b[s]
  if(p===EDGE)continue
  if((p&15)===(enemy|R)&&top(p)>=lv)return s
  if(s===k+d&&(p&15)===(enemy|P)&&top(p)>=lv)return 2
  let q=s+d
  while(!b[q])q+=d
  if(q!==s+d&&(p&8)===enemy&&(p&7)!==R&&top(p)>=lv&&(b[q]&15)===(enemy|R))return q
  if(lv>2)continue
  while(b[q]!==EDGE){
   if((b[q]&15)===(enemy|C)&&top(b[q])>=lv)return q+256
   if(q!==s+d)break
   s=q;q+=d
   while(!b[q])q+=d
  }
 }
 return false
}
const wMask=new Int32Array(256*6)
for(let r=0;r<90;r++){
 const k=sq[r]
 for(const id of [0,3]){
  const arr=id?bHits[k]:aHits[k]
  for(let j=0;j<arr.length;j+=3){
   const s=arr[j]
   wMask[k*6+id+group[s]]|=mask[s]
  }
 }
}
function waveCheck(list,target,l){
 const e=target&8,z=king[e^8]*6+((target&7)===B?3:0)
 if(!((wMask[z]&occ[e])|(wMask[z+1]&occ[e+1])|(wMask[z+2]&occ[e+2])))return false
 for(let i=0;i<list.length;i+=3){
  const p=b[list[i]]
  if((p&15)!==target)continue
  const n=top(p)
  if(n<l||n<list[i+2])continue
  const q=b[list[i+1]]
  if(!list[i+1]||!q||(((q^p)&8)&&n>=layers(q)))return true
 }
 return false
}
function bombCheck(k,side,l){
 if(counts[7]+counts[15]<l)return false
 const opp=side^8
 let n=0
 for(let i=0;i<3;i++){
  let a=pawns[i]
  while(a){
   const r=31-Math.clz32(a),s=sq[32*i+r];a^=1<<r
   const rad=layers(b[s])
   if(dist[s*256+k]<=rad){
    if(l===1&&(b[s]&8)===opp&&(b[king[opp]]>=32||dist[s*256+king[opp]]>rad))return true
    n++
   }
  }
 }
 if(n<l)return false
 const mark=sp
 for(let i=0;i<3;i++){
  let a=pawns[i]&occ[opp+i]
  while(a){
   const r=31-Math.clz32(a),s=sq[32*i+r];a^=1<<r
   explode(s)
   const lethal=!king[side]&&king[opp]!==0
   undo(mark)
   if(lethal)return true
  }
 }
 return false
}
function danger(side){
 const k=king[side], l=layers(b[k]), enemy=side^8
 if(!k)return 1
 const e=king[enemy]
 if(e&&dist[e*256+k]===1&&layers(b[e])>=l){
  const km=kMoves[enemy*256+e]
  for(let j=0;j<km.length;j++)if(e+km[j]===k)return 2
 }
 if(l<=2&&counts[enemy|H]){
  reach(k,enemy)
  const x=reach0&horses[enemy],y=reach1&horses[enemy+1],z=reach2&horses[enemy+2]
  if(x|y|z){
   if(l===1)return 2
   if(x&&top(b[sq[31-Math.clz32(x)]])>=l||y&&top(b[sq[63-Math.clz32(y)]])>=l||z&&top(b[sq[95-Math.clz32(z)]])>=l)return 2
  }
 }
 if(counts[enemy|R]||counts[enemy|C]||counts[enemy|P]){
  const rc=rayCheck(k,orth,enemy,l);if(rc)return rc
 }
 if(l<=2&&(counts[enemy|B]&&waveCheck(bHits[k],B|enemy,l)||counts[enemy|A]&&waveCheck(aHits[k],A|enemy,l)))return 1
 return counts[enemy|P]&&bombCheck(k,side,l)?1:false
}
// Compress the evasion list before move ordering. A horse jump cannot be
// blocked by adding a defender. On a checking line the screen may change.
function evasionList(side,c,start,end){
 if(c===1||rootLen+(start>>9)>=199)return end
 const k=king[side],a=c&255
 let n=start
 const hz=row[k]===row[a],pos=hz?row[k]:col[k],lo=k<a?k:a,hi=k<a?a:k
 for(let j=start;j<end;j++){
  const m=mlist[j],s=m&255,t=(m>>8)&255
  if(!gain[j]&&s!==k){
   if((b[s]&7)===R&&b[t]&&(b[t]&7)!==R){}
   else if(c===2||s===t)continue
   else if((t<=lo||t>=hi||(hz?row[t]:col[t])!==pos)&&
    (c<256||s<=lo||s>=hi||(hz?row[s]:col[s])!==pos))continue
  }
  mlist[n]=m;gain[n++]=gain[j]
 }
 return n
}
const STRIDE=512, MAX=88, mlist=new Int32Array(MAX*STRIDE),gain=new Int32Array(MAX*STRIDE)
let nm=0,win=0,onlyTakes=false
const KILL=30000,DRAW=28000
function emit(s,t,l,g){
 if(onlyTakes&&g<=0)return
 const m=s|(t<<8)|(l<<16)
 mlist[nm]=m;gain[nm++]=g
 if(g>=KILL)win=m
}
function hit(p,n){
 if((p&7)===K&&layers(p)<=n)return KILL
 return value[p]-(layers(p)<=n?0:value[(p&511)-16*n])
}
function add(s,t,p){
 const e=b[t]
 if(e===EDGE)return
 const f=p&7,side=p&8,a=top(p),min=f===K?a:1
 if(e&&(e&8)===side){
  if(onlyTakes||f!==(e&7)||f===K)return
  for(let l=a;l>=min;l--)emit(s,t,l,0)
  return
 }
 if(onlyTakes&&!e&&f!==A&&f!==B)return
 for(let l=a;l>=min;l--){
  let g=0
  if(e){
   g=hit(e,l)
   if(l<layers(e)){
    g-=f===K?KILL:value[(p&15)+l*16]
    emit(s,t,l,g||-1);continue
   }
   if(f===K)g+=value[p+16]-value[p]
  }
  if(f===A||f===B){
   const ds=f===A?diag:orth
   for(let i=0;i<4;i++){
    const d=ds[i]
    for(let j=1;j<=l;j++){
     const q=b[t+d*j]
     if(q&&q!==EDGE&&(q&8)!==side)g+=hit(q,l)
    }
   }
  }
  emit(s,t,l,g)
 }
}
function charge(s,t,p){
 const d=dir(s,t),q=b[t],a=pushedTo(t,d),e=b[a]
 let g=0
 if(e&&((e^p)&8)){
  const l=top(q)
  g=hit(e,l)
  if(l<layers(e)){g-=(q&7)===K?KILL:value[(q&15)+l*16];if(!g)g=-1}
  else if((q&7)===K)g+=value[q+16]-value[q]
 }
 for(let l=top(p);l>=1;l--)emit(s,t,l,g)
}
function genBomb(s,p){
 const side=p&8, cells=blast[layers(p)*256+s]
 let v=-value[p],chain=false
 for(let i=0;i<cells.length;i++){
  const e=b[cells[i]]
  if(!e)continue
  if((e&7)===K||(e&7)===P){chain=true;break}
  v+=((e^side)&8)?hit(e,1):-hit(e,1)
 }
 if(chain){
  const mark=sp,prev=mat
  explode(s)
  v=!king[side]?(king[side^8]?-KILL:DRAW):!king[side^8]?KILL:(side?prev-mat:mat-prev)
  undo(mark)
 }
 emit(s,s,layers(p),v||-1)
}
function genSlider(s,p){
 const rook=(p&7)===R
 for(let i=0;i<4;i++){
  const d=orth[i];let t=s+d
  while(!b[t]){
   if(!onlyTakes)add(s,t,p)
   t+=d
  }
  const e=b[t]
  if(e===EDGE)continue
  if(rook){
   if(((p^e)&8)||(e&7)===R)add(s,t,p)
   else if(t!==s+d)charge(s,t,p)
  }else{
   if((p&15)===(e&15))add(s,t,p)
   for(;;){
    const last=t
    t+=d
    while(!b[t]){
     if(!onlyTakes)add(s,t,p)
     t+=d
    }
    if(b[t]===EDGE)break
    add(s,t,p)
    if(t!==last+d)break
   }
  }
 }
}
function genHorse(s,p){
 const side=p&8
 reach(s,side)
 for(let i=0;i<3;i++){
  let a=i===0?reach0:i===1?reach1:reach2
  if(onlyTakes)a&=occ[(side^8)+i]
  else a&=~occ[side+i]|horses[side+i]
  while(a){
   const r=31-Math.clz32(a),t=sq[32*i+r];a^=1<<r
   if(t!==s)add(s,t,p)
  }
 }
}
function generate(side,ply,takes){
 nm=ply*STRIDE;win=0;onlyTakes=takes
 for(let i=0;i<3;i++){
  let a=occ[side+i]
  while(a){
   const r=31-Math.clz32(a),s=sq[32*i+r];a^=1<<r
   const p=b[s],f=p&7
   if(p&LOOSE)emit(s,s,2,value[p&511]-value[p])
   if(f===H)genHorse(s,p)
   else if(f===R||f===C)genSlider(s,p)
   else {
    const ds=f===K?kMoves[side*256+s]:small[f]
    for(let j=0;j<ds.length;j++)add(s,s+ds[j],p)
    if(f===P)genBomb(s,p)
   }
  }
 }
 return nm
}
const MATE=31000, LIMIT=30000, INF=32000, SPACE=1048576
let TT=262144
const keys=new Int32Array(SPACE*2), bestMove=new Int32Array(SPACE*2), ttScore=new Int16Array(SPACE*2)
const ttDepth=new Int8Array(SPACE*2), flag=new Int8Array(SPACE*2)
const order=new Int32Array(MAX*STRIDE),hist=new Int32Array(16*256), killers=new Int32Array(MAX*2)
const prevHash=new Int32Array(300),prevLock=new Int32Array(300)
let startTime=0,stop=0,expired=false, nodes=0,qn=0,rootLen=0,rootDep=0,rootBest=0,pick=0,rootSide=0,contempt=0
const unpack=(v,ply)=>v>LIMIT?v-ply:v< -LIMIT?v+ply:v
function probe(side){
 const ix=(hash^side)&(TT-1)
 return (keys[ix]===lock&&flag[ix])||!flag[ix+TT]?ix:keys[ix+TT]===lock?ix+TT:ix
}
function storeTT(ix,d,v,m,bound,ply){
 if(ix<TT&&flag[ix]&&keys[ix]!==lock&&ttDepth[ix]>d)ix+=TT
 if(flag[ix]&&keys[ix]===lock&&ttDepth[ix]>d+1&&bound!==3)return
 keys[ix]=lock
 bestMove[ix]=m
 ttDepth[ix]=d
 ttScore[ix]=v>LIMIT?v+ply:v< -LIMIT?v-ply:v
 flag[ix]=bound
}
function repeated(ply){
 const j=rootLen+ply
 let n=0
 for(let i=j-4;i>=0;i-=2){
  if(hash===prevHash[i]&&lock===prevLock[i]){
   if(i>=rootLen||++n===2)return true
  }
 }
 return false
}
function history(input){
 const h=input.history||[]
 rootLen=h.length
 if(rootLen){
  const rows=['RHBAKABHR','.........','.C.....C.','P.P.P.P.P','.........','.........','P.P.P.P.P','.C.....C.','.........','RHBAKABHR']
  load(rows.map((r,i)=>Array.from(r,c=>c==='.'?null:{type:c,layer:1,groups:[1],owner:i<5?'black':'red'})))
  for(let j=0;j<rootLen;j++){
   prevHash[j]=hash;prevLock[j]=lock
   make(encode(h[j]));sp=0
  }
 }
 load(input.board)
 prevHash[rootLen]=hash;prevLock[rootLen]=lock
}
function pawnReach(){
 let v=0
 for(let i=0;i<3;i++){
  let a=pawns[i]
  while(a){
   const r=31-Math.clz32(a),s=sq[i*32+r];a^=1<<r
   const p=b[s],c=p&8,other=c^8,rad=layers(p)
   const d=dist[256*s+king[other]],e=dist[256*s+king[c]]
   const x=Math.max(0,3+rad-d)*(b[king[other]]<32?12:6)-Math.max(0,3+rad-e)*5
   v+=c?-x:x
  }
 }
 return v
}
function evaluate(side){
 const weight=Math.max(-10,Math.min(11,mass-15))
 let score=mat+Math.trunc(slope*weight/10)+pawnReach()
 if(b[king[8]]>=32)score-=counts[R]*68+counts[H]*24+counts[C]*16
 if(b[king[0]]>=32)score+=counts[R|8]*68+counts[H|8]*24+counts[C|8]*16
 return (side?-score:score)+15
}
function priority(m,g,ply){
 const t=(m>>8)&255,s=m&255,p=b[s],f=p&7
 if(g===DRAW)return 310000
 if(g!==0){
  if(g<0)return -110000+g
  return 150000+g*64-(f===K?0:unit[f])
 }
 let o=hist[(p&15)*256+t]
 if(m===killers[ply*2])return 110000+o
 if(m===killers[ply*2+1])return 100000+o
 if(m===counters[lineId[ply]])return 94000+o
 if(t===s)return o+2100
 const q=b[t]
 if(q&&((q^p)&8)===0){
  if((q&7)===f)return o+(f===P?390:140)
  return o+300
 }
 return o+((p&8)?-1:1)*(psq[p*256+t]-psq[p*256+s])*7
}
function sortMoves(start,end,ttm,ply){
 for(let i=start;i<end;i++){
  const m=mlist[i]
  order[i]=m===ttm?10000000:priority(m,gain[i],ply)
 }
}
function nextMove(i,end){
 let at=i,top=order[i]
 for(let j=i+1;j<end;j++)if(order[j]>top){top=order[j];at=j}
 if(at!==i){
  const m=mlist[at],g=gain[at]
  mlist[at]=mlist[i];gain[at]=gain[i];order[at]=order[i]
  mlist[i]=m;gain[i]=g;order[i]=top
 }
 return mlist[i]
}
function update(m,n){
 const z=(b[m&255]&15)*256+((m>>8)&255)
 hist[z]+=n-((hist[z]*Math.abs(n))>>14)
}
function improve(m,ply,d,start,i){
 if(killers[2*ply]!==m){killers[2*ply+1]=killers[2*ply];killers[2*ply]=m}
 const bonus=Math.min(1800,d*d*45+65)
 update(m,bonus)
 for(let j=start;j<i;j++)if(!gain[j])update(mlist[j],-bonus)
}
function checkTime(){
 if((++nodes&127)===0&&Date.now()>=stop)expired=true
 return expired
}
function draw(side){return side===rootSide?-contempt:contempt}
function quiet(side,ply,alpha,beta,checked,left){
 qn++
 if(checkTime())return 0
 if(rootLen+ply>=200||repeated(ply))return draw(side)
 if(ply>=MAX-2)return evaluate(side)
 const ix=probe(side)
 let tt=0
 if(keys[ix]===lock&&flag[ix]){
  const v=unpack(ttScore[ix],ply)
  if(flag[ix]===3||(flag[ix]===1?v>=beta:v<=alpha))return v
  tt=bestMove[ix]
 }
 const orig=alpha
 let best= -INF,bm=0
 const stand=evaluate(side)
 if(!checked){
  if(stand>=beta)return stand
  if(stand>alpha)alpha=stand
  best=stand
 }
 const start=ply*STRIDE;let end=generate(side,ply,!checked)
 if(win)return MATE-ply-1
 if(left<=0&&!checked||left<=-3)return stand-(checked?100:0)
 if(end===start)return checked?draw(side):best
 if(checked)end=evasionList(side,checked,start,end)
 prevHash[rootLen+ply]=hash;prevLock[rootLen+ply]=lock
 sortMoves(start,end,tt,ply)
 const mark=sp,other=side^8
 let searched=0
 for(let i=start;i<end;i++){
  const m=nextMove(i,end),g=gain[i]
  if(!checked&&g<0)continue
  if(!checked&&g!==DRAW&&stand+g+140<alpha)continue
  if(g<=-KILL+1200)continue
  let score
  if(g===DRAW)score=draw(side)
  else{
   make(m)
   if(!king[side]||checked&&ply&&rootLen+ply+1<200&&danger(side)){
    undo(mark);continue
   }
   score=-quiet(other,ply+1,-beta,-alpha,danger(other),left-1)
   undo(mark)
   if(expired)return 0
  }
  searched++
  if(score>best){
   best=score;bm=m
   if(score>alpha){
    alpha=score
    if(score>=beta)break
   }
  }
 }
 if(checked&&!searched)best= -MATE+ply+2
 storeTT(ix,0,best,bm,best>=beta?1:best>orig?3:2,ply)
 return best
}
const counters=new Int32Array(4096),lineId=new Int32Array(MAX+1)
function search(side,ply,d,alpha,beta,checked,canNull){
 if(d<=0)return quiet(side,ply,alpha,beta,checked,10)
 if(checkTime())return 0
 const root=ply===0,other=side^8
 if(!root){
  if(rootLen+ply>=200||repeated(ply))return draw(side)
  if(ply>=MAX-2)return evaluate(side)
  if(alpha>=MATE-ply-1)return alpha
  if(beta<=-MATE+ply+1)return beta
 }
 const pv=beta-alpha>1,orig=alpha
 const ix=probe(side)
 let tt=0
 if(keys[ix]===lock&&flag[ix]){
  tt=bestMove[ix]
  if(!pv&&ttDepth[ix]>=d){
   const v=unpack(ttScore[ix],ply)
   if(flag[ix]===3||(flag[ix]===1?v>=beta:v<=alpha))return v
  }
 }
 if(root&&pick)tt=pick
 prevHash[rootLen+ply]=hash;prevLock[rootLen+ply]=lock
 const stand=evaluate(side)
 if(!pv&&!checked&&Math.abs(beta)<LIMIT){
  if(d<=3&&stand>=beta+140*d)return stand
  if(canNull&&d>=3&&stand>=beta&&(counts[side|R]||counts[side|H]||counts[side|C]||counts[side|B])){
   if(danger(other))return MATE-ply-1
   lineId[ply+1]=0
   const score=-search(other,ply+1,d-3-(d/5|0),-beta,1-beta,false,false)
   if(expired)return 0
   if(score>=beta)return score>LIMIT?beta:score
  }
 }
 const start=ply*STRIDE,mark=sp
 let best= -INF,bm=0,played=0,quiets=0
 const ext=checked&&ply<rootDep*2&&ply>0?1:0
 const staged=!root&&!checked&&!tt&&!pv
 const cm=counters[lineId[ply]]
 for(let pass=staged?0:1;pass<2;pass++){
  let end=generate(side,ply,pass===0)
  if(win){if(root)rootBest=win;return MATE-ply-1}
  if(end===start&&pass)return draw(side)
  if(checked)end=evasionList(side,checked,start,end)
  if(staged&&pass){
   let n=start
   for(let j=start;j<end;j++)if(!gain[j]||gain[j]<0){
    mlist[n]=mlist[j];gain[n++]=gain[j]
   }
   end=n
  }
  sortMoves(start,end,tt,ply)
  for(let i=start;i<end;i++){
   const m=nextMove(i,end),g=gain[i]
   if(root&&(losing[m&65535]&(1<<(m>>16))))continue
   if(!g&&!checked&&!pv&&best> -LIMIT&&d<=3&&quiets>=4+d*d*4)break
   if(g<0&&(checked===false&&best> -LIMIT&&d<=2||g< -20000))continue
   let v
   const mid=(b[m&255]&15)*256+((m>>8)&255)
   if(g===DRAW)v=draw(side)
   else{
    make(m)
    if(!king[side]||checked&&ply&&rootLen+ply+1<200&&danger(side)){
     undo(mark);continue
    }
    const check=danger(other),nd=d+ext-1
    let reduction=0
    if(!checked&&!check&&!g){
     quiets++
     if(!root&&best> -LIMIT){
      if(!pv&&d<=3&&stand+140*d<alpha&&quiets>2){
       undo(mark);continue
      }
      if(d>=2&&played>=(pv?4:2)&&order[i]<95000&&m!==cm){
       reduction=1+(d>=4&&played>=9?1:0)+(d>=6&&played>=21?1:0)
       if(hist[mid]>4000)reduction--
       if(!pv&&hist[mid]<-2500&&d>=4)reduction++
      }
     }
     if(root&&d>=3&&played>=9)reduction=1+(played>=35&&d>=6?1:0)
    }
    lineId[ply+1]=mid
    if(!played)v=-search(other,ply+1,nd,-beta,-alpha,check,true)
    else{
     v=-search(other,ply+1,nd-reduction,-alpha-1,-alpha,check,true)
     if(v>alpha&&reduction&&!expired)v=-search(other,ply+1,nd,-alpha-1,-alpha,check,true)
     if(v>alpha&&v<beta&&pv&&!expired)v=-search(other,ply+1,nd,-beta,-alpha,check,true)
    }
    undo(mark)
    if(expired)return 0
   }
   played++
   if(v>best){
    best=v;bm=m
    if(root&&(v>alpha||played===1))rootBest=m
    if(v>alpha){
     alpha=v
     if(v>=beta){
      if(!g){
       improve(m,ply,d,start,i)
       if(lineId[ply])counters[lineId[ply]]=m
      }
      storeTT(ix,d,best,bm,1,ply)
      return best
     }
    }
   }
  }
 }
 if(best===-INF)best=-MATE+ply+2
 storeTT(ix,d,best,bm,best>orig?3:2,ply)
 return best
}
const losing=new Int32Array(65536)
function insurance(input,side){
 const other=side^8
 let best= -100000,index=0,safe=0,unique=0
 losing.fill(0)
 for(let i=0;i<input.choices.length;i++){
  const a=input.choices[i],m=encode(a)
  make(m)
  if(king[side]&&!king[other]){undo(0);return -i-1}
  const drawNow=!king[side]&&!king[other]||!!king[side]&&(rootLen===199||repeated(1))
  const risk=!drawNow&&(!king[side]||danger(side))
  if(risk)losing[m&65535]|=1<<(m>>16)
  else {safe++;unique=i}
  const v=drawNow?0:!king[side]?-90000:evaluate(side)-(risk?45000:0)
  if(v>best){best=v;index=i}
  undo(0)
 }
 if(safe===1)return -unique-1
 if(!safe||rootLen===199)return -index-1
 return index
}
// Exact early positions selected in deep searches and paired trials.
// Entries: history length, both position keys, encoded move.
const opening=[[0,114541002,-2097952569,74622],[1,-1860621477,-2010276526,74525],[1,1673914976,-1278918508,72995],[2,-2024061195,377857167,98168],[2,-447466481,-635439811,96126],[3,441537815,2017778942,81463],[3,1454975469,-923767321,79421],[3,1559935610,-1728792640,81463],[3,1708648517,1698419386,79421],[3,-753427688,1171640722,81463],[3,859184578,-336726051,79421]]
function choose(input){
 startTime=Date.now()
 const timeout=input.timeout||500
 const until=Math.min(input.deadline||Infinity,startTime+timeout)
 const margin=input.deadline?Math.min(125,62+timeout*.014):0
 stop=until-margin
 expired=false;nodes=qn=pick=rootBest=0
 TT=timeout>=1200?1048576:timeout>=250?524288:131072
 flag.fill(0,0,2*TT);hist.fill(0);killers.fill(0);counters.fill(0);lineId.fill(0)
 history(input)
 const side=rootSide=input.turn==='red'?0:8
 contempt=20
 const fallback=insurance(input,side)
 if(fallback<0)return {index:-fallback-1}
 if(rootLen<=3){
  for(const [ply,h,z,m] of opening){
   if(ply!==rootLen||h!==hash||z!==lock||(losing[m&65535]&(1<<(m>>16))))continue
   for(let i=0;i<input.choices.length;i++)if(encode(input.choices[i])===m)return {index:i}
  }
 }
 if(Date.now()>=stop)return {index:fallback}
 const checked=danger(side)
 let score=0,depth=0
 for(rootDep=1;rootDep<=36;rootDep++){
  let delta=rootDep>3?85:INF,alpha=Math.max(-INF,score-delta),beta=Math.min(INF,score+delta)
  for(;;){
   rootBest=0
   const v=search(side,0,rootDep,alpha,beta,checked,false)
   if(rootBest)pick=rootBest
   if(expired)break
   if(v<=alpha)alpha=Math.max(-INF,v-delta)
   else if(v>=beta)beta=Math.min(INF,v+delta)
   else{score=v;depth=rootDep;break}
   delta*=2
  }
  if(expired||Math.abs(score)>LIMIT||Date.now()-startTime>0.79*(stop-startTime))break
 }
 let index=fallback
 for(let i=0;i<input.choices.length;i++)if(encode(input.choices[i])===pick&&!(losing[pick&65535]&(1<<(pick>>16)))){index=i;break}
 return {index}
}
return choose;
}
