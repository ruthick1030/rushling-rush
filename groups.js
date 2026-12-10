(() => {
  'use strict';
  // Groups panel: make a group (picked name), join with a group ID, and see each member's best progress. No chat.
  const $=s=>document.querySelector(s),panel=$('#groupsPanel'),board=$('#groupBoard'),setup=$('#groupSetup'),status=$('#groupStatus');
  // A player can be in several groups (up to MAX_GROUPS on this device). rushborn-groups keeps the list as
  // [{code,name}], rushborn-group the one on screen. Each run is reported to every group in the list.
  const MAX_GROUPS=10;
  let code='',groups=[];
  try{code=localStorage.getItem('rushborn-group')||'';groups=JSON.parse(localStorage.getItem('rushborn-groups')||'[]');}catch{}
  if(!Array.isArray(groups))groups=[];groups=groups.filter(g=>g&&typeof g.code==='string');
  if(code&&!groups.some(g=>g.code===code))groups.unshift({code,name:''});
  let timer=null,refreshing=false;
  const words=window.rushWords||{adj:['Swift'],group:['Crew']};
  const fill=(sel,items)=>sel.replaceChildren(...items.map(v=>{const o=document.createElement('option');o.value=o.textContent=v;return o;}));
  fill($('#groupAdj'),words.adj);fill($('#groupNoun'),words.group);
  $('#groupAdj').value=words.adj[Math.floor(Math.random()*words.adj.length)];$('#groupNoun').value=words.group[Math.floor(Math.random()*words.group.length)];
  const playerName=()=>$('#playerName').value;
  // The GitHub Pages website (build-site.cjs) sets RUSHBORN_GROUPS_API to the Cloudflare worker (cloud/entry.js). It has
  // no sign-in, so this browser makes a random secret player key once and sends it with every request.
  const API=window.RUSHBORN_GROUPS_API||'';
  function playerKey(){
    let k='';try{k=localStorage.getItem('rushborn-player')||'';}catch{}
    if(!/^[A-Za-z0-9_-]{32}$/.test(k)){const b=crypto.getRandomValues(new Uint8Array(24));k=btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_');try{localStorage.setItem('rushborn-player',k);}catch{}}
    return k;
  }
  async function api(path,data){
    const headers=API?{'x-player-key':playerKey()}:{};
    const options=data?{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(data)}:{cache:'no-store',headers};
    let response;try{response=await fetch(API+path,options);}catch{const e=new Error('Could not reach the groups server. Check your internet, then close Groups and open it again.');e.status=0;throw e;}let body={};try{body=await response.json();}catch{}
    if(!response.ok){const e=new Error(response.status===401&&!API?'A grown-up needs to sign in to use groups.':body.error||'Groups are unavailable right now.');e.status=response.status;throw e;}
    return body;
  }
  function save(){try{localStorage.setItem('rushborn-groups',JSON.stringify(groups));if(code)localStorage.setItem('rushborn-group',code);else localStorage.removeItem('rushborn-group');}catch{}}
  function setCode(value,name){code=value;if(code){const g=groups.find(x=>x.code===code);if(g){if(name)g.name=name;}else groups.push({code,name:name||''});}save();renderPick();}
  function dropGroup(c){groups=groups.filter(g=>g.code!==c);if(code===c)code=groups[0]?.code||'';save();renderPick();}
  // The group switcher: shown when you are in more than one group.
  function renderPick(){const pick=$('#groupPick');pick.replaceChildren(...groups.map(g=>{const o=document.createElement('option');o.value=g.code;o.textContent=g.name||g.code;return o;}));pick.value=code;pick.classList.toggle('hidden',groups.length<2);}
  function showSetup(on){setup.classList.toggle('hidden',!on);$('#addGroup').textContent=on?'Back to my group':'+ Join or make another group';}
  // ---------- Dashboard: "Today's Expedition", TODAY only (since midnight in Phoenix, like the leaderboard) ----------
  // A trail from the desert to the sky with every member's Rushling standing at the last world they cleared today, a
  // shared team goal (metres run together), a podium for today's top three, and one row per member with fun badges.
  const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
  const STOPS=[['🏁','Start'],['🏜️','Desert'],['🌲','Forest'],['🏙️','City'],['⛈️','Sky']],STOP_X=[7,28,50,72,93];
  const GOAL_PER_PLAYER=600,DAY=86400,PHX=7*3600;
  const BADGES=[['top','🏆','Top score'],['sky','☁️','Reached the sky'],['far','🏃','Ran the farthest'],['food','🍉','Most food'],['clean','🛡️','Fewest bumps'],['tries','🔁','Most tries']];
  // Each nickname always gets the same Rushling colour (one of the four world skins).
  const skinOf=name=>{let h=0;for(const ch of name)h=(h*31+ch.charCodeAt(0))>>>0;return h%4;};
  function avatar(name,size,you){
    const wrap=el('span','gd-av'+(you?' you':''));wrap.style.setProperty('--s',size+'px');
    const c=document.createElement('canvas'),dp=Math.min(window.devicePixelRatio||1,2);c.width=c.height=Math.round(size*dp);c.setAttribute('aria-hidden','true');
    const x=c.getContext('2d');x.scale(size*dp/200,size*dp/200);x.translate(0,8);window.paintRushling?.(x,skinOf(name));wrap.append(c);return wrap;
  }
  function badgesFor(ms){
    const played=ms.filter(m=>m.today),out=new Map(ms.map(m=>[m,[]]));
    for(const m of played)if(m.today.worlds>=4)out.get(m).push('sky');
    if(played.length>=2){
      const most=(key,get,min,low)=>{const vals=played.map(get).filter(v=>v!=null&&v>=min);if(!vals.length)return;const best=low?Math.min(...vals):Math.max(...vals);for(const m of played){const v=get(m);if(v!=null&&v>=min&&v===best)out.get(m).push(key);}};
      most('top',m=>m.today.best,1);most('far',m=>m.today.distance,1);most('food',m=>m.today.food,1);most('clean',m=>m.today.cleanest,0,true);most('tries',m=>m.today.runs,2);
    }
    return out;
  }
  function untilNewDay(){const now=Date.now()/1000,next=Math.floor((now-PHX)/DAY)*DAY+PHX+DAY,m=Math.max(1,Math.round((next-now)/60));return m>=60?Math.floor(m/60)+'h '+(m%60)+'m':m+'m';}
  function renderTrail(ms){
    const trail=$('#gdTrail'),played=ms.filter(m=>m.today);trail.replaceChildren();
    const svgNS='http://www.w3.org/2000/svg',svg=document.createElementNS(svgNS,'svg');svg.setAttribute('viewBox','0 0 100 20');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('class','gd-path');svg.setAttribute('aria-hidden','true');
    const p=document.createElementNS(svgNS,'path');p.setAttribute('d','M7 10 C17 2 20 18 28 10 S42 2 50 10 S64 18 72 10 S86 2 93 10');svg.append(p);trail.append(svg);
    STOPS.forEach(([icon,label],i)=>{const stop=el('div','gd-stop');stop.style.left=STOP_X[i]+'%';stop.append(el('span','gd-stop-icon',icon),el('span','gd-stop-name',label));trail.append(stop);});
    const at=[[],[],[],[],[]];for(const m of played)at[Math.min(4,m.today.worlds||0)].push(m);
    at.forEach((list,i)=>{list.sort((x,y)=>(y.you?1:0)-(x.you?1:0));list.slice(0,4).forEach((m,k)=>{const pin=avatar(m.name,36,m.you);pin.classList.add('gd-pin');pin.style.left=STOP_X[i]+'%';pin.style.bottom=(3.2+k*1.9)+'rem';pin.title=m.name;trail.append(pin);});
      if(list.length>4){const more=el('span','gd-more','+'+(list.length-4));more.style.left=STOP_X[i]+'%';more.style.bottom=(3.2+4*1.9)+'rem';trail.append(more);}});
    if(!played.length)trail.append(el('p','gd-empty','No one has run yet today. Be the first to set off!'));
    trail.setAttribute('aria-label','How far each member got today: '+(played.length?played.map(m=>m.name+' cleared '+(m.today.worlds||0)+' of 4 worlds').join(', '):'no runs yet'));
  }
  function renderGoal(ms){
    const played=ms.filter(m=>m.today),total=played.reduce((t,m)=>t+(m.today.distance||0),0),runs=played.reduce((t,m)=>t+m.today.runs,0),goal=Math.max(1,ms.length)*GOAL_PER_PLAYER,done=total>=goal;
    const box=$('#gdGoal');box.classList.toggle('done',done);
    const bar=el('div','gd-bar'),fillEl=el('i');fillEl.style.width=Math.min(100,total/goal*100)+'%';bar.append(fillEl);
    box.replaceChildren(el('div','gd-goal-top',done?'🎉 Team goal reached! Great teamwork!':'Team goal: run '+goal.toLocaleString()+' m together'),bar,
      el('div','gd-goal-nums',total.toLocaleString()+' m run · '+runs+' run'+(runs===1?'':'s')+' · '+played.length+' of '+ms.length+' players out today'));
  }
  function renderPodium(ms){
    const top=ms.filter(m=>m.today).slice(0,3),pod=$('#gdPodium');pod.replaceChildren();pod.classList.toggle('hidden',!top.length);
    [1,0,2].forEach(i=>{const m=top[i];if(!m)return;const col=el('div','gd-place p'+(i+1));col.append(el('span','gd-medal',['🥇','🥈','🥉'][i]),avatar(m.name,i?38:48,m.you),el('strong',null,m.name+(m.you?' (you)':'')),el('span','gd-pts',m.today.best.toLocaleString()),el('span','gd-step',String(i+1)));pod.append(col);});
  }
  function renderBoard(data){
    $('#groupTitle').textContent=data.group;const g=groups.find(x=>x.code===data.code);if(g&&g.name!==data.group){g.name=data.group;save();renderPick();}$('#groupCodeDisplay').textContent=data.code;
    const ms=data.members.slice().sort((a,b)=>(b.today?.best??-1)-(a.today?.best??-1)),badges=badgesFor(ms);
    $('#gdReset').textContent='New day in '+untilNewDay();
    renderTrail(ms);renderGoal(ms);renderPodium(ms);
    let rank=0;
    $('#gdRows').replaceChildren(...ms.map(m=>{
      const t=m.today,row=el('div','gd-row'+(m.you?' you':'')+(t?'':' idle'));row.setAttribute('role','listitem');if(t)rank++;
      const who=el('span','gd-who');who.append(el('strong',null,m.name+(m.you?' (you)':'')),el('small',null,t?t.runs+' run'+(t.runs===1?'':'s')+' · '+(t.distance||0).toLocaleString()+' m · '+(t.food||0)+' food':'Not out on the trail yet today'));
      const mine=badges.get(m);if(mine.length){const bl=el('span','gd-badges');for(const[key,icon,label]of BADGES)if(mine.includes(key)){const b=el('span','gd-badge',icon);b.title=label;b.setAttribute('aria-label',label);bl.append(b);}who.append(bl);}
      const n=t?.worlds||0,right=el('span','gd-right');right.append(el('span','gd-score',t?t.best.toLocaleString():'–'));const dots=el('span','gd-dots');dots.setAttribute('aria-label',n+' of 4 worlds cleared');for(let k=0;k<4;k++)dots.append(el('i',k<n?'on w'+k:''));right.append(dots);
      row.append(el('span','gd-rank',t?String(rank):''),avatar(m.name,34,m.you),who,right);return row;}));
  }
  async function refresh(){
    if(!code){board.classList.add('hidden');setup.classList.remove('hidden');$('#addGroup').classList.add('hidden');return;}$('#addGroup').classList.remove('hidden');
    if(refreshing)return;refreshing=true;
    try{const data=await api(`/api/groups/board?code=${encodeURIComponent(code)}`);renderBoard(data);board.classList.remove('hidden');status.textContent='';}
    catch(e){if(e.status===403||e.status===400){dropGroup(code);board.classList.add('hidden');if(!code)showSetup(true);}status.textContent=e.message;}
    finally{refreshing=false;}
  }
  function open(){panel.classList.remove('hidden');renderPick();showSetup(!code);status.textContent=code?'Loading your group…':'Make a group, or join one with a group ID from someone you know.';refresh();clearInterval(timer);timer=setInterval(refresh,10000);}
  function close(){clearInterval(timer);timer=null;panel.classList.add('hidden');}
  $('#openGroups').addEventListener('click',open);$('#pauseGroups').addEventListener('click',open);$('#closeGroups').addEventListener('click',close);
  $('#createGroup').addEventListener('click',async()=>{try{if(groups.length>=MAX_GROUPS)throw new Error(`You can be in up to ${MAX_GROUPS} groups. Leave one first.`);const data=await api('/api/groups/create',{name:playerName(),groupName:`${$('#groupAdj').value} ${$('#groupNoun').value}`});setCode(data.code,data.name);showSetup(false);await refresh();status.textContent=`Group made! Share the ID ${data.code} with family and friends.`;}catch(e){status.textContent=e.message;}});
  $('#joinGroup').addEventListener('click',async()=>{try{if(groups.length>=MAX_GROUPS)throw new Error(`You can be in up to ${MAX_GROUPS} groups. Leave one first.`);const data=await api('/api/groups/join',{name:playerName(),code:$('#groupCode').value});setCode(data.code,data.name);$('#groupCode').value='';showSetup(false);await refresh();status.textContent=`You joined ${data.name}!`;}catch(e){status.textContent=e.message;}});
  $('#groupCode').addEventListener('keydown',e=>{if(e.key==='Enter')$('#joinGroup').click();});
  $('#refreshGroup').addEventListener('click',refresh);
  $('#copyGroup').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(code);status.textContent='Group ID copied.';}catch{status.textContent='Select the group ID above and copy it.';}});
  // Share invite: the phone's own share sheet (messages, mail...), when the browser has one. Group ID only, no personal data.
  const shareBtn=$('#shareGroup');if(navigator.share)shareBtn.classList.remove('hidden');
  shareBtn.addEventListener('click',async()=>{const name=$('#groupTitle').textContent||'my group',web=!window.RUSHBORN_APP;
    try{await navigator.share({title:'Rushling Run group',text:'Join '+name+' in Rushling Run: Sand to Sky! Open the game, tap Groups, and join with the group ID '+code+'.',...(web?{url:location.origin+location.pathname}:{})});}catch(e){if(e.name!=='AbortError')status.textContent='Sharing is unavailable here. Copy the group ID instead.';}});
  $('#leaveGroup').addEventListener('click',async()=>{try{await api('/api/groups/leave',{code});dropGroup(code);board.classList.add('hidden');showSetup(!code);await refresh();status.textContent='You left the group, and your scores there were removed.';}catch(e){status.textContent=e.message;}});
  // game.js calls this at the end of every run, so the group sees how far you got even when you did not finish.
  $('#groupPick').addEventListener('change',e=>{code=e.target.value;save();status.textContent='Loading your group…';refresh();});
  $('#addGroup').addEventListener('click',()=>showSetup(setup.classList.contains('hidden')));
  window.groupProgress={async report(run){if(!groups.length||(window.RUSHBORN_APP&&!API))return;await Promise.all(groups.map(g=>api('/api/groups/progress',{code:g.code,name:playerName(),...run}).catch(()=>{})));}};
})();
