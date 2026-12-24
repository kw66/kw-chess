// Browser entry. Each call starts a new search with only the supplied game history.
function chooseAstra(position, rules) {
  'use strict';
  // Seven souls. Mailbox with two rows/columns of guard squares.
  const P=1,A=2,B=3,C=4,R=5,H=6,K=7, SEP=256, WALL=15+512;
  const INF=32000, MATE=30000, MAX=96;
  const names=' PABCRHK', dirs=[1,-1,16,-16], diag=[17,-17,15,-15];
  const sq=(x,y)=>34+x+16*y, row=s=>(s-34)>>4, col=s=>(s-34)&15;
  const dist=(s,t)=>Math.max(Math.abs(row(s)-row(t)),Math.abs(col(s)-col(t)));
  // A cell contains type, side, height minus one and a split-stack flag.
  // Non-pawns have at most two copies. A loose stack always has groups [1,1].
  const side=p=>p&8, type=p=>p&7, layer=p=>((p>>4)&15)+1, top=p=>p&SEP?1:layer(p);
  const piece=(i,n)=>i+((n-1)<<4), sign=c=>1-(c>>2);
  const board=new Int32Array(256).fill(WALL), pos=new Int32Array(128), count=new Int32Array(16);
  const king=c=>pos[(c+K)<<3];
  const cells=[],bit=new Int32Array(256), block=new Int32Array(256);
  const occ=new Int32Array(12);
  const h0=new Int32Array(256),h1=new Int32Array(256),h2=new Int32Array(256);
  const near0=new Int32Array(256),near1=new Int32Array(256),near2=new Int32Array(256);
  const step=Array.from({length:16},()=>Array(256)),wave=Array.from({length:16},()=>Array(256));
  const blast=Array.from({length:6},()=>Array(256));
  const possible=new Int8Array(65536), arrow=new Int8Array(65536);
  const palace=(s,c)=>col(s)>=3&&col(s)<=5&&(c?row(s)<=2:row(s)>=7);
  for(let y=0;y<10;y++)for(let x=0;x<9;x++){
    let s=sq(x,y);bit[s]=1<<cells.length;block[s]=cells.length>>5;
    board[s]=0;cells.push(s);
  }
  for(let s of cells){
    for(let c of [0,8])for(let t of [K,P,A,B,H]){
      let ds=t===H?[14,18,-14,-18,31,32,33,-31,-32,-33,2,-2]:
        t===A?diag:t===B?diag.map(x=>x*2):t===K&&palace(s,c)?dirs.concat(diag):dirs;
      step[t+c][s]=ds.map(d=>s+d).filter(v=>board[v]===0&&(t!==K||!palace(s,c)||palace(v,c)));
    }
    for(let t of [A,B])for(let n=1;n<=2;n++){
      let ds=t===A?diag:dirs;
      wave[t+n*4][s]=(n===2?ds.concat(ds.map(x=>x*2)):ds).map(d=>s+d).filter(v=>board[v]===0);
    }
    for(let n=1;n<=5;n++)blast[n][s]=cells.filter(v=>dist(s,v)<=n&&v!==s);
    for(let v of step[H][s])[h0,h1,h2][block[v]][s]|=bit[v];
    for(let v of blast[1][s])[near0,near1,near2][block[v]][s]|=bit[v];
  }
  for(let s of cells){
    for(let v of cells){
      if(col(s)===col(v))arrow[(s<<8)|v]=Math.sign(v-s)*16;
      if(row(s)===row(v))arrow[(s<<8)|v]=Math.sign(v-s);
      for(let t of [A,B])for(let n=1;n<=2;n++){
        if(step[t][s].some(u=>u===v||wave[t+n*4][u].includes(v)))possible[(s<<8)|v]|=1<<(t+2*n);
      }
    }
  }
  // Material and square terms were calibrated on games between my own versions.
  const value=new Int32Array(512), psq=new Int32Array(512*256);
  const z1=new Int32Array(512*256), z2=new Int32Array(512*256);
  let seed=178311845;
  function rand(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed|0}
  const base=[0,331,355,332,503,986,1148,0];
  const kingWorth=n=>n<=1?0:n===2?600:950+(n-3)*245;
  for(let p=1;p<512;p++){
    let t=type(p),c=side(p),n=layer(p);
    value[p]=t===K?kingWorth(n):base[t]*n;
    if(n>1&&t!==K)value[p]+=t===P?170*(n-1):(p&SEP?(t===H?94:t>=C?34:8):t===H?394:t>=C?267:196);
    for(let s of cells){
      let y=c?row(s):9-row(s),x=4-Math.abs(col(s)-4),center=Math.min(y,9-y)+x;
      let score=0;
      if(t===P)score=(y-3)*8+(x-2)*27+(y>=6?22:0)+(n>1?y*11:0)-56;
      if(t===A)score=(x-2)*6+(y-3)*2;
      if(t===B)score=(x-2)*3+(y-3)*14+(x>=2&&y>=4?7:0)-13;
      if(t===C)score=(x-2)*13-3*(y-3);
      if(t===R)score=(x-2)*7-(y-3)+(y===0?-6:3);
      if(t===H)score=(x-2)*4+(y-3)*6-28;
      if(t===K)score=(y===0?10:y===1?0:-19)+(x===4&&y===1?19:0);
      let i=(p<<8)+s;
      psq[i]=sign(c)*(value[p]+score);
      z1[i]=rand();z2[i]=Math.imul(rand(),0x85ebca6b);
    }
  }
  let key=0,lock=0,mat=0;
  const log=new Int32Array(16384);
  let sp=0;
  // Square replacement updates both position keys, evaluation, occupancy and
  // piece lists. The undo stack contains only previous square contents.
  function put(s,p){
    let o=board[s];
    if(o){
      let id=o&15,j=id<<3,last=--count[id];
      if(last&&pos[j]!==s){j++;while(pos[j]!==s)j++}
      pos[j]=pos[(id<<3)+last];
      occ[side(o)+block[s]]^=bit[s];
    }
    if(p){
      let id=p&15;pos[(id<<3)+count[id]++]=s;
      occ[side(p)+block[s]]^=bit[s];
    }
    let u=(o<<8)+s,v=(p<<8)+s;
    key^=z1[u]^z1[v];lock^=z2[u]^z2[v];mat+=psq[v]-psq[u];
    board[s]=p;
  }
  function set(s,p){log[sp++]=s|(board[s]<<8);put(s,p)}
  function undo(mark){while(sp>mark){let a=log[--sp];put(a&255,a>>8)}}
  function encode(b){
    let t=names.indexOf(b.type),i=t+(b.owner==='black'?8:0);
    return piece(i,b.layer)|(b.groups?.length>1?SEP:0)
  }
  function load(b){
    key=lock=mat=sp=0;pos.fill(0);count.fill(0);occ.fill(0);
    for(let v of cells){
      board[v]=0;let p=b[row(v)][col(v)];
      if(p)put(v,encode(p));
    }
  }
  // Source, target and moving group size uniquely identify a referee choice.
  function moveCode(m){return sq(m.srcCol,m.srcRow)|(sq(m.col,m.row)<<8)|(m.layers<<16)}
  function damage(p,n){return layer(p)>n?piece(p&15,layer(p)-n):0}
  function combine(p,d){return type(p)===P?piece(p&15,Math.min(5,layer(p)+layer(d))):piece(p&15,layer(p)+layer(d))|SEP}
  function fight(v,p,d){
    if(!d)set(v,p);
    else if(!((p^d)&8))set(v,combine(p,d));
    else if(layer(p)>=layer(d))set(v,type(p)===K?p+16:p);
    else set(v,damage(d,layer(p)));
  }
  function pushed(v,dir){
    let w=v+dir;
    while(!board[w])w+=dir;
    let p=board[w];
    return p===WALL||side(p)===side(board[v])&&type(p)!==type(board[v])?w-dir:w;
  }
  // Simultaneous waves of detonations. Each square is enqueued at most once.
  const bqueue=new Int32Array(128), bhits=new Int32Array(256),btargets=new Int32Array(128);
  function blow(s){
    let start=0,end=1;bqueue[0]=s;bhits[s]=1;
    do{
      let n=0,last=end;
      for(;start<last;start++){
        let v=bqueue[start],area=blast[layer(board[v])][v];
        set(v,0);bhits[v]=0;
        for(let j=0;j<area.length;j++){
          let w=area[j],d=board[w];
          if(!d)continue;
          if(type(d)===P){if(!bhits[w]){bhits[w]=1;bqueue[end++]=w}}
          else if(!bhits[w]++)btargets[n++]=w;
        }
      }
      for(let j=0;j<n;j++){let v=btargets[j];set(v,damage(board[v],bhits[v]));bhits[v]=0}
      if(!count[K]||!count[K+8]){while(start<end)bhits[bqueue[start++]]=0;break}
    }while(start<end)
  }
  function make(m){
    let s=m&255,v=(m>>8)&255,n=m>>16,o=board[s],t=o&7,p=piece(o&15,n),d=board[v];
    if(s===v){if(t===P)blow(s);else set(s,o&255);return}
    set(s,damage(o,n));
    if(t===R&&d&&side(o)===side(d)&&type(d)!==R){
      let a=arrow[(s<<8)|v],w=pushed(v,a),q=piece(d&15,top(d));
      set(v,damage(d,top(d)));set(v-a,p);fight(w,q,board[w]);return
    }
    fight(v,p,d);
    if((t===A||t===B)&&(!d||side(o)!==side(d)&&n>=layer(d))){
      let area=wave[t+n*4][v];
      for(let j=0;j<area.length;j++){
        let w=area[j],q=board[w];if(q&&((o^q)&8))set(w,damage(q,n));
      }
    }
  }
  function pop(x){x-=(x>>>1)&0x55555555;x=(x&0x33333333)+((x>>>2)&0x33333333);return Math.imul((x+(x>>>4))&0xf0f0f0f,0x1010101)>>>24}
  let hX=0,hY=0,hZ=0;
  // Flood through the moving side's jumping network, in three 32-bit masks.
  // Only friendly occupancy matters, so many positions share the same reach.
  const hCache=new Int32Array(8*8192);
  function reach(s,c){
    let i=((Math.imul(occ[c],0x17126e47)^Math.imul(occ[c+1],0x39a735fd)^Math.imul(occ[c+2],0x27ab174b)^Math.imul(s,0x74657439))>>>19)<<3;
    if(hCache[i]===s&&hCache[i+1]===occ[c]&&hCache[i+2]===occ[c+1]&&hCache[i+3]===occ[c+2]){
      hX=hCache[i+4];hY=hCache[i+5];hZ=hCache[i+6];return;
    }
    hCache[i]=s;hCache[i+1]=occ[c];hCache[i+2]=occ[c+1];hCache[i+3]=occ[c+2];
    let x=h0[s],y=h1[s],z=h2[s],a=occ[c],b=occ[c+1],d=occ[c+2];
    if(block[s]===0)a&=~bit[s];else if(block[s]===1)b&=~bit[s];else d&=~bit[s];
    for(;;){
      let m=x&a;
      if(m){let t=m&-m;a^=t;s=cells[31-Math.clz32(t)]}
      else if(m=y&b){let t=m&-m;b^=t;s=cells[63-Math.clz32(t)]}
      else if(m=z&d){let t=m&-m;d^=t;s=cells[95-Math.clz32(t)]}
      else break;
      x|=h0[s];y|=h1[s];z|=h2[s];
    }
    hCache[i+4]=hX=x;hCache[i+5]=hY=y;hCache[i+6]=hZ=z;
  }
  function hits(s){return ((block[s]===0?hX:block[s]===1?hY:hZ)&bit[s])!==0}
  function horseAttack(c,v,n){
    let l=count[c+H],b=(c+H)<<3;
    for(let j=0;j<l;j++){
      let s=pos[b+j];if(top(board[s])<n)continue;
      reach(s,c);if(hits(v))return true;
      if(l>1&&hits(pos[b+1]))break;
    }
    return false;
  }
  function abAttack(c,k,n){
    for(let t=A;t<=B;t++){
      let id=c+t;
      for(let j=0;j<count[id];j++){
        let s=pos[(id<<3)+j],a=top(board[s]);
        if(n>a||!(possible[(s<<8)|k]&(1<<(t+2*a))))continue;
        let ls=step[t][s];
        for(let f=0;f<ls.length;f++){
          let v=ls[f],d=board[v];
          if(!d||side(d)!==c&&layer(d)<=a){
            if(v===k||wave[t+a*4][v].includes(k))return true;
          }
        }
      }
    }
    return false;
  }
  function blastAttack(c,k,n){
    let num=count[c+P];if(!num)return false;
    let hits=0,opp=c^8;
    for(let j=0;j<num;j++){
      let s=pos[((c+P)<<3)+j];if(dist(s,k)<=layer(board[s])){
        if(n===1&&dist(s,king(c))>layer(board[s]))return true;
        hits++;
      }
    }
    for(let j=0;j<count[opp+P];j++){
      let s=pos[((opp+P)<<3)+j];if(dist(s,k)<=layer(board[s]))hits++;
    }
    if(hits<n)return false;
    // Save sources since detonation can permute piece lists.
    let src=[];for(let j=0;j<num;j++)src.push(pos[((c+P)<<3)+j]);
    for(let s of src){
      let mark=sp;blow(s);
      let won=count[c+K]&&!count[opp+K];undo(mark);if(won)return true;
    }
    return false;
  }
  function lineAttack(c,k,n){
    for(let j=0;j<4;j++){
      let a=dirs[j],s=k+a;
      while(!board[s])s+=a;
      let p=board[s];if(p===WALL)continue;
      let canCharge=side(p)===c&&top(p)>=n&&type(p)!==R;
      if(side(p)===c&&type(p)===R&&top(p)>=n)return a;
      let v=s+a;
      if(canCharge&&!board[v]&&count[c+R]){
        let w=v+a;while(!board[w])w+=a;
        if((board[w]&15)===(c+R))return a;
      }
      if(!count[c+C])continue;
      // The segment nearest the king ends at the first occupied square.
      // A cannon can be anywhere beyond a contiguous run of screens.
      while(board[v]&&board[v]!==WALL){
        if((board[v]&15)===(c+C)&&top(board[v])>=n)return a;
        v+=a;
      }
      if(board[v]===WALL)continue;
      while(!board[v])v+=a;
      if((board[v]&15)===(c+C)&&top(board[v])>=n)return a;
    }
    return false;
  }
  // A nonzero result means c could end the game on its next move.
  // The code identifies a ray or the type of possible defense.
  function attacks(c){
    let k=king(c^8),n=layer(board[k]),u=king(c);
    if(dist(k,u)===1&&top(board[u])>=n&&step[c+K][u].includes(k))return 2;
    if(count[c+C]||count[c+R]){
      let a=lineAttack(c,k,n);if(a)return a;
    }
    if(n<=2){
      if(horseAttack(c,k,n))return 2;
      if(abAttack(c,k,n))return 3;
    }
    if(count[c+P]){
      for(let j=0;j<4;j++){
        let p=board[k+dirs[j]];
        if((p&15)===(c+P)&&top(p)>=n)return 2;
      }
      if(blastAttack(c,k,n))return 4;
    }
    return 0;
  }
  function selfRisk(c,s,v){
    let k=king(c);
    return (arrow[(k<<8)|s]||arrow[(k<<8)|v])&&lineAttack(c^8,k,layer(board[k]));
  }

  // Generation is split into tactical and quiet moves. Scores are local material
  // swings (including indirect damage) scaled above the history scores.
  const lists=Array.from({length:MAX},()=>new Int32Array(384));
  const scores=Array.from({length:MAX},()=>new Int32Array(384));
  const gains=Array.from({length:MAX},()=>new Int32Array(384));
  const fromHist=new Int32Array(65536),reply=new Int32Array(4096),prev=new Int32Array(MAX),hist=new Int32Array(4096),kill1=new Int32Array(MAX),kill2=new Int32Array(MAX);
  const histIndex=(p,v)=>((p&15)<<8)|v;
  let moves,rank,swings,nm=0,full=false,hashMove=0,k1=0,k2=0,counter=0,cause=0,myK=0,theirK=0;
  const continuation=new Int16Array(1<<18);
  const follow=(last,now)=>(Math.imul(last,31807)^now)&262143;
  let lastIdx=0;
  let connectX=0,connectY=0,connectZ=0,jumpX=0,jumpY=0,jumpZ=0;
  function network(c,k){
    jumpX=jumpY=jumpZ=0;
    if(!count[c+H]||layer(board[k])>2){connectX=connectY=connectZ=0;return}
    reach(k,c);connectX=hX;connectY=hY;connectZ=hZ;
    for(let i=0;i<count[c+H];i++){
      let s=pos[((c+H)<<3)+i];reach(s,c);jumpX|=hX;jumpY|=hY;jumpZ|=hZ;
      if(i===0&&count[c+H]===2&&hits(pos[((c+H)<<3)+1]))break;
    }
    jumpX&=connectX;jumpY&=connectY;jumpZ&=connectZ;
  }
  function append(s,v,n,g,atk,bonus){
    let m=s|(v<<8)|(n<<16),p=board[s],i=nm++,a=bonus;
    moves[i]=m;swings[i]=g;
    if(m===hashMove)a=10000000;
    else if(g!==-INF){
      let danger=!cause&&n===1&&atk>g&&!!(ctrl[(side(p)^8)+block[v]]&bit[v]);
      a+=g*30-atk*(danger?11:3)+(g>=0?(danger&&g+200<atk?17000:115000):0);
    }else if(m===k1)a=49000;
    else if(m===k2)a=47000;
    else{
      let ix=histIndex(p,v),h=hist[ix]+fromHist[m&65535]+continuation[follow(lastIdx,ix)];
      if(m===counter)h+=21000;
      a+=h;
      if(!cause){
        let t=type(p),e=side(p)^8,dst=block[v];
        if(t===H?(dst===0?connectX:dst===1?connectY:connectZ)&bit[v]:(dst===0?jumpX:dst===1?jumpY:jumpZ)&bit[v])a+=2100;
        if(t!==K&&n===1){
          if((ctrl[e+block[s]]&bit[s])&&layer(p)===1)a+=t>C?1050:400;
          if((ctrl[e+dst]&bit[v])&&!board[v])a-=(ctrl[e+dst+3]&bit[v])?1500:710;
        }
      }
    }
    rank[i]=a;
  }
  function loss(p,n){
    return layer(p)<=n?type(p)===K?50000:value[p]:value[p]-value[damage(p,n)];
  }
  function dest(s,v){
    let p=board[s],d=board[v],t=type(p),a=top(p),enemy=d&&((p^d)&8);
    if(d&&!enemy&&type(d)!==t)return;
    if(!full&&!enemy&&t!==A&&t!==B)return;
    if(cause&&t!==K&&!enemy&&t!==A&&t!==B){
      if(cause===2||cause===3&&!d||cause===4&&t!==P)return;
      if(cause!==3&&cause!==4&&arrow[(myK<<8)|v]!==cause&&arrow[(myK<<8)|s]!==cause)return;
    }
    let min=t===K?a:1;
    for(let n=a;n>=min;n--){
      let u=piece(p&15,n),cost=value[u],bonus=0,g=-INF;
      if(enemy){
        g=loss(d,n);
        if(n<layer(d))g-=t===K?50000:cost;
        else if(t===K)g+=value[u+16]-value[u];
      }else if(d)bonus=t===P?300:0;
      else bonus=sign(side(p))*(psq[(u<<8)+v]-psq[(u<<8)+s])*4;
      if(g===-INF&&full){
        let ray=arrow[(theirK<<8)|v];
        if(t===C||t===R){if(ray)bonus+=380}
        else if(t===H){
          if((block[theirK]===0?h0[v]:block[theirK]===1?h1[v]:h2[v])&bit[theirK])bonus+=800;
        }else if(t===A||t===B){
          if(possible[(v<<8)|theirK]&(1<<(t+2*n)))bonus+=900;
        }else if(t===P&&dist(v,theirK)<=n)bonus+=800;
      }
      if((t===A||t===B)&&(!d||enemy&&layer(d)<=n)){
        let area=wave[t+n*4][v];
        for(let j=0;j<area.length;j++){
          let w=board[area[j]];if(w&&((w^p)&8))g=(g===-INF?0:g)+loss(w,n);
        }
      }
      if(full||g!==-INF)append(s,v,n,g,cost,bonus);
    }
  }
  function charge(s,v,a){
    let w=pushed(v,a),p=board[v],d=board[w],n=top(p),g=-INF;
    if(d&&((p^d)&8)){
      g=loss(d,n);
      if(n<layer(d))g-=type(p)===K?50000:value[piece(p&15,n)];
      else if(type(p)===K)g+=value[p+16]-value[p];
    }
    if(full||g!==-INF)for(let j=top(board[s]);j>0;j--)append(s,v,j,g,0,180);
  }
  function detonate(s,c){
    let p=board[s],n=layer(p),area=blast[n][s],g=-value[p],chain=false,any=false;
    for(let j=0;j<area.length;j++){
      let d=board[area[j]];if(!d)continue;
      if(type(d)===P){chain=true;break}
      if(side(d)!==c)any=true;
      g+=(side(d)===c?-1:1)*loss(d,1);
    }
    if(chain){
      let prev=mat,mark=sp;blow(s);
      g=!count[c+K]?count[(c^8)+K]?-50000:0:!count[(c^8)+K]?50000:sign(c)*(mat-prev);
      undo(mark);any=true;
    }
    if(full||any&&g>=-300)append(s,s,n,any?g:-INF,0,-12000);
  }
  const pawnSrc=new Int32Array(8);
  // Evasion generation restricts quiet moves to ones that could affect the
  // identified threat. Captures and skill effects are resolved on the board.
  function generate(c,q,ply,tt,chk=0){
    lastIdx=ply?prev[ply-1]:0;counter=reply[lastIdx];cause=chk;myK=king(c);theirK=king(c^8);
    moves=lists[ply];rank=scores[ply];swings=gains[ply];nm=0;
    if(!q&&!chk)network(c,theirK);
    full=!q;hashMove=tt;k1=kill1[ply];k2=kill2[ply];
    let e=c^8,capOnly=q||chk===2;
    for(let t=K;t>=P;t--){
      let id=t+c,b=id<<3,l=count[id];
      for(let i=0;i<l;i++){
        let s=pos[b+i],p=board[s];
        if(full&&p&SEP)append(s,s,2,-INF,0,t===H?500:120);
        if(t===R||t===C){
          for(let j=0;j<4;j++){
            let a=dirs[j],v=s+a;
            while(!board[v]){if(!capOnly)dest(s,v);v+=a}
            if(board[v]===WALL)continue;
            if(t===R){
              if(side(board[v])===c&&type(board[v])!==R){
                if(v!==s+a)charge(s,v,a);
              }else dest(s,v);
            }else{
              if(full&&(board[v]&15)===id)dest(s,v);
              v+=a;
              while(board[v]&&board[v]!==WALL){dest(s,v);v+=a}
              while(!board[v]){if(!capOnly)dest(s,v);v+=a}
              if(board[v]!==WALL)dest(s,v);
            }
          }
        }else if(t===H){
          reach(s,c);
          let x=hX&(capOnly?occ[e]:~occ[c]),y=hY&(capOnly?occ[e+1]:~occ[c+1]),z=hZ&(capOnly?occ[e+2]:~occ[c+2]);
          while(x){let a=x&-x;x^=a;dest(s,cells[31-Math.clz32(a)])}
          while(y){let a=y&-y;y^=a;dest(s,cells[63-Math.clz32(a)])}
          while(z){let a=z&-z;z^=a;dest(s,cells[95-Math.clz32(a)])}
          if(full&&l>1&&hits(pos[b+1-i]))dest(s,pos[b+1-i]);
        }else{
          let ls=step[id][s];for(let j=0;j<ls.length;j++)dest(s,ls[j]);
          if(t===P)pawnSrc[i]=s;
        }
      }
    }
    for(let j=0;j<count[c+P];j++)detonate(pawnSrc[j],c);
    return nm;
  }
  function pick(ply,i,l){
    let a=lists[ply],b=scores[ply],g=gains[ply],k=i,m=b[i];
    for(let j=i+1;j<l;j++)if(b[j]>m){m=b[j];k=j}
    let mv=a[k],gainsTmp=g[k];if(k!==i){a[k]=a[i];b[k]=b[i];g[k]=g[i];a[i]=mv;b[i]=m;g[i]=gainsTmp}
    return mv;
  }


  // Coverage of a single landing, including waves, and palace escape squares.
  const mx=new Int32Array(65536),my=new Int32Array(65536),mz=new Int32Array(65536);
  const b0=new Int32Array(256),b1=new Int32Array(256),b2=new Int32Array(256);
  for(let s of cells){
    [b0,b1,b2][block[s]][s]=bit[s];
    for(let t of [6,7,10,11,20,21,22,23,24]){
      let ls=t>=20?blast[t-19][s]:[s,...wave[t][s]];
      let i=(t<<8)+s;
      for(let v of ls)[mx,my,mz][block[v]][i]|=bit[v];
    }
  }
  // Palace escape masks.
  for(let s of cells)for(let t of [K,K+8]){
    let i=((t+24)<<8)+s;
    for(let v of step[t][s])[mx,my,mz][block[v]][i]|=bit[v];
  }
  const ctrl=new Int32Array(16),men=new Int32Array(16),power=new Int32Array(16);
  const weak=[0,34,41,42,63,111,135,0];
  function features(c){
    let e=c^8,k=king(e),u=king(c),safe=layer(board[k])>1,score=0;
    let a=((c+K+24)<<8)+u;
    let X=mx[a],Y=my[a],Z=mz[a],minor=0,maj=0;
    for(let t=P;t<=B;t++){
      let id=c+t,b=id<<3,l=count[id];minor+=l;
      for(let j=0;j<l;j++){
        let s=pos[b+j],n=top(board[s]),d=dist(s,k);
        if(t===P){
          let i=((n+19)<<8)+s;
          X|=mx[i];Y|=my[i];Z|=mz[i];
          score+=Math.max(0,6+n-d)*26-(dist(s,u)<=1?16:0);
          if((board[s+1]&15)===id||(board[s+16]&15)===id)score+=36;
          if(n>=2&&d<=n+2)score+=40;
        }else{
          let ls=step[t][s],m=0;
          for(let f=0;f<ls.length;f++){
            let v=ls[f],p=board[v];
            if(p&&(side(p)===c||layer(p)>n))continue;
            let i=((t+4*n)<<8)+v;
            X|=mx[i];Y|=my[i];Z|=mz[i];m++;
          }
          score+=(m-2)*9+Math.max(0,6-d)*(t===B?7:-12);
        }
      }
    }
    ctrl[c+3]=X;ctrl[c+4]=Y;ctrl[c+5]=Z;
    let l=count[c+H],h=(c+H)<<3;maj+=l;
    for(let j=0;j<l;j++){
      let s=pos[h+j];reach(s,c);
      let x=hX&~occ[c],y=hY&~occ[c+1],z=hZ&~occ[c+2];
      let mob=pop(x)+pop(y)+pop(z);
      let v=(mob-19)*3+(mob<11?(mob-11)*4:0)+Math.max(0,6-dist(s,k))*10;
      v+=10*(pop(x&occ[e])+pop(y&occ[e+1])+pop(z&occ[e+2]));
      X|=hX;Y|=hY;Z|=hZ;
      if(l===2&&hits(pos[h+1])){score+=v+(v>>1);break}
      score+=v;
    }
    for(let t=C;t<=R;t++){
      let id=c+t;maj+=count[id];
      for(let j=0;j<count[id];j++){
        let s=pos[(id<<3)+j],m=0;
        for(let i=0;i<4;i++){
          let dir=dirs[i],v=s+dir;
          if(t===C){
            while(!board[v]){m++;v+=dir}
            if(board[v]===WALL)continue;
            v+=dir;
            while(board[v]&&board[v]!==WALL){
              X|=b0[v];Y|=b1[v];Z|=b2[v];m++;v+=dir;
            }
          }
          while(!board[v]){X|=b0[v];Y|=b1[v];Z|=b2[v];m++;v+=dir}
          if(board[v]===WALL)continue;
          X|=b0[v];Y|=b1[v];Z|=b2[v];
          if(t===R&&side(board[v])===c&&type(board[v])!==R&&v!==s+dir){
            v+=dir;m+=2;
            while(!board[v]){X|=b0[v];Y|=b1[v];Z|=b2[v];v+=dir}
            X|=b0[v];Y|=b1[v];Z|=b2[v];
          }
        }
        let dx=Math.abs(col(s)-col(k)),dy=Math.abs(row(s)-row(k));
        score+=(m-(t===C?12:8))*(t===R?3:2)+(dx<=1||dy<=1?(safe?3:8):0);
      }
    }
    ctrl[c]=X;ctrl[c+1]=Y;ctrl[c+2]=Z;
    men[c]=maj+minor;power[c]=maj;
    let i=((e+K+24)<<8)+k;
    let occupied=pop(mx[i]&occ[e])+pop(my[i]&occ[e+1])+pop(mz[i]&occ[e+2]);
    let risk=pop(mx[i]&X&~occ[e])+pop(my[i]&Y&~occ[e+1])+pop(mz[i]&Z&~occ[e+2]);
    let escapes=step[e+K][k].length-occupied-risk;
    let ring=pop(near0[k]&X)+pop(near1[k]&Y)+pop(near2[k]&Z);
    let danger=ring*9+risk*8+Math.max(0,3-escapes)**2*4+occupied*5;
    score+=safe?danger>>1:danger;
    if(l===2)score-=55;
    if(count[c+A]===2)score-=40;
    if(count[c+C]===2)score+=25;
    return score;
  }
  function threats(c){
    let e=c^8,v=0;
    for(let b=0;b<3;b++){
      let m=ctrl[c+b]&occ[e+b];
      while(m){
        let t=m&-m;m^=t;
        let p=board[cells[b*32+31-Math.clz32(t)]],a=weak[type(p)];
        if(ctrl[c+3+b]&t)a+=a*5>>3;
        if(ctrl[e+b]&t)a=a*6>>3;
        if(layer(p)>1)a>>=1;
        v+=a;
      }
    }
    return v;
  }

  const palaceX=new Int32Array(16);
  for(let c of [0,8])for(let s of cells)if(palace(s,c))palaceX[c+block[s]]|=bit[s];
  function conversion(c,e,mag,n){
    if(!men[c])return mag>>3;
    let k=king(e),u=king(c);
    let inPal=palace(k,e),thick=layer(board[k])>1;
    if(men[c]===count[c+A]&&inPal&&palace(u,c)){
      let p=pos[(c+A)<<3];
      let single=men[c]===1||!((row(p)+col(p)+row(pos[((c+A)<<3)+1])+col(pos[((c+A)<<3)+1]))&1);
      if(single)return mag>>4;
    }
    if(men[c]===1&&n<=5&&palace(u,c)&&inPal&&!count[c+R]){
      if(count[c+P]&&layer(board[pos[(c+P)<<3]])>=2)mag+=300;
      else if(!count[c+H]||layer(board[pos[(c+H)<<3]])===1)mag=mag*2>>3;
    }
    let pressure=0;
    if(inPal){
      pressure=pop(palaceX[e]&ctrl[c])+pop(palaceX[e+1]&ctrl[c+1])+pop(palaceX[e+2]&ctrl[c+2]);
    }else{
      pressure=pop(near0[k]&ctrl[c])+pop(near1[k]&ctrl[c+1])+pop(near2[k]&ctrl[c+2]);
    }
    let cover=pressure*(thick?10:19);
    for(let t=P;t<=H;t++)for(let j=0;j<count[c+t];j++){
      let s=pos[((c+t)<<3)+j],d=dist(k,s);
      cover+=Math.max(0,6-d)*(t===A?22:t===B?11:t===P?8:4);
    }
    if(!men[e])cover+=135;
    if(men[c]===1&&count[c+R]&&palace(u,c)&&n<=3)cover-=95;
    if(men[c]===2&&count[c+R]&&count[c+P])cover+=50;
    if(!palace(u,c)&&count[c+R]&&!men[e])cover+=Math.max(0,8-dist(k,u))*18;
    return mag+((cover*Math.min(mag,500)*(11-n))>>12);
  }
  function evaluate(c){
    let e=c^8,x=sign(c)*mat+features(c)-features(e);
    let n=men[0]+men[8];
    if(n<=10){
      let loners=0;
      for(let j=0;j<3;j++){
        loners+=pop(occ[e+j]&~ctrl[e+j])-pop(occ[c+j]&~ctrl[c+j]);
      }
      x+=loners*(11-n)*2;
    }
    if(n>14){
      let early=Math.min(10,n-14);
      x+=early*((count[c+B]-count[e+B])*7+(count[c+A]-count[e+A])*3+(count[c+C]-count[e+C])*5-(count[c+P]-count[e+P])*2);
    }else{
      let late=14-n;
      x+=late*((count[e+C]-count[c+C])*6+(count[e+B]-count[c+B])*11+(count[c+P]-count[e+P])*5+(count[e+A]-count[c+A])*3+(count[e+H]-count[c+H])*7+(count[e+R]-count[c+R])*4);
      // A suit of armor helps a defending king much more than an attacking one.
      let leader=x>0?c:e,trailer=leader^8,lead=Math.abs(x);
      let ours=layer(board[king(leader)]),theirs=layer(board[king(trailer)]);
      if(ours>1&&theirs===1)lead-=Math.min(lead>>1,(late+6)*20);
      if(theirs>1&&men[leader]<=7)lead=lead*(17-men[trailer]+men[leader])>>5;
      if(men[leader]===1&&n<=5)lead=lead*(power[leader]?5:3)>>3;
      if(!men[leader])lead>>=3;
      x=leader===c?lead:-lead;
    }
    x+=threats(c)-threats(e);
    if(n<=10&&Math.abs(x)>80)x=x>0?conversion(c,e,x,n):-conversion(e,c,-x,n);
    return x+16;
  }
  const path1=new Int32Array(320),path2=new Int32Array(320);
  let startPly=0,iteration=0;
  const repStart=new Int32Array(MAX);
  function initial(){
    let b=Array.from({length:10},()=>Array(9).fill(null));
    for(let c of [0,8]){
      const put=(x,y,type)=>{b[c?y:9-y][x]={type,layer:1,owner:c?'black':'red'}};
      for(let i=0;i<9;i++)put(i,0,'RHBAKABHR'[i]);
      for(let x of [1,7])put(x,2,'C');
      for(let x=0;x<9;x+=2)put(x,3,'P');
    }
    return b;
  }
  let hasClaims=false;
  const priorCount=new Uint8Array(4096);
  function historicalDraw(ply){
    let i=startPly+ply;
    if(priorCount[key&4095]<2)return false;
    let seen=0;
    for(let j=startPly-2+(ply&1);j>=repStart[0];j-=2)
      if(key===path1[j]&&lock===path2[j]&&++seen===2)return true;
    return false;
  }
  function initPath(input){
    const h=input.history||[];startPly=h.length;
    repStart.fill(0);path1.fill(0);path2.fill(0);
    if(h.length){
      load(initial());
      for(let j=0;j<h.length;j++){
        path1[j]=key;path2[j]=lock;
        if(!h[j])break;
        let m=moveCode(h[j]),p=board[m&255],v=(m>>8)&255;
        if(!p||p===WALL||side(p)!==((j&1)<<3)||board[v]===WALL||(m>>16)<=0||(m>>16)>layer(p))break;
        make(m);
        if(h[j].kind==="eat"||h[j].kind==="explode")repStart[0]=j+1;
      }
      let k=key,b=lock;load(input.board);
      if(key!==k||lock!==b){path1.fill(0);path2.fill(0);repStart[0]=startPly}
    }else load(input.board);
    path1[startPly]=key;path2[startPly]=lock;
    hasClaims=false;priorCount.fill(0);
    for(let i=repStart[0];i<startPly;i++){
      if(++priorCount[path1[i]&4095]>=2)hasClaims=true;
    }
  }
  function repeated(ply){
    let at=startPly+ply;
    if(at>=200)return true;
    path1[at]=key;path2[at]=lock;
    let n=0;
    for(let j=at-4;j>=repStart[ply];j-=2){
      if(path1[j]===key&&path2[j]===lock&&(j>=startPly||++n>=2))return true;
    }
    return false;
  }
  // Two slots per bucket. Scores near mate are stored relative to the node.
  let mask=0,tkey,tmove,tdepth,tflag,tval;
  function setup(size){
    mask=size-1;
    tkey=new Int32Array(size);tmove=new Int32Array(size);
    tdepth=new Int8Array(size);tflag=new Int8Array(size);tval=new Int16Array(size);
    continuation.fill(0);fromHist.fill(0);reply.fill(0);hist.fill(0);kill1.fill(0);kill2.fill(0);
  }
  function storeTT(i,c,d,ply,m,v,flag){
    if(tkey[i]===(lock^c)){
      if(tdepth[i]>d+2&&flag!==3)return;
      if(!m)m=tmove[i];
    }else if(tflag[i]&&(!tflag[i^1]||tdepth[i]+(tflag[i]===3?2:0)>tdepth[i^1]+(tflag[i^1]===3?2:0)))i^=1;
    tkey[i]=lock^c;tmove[i]=m;tdepth[i]=d;tflag[i]=flag;
    tval[i]=v>29000?v+ply:v<-29000?v-ply:v;
  }
  let nodes=0,qn=0,stop=0,bestRoot=0,rootValue=0,done=0;
  const abort={};
  function probeTime(){if(Date.now()>=stop)throw abort}
  function adjustHist(m,b,last){
    let j=m&65535,i=histIndex(board[m&255],(m>>8)&255),v=Math.abs(b);
    let h=follow(last,i);
    continuation[h]+=b-((continuation[h]*v)>>14);
    hist[i]+=b-((hist[i]*v)>>14);
    fromHist[j]+=b-((fromHist[j]*v)>>14);
  }
  function good(m,ply,d,index){
    if(kill1[ply]!==m){kill2[ply]=kill1[ply];kill1[ply]=m}
    if(ply)reply[prev[ply-1]]=m;
    let b=Math.min(65*d*d+40*d,2300);
    let last=ply?prev[ply-1]:0;adjustHist(m,b,last);
    for(let j=0;j<index;j++)if(gains[ply][j]===-INF)adjustHist(lists[ply][j],-b>>1,last);
  }
  const statics=new Int32Array(MAX);
  const saved=Array.from({length:MAX},()=>new Int32Array(16));
  // Negamax with principal variation search and iterative aspiration windows.
  // Depth zero continues through tactical exchanges and mandatory evasions.
  function search(c,d,ply,alpha,beta,check,pv,canNull){
    if((++nodes&127)===0)probeTime();
    let e=c^8;
    if(ply>0){
      if(repeated(ply))return 0;
      if(alpha>=MATE-ply-1)return alpha;
      if(beta<=-MATE+ply+2)return beta;
    }
    let i=(key^(c?0x7145237:0))&mask,tt=0,orig=alpha,q=d<=0;
    if(tkey[i]!== (lock^c)&&tkey[i^1]===(lock^c))i^=1;
    if(tflag[i]&&tkey[i]===(lock^c)){
      tt=tmove[i];
      if(!pv&&(tdepth[i]>=d||q&&tdepth[i]>=-3)){
        let v=tval[i];v=v>29000?v-ply:v<-29000?v+ply:v;
        if((tflag[i]&1)&&v>=beta||(tflag[i]&2)&&v<=alpha||tflag[i]===3)return v;
      }
    }
    let best=-MATE+ply+2,bm=0,ev=-INF;
    if(q)qn++;
    let improving=false;
    statics[ply]=-INF;
    if(ply>=MAX-2||d<-11)return evaluate(c)-(check?140:0);
    if(!check){
      ev=evaluate(c);
      if(!q){
        statics[ply]=ev;
        improving=ply<2||ev>=statics[ply-2];
      }
      if(q){
        if(ev>=beta){
          if(!tt&&(!tflag[i]||tdepth[i]<0))storeTT(i,c,0,ply,0,ev,1);
          return ev;
        }
        if(d<=-7)return ev;
        best=ev;if(ev>alpha)alpha=ev;
      }else if(!pv&&beta<28000){
        if(d<=5&&ev>=beta+203*d-(improving?38:0))return ev;
        if(canNull&&d>=3&&ev>=beta&&count[c+R]+count[c+H]+count[c+C]>0&&startPly+ply+d<200){
          repStart[ply+1]=startPly+ply+1;prev[ply]=0;saved[ply].set(ctrl);
          let v=-search(e,d-3-(d>>2)-(ev>beta+450?1:0),ply+1,-beta,1-beta,false,false,false);
          if(v>=beta)return v>29000?beta:v;
          ctrl.set(saved[ply]);
        }
      }
    }
    if(!tt&&!check&&d>=5&&ply>0)d--;
    let l=generate(c,q&&!check,ply,tt,check),valid=0,quiet=0;
    let lmp=(improving?7:5)+(improving?6:4)*d*d;
    if(!l&&(!q||check))return 0;
    for(let j=0;j<l;j++){
      let m=pick(ply,j,l),g=gains[ply][j],s=m&255,w=(m>>8)&255,p=board[s],t=type(p),mark=sp;
      let simple=!check&&g===-INF&&t!==P&&t!==K&&layer(p)===1&&!(t===R&&board[w]);
      if(q&&!check&&ev+g+(d<-3?190:245)<alpha&&g!==0&&t!==P)continue;
      if(!q&&!check&&valid&&g===-INF&&!pv&&d<=3&&best>-28000){
        if(quiet>10*d&&ev+165*d<alpha)break;
        if(quiet>=lmp&&scores[ply][j]<350)continue;
        if(d<=2&&quiet>=5&&ev+210*d<alpha&&scores[ply][j]<-1400)continue;
      }
      if(q&&d<=-4&&!check&&scores[ply][j]<18000&&t!==P&&ev+g+150<alpha)continue;
      make(m);
      let v,checking=false;
      if(!count[e+K])v=count[c+K]?MATE-ply-1:0;
      else if(!count[c+K]){undo(mark);continue}
      else if(startPly+ply+1>=200||hasClaims&&historicalDraw(ply+1))v=0;
      else{
        if(simple?selfRisk(c,s,w):attacks(e)){undo(mark);continue}
        repStart[ply+1]=g!==-INF?startPly+ply+1:repStart[ply];
        prev[ply]=histIndex(p,w);
        checking=attacks(c);
        let nd=d-1;
        if(checking&&d>=2&&ply<16&&d+ply<=iteration+(pv?4:2)&&(pv||d>=3||valid<3))nd++;
        else if(pv&&d>=3&&g>=420&&ply>=2&&w===(prev[ply-1]&255)&&d+ply<=iteration+1)nd++;
        if(!valid)v=-search(e,nd,ply+1,-beta,-alpha,checking,pv,true);
        else{
          let r=0;
          if(!q&&!check&&!checking&&g===-INF&&d>=2&&valid>=(pv?5:3)){
            r=1+(valid>=(pv?12:7)&&d>=3?1:0)+(valid>=21&&d>=5?1:0)+(valid>=50&&d>=7?1:0);
            if(scores[ply][j]>=5000)r--;
            if(!pv&&d>=3&&scores[ply][j]<(improving?-2600:-1100))r=Math.min(r+1,d-1);
          }
          if(!pv&&!check&&!checking&&g!==-INF&&scores[ply][j]<23000&&valid>=3&&d>=3)r=1;
          if(check&&!checking&&!pv&&valid>=5&&g===-INF&&d>=3)r=1;
          v=-search(e,nd-r,ply+1,-alpha-1,-alpha,checking,false,true);
          if(r&&v>alpha)v=-search(e,nd,ply+1,-alpha-1,-alpha,checking,false,true);
          if(pv&&v>alpha&&v<beta)v=-search(e,nd,ply+1,-beta,-alpha,checking,true,true);
        }
      }
      undo(mark);valid++;
      if(g===-INF)quiet++;
      if(v>best||!bm&&check){best=v;bm=m}
      if(v>alpha){
        alpha=v;
        if(ply===0){bestRoot=m;rootValue=v}
        if(alpha>=beta){
          if(g===-INF&&!q)good(m,ply,d,j);
          break;
        }
      }
      if(ply===0&&best>=MATE-3)break;
    }
    if(!valid&&(!q||check))best=-MATE+ply+2;
    storeTT(i,c,d,ply,bm,best,best>=beta?1:best<=orig?2:3);
    return best;
  }

  // Proof search for forcing sequences. Only checks on attack, every escape
  // and mutual detonation on defense. Cache refutations, never assume a win.
  let proofKey,proofDepth,proofMove,proofLimit=0,proofNodes=0;
  function forcing(c,ply,d,check){
    if((++proofNodes&63)===0&&Date.now()>=proofLimit)throw abort;
    let attacker=(ply&1)===0,e=c^8;
    if(attacker&&(!d||startPly+ply+3>200))return 0;
    if(ply&&repeated(ply))return attacker?0:1;
    let ix=(key^(attacker?19981:0))&32767,hash=lock^c;
    let known=proofKey[ix]===hash,reply=known?proofMove[ix]:0;
    if(known&&attacker&&proofDepth[ix]>=d)return 0;
    let l=generate(c,false,ply,reply,check);
    if(!l)return attacker?0:1;
    for(let j=0;j<l;j++){
      let m=j<7?pick(ply,j,l):lists[ply][j],s=m&255,w=m>>8&255,p=board[s],t=p&7;
      let g=gains[ply][j],z=sp,ok=false;
      let simple=!check&&g===-INF&&t!==P&&t!==K&&layer(p)===1&&!(t===R&&board[w]);
      make(m);
      if(!count[e+K])ok=count[c+K]||!attacker;
      else if(count[c+K]){
        let danger=attacks(c);
        if((!attacker||danger)&&!(simple?selfRisk(c,s,w):attacks(e))){
          repStart[ply+1]=g!==-INF?startPly+ply+1:repStart[ply];
          if(!forcing(e,ply+1,d-(attacker?1:0),danger))ok=true;
        }
      }
      undo(z);
      if(ok){
        proofKey[ix]=hash;proofDepth[ix]=0;proofMove[ix]=m;
        return m;
      }
    }
    if(attacker){
      proofKey[ix]=hash;proofDepth[ix]=d;proofMove[ix]=0;
    }
    return 0;
  }
  function prove(c,check,limit,maxDepth){
    proofKey=new Int32Array(32768);proofDepth=new Int8Array(32768);proofMove=new Int32Array(32768);
    proofNodes=0;proofLimit=limit;
    try{
      for(let j=1;j<=maxDepth;j++){
        let v=forcing(c,0,j,check);
        if(v)return v;
      }
    }catch(err){if(err!==abort)throw err}
    undo(0);return 0;
  }
  // Moves from in-contest analysis and self-play. Each entry stores two
  // position keys, the number of plies and the packed move.
  const openings=[
    [-1435133666,-712779257,1,74537],
    [-640693070,-1403835154,1,76067],
    [158033575,1428829192,0,74643],
    [-1638469464,738556259,2,111545],
    [2064804161,-1071761228,2,113075],
    [-59818935,-1599590418,3,79399],
    [-1108034133,-1022908987,3,79397],
    [1939178904,-230078371,3,86868],
    [317361036,-1440576885,3,88408],
    [912975046,1818121205,3,87382],
    [1475812756,-2042133482,3,87894],
    [-954591373,2022471779,3,87380],
    [-2061044149,-272619564,3,87896],
    [1862195836,1458586332,4,111545],
    [829249703,690521653,4,113075],
    [1895225669,1250364446,4,111545],
    [795171742,895469815,4,113075],
    [-417754315,684877886,4,99716],
    [651797229,1493306185,4,100232],
    [-2012159821,2072690384,2,74643],
    [-17885446,270116574,2,76185],
    [-139586971,1178192732,3,112969],
    [-1764680591,508692874,3,111427],
    [-1547486719,-810422660,3,84520],
    [1319831417,240322809,3,82468],
    [-366400430,-148379555,3,75818],
    [940163600,318782383,3,74786],
    [-1501712373,-1737692329,4,74643],
    [-84511893,1953798418,4,76185],
    [-381325975,-1762992373,2,76185],
    [982288894,-335868095,2,74643],
    [971097980,1871955949,3,76067],
    [-1718454713,1800593742,3,74537],
    [1247515344,373502212,3,74537],
    [-366468117,310515623,3,76067],
    [-1690541425,64934839,4,113075],
    [-1380900879,-1831583190,4,111545],
    [-1132961285,1293600540,5,87380],
    [237796414,-636305227,5,87896],
    [-572155735,-1492971265,5,87382],
    [1873905004,806033238,5,87894],
    [-1146690735,-1693806859,5,87894],
    [1358713709,1184511659,5,87382],
    [-1885113285,1438343559,5,86868],
    [1807077425,238977552,5,88408],
    [1775515031,-2090533748,4,99204],
    [-2012054273,2063778355,4,100744],
    [-222003134,1776443784,5,88408],
    [1081240257,1285059348,5,86868],
    [-1483142609,-1496402209,4,103321],
    [-2009786405,-174328576,4,104851],
    [909291345,-1675757617,5,88408],
    [1770484624,1702117110,5,86868],
    [-1393741050,-1012627388,6,98947],
    [-1114899417,838058100,6,101001],
    [936050809,-2039104387,6,178617],
    [-142471047,1716358533,6,177075],
    [1746607125,911941123,6,101050],
    [-1803623050,404721046,6,98994],
    [-2129047688,1466888981,5,84553],
    [-1352172472,-1333547143,5,82499]
  ];
  function choose(input){
    const start=Date.now(),limit=input.timeout||1000;
    let budget=Math.min(limit,input.deadline?input.deadline-start:limit);
    let spare=input.deadline?Math.min(160,Math.max(85,limit*0.075)):Math.min(15,limit*0.03);
    stop=start+Math.max(1,budget-spare);
    nodes=qn=bestRoot=done=rootValue=0;
    const list=input.choices,side=input.turn==='red'?0:8,e=side^8;
    if(list.length<=1)return {index:0};
    hCache.fill(0);
    initPath(input);
    if(startPly<=6&&side===((startPly&1)<<3)){
      for(let r of openings)if(r[0]===key&&r[1]===lock&&r[2]===startPly){
        let index=list.findIndex(m=>moveCode(m)===r[3]);
        if(index>=0)return {index};
      }
    }
    let fallback=-1,draw=-1,resist=0,quality=-INF;
    for(let j=0;j<list.length;j++){
      let m=moveCode(list[j]);make(m);
      if(!count[e+K]&&count[side+K]){undo(0);return {index:j}}
      if(!count[e+K]||count[side+K]&&(startPly>=199||hasClaims&&historicalDraw(1)))draw=j;
      else if(fallback<0&&count[side+K]){
        let danger=attacks(e);
        if(!danger)fallback=j;
        else{
          let x=sign(side)*mat+(danger===4||danger===3?900:0);
          if(x>quality){quality=x;resist=j}
        }
      }
      undo(0);
    }
    if(startPly>=199&&draw>=0)return {index:draw};
    if(fallback<0)return {index:draw>=0?draw:resist};
    if(Date.now()>=stop)return {index:fallback};
    setup(budget>1400?1048576:budget>500?524288:budget>70?131072:16384);
    let check=attacks(e);
    if(!hasClaims&&budget>=180&&startPly<=197){
      ctrl.fill(0);
      let forced=prove(side,check,Math.min(stop,Date.now()+Math.floor(budget*.024)),7);
      if(forced){
        let i=list.findIndex(m=>moveCode(m)===forced);
        if(i>=0)return {index:i};
      }
    }
    try{
      for(let d=1;d<=40;d++){
        iteration=d;
        let gap=d>=5?54:INF,lo=Math.max(-INF,rootValue-gap),hi=Math.min(INF,rootValue+gap),v;
        for(;;){
          v=search(side,d,0,lo,hi,check,true,false);
          if(v>lo&&v<hi)break;
          gap=gap*2+30;
          if(v<=lo)lo=Math.max(-INF,v-gap);
          else hi=Math.min(INF,v+gap);
        }
        done=d;
        if(Math.abs(v)>29000||Date.now()>=stop||d>=200-startPly)break;
      }
    }catch(err){if(err!==abort)throw err}
    undo(0);
    let index=list.findIndex(m=>moveCode(m)===bestRoot);
    return {index:index>=0?index:fallback};
  }
  return choose(position);
}
