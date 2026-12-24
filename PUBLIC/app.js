
const suits=['♠','♥','♦','♣'];
const suitNames={'♠':'Spades','♥':'Hearts','♦':'Diamonds','♣':'Clubs'};
const ranks=['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
let players=[],hands=[],partner=1,dealer=0,current=0,leadSuit=null,trump=null;
let trick=[],trickNo=0,scores=[0,0],waiting=false,awaitingNext=false,pendingCard=null,lastWinner=null;
let playedCards=[],voidSuits=[new Set(),new Set(),new Set(),new Set()];
let gameId=0,rounds=[0,0],lastTrickInfo='';
let difficulty='hard',speedMul=1,soundOn=true,ac=null;
function beep(f=440,d=.08,t='sine'){if(!soundOn)return;try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();const o=ac.createOscillator(),g=ac.createGain();o.type=t;o.frequency.value=f;g.gain.value=.06;o.connect(g);g.connect(ac.destination);o.start();o.stop(ac.currentTime+d);}catch(e){}}
function noise(d=.05,v=.05){if(!soundOn)return;try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();const n=Math.floor(ac.sampleRate*d),b=ac.createBuffer(1,n,ac.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=(Math.random()*2-1)*(1-i/n);const src=ac.createBufferSource(),g=ac.createGain();g.gain.value=v;src.buffer=b;src.connect(g);g.connect(ac.destination);src.start();}catch(e){}}
function shuffleSound(){for(let i=0;i<8;i++)setTimeout(()=>noise(.06,.07),i*90);}
let online=false,ws=null,mySeat=0,overShown=false,retry=0,lost=0,myTurn=0;
function send(o){if(ws&&ws.readyState===1)ws.send(JSON.stringify(o));}
function showJoin(on){$('onChoice').classList.toggle('hidden',on);$('onJoin').classList.toggle('hidden',!on);if(on)$('roomCode').focus();}
function goOnline(mode){
 const code=($('roomCode').value||'').trim();
 if(mode==='join'&&!code){$('onMsg').textContent='Enter the room code';return;}
 let sock;try{sock=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host);}catch(e){$('onMsg').textContent='Cannot connect right now';return;}
 ws=sock;$('onMsg').textContent='Connecting…';
 sock.onopen=()=>{retry=0;send(mode==='join'?{t:'join',code,token}:{t:mode,token});};
 sock.onmessage=e=>onServer(JSON.parse(e.data));
 sock.onclose=()=>{if(ws!==sock)return;ws=null;
  if(online&&token&&retry<30){retry++;if(!lost)toast('Connection lost. Reconnecting…');lost=1;$('gameStatus').textContent='Connection lost. Reconnecting…';setTimeout(()=>{if(online&&!ws)goOnline('rejoin');},1500);}
  else{online=false;$('onMsg').textContent='Disconnected from the server';show('online');}};
}
function leaveOnline(){$('chatBtn').classList.add('hidden');$('chatBox').classList.add('hidden');$('emoHint').classList.add('hidden');$('chatMsgs').innerHTML='';if(ws){const w=ws;ws=null;w.close();}online=false;gameId++;rounds=[0,0];$('resultModal').classList.add('hidden');$('trumpModal').classList.add('hidden');show('home');}
function onServer(m){
 if(m.t==='error'){online=false;$('onMsg').textContent=m.msg;show('online');}
 else if(m.t==='room'){mySeat=m.seat;$('roomTitle').textContent=m.code;
  $('roomSeats').innerHTML=m.players.map((p,i)=>`<div class="seat">${p?avHTML((m.avs||[])[i]):'⌛'}<br><b>${p?escapeHTML(p):'Empty'}</b><br><small>${i===m.seat?'You':'Seat '+(i+1)}</small></div>`).join('');
  $('startOnline').disabled=m.seat!==0;show('room');}
 else if(m.t==='state')applyState(m);
 else if(m.t==='emoji'||m.t==='chat')onSocial(m);
}
function applyState(m){
 if(lost){lost=0;toast('Reconnected');}
 const first=$('game').classList.contains('hidden');
 online=true;mySeat=m.seat;partner=2;
 const L=x=>(x-m.seat+4)%4,R=i=>(i+m.seat)%4,mt=m.seat%2;
 players=[0,1,2,3].map(i=>m.players[R(i)]);avs=[0,1,2,3].map(i=>(m.avs||[])[R(i)]);uids=[0,1,2,3].map(i=>(m.uids||[])[R(i)]);
 hands=[m.hand,...[1,2,3].map(i=>Array(m.counts[R(i)]).fill(null))];
 trick=m.trick.map(t=>({p:L(t.p),c:t.c}));
 current=L(m.cur);leadSuit=m.lead;trump=m.trump;scores=[m.scores[mt],m.scores[1-mt]];
 trickNo=m.n;awaitingNext=m.phase==='trickEnd';lastWinner=awaitingNext?L(m.winner):null;
 lastTrickInfo=m.last;waiting=false;
 if(first)show('game');
 $('dealerStage').classList.add('hidden');$('chatBtn').classList.remove('hidden');$('emoHint').classList.remove('hidden');
 if(m.hand.length===13&&m.n===0&&!m.trick.length){shuffleSound();overShown=false;$('resultModal').classList.add('hidden');}
 render();
 if(awaitingNext)$('gameStatus').textContent=`${players[lastWinner]} won the trick`;
 if(m.phase==='over'&&!overShown){overShown=true;endGame();}
}
let celebTrick=-1,emoTarget=0,unread=0,avs=[],uids=[];
const AVS=['👳','🧔','👩','👸','🤴','🧑‍🌾','🧙','🦸','🤠','😎','🧛','🐯'];
const AV_BG=['linear-gradient(135deg,#f6a53b,#c8541a)','linear-gradient(135deg,#8d6e63,#4e342e)','linear-gradient(135deg,#ec6fa5,#8e2a62)','linear-gradient(135deg,#ffd54f,#e08a00)','linear-gradient(135deg,#7e57c2,#3b1f7a)','linear-gradient(135deg,#66bb6a,#1b5e20)','linear-gradient(135deg,#5c6bc0,#1a237e)','linear-gradient(135deg,#ef5350,#7f0000)','linear-gradient(135deg,#a1887f,#5d4037)','linear-gradient(135deg,#26c6da,#006064)','linear-gradient(135deg,#78909c,#263238)','linear-gradient(135deg,#ffa726,#bf360c)'];
let myAv='e:👳';try{myAv=localStorage.getItem('tc_av')||myAv;}catch(e){}
let me=null,token='',authM='login';
function api(p,body,post){return fetch(p,{method:post?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:post?JSON.stringify(body):undefined}).then(r=>r.json());}
function drawAcct(){$('acct').innerHTML=me?`<div class="chip">${avHTML(me.av)}<span><b>${escapeHTML(me.name)}</b><small>ID: ${me.id}</small></span></div><button class="secondary" onclick="myProfile()">👤 Profile</button><button class="secondary" onclick="logout()">Logout</button>`:`<button onclick="authMode('login');show('auth')">🔐 Login / Sign up</button>`;}
function playOnline(){if(!me){authMode('login');show('auth');return;}$('onWho').textContent='Playing as '+me.name+' (ID '+me.id+')';showJoin(false);$('onMsg').textContent='';show('online');}
function authMode(m){authM=m;$('authTitle').textContent=m==='login'?'Login':'Create a new account';$('fName').style.display=m==='login'?'none':'';$('fId').style.display=m==='login'?'':'none';$('auMsg').textContent='';}
async function doAuth(){const pw=$('auPw').value;let j;
 try{j=authM==='login'?await api('/api/login',{id:$('auId').value,password:pw},1):await api('/api/signup',{name:$('auName').value,password:pw,av:myAv},1);}catch(e){$('auMsg').textContent='Could not connect to the server';return;}
 if(!j.token){$('auMsg').textContent=j.err||'Something went wrong';return;}
 token=j.token;me=j.user;myAv=me.av;try{localStorage.setItem('tc_token',token);}catch(e){}
 drawAcct();drawAvPick();$('auPw').value='';
 if(authM==='signup')showId();
 show('home');}
