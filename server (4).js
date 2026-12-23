const http=require('http'),fs=require('fs'),path=require('path');
const {WebSocketServer}=require('ws');
const SU=['♠','♥','♦','♣'],RK=['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const rooms={};
const crypto=require('crypto');
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml'};
const DIR=['PUBLIC','public'].map(d=>path.join(__dirname,d)).find(d=>fs.existsSync(d))||__dirname;
const UP=process.env.UPSTASH_REDIS_REST_URL,UT=process.env.UPSTASH_REDIS_REST_TOKEN,FILE=path.join(__dirname,'data.json');
let mem={};try{mem=JSON.parse(fs.readFileSync(FILE,'utf8'));}catch{}
const cmd=a=>fetch(UP,{method:'POST',headers:{Authorization:'Bearer '+UT},body:JSON.stringify(a)}).then(r=>r.json()).then(j=>j.result);
const save=()=>fs.writeFile(FILE,JSON.stringify(mem),()=>{});
const db={
 async get(k){if(UP){const x=await cmd(['GET',k]);return x?JSON.parse(x):null;}return mem[k]===undefined?null:JSON.parse(JSON.stringify(mem[k]));},
 async set(k,x){if(UP)return cmd(['SET',k,JSON.stringify(x)]);mem[k]=x;save();},
 async incr(k){if(UP)return cmd(['INCR',k]);mem[k]=(mem[k]||0)+1;save();return mem[k];}
};
let SECRET=process.env.AUTH_SECRET||'';
(async()=>{if(!SECRET){SECRET=await db.get('secret');if(!SECRET){SECRET=crypto.randomBytes(24).toString('hex');await db.set('secret',SECRET);}}})();
const sign=id=>{const p=id+'.'+(Date.now()+30*864e5);return p+'.'+crypto.createHmac('sha256',SECRET).update(p).digest('hex');};
const verify=t=>{const x=String(t||'').split('.');if(x.length!==3||!SECRET)return 0;const ok=crypto.createHmac('sha256',SECRET).update(x[0]+'.'+x[1]).digest('hex');return x[2]===ok&&+x[1]>Date.now()?+x[0]:0;};
const hashPw=(pw,salt)=>crypto.scryptSync(pw,salt,32).toString('hex');
const pub=u=>({id:u.id,name:u.name,av:u.av,joined:u.joined,st:u.st,hist:u.hist.slice(0,10)});
const readBody=q=>new Promise(r=>{let s='';q.on('data',c=>{s+=c;if(s.length>40000)q.destroy();});q.on('end',()=>{try{r(JSON.parse(s||'{}'));}catch{r({});}});});
const json=(r,c,o)=>{r.writeHead(c,{'Content-Type':'application/json'});r.end(JSON.stringify(o));};
async function api(q,r,url){
 const m=q.method==='POST'?await readBody(q):{},tok=(q.headers.authorization||'').replace('Bearer ','');
 try{
  if(url==='/api/signup'){const name=String(m.name||'').trim().slice(0,16),pw=String(m.password||'');
   if(!name||pw.length<4)return json(r,400,{err:'Enter a name and a password of at least 4 characters'});
   const id=100000+await db.incr('nextid'),salt=crypto.randomBytes(8).toString('hex');
   const u={id,name,salt,hash:hashPw(pw,salt),av:cleanAv(m.av),joined:Date.now(),st:{g:0,w:0,l:0,t:0,tr:0},hist:[]};
   await db.set('u:'+id,u);return json(r,200,{token:sign(id),user:pub(u)});}
  if(url==='/api/login'){const u=await db.get('u:'+(+m.id));
   if(!u||hashPw(String(m.password||''),u.salt)!==u.hash)return json(r,401,{err:'Wrong ID or password'});
   return json(r,200,{token:sign(u.id),user:pub(u)});}
  if(url==='/api/me'||url==='/api/avatar'){const id=verify(tok),u=id&&await db.get('u:'+id);if(!u)return json(r,401,{err:'Please log in'});
   if(url==='/api/avatar'){u.av=cleanAv(m.av);await db.set('u:'+id,u);}return json(r,200,{user:pub(u)});}
  if(url.startsWith('/api/profile/')){const u=await db.get('u:'+(+url.split('/').pop()));return u?json(r,200,{user:pub(u)}):json(r,404,{err:'Player not found'});}
 }catch(e){return json(r,500,{err:'Server error'});}
 json(r,404,{err:'not found'});
}
async function record(R){const g=R.g;if(g.rec)return;g.rec=1;
 for(let i=0;i<4;i++){const s=R.seats[i];if(!s||!s.uid)continue;const u=await db.get('u:'+s.uid);if(!u)continue;
  const a=g.scores[i%2],o=g.scores[1-i%2],res=a>o?'w':a<o?'l':'t';
  u.st.g++;u.st[res]++;u.st.tr+=g.won[i];
  u.hist.unshift({d:Date.now(),r:res,s:a+'-'+o,p:R.seats[(i+2)%4].name});u.hist=u.hist.slice(0,20);await db.set('u:'+s.uid,u);}}
const server=http.createServer((q,r)=>{
 const url=q.url.split('?')[0];
 if(url.startsWith('/api/'))return api(q,r,url);
 let f=path.normalize(path.join(DIR,url==='/'?'index.html':url));
 if(!f.startsWith(DIR))f=path.join(DIR,'index.html');
 fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end('Not found');}r.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream','Cache-Control':'no-cache'});r.end(d);});
});
const wss=new WebSocketServer({server});
const send=(ws,o)=>{if(ws&&ws.readyState===1)ws.send(JSON.stringify(o));};
const names=R=>R.seats.map(s=>s&&(s.away?s.name+' (away)':s.name));
const EMO=['😀','😂','😎','👏','🔥','❤️','🙏','👍','🤡','🙃','🤪','🥱','💩','🐢','😈','👎','🍌','🫵'];
const bc=(R,o)=>R.seats.forEach(s=>s&&send(s.ws,o));
const rate=ws=>{const n=Date.now();if(n-(ws.last||0)<400)return false;ws.last=n;return true;};
const AVL=['👳','🧔','👩','👸','🤴','🧑‍🌾','🧙','🦸','🤠','😎','🧛','🐯'];
const cleanAv=a=>typeof a==='string'&&((a.startsWith('e:')&&AVL.includes(a.slice(2)))||(a.length<20000&&/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(a)))?a:'e:'+AVL[0];
const roomInfo=R=>R.seats.forEach((s,i)=>s&&send(s.ws,{t:'room',code:R.code,seat:i,players:names(R),avs:R.seats.map(x=>x&&x.av)}));
function deal(R){
 const d=SU.flatMap(s=>RK.map((r,v)=>({s,r,v})));
 for(let i=d.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[d[i],d[j]]=[d[j],d[i]];}
 const hands=[[],[],[],[]];d.forEach((c,i)=>hands[i%4].push(c));
 hands.forEach(h=>h.sort((a,b)=>SU.indexOf(a.s)-SU.indexOf(b.s)||a.v-b.v));
 R.dealer=((R.dealer===undefined?-1:R.dealer)+1)%4;
 R.g={hands,trick:[],lead:null,trump:null,cur:(R.dealer+1)%4,scores:[0,0],won:[0,0,0,0],n:0,phase:'play',last:'',win:null};
}
function broadcast(R,only){const g=R.g;R.seats.forEach((s,i)=>s&&(only===undefined||only===i)&&send(s.ws,{t:'state',seat:i,players:names(R),avs:R.seats.map(x=>x&&x.av),uids:R.seats.map(x=>x&&x.uid||0),hand:g.hands[i],counts:g.hands.map(h=>h.length),trick:g.trick,cur:g.cur,lead:g.lead,trump:g.trump,scores:g.scores,n:g.n,phase:g.phase,winner:g.win,last:g.last}));}
function best(g,tr){let b=tr[0];for(const t of tr.slice(1)){const a=t.c,c=b.c;if((a.s===g.trump&&c.s!==g.trump)||(a.s===c.s&&a.v>c.v))b=t;}return b;}
const legal=(g,i)=>{const h=g.hands[i],f=g.lead?h.filter(c=>c.s===g.lead):[];return f.length?f:h;};
const top=h=>{const n={};h.forEach(c=>n[c.s]=(n[c.s]||0)+1);return Object.keys(n).sort((a,b)=>n[b]-n[a])[0];};
function play(R,seat,card,pick){
 const g=R.g;if(g.phase!=='play'||g.cur!==seat)return;
 const c=g.hands[seat].find(x=>x.s===card.s&&x.r===card.r);
 if(!c||!legal(g,seat).includes(c))return;
 if(g.lead&&c.s!==g.lead&&!g.trump){if(!g.hands[seat].some(x=>x.s===pick))return;g.trump=pick;}
 if(!g.lead)g.lead=c.s;
 g.hands[seat]=g.hands[seat].filter(x=>x!==c);g.trick.push({p:seat,c});
 if(g.trick.length<4){g.cur=(seat+1)%4;broadcast(R);return botTurn(R);}
 const w=best(g,g.trick).p;g.scores[w%2]++;g.won[w]++;g.n++;g.win=w;g.phase='trickEnd';g.cur=w;
 g.last=g.trick.map(t=>`${R.seats[t.p].name} ${t.c.r}${t.c.s}`).join(' · ')+` → ${R.seats[w].name} won`;
 broadcast(R);
 setTimeout(()=>{if(R.g!==g)return;g.trick=[];g.lead=null;g.win=null;g.phase=g.n===13?'over':'play';if(g.phase==='over')record(R);broadcast(R);botTurn(R);},2000);
}
function botTurn(R){
 const g=R.g;if(!g||g.phase!=='play')return;const s=R.seats[g.cur];if(!s||!s.bot)return;
 setTimeout(()=>{
  if(R.g!==g||g.phase!=='play'||R.seats[g.cur]!==s)return;
  const i=g.cur,h=g.hands[i],L=legal(g,i),cost=c=>c.v+(c.s===g.trump?13:0);let pick,card;
  if(!g.lead){const su=top(h);card=h.filter(c=>c.s===su).sort((a,b)=>b.v-a.v)[0];}
  else{
   if(L===h&&!g.trump)pick=top(h);
   const partnerWin=best(g,g.trick).p%2===i%2;
   const wins=L.filter(c=>{const sv=g.trump;g.trump=sv||pick;const w=best(g,g.trick.concat({p:i,c})).p===i;g.trump=sv;return w;}).sort((a,b)=>cost(a)-cost(b));
   card=(!partnerWin&&wins[0])||L.slice().sort((a,b)=>cost(a)-cost(b))[0];
  }
  play(R,i,card,pick);
 },900);
}
wss.on('connection',ws=>{
 ws.on('message',async raw=>{
  let m;try{m=JSON.parse(raw);}catch{return;}
  const name=String(m.name||'Player').slice(0,16);
  let u=null;if(['create','join','quick','rejoin'].includes(m.t)){const id=verify(m.token);u=id&&await db.get('u:'+id);if(!u)return send(ws,{t:'error',msg:'Please log in first'});}
  const seatIn=(R,i)=>{R.seats[i]={name:u.name,ws,av:u.av,uid:u.id};ws.R=R;ws.seat=i;roomInfo(R);};
  const newRoom=pub=>{let code;do code=String(1000+Math.floor(Math.random()*9000));while(rooms[code]);const R=rooms[code]={code,seats:[null,null,null,null],g:null,pub};seatIn(R,0);};
  if(m.t==='create')return newRoom(false);
  if(m.t==='join'){const R=rooms[String(m.code)];if(!R)return send(ws,{t:'error',msg:'Room not found'});
   const i=R.seats.findIndex(s=>!s);if(i<0||R.g)return send(ws,{t:'error',msg:'The room is full or the game has already started'});return seatIn(R,i);}
  if(m.t==='quick'){const R=Object.values(rooms).find(r=>r.pub&&!r.g&&r.seats.some(x=>!x));return R?seatIn(R,R.seats.findIndex(x=>!x)):newRoom(true);}
  if(m.t==='rejoin'){for(const R of Object.values(rooms)){const i=R.seats.findIndex(x=>x&&x.uid===u.id);if(i<0)continue;
    const s=R.seats[i],old=s.ws;s.ws=ws;s.bot=false;s.away=0;ws.R=R;ws.seat=i;clearTimeout(R.kill);if(old&&old!==ws)try{old.close();}catch{}
    if(R.g)broadcast(R);else roomInfo(R);return;}
   return send(ws,{t:'error',msg:'No active game to rejoin'});}
  const R=ws.R;if(!R)return;
  if(m.t==='emoji'&&EMO.includes(m.e)&&Number.isInteger(m.to)&&m.to>=0&&m.to<4&&rate(ws))bc(R,{t:'emoji',from:ws.seat,to:m.to,e:m.e});
  if(m.t==='chat'&&typeof m.text==='string'&&m.text.trim()&&rate(ws))bc(R,{t:'chat',from:ws.seat,name:R.seats[ws.seat].name,text:m.text.trim().slice(0,120)});
  if(m.t==='start'&&ws.seat===0&&!R.g){R.seats.forEach((s,i)=>{if(!s)R.seats[i]={name:'Bot '+(i+1),bot:true,av:'e:'+AVL[(i*3+4)%AVL.length]};});deal(R);broadcast(R);botTurn(R);}
  if(m.t==='again'&&R.g&&R.g.phase==='over'){deal(R);broadcast(R);botTurn(R);}
  if(m.t==='play'&&R.g){play(R,ws.seat,m.card||{},m.trump);if(R.g.phase==='play'&&R.g.cur===ws.seat)broadcast(R,ws.seat);}
 });
 ws.on('close',()=>{
  const R=ws.R;if(!R)return;const s=R.seats[ws.seat];if(!s||s.ws!==ws)return;
  if(!R.g){
   if(ws.seat===0){R.seats.forEach(x=>x&&x.ws!==ws&&send(x.ws,{t:'error',msg:'Host left the room'}));delete rooms[R.code];}
   else{R.seats[ws.seat]=null;roomInfo(R);}
   return;
  }
  s.bot=true;s.ws=null;s.away=1;
  if(!R.seats.some(x=>x&&!x.bot)){clearTimeout(R.kill);R.kill=setTimeout(()=>delete rooms[R.code],6e5);return;}
  broadcast(R);botTurn(R);
 });
});
server.listen(process.env.PORT||3000,()=>console.log('Trump Cards server running'));
