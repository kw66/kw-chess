// Effects receive settled cells from the board. They never decide damage or movement.
function boardEffects(surface, px, py, cell, quiet) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText =
    'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;border:0;box-shadow:none;background:none';
  canvas.width = surface.width;
  canvas.height = surface.height;
  surface.after(canvas);
  const g = canvas.getContext('2d'),
    tau = Math.PI * 2;
  g.scale(2, 2);
  const colors = {
    R: '#e26828',
    H: '#008779',
    C: '#d14f19',
    B: '#2578af',
    A: '#a2467d',
    P: '#d85117',
    K: '#ad7110',
  };
  const gold = '#fff2a0';
  let queue = [],
    raf = 0;
  function tick(now) {
    if(quiet())return clear();
    g.clearRect(0, 0, canvas.width / 2, canvas.height / 2);
    queue = queue.filter((effect) => {
      const t = (now - effect.start) / effect.ms;
      if (t >= 1) return false;
      if (t >= 0) {
        g.save();
        effect.draw(t);
        g.restore();
      }
      return true;
    });
    raf = queue.length ? requestAnimationFrame(tick) : 0;
  }
  function add(ms, draw, delay = 0) {
    if (quiet()) return;
    queue.push({ ms, draw, start: performance.now() + delay });
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function clear() {
    queue = [];
    cancelAnimationFrame(raf);
    raf = 0;
    g.clearRect(0, 0, canvas.width / 2, canvas.height / 2);
  }
  function arc(x, y, r, start, end, color, w = 2) {
    g.lineWidth = w;
    g.strokeStyle = color;
    g.beginPath();
    g.arc(x, y, r, start, end);
    g.stroke();
  }
  function spark(x, y, r) {
    g.fillStyle = '#fffae3';
    g.beginPath();
    g.moveTo(x, y - r);
    g.lineTo(x + 0.2 * r, y - 0.16 * r);
    g.lineTo(x + r * 0.78, y);
    g.lineTo(x + 0.2 * r, y + 0.16 * r);
    g.lineTo(x, y + r);
    g.lineTo(x - 0.2 * r, y + 0.16 * r);
    g.lineTo(x - r * 0.78, y);
    g.lineTo(x - 0.2 * r, y - 0.16 * r);
    g.fill();
  }
  function ring(c, r, type, major = false, delay = 0) {
    const x = px(c),
      y = py(r),
      color = colors[type] || '#26836c';
    add(
      major ? 940 : 450,
      (t) => {
        const a = 1 - (1 - t) ** 3,
          radius = 25 + a * (major ? 17 : 9);
        g.globalAlpha = Math.sin(Math.PI * t) ** 0.58;
        g.shadowColor = color;
        g.shadowBlur = 9;
        arc(x, y, radius, 0, tau, color, 3);
        arc(x, y, radius - 1, 0, tau, gold, 1.5);
        for (let i = 0; i < 4; i++) {
          const d = (i * tau) / 4 + a * 1.3;
          arc(x, y, radius + 4, d, d + 0.8, '#fff9ce', 2.1);
          spark(x + Math.cos(d) * (radius + 4), y + Math.sin(d) * (radius + 4), major ? 7 : 4);
        }
      },
      delay,
    );
  }
  function beam(a, b, color, ms = 350, bend = 0, protect = []) {
    const x = px(a.col),
      y = py(a.row),
      u = px(b.col),
      v = py(b.row);
    const holes = protect.map(({ col, row }) => [px(col), py(row)]);
    add(ms, (t) => {
      if (holes.length) {
        g.beginPath();
        g.rect(0, 0, canvas.width / 2, canvas.height / 2);
        for (const [sx, sy] of holes) {
          g.moveTo(sx + 20, sy);
          g.arc(sx, sy, 20, 0, tau);
        }
        g.clip('evenodd');
      }
      const k = 1 - (1 - Math.min(1, t * 1.48)) ** 2;
      const midX = (u + x) * 0.5,
        midY = (v + y) * 0.5 - bend,
        ex = x * (1 - k) ** 2 + midX * 2 * k * (1 - k) + u * k * k,
        ey = y * (1 - k) ** 2 + midY * 2 * k * (1 - k) + v * k * k;
      g.lineCap = 'round';
      g.globalAlpha = Math.min(1, (1 - t) * 2.6);
      g.shadowBlur = 9;
      g.shadowColor = color;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + (midX - x) * k, y + (midY - y) * k, ex, ey);
      for (const [w, ink] of [
        [7, color + '8a'],
        [3, color],
        [1.5, '#fffccb'],
      ]) {
        g.lineWidth = w;
        g.strokeStyle = ink;
        g.stroke();
      }
      spark(ex, ey, 8);
    });
  }
  function wave(m, cells, type, board) {
    const ink = colors[type];
    const protect = [m, ...cells.filter((p) => board?.[p.row]?.[p.col])];
    for (const target of cells) {
      const d = Math.max(Math.abs(m.col - target.col), Math.abs(m.row - target.row));
      if (d === 1 || d === m.layers) beam(m, target, ink, 360 + d * 45, 0, protect);
      if (board?.[target.row]?.[target.col]) {
        if(board[target.row][target.col].owner!==board[m.row][m.col]?.owner)
          ring(target.col, target.row, type, false, 45 * d);
        continue;
      }
      add(
        360,
        (t) => {
          const a = px(target.col),
            b = py(target.row);
          g.globalAlpha = Math.sin(Math.PI * t) * 0.85;
          g.translate(a, b);
          g.rotate(type === 'A' ? Math.PI / 4 : 0);
          g.strokeStyle = ink;
          g.lineWidth = 2.2;
          g.shadowBlur = 6;
          g.shadowColor = ink;
          const n = 12 + 14 * t;
          g.strokeRect(-n, -n, 2 * n, 2 * n);
        },
        45 * d,
      );
    }
    ring(m.col, m.row, type);
  }
  function blast(round) {
    for (const { col, row, radius } of round.sources) {
      const x = px(col),
        y = py(row);
      add(470, (t) => {
        const k = 1 - (1 - t) ** 3,
          h = (radius + 0.43) * cell * k;
        g.globalAlpha = Math.min(1, (1 - t) * 2.1);
        g.shadowColor = '#e97018';
        g.shadowBlur = 12;
        g.strokeStyle = '#cb6025';
        g.lineWidth = 4;
        g.beginPath();
        g.roundRect(x - h, y - h, 2 * h, 2 * h, Math.min(12, h));
        g.stroke();
        g.strokeStyle = '#fff3a1';
        g.lineWidth = 2;
        g.stroke();
        arc(x, y, k * cell * 0.81, 0, tau, '#fff097', 4);
        for (let i = 0; i < 16; i++) {
          const rad = k * cell * (i % 3 === 0 ? 1.12 : 0.73);
          spark(
            x + Math.cos((i * tau) / 16) * rad,
            y + Math.sin((i * tau) / 16) * rad + 13 * t * t,
            7 * (1 - t),
          );
        }
      });
    }
  }
  // A short, tapered wake behind a piece. Offsets are perpendicular to
  // travel, so flipping the camera never reverses impact direction.
  function wake(a,b,type,ms,lift,protect=[]){
    const x=px(a.col),y=py(a.row),dx=px(b.col)-x,dy=py(b.row)-y;
    const dist=Math.hypot(dx,dy);
    if(dist<2)return;
    const ink=colors[type],nx=-dy/dist,ny=dx/dist;
    const point=(u,shift)=>{
      const e=u<.5?2*u*u:1-2*(1-u)**2;
      return [x+e*dx+nx*shift,y+e*dy+ny*shift-4*u*(1-u)*lift];
    };
    add(ms+150,t=>{
      const v=t*(ms+150)/ms,k=Math.min(1,v),tail=Math.max(0,v-.59);
      if(tail>=k)return;
      g.globalAlpha=Math.min(1,t*8,(1-t)*2.3);
      g.lineCap='round';g.lineJoin='round';
      g.beginPath();g.rect(0,0,600,664);
      for(const p of protect){
        const u=px(p.col),v=py(p.row);
        g.moveTo(u+20,v);g.arc(u,v,20,0,tau);
      }
      g.clip('evenodd');
      for(const j of [-1,0,1]){
        g.beginPath();
        for(let i=0;i<=14;i++){
          const progress=i/14,u=tail+(k-tail)*progress;
          const width=j*(10+9*progress)+Math.sin(u*6+j)*3.5;
          const [a,b]=point(u,width);
          g.lineTo(a,b);
        }
        g.shadowColor=ink;g.shadowBlur=9;
        g.lineWidth=(j?3:7);g.strokeStyle=ink+(j?'aa':'a0');g.stroke();
        g.strokeStyle=gold;g.lineWidth=j?1.3:2.25;g.stroke();
      }
      g.shadowBlur=3;
      for(let j=0;j<5;j++){
        const [a,b]=point(tail+(k-tail)*j*.2,(j%2?1:-1)*(4+j*3));
        spark(a,b,1.5+(j%3)*1.4);
      }
    });
  }

  function scatter(c,r,type,large=false){
    const x=px(c),y=py(r),ink=colors[type],n=large?15:9;
    add(large?470:330,t=>{
      g.globalAlpha=Math.min(1,(1-t)*2);
      for(let i=0;i<n;i++){
        const angle=(tau*i)/n+.33;
        const reach=15+(1-(1-t)**2)*(19+(i%4)*5);
        const a=x+reach*Math.cos(angle),b=y+reach*Math.sin(angle)-14*t+24*t*t;
        g.save();g.translate(a,b);g.rotate(angle+4*t);
        const w=(1-t*.9)*(large?4.3:3.3);
        if(i%3===0)spark(0,0,w*1.75);
        else{
          g.fillStyle=i%2?ink:gold;
          g.beginPath();g.moveTo(-w*1.8,0);g.quadraticCurveTo(0,-w*1.4,w*1.3,0);g.quadraticCurveTo(0,w,-w*1.8,0);g.fill();
        }
        g.restore();
      }
    });
  }

  // Each new soul has a brief seal on the board, outside the glyph.
  function seal(c,r,type,delay=0){
    const x=px(c),y=py(r),ink=colors[type];
    const n={B:4,A:4,P:6,H:5,K:8,R:6,C:8}[type];
    add(1080,t=>{
      g.translate(x,y);
      const k=1-(1-t)**3,q=27+9*Math.sin(Math.PI*t);
      g.rotate((type==='A'?Math.PI/4:0)+.75*(1-k));
      g.globalAlpha=Math.sin(Math.PI*t)**.55;
      g.lineWidth=1.45;g.shadowColor=ink;g.shadowBlur=10;
      for(let i=0;i<n;i++){
        g.rotate(tau/n);
        g.beginPath();g.moveTo(q-4,0);
        g.quadraticCurveTo(q+5,-6,q+12,0);
        g.quadraticCurveTo(q+5,6,q-4,0);
        g.strokeStyle=ink;g.fillStyle=gold;g.fill();g.stroke();
        if(i%2===0)spark(q+15,0,3+3*Math.sin(Math.PI*t));
      }
    },delay);
  }

  // Short bursts tag contact points, not the whole screen.
  function recoil(from,to,type){
    const x=px(from.col),y=py(from.row),dx=px(to.col)-x,dy=py(to.row)-y;
    if(!dx&&!dy)return;
    const angle=Math.atan2(dy,dx);
    add(325,t=>{
      g.translate(x,y);g.rotate(angle);g.globalAlpha=1-t;
      g.lineCap='round';g.shadowBlur=8;g.shadowColor=colors[type];
      for(let i=-2;i<=2;i++){
        const dist=20+(1-(1-t)**2)*(30+4*(i%2));
        const tilt=i*.33;
        g.beginPath();
        g.moveTo(Math.cos(tilt)*dist,Math.sin(tilt)*dist);
        g.lineTo(Math.cos(tilt)*(dist+15*(1-t)),Math.sin(tilt)*(dist+15*(1-t)));
        g.strokeStyle=colors[type];g.lineWidth=4;g.stroke();
        g.strokeStyle='#fff2a0';g.lineWidth=2;g.stroke();
      }
    });
  }
  function hoof(p,i){
    const x=px(p.col),y=py(p.row);
    add(310,t=>{
      g.translate(x,y);g.globalAlpha=1-t;
      g.rotate(t*.72+(i%2?1.3:-1.3));
      g.beginPath();g.ellipse(0,17+5*t,23+14*t,7+6*t,0,0,Math.PI);
      g.strokeStyle='#0d7460';g.lineWidth=5;g.stroke();
      g.strokeStyle='#fff2ae';g.lineWidth=2;g.stroke();
      spark(25+t*9,18,6);spark(-25-t*9,18,6);
    });
  }
  function impact(trace){
    if(!trace||quiet())return;
    const {to,origin,kind}=trace;
    if(kind==='explode')return;
    if(kind==='stack'||kind==='merge'||trace.growth){
      const land=trace.push.at(-1)||to;
      seal(land.col,land.row,trace.growth?'K':origin);
    }
    for(const h of trace.impact){
      if(!h.moving&&(h.row!==to.row||h.col!==to.col)&&kind!=='charge')continue;
      const s=h.moving?(kind==='charge'?trace.target:trace.from):h;
      if(h.gone)scatter(s.col,s.row,origin,!!trace.result);
      if(!h.gone||h.lost>1||h.moving)label(s.col,s.row,'−'+h.lost,false);
    }
  }

  function label(c, r, text, good) {
    const x = Math.min(560, Math.max(40, px(c) + 19)),
      y = py(r);
    add(640, (t) => {
      g.globalAlpha = Math.min(1, (1 - t) * 3.2);
      g.translate(x, y + (y < 75 ? 31 : -24) + (y < 75 ? 1 : -1) * 17 * t);
      g.fillStyle = good ? '#136452' : '#953618';
      g.strokeStyle = '#fff4bc';
      g.lineWidth = 1.6;
      g.beginPath();
      g.roundRect(-18, -10, 36, 21, 9);
      g.fill();
      g.stroke();
      g.fillStyle = '#fffceb';
      g.font = 'bold 15px system-ui';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 0, 0);
    });
  }
  function hitMap(before, after, cells) {
    for (const { row: r, col: c } of cells) {
      const p = before[r][c],
        q = after[r][c];
      if (!p) continue;
      const lost = p.layer - (q && q.owner === p.owner && p.type === q.type ? q.layer : 0);
      if (lost > 0) {label(c, r, '−' + lost, false); if(!q)scatter(c,r,p.type);}
    }
  }
  function reveal(piece) {
    if (!piece || !queue.length) return;
    g.save();
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.arc(piece.x, piece.y, 25, 0, tau);
    g.fill();
    g.restore();
  }
  return {
    clear,
    scatter,seal,wake,recoil,impact,hoof,
    ring,
    wave,
    blast,
    label,
    hitMap,
    reveal,
    trail: (a, b, type, duration) => {
      beam(a, b, colors[type], duration, type === 'H' ? 28 : 0, [a, b]);
    },
  };
}

// Inspect only on request. Red danger marks still leave every player's move available.
let threatView = null;
function cycleThreat() {
  if (game.gameOver || anim.playing || isAITurn() || game.kingDanger === 'safe') return;
  if (!threatView) {
    const lines=MoveTrace.threats({genAll,applyMove,enemy,findKing},game.board,game.turn,game.kingDanger);
    if (!lines.length) return;
    game.phase = 'select';
    game.selected = null;
    game.hoveredMoveIdx = null;
    game.specialMode = false;
    game.chosenLayers = null;
    game.legalMoves = [];
    clearPieceHint();
    threatView = { index: 0, lines };
  } else if (++threatView.index >= threatView.lines.length) threatView = null;
  render();
  postGameStatus();
}
function visibleThreat() {
  return threatView && !anim.playing && !game.gameOver ? threatView.lines[threatView.index] : null;
}