function logout(){token='';me=null;try{localStorage.removeItem('tc_token');}catch(e){}drawAcct();}
async function loadProf(uid,el){if(!uid){el.innerHTML='<p class="muted" style="text-align:center">Bot / guest player</p>';return;}
 el.innerHTML='<p class="muted" style="text-align:center">Loading profile…</p>';
 try{const u=(await api('/api/profile/'+uid)).user;if(!u)throw 0;
  el.innerHTML=`<div style="text-align:center"><div class="bigav">${avHTML(u.av)}</div><h3>${escapeHTML(u.name)}</h3><div class="muted">Player ID: <b>${u.id}</b></div></div><div class="stats"><div><b>${u.st.g}</b>Games</div><div><b>${u.st.w}</b>Wins</div><div><b>${u.st.l}</b>Losses</div><div><b>${u.st.tr}</b>Tricks</div></div>`+(u.hist.length?'<small class="muted">Recent games</small>'+u.hist.slice(0,5).map(x=>`<div class="hrow">${x.r==='w'?'✅':x.r==='l'?'❌':'🤝'} ${x.s} · partner ${escapeHTML(x.p)}</div>`).join(''):'');}
 catch(e){el.innerHTML='<p class="muted" style="text-align:center">Could not load the profile</p>';}}
function myProfile(){emoTarget=-1;$('emojiGrid').style.display='none';$('emojiTitle').textContent='';loadProf(me.id,$('profBody'));$('emojiModal').classList.remove('hidden');}
function avHTML(av){av=av||'e:'+AVS[0];if(av.startsWith('data:'))return `<img class="av" alt="" src="${av}">`;const e=av.slice(2),k=Math.max(0,AVS.indexOf(e));return `<span class="av" style="background:${AV_BG[k]}">${e}</span>`;}
function avOf(i){if(online)return avs[i];return i===0?myAv:'e:'+AVS[(i*3+4)%AVS.length];}
function setAv(v){myAv=v;try{localStorage.setItem('tc_av',v);}catch(e){}drawAvPick();if(me)api('/api/avatar',{av:v},1).then(j=>{if(j.user){me=j.user;drawAcct();}});}
function drawAvPick(){$('avPick').innerHTML=AVS.map(e=>`<button class="avb ${myAv==='e:'+e?'sel':''}" onclick="setAv('e:${e}')">${avHTML('e:'+e)}</button>`).join('')+(myAv.startsWith('data:')?`<button class="avb sel">${avHTML(myAv)}</button>`:'');}
function pickPhoto(inp){const f=inp.files[0];if(!f)return;const img=new Image(),u=URL.createObjectURL(f);img.onload=()=>{const c=document.createElement('canvas');c.width=c.height=96;const x=c.getContext('2d'),m=Math.min(img.width,img.height);x.drawImage(img,(img.width-m)/2,(img.height-m)/2,m,m,0,0,96,96);URL.revokeObjectURL(u);setAv(c.toDataURL('image/jpeg',.7));};img.src=u;}
const THEMES=[['#197457','#0c493a'],['#a32a2a','#5a1111'],['#1f5fa8','#0d2f5a']];
function setTheme(k){$('tabletop').style.setProperty('--f1',THEMES[k][0]);$('tabletop').style.setProperty('--f2',THEMES[k][1]);try{localStorage.setItem('tc_theme',k);}catch(e){}}
const EMO_OK=['😀','😂','😎','👏','🔥','❤️','🙏','👍','🤡','🙃','🤪','🥱','💩','🐢','😈','👎','🍌','🫵'];
function floatAt(i,html,cls){const s=$('seat'+i),d=document.createElement('div');d.className=cls;d.style.left=(s.offsetLeft+s.offsetWidth/2)+'px';d.style.top=(s.offsetTop+s.offsetHeight/2-20)+'px';d.innerHTML=html;$('tabletop').appendChild(d);setTimeout(()=>d.remove(),3400);}
function celebrate(i){const r=['🎉','🔥','👏','😎','💥','🏆'];floatAt(i,r[Math.floor(Math.random()*r.length)]+(teamOf(i)===0?'<small>Your team!</small>':''),'reaction');beep(740,.15);}
function openEmoji(i){emoTarget=i;$('emojiGrid').style.display='';loadProf(uids[i],$('profBody'));$('emojiTitle').textContent=i===0?'Emoji on yourself':'Send emoji to '+players[i];$('emojiGrid').innerHTML=EMO_OK.map(e=>`<button onclick="sendEmoji('${e}')">${e}</button>`).join('');$('emojiModal').classList.remove('hidden');}
function closeEmoji(){$('emojiModal').classList.add('hidden');}
function sendEmoji(e){closeEmoji();send({t:'emoji',to:(emoTarget+mySeat)%4,e});}
function toggleChat(){$('chatBox').classList.toggle('hidden');unread=0;$('chatDot').textContent='';}
function sendChat(){const v=$('chatInput').value.trim();if(!v)return;send({t:'chat',text:v});$('chatInput').value='';}
function onSocial(m){const i=(m.from-mySeat+4)%4;
 if(m.t==='emoji'){floatAt((m.to-mySeat+4)%4,m.e+`<small>${escapeHTML(players[i]||'')}</small>`,'emo');beep(520,.08);}
 else{const d=document.createElement('div');d.innerHTML=`<b>${escapeHTML(m.name)}:</b> ${escapeHTML(m.text)}`;$('chatMsgs').appendChild(d);$('chatMsgs').scrollTop=1e6;floatAt(i,escapeHTML(m.text),'emo bubble');
  if($('chatBox').classList.contains('hidden')){unread++;$('chatDot').textContent=' ('+unread+')';}}}
