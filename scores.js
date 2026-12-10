(() => {
  const $=s=>document.querySelector(s), list=$('#leaderboard'), status=$('#leaderStatus'),name=$('#playerName');
  // Kid-safe nicknames: picked from these lists, or typed and checked by ownName below. The server (worker/groups.js) keeps the same lists and rules: keep both in sync.
  const words={adj:['Swift','Brave','Clever','Lucky','Sunny','Mighty','Happy','Zippy','Bouncy','Cosmic','Jolly','Speedy','Gentle','Bright','Fuzzy','Daring'],noun:['Comet','Fox','Panda','Otter','Rocket','Falcon','Koala','Dolphin','Tiger','Pebble','Maple','Meteor','Penguin','Badger','Lynx','Rushling'],group:['Crew','Squad','Team','Club','Pack','Racers','Runners','Explorers','Rangers','Stars','Riders','Rockets']};
  // Typed nicknames (kids' safety): 2-20 letters, digits, spaces, - _ ', at most 3 digits (no phone numbers), no @ or dots
  // (no emails or links), and no rude words, even with numbers swapped for letters. worker/groups.js has the same rules: keep in sync.
  const NAME_BLOCK_PARTS=['fuck','fuk','shit','bitch','cunt','pussy','penis','vagina','porn','nude','naked','boob','titt','nazi','hitler','slut','whore','fag','nigg','retard','bastard','sex','horny','suicide','admin','moderator','official'];
  const NAME_BLOCK_WORDS=['ass','arse','tit','tits','hoe','cum','die','kill','killer','rape','anal','anus','dick','dik','cock','weed','drug','drugs','kkk','wtf','stfu','mod'];
  function ownName(value){
    if(typeof value!=='string')return'';
    const v=value.trim().replace(/\s+/g,' ');
    if(v.length<2||v.length>20||!/^[A-Za-z0-9 _'-]+$/.test(v)||!/[A-Za-z]/.test(v)||(v.match(/[0-9]/g)||[]).length>3)return'';
    const plain=v.toLowerCase().replace(/[013457]/g,d=>({0:'o',1:'i',3:'e',4:'a',5:'s',7:'t'})[d]);
    const joined=plain.replace(/[^a-z]/g,''),parts=plain.split(/[^a-z]+/).filter(Boolean);
    return NAME_BLOCK_PARTS.some(p=>joined.includes(p))||NAME_BLOCK_WORDS.some(w=>parts.includes(w))?'':v;
  }
  const pickAny=a=>a[Math.floor(Math.random()*a.length)];
  const fill=(sel,items)=>{sel.replaceChildren(...items.map(v=>{const o=document.createElement('option');o.value=o.textContent=String(v);return o;}));};
  const adj=$('#nickAdj'),noun=$('#nickNoun'),num=$('#nickNum');
  fill(adj,words.adj);fill(noun,words.noun);fill(num,Array.from({length:99},(_,i)=>i+1));
  const parse=v=>{const m=typeof v==='string'&&v.match(/^([A-Za-z]+) ([A-Za-z]+) ([1-9][0-9]?)$/);return m&&words.adj.includes(m[1])&&words.noun.includes(m[2])?m.slice(1):null;};
  const own=$('#nickOwn'),note=$('#nickNote'),noteText=note.textContent;
  const save=()=>{try{localStorage.setItem('rushborn-name',name.value);}catch{}};
  const picked=()=>`${adj.value} ${noun.value} ${num.value}`;
  function setNick(parts,store){[adj.value,noun.value,num.value]=parts;own.value='';own.classList.remove('ok','bad');note.textContent=noteText;name.value=picked();if(store)save();}
  // A typed nickname wins while it passes the filter; otherwise the picked one is used.
  function typed(){
    const raw=own.value.trim();own.classList.remove('ok','bad');
    if(!raw){name.value=picked();note.textContent=noteText;save();return;}
    const ok=ownName(raw);
    if(ok){name.value=ok;own.classList.add('ok');note.textContent=`You are ${ok}. Never use your real name, school or address.`;save();}
    else{name.value=picked();own.classList.add('bad');note.textContent=`That nickname can't be used, so you are ${name.value} for now. Use 2–20 letters, up to 3 numbers, and kind words only.`;}
  }
  let saved=null,savedRaw=null;try{savedRaw=localStorage.getItem('rushborn-name');saved=parse(savedRaw);}catch{}
  setNick(saved||[pickAny(words.adj),pickAny(words.noun),String(1+Math.floor(Math.random()*99))],!saved&&!ownName(savedRaw));
  if(!saved&&ownName(savedRaw)){own.value=ownName(savedRaw);typed();}
  for(const sel of[adj,noun,num])sel.addEventListener('change',()=>setNick([adj.value,noun.value,num.value],true));
  $('#nickShuffle').addEventListener('click',()=>setNick([pickAny(words.adj),pickAny(words.noun),String(1+Math.floor(Math.random()*99))],true));
  own.addEventListener('input',typed);
  window.rushWords=words;

  const releaseDate=seconds=>new Intl.DateTimeFormat(undefined,{timeZone:'America/Phoenix',dateStyle:'medium'}).format(new Date(seconds*1000));
  function render(data){list.replaceChildren();for(const [i,run] of (data.runs||[]).slice(0,3).entries()){const li=document.createElement('li'),who=document.createElement('span'),points=document.createElement('b');who.textContent=`${i+1}. ${run.name}`;points.textContent=Number(run.score).toLocaleString();li.append(who,points);list.append(li);}const level=$('#levelTwo');level.classList.toggle('hidden',!data.unlocked);if(data.unlocked){status.textContent='The next challenge is unlocked!';}else if(data.unlockAt){status.textContent=`Record held for seven days. Next challenge opens ${releaseDate(data.unlockAt)} (Phoenix time).`;}else if(data.qualifiesAt){const hours=Math.max(0,Math.ceil((data.qualifiesAt-data.now)/3600));status.textContent=`Top record: ${Number(data.record.score).toLocaleString()} · ${hours}h until it has held for seven days.`;}else{status.textContent='Be the first to set a test record.';}}
  // The iPhone app (window.RUSHBORN_APP, set by build-app.cjs) has no server: scores stay on the device.
  const inApp=!!window.RUSHBORN_APP;
  async function refresh(){if(inApp)return;try{const response=await fetch('/api/leaderboard',{cache:'no-store'});if(!response.ok)throw new Error();render(await response.json());}catch{status.textContent='Shared leaderboard unavailable. Your personal best stays on this device.';}}
  async function submit(run){const result=$('#resultText');if(inApp){result.textContent='You finished all four worlds! Your best score is saved on this device.';return;}try{const response=await fetch('/api/leaderboard',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...run,name:name.value})});const data=await response.json();if(!response.ok)throw new Error(response.status===401?'A grown-up needs to sign in before your next run to save a shared score. Your personal best is on this device.':data.error);render(data);result.textContent='Score saved to the shared leaderboard.';}catch(e){result.textContent=e.message?.includes('sign in')?e.message:'Could not save to the shared leaderboard. Your personal best is saved on this device.';}}
  window.scoreboard={refresh,submit};refresh();
})();