function toggleRules(on){$('rulesModal').classList.toggle('hidden',!on);}
function toggleSound(){soundOn=!soundOn;$('soundBtn').textContent=soundOn?'🔊 Sound on':'🔇 Sound off';}
function toggleMenu(){$('moreMenu').classList.toggle('hidden');}
document.addEventListener('click',e=>{const m=$('moreMenu');if(m&&!m.classList.contains('hidden')&&!e.target.closest('.gamehead'))m.classList.add('hidden');});
function setSpeed(v){speedMul=+v;$('speedLabel').textContent=speedMul<.7?'Fast':speedMul>1.3?'Slow':'Normal';}
const $=id=>document.getElementById(id);
const guard=fn=>{const id=gameId;return()=>{if(id===gameId)fn();};};

function show(id){['home','setup','lobby','game','online','room','auth'].forEach(x=>$(x).classList.toggle('hidden',x!==id));}
function escapeHTML(s){return s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function makeLobby(){
 players=[$('playerName').value.trim()||'You','Player 2','Player 3','Player 4'];dealer=+$('dealer').value;difficulty=$('difficulty').value;
 $('seats').innerHTML=players.map((p,i)=>`<div class="seat">${i?'🤖':'🙂'}<br><b>${escapeHTML(p)}</b><br><small>${i?'Computer':'You'}</small></div>`).join('');
 $('partnerButtons').innerHTML='';
 [1,2,3].forEach(i=>{let b=document.createElement('button');b.className='secondary';b.textContent=players[i];b.onclick=()=>{partner=i;updatePartner();};$('partnerButtons').appendChild(b);});
 updatePartner();show('lobby');
}
function updatePartner(){
 [...$('partnerButtons').children].forEach((b,i)=>b.classList.toggle('selected',[1,2,3][i]===partner));
 let o=[1,2,3].filter(i=>i!==partner);
 $('teamPreview').textContent=`Team A: ${players[0]} + ${players[partner]} | Team B: ${players[o[0]]} + ${players[o[1]]}`;
}
function shuffle(a){for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function startGame(){
 gameId++;const id=gameId;lastTrickInfo='';pendingCard=null;
 [0,1,2,3].forEach(i=>{$('seat'+i).innerHTML='';$('seat'+i).classList.remove('active','trick-winner');});
 $('hand').innerHTML='';$('lastTrick').textContent='';$('gameStatus').textContent='';$('centerInfo').textContent='Waiting for first card';$('scoreA').textContent=0;$('scoreB').textContent=0;
$('resultModal').classList.add('hidden');$('trumpModal').classList.add('hidden');
 let deck=shuffle(suits.flatMap(s=>ranks.map((r,v)=>({s,r,v}))));
 hands=[[],[],[],[]];deck.forEach((c,i)=>hands[i%4].push(c));
 hands.forEach(h=>h.sort((a,b)=>suits.indexOf(a.s)-suits.indexOf(b.s)||a.v-b.v));
 scores=[0,0];trickNo=0;trump=null;trick=[];leadSuit=null;lastWinner=null;awaitingNext=false;waiting=false;playedCards=[];voidSuits=[new Set(),new Set(),new Set(),new Set()];
 current=(dealer+1)%4;show('game');$('dealerStage').classList.add('dealing');
 $('dealerStatus').textContent='Shuffling cards...';shuffleSound();
 animateDeal().then(()=>{if(id!==gameId)return;$('dealerStage').classList.remove('dealing');$('dealerStatus').textContent='Cards dealt — let’s play!';render();setTimeout(()=>{$('dealerStatus').textContent='Your turn to play';},1200);if(current!==0)scheduleBot(1500);});
}
function animateDeal(){
 const gid=gameId;
 return new Promise(resolve=>{
  let n=0;
  const targets=[[-18,105],[112,0],[18,-105],[-112,0]];
  const names=['You','Player 2','Player 3','Player 4'];
  const tick=()=>{
   if(gid!==gameId)return;
   if(n>=52){$('dealerStatus').textContent='All 4 players have 13 cards';setTimeout(resolve,500);return;}
   const player=n%4;n++;noise(.03,.05);
   $('dealerStatus').textContent=`Dealing to ${names[player]} · ${Math.ceil(n/4)} / 13`;
   const flyer=document.createElement('div');flyer.className='deal-flying';
   flyer.style.setProperty('--dx',targets[player][0]+'px');
   flyer.style.setProperty('--dy',targets[player][1]+'px');
   $('tabletop').appendChild(flyer);
   setTimeout(()=>flyer.remove(),500);
   setTimeout(tick,105);
  };
  setTimeout(tick,800);
 });
}
function teamOf(p){return p===0||p===partner?0:1;}
function cardHTML(c,extra=''){
 if(!c)return `<div class="card empty"></div>`;
 const red=c.s==='♥'||c.s==='♦',face='JQK'.includes(c.r),ix=`<b>${c.r}</b><u>${c.s}</u>`;
 return `<div class="card ${red?'red':''} ${extra}"><i class="ci tl">${ix}</i><i class="mid ${face?'face':''}">${face?`<em>${c.r}</em>`:''}<u>${c.s}</u></i><i class="ci br">${ix}</i></div>`;
}
function toast(m){const d=document.createElement('div');d.className='toast';d.textContent=m;document.body.appendChild(d);setTimeout(()=>d.remove(),2600);}
function showId(){$('idName').textContent=me.name;$('bigId').textContent=me.id;$('idModal').classList.remove('hidden');}
function copyId(){try{navigator.clipboard.writeText(String(me.id));toast('ID copied');}catch(e){toast('Copy not available');}}
function legalCards(p){
 if(!leadSuit)return hands[p].slice();
 let follow=hands[p].filter(c=>c.s===leadSuit);
 return follow.length?follow:hands[p].slice();
}

/* Standard trick comparison: trump beats lead suit; otherwise highest lead-suit card wins. */
function getTrickWinner(entries){
 if(!entries.length)return null;
 let best=entries[0];
 for(let i=1;i<entries.length;i++){
  const item=entries[i],a=item.c,b=best.c;
  if(trump&&a.s===trump&&b.s!==trump){best=item;continue;}
  if(trump&&b.s===trump&&a.s!==trump)continue;
  if(a.s===b.s&&a.v>b.v){best=item;continue;}
  if(a.s===leadSuit&&b.s!==leadSuit&&(!trump||b.s!==trump)){best=item;}
 }
 return best;
}
function wouldWinWith(p,c){
 const test=trick.concat([{p,c}]);
 return getTrickWinner(test)?.p===p;
}
function lowestCard(cards){return cards.slice().sort((a,b)=>a.v-b.v)[0];}
function highestCard(cards){return cards.slice().sort((a,b)=>b.v-a.v)[0];}

/* Bot Intelligence 2.0
   Tracks exposed cards and suits a player has shown they cannot follow.
   It uses public information only; it never reads another player's hidden hand. */
function unseenCards(p){
 const seen=new Set(playedCards.map(x=>x.s+x.r));
 hands[p].forEach(c=>seen.add(c.s+c.r));
 return suits.flatMap(s=>ranks.map((r,v)=>({s,r,v}))).filter(c=>!seen.has(c.s+c.r));
}
function chooseBotTrump(p){
 const counts={};
 hands[p].forEach(c=>counts[c.s]=(counts[c.s]||0)+1);
 return Object.keys(counts).sort((a,b)=>{
  const score=s=>{
   const holding=hands[p].filter(c=>c.s===s);
   const strength=holding.reduce((n,c)=>n+c.v+2,0);
   const top=holding.filter(c=>c.v>=10).length;
   return counts[s]*9+strength*.7+top*5;
  };
  return score(b)-score(a);
 })[0];
}
function higherUnseenCards(p,card,suit){
 return unseenCards(p).filter(c=>c.s===suit&&c.v>card.v);
}
function futurePlayers(p){
 const count=3-trick.length;
 const out=[];
 for(let k=1;k<=count;k++)out.push((p+k)%4);
 return out;
}
function cardCanCurrentlyWin(p,c){
 return getTrickWinner(trick.concat([{p,c}]))?.p===p;
}
function likelyThreats(p,c){
 const winnerAfter=getTrickWinner(trick.concat([{p,c}]));
 if(!winnerAfter||winnerAfter.p!==p)return 99;
 const later=futurePlayers(p);
 let danger=0;
 for(const q of later){
  const opponents=teamOf(q)!==teamOf(p);
  if(!opponents)continue;
  const canFollow=leadSuit&& !voidSuits[q].has(leadSuit);
  if(trump&&trump!==leadSuit&&!voidSuits[q].has(trump)){
   if(c.s!==trump && voidSuits[q].has(leadSuit) && higherUnseenCards(p,c,trump).length) danger+=2;
  }
  if(canFollow&&c.s===leadSuit&&higherUnseenCards(p,c,leadSuit).length) danger+=1;
  if(trump&&c.s===trump&&higherUnseenCards(p,c,trump).length) danger+=1;
 }
 return danger;
}
function botChooseCard(p){
 if(leadSuit&&!trump&&!hands[p].some(c=>c.s===leadSuit))trump=chooseBotTrump(p);
 const legal=legalCards(p),r=Math.random();
 if((difficulty==='easy'&&r<.6)||(difficulty==='medium'&&r<.2))return legal[Math.floor(Math.random()*legal.length)];
 return smartChoose(p);
}
function smartChoose(p){
 const legal=legalCards(p);
 if(!leadSuit){
  const bySuit={};
  hands[p].forEach(c=>(bySuit[c.s]??=[]).push(c));
  const choices=Object.keys(bySuit).map(s=>{
   const cards=bySuit[s], high=cards.filter(c=>c.v>=10).length;
   return {s,cards,score:cards.length*4+high*3+highestCard(cards).v*.25};
  }).sort((a,b)=>b.score-a.score);
  // Lead a strong card from a long suit, but avoid spending an ace if a king/queen can establish it.
  const group=choices[0].cards;
  return group.filter(c=>c.v>=10).sort((a,b)=>a.v-b.v)[0]||highestCard(group);
 }
 if(!hands[p].some(c=>c.s===leadSuit)&&!trump)trump=chooseBotTrump(p);

 const currentWinner=getTrickWinner(trick);
 const partnerWinning=currentWinner&&teamOf(currentWinner.p)===teamOf(p);
 const winners=legal.filter(c=>cardCanCurrentlyWin(p,c));
 if(winners.length){
  // If partner is already winning, only overtake when an opponent may still beat the trick.
  if(partnerWinning){
   const later=futurePlayers(p);
   const opponentStillToPlay=later.some(q=>teamOf(q)!==teamOf(p));
   if(!opponentStillToPlay)return lowestCard(legal);
   const safe=legal.filter(c=>!cardCanCurrentlyWin(p,c));
   if(safe.length)return lowestCard(safe);
  }
  // Win with the least valuable card; prefer a non-trump winner when equally effective.
  return winners.sort((a,b)=>{
   const risk=likelyThreats(p,a)-likelyThreats(p,b);
   const trumpCost=(a.s===trump?4:0)-(b.s===trump?4:0);
   return risk||trumpCost||a.v-b.v;
  })[0];
 }
 // Cannot win now: conserve trump and high cards where possible.
 return legal.slice().sort((a,b)=>{
  const aCost=a.v+(a.s===trump?9:0)+(a.v>=11?4:0);
  const bCost=b.v+(b.s===trump?9:0)+(b.v>=11?4:0);
  return aCost-bCost;
 })[0];
}

function render(){
 $('roundLabel').textContent=`Trick ${Math.min(trickNo+1,13)} / 13`;
 $('scoreA').textContent=scores[0];$('scoreB').textContent=scores[1];
 $('lastTrick').textContent=lastTrickInfo?'Last trick: '+lastTrickInfo:'';
 $('teamALabel').textContent=`Team A · ${players[0]} + ${players[partner]}`;
 let o=[1,2,3].filter(i=>i!==partner);
 $('teamBLabel').textContent=`Team B · ${players[o[0]]} + ${players[o[1]]}`;
 const playedBy={};trick.forEach(t=>playedBy[t.p]=t.c);
 [0,1,2,3].forEach(i=>{
  let won=awaitingNext&&lastWinner===i;
  const card=playedBy[i];
  $('seat'+i).innerHTML=`<div class="av-wrap t${teamOf(i)}">${avHTML(avOf(i))}</div><div class="seat-info"><span class="player-name">${escapeHTML(players[i])}</span><small>${i&&i===partner?'Partner · ':''}🃏 ${hands[i].length}${won?' · <b class="winner-tag">WINNER</b>':''}</small></div>`;
  $('seat'+i).classList.toggle('active',current===i);
  $('seat'+i).classList.toggle('trick-winner',won);
  const sl=$('tc'+i),key=card?card.s+card.r:'';
  if(sl.dataset.k!==key){sl.dataset.k=key;sl.innerHTML=card?cardHTML(card):'';}
  sl.classList.toggle('win',won);
  $('seat'+i).onclick=online?()=>openEmoji(i):null;$('seat'+i).classList.toggle('clickable',online);
 });
 $('trumpBadge').textContent=trump?`Trump: ${trump} ${suitNames[trump]}`:'Trump: not set';
 if(awaitingNext&&celebTrick!==trickNo){celebTrick=trickNo;if(online)beep(740,.15);}else if(!awaitingNext)celebTrick=-1;
 if(current===0&&!awaitingNext&&!waiting){if(!myTurn){myTurn=1;try{navigator.vibrate&&navigator.vibrate(35);}catch(e){}if(online)beep(880,.07);}}else if(current!==0)myTurn=0;
 $('centerInfo').textContent=trump?`Trump: ${trump} ${suitNames[trump]}`:(leadSuit?`Lead: ${leadSuit} ${suitNames[leadSuit]}`:'Waiting for first card');
 $('handCount').textContent=`${hands[0].length} cards`;
 $('hand').innerHTML='';
 let legal1=false;
 if(hands[0].length){
  let legal=legalCards(0);legal1=legal.length===1&&hands[0].length>1;
  hands[0].forEach(c=>{
   let b=document.createElement('button');
   b.disabled=current!==0||!legal.includes(c)||waiting||awaitingNext;
   b.innerHTML=cardHTML(c,c.s===trump?'is-trump':'');b.title=`${c.r} ${suitNames[c.s]}`;b.setAttribute('aria-label',`${c.r} of ${suitNames[c.s]}`);
   b.onclick=()=>play(0,c);$('hand').appendChild(b);
  });
 }
 if(!awaitingNext){
  $('gameStatus').textContent=`${trump?'Trump: '+trump+' '+suitNames[trump]:'Trump not selected'} · ${current===0?(legal1?'Your turn · only the highlighted card can be played':'Your turn'):players[current]+' is thinking…'}`;
 }
}
function play(p,c){
 if(p!==current||waiting||awaitingNext)return;
 if(leadSuit&&c.s!==leadSuit&&!hands[p].some(x=>x.s===leadSuit)&&!trump){
  pendingCard=c;waiting=true;showTrumpChoice(p);return;
 }
 doPlay(p,c);
}
function showTrumpChoice(p){
 const counts={};hands[p].forEach(c=>counts[c.s]=(counts[c.s]||0)+1);
 $('suitOptions').innerHTML='';
 suits.filter(s=>counts[s]).forEach(s=>{
  let b=document.createElement('button');
  b.className=(s==='♥'||s==='♦')?'red':'';
  b.innerHTML=`${s}<span>${suitNames[s]} · ${counts[s]}</span>`;
  b.onclick=()=>{
   trump=s;$('trumpModal').classList.add('hidden');waiting=false;
   const chosen=pendingCard;pendingCard=null;doPlay(p,chosen);
  };
  $('suitOptions').appendChild(b);
 });
 $('trumpModal').classList.remove('hidden');
}
function doPlay(p,c){
 if(online){waiting=true;send({t:'play',card:{s:c.s,r:c.r},trump});render();setTimeout(()=>{if(online&&waiting){waiting=false;render();}},3000);return;}
 if(!leadSuit)leadSuit=c.s;
 else if(c.s!==leadSuit)voidSuits[p].add(leadSuit);
 playedCards.push(c);beep(p===0?600:420,.06);
 hands[p]=hands[p].filter(x=>x!==c);
 trick.push({p,c});current=(p+1)%4;render();
 if(trick.length===4){
  waiting=true;$('gameStatus').textContent='All four cards played. Checking the trick winner…';
  setTimeout(guard(resolveTrick),1500*speedMul);return;
 }
 if(current!==0)scheduleBot(1450);
}
function scheduleBot(delay){
 const gid=gameId;
 setTimeout(()=>{if(gid===gameId&&current!==0&&!awaitingNext&&!waiting&&trick.length<4)botTurn();},delay*speedMul);
}
function botTurn(){
 const p=current;
 const c=botChooseCard(p);
 doPlay(p,c);
}
function resolveTrick(){
 const winner=getTrickWinner(trick);
 if(!winner)return;
 lastTrickInfo=trick.map(t=>`${players[t.p]} ${t.c.r}${t.c.s}`).join(' · ')+` → ${players[winner.p]} won`;
 scores[teamOf(winner.p)]++;trickNo++;current=winner.p;lastWinner=winner.p;beep(740,.15);
 awaitingNext=true;waiting=false;render();
 $('gameStatus').textContent=`${players[winner.p]} won the trick for Team ${teamOf(winner.p)===0?'A':'B'}! Team A: ${scores[0]} · Team B: ${scores[1]}`;
 setTimeout(guard(automaticNextTrick),2100*speedMul);
}
function automaticNextTrick(){
 if(!awaitingNext)return;
 if(trickNo>=13){endGame();return;}
 trick=[];leadSuit=null;lastWinner=null;awaitingNext=false;waiting=false;render();
 if(current!==0)scheduleBot(1450);
}
function saveStats(r){try{const st=JSON.parse(localStorage.getItem('tc_stats')||'{}');st[r]=(st[r]||0)+1;localStorage.setItem('tc_stats',JSON.stringify(st));}catch(e){}}
function statsText(){try{const st=JSON.parse(localStorage.getItem('tc_stats')||'{}');return `All-time (Team A): ${st.w||0}W ${st.l||0}L ${st.t||0}T`;}catch(e){return '';}}
function nextRound(){if(online){send({t:'again'});return;}dealer=(dealer+1)%4;startGame();}
function newGame(){if(online){leaveOnline();return;}gameId++;rounds=[0,0];$('resultModal').classList.add('hidden');$('trumpModal').classList.add('hidden');show('lobby');}
function endGame(){
 beep(scores[0]>=scores[1]?880:220,.4,'triangle');
 if(scores[0]!==scores[1])rounds[scores[0]>scores[1]?0:1]++;
 saveStats(scores[0]>scores[1]?'w':scores[0]<scores[1]?'l':'t');
 $('resultTitle').textContent=scores[0]>scores[1]?'Team A wins!':scores[1]>scores[0]?'Team B wins!':'Game tied!';
 $('resultText').textContent=`Final score: Team A ${scores[0]} — Team B ${scores[1]}. Rounds won: A ${rounds[0]} · B ${rounds[1]}. ${statsText()}`;
 $('resultModal').classList.remove('hidden');
}
drawAvPick();try{setTheme(+(localStorage.getItem('tc_theme')||0));}catch(e){}
authMode('login');drawAcct();try{token=localStorage.getItem('tc_token')||'';}catch(e){}
if(token)api('/api/me').then(j=>{if(j.user){me=j.user;myAv=me.av;drawAcct();drawAvPick();}else{token='';}}).catch(()=>{});

document.addEventListener('keydown',e=>{
 if(e.key!=='Enter'||e.target.tagName!=='INPUT'||e.target.id==='chatInput')return;
 const sec=e.target.closest('section');if(!sec)return;
 const ins=[...sec.querySelectorAll('input:not([type=file]):not([type=range])')].filter(x=>x.offsetParent);
 const i=ins.indexOf(e.target);e.preventDefault();
 if(i<ins.length-1)ins[i+1].focus();else{const b=sec.querySelector('[data-enter]')||sec.querySelector('.actions button:not(.secondary)');if(b)b.click();}
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&online&&token&&(!ws||ws.readyState>1))goOnline('rejoin');});
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('/sw.js').catch(()=>{});

$('heroFan').innerHTML=[['A','♠'],['K','♥'],['Q','♦'],['J','♣'],['10','♠']].map((c,i)=>`<div class="fc" style="--i:${i}">${cardHTML({r:c[0],s:c[1]})}</div>`).join('');
setTimeout(()=>{const s=$('splash');if(s)s.remove();},1700);
