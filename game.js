(() => {
  'use strict';
  const $=s=>document.querySelector(s), canvas=$('#game');let ctx=canvas.getContext('2d'); // let: the start-screen scene borrows it to draw creatures on #hero
  const ui={opening:$('#opening'),paused:$('#paused'),result:$('#result'),distance:$('#distance'),growth:$('#growth'),place:$('#place'),fill:$('#fill'),status:$('#status'),health:$('#healthText'),healthFill:$('#healthFill'),toast:$('#toast'),hint:$('#hint')};
  // Each world has its own creatures (dangers), a ground trap, something that falls from above (strike),
  // a trick pair (a real hazard and a harmless look-alike, the dud), a friendly creature, and a skin for the Rushling.
  const worlds=[
    {sky:'#f7c97e',ground:'#d49a61',far:'#e9b679',dark:'#a46648',dangers:['scorpion','snake','snake'],trap:'sandstorm',strike:null,trick:'coil',dud:'skin',friend:'camel',intro:'WORLD 1: DESERT DASH\nSNAKES, SCORPIONS, DUST STORMS',foods:['watermelon','cactus fruit'],skin:{body:'#e0a560',dark:'#9c6331',belly:'#f6d6a2',glow:'#ffcf6b',mark:'dots'}},
    {sky:'#a7dfb6',ground:'#508e5b',far:'#72b991',dark:'#28654a',dangers:['wolf','bear'],trap:'pit',strike:'tree',trick:'trap',dud:'rusty',friend:'deer',intro:'WORLD 2: FOREST FRENZY\nBEARS, ROCKSLIDES, FALLING TREES',foods:['berries','apple'],skin:{body:'#6fb46a',dark:'#2f6a3c',belly:'#c9eaa0',glow:'#c6ff7a',mark:'moss'}},
    {sky:'#b6c8ea',ground:'#535b70',far:'#8e9fb9',dark:'#4c5b76',dangers:['car','car','bus'],trap:'manhole',strike:'beam',trick:'bomb',dud:'fakebomb',friend:'dog',intro:'WORLD 3: CITY CHAOS\nTRAFFIC, STEEP HILLS, FALLING STEEL',foods:['sandwich','orange'],skin:{body:'#9fb2c6',dark:'#4f6278',belly:'#dfe8f1',glow:'#5fd8ff',mark:'plates'}},
    {sky:'#121839',ground:'#5a6cab',far:'#e3f3ff',dark:'#617eae',dangers:['storm','meteor'],trap:'gust',strike:'lightning',trick:'junk',dud:'deadsat',friend:'station',intro:'WORLD 4: SKY STORM\nLIGHTNING, METEORS, ZERO GRAVITY',foods:['starfruit','water drop'],skin:{body:'#7b6be0',dark:'#3b2f8f',belly:'#c9c2ff',glow:'#fff3a8',mark:'stars'}}
  ];
  const dudMsg={skin:'JUST A SHED SKIN · SAFE',rusty:'RUSTY OLD TRAP · SAFE',fakebomb:'A DUD · FAKE BOMB!',deadsat:'DEAD SATELLITE · SAFE'};
  const friendMsg={camel:'CAMEL SHARED WATER · SHIELD',deer:'DEER BLESSING · SHIELD',dog:'GOOD DOG! · FOOD MAGNET',station:'SPACE STATION · SHIELD + MAGNET'};
  // Falling dangers: seconds until the first one in each world, and the base gap between them. The desert gets dust storms instead.
  // Each world lasts WORLD_TIME seconds and gets harder every LEVEL_TIME seconds: 8 steps per world, 32 in the whole run.
  // The server checks run length (worker/service.js, worker/groups.js): keep 4 worlds x 40 s = 160 s in sync there.
  const WORLD_TIME=40,LEVEL_TIME=5,LEVELS=WORLD_TIME/LEVEL_TIME;
  const boltStart=[0,5,4,2.5],boltGap=[0,7,6,3.8],strikeSize={tree:.07,beam:.055,lightning:.06},strikeWarn={tree:1.3,beam:1.1,lightning:1.15};
  const MAX_LIVES=1; // one life: the first hit without a shield ends the run
  // One big world event per world, about every 14-20 s, for EVENT_TIME seconds, announced 1.5 s ahead:
  // Desert dust storm (hides the ground, pushes you back), Forest rockslide (boulders roll down the mountain),
  // City steep hills (the street tilts: uphill pushes you back, downhill rushes you forward and traffic comes faster),
  // Sky zero gravity (you float and drift, and a dash carries you further).
  const EVENTS=['dust','rocks','hill','zerog'],EVENT_TIME=5;
  const EVENT_WARN={dust:'⚠ DUST STORM COMING',rocks:'⚠ ROCKSLIDE AHEAD',hill:'⚠ STEEP HILL AHEAD',zerog:'⚠ GRAVITY FAILING'};
  const EVENT_START={dust:'DUST STORM! KEEP YOUR FOOTING',rocks:'ROCKSLIDE! DODGE THE BOULDERS',zerog:'ZERO GRAVITY! FLOAT AND STEER'};
  const carColors=['#c0392b','#2e6fb7','#dfe3e6','#f2b134','#3d7d4f'];
  const hitLabel={scorpion:'SCORPION STING',snake:'SNAKE BITE',wolf:'WOLF BITE',bear:'BEAR ATTACK',car:'HIT BY A CAR',bus:'HIT BY A BUS',storm:'CAUGHT IN THE STORM',meteor:'HIT BY A METEOR',bomb:'BOOM!',sandstorm:'SANDSTORM',gust:'BLOWN AWAY',pit:'FELL INTO A RAVINE',manhole:'FELL DOWN A MANHOLE',coil:'RATTLESNAKE BITE',trap:'BEAR TRAP!',junk:'HIT BY SPACE JUNK',fake:'SPOILED FOOD',tree:'FALLING TREE',boulder:'HIT BY A BOULDER',beam:'FALLING STEEL BEAM',lightning:'LIGHTNING STRIKE'};
  const game={state:'menu',challenge:1,world:0,worldTime:0,total:0,distance:0,food:0,hits:0,lives:MAX_LIVES,health:100,invulnerable:0,slow:0,spawn:1,bolt:boltStart[0],dust:10,dustLeft:0,dashT:0,dashCd:0,shield:0,magnet:0,worldX:0,last:0,flash:0,shake:0,strike:0,toastTime:0};
  const player={x:.27,y:.56,r:1,dx:0,dy:0,step:0};
  const keys={left:false,right:false,up:false,down:false},stick={x:0,y:0},steer={x:0,y:0}; // stick: the touch thumb stick, any angle, length 0..1; steer: the same, smoothed
  let W=0,H=0,dpr=1,objects=[],fx=[],rivals=[],touchStart=null,raf=0,seed=1;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  // Size unit for creatures, hazards and food. Landscape: the screen height, as always. Portrait phones: about 30% bigger
  // than the narrow side, so things are easy to see and tap on an iPhone. Collisions use the same unit, so they stay fair.
  const U=()=>W>=H?H:Math.min(W*1.35,H*.6);
  function fit(){W=innerWidth;H=innerHeight;dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);}
  function reset(){seed=324508639;steer.x=steer.y=0;Object.assign(game,{state:'running',world:0,worldTime:0,total:0,distance:0,food:0,hits:0,lives:MAX_LIVES,health:100,invulnerable:0,slow:0,spawn:1.2,bolt:boltStart[0],dust:10,dustLeft:0,warned:false,hillDir:1,rockT:0,dashT:0,dashCd:0,shield:0,magnet:0,friendAt:18,level:0,worldX:0,flash:0,shake:0,strike:0,toastTime:0});Object.assign(player,{x:.27,y:.56,r:1,dx:0,dy:0,step:0});clearKeys();objects=[];fx=[];rivals=[];ui.opening.classList.add('hidden');ui.result.classList.add('hidden');ui.paused.classList.add('hidden');ui.toast.classList.add('hidden');ui.hint.classList.remove('hidden');game.last=performance.now();updateUI();showToast(worlds[0].intro);window.runRecording?.start();cancelAnimationFrame(raf);raf=requestAnimationFrame(loop);}
  function clearKeys(){Object.keys(keys).forEach(k=>keys[k]=false);stick.x=stick.y=0;}
  function showToast(text){ui.toast.textContent=text;ui.toast.classList.remove('hidden');game.toastTime=2.5;}
  function pause(){if(game.state!=='running')return;game.state='paused';clearKeys();ui.paused.classList.remove('hidden');}
  function resume(){if(game.state!=='paused')return;game.state='running';ui.paused.classList.add('hidden');game.last=performance.now();raf=requestAnimationFrame(loop);}
  const scoreFor=(complete)=>Math.max(0,Math.floor(game.distance)*10+game.food*100-game.hits*75+(complete?1000:0));
  function end(reason){if(game.state!=='running'&&game.state!=='paused')return;game.state='ended';window.runRecording?.stop();clearKeys();cancelAnimationFrame(raf);ui.paused.classList.add('hidden');const complete=reason==='finish',score=scoreFor(complete),best=(()=>{try{const b=Math.max(score,Number(localStorage.getItem('rushborn-best')||0));localStorage.setItem('rushborn-best',String(b));return b;}catch{return score;}})();$('#resultTag').textContent=complete?'JOURNEY COMPLETE':reason==='hit'?'GAME OVER':'RUN ENDED';$('#resultTitle').textContent=complete?'You made it!':reason==='hit'?'Caught by a trap!':'Nice run.';$('#resultScore').textContent=score.toLocaleString();$('#resultBest').textContent=`PERSONAL BEST ${best.toLocaleString()}`;$('#resultText').textContent=complete?'Saving your score…':inApp?(reason==='hit'?'One hit ends the run. Rest up, then try to reach all four worlds!':'Nice run! Try to reach all four worlds.'):reason==='hit'?'One hit ends the run. Finish all four scenes to post a score.':'Finish all four scenes to post a score.';$('#resultDistance').textContent=`${Math.floor(game.distance)} m`;$('#resultFood').textContent=game.food;$('#resultHits').textContent=game.hits;$('#resultTime').textContent=`${Math.floor(game.total/60)}:${String(Math.floor(game.total%60)).padStart(2,'0')}`;$('#resultScenes').textContent=`${complete?4:game.world} / 4`;$('#resultBonus').textContent=complete?'1,000':'0';ui.result.classList.remove('hidden');if(game.challenge===1&&!testMode)window.groupProgress?.report({distance:Math.floor(game.distance),food:game.food,hits:game.hits,seconds:Math.floor(game.total),scenes:complete?4:game.world,finished:complete});if(complete&&testMode)$('#resultText').textContent='Test mode: unlimited lives, so this score is not posted.';else if(complete&&game.challenge===1)window.scoreboard?.submit({score,distance:Math.floor(game.distance),food:game.food,hits:game.hits,seconds:Math.floor(game.total)});else if(complete)$('#resultText').textContent='Challenge complete!';}
  function updateUI(){ui.distance.innerHTML=`${Math.floor(game.distance)} <i>m</i>`;ui.growth.textContent=game.food;ui.place.textContent=scoreFor(false).toLocaleString();ui.fill.style.width=`${game.worldTime/WORLD_TIME*100}%`;const lives=game.lives;ui.health.textContent=testMode?'∞ TEST':`${lives} / ${MAX_LIVES}`;ui.healthFill.style.width=`${lives/MAX_LIVES*100}%`;ui.healthFill.style.background=lives===1&&MAX_LIVES>1?'#ff7777':'#d2ff72';const buffs=[game.shield>0?`SHIELD ${Math.ceil(game.shield)}s`:'',game.magnet>0?`MAGNET ${Math.ceil(game.magnet)}s`:''].filter(Boolean).join(' · ');ui.status.textContent=!lives&&!testMode?'GAME OVER':buffs||(game.dashCd>0?'DASH CHARGING':'DASH READY');}

  // ---------- Spawning (seeded, so every run gets the same course) ----------
  function spawn(){
    const w=worlds[game.world],pick=()=>w.dangers[Math.floor(random()*w.dangers.length)];
    const difficulty=levelHard(),y=.24+random()*.54,roll=random();
    const kind=roll<.12?'fake':roll<.24?w.trap:roll<.30?'trick':roll<.37?'dud':roll<.41?'decoy':roll<.45?'friend':roll<.79?'danger':'food';
    const threat=['danger','trick','sandstorm','gust','pit','manhole'].includes(kind),pair=kind==='trick'||kind==='dud',floats=pair&&game.world>=2,still=kind==='pit'||kind==='manhole'||(pair&&!floats)||kind==='friend';
    const variant=kind==='trick'?w.trick:kind==='dud'?w.dud:kind==='friend'?w.friend:pick();
    objects.push({x:1.06,y,kind,variant,foodType:w.foods[Math.floor(random()*w.foods.length)],r:kind==='friend'?.032:(threat||pair)?(.028+random()*.009)*(kind==='danger'&&variant==='bus'?1.25:1):.022,phase:random()*6,moving:floats||(!still&&threat&&random()<.22),ambush:!still&&kind!=='trick'&&threat&&(game.world===1||random()<.55+difficulty*.2),triggered:false});
    if(kind==='danger'&&random()<.38+difficulty*.2){const secondY=clamp(y+(random()<.5?-1:1)*(.20+random()*.08),.22,.79),v2=pick();objects.push({x:1.24,y:secondY,kind:'danger',variant:v2,r:.027*(v2==='bus'?1.25:1),phase:random()*6,moving:false,ambush:game.world===1,triggered:false});}
    if(kind==='danger'&&random()<.5)objects.push({x:1.33,y:clamp(y+(random()<.5?-.17:.17),.22,.79),kind:'food',foodType:worlds[game.world].foods[Math.floor(random()*worlds[game.world].foods.length)],r:.022,phase:0,moving:false});
  }
  // A warning ring appears on the ground; after `warn` seconds something lands there (lightning, a tree or a steel beam).
  // Some lightning (30%) and trees (25%) are fakes that never land. Steel beams always fall.
  function spawnBolt(){const style=worlds[game.world].strike;objects.push({kind:'lightning',style,x:.62+random()*.3,y:.26+random()*.52,r:strikeSize[style],phase:0,t:0,warn:strikeWarn[style],fake:style!=='beam'&&random()<(style==='tree'?.25:.3),struck:false});}

  // ---------- Damage and effects ----------
  // ---------- Sound: small synthesized effects, no audio files ----------
  const sfx=(()=>{
    let ac=null,on=true;try{on=localStorage.getItem('rushborn-sound')!=='off';}catch{}
    // iPhone Safari mutes Web Audio while the ring/silent switch is on, unless the page asks for the "playback" audio
    // session (Safari 16.4+). The SFX button still turns everything off. The first tap also plays one silent sample,
    // which unlocks audio on older iPhones; "interrupted" (after a call or switching apps) is resumed like "suspended".
    const audio=()=>{if(!ac){try{if(navigator.audioSession)navigator.audioSession.type='playback';}catch{}try{ac=new(window.AudioContext||window.webkitAudioContext)();const s=ac.createBufferSource();s.buffer=ac.createBuffer(1,1,22050);s.connect(ac.destination);s.start(0);}catch{return null;}}if(ac.state!=='running')ac.resume().catch(()=>{});return ac;};
    function tone(f,d,type,v,f2,delay=0){const a=on&&audio();if(!a)return;const o=a.createOscillator(),g=a.createGain(),t=a.currentTime+delay;o.type=type||'sine';o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);g.gain.setValueAtTime(v||.1,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(a.destination);o.start(t);o.stop(t+d+.03);}
    function noise(d,v,lp){const a=on&&audio();if(!a)return;const b=a.createBuffer(1,Math.floor(a.sampleRate*d),a.sampleRate),c=b.getChannelData(0);for(let i=0;i<c.length;i++)c[i]=(Math.random()*2-1)*(1-i/c.length)**2;const s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();f.type='lowpass';f.frequency.value=lp;g.gain.value=v;s.buffer=b;s.connect(f);f.connect(g);g.connect(a.destination);s.start();}
    const sounds={food:()=>tone(880,.09,'triangle',.09,1320),life:()=>{tone(660,.1,'triangle',.1);tone(990,.16,'triangle',.1,0,.09);},hit:()=>{noise(.22,.35,600);tone(160,.2,'sawtooth',.06,60);},boom:()=>{noise(.7,.55,900);tone(90,.5,'sine',.15,40);},thunder:()=>noise(1,.5,420),crash:()=>{noise(.45,.45,300);tone(70,.35,'sine',.12,40);},dash:()=>tone(260,.2,'sine',.09,900),shield:()=>{tone(700,.25,'sine',.08,1050);tone(1050,.3,'sine',.06,1400,.06);},dud:()=>tone(220,.16,'square',.04,130),friend:()=>{tone(523,.12,'triangle',.09);tone(659,.12,'triangle',.09,0,.1);tone(784,.2,'triangle',.09,0,.2);},near:()=>tone(1400,.06,'sine',.035,1900),world:()=>{[392,523,659,784].forEach((f,i)=>tone(f,.18,'triangle',.07,0,i*.11));},warn:()=>{tone(988,.12,'square',.035);tone(988,.12,'square',.035,0,.2);},rumble:()=>{noise(1.4,.4,180);tone(55,1.2,'sine',.12,38);},whoosh:()=>{tone(300,.6,'sine',.06,1200);tone(450,.7,'sine',.04,1500,.1);}};
    // ---------- Music: an original piano piece, played live by Web Audio (no audio files, works offline) ----------
    // A left-hand piano pattern over four chords (i, VI, III, VII in a minor key) that rises with the run:
    // - the tempo goes from 84 to 116 beats a minute as levelHard() goes from 0 to 1;
    // - each world starts quiet and builds up big (energyOf): the piano rolls faster, a melody, strings and a steady beat
    //   (kick, then shaker) join, and the volume swells;
    // - each new world moves the key up (E, F#, G, A minor), so the piece keeps climbing from sand to sky;
    // - from world 3 on, every other phrase plays the melody "mirrored": each step up becomes a step down.
    const music=(()=>{
      const MUSIC_VOL=.3,SCALE=[0,2,3,5,7,8,10],CHORDS=[0,5,2,6],KEYS=[0,2,3,5];
      const MELODY=[4,2,0,2,4,6,5,4, 7,6,4,5,6,4,2,1],LEFT=[0,4,7,9,10,9,7,4],ROLL=[2,6,8,11,11,8,6,2],SPARK=[0,2,4,7,9,7,4,2];
      let bus=null,filt=null,wetG=null,timer=0,getState=null,next=0,step=0,eNow=0,lastT=0,curKey=40;
      const midi=(deg,base)=>base+SCALE[((deg%7)+7)%7]+12*Math.floor(deg/7);
      const hz=m=>440*2**((m-69)/12);
      function makeBus(a){const g=a.createGain(),d=a.createDelay(1),fb=a.createGain(),wet=a.createGain(),lp=a.createBiquadFilter();
        g.gain.value=MUSIC_VOL;lp.type='lowpass';lp.frequency.value=3800;d.delayTime.value=.33;fb.gain.value=.28;wet.gain.value=.2;
        g.connect(lp);lp.connect(a.destination);lp.connect(d);d.connect(fb);fb.connect(d);d.connect(wet);wet.connect(a.destination);filt=lp;wetG=wet;return g;}
      function piano(a,m,t,len,v){const f=hz(m);for(const[mul,type,amt]of[[1,'triangle',1],[2,'sine',.25],[3,'sine',.08]]){const o=a.createOscillator(),g=a.createGain();o.type=type;o.frequency.value=f*mul;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v*amt,t+.006);g.gain.exponentialRampToValueAtTime(.0008,t+len);o.connect(g);g.connect(bus);o.start(t);o.stop(t+len+.05);}}
      function marimba(a,m,t,v){const o=a.createOscillator(),g=a.createGain();o.frequency.value=hz(m);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+.35);o.connect(g);g.connect(bus);o.start(t);o.stop(t+.4);}
      function bell(a,m,t,v){for(const[mul,amt]of[[1,1],[2.76,.35]]){const o=a.createOscillator(),g=a.createGain();o.frequency.value=hz(m)*mul;g.gain.setValueAtTime(v*amt,t);g.gain.exponentialRampToValueAtTime(.0008,t+2.2);o.connect(g);g.connect(bus);o.start(t);o.stop(t+2.3);}}
      function clap(a,t,v){shaker(a,t,0);const s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();s.buffer=noiseBuf;f.type='bandpass';f.frequency.value=1600;f.Q.value=.8;g.gain.value=v;s.connect(f);f.connect(g);g.connect(bus);s.start(t);}
      function kick(a,t,v,tom){const o=a.createOscillator(),g=a.createGain();o.frequency.setValueAtTime(tom?200:120,t);o.frequency.exponentialRampToValueAtTime(tom?90:42,t+.16);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+.3);o.connect(g);g.connect(bus);o.start(t);o.stop(t+.32);}
      let noiseBuf=null;
      function shaker(a,t,v){if(!noiseBuf){noiseBuf=a.createBuffer(1,Math.floor(a.sampleRate*.08),a.sampleRate);const c=noiseBuf.getChannelData(0);for(let i=0;i<c.length;i++)c[i]=(Math.random()*2-1)*(1-i/c.length)**3;}
        const s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();s.buffer=noiseBuf;f.type='highpass';f.frequency.value=5500;g.gain.value=v;s.connect(f);f.connect(g);g.connect(bus);s.start(t);}
      const strings=(a,ms,t,len,v)=>pad(a,ms,t,len,v);
      function pad(a,ms,t,len,v){const lp=a.createBiquadFilter(),g=a.createGain();lp.type='lowpass';lp.frequency.value=1100;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+len*.4);g.gain.linearRampToValueAtTime(0,t+len);lp.connect(g);g.connect(bus);
        for(const m of ms)for(const det of[-6,6]){const o=a.createOscillator();o.type='sawtooth';o.frequency.value=hz(m);o.detune.value=det;o.connect(lp);o.start(t);o.stop(t+len+.05);}}
      // "Starts quiet and builds up big": energy (0..1) climbs through each 40 s world and drops back to quiet when a new
      // world begins, and every world starts and peaks a little bigger than the last, so the last world ends at full power.
      // Volume and layers follow energy; the tempo follows the game speed (levelHard), so it never jumps backwards.
      // A new world never cuts the music: energy only sinks slowly (eNow falls at most .05 a second, so the layers fade out
      // over several seconds instead of stopping), and the key moves up only at the start of a bar.
      const energyOf=s=>{const build=Math.max(0,Math.min(1,s.build||0)),w=Math.max(0,Math.min(3,s.world|0));return Math.min(1,.16+w*.17+build*.44);};
      function schedule(a,t,s,e){ // one 16th-note step
        const hard=Math.max(0,Math.min(1,s.hard||0)),w=Math.max(0,Math.min(3,s.world|0));
        const bar=Math.floor(step/16)%4,pos=step%16,chord=CHORDS[bar],beat=60/(84+32*hard);
        if(pos===0)curKey=40+KEYS[w];const key=curKey;
        // 1. Rolling piano: slow notes when quiet, an 8th-note pattern, then fast rolling 16ths (odd steps fill in between).
        if(e<.12?pos%4===0:pos%2===0)piano(a,midi(chord+LEFT[pos>>1],key+12),t,1.6,.08+.08*e);
        else if(e>.33&&pos%2===1)piano(a,midi(chord+ROLL[pos>>1],key+12),t,.9,.04+.07*e);
        // 2. Melody (mirrored every other phrase from world 3), doubled an octave up at the peak.
        if(e>.2&&pos%8===0){const phrase=Math.floor(step/64)%2,i=(phrase*8+bar*2+pos/8)%16;let d=MELODY[i];if(w>=2&&phrase===1)d=8-d;piano(a,midi(d,key+24),t,2.4,.1+.1*e);if(e>.8)piano(a,midi(d,key+36),t,2,.08);
          if(e>.55)strings(a,[midi(d,key+24)],t,beat*2,.012+.03*e); // strings sing the melody along with the piano
          if(w===1&&e>.25)marimba(a,midi(d,key+36),t,.07+.06*e);} // Forest: a wooden marimba echoes the tune
        if(e>.45)piano(a,midi(chord+SPARK[pos%8],key+36),t,.5,.03+.05*e);
        // 3. Strings: a soft chord swell comes in early and grows; bass joins later.
        if(e>.28&&pos===0)strings(a,[midi(chord,key+12),midi(chord+2,key+12),midi(chord+4,key+12)],t,beat*4,.012+.04*e);
        if(e>.62&&pos===0)piano(a,midi(chord,key),t,beat*4,.1+.08*e);
        // 4. A steady beat: a soft kick on every beat, then a shaker on the off-beats, then heavy octaves at the finish.
        // Each world adds its own colour: Desert a hand drum and an early shaker, City hand claps, Sky shimmering bells.
        if(e>.38&&pos%4===0)kick(a,t,.18+.3*e,w===0);
        if(e>(w===0?.42:.6)&&pos%4===2)shaker(a,t,.05+.08*e);
        if(w===2&&e>.5&&pos%8===4)clap(a,t,.1+.12*e);
        if(w===3&&e>.3&&pos%4===0)bell(a,midi(chord+SPARK[(pos/4+bar)%8],key+48),t,.025+.03*e);
        if(e>.85&&pos%4===0)piano(a,midi(chord,key+12),t,.9,.1);
        step++;
        return beat/4;
      }
      // World events colour the sound: a dust storm muffles the music, zero gravity makes it echo.
      function tick(){const a=on&&audio();if(!a||!bus)return;const s=getState?.()||{},target=energyOf(s),now=a.currentTime,dt=Math.min(.25,Math.max(0,now-(lastT||now)));lastT=now;
        eNow=target>eNow?Math.min(target,eNow+dt*.3):Math.max(target,eNow-dt*.05);
        bus.gain.setTargetAtTime(MUSIC_VOL*(.35+.65*eNow),now,.4);const lv=s.evl||0;
        filt.frequency.setTargetAtTime(s.ev==='dust'?3800-2700*lv:3800,now,.3);wetG.gain.setTargetAtTime(.2+(s.ev==='zerog'?.3*lv:0),now,.3);
        if(next<now)next=now+.02; // the page was busy: carry on from now rather than rushing to catch up
        while(next<now+.18)next+=schedule(a,next,s,eNow);}
      return{
        play(state){getState=state;if(timer||!on)return;const a=audio();if(!a)return;if(!bus)bus=makeBus(a);bus.gain.cancelScheduledValues(a.currentTime);bus.gain.setValueAtTime(MUSIC_VOL,a.currentTime);const s=state()||{};eNow=energyOf(s);curKey=40+KEYS[Math.max(0,Math.min(3,s.world|0))];lastT=0;next=a.currentTime+.06;step=0;timer=setInterval(tick,40);tick();},
        stop(){if(!timer)return;clearInterval(timer);timer=0;if(ac&&bus){bus.gain.cancelScheduledValues(ac.currentTime);bus.gain.setValueAtTime(bus.gain.value,ac.currentTime);bus.gain.linearRampToValueAtTime(0,ac.currentTime+.25);}}
      };
    })();
    return{play(n){try{sounds[n]?.();}catch{}},toggle(){on=!on;try{localStorage.setItem('rushborn-sound',on?'on':'off');}catch{}if(on)audio();else music.stop();return on;},get on(){return on;},wake(){if(on)audio();},music};
  })();
  const soundBtn=$('#sound');function soundLabel(){if(!soundBtn)return;soundBtn.textContent=sfx.on?'SFX':'OFF';soundBtn.setAttribute('aria-pressed',String(sfx.on));soundBtn.setAttribute('aria-label',sfx.on?'Sound on':'Sound off');}
  soundBtn?.addEventListener('click',()=>{sfx.toggle();soundLabel();});soundLabel();

  // 0 at the start of the run, 1 in the last 5 s: one step up every LEVEL_TIME seconds. It keeps climbing across worlds
  // (a new world starts at the next level, never back at easy), and speed, spawns, double dangers, lunges and strikes all use it.
  function levelHard(){return Math.min(1,(game.world*LEVELS+Math.min(LEVELS-1,Math.floor(game.worldTime/LEVEL_TIME)))/(worlds.length*LEVELS-1));}
  // ---------- Dash, power-ups and friends ----------
  // Dash: a quick burst in the direction you are steering (forward if none). You pass through dangers while it lasts.
  function dash(){if(game.state!=='running'||game.dashCd>0)return;let px=(keys.right?1:0)-(keys.left?1:0),py=(keys.down?1:0)-(keys.up?1:0);if(stick.x||stick.y){px=stick.x;py=stick.y;}const len=Math.hypot(px,py)||1;game.dashT=.32;game.dashCd=2.6;player.dx=(px||(!py?1:0))/len*1.3;player.dy=py/len*1.3;sfx.play('dash');}
  function befriend(o){
    const v=o.variant;addFx('sparkle',o.x,o.y);sfx.play('friend');
    if(v==='camel'||v==='deer'||v==='station')game.shield=12; // friends never add lives: a run has MAX_LIVES (1) in all
    if(v==='dog'||v==='station')game.magnet=10;
    showToast(friendMsg[v]||'A FRIEND!');updateUI();
  }

  // Test builds set window.RUSHBORN_TEST: hits still count, but lives never run out and no score is posted.
  const testMode=!!window.RUSHBORN_TEST;
  // The iPhone app build (build-app.cjs) has no server: scores stay on the device.
  const inApp=!!window.RUSHBORN_APP;
  // Photosensitivity: lightning lights the screen only softly, and not at all (and the screen never shakes) when the
  // device asks for reduced motion.
  const reduceMotion=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function hurt(label){
    if(game.dashT>0){showToast('DASHED THROUGH!');sfx.play('near');return false;}
    if(game.invulnerable>0)return false;
    if(game.shield>0){game.shield=0;game.invulnerable=.8;sfx.play('shield');showToast('SHIELD BLOCKED IT!');return false;}
    sfx.play('hit');try{navigator.vibrate?.(140);}catch{}
    if(testMode){game.hits++;game.invulnerable=1;game.flash=.4;game.shake=Math.max(game.shake,.3);updateUI();showToast(`${label} · TEST MODE`);return false;}game.hits++;game.lives--;game.invulnerable=1;game.flash=.4;game.shake=Math.max(game.shake,.3);updateUI();if(game.lives<=0){end('hit');return true;}showToast(`${label} · ${game.lives} ${game.lives===1?'LIFE':'LIVES'} LEFT`);return false;}
  function addFx(type,x,y){const n=type==='boom'?20:type==='puff'?10:8,parts=[];for(let i=0;i<n;i++)parts.push({a:Math.random()*Math.PI*2,v:type==='boom'?60+Math.random()*130:type==='puff'?20+Math.random()*40:30+Math.random()*50,s:Math.random()});fx.push({type,x,y,t:0,life:type==='boom'?.8:.6,parts});}
  // How strong the world event is right now (0..1): it fades in and out over 0.8 s. game.dust counts down to the next event
  // and game.dustLeft is the time left in the current one (the names date from when only the desert had an event).
  const eventLevel=()=>game.dustLeft<=0?0:Math.min(1,(EVENT_TIME-game.dustLeft)/.8,game.dustLeft/.8);
  const eventNow=()=>game.dustLeft>0?EVENTS[game.world]:null;
  function boltHits(o){const u=U(),R=o.r*u,rx=R*(o.style==='tree'?1.25:1)+.02*u,ry=R*.42+.02*u,dx=o.x*W-player.x*W,dy=o.y*H-(player.y*H+20*player.r);return dx*dx/(rx*rx)+dy*dy/(ry*ry)<1;}
  function boltPath(o){const top=H*.09-o.y*H,n=11,main=[[(Math.random()-.5)*30,top]];for(let k=1;k<n;k++){const f=k/n;main.push([(Math.random()-.5)*26*(1-f*.6),top*(1-f)]);}main.push([0,0]);const branches=[];for(let b=0;b<2;b++){const start=main[3+Math.floor(Math.random()*5)],br=[start.slice()],dir=Math.random()<.5?-1:1;let cx=start[0],cy=start[1];for(let k=0;k<4;k++){cx+=dir*(8+Math.random()*12);cy+=-top/n*.8;br.push([cx,cy]);}branches.push(br);}return{main,branches};}
  function updateBolt(o,dt){o.t+=dt;if(o.struck||o.t<o.warn)return false;o.struck=true;const inside=boltHits(o);if(o.fake){if(inside)showToast(o.style==='tree'?'THE TREE HELD!':'FAKE LIGHTNING!');return false;}if(o.style==='lightning'){o.path=boltPath(o);game.strike=.25;sfx.play('thunder');}else{addFx('puff',o.x,o.y);sfx.play('crash');}game.shake=Math.max(game.shake,.25);return inside&&hurt(hitLabel[o.style]);}

  function update(dt){
    game.total+=dt;game.worldTime+=dt;game.worldX+=dt;game.invulnerable=Math.max(0,game.invulnerable-dt);game.slow=Math.max(0,game.slow-dt);game.flash=Math.max(0,game.flash-dt);game.shake=Math.max(0,game.shake-dt);game.strike=Math.max(0,game.strike-dt);game.dashT=Math.max(0,game.dashT-dt);game.dashCd=Math.max(0,game.dashCd-dt);game.shield=Math.max(0,game.shield-dt);game.magnet=Math.max(0,game.magnet-dt);game.health=Math.max(0,game.health-.12*dt);player.step+=dt*(game.slow>0?7:13);
    if(game.toastTime>0){game.toastTime-=dt;if(game.toastTime<=0)ui.toast.classList.add('hidden');}if(game.total>8)ui.hint.classList.add('hidden');
    if(game.worldTime>=WORLD_TIME){game.worldTime-=WORLD_TIME;game.level=0;if(game.world===worlds.length-1){end('finish');return;}game.world++;seed=(324508639+Math.imul(game.world,2654435761))>>>0;objects=[];fx=[];game.spawn=.8;game.bolt=boltStart[game.world];game.dustLeft=0;game.dust=8;game.warned=false;game.friendAt=18;showToast(worlds[game.world].intro);sfx.play('world');for(let k=0;k<3;k++)addFx('sparkle',player.x+(k-1)*.05,player.y-.04*k);}
    let px=(keys.right?1:0)-(keys.left?1:0),py=(keys.down?1:0)-(keys.up?1:0),vx=px*.42,vy=py*.58;
    // Touch stick: eased in over about 0.1 s (no jerky starts) and measured in on-screen distance, so on a tall phone up/down
    // is no longer much faster than left/right (about 270 vs 225 px/s on a 375x812 phone; up/down stays a little ahead of
    // creatures that chase you). The Stick speed setting scales it (gentle/normal/quick).
    const ease=1-Math.exp(-dt/.08);steer.x+=(stick.x-steer.x)*ease;steer.y+=(stick.y-steer.y)*ease;
    if(Math.abs(steer.x)+Math.abs(steer.y)>.002){const u=U()*.56,m=stickSpeed();px=steer.x;py=steer.y;vx=px*Math.min(.6,u/W)*m;vy=py*Math.min(.58,u/H)*m;}
    // Zero gravity: steering pushes you along instead of moving you directly, you drift upward, and you keep gliding.
    const zg=eventNow()==='zerog'?eventLevel():0;if(zg){player.dx+=px*dt*.8*zg;player.dy+=(py*.8-.12)*dt*zg;}
    player.x=clamp(player.x+vx*dt*(1-.5*zg)+player.dx*dt,.10,.83);player.y=clamp(player.y+vy*dt*(1-.5*zg)+player.dy*dt,.21,.83);const damp=Math.exp(-dt*(9-6.5*zg));player.dx*=damp;player.dy*=damp;
    const lvl=Math.min(LEVELS-1,Math.floor(game.worldTime/LEVEL_TIME));if(lvl>game.level){game.level=lvl;showToast(`LEVEL ${game.world*LEVELS+lvl+1} · FASTER!`);sfx.play('near');}
    const hill=eventNow()==='hill'?eventLevel()*game.hillDir:0; // downhill (+): traffic rushes at you; uphill (-): a little slower
    const speed=(.20+levelHard()*.14+(game.challenge===2?.06:0))*(game.slow>0?.72:1)*(1+(hill>0?.3:.12)*hill);game.distance+=(game.slow>0?2.8:5.2)*dt;
    rivals.forEach((r,i)=>{r.d+=(4.6+i*.3+Math.sin(game.total*.4+i)*.25)*dt;});
    game.spawn-=dt;if(game.spawn<=0){spawn();game.spawn+=(game.challenge===2?.80:.95)-levelHard()*(game.challenge===2?.50:.55)+random()*.18;}
    // Every world sends at least one friend, about 18 s in.
    if(game.friendAt>0&&game.worldTime>=game.friendAt){game.friendAt=0;objects.push({kind:'friend',variant:worlds[game.world].friend,x:1.06,y:.3+random()*.45,r:.032,phase:random()*6,moving:false,ambush:false,triggered:false});}
    if(worlds[game.world].strike){game.bolt-=dt;if(game.bolt<=0){spawnBolt();game.bolt+=boltGap[game.world]*(1-.4*levelHard())+random()*3*(1-.5*levelHard());}}
    // World events (see EVENTS).
    const ev=EVENTS[game.world];
    if(game.dustLeft>0){
      game.dustLeft=Math.max(0,game.dustLeft-dt);const lv=eventLevel();
      if(ev==='dust')player.x=clamp(player.x-.07*dt*lv,.10,.83);
      else if(ev==='hill')player.x=clamp(player.x+game.hillDir*.08*dt*lv,.10,.83);
      else if(ev==='rocks'){game.rockT-=dt;if(game.rockT<=0&&game.dustLeft>.8){game.rockT=.6-.2*levelHard()+random()*.3;objects.push({kind:'boulder',x:.4+random()*.6,y:.12,vy:.2+random()*.1,r:.026+random()*.012,phase:random()*6,moving:false,ambush:false});}}
    }else{
      game.dust-=dt;
      if(!game.warned&&game.dust<=1.5){game.warned=true;showToast(EVENT_WARN[ev]);sfx.play('warn');}
      if(game.dust<=0){game.dustLeft=EVENT_TIME;game.dust=14+random()*6;game.warned=false;game.rockT=.4;
        if(ev==='hill')game.hillDir=game.hillDir<0?1:-1;
        if(ev==='rocks'){sfx.play('rumble');game.shake=Math.max(game.shake,.45);}else if(ev==='zerog')sfx.play('whoosh');
        showToast(ev==='hill'?(game.hillDir<0?'STEEP HILL! PUSH UP!':'DOWNHILL! HOLD ON!'):EVENT_START[ev]);}
    }
    const unit=U();
    for(let i=objects.length-1;i>=0;i--){
      const o=objects[i];o.x-=speed*dt;
      if(o.kind==='boulder'){o.y+=o.vy*dt;if(o.y>.9){objects.splice(i,1);continue;}}
      if(o.kind==='lightning'){if(updateBolt(o,dt))return;if(o.t>o.warn+1.1||o.x<-.15)objects.splice(i,1);continue;}
      const near=Math.abs(o.x-player.x)<.25&&Math.abs(o.y-player.y)<.18;
      if(o.kind==='decoy'&&near){objects.splice(i,1);addFx('puff',o.x,o.y);showToast('A DECOY!');continue;}
      if(o.ambush&&near)o.triggered=true;if(o.triggered)o.y=clamp(o.y+Math.sign(player.y-o.y)*dt*.30,.21,.83);else if(o.moving)o.y=clamp(o.y+Math.sin(game.total*3+o.phase)*dt*.095,.21,.83);
      if(o.kind==='food'&&game.magnet>0&&Math.abs(o.x-player.x)<.35&&Math.abs(o.y-player.y)<.35){o.x+=(player.x-o.x)*Math.min(1,dt*4);o.y+=(player.y-o.y)*Math.min(1,dt*4);}
      if(o.x<-.1){objects.splice(i,1);continue;}
      const dx=(o.x-player.x)*W,dy=(o.y-player.y)*H,radius=(o.r+.033*player.r)*unit,harm=!['food','fake','dud','friend','decoy'].includes(o.kind);
      if(dx*dx+dy*dy>=radius*radius){
        // Close call: a danger slipped past just behind the runner.
        if(harm&&!o.passed&&o.x<player.x-.02){o.passed=true;if(dx*dx+dy*dy<radius*radius*2.6&&game.toastTime<.8&&game.dashT<=0){showToast('CLOSE CALL!');sfx.play('near');}}
        continue;
      }
      objects.splice(i,1);
      if(o.kind==='food'){game.food++;addFx('sparkle',o.x,o.y);sfx.play('food');showToast(`${(o.foodType||'food').toUpperCase()} COLLECTED!`);}
      else if(o.kind==='dud'){addFx('puff',o.x,o.y);sfx.play('dud');showToast(dudMsg[o.variant]||'A FAKE!');}
      else if(o.kind==='friend')befriend(o);
      else{if(o.kind==='trick'&&(o.variant==='bomb'||o.variant==='junk')){addFx('boom',o.x,o.y);sfx.play('boom');}const label=hitLabel[o.kind==='danger'||o.kind==='trick'?o.variant:o.kind]||'OUCH';if(hurt(label))return;}
    }
    for(let i=fx.length-1;i>=0;i--){const f=fx[i];f.t+=dt;f.x-=speed*dt;if(f.t>=f.life)fx.splice(i,1);}
    updateUI();
  }

  // ---------- Scenery ----------
  function backdrop(){
    const w=worlds[game.world],sky=ctx.createLinearGradient(0,0,0,H);sky.addColorStop(0,w.sky);sky.addColorStop(1,w.ground);ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
    const drift=(game.worldX*42)%(W*.36);
    if(game.world===0){
      ctx.fillStyle='#fff1be';ctx.beginPath();ctx.arc(W*.8,H*.13,U()*.065,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#e5ae70';for(let i=-2;i<6;i++){ctx.beginPath();ctx.ellipse(i*W*.36-drift*.35+W*.18,H*.33,W*.28,H*.18,0,Math.PI,0);ctx.fill();}
      ctx.fillStyle=w.ground;ctx.fillRect(0,H*.33,W,H*.67);
      for(let row=0;row<4;row++){ctx.fillStyle=row%2?'#dca46c':'#c98659';ctx.globalAlpha=.35;for(let i=-2;i<6;i++){ctx.beginPath();ctx.ellipse(i*W*.36-drift*(.5+row*.15)+W*.18,H*(.46+row*.15),W*.25,H*.075,-.05,Math.PI,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;}
      ctx.strokeStyle='#ab7350';ctx.globalAlpha=.35;ctx.lineWidth=2;for(let i=0;i<18;i++){const x=((i*97-game.worldX*55)%(W+100)+W+100)%(W+100)-50,y=H*(.38+(i*37%55)/100);ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+8,y-3,x+18,y);ctx.stroke();}ctx.globalAlpha=1;
    }else if(game.world===1){
      // Snowy mountains far behind the forest (the rockslides come from here).
      const mp=W*.84,mo=(game.worldX*7)%mp;
      for(let i=-1;i<4;i++)for(const[k,hx,ht,c]of[[0,0,.03,'#6f8f99'],[1,.42,.09,'#82a0a6']]){const x=i*mp-mo+hx*mp+W*.2,top=H*ht,half=W*.3,base=H*.33;
        ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(x-half,base);ctx.lineTo(x,top);ctx.lineTo(x+half,base);ctx.closePath();ctx.fill();
        const f=.3;ctx.fillStyle='#f2f7f7';ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x+half*f*.9,top+(base-top)*f*.9);ctx.lineTo(x+half*f*.35,top+(base-top)*f*.75);ctx.lineTo(x,top+(base-top)*f);ctx.lineTo(x-half*f*.4,top+(base-top)*f*.78);ctx.lineTo(x-half*f*.9,top+(base-top)*f*.9);ctx.closePath();ctx.fill();}
      ctx.fillStyle='#3f8261';for(let i=-2;i<10;i++){const x=i*W*.16-drift*.38;ctx.fillRect(x+W*.04,H*.13,10,H*.25);ctx.beginPath();ctx.arc(x+W*.045,H*.13,Math.max(28,W*.055),0,Math.PI*2);ctx.fill();}
      ctx.fillStyle=w.ground;ctx.fillRect(0,H*.32,W,H*.68);ctx.fillStyle='#76aa69';ctx.globalAlpha=.35;for(let i=-2;i<7;i++){ctx.beginPath();ctx.ellipse(i*W*.3-drift*.7,H*.58,W*.22,H*.16,.25,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
      for(let i=0;i<24;i++){const x=((i*123-game.worldX*62)%(W+80)+W+80)%(W+80)-40,y=H*(.37+(i*29%52)/100);ctx.fillStyle=i%3?'#386e4e':'#95ba74';ctx.beginPath();ctx.ellipse(x,y,8,3,-.5,0,7);ctx.fill();}
    }else if(game.world===2){
      // Tall skyscrapers far behind the street, with blinking lights on top.
      const tp=W*.7,to=(game.worldX*6)%tp;for(let i=-1;i<4;i++)for(const[hx,hw,hh]of[[.05,.07,.27],[.3,.05,.22],[.55,.08,.29],[.8,.05,.2]]){const x=i*tp-to+hx*tp,top=H*(.3-hh);
        ctx.fillStyle='#7d8ca8';ctx.fillRect(x,top,W*hw,H*hh);ctx.fillStyle='rgba(225,236,248,.45)';for(let r=0;r<hh*40;r++)ctx.fillRect(x+3,top+6+r*H*.024,W*hw-6,2);
        ctx.fillStyle='#5f6d88';ctx.fillRect(x+W*hw/2-1,top-H*.03,2,H*.03);if(Math.sin(game.total*3+i+hx*9)>0){ctx.fillStyle='#ff5a4f';ctx.beginPath();ctx.arc(x+W*hw/2,top-H*.03,2.2,0,7);ctx.fill();}}
      ctx.fillStyle=w.dark;for(let i=-2;i<13;i++){const x=i*W*.11-drift*.38,h=H*(.10+Math.abs(i*17%9)*.012);ctx.fillRect(x,H*.3-h,W*.08,h);ctx.fillStyle='#d9e7ed99';for(let j=0;j<3;j++)ctx.fillRect(x+8+j*12,H*.31-h,5,7);ctx.fillStyle=w.dark;}
      ctx.fillStyle='#aeb5bb';ctx.fillRect(0,H*.30,W,H*.11);ctx.fillStyle=w.ground;ctx.fillRect(0,H*.41,W,H*.59);ctx.strokeStyle='#edf0dfb8';ctx.lineWidth=3;ctx.setLineDash([30,26]);ctx.lineDashOffset=-game.worldX*95;for(let j=0;j<2;j++){ctx.beginPath();ctx.moveTo(0,H*(.57+j*.19));ctx.lineTo(W,H*(.57+j*.19));ctx.stroke();}ctx.setLineDash([]);
    }else{
      // Night sky: twinkling stars, a moon, a ringed planet and a far blue planet above a sea of clouds.
      const u=U(),t=game.total;
      for(let i=0;i<70;i++){const x=(((i*97.13)%100)/100*W-game.worldX*2+W)%W,y=((i*53.7)%100)/100*H*.36,tw=.5+.5*Math.sin(t*2.2+i*1.7);ctx.fillStyle=`rgba(255,255,255,${.25+tw*.65})`;ctx.beginPath();ctx.arc(x,y,.6+(i%3)*.5,0,7);ctx.fill();}
      const sp=(t*.22)%1;if(sp<.12){const k=sp/.12,sx=W*(.9-k*.5),sy=H*(.04+k*.14);const g=ctx.createLinearGradient(sx,sy,sx+60,sy-17);g.addColorStop(0,'rgba(255,255,255,.95)');g.addColorStop(1,'rgba(255,255,255,0)');ctx.strokeStyle=g;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(sx+60,sy-17);ctx.stroke();}
      const mx=W*.18-game.worldX*1.5,my=H*.12,mr=u*.04;ctx.fillStyle='rgba(240,240,220,.15)';ctx.beginPath();ctx.arc(mx,my,mr*1.8,0,7);ctx.fill();ctx.fillStyle='#ecebdc';ctx.beginPath();ctx.arc(mx,my,mr,0,7);ctx.fill();ctx.fillStyle='rgba(150,150,135,.5)';ctx.beginPath();ctx.arc(mx-mr*.3,my-mr*.2,mr*.22,0,7);ctx.arc(mx+mr*.35,my+mr*.25,mr*.15,0,7);ctx.arc(mx+mr*.1,my-mr*.45,mr*.1,0,7);ctx.fill();
      const px=W*.8-game.worldX*3,py=H*.17,pr=u*.07,pg=ctx.createRadialGradient(px-pr*.4,py-pr*.4,pr*.1,px,py,pr);pg.addColorStop(0,'#f6d39a');pg.addColorStop(1,'#a45e3a');
      ctx.strokeStyle='rgba(230,205,160,.75)';ctx.lineWidth=Math.max(2,pr*.12);ctx.beginPath();ctx.ellipse(px,py,pr*1.8,pr*.45,-.25,Math.PI,Math.PI*2);ctx.stroke();
      ctx.fillStyle=pg;ctx.beginPath();ctx.arc(px,py,pr,0,7);ctx.fill();ctx.strokeStyle='rgba(140,80,45,.35)';ctx.lineWidth=pr*.12;for(const k of[-.35,.1,.45]){ctx.beginPath();ctx.ellipse(px,py+k*pr,pr*Math.sqrt(1-k*k)*.98,pr*.08,-.25,0,7);ctx.stroke();}
      ctx.strokeStyle='rgba(230,205,160,.75)';ctx.lineWidth=Math.max(2,pr*.12);ctx.beginPath();ctx.ellipse(px,py,pr*1.8,pr*.45,-.25,0,Math.PI);ctx.stroke();
      const ssx=W+60-((game.worldX*16)%(W+120)),ssy=H*.24;ctx.save();ctx.translate(ssx,ssy);ctx.strokeStyle='rgba(220,230,245,.8)';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(0,0,16,5,0,0,7);ctx.stroke();ctx.fillStyle='#dfe6f0';ctx.fillRect(-3,-9,6,16);ctx.fillStyle='#3d6cb8';ctx.fillRect(-20,-12,12,4);ctx.fillRect(8,-12,12,4);if(Math.sin(t*4)>0){ctx.fillStyle='#5cff8a';ctx.beginPath();ctx.arc(0,-11,1.6,0,7);ctx.fill();}ctx.restore();
      const bx=W*.52-game.worldX*.8,bg=ctx.createRadialGradient(bx-u*.006,H*.07-u*.006,1,bx,H*.07,u*.018);bg.addColorStop(0,'#9fd3ff');bg.addColorStop(1,'#3a6fb0');ctx.fillStyle=bg;ctx.beginPath();ctx.arc(bx,H*.07,u*.018,0,7);ctx.fill();
      ctx.fillStyle='#8c9bd0';ctx.globalAlpha=.55;for(let i=-2;i<7;i++){ctx.beginPath();ctx.ellipse(i*W*.25-drift*.25,H*.31,W*.13,H*.04,0,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
      ctx.fillStyle='#6d7fc0';ctx.fillRect(0,H*.35,W,H*.65);ctx.fillStyle='#aab8e8';ctx.globalAlpha=.6;for(let i=0;i<16;i++){const x=((i*181-game.worldX*(28+(i%3)*12))%(W+180)+W+180)%(W+180)-90,y=H*(.39+(i*31%54)/100),s=U()*(.035+(i%3)*.012);ctx.beginPath();ctx.ellipse(x,y,s*1.8,s*.55,0,0,7);ctx.arc(x-s*.5,y-s*.22,s*.57,0,7);ctx.arc(x+s*.35,y-s*.3,s*.7,0,7);ctx.fill();}ctx.globalAlpha=1;
      ctx.fillStyle='#ffffffb0';for(let i=0;i<20;i++){const x=((i*101-game.worldX*70)%(W+50)+W+50)%(W+50)-25,y=H*(.35+(i*19%53)/100);ctx.beginPath();ctx.arc(x,y,2,0,7);ctx.fill();}
    }
    environmentDetails();
  }
  function environmentDetails(){
    const move=(game.worldX*20)%(W*.36);
    if(game.world===0){
      ctx.fillStyle='#f8d8a5';ctx.globalAlpha=.75;for(let i=0;i<4;i++){const x=((i*W*.32-move*.25+W*2)%(W*1.32))-W*.16,y=H*(.10+(i%2)*.06);ctx.beginPath();ctx.ellipse(x,y,48,9,0,0,7);ctx.arc(x-12,y-5,11,0,7);ctx.arc(x+10,y-8,15,0,7);ctx.fill();}ctx.globalAlpha=1;
      ctx.fillStyle='#719670';for(let i=-1;i<6;i++){const x=i*W*.36-move*.65+W*.12,y=H*.33;ctx.beginPath();ctx.roundRect(x-5,y-47,10,47,5);ctx.roundRect(x-18,y-36,15,7,4);ctx.roundRect(x-18,y-46,7,17,4);ctx.roundRect(x+3,y-28,16,7,4);ctx.roundRect(x+13,y-38,7,17,4);ctx.fill();}
      ctx.fillStyle='#efc18a';ctx.globalAlpha=.5;for(let i=0;i<8;i++){const x=((i*205-game.worldX*55)%(W+140)+W+140)%(W+140)-70,y=H*(.43+(i*19%47)/100);ctx.beginPath();ctx.ellipse(x,y,32+(i%3)*12,6,-.12,0,7);ctx.fill();}ctx.globalAlpha=1;
    }else if(game.world===1){
      const pm=(game.worldX*30)%(W*.22);for(let i=-1;i<7;i++){const x=i*W*.22-pm+W*.1,base=H*.33,ht=H*(.2+(i*7%3)*.03);ctx.fillStyle='#4a3424';ctx.fillRect(x-4,base-ht*.35,8,ht*.35);for(let k=0;k<3;k++){const ty=base-ht*.25-k*ht*.24,tw=ht*(.3-k*.07);ctx.fillStyle=k%2?'#2b5d43':'#244f39';ctx.beginPath();ctx.moveTo(x-tw,ty);ctx.lineTo(x,ty-ht*.34);ctx.lineTo(x+tw,ty);ctx.closePath();ctx.fill();}}
      for(let i=-1;i<9;i++){const x=i*W*.16-move*.45+W*.045,y=H*.14,r=Math.max(25,W*.045);ctx.fillStyle=i%2?'#438b68':'#54a179';ctx.beginPath();ctx.arc(x-r*.62,y+r*.08,r*.7,0,7);ctx.arc(x+r*.58,y+r*.08,r*.72,0,7);ctx.arc(x,y-r*.35,r*.74,0,7);ctx.fill();ctx.fillStyle='#a9ddb0';ctx.globalAlpha=.45;ctx.beginPath();ctx.ellipse(x-r*.2,y-r*.45,r*.4,r*.16,-.4,0,7);ctx.fill();ctx.globalAlpha=1;}
      ctx.fillStyle='#b9e1a0';ctx.globalAlpha=.5;for(let i=0;i<22;i++){const x=((i*127-game.worldX*42)%(W+60)+W+60)%(W+60)-30,y=H*(.36+(i*29%53)/100);ctx.beginPath();ctx.arc(x,y,2+(i%2),0,7);ctx.fill();}ctx.globalAlpha=1;
    }else if(game.world===2){
      ctx.fillStyle='#edf5ff';ctx.globalAlpha=.65;for(let i=0;i<4;i++){const x=((i*W*.36-move*.22+W*2)%(W*1.4))-W*.1,y=H*(.08+(i%2)*.07);ctx.beginPath();ctx.ellipse(x,y,44,8,0,0,7);ctx.arc(x-10,y-5,11,0,7);ctx.arc(x+10,y-8,14,0,7);ctx.fill();}ctx.globalAlpha=1;
      for(let i=-2;i<13;i++){const x=i*W*.11-move*.38,h=H*(.10+Math.abs(i*17%9)*.012);ctx.fillStyle='#d6e8ee';ctx.globalAlpha=.55;for(let row=0;row<3;row++)for(let col=0;col<3;col++)ctx.fillRect(x+9+col*13,H*.31-h+14+row*15,5,7);ctx.globalAlpha=1;}
      // Suspension bridge across the skyline.
      const span=W*.6,bm=(game.worldX*14)%span,deck=H*.255;
      ctx.strokeStyle='#2c3a4f';ctx.lineWidth=1.5;for(let i=-1;i<4;i++){const tx=i*span-bm;ctx.beginPath();ctx.moveTo(tx,H*.13);ctx.quadraticCurveTo(tx+span/2,deck+H*.02,tx+span,H*.13);ctx.stroke();for(let k=1;k<12;k++){const u=k/12,cx=tx+u*span,cy=(1-u)*(1-u)*H*.13+2*u*(1-u)*(deck+H*.02)+u*u*H*.13;ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx,deck);ctx.stroke();}}
      ctx.fillStyle='#34445c';ctx.fillRect(0,deck,W,H*.014);ctx.fillStyle='#2a374b';ctx.fillRect(0,deck+H*.014,W,H*.006);
      for(let i=-1;i<4;i++){const tx=i*span-bm;ctx.fillStyle='#3b4c66';ctx.fillRect(tx-5,H*.12,10,H*.18);ctx.fillRect(tx-8,H*.14,16,4);ctx.fillStyle='#ff5a4f';ctx.beginPath();ctx.arc(tx,H*.115,2.2,0,7);ctx.fill();}
      ctx.strokeStyle='#d9e1e4';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,H*.405);ctx.lineTo(W,H*.405);ctx.stroke();
    }
  }
  // Birds in the sky, and falling leaves in the forest.
  function ambient(){
    const t=game.total;
    if(game.world!==2){ctx.strokeStyle=game.world===0?'rgba(70,45,35,.6)':'rgba(35,45,55,.5)';ctx.lineWidth=1.8;ctx.lineCap='round';for(let i=0;i<3;i++){const x=((i*W*.45-game.worldX*(16+i*6))%(W+160)+W+160)%(W+160)-80,y=H*(.07+i*.045)+Math.sin(t*1.4+i)*6,sz=7+i*2,flap=Math.sin(t*8+i*2);ctx.beginPath();ctx.moveTo(x-sz,y-sz*.5*flap);ctx.quadraticCurveTo(x-sz*.45,y-sz*.55*flap-2,x,y);ctx.quadraticCurveTo(x+sz*.45,y-sz*.55*flap-2,x+sz,y-sz*.5*flap);ctx.stroke();}}
    if(game.world===1){for(let i=0;i<7;i++){const x=((i*W*.19-game.worldX*40+Math.sin(t+i)*20)%(W+40)+W+40)%(W+40)-20,y=(i*H*.23+t*H*.06)%(H*.8)+H*.1;ctx.save();ctx.translate(x,y);ctx.rotate(t*2+i);ctx.fillStyle=i%3?'rgba(214,150,60,.8)':'rgba(120,170,80,.8)';ctx.beginPath();ctx.ellipse(0,0,5,2.4,0,0,7);ctx.fill();ctx.restore();}}
  }

  // ---------- The Rushling (the player) ----------
  // An original creature: an egg-shaped body on two springy bird-like legs, long leaf ears, one big eye,
  // glowing crystal spines down its back and a trail of light. Its skin changes with every world.
  function runner(x,y,size,phase,flash){
    const sk=worlds[game.world].skin,t=game.total,tint=c=>flash?'#fff5bc':c,body=tint(sk.body),dark=tint(sk.dark),belly=tint(sk.belly),glow=sk.glow;
    ctx.save();ctx.translate(x,y);ctx.scale(size,size);
    ctx.fillStyle='rgba(16,36,43,.3)';ctx.beginPath();ctx.ellipse(0,25,15,4,0,0,7);ctx.fill();
    const A=ctx.globalAlpha;for(let k=1;k<=4;k++){ctx.fillStyle=glow;ctx.globalAlpha=A*(.35-k*.07);ctx.beginPath();ctx.arc(-13-k*6,-2+Math.sin(t*9-k)*2.5,4.5-k*.7,0,7);ctx.fill();}ctx.globalAlpha=A;
    ctx.translate(0,-Math.abs(Math.cos(phase))*3);
    ctx.lineCap='round';ctx.lineJoin='round';
    // Legs: thigh forward, shin back, three-toed foot.
    const leg=(p,col)=>{const a=Math.sin(p)*.75,kx=2+Math.sin(a)*9,ky=8+Math.cos(a)*9,b=a-(.9+.7*Math.max(0,Math.cos(p))),ax=kx-Math.sin(b)*-8,ay=ky+Math.cos(b)*8;ctx.strokeStyle=col;ctx.lineWidth=4.2;ctx.beginPath();ctx.moveTo(1,6);ctx.lineTo(kx,ky);ctx.lineTo(ax,ay);ctx.stroke();ctx.lineWidth=2;for(const d of[-.5,0,.5]){ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(ax+Math.cos(d)*5,ay+Math.sin(d)*2+1);ctx.stroke();}};
    leg(phase+Math.PI,dark);
    // Far ear.
    const ear=(ox,len,sw,col)=>{ctx.save();ctx.translate(ox,-16);ctx.rotate(-2.3+sw);ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(len*.5,-6,len,0);ctx.quadraticCurveTo(len*.5,5,0,0);ctx.fill();ctx.strokeStyle=glow;ctx.globalAlpha=A*.8;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(1,0);ctx.lineTo(len*.9,0);ctx.stroke();ctx.restore();};
    ear(-2,20,Math.sin(phase*2)*.12-.15,dark);
    // Body.
    ctx.save();ctx.rotate(.14);
    const g=ctx.createLinearGradient(0,-20,0,12);g.addColorStop(0,body);g.addColorStop(1,dark);ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(0,-4,13,16,0,0,7);ctx.fill();
    ctx.fillStyle=belly;ctx.beginPath();ctx.ellipse(5,1,6.5,9.5,.1,0,7);ctx.fill();
    // Skin marks for this world.
    ctx.fillStyle=dark;ctx.strokeStyle=dark;ctx.lineWidth=1;
    if(sk.mark==='dots'){for(const[a,b]of[[-7,-10],[-9,-3],[-5,4],[-3,-15],[-10,3]]){ctx.beginPath();ctx.arc(a,b,1.3,0,7);ctx.fill();}}
    else if(sk.mark==='moss'){ctx.fillStyle=tint('#3f8a3a');for(const[a,b,r]of[[-6,-15,3.2],[-10,-8,2.6],[-3,-18,2.4]]){ctx.beginPath();ctx.arc(a,b,r,0,7);ctx.fill();}}
    else if(sk.mark==='plates'){for(const yy of[-12,-5,2]){ctx.beginPath();ctx.moveTo(-12,yy);ctx.lineTo(-2,yy-1);ctx.stroke();}ctx.fillStyle=tint('#e5edf5');for(const[a,b]of[[-9,-9],[-9,-2],[-6,5]]){ctx.beginPath();ctx.arc(a,b,.9,0,7);ctx.fill();}}
    else{ctx.fillStyle=tint('#fff7c8');for(const[a,b]of[[-7,-12],[-10,-2],[-4,3],[-2,-17]]){const tw=.5+.5*Math.sin(t*5+a);ctx.globalAlpha=A*(.4+tw*.6);ctx.beginPath();ctx.arc(a,b,1.1,0,7);ctx.fill();}ctx.globalAlpha=A;}
    // Crystal spines along the back.
    for(const[a,b,ang,h]of[[-11,-12,-2.2,7],[-12.5,-5,-2.7,6],[-11,2,-3.0,5]]){ctx.save();ctx.translate(a,b);ctx.rotate(ang);ctx.fillStyle=glow;ctx.shadowColor=glow;ctx.shadowBlur=flash?0:6;ctx.beginPath();ctx.moveTo(-2,0);ctx.lineTo(0,h);ctx.lineTo(2,0);ctx.closePath();ctx.fill();ctx.restore();}
    // One big eye and a small smile.
    ctx.fillStyle='#fff';ctx.beginPath();ctx.ellipse(6,-11,5,5.6,0,0,7);ctx.fill();
    ctx.fillStyle=tint(glow);ctx.beginPath();ctx.arc(7.5,-11,3,0,7);ctx.fill();ctx.fillStyle='#14161c';ctx.beginPath();ctx.arc(8,-11,1.6,0,7);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(6.6,-12.6,1,0,7);ctx.fill();
    const blink=(t*.7)%3<.08;if(blink){ctx.fillStyle=body;ctx.beginPath();ctx.ellipse(6,-11,5.2,5.8,0,0,7);ctx.fill();ctx.strokeStyle=dark;ctx.beginPath();ctx.moveTo(1.5,-11);ctx.lineTo(10.5,-11);ctx.stroke();}
    ctx.strokeStyle=dark;ctx.lineWidth=1.2;ctx.beginPath();ctx.arc(9,-4,2.4,.2,1.6);ctx.stroke();
    ctx.restore();
    // Near ear and near leg.
    ear(2,22,Math.sin(phase*2+.6)*.12,body);
    leg(phase,body);
    ctx.restore();
  }
  // Shield bubble, magnet ring, dash afterimages and the dash-ready ring at the Rushling's feet.
  function runnerEffects(x,y,before){
    const t=game.total,u=U();
    if(before){
      if(game.dashT>0){for(let k=1;k<=3;k++){ctx.globalAlpha=.18*(4-k)/3;runner(x-player.dx*W*.05*k,y-player.dy*H*.05*k,player.r,player.step,true);}ctx.globalAlpha=1;}
      ctx.save();ctx.translate(x,y+25);const ready=game.dashCd<=0;ctx.strokeStyle=ready?'rgba(210,255,114,.75)':'rgba(255,255,255,.35)';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,0,17,4.5,0,-Math.PI/2,-Math.PI/2+Math.PI*2*(1-game.dashCd/2.6));ctx.stroke();ctx.restore();
      return;
    }
    if(game.magnet>0){ctx.save();ctx.strokeStyle='rgba(255,120,200,.45)';ctx.lineWidth=1.5;ctx.setLineDash([4,6]);ctx.lineDashOffset=t*30;ctx.beginPath();ctx.arc(x,y,u*.09,0,7);ctx.stroke();ctx.restore();}
    if(game.shield>0&&!(game.shield<2.5&&Math.floor(t*8)%2)){const r=30+Math.sin(t*4)*1.5,g=ctx.createRadialGradient(x,y-2,r*.6,x,y-2,r);g.addColorStop(0,'rgba(120,230,255,0)');g.addColorStop(1,'rgba(120,230,255,.4)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y-2,r,0,7);ctx.fill();ctx.strokeStyle='rgba(190,245,255,.85)';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y-2,r,0,7);ctx.stroke();}
  }

  // ---------- Creature helpers: every animal is a character like the Rushling, with big cartoon eyes that blink and look
  // toward the runner (dangers frown, friends smile), a walking gait and one signature feature of its own. ----------
  function eye(x,y,r,t,o={}){
    ctx.save();ctx.translate(x,y);const lid=o.lid||'#2a1d14',line=o.line||'#1b1410';
    if(((t+(o.seed||0)*1.37)%3.4)<.11){ctx.strokeStyle=line;ctx.lineWidth=Math.max(1,r*.32);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-r,0);ctx.quadraticCurveTo(0,o.mood==='happy'?-r*.7:r*.45,r,0);ctx.stroke();ctx.restore();return;}
    ctx.fillStyle='#fffdf6';ctx.beginPath();ctx.ellipse(0,0,r,r*1.1,0,0,7);ctx.fill();
    const lx=-r*.3+Math.sin(t*1.3+(o.seed||0))*r*.06;
    ctx.fillStyle=o.iris||'#5a3a1a';ctx.beginPath();ctx.arc(lx,r*.08,r*.64,0,7);ctx.fill();
    ctx.fillStyle='#120d0a';ctx.beginPath();if(o.slit)ctx.ellipse(lx-r*.04,r*.08,r*.14,r*.5,0,0,7);else ctx.arc(lx-r*.04,r*.08,r*.34,0,7);ctx.fill();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(lx-r*.26,-r*.22,r*.21,0,7);ctx.arc(lx+r*.2,r*.3,r*.09,0,7);ctx.fill();
    if(o.mood==='angry'){ // heavy brow slanting down toward the nose (the left), cutting off the top of the eye
      ctx.save();ctx.beginPath();ctx.ellipse(0,0,r*1.04,r*1.14,0,0,7);ctx.clip();ctx.fillStyle=lid;ctx.beginPath();ctx.moveTo(-r*1.25,-r*.42);ctx.lineTo(r*1.25,-r*1.0);ctx.lineTo(r*1.25,-r*1.7);ctx.lineTo(-r*1.25,-r*1.7);ctx.closePath();ctx.fill();ctx.restore();
      ctx.strokeStyle=line;ctx.lineWidth=Math.max(1.2,r*.34);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-r*1.15,-r*.45);ctx.lineTo(r*1.1,-r*1.0);ctx.stroke();
    }else if(o.mood==='happy'){ // a smiling eye: the cheek pushes up from below
      ctx.save();ctx.beginPath();ctx.ellipse(0,0,r*1.04,r*1.14,0,0,7);ctx.clip();ctx.fillStyle=lid;ctx.beginPath();ctx.ellipse(0,r*1.25,r*1.3,r*.75,0,0,7);ctx.fill();ctx.restore();
      if(o.lashes){ctx.strokeStyle=line;ctx.lineWidth=Math.max(.8,r*.16);ctx.lineCap='round';for(const a of[-2.2,-1.75,-1.3]){ctx.beginPath();ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r*1.1);ctx.lineTo(Math.cos(a)*r*1.45,Math.sin(a)*r*1.55);ctx.stroke();}}
    }
    ctx.restore();
  }
  // One leg of a four-legged walk: it swings from the hip and the knee bends as the foot lifts. Facing left, a planted
  // foot slides backward (right) while the next one swings forward.
  function leg4(s,hx,top,len,w,ph,col,paw){
    const a=-Math.sin(ph)*.5,b=a-Math.max(0,Math.cos(ph))*.9,h=len*s*.5,x0=hx*s,y0=top*s,kx=x0+Math.sin(a)*h,ky=y0+Math.cos(a)*h,fx=kx+Math.sin(b)*h,fy=ky+Math.cos(b)*h;
    ctx.strokeStyle=col;ctx.lineWidth=Math.max(2,w*s);ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(kx,ky);ctx.lineTo(fx,fy);ctx.stroke();
    ctx.fillStyle=paw||col;ctx.beginPath();ctx.ellipse(fx-w*s*.2,fy,w*s*.72,w*s*.42,0,0,7);ctx.fill();
  }
  const bob=(t,speed,amt,s)=>-Math.abs(Math.sin(t*speed))*amt*s;
  // ---------- Hazards (all face left, toward the runner) ----------
  function shadow(s,w){ctx.fillStyle='rgba(18,28,34,.26)';ctx.beginPath();ctx.ellipse(0,s*.62,s*w,s*.18,0,0,7);ctx.fill();}
  // Sunstinger: a desert scorpion with eyes on stalks, snapping pincers and a glowing amber crystal on its tail.
  function scorpion(s,t){
    shadow(s,1.1);ctx.scale(.88,.88);ctx.lineCap='round';ctx.lineJoin='round';
    const shell='#c07a3c',mid='#9a5a2c',dark='#5e3418',glow=.6+.4*Math.sin(t*5);
    ctx.strokeStyle=dark;ctx.lineWidth=Math.max(1.4,s*.075);
    for(let i=0;i<4;i++){const lx=-s*.3+i*s*.2;for(const side of[-1,1]){const sw=Math.sin(t*16+i*1.6+(side>0?Math.PI:0))*s*.07;ctx.beginPath();ctx.moveTo(lx,side*s*.1);ctx.lineTo(lx-s*.05+sw,side*s*.32-s*.06);ctx.lineTo(lx-s*.13+sw*1.4,side*s*.42+s*.08);ctx.stroke();}}
    // Tail: segments arching over the back, the crystal stinger pointing at the runner.
    const seg=[[.55,-.02],[.8,-.18],[.94,-.44],[.88,-.7],[.68,-.88],[.44,-.9]],sway=Math.sin(t*3)*s*.03;
    seg.forEach(([x,y],k)=>{const g=ctx.createRadialGradient(x*s-s*.04,y*s-s*.05,s*.02,x*s,y*s,s*.17);g.addColorStop(0,'#e0a060');g.addColorStop(1,k%2?mid:shell);ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(x*s+sway*k*.3,y*s,s*(.17-k*.012),s*(.13-k*.01),0,0,7);ctx.fill();});
    ctx.save();ctx.translate(s*.3+sway*1.5,-s*.86);ctx.rotate(-.5);ctx.shadowColor='#ffcf5a';ctx.shadowBlur=reduceMotion?4:8*glow;ctx.fillStyle=`rgba(255,${190+Math.round(40*glow)},90,1)`;ctx.beginPath();ctx.moveTo(s*.06,-s*.08);ctx.lineTo(-s*.2,0);ctx.lineTo(s*.06,s*.08);ctx.closePath();ctx.fill();ctx.restore();
    // Body with armour plates.
    const g=ctx.createLinearGradient(0,-s*.3,0,s*.3);g.addColorStop(0,'#d9944f');g.addColorStop(1,'#7a4522');ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(0,0,s*.58,s*.29,0,0,7);ctx.fill();
    ctx.strokeStyle='rgba(60,30,12,.45)';ctx.lineWidth=Math.max(1,s*.04);for(let i=-1;i<3;i++){ctx.beginPath();ctx.moveTo(i*s*.16,-s*.26);ctx.quadraticCurveTo(i*s*.16-s*.05,0,i*s*.16,s*.26);ctx.stroke();}
    // Pincers on bendy arms, snapping open and shut.
    for(const side of[-1,1]){const open=.3+Math.max(0,Math.sin(t*7+side))*.5;ctx.strokeStyle=mid;ctx.lineWidth=Math.max(2,s*.1);ctx.beginPath();ctx.moveTo(-s*.5,side*s*.1);ctx.quadraticCurveTo(-s*.72,side*s*.36,-s*.95,side*s*.3);ctx.stroke();
      ctx.save();ctx.translate(-s*1.0,side*s*.3);ctx.fillStyle=shell;ctx.beginPath();ctx.ellipse(0,0,s*.16,s*.12,0,0,7);ctx.fill();
      ctx.fillStyle=mid;ctx.save();ctx.rotate(-side*open*.6);ctx.beginPath();ctx.moveTo(-s*.08,-s*.06);ctx.quadraticCurveTo(-s*.3,-s*.12,-s*.34,0);ctx.lineTo(-s*.1,0);ctx.closePath();ctx.fill();ctx.restore();
      ctx.save();ctx.rotate(side*open*.6);ctx.beginPath();ctx.moveTo(-s*.08,s*.06);ctx.quadraticCurveTo(-s*.28,s*.1,-s*.3,0);ctx.lineTo(-s*.1,0);ctx.closePath();ctx.fill();ctx.restore();ctx.restore();}
    // Head with two eyes on little stalks and a cross frown.
    ctx.fillStyle=mid;ctx.beginPath();ctx.ellipse(-s*.56,0,s*.22,s*.2,0,0,7);ctx.fill();
    ctx.strokeStyle=mid;ctx.lineWidth=Math.max(1.5,s*.07);ctx.beginPath();ctx.moveTo(-s*.6,-s*.12);ctx.lineTo(-s*.66,-s*.3);ctx.moveTo(-s*.46,-s*.12);ctx.lineTo(-s*.44,-s*.3);ctx.stroke();
    eye(-s*.67,-s*.36,s*.12,t,{mood:'angry',iris:'#d8492b',lid:mid,line:dark,seed:1});eye(-s*.43,-s*.37,s*.11,t,{mood:'angry',iris:'#d8492b',lid:mid,line:dark,seed:1});
    ctx.strokeStyle=dark;ctx.lineWidth=Math.max(1,s*.04);ctx.beginPath();ctx.arc(-s*.62,s*.12,s*.07,Math.PI*1.15,Math.PI*1.85);ctx.stroke();
  }
  // Thornwolf: a forest wolf with a mane of leaves, glowing green eyes and a leafy tail tip.
  function wolf(s,t){
    shadow(s,1.25);ctx.scale(.84,.84);const fur='#7f8a86',dark='#4c5552',light='#c9d0cb',sp=11;
    ctx.translate(0,bob(t,sp,.04,s));
    leg4(s,-.45,.02,.62,.13,t*sp+Math.PI*.5,dark,'#343a38');leg4(s,.5,.02,.62,.14,t*sp+Math.PI*1.5,dark,'#343a38');
    // Bushy tail with a leaf tip.
    const wag=Math.sin(t*sp)*.2;ctx.save();ctx.translate(s*.72,-s*.2);ctx.rotate(-.5+wag);ctx.fillStyle=fur;ctx.beginPath();ctx.ellipse(s*.3,0,s*.36,s*.14,0,0,7);ctx.fill();ctx.fillStyle='#5f9e4f';ctx.beginPath();ctx.moveTo(s*.6,0);ctx.quadraticCurveTo(s*.78,-s*.12,s*.92,0);ctx.quadraticCurveTo(s*.78,s*.12,s*.6,0);ctx.fill();ctx.restore();
    const g=ctx.createLinearGradient(0,-s*.5,0,s*.25);g.addColorStop(0,'#9aa5a0');g.addColorStop(1,'#59625e');ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(0,-s*.12,s*.78,s*.34,-.04,0,7);ctx.fill();
    ctx.fillStyle=light;ctx.beginPath();ctx.ellipse(-s*.2,s*.04,s*.4,s*.12,0,0,7);ctx.fill();
    leg4(s,-.58,.02,.62,.14,t*sp+Math.PI*1.5,fur,dark);leg4(s,.38,.02,.62,.15,t*sp+Math.PI*.5,fur,dark);
    // Leaf mane around the neck.
    for(let k=0;k<7;k++){const a=-2.6+k*.45,r=s*.36;ctx.save();ctx.translate(-s*.62+Math.cos(a)*r*.6,-s*.3+Math.sin(a)*r*.7);ctx.rotate(a+Math.sin(t*4+k)*.12);ctx.fillStyle=k%2?'#4f8a43':'#6fb35c';ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(s*.12,-s*.08,s*.26,0);ctx.quadraticCurveTo(s*.12,s*.08,0,0);ctx.fill();ctx.restore();}
    // Head: big ears, snout, nose, teeth.
    ctx.fillStyle=fur;ctx.beginPath();ctx.ellipse(-s*.82,-s*.4,s*.3,s*.27,-.2,0,7);ctx.fill();
    for(const[ex,tw]of[[-.92,-.15],[-.7,.15]]){ctx.fillStyle=fur;ctx.beginPath();ctx.moveTo(ex*s-s*.1,-s*.55);ctx.lineTo(ex*s+tw*s*.3,-s*.95+Math.sin(t*3)*s*.02);ctx.lineTo(ex*s+s*.12,-s*.55);ctx.closePath();ctx.fill();ctx.fillStyle='#d79a9a';ctx.beginPath();ctx.moveTo(ex*s-s*.05,-s*.6);ctx.lineTo(ex*s+tw*s*.25,-s*.85);ctx.lineTo(ex*s+s*.06,-s*.6);ctx.closePath();ctx.fill();}
    ctx.fillStyle=light;ctx.beginPath();ctx.moveTo(-s*.9,-s*.42);ctx.quadraticCurveTo(-s*1.32,-s*.38,-s*1.36,-s*.26);ctx.quadraticCurveTo(-s*1.2,-s*.14,-s*.86,-s*.2);ctx.closePath();ctx.fill();
    ctx.fillStyle='#1b1d20';ctx.beginPath();ctx.ellipse(-s*1.34,-s*.33,s*.07,s*.055,0,0,7);ctx.fill();
    ctx.fillStyle='#fff';ctx.beginPath();ctx.moveTo(-s*1.18,-s*.2);ctx.lineTo(-s*1.14,-s*.12);ctx.lineTo(-s*1.1,-s*.2);ctx.moveTo(-s*1.04,-s*.19);ctx.lineTo(-s*1.0,-s*.11);ctx.lineTo(-s*.96,-s*.19);ctx.fill();
    eye(-s*.92,-s*.47,s*.12,t,{mood:'angry',iris:'#7dff6a',lid:fur,line:'#2b302e',seed:2});
  }
  function car(s,t,color){
    shadow(s,1.3);ctx.scale(.9,.9);ctx.translate(0,Math.sin(t*22)*s*.012);
    const beam=ctx.createLinearGradient(-s*1.2,0,-s*2.2,0);beam.addColorStop(0,'rgba(255,240,170,.35)');beam.addColorStop(1,'rgba(255,240,170,0)');ctx.fillStyle=beam;ctx.beginPath();ctx.moveTo(-s*1.18,-s*.06);ctx.lineTo(-s*2.2,-s*.3);ctx.lineTo(-s*2.2,s*.35);ctx.lineTo(-s*1.18,s*.1);ctx.closePath();ctx.fill();
    ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(-s*1.2,s*.3);ctx.lineTo(-s*1.22,-s*.05);ctx.quadraticCurveTo(-s*1.15,-s*.2,-s*.75,-s*.24);ctx.lineTo(-s*.45,-s*.62);ctx.quadraticCurveTo(-s*.35,-s*.68,s*.35,-s*.66);ctx.lineTo(s*.75,-s*.26);ctx.quadraticCurveTo(s*1.18,-s*.22,s*1.2,s*.02);ctx.lineTo(s*1.2,s*.3);ctx.closePath();ctx.fill();
    const sh=ctx.createLinearGradient(0,-s*.7,0,s*.3);sh.addColorStop(0,'rgba(255,255,255,.35)');sh.addColorStop(.5,'rgba(255,255,255,0)');sh.addColorStop(1,'rgba(0,0,0,.3)');ctx.fillStyle=sh;ctx.fill();
    ctx.fillStyle='#24384a';ctx.beginPath();ctx.moveTo(-s*.68,-s*.26);ctx.lineTo(-s*.42,-s*.58);ctx.lineTo(-s*.05,-s*.58);ctx.lineTo(-s*.05,-s*.26);ctx.closePath();ctx.moveTo(s*.03,-s*.26);ctx.lineTo(s*.03,-s*.58);ctx.lineTo(s*.33,-s*.58);ctx.lineTo(s*.62,-s*.26);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(200,230,255,.35)';ctx.beginPath();ctx.moveTo(-s*.5,-s*.3);ctx.lineTo(-s*.32,-s*.55);ctx.lineTo(-s*.22,-s*.55);ctx.lineTo(-s*.4,-s*.3);ctx.closePath();ctx.fill();
    ctx.strokeStyle='rgba(0,0,0,.3)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-s*.01,-s*.24);ctx.lineTo(-s*.01,s*.25);ctx.stroke();ctx.fillStyle='rgba(0,0,0,.35)';ctx.fillRect(-s*.3,-s*.12,s*.14,s*.04);ctx.fillRect(s*.3,-s*.12,s*.14,s*.04);
    ctx.fillStyle='#fff3b0';ctx.beginPath();ctx.ellipse(-s*1.17,-s*.02,s*.06,s*.08,0,0,7);ctx.fill();ctx.fillStyle='#d0312d';ctx.fillRect(s*1.12,-s*.08,s*.08,s*.14);
    ctx.fillStyle='#2a2f35';ctx.fillRect(-s*1.25,s*.2,s*.3,s*.1);ctx.fillRect(s*.95,s*.2,s*.28,s*.1);
    for(const wx of[-.68,.7]){ctx.fillStyle='#16191d';ctx.beginPath();ctx.arc(wx*s,s*.32,s*.25,0,7);ctx.fill();ctx.fillStyle='#9aa3ab';ctx.beginPath();ctx.arc(wx*s,s*.32,s*.12,0,7);ctx.fill();ctx.strokeStyle='#5d656c';ctx.lineWidth=1;for(let k=0;k<5;k++){const a=-t*18+k*1.2566;ctx.beginPath();ctx.moveTo(wx*s,s*.32);ctx.lineTo(wx*s+Math.cos(a)*s*.12,s*.32+Math.sin(a)*s*.12);ctx.stroke();}}
  }
  // Grumble: a storm cloud with a cross face that puffs its cheeks and rains as it drifts.
  function stormCloud(s,t){
    ctx.scale(1.3,1.3);shadow(s,1);
    ctx.strokeStyle='rgba(120,150,210,.8)';ctx.lineWidth=1.4;ctx.lineCap='round';for(let i=0;i<6;i++){const x=-s*.6+i*s*.24,y0=s*.12+((t*90+i*13)%(s*.5));ctx.beginPath();ctx.moveTo(x,y0);ctx.lineTo(x-s*.06,y0+s*.16);ctx.stroke();}
    const puff=1+Math.max(0,Math.sin(t*2.2))*.06;ctx.save();ctx.scale(puff,1/puff);
    const g=ctx.createLinearGradient(0,-s*.9,0,s*.2);g.addColorStop(0,'#7d879c');g.addColorStop(1,'#353d50');ctx.fillStyle=g;ctx.beginPath();ctx.arc(-s*.45,-s*.12,s*.4,0,7);ctx.arc(0,-s*.42,s*.52,0,7);ctx.arc(s*.48,-s*.15,s*.38,0,7);ctx.ellipse(0,0,s*.85,s*.22,0,0,7);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.12)';ctx.beginPath();ctx.arc(-s*.12,-s*.68,s*.22,0,7);ctx.fill();ctx.restore();
    if(Math.sin(t*7)>.9){ctx.fillStyle='rgba(255,250,200,.4)';ctx.beginPath();ctx.arc(0,-s*.3,s*.45,0,7);ctx.fill();}
    const lid='#4b5468';eye(-s*.3,-s*.32,s*.15,t,{mood:'angry',iris:'#ffe26a',lid,line:'#1d2230',seed:3});eye(s*.08,-s*.34,s*.15,t,{mood:'angry',iris:'#ffe26a',lid,line:'#1d2230',seed:3});
    ctx.strokeStyle='#1d2230';ctx.lineWidth=Math.max(1.2,s*.06);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-s*.26,-s*.04);ctx.quadraticCurveTo(-s*.1,-s*.14,s*.06,-s*.04);ctx.stroke();
    ctx.fillStyle='rgba(150,170,210,.45)';ctx.beginPath();ctx.ellipse(-s*.5,-s*.12,s*.09,s*.06,0,0,7);ctx.ellipse(s*.3,-s*.14,s*.09,s*.06,0,0,7);ctx.fill();
  }
  function dustDevil(s,t){
    shadow(s,1);
    for(let i=0;i<7;i++){const k=i/6,y=s*(.5-k*1.5),rw=s*(.22+k*.75),off=Math.sin(t*5+i*.9)*s*.12;ctx.fillStyle=`rgba(${170-i*8},${122-i*7},${78-i*5},${.85-k*.35})`;ctx.beginPath();ctx.ellipse(off,y,rw,s*.16,0,0,7);ctx.fill();}
    ctx.strokeStyle='rgba(255,236,200,.75)';ctx.lineWidth=Math.max(1.5,s*.06);for(let i=0;i<3;i++){const k=(i+.5)/3,y=s*(.5-k*1.5);ctx.beginPath();ctx.ellipse(Math.sin(t*5+i)*s*.1,y,s*(.22+k*.75),s*.13,0,t*6+i,t*6+i+2.2);ctx.stroke();}
    ctx.fillStyle='#5e3f27';for(let i=0;i<8;i++){const a=t*4+i,r=s*(.4+(i%3)*.25);ctx.beginPath();ctx.arc(Math.cos(a)*r,-s*.4+Math.sin(a*1.3)*s*.5,Math.max(1,s*.04),0,7);ctx.fill();}
  }
  function gust(s,t){
    ctx.lineCap='round';const cols=['#3f5f8f','#6d8fc0','#a9c6ea','#ffffff'];
    for(let i=0;i<4;i++){ctx.strokeStyle=cols[i];ctx.globalAlpha=.9-i*.12;ctx.lineWidth=Math.max(2,s*(.15-i*.025));const r=s*(.25+i*.2),a=t*4+i*1.4;ctx.beginPath();ctx.arc(0,0,r,a,a+Math.PI*1.3);ctx.stroke();}
    ctx.globalAlpha=.8;ctx.strokeStyle='#ffffff';ctx.lineWidth=Math.max(1.5,s*.06);for(let i=0;i<3;i++){const y=-s*.4+i*s*.4,x=-s*1.1-((t*60+i*20)%(s*.6));ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+s*.3,y-s*.1,x+s*.55,y);ctx.stroke();}
    ctx.globalAlpha=1;for(let i=0;i<3;i++){const a=t*5+i*2.1,r=s*.55;ctx.save();ctx.translate(Math.cos(a)*r,Math.sin(a)*r);ctx.rotate(a*2);ctx.fillStyle=i%2?'#7aa05a':'#b58a4a';ctx.beginPath();ctx.ellipse(0,0,s*.12,s*.05,0,0,7);ctx.fill();ctx.restore();}
  }
  // Dune Viper: a sand rattlesnake with little horns over its eyes, a diamond back, a flicking tongue and a shaking rattle.
  function snake(s,t){
    ctx.scale(1.3,1.3);shadow(s,1.15);ctx.lineCap='round';
    const pts=[];for(let i=0;i<=16;i++){const u=i/16;pts.push([-s*.95+u*s*2.0,s*.18+Math.sin(u*Math.PI*2.2-t*8)*s*.2*(.25+u*.75)]);}
    for(let i=16;i>0;i--){const u=i/16;ctx.strokeStyle=i%2?'#c79a5a':'#a87c42';ctx.lineWidth=Math.max(2,s*(.3-u*.19));ctx.beginPath();ctx.moveTo(...pts[i]);ctx.lineTo(...pts[i-1]);ctx.stroke();}
    ctx.strokeStyle='rgba(250,230,180,.55)';ctx.lineWidth=Math.max(1,s*.06);ctx.beginPath();pts.slice(1,14).forEach(([x,y],k)=>k?ctx.lineTo(x,y+s*.06):ctx.moveTo(x,y+s*.06));ctx.stroke();
    ctx.fillStyle='#5a3d1e';for(let i=2;i<14;i+=2){const[x,y]=pts[i],d=s*(.1-i*.005);ctx.beginPath();ctx.moveTo(x-d,y);ctx.lineTo(x,y-d*.7);ctx.lineTo(x+d,y);ctx.lineTo(x,y+d*.7);ctx.closePath();ctx.fill();}
    const[tx,ty]=pts[16];ctx.fillStyle='#ead7ae';for(let k=0;k<3;k++){ctx.beginPath();ctx.ellipse(tx+k*s*.075+Math.sin(t*50)*1.2,ty-k*s*.02,s*.06,s*.05,0,0,7);ctx.fill();}
    // Head: lifted a little, round and wide, with a horn over each eye.
    const[hx0,hy0]=pts[0],hx=hx0-s*.05,hy=hy0-s*.14;
    ctx.strokeStyle='#b88a4c';ctx.lineWidth=Math.max(2,s*.2);ctx.beginPath();ctx.moveTo(hx0+s*.12,hy0);ctx.quadraticCurveTo(hx0,hy0-s*.05,hx+s*.06,hy+s*.04);ctx.stroke();
    ctx.fillStyle='#b88a4c';ctx.beginPath();ctx.ellipse(hx,hy,s*.27,s*.19,-.1,0,7);ctx.fill();
    ctx.fillStyle='#e6c98f';ctx.beginPath();ctx.ellipse(hx-s*.08,hy+s*.09,s*.16,s*.07,-.1,0,7);ctx.fill();
    ctx.fillStyle='#6b4a22';for(const ex of[-.12,.06]){ctx.beginPath();ctx.moveTo(hx+ex*s-s*.05,hy-s*.14);ctx.lineTo(hx+ex*s+s*.02,hy-s*.33);ctx.lineTo(hx+ex*s+s*.06,hy-s*.13);ctx.closePath();ctx.fill();}
    eye(hx-s*.12,hy-s*.06,s*.1,t,{mood:'angry',iris:'#f2c43a',slit:true,lid:'#b88a4c',line:'#4a3018',seed:4});eye(hx+s*.07,hy-s*.07,s*.09,t,{mood:'angry',iris:'#f2c43a',slit:true,lid:'#b88a4c',line:'#4a3018',seed:4});
    ctx.fillStyle='#3a2410';ctx.beginPath();ctx.arc(hx-s*.25,hy+s*.01,Math.max(.7,s*.018),0,7);ctx.fill();
    if(Math.sin(t*6)>.2){ctx.strokeStyle='#e0304a';ctx.lineWidth=Math.max(1,s*.035);ctx.beginPath();ctx.moveTo(hx-s*.26,hy+s*.06);ctx.lineTo(hx-s*.42,hy+s*.06);ctx.lineTo(hx-s*.49,hy+s*.01);ctx.moveTo(hx-s*.42,hy+s*.06);ctx.lineTo(hx-s*.49,hy+s*.11);ctx.stroke();}
  }
  // Mossback: a big forest bear with moss and two little red mushrooms growing on its back.
  function bear(s,t){
    shadow(s,1.3);ctx.scale(.95,.95);const fur='#8a5530',dark='#5a3519',muzzle='#c99a6a',sp=6.5;
    ctx.translate(0,bob(t,sp,.03,s));
    leg4(s,-.5,-.02,.6,.24,t*sp+Math.PI*.5,dark,'#3a2210');leg4(s,.5,-.02,.6,.25,t*sp+Math.PI*1.5,dark,'#3a2210');
    const g=ctx.createLinearGradient(0,-s*.75,0,s*.3);g.addColorStop(0,'#a06a3e');g.addColorStop(1,'#5a3519');ctx.fillStyle=g;
    ctx.beginPath();ctx.ellipse(.05*s,-s*.2,s*.86,s*.46,0,0,7);ctx.fill();ctx.beginPath();ctx.arc(s*.45,-s*.42,s*.3,0,7);ctx.fill();
    // Moss blanket and mushrooms.
    ctx.fillStyle='#5f9a48';ctx.beginPath();ctx.ellipse(s*.1,-s*.58,s*.52,s*.15,-.05,Math.PI,Math.PI*2);ctx.fill();for(let k=0;k<6;k++){ctx.beginPath();ctx.arc(-s*.36+k*s*.18,-s*.58+Math.sin(k*2)*s*.02,s*.08,0,7);ctx.fill();}
    for(const[mx,mh]of[[-.05,.2],[.22,.15]]){ctx.fillStyle='#f3ead8';ctx.fillRect(mx*s-s*.025,-s*.62-mh*s,s*.05,mh*s);ctx.fillStyle='#e0473a';ctx.beginPath();ctx.ellipse(mx*s,-s*.62-mh*s,s*.1,s*.065,0,Math.PI,Math.PI*2);ctx.fill();ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(mx*s-s*.04,-s*.65-mh*s,Math.max(.6,s*.018),0,7);ctx.arc(mx*s+s*.03,-s*.66-mh*s,Math.max(.6,s*.015),0,7);ctx.fill();}
    leg4(s,-.62,-.02,.6,.25,t*sp+Math.PI*1.5,fur,dark);leg4(s,.38,-.02,.6,.26,t*sp+Math.PI*.5,fur,dark);
    // Big round head.
    ctx.fillStyle=fur;ctx.beginPath();ctx.arc(-s*.84,-s*.38,s*.34,0,7);ctx.fill();
    for(const ex of[-.66,-1.02]){ctx.fillStyle=fur;ctx.beginPath();ctx.arc(ex*s,-s*.68,s*.11,0,7);ctx.fill();ctx.fillStyle='#d9a07a';ctx.beginPath();ctx.arc(ex*s,-s*.68,s*.055,0,7);ctx.fill();}
    ctx.fillStyle=muzzle;ctx.beginPath();ctx.ellipse(-s*1.1,-s*.27,s*.17,s*.13,0,0,7);ctx.fill();
    ctx.fillStyle='#1d120b';ctx.beginPath();ctx.ellipse(-s*1.22,-s*.33,s*.07,s*.05,0,0,7);ctx.fill();
    ctx.strokeStyle='#1d120b';ctx.lineWidth=Math.max(1,s*.035);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-s*1.2,-s*.2);ctx.quadraticCurveTo(-s*1.1,-s*.24,-s*1.0,-s*.19);ctx.stroke();
    eye(-s*.94,-s*.46,s*.11,t,{mood:'angry',iris:'#6b3a12',lid:fur,line:'#2a170b',seed:5});eye(-s*.72,-s*.48,s*.1,t,{mood:'angry',iris:'#6b3a12',lid:fur,line:'#2a170b',seed:5});
  }
  function bus(s,t){
    shadow(s,1.6);ctx.scale(.82,.82);ctx.translate(0,Math.sin(t*18)*s*.01);
    const beam=ctx.createLinearGradient(-s*1.6,0,-s*2.5,0);beam.addColorStop(0,'rgba(255,240,170,.35)');beam.addColorStop(1,'rgba(255,240,170,0)');ctx.fillStyle=beam;ctx.beginPath();ctx.moveTo(-s*1.58,-s*.02);ctx.lineTo(-s*2.5,-s*.25);ctx.lineTo(-s*2.5,s*.3);ctx.lineTo(-s*1.58,s*.12);ctx.closePath();ctx.fill();
    ctx.fillStyle='#f2b134';ctx.beginPath();ctx.roundRect(-s*1.6,-s*.8,s*3.2,s*1.1,s*.14);ctx.fill();
    const sh=ctx.createLinearGradient(0,-s*.8,0,s*.3);sh.addColorStop(0,'rgba(255,255,255,.3)');sh.addColorStop(.5,'rgba(255,255,255,0)');sh.addColorStop(1,'rgba(0,0,0,.25)');ctx.fillStyle=sh;ctx.fill();
    ctx.fillStyle='#2b2b2b';ctx.fillRect(-s*1.6,-s*.06,s*3.2,s*.07);
    ctx.fillStyle='#24384a';ctx.beginPath();ctx.roundRect(-s*1.55,-s*.68,s*.42,s*.5,s*.06);ctx.fill();for(let i=0;i<6;i++){ctx.beginPath();ctx.roundRect(-s*1.0+i*s*.42,-s*.66,s*.34,s*.32,s*.04);ctx.fill();}
    ctx.fillStyle='rgba(200,230,255,.3)';for(let i=0;i<6;i++)ctx.fillRect(-s*.98+i*s*.42,-s*.64,s*.08,s*.28);
    ctx.fillStyle='#fff3b0';ctx.beginPath();ctx.ellipse(-s*1.57,s*.12,s*.05,s*.07,0,0,7);ctx.fill();ctx.fillStyle='#d0312d';ctx.fillRect(s*1.54,s*.05,s*.06,s*.14);
    for(const wx of[-1.05,1.05]){ctx.fillStyle='#16191d';ctx.beginPath();ctx.arc(wx*s,s*.32,s*.26,0,7);ctx.fill();ctx.fillStyle='#9aa3ab';ctx.beginPath();ctx.arc(wx*s,s*.32,s*.12,0,7);ctx.fill();ctx.strokeStyle='#5d656c';ctx.lineWidth=1;for(let k=0;k<5;k++){const a=-t*16+k*1.2566;ctx.beginPath();ctx.moveTo(wx*s,s*.32);ctx.lineTo(wx*s+Math.cos(a)*s*.12,s*.32+Math.sin(a)*s*.12);ctx.stroke();}}
  }
  // Blazeface: a grumpy burning space rock with a face, trailing fire.
  function meteor(s,t){
    shadow(s,.8);
    ctx.save();ctx.rotate(-.55);const fl=1+Math.sin(t*30)*.08,tail=ctx.createLinearGradient(0,0,s*2.8*fl,0);tail.addColorStop(0,'rgba(255,236,150,.95)');tail.addColorStop(.35,'rgba(255,130,40,.6)');tail.addColorStop(1,'rgba(255,70,20,0)');ctx.fillStyle=tail;ctx.beginPath();ctx.moveTo(0,-s*.5);ctx.quadraticCurveTo(s*1.4,-s*.3,s*2.8*fl,0);ctx.quadraticCurveTo(s*1.4,s*.3,0,s*.5);ctx.closePath();ctx.fill();
    for(let k=0;k<3;k++){const y=(k-1)*s*.28,l=s*(.9+Math.sin(t*20+k*2)*.15);ctx.fillStyle=k===1?'rgba(255,240,170,.9)':'rgba(255,150,50,.75)';ctx.beginPath();ctx.moveTo(s*.2,y-s*.12);ctx.quadraticCurveTo(s*.6,y-s*.2,s*.2+l,y);ctx.quadraticCurveTo(s*.6,y+s*.12,s*.2,y+s*.12);ctx.fill();}
    ctx.restore();
    const glow=ctx.createRadialGradient(0,0,s*.2,0,0,s*.9);glow.addColorStop(0,'rgba(255,170,60,.6)');glow.addColorStop(1,'rgba(255,120,40,0)');ctx.fillStyle=glow;ctx.beginPath();ctx.arc(0,0,s*.9,0,7);ctx.fill();
    const g=ctx.createRadialGradient(-s*.15,-s*.15,s*.05,0,0,s*.55);g.addColorStop(0,'#9a8a78');g.addColorStop(1,'#3f342c');ctx.fillStyle=g;ctx.beginPath();for(let i=0;i<9;i++){const a=i/9*Math.PI*2,r=s*(.47+((i*37)%5)*.025);ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);}ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(20,15,10,.4)';ctx.beginPath();ctx.arc(s*.24,s*.22,s*.08,0,7);ctx.arc(s*.3,-s*.18,s*.06,0,7);ctx.fill();
    ctx.strokeStyle='rgba(255,160,60,.9)';ctx.lineWidth=Math.max(1.2,s*.06);ctx.beginPath();ctx.arc(0,0,s*.5,Math.PI*1.1,Math.PI*1.9);ctx.stroke();
    eye(-s*.2,-s*.1,s*.13,t,{mood:'angry',iris:'#ff8a1e',lid:'#5a4a3c',line:'#1d140e',seed:6});eye(s*.08,-s*.12,s*.12,t,{mood:'angry',iris:'#ff8a1e',lid:'#5a4a3c',line:'#1d140e',seed:6});
    ctx.strokeStyle='#1d140e';ctx.lineWidth=Math.max(1.2,s*.055);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-s*.24,s*.2);ctx.quadraticCurveTo(-s*.08,s*.1,s*.06,s*.2);ctx.stroke();
  }
  // Ravine: a deep crack in the forest floor.
  function pit(s){
    ctx.scale(1.35,1.35);ctx.fillStyle='#4f3d2a';ctx.beginPath();ctx.ellipse(0,s*.15,s*1.15,s*.48,0,0,7);ctx.fill();
    const g=ctx.createRadialGradient(0,s*.25,s*.05,0,s*.15,s*1);g.addColorStop(0,'#050403');g.addColorStop(1,'#33261a');ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(-s*1.0,s*.1);for(let i=0;i<=10;i++){const u=i/10;ctx.lineTo(-s+u*s*2,s*(.0-Math.sin(u*Math.PI)*.28+(i%2)*.06));}for(let i=10;i>=0;i--){const u=i/10;ctx.lineTo(-s+u*s*2,s*(.22+Math.sin(u*Math.PI)*.22-(i%2)*.05));}ctx.closePath();ctx.fill();
    ctx.fillStyle='#8a8f86';for(const[x,y,r]of[[-1.05,.1,.1],[.95,.05,.12],[.3,-.3,.08],[-.4,.45,.09]]){ctx.beginPath();ctx.ellipse(x*s,y*s,r*s,r*s*.7,0,0,7);ctx.fill();}
    ctx.strokeStyle='#6aa055';ctx.lineWidth=1.5;ctx.lineCap='round';for(const x of[-.8,-.2,.5,.85]){ctx.beginPath();ctx.moveTo(x*s,-s*.32);ctx.lineTo(x*s-2,-s*.45);ctx.moveTo(x*s,-s*.32);ctx.lineTo(x*s+3,-s*.46);ctx.stroke();}
  }
  // Open manhole with its lid pushed aside and a traffic cone.
  function manhole(s,t){
    ctx.scale(1.3,1.3);ctx.fillStyle='#7d848b';ctx.beginPath();ctx.ellipse(0,s*.15,s*.82,s*.36,0,0,7);ctx.fill();
    ctx.fillStyle='#0b0d10';ctx.beginPath();ctx.ellipse(0,s*.17,s*.68,s*.28,0,0,7);ctx.fill();
    ctx.strokeStyle='rgba(200,200,200,.35)';ctx.lineWidth=1;for(let i=0;i<2;i++){const y=-((t*14+i*12)%(s*.9));ctx.globalAlpha=Math.max(0,.5+y/(s*1.8));ctx.beginPath();ctx.moveTo(-s*.1+i*s*.2,s*.1+y);ctx.quadraticCurveTo(s*.05+i*s*.2,y,-s*.05+i*s*.2,-s*.1+y);ctx.stroke();}ctx.globalAlpha=1;
    ctx.fillStyle='#5c6268';ctx.beginPath();ctx.ellipse(s*.95,s*.32,s*.55,s*.22,.1,0,7);ctx.fill();ctx.strokeStyle='#454a50';ctx.lineWidth=1;for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(s*.95+i*s*.18,s*.16);ctx.lineTo(s*.95+i*s*.18,s*.48);ctx.stroke();}
    ctx.save();ctx.translate(-s*.95,s*.3);ctx.fillStyle='#ff7a1a';ctx.beginPath();ctx.moveTo(-s*.2,0);ctx.lineTo(-s*.06,-s*.7);ctx.lineTo(s*.06,-s*.7);ctx.lineTo(s*.2,0);ctx.closePath();ctx.fill();ctx.fillStyle='#fff';ctx.fillRect(-s*.13,-s*.42,s*.26,s*.1);ctx.fillStyle='#2b2b2b';ctx.fillRect(-s*.28,-s*.02,s*.56,s*.08);ctx.restore();
  }
  // ---------- Trick pairs: the real one has a giveaway (eyes and a shaking rattle, open shiny jaws, sparks and a blinking light) ----------
  function coil(s,t,live){
    ctx.scale(1.15,1.15);shadow(s,.95);ctx.lineCap='round';
    const col=live?['#a87c42','#c79a5a']:['rgba(236,224,196,.85)','rgba(214,200,168,.85)'];
    for(let i=0;i<3;i++){const rx=s*(.85-i*.25),ry=s*(.38-i*.1),y=s*(.25-i*.12);ctx.strokeStyle=col[i%2];ctx.lineWidth=Math.max(2,s*(.24-i*.03));ctx.beginPath();ctx.ellipse(0,y,rx,ry,0,0,7);ctx.stroke();
      if(live){ctx.fillStyle='#5a3d1e';for(let k=0;k<7;k++){const a=k/7*Math.PI*2+i,px=Math.cos(a)*rx,py=y+Math.sin(a)*ry,d=s*.06;ctx.beginPath();ctx.moveTo(px-d,py);ctx.lineTo(px,py-d*.7);ctx.lineTo(px+d,py);ctx.lineTo(px,py+d*.7);ctx.closePath();ctx.fill();}}
      else{ctx.strokeStyle='rgba(150,130,100,.5)';ctx.lineWidth=.8;for(let k=0;k<10;k++){const a=k/10*Math.PI*2,px=Math.cos(a)*rx,py=y+Math.sin(a)*ry;ctx.beginPath();ctx.moveTo(px-2,py-2);ctx.lineTo(px+2,py+2);ctx.stroke();}}}
    if(live){
      const sway=Math.sin(t*3)*s*.06,hx=-s*.32+sway,hy=-s*.6;ctx.strokeStyle='#a87c42';ctx.lineWidth=Math.max(2,s*.2);ctx.beginPath();ctx.moveTo(0,s*.05);ctx.quadraticCurveTo(s*.15,-s*.35,hx+s*.07,hy+s*.03);ctx.stroke();
      ctx.fillStyle='#b88a4c';ctx.beginPath();ctx.ellipse(hx,hy,s*.24,s*.17,-.15,0,7);ctx.fill();
      ctx.fillStyle='#6b4a22';for(const ex of[-.1,.07]){ctx.beginPath();ctx.moveTo(hx+ex*s-s*.04,hy-s*.12);ctx.lineTo(hx+ex*s+s*.02,hy-s*.28);ctx.lineTo(hx+ex*s+s*.05,hy-s*.11);ctx.closePath();ctx.fill();}
      eye(hx-s*.1,hy-s*.04,s*.09,t,{mood:'angry',iris:'#f2c43a',slit:true,lid:'#b88a4c',line:'#4a3018',seed:7});eye(hx+s*.07,hy-s*.05,s*.08,t,{mood:'angry',iris:'#f2c43a',slit:true,lid:'#b88a4c',line:'#4a3018',seed:7});
      if(Math.sin(t*7)>0){ctx.strokeStyle='#e0304a';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(hx-s*.22,hy+s*.05);ctx.lineTo(hx-s*.36,hy+s*.05);ctx.lineTo(hx-s*.42,hy);ctx.moveTo(hx-s*.36,hy+s*.05);ctx.lineTo(hx-s*.42,hy+s*.1);ctx.stroke();}
      const rx=s*.7+Math.sin(t*60)*1.5,ry=-s*.2;ctx.fillStyle='#ead7ae';for(let k=0;k<4;k++){ctx.beginPath();ctx.ellipse(rx+k*s*.02,ry-k*s*.08,s*.06,s*.045,0,0,7);ctx.fill();}
      ctx.strokeStyle='rgba(255,240,200,.75)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(rx+s*.12,ry-s*.2);ctx.lineTo(rx+s*.22,ry-s*.26);ctx.moveTo(rx+s*.13,ry-s*.08);ctx.lineTo(rx+s*.24,ry-s*.08);ctx.stroke();
    }else{ctx.strokeStyle=col[0];ctx.lineWidth=Math.max(2,s*.16);ctx.beginPath();ctx.moveTo(s*.5,s*.25);ctx.quadraticCurveTo(s*.9,s*.42,s*1.05,s*.3);ctx.stroke();}
  }
  function bearTrap(s,t,live){
    shadow(s,1);ctx.scale(1.15,1.15);const metal=live?'#9aa3ab':'#8a5a3a',dark=live?'#5b636b':'#5e3a22';
    ctx.fillStyle=dark;ctx.beginPath();ctx.ellipse(0,s*.25,s*.35,s*.15,0,0,7);ctx.fill();
    ctx.strokeStyle=dark;ctx.lineWidth=1.5;for(let k=0;k<4;k++){ctx.beginPath();ctx.ellipse(s*(.45+k*.15),s*.32,s*.07,s*.04,0,0,7);ctx.stroke();}
    if(live){
      for(const side of[-1,1]){const a0=side<0?Math.PI:0;ctx.strokeStyle=metal;ctx.lineWidth=Math.max(2,s*.08);ctx.beginPath();ctx.ellipse(0,s*.2,s*.85,s*.38,0,a0,a0+Math.PI);ctx.stroke();ctx.fillStyle='#dde2e6';for(let k=1;k<8;k++){const a=a0+k/8*Math.PI,px=Math.cos(a)*s*.85,py=s*.2+Math.sin(a)*s*.38;ctx.beginPath();ctx.moveTo(px-s*.05,py);ctx.lineTo(px-Math.cos(a)*s*.1,py-s*.15);ctx.lineTo(px+s*.05,py);ctx.closePath();ctx.fill();}}
      ctx.fillStyle='#b7bec5';ctx.beginPath();ctx.ellipse(0,s*.2,s*.22,s*.1,0,0,7);ctx.fill();
      if(Math.sin(t*4)>.6){ctx.fillStyle='rgba(255,255,255,.95)';ctx.beginPath();ctx.arc(-s*.55,-s*.08,Math.max(1.2,s*.05),0,7);ctx.fill();}
    }else{
      ctx.strokeStyle=metal;ctx.lineWidth=Math.max(2,s*.08);ctx.beginPath();ctx.ellipse(0,s*.05,s*.55,s*.45,0,Math.PI,Math.PI*2);ctx.stroke();
      ctx.fillStyle=metal;for(let k=1;k<7;k++){const px=-s*.5+k*s*.14;ctx.beginPath();ctx.moveTo(px-s*.05,s*.05);ctx.lineTo(px,-s*.08+(k%2)*s*.06);ctx.lineTo(px+s*.05,s*.05);ctx.closePath();ctx.fill();}
      ctx.fillStyle='rgba(120,60,20,.7)';for(const[x,y]of[[-.35,-.25],[.3,-.2],[0,-.38]]){ctx.beginPath();ctx.arc(x*s,y*s,s*.06,0,7);ctx.fill();}
      ctx.strokeStyle='#6aa055';ctx.lineWidth=1.5;for(const x of[-.2,.1,.35]){ctx.beginPath();ctx.moveTo(x*s,s*.25);ctx.lineTo(x*s+2,-s*.3);ctx.stroke();}
    }
  }
  function satellite(s,t,live){
    shadow(s,.9);ctx.save();ctx.rotate(live?t*1.4:.35);
    for(const x0 of[-s*1.1,s*.3]){ctx.fillStyle=live?'#2f5fa8':'#3a4150';ctx.fillRect(x0,-s*.22,s*.8,s*.44);ctx.strokeStyle=live?'#8fb8ff':'#59606b';ctx.lineWidth=1;ctx.beginPath();for(let k=1;k<4;k++){ctx.moveTo(x0+k*s*.2,-s*.22);ctx.lineTo(x0+k*s*.2,s*.22);}ctx.moveTo(x0,0);ctx.lineTo(x0+s*.8,0);ctx.stroke();}
    if(live){ctx.fillStyle='#16233c';ctx.beginPath();ctx.moveTo(s*.75,-s*.22);ctx.lineTo(s*1.1,-s*.22);ctx.lineTo(s*1.1,s*.05);ctx.closePath();ctx.fill();}
    ctx.fillStyle=live?'#d6a84a':'#6d6252';ctx.fillRect(-s*.3,-s*.3,s*.6,s*.6);ctx.strokeStyle='rgba(0,0,0,.3)';ctx.strokeRect(-s*.3,-s*.3,s*.6,s*.6);
    ctx.strokeStyle=live?'#e8edf4':'#777';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(0,-s*.3);ctx.lineTo(0,-s*.55);ctx.stroke();ctx.beginPath();ctx.arc(0,-s*.6,s*.12,Math.PI*.1,Math.PI*.9,true);ctx.stroke();
    if(live&&Math.sin(t*9)>0){ctx.fillStyle='#ff3b30';ctx.shadowColor='#ff3b30';ctx.shadowBlur=10;ctx.beginPath();ctx.arc(s*.18,-s*.18,Math.max(1.5,s*.07),0,7);ctx.fill();ctx.shadowBlur=0;}
    ctx.restore();
    if(live){ctx.strokeStyle='#ffe08a';ctx.lineWidth=1.2;for(let i=0;i<4;i++){const a=t*20+i*1.6,l=s*(.25+((t*6+i)%1)*.35),ox=Math.cos(t*1.4)*s*.9,oy=Math.sin(t*1.4)*s*.9;ctx.beginPath();ctx.moveTo(ox,oy);ctx.lineTo(ox+Math.cos(a)*l,oy+Math.sin(a)*l);ctx.stroke();}}
  }
  // ---------- Friends: touch them for help. A green glow and a plus sign mark them as friendly. ----------
  function friendGlow(s,t){const g=ctx.createRadialGradient(0,s*.5,0,0,s*.5,s*1.5);g.addColorStop(0,'rgba(150,255,170,.5)');g.addColorStop(1,'rgba(150,255,170,0)');ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(0,s*.5,s*1.5,s*.55,0,0,7);ctx.fill();const y=-s*1.45+Math.sin(t*3)*s*.08;ctx.fillStyle='#7cf29a';ctx.strokeStyle='rgba(20,60,30,.6)';ctx.lineWidth=1;ctx.beginPath();ctx.rect(-s*.06,y-s*.18,s*.12,s*.36);ctx.rect(-s*.18,y-s*.06,s*.36,s*.12);ctx.fill();}
  // Dunewalker: a kind camel with long lashes, a woven saddle blanket and a water flask.
  function camel(s,t){
    shadow(s,1.3);const col='#d3a466',dark='#a87a40',light='#ecc996',sp=5;
    ctx.translate(0,bob(t,sp,.03,s));
    leg4(s,-.45,-.1,.72,.11,t*sp+Math.PI*.5,dark,'#7a5428');leg4(s,.45,-.1,.72,.11,t*sp+Math.PI*1.5,dark,'#7a5428');
    ctx.strokeStyle=dark;ctx.lineWidth=Math.max(1.5,s*.05);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(s*.75,-s*.25);ctx.quadraticCurveTo(s*.92,-s*.05+Math.sin(t*4)*s*.04,s*.86,s*.12);ctx.stroke();
    ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(0,-s*.22,s*.78,s*.3,0,0,7);ctx.fill();
    ctx.beginPath();ctx.ellipse(-s*.22,-s*.46,s*.24,s*.26,0,Math.PI,Math.PI*2);ctx.ellipse(s*.3,-s*.46,s*.24,s*.26,0,Math.PI,Math.PI*2);ctx.fill();
    ctx.fillStyle=light;ctx.beginPath();ctx.ellipse(-s*.1,-s*.08,s*.5,s*.1,0,0,7);ctx.fill();
    // Saddle blanket with a zigzag and a flask.
    ctx.fillStyle='#c0392b';ctx.beginPath();ctx.roundRect(-s*.02,-s*.5,s*.18,s*.36,s*.03);ctx.fill();ctx.fillStyle='#f2c14e';for(let k=0;k<3;k++){ctx.beginPath();ctx.moveTo(-s*.02,-s*.42+k*s*.11);ctx.lineTo(s*.07,-s*.37+k*s*.11);ctx.lineTo(s*.16,-s*.42+k*s*.11);ctx.lineTo(s*.16,-s*.39+k*s*.11);ctx.lineTo(s*.07,-s*.34+k*s*.11);ctx.lineTo(-s*.02,-s*.39+k*s*.11);ctx.fill();}
    ctx.fillStyle='#3a8fd0';ctx.beginPath();ctx.ellipse(s*.34,-s*.12,s*.1,s*.13,0,0,7);ctx.fill();ctx.fillStyle='#2a6a9e';ctx.fillRect(s*.31,-s*.29,s*.06,s*.06);
    leg4(s,-.55,-.1,.72,.12,t*sp+Math.PI*1.5,col,dark);leg4(s,.35,-.1,.72,.12,t*sp+Math.PI*.5,col,dark);
    // Neck swaying, head with a big smile.
    const nod=Math.sin(t*sp)*s*.03;ctx.strokeStyle=col;ctx.lineWidth=Math.max(3,s*.2);ctx.beginPath();ctx.moveTo(-s*.62,-s*.2);ctx.quadraticCurveTo(-s*1.0,-s*.35,-s*.9,-s*.78+nod);ctx.stroke();
    ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(-s*.98,-s*.84+nod,s*.26,s*.17,-.15,0,7);ctx.fill();ctx.beginPath();ctx.ellipse(-s*1.18,-s*.78+nod,s*.13,s*.11,0,0,7);ctx.fill();
    ctx.fillStyle=dark;ctx.beginPath();ctx.ellipse(-s*.78,-s*.98+nod,s*.05,s*.08,-.4,0,7);ctx.fill();
    ctx.fillStyle='#5a3a1a';ctx.beginPath();ctx.arc(-s*1.26,-s*.81+nod,Math.max(.7,s*.022),0,7);ctx.fill();
    ctx.strokeStyle='#5a3a1a';ctx.lineWidth=Math.max(1,s*.035);ctx.lineCap='round';ctx.beginPath();ctx.arc(-s*1.12,-s*.76+nod,s*.08,.3,2.4);ctx.stroke();
    eye(-s*.96,-s*.9+nod,s*.1,t,{mood:'happy',iris:'#6b4220',lid:col,line:'#4a2e14',lashes:true,seed:8});
  }
  // Glimmerhorn: a gentle forest deer whose antlers grow little glowing leaf buds.
  function deer(s,t){
    shadow(s,1.15);const col='#c08452',dark='#8f5c31',cream='#f6ead6',sp=6;
    ctx.translate(0,bob(t,sp,.035,s));
    leg4(s,-.42,-.05,.66,.08,t*sp+Math.PI*.5,dark,'#3a2614');leg4(s,.42,-.05,.66,.08,t*sp+Math.PI*1.5,dark,'#3a2614');
    ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(0,-s*.16,s*.66,s*.27,0,0,7);ctx.fill();
    ctx.fillStyle=cream;ctx.beginPath();ctx.ellipse(-s*.05,-s*.03,s*.45,s*.09,0,0,7);ctx.fill();
    ctx.save();ctx.translate(s*.64,-s*.3);ctx.rotate(-.6+Math.max(0,Math.sin(t*5))*.5);ctx.fillStyle=cream;ctx.beginPath();ctx.ellipse(s*.06,0,s*.11,s*.07,0,0,7);ctx.fill();ctx.restore();
    for(const[x,y]of[[-.2,-.3],[.1,-.33],[.35,-.26],[-.05,-.22],[.22,-.17],[.45,-.18]]){ctx.beginPath();ctx.arc(x*s,y*s,Math.max(.8,s*.035),0,7);ctx.fill();}
    leg4(s,-.52,-.05,.66,.085,t*sp+Math.PI*1.5,col,dark);leg4(s,.32,-.05,.66,.085,t*sp+Math.PI*.5,col,dark);
    const nod=Math.sin(t*sp)*s*.025;ctx.strokeStyle=col;ctx.lineWidth=Math.max(3,s*.16);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-s*.48,-s*.25);ctx.lineTo(-s*.72,-s*.64+nod);ctx.stroke();
    // Antlers with glowing buds.
    ctx.strokeStyle='#7a5530';ctx.lineWidth=Math.max(1.3,s*.05);ctx.beginPath();ctx.moveTo(-s*.76,-s*.82+nod);ctx.lineTo(-s*.7,-s*1.2+nod);ctx.moveTo(-s*.72,-s*1.02+nod);ctx.lineTo(-s*.55,-s*1.12+nod);ctx.moveTo(-s*.9,-s*.8+nod);ctx.lineTo(-s*.98,-s*1.12+nod);ctx.moveTo(-s*.95,-s*1.0+nod);ctx.lineTo(-s*1.1,-s*1.06+nod);ctx.stroke();
    const pulse=.6+.4*Math.sin(t*4);for(const[x,y]of[[-.7,-1.22],[-.54,-1.13],[-.98,-1.14],[-1.11,-1.07]]){ctx.fillStyle=`rgba(170,255,140,${pulse})`;ctx.beginPath();ctx.ellipse(x*s,y*s+nod,s*.05,s*.03,-.6,0,7);ctx.fill();}
    ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(-s*.86,-s*.7+nod,s*.22,s*.15,-.3,0,7);ctx.fill();ctx.fillStyle=cream;ctx.beginPath();ctx.ellipse(-s*1.0,-s*.62+nod,s*.1,s*.07,-.3,0,7);ctx.fill();
    ctx.fillStyle=dark;ctx.beginPath();ctx.ellipse(-s*.64,-s*.84+nod,s*.11,s*.05,-.8,0,7);ctx.fill();
    ctx.fillStyle='#2b1d12';ctx.beginPath();ctx.arc(-s*1.07,-s*.64+nod,Math.max(1,s*.035),0,7);ctx.fill();
    ctx.strokeStyle='#4a2e14';ctx.lineWidth=Math.max(1,s*.03);ctx.beginPath();ctx.arc(-s*.98,-s*.6+nod,s*.05,.4,2.2);ctx.stroke();
    eye(-s*.84,-s*.74+nod,s*.095,t,{mood:'happy',iris:'#4a2a12',lid:col,line:'#3a2410',lashes:true,seed:9});
  }
  // Biscuit: a happy city dog with one floppy ear, a wagging tail, a red collar and a gold tag.
  function dog(s,t){
    shadow(s,1.05);const col='#e0aa58',dark='#b07d32',cream='#f6e2b8',sp=10;
    ctx.translate(0,bob(t,sp,.05,s));
    leg4(s,-.4,-.02,.58,.12,t*sp+Math.PI*.5,dark,'#7a5420');leg4(s,.4,-.02,.58,.12,t*sp+Math.PI*1.5,dark,'#7a5420');
    ctx.save();ctx.translate(s*.56,-s*.22);ctx.rotate(-.9+Math.sin(t*22)*.5);ctx.strokeStyle=col;ctx.lineWidth=Math.max(2,s*.11);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(s*.15,-s*.15,s*.35,-s*.1);ctx.stroke();ctx.restore();
    ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(0,-s*.13,s*.6,s*.28,0,0,7);ctx.fill();ctx.fillStyle=cream;ctx.beginPath();ctx.ellipse(-s*.22,-s*.02,s*.32,s*.12,0,0,7);ctx.fill();
    ctx.fillStyle=dark;ctx.beginPath();ctx.ellipse(s*.2,-s*.26,s*.16,s*.1,.2,0,7);ctx.fill();
    leg4(s,-.5,-.02,.58,.125,t*sp+Math.PI*1.5,col,cream);leg4(s,.3,-.02,.58,.125,t*sp+Math.PI*.5,col,cream);
    ctx.fillStyle=col;ctx.beginPath();ctx.arc(-s*.68,-s*.44,s*.27,0,7);ctx.fill();ctx.fillStyle=cream;ctx.beginPath();ctx.ellipse(-s*.9,-s*.34,s*.17,s*.12,0,0,7);ctx.fill();
    ctx.fillStyle='#1b1410';ctx.beginPath();ctx.ellipse(-s*1.05,-s*.4,s*.065,s*.05,0,0,7);ctx.fill();
    ctx.strokeStyle='#1b1410';ctx.lineWidth=Math.max(1,s*.035);ctx.lineCap='round';ctx.beginPath();ctx.arc(-s*.93,-s*.3,s*.08,.3,2.5);ctx.stroke();
    ctx.fillStyle='#ef7a8c';ctx.beginPath();ctx.ellipse(-s*.9,-s*.2+Math.sin(t*12)*s*.02,s*.05,s*.08,0,0,7);ctx.fill();
    ctx.save();ctx.translate(-s*.55,-s*.62);ctx.rotate(.5+Math.sin(t*sp)*.25);ctx.fillStyle=dark;ctx.beginPath();ctx.ellipse(0,s*.14,s*.09,s*.2,0,0,7);ctx.fill();ctx.restore();
    ctx.save();ctx.translate(-s*.8,-s*.66);ctx.rotate(-.3);ctx.fillStyle=dark;ctx.beginPath();ctx.moveTo(-s*.06,0);ctx.lineTo(0,-s*.2);ctx.lineTo(s*.07,0);ctx.closePath();ctx.fill();ctx.restore();
    ctx.strokeStyle='#d0312d';ctx.lineWidth=Math.max(2,s*.07);ctx.beginPath();ctx.arc(-s*.62,-s*.4,s*.23,.9,2.2);ctx.stroke();ctx.fillStyle='#f2c14e';ctx.beginPath();ctx.arc(-s*.7,-s*.14,Math.max(1.2,s*.05),0,7);ctx.fill();
    eye(-s*.78,-s*.52,s*.11,t,{mood:'happy',iris:'#5a3412',lid:col,line:'#3a240c',seed:10});
  }
  function station(s,t){
    ctx.scale(1.2,1.2);
    ctx.strokeStyle='#cfd8e6';ctx.lineWidth=Math.max(2,s*.09);ctx.beginPath();ctx.ellipse(0,0,s*.95,s*.32,0,0,7);ctx.stroke();
    ctx.lineWidth=1;for(let k=0;k<6;k++){const a=k/6*Math.PI*2+t*.8;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.cos(a)*s*.95,Math.sin(a)*s*.32);ctx.stroke();}
    for(const x0 of[-s*1.2,s*.35]){ctx.fillStyle='#2f5fa8';ctx.fillRect(x0,-s*.78,s*.85,s*.2);ctx.strokeStyle='#8fb8ff';ctx.beginPath();for(let k=1;k<4;k++){ctx.moveTo(x0+k*s*.21,-s*.78);ctx.lineTo(x0+k*s*.21,-s*.58);}ctx.stroke();}
    ctx.strokeStyle='#cfd8e6';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-s*.35,-s*.68);ctx.lineTo(s*.35,-s*.68);ctx.stroke();
    const g=ctx.createLinearGradient(-s*.2,0,s*.2,0);g.addColorStop(0,'#b9c3d1');g.addColorStop(.5,'#f4f7fb');g.addColorStop(1,'#9aa6b6');ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(-s*.2,-s*.62,s*.4,s*1.05,s*.14);ctx.fill();
    ctx.fillStyle='#ffd77a';for(const y of[-.4,-.15,.1]){ctx.beginPath();ctx.arc(0,y*s,Math.max(1.2,s*.05),0,7);ctx.fill();}
    if(Math.sin(t*5)>0){ctx.fillStyle='#5cff8a';ctx.shadowColor='#5cff8a';ctx.shadowBlur=10;ctx.beginPath();ctx.arc(0,-s*.68,Math.max(1.5,s*.06),0,7);ctx.fill();ctx.shadowBlur=0;}
  }
  // A live bomb has a burning, sparking fuse. A fake bomb (a dud) has an unlit fuse.
  function bomb(s,t,lit){
    shadow(s,.85);
    const g=ctx.createRadialGradient(-s*.25,-s*.3,s*.08,0,0,s*.78);g.addColorStop(0,lit?'#6a6f7a':'#5d6066');g.addColorStop(.45,'#2a2d33');g.addColorStop(1,'#0d0e11');ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,s*.72,0,7);ctx.fill();
    ctx.fillStyle='#3d4048';ctx.fillRect(-s*.18,-s*.86,s*.36,s*.2);ctx.fillStyle='#55585f';ctx.fillRect(-s*.18,-s*.86,s*.36,s*.05);
    ctx.strokeStyle='#b89a6a';ctx.lineWidth=Math.max(1.5,s*.07);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(0,-s*.86);ctx.quadraticCurveTo(s*.1,-s*1.15,s*.38,-s*1.12);ctx.stroke();
    if(lit){const fl=.7+Math.sin(t*40)*.3,gx=s*.4,gy=-s*1.13,glow=ctx.createRadialGradient(gx,gy,0,gx,gy,s*.4*fl);glow.addColorStop(0,'rgba(255,250,200,1)');glow.addColorStop(.35,'rgba(255,170,60,.85)');glow.addColorStop(1,'rgba(255,90,30,0)');ctx.fillStyle=glow;ctx.beginPath();ctx.arc(gx,gy,s*.4*fl,0,7);ctx.fill();ctx.strokeStyle='#ffd27a';ctx.lineWidth=1;for(let i=0;i<5;i++){const a=t*25+i*1.3,l=s*(.2+((t*7+i)%1)*.25);ctx.beginPath();ctx.moveTo(gx,gy);ctx.lineTo(gx+Math.cos(a)*l,gy+Math.sin(a)*l);ctx.stroke();}}
    else{ctx.fillStyle='#2b2b2b';ctx.beginPath();ctx.arc(s*.38,-s*1.12,Math.max(1.2,s*.05),0,7);ctx.fill();}
    ctx.fillStyle='rgba(255,255,255,.28)';ctx.beginPath();ctx.ellipse(-s*.28,-s*.32,s*.16,s*.09,-.6,0,7);ctx.fill();
  }

  // ---------- Food (trick food is spoiled: brown spots and a fly) ----------
  function drawFood(o){
    const s=U()*o.r*1.12,type=o.foodType||worlds[game.world].foods[0],t=game.total+o.phase;
    ctx.save();ctx.translate(o.x*W,o.y*H);ctx.fillStyle='rgba(18,28,34,.22)';ctx.beginPath();ctx.ellipse(0,s*.9,s*.8,s*.2,0,0,7);ctx.fill();ctx.translate(0,Math.sin(t*3)*s*.06);
    const rg=(c1,c2,r)=>{const g=ctx.createRadialGradient(-r*.35,-r*.35,r*.1,0,0,r);g.addColorStop(0,c1);g.addColorStop(1,c2);return g;};
    const shine=(x,y,rx,ry)=>{ctx.fillStyle='rgba(255,255,255,.45)';ctx.beginPath();ctx.ellipse(x*s,y*s,rx*s,ry*s,-.6,0,7);ctx.fill();};
    const leaf=(x,y,rot,len)=>{ctx.save();ctx.translate(x*s,y*s);ctx.rotate(rot);ctx.fillStyle='#5f9a3e';ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(len*s*.5,-len*s*.35,len*s,0);ctx.quadraticCurveTo(len*s*.5,len*s*.35,0,0);ctx.fill();ctx.strokeStyle='#3f6e28';ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(len*s*.9,0);ctx.stroke();ctx.restore();};
    if(type==='watermelon'){
      ctx.fillStyle='#2f6b32';ctx.beginPath();ctx.moveTo(-s*.95,-s*.1);ctx.quadraticCurveTo(0,s*1.15,s*.95,-s*.1);ctx.closePath();ctx.fill();
      ctx.fillStyle='#d9efc0';ctx.beginPath();ctx.moveTo(-s*.88,-s*.12);ctx.quadraticCurveTo(0,s*.98,s*.88,-s*.12);ctx.closePath();ctx.fill();
      const g=ctx.createLinearGradient(0,-s*.15,0,s*.7);g.addColorStop(0,'#ff5a66');g.addColorStop(1,'#d92c3a');ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(-s*.8,-s*.14);ctx.quadraticCurveTo(0,s*.84,s*.8,-s*.14);ctx.closePath();ctx.fill();
      ctx.fillStyle='#2a1d16';for(const[x,y]of[[-.45,.02],[-.15,.12],[.15,.12],[.45,.02],[0,.32],[-.28,.26],[.28,.26]]){ctx.beginPath();ctx.ellipse(x*s,y*s,s*.045,s*.075,x*.8,0,7);ctx.fill();}
    }else if(type==='cactus fruit'){
      ctx.fillStyle=rg('#ff7a9a','#8e1f3f',s*.85);ctx.beginPath();ctx.ellipse(0,s*.05,s*.62,s*.8,0,0,7);ctx.fill();
      ctx.fillStyle='#6e1430';ctx.beginPath();ctx.ellipse(0,-s*.7,s*.2,s*.07,0,0,7);ctx.fill();
      ctx.fillStyle='#ffe2a1';for(let r=0;r<3;r++)for(let c=0;c<3;c++){const x=(c-1)*.3+(r%2)*.12-.06,y=(r-1)*.42+.05;ctx.beginPath();ctx.arc(x*s,y*s,Math.max(.8,s*.035),0,7);ctx.arc(x*s+1.5,y*s+1,Math.max(.6,s*.025),0,7);ctx.fill();}
      shine(-.25,-.3,.12,.22);
    }else if(type==='berries'){
      for(const[x,y]of[[-.4,.2],[.38,.22],[0,.3],[-.2,-.18],[.22,-.15]]){ctx.fillStyle=rg('#6f84c9','#1f2550',s*.42);ctx.save();ctx.translate(x*s,y*s);ctx.beginPath();ctx.arc(0,0,s*.36,0,7);ctx.fill();ctx.strokeStyle='#141836';ctx.lineWidth=1;ctx.beginPath();for(let k=0;k<5;k++){const a=k*1.2566;ctx.moveTo(0,-s*.22);ctx.lineTo(Math.cos(a)*s*.07,-s*.22+Math.sin(a)*s*.07);}ctx.stroke();ctx.fillStyle='rgba(220,230,255,.35)';ctx.beginPath();ctx.ellipse(-s*.12,-s*.08,s*.08,s*.05,-.6,0,7);ctx.fill();ctx.restore();}
      leaf(.1,-.5,-.5,.75);
    }else if(type==='apple'){
      ctx.fillStyle=rg('#ff7b63','#a81e1e',s*.95);ctx.beginPath();ctx.moveTo(0,-s*.55);ctx.bezierCurveTo(s*.5,-s*.85,s*.95,-s*.35,s*.75,s*.25);ctx.bezierCurveTo(s*.6,s*.75,s*.2,s*.85,0,s*.7);ctx.bezierCurveTo(-s*.2,s*.85,-s*.6,s*.75,-s*.75,s*.25);ctx.bezierCurveTo(-s*.95,-s*.35,-s*.5,-s*.85,0,-s*.55);ctx.fill();
      ctx.strokeStyle='rgba(255,210,120,.25)';ctx.lineWidth=1.2;for(const x of[-.35,.3]){ctx.beginPath();ctx.moveTo(x*s,-s*.4);ctx.quadraticCurveTo(x*s*1.3,s*.1,x*s*.8,s*.55);ctx.stroke();}
      ctx.strokeStyle='#5b3a1e';ctx.lineWidth=Math.max(1.5,s*.07);ctx.lineCap='round';ctx.beginPath();ctx.moveTo(0,-s*.5);ctx.quadraticCurveTo(s*.03,-s*.8,s*.12,-s*.95);ctx.stroke();leaf(.1,-.75,-.4,.6);shine(-.35,-.25,.14,.24);
    }else if(type==='sandwich'){
      ctx.fillStyle='#e2b66f';ctx.beginPath();ctx.roundRect(-s*.9,s*.22,s*1.8,s*.36,s*.12);ctx.fill();ctx.strokeStyle='#a8722f';ctx.lineWidth=1.2;ctx.stroke();
      ctx.fillStyle='#7bbf45';ctx.beginPath();ctx.moveTo(-s*.95,s*.22);for(let i=0;i<=8;i++)ctx.lineTo(-s*.95+i*s*.2375,s*(.14+(i%2)*.12));ctx.lineTo(s*.95,s*.3);ctx.lineTo(-s*.95,s*.3);ctx.fill();
      ctx.fillStyle='#e04a3c';ctx.fillRect(-s*.78,s*.02,s*1.56,s*.14);ctx.fillStyle='#f6cf4a';ctx.beginPath();ctx.moveTo(-s*.85,-s*.04);ctx.lineTo(s*.85,-s*.04);ctx.lineTo(s*.85,s*.05);ctx.lineTo(s*.2,s*.05);ctx.lineTo(s*.1,s*.18);ctx.lineTo(0,s*.05);ctx.lineTo(-s*.85,s*.05);ctx.fill();
      const g=ctx.createLinearGradient(0,-s*.6,0,0);g.addColorStop(0,'#d99a4a');g.addColorStop(1,'#f3cf8f');ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(-s*.92,-s*.02);ctx.bezierCurveTo(-s*.9,-s*.62,s*.9,-s*.62,s*.92,-s*.02);ctx.closePath();ctx.fill();
      ctx.fillStyle='#fff3d6';for(const[x,y]of[[-.4,-.3],[0,-.42],[.38,-.28],[-.15,-.18],[.2,-.16]]){ctx.beginPath();ctx.ellipse(x*s,y*s,s*.05,s*.025,x,0,7);ctx.fill();}
    }else if(type==='orange'){
      ctx.fillStyle=rg('#ffc24d','#dd6a0c',s*.85);ctx.beginPath();ctx.arc(0,0,s*.74,0,7);ctx.fill();
      ctx.fillStyle='rgba(170,70,0,.25)';for(let i=0;i<14;i++){const a=i*2.4,r=s*(.2+(i%4)*.13);ctx.beginPath();ctx.arc(Math.cos(a)*r,Math.sin(a)*r,Math.max(.7,s*.025),0,7);ctx.fill();}
      ctx.fillStyle='#5b7a2a';ctx.beginPath();ctx.arc(0,-s*.68,s*.06,0,7);ctx.fill();leaf(.02,-.7,-.6,.55);shine(-.3,-.3,.13,.2);
    }else if(type==='starfruit'){
      const g=ctx.createRadialGradient(0,0,s*.1,0,0,s*.95);g.addColorStop(0,'#fff39a');g.addColorStop(.75,'#e9d23d');g.addColorStop(1,'#a7b72e');ctx.fillStyle=g;ctx.strokeStyle='#c8b62a';ctx.lineWidth=Math.max(2,s*.12);ctx.lineJoin='round';ctx.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?s*.42:s*.84;ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r);}ctx.closePath();ctx.stroke();ctx.fill();
      ctx.strokeStyle='rgba(150,130,20,.55)';ctx.lineWidth=1;for(let i=0;i<5;i++){const a=-Math.PI/2+i*Math.PI*2/5;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.cos(a)*s*.75,Math.sin(a)*s*.75);ctx.stroke();}
      ctx.fillStyle='#8a6a2a';ctx.beginPath();ctx.arc(0,0,s*.06,0,7);ctx.fill();
    }else{
      const g=ctx.createLinearGradient(-s*.6,-s,s*.6,s);g.addColorStop(0,'rgba(200,245,255,.95)');g.addColorStop(1,'rgba(30,140,210,.95)');ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(0,-s);ctx.bezierCurveTo(s*.25,-s*.5,s*.8,-s*.1,s*.72,s*.35);ctx.arc(0,s*.25,s*.72,0,Math.PI);ctx.bezierCurveTo(-s*.8,-s*.1,-s*.25,-s*.5,0,-s);ctx.fill();
      ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=Math.max(1.5,s*.08);ctx.lineCap='round';ctx.beginPath();ctx.arc(0,s*.25,s*.48,Math.PI*1.05,Math.PI*1.35);ctx.stroke();ctx.fillStyle='rgba(255,255,255,.9)';ctx.beginPath();ctx.arc(-s*.18,-s*.3,s*.07,0,7);ctx.fill();
    }
    if(o.kind==='fake'){
      for(const[x,y,r]of[[-.3,.1,.22],[.32,.02,.17],[.05,.36,.13]]){ctx.fillStyle='rgba(74,48,22,.88)';ctx.beginPath();ctx.ellipse(x*s,y*s,r*s,r*s*.8,x,0,7);ctx.fill();ctx.fillStyle='rgba(190,205,140,.75)';ctx.beginPath();ctx.arc(x*s-r*s*.2,y*s-r*s*.15,r*s*.35,0,7);ctx.fill();}
      const a=t*9,fx2=Math.cos(a)*s*.95,fy2=-s*.55+Math.sin(a*1.7)*s*.35,flap=Math.sin(t*60)>0?1:.4;
      ctx.fillStyle='rgba(220,235,255,.75)';ctx.beginPath();ctx.ellipse(fx2-1.5,fy2-2.5*flap,2.2,1.2,-.5,0,7);ctx.ellipse(fx2+1.5,fy2-2.5*flap,2.2,1.2,.5,0,7);ctx.fill();ctx.fillStyle='#1a1a1a';ctx.beginPath();ctx.ellipse(fx2,fy2,2.4,1.6,0,0,7);ctx.fill();
    }
    ctx.restore();
  }

  // ---------- Lightning ----------
  function drawBoltGround(o){
    const x=o.x*W,y=o.y*H,R=o.r*U(),p=Math.min(1,o.t/o.warn);ctx.save();ctx.translate(x,y);
    if(o.style==='tree'){ctx.scale(1.25,1);}
    if(!o.struck){ctx.globalAlpha=.35+p*.6;ctx.strokeStyle=o.style==='beam'?'#ffb347':o.style==='tree'?'#ffffff':'#fff3a6';ctx.lineWidth=2;ctx.setLineDash([7,5]);ctx.lineDashOffset=-game.total*40;ctx.beginPath();ctx.ellipse(0,0,R,R*.42,0,0,7);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='rgba(255,236,140,.25)';ctx.beginPath();ctx.ellipse(0,0,R*p,R*.42*p,0,0,7);ctx.fill();}
    else if(!o.fake&&o.style==='lightning'){ctx.globalAlpha=Math.max(0,.6-(o.t-o.warn)*.5);ctx.fillStyle='#2a2320';ctx.beginPath();ctx.ellipse(0,0,R*.55,R*.22,0,0,7);ctx.fill();}
    ctx.restore();
  }
  // A big tree beside the ring creaks and leans, then crashes down across it (fakes sway back upright).
  function drawTree(o){
    const R=o.r*U(),bx=o.x*W+R*1.25,by=o.y*H,p=Math.min(1,o.t/o.warn),since=o.t-o.warn,tall=R*2.7;
    let ang=-(.04+p*p*.26)+Math.sin(o.t*22)*.025*p,alpha=1;
    if(o.struck){if(o.fake)ang=-.3*Math.max(0,1-since*2);else ang=-.3-(Math.PI/2-.3)*Math.min(1,since/.18);alpha=Math.max(0,1-Math.max(0,since-.7)/.4);}
    ctx.save();ctx.globalAlpha=alpha;ctx.translate(bx,by);ctx.rotate(ang);
    const g=ctx.createLinearGradient(-R*.14,0,R*.14,0);g.addColorStop(0,'#4a3220');g.addColorStop(.5,'#7a5636');g.addColorStop(1,'#3d2818');ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(-R*.17,0);ctx.lineTo(-R*.1,-tall);ctx.lineTo(R*.1,-tall);ctx.lineTo(R*.17,0);ctx.closePath();ctx.fill();
    ctx.strokeStyle='rgba(30,18,10,.5)';ctx.lineWidth=1;for(let i=1;i<6;i++){ctx.beginPath();ctx.moveTo(-R*.08,-tall*i/6);ctx.lineTo(-R*.02,-tall*i/6-R*.12);ctx.stroke();}
    for(const[y,r,c]of[[-.62,.5,'#2f6b3f'],[-.8,.42,'#3a7d4a'],[-.95,.33,'#4a8f58']]){ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(-R*r*1.4,tall*y+R*.35);ctx.lineTo(0,tall*y-R*.55);ctx.lineTo(R*r*1.4,tall*y+R*.35);ctx.closePath();ctx.fill();}
    ctx.restore();
  }
  // A steel I-beam drops from a construction crane above.
  function drawBeam(o){
    const R=o.r*U(),x=o.x*W,y=o.y*H,p=Math.min(1,o.t/o.warn),since=o.t-o.warn,land=y-R*.2,by=o.struck?land:-R+(land+R)*p*p;
    const alpha=o.struck?Math.max(0,1-Math.max(0,since-.7)/.4):1;if(alpha<=0)return;
    ctx.save();ctx.globalAlpha=alpha;
    if(!o.struck){ctx.strokeStyle='rgba(40,40,40,.7)';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x-R*.6,by-R*.12);ctx.lineTo(x,by-R*.9);ctx.lineTo(x+R*.6,by-R*.12);ctx.moveTo(x,by-R*.9);ctx.lineTo(x,by-R*1.4-H*.05*(1-p));ctx.stroke();}
    ctx.translate(x,by);ctx.rotate(o.struck?.1:Math.sin(o.t*5)*.08);
    ctx.fillStyle='#b5412f';ctx.fillRect(-R*1.15,-R*.16,R*2.3,R*.08);ctx.fillRect(-R*1.15,R*.08,R*2.3,R*.08);ctx.fillStyle='#8f3122';ctx.fillRect(-R*1.15,-R*.08,R*2.3,R*.16);
    ctx.fillStyle='#e3c9a0';for(let i=-4;i<=4;i++){ctx.beginPath();ctx.arc(i*R*.26,-R*.12,Math.max(.8,R*.025),0,7);ctx.arc(i*R*.26,R*.12,Math.max(.8,R*.025),0,7);ctx.fill();}
    ctx.restore();
  }
  // A grey boulder rolling down the mountain, kicking up a little dust, with its shadow on the ground below.
  function boulder(s,t){
    ctx.fillStyle='rgba(0,0,0,.22)';ctx.beginPath();ctx.ellipse(0,s*.95,s*.9,s*.22,0,0,7);ctx.fill();
    ctx.fillStyle='rgba(205,190,170,.45)';for(let k=0;k<3;k++){ctx.beginPath();ctx.arc(s*(.5+k*.35),-s*(.6+k*.3)+Math.sin(t*9+k)*2,s*(.25+k*.08),0,7);ctx.fill();}
    ctx.save();ctx.rotate(-t*5);const g=ctx.createRadialGradient(-s*.3,-s*.3,s*.1,0,0,s);g.addColorStop(0,'#b3a899');g.addColorStop(1,'#5b5249');ctx.fillStyle=g;
    ctx.beginPath();for(let k=0;k<9;k++){const a=k/9*Math.PI*2,r=s*(.86+.14*Math.sin(k*2.7));k?ctx.lineTo(Math.cos(a)*r,Math.sin(a)*r):ctx.moveTo(Math.cos(a)*r,Math.sin(a)*r);}ctx.closePath();ctx.fill();
    ctx.strokeStyle='rgba(50,42,36,.7)';ctx.lineWidth=Math.max(1.2,s*.07);ctx.beginPath();ctx.moveTo(-s*.4,-s*.1);ctx.lineTo(0,s*.1);ctx.lineTo(s*.35,-s*.25);ctx.moveTo(0,s*.1);ctx.lineTo(s*.05,s*.5);ctx.stroke();ctx.restore();
  }
  // Zero gravity: a soft violet glow and sparkles drifting upward.
  function drawZeroG(){
    const a=eventNow()==='zerog'?eventLevel():0;if(a<=0)return;
    ctx.fillStyle=`rgba(120,80,220,${.16*a})`;ctx.fillRect(0,0,W,H);
    for(let i=0;i<30;i++){const x=(i*137.7)%W+Math.sin(game.total*1.5+i)*12,y=H-((game.total*(30+(i%5)*14)+i*91)%(H+20));ctx.fillStyle=`rgba(230,215,255,${.7*a})`;ctx.beginPath();ctx.arc(x,y,1.5+(i%3),0,7);ctx.fill();}
  }
  function drawDust(){
    const a=eventNow()==='dust'?eventLevel():0;if(a<=0)return;
    ctx.fillStyle=`rgba(186,132,78,${.5*a})`;ctx.fillRect(0,0,W,H);
    ctx.strokeStyle=`rgba(240,205,150,${.55*a})`;ctx.lineCap='round';
    for(let i=0;i<40;i++){const len=30+(i%5)*22,x=W-(((game.total*(520+(i%7)*60))+i*173)%(W+len*2))+len,y=(i*97%100)/100*H;ctx.lineWidth=1+(i%3);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+len,y-len*.06);ctx.stroke();}
  }
  function drawBoltSky(o){
    if(o.style==='tree'){drawTree(o);return;}if(o.style==='beam'){drawBeam(o);return;}
    const x=o.x*W,R=o.r*U(),p=Math.min(1,o.t/o.warn),since=o.t-o.warn,cy=H*.07,ca=o.struck?Math.max(0,1-since*1.5):.35+p*.55;
    if(ca>0){ctx.save();ctx.globalAlpha=ca;const g=ctx.createLinearGradient(0,cy-R,0,cy+R*.6);g.addColorStop(0,'#5a6378');g.addColorStop(1,'#262c3b');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x-R*.8,cy+R*.1,R*.55,0,7);ctx.arc(x-R*.1,cy-R*.15,R*.75,0,7);ctx.arc(x+R*.7,cy+R*.05,R*.6,0,7);ctx.ellipse(x,cy+R*.3,R*1.3,R*.35,0,0,7);ctx.fill();if(!o.struck&&Math.sin(o.t*31)>.75){ctx.fillStyle='rgba(255,250,210,.35)';ctx.beginPath();ctx.arc(x,cy,R*.6,0,7);ctx.fill();}ctx.restore();}
    if(o.struck&&!o.fake&&since<.35&&o.path){ctx.save();ctx.translate(x,o.y*H);ctx.globalAlpha=1-since/.35;ctx.lineJoin='round';ctx.lineCap='round';ctx.shadowColor='#bcd6ff';ctx.shadowBlur=18;const line=(pts,w,c)=>{ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();pts.forEach(([px,py],k)=>k?ctx.lineTo(px,py):ctx.moveTo(px,py));ctx.stroke();};line(o.path.main,6,'rgba(170,200,255,.8)');line(o.path.main,2.5,'#ffffff');o.path.branches.forEach(b=>line(b,1.5,'#e8f0ff'));ctx.restore();}
    if(o.struck&&o.fake&&since<.5){ctx.save();ctx.globalAlpha=1-since*2;ctx.strokeStyle='#fff3a0';ctx.lineWidth=1.5;for(let k=0;k<3;k++){const sx=x+(k-1)*R*.4,sy=cy+R*.45;ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(sx+4,sy+8);ctx.lineTo(sx-2,sy+13);ctx.stroke();}ctx.restore();}
  }

  // ---------- Effects ----------
  function drawFx(){
    for(const f of fx){
      const p=f.t/f.life;ctx.save();ctx.translate(f.x*W,f.y*H);
      if(f.type==='boom'){const R=U()*.03*(1+p*3),g=ctx.createRadialGradient(0,0,0,0,0,R);g.addColorStop(0,'#fff6c8');g.addColorStop(.35,'#ffb347');g.addColorStop(.7,'#e2531f');g.addColorStop(1,'rgba(120,40,10,0)');ctx.globalAlpha=Math.max(0,1-p*1.6);ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,R,0,7);ctx.fill();ctx.globalAlpha=Math.max(0,.85-p);for(const q of f.parts){const d=q.v*f.t;ctx.fillStyle=q.s>.5?'#5a5550':'#ff9a3c';ctx.beginPath();ctx.arc(Math.cos(q.a)*d,Math.sin(q.a)*d+90*f.t*f.t,2+q.s*3*(1+p),0,7);ctx.fill();}}
      else if(f.type==='puff'){ctx.globalAlpha=Math.max(0,.7-p*.7);ctx.fillStyle='#d8d2c8';for(const q of f.parts){const d=q.v*f.t;ctx.beginPath();ctx.arc(Math.cos(q.a)*d,Math.sin(q.a)*d*.6-20*f.t,4+q.s*6+p*8,0,7);ctx.fill();}}
      else{ctx.globalAlpha=Math.max(0,1-p);ctx.fillStyle='#fffbd0';for(const q of f.parts){const d=q.v*f.t,px=Math.cos(q.a)*d,py=Math.sin(q.a)*d,r=2+q.s*2.5;ctx.beginPath();ctx.moveTo(px,py-r*2);ctx.lineTo(px+r*.5,py);ctx.lineTo(px,py+r*2);ctx.lineTo(px-r*.5,py);ctx.closePath();ctx.moveTo(px-r*2,py);ctx.lineTo(px,py-r*.5);ctx.lineTo(px+r*2,py);ctx.lineTo(px,py+r*.5);ctx.closePath();ctx.fill();}}
      ctx.restore();
    }
  }

  function drawObject(o){
    if(o.kind==='food'||o.kind==='fake'){drawFood(o);return;}
    const s=U()*o.r,t=game.total+o.phase;ctx.save();ctx.translate(o.x*W,o.y*H);
    if(o.kind==='trick'||o.kind==='dud'){const live=o.kind==='trick',v=o.variant;if(v==='coil'||v==='skin')coil(s,t,live);else if(v==='trap'||v==='rusty')bearTrap(s,t,live);else if(v==='junk'||v==='deadsat')satellite(s,t,live);else bomb(s,t,live);}
    else if(o.kind==='friend'){friendGlow(s,t);({camel,deer,dog,station})[o.variant](s,t);}
    else if(o.kind==='boulder')boulder(s,t);
    else if(o.kind==='sandstorm')dustDevil(s,t);else if(o.kind==='gust')gust(s,t);else if(o.kind==='pit')pit(s);else if(o.kind==='manhole')manhole(s,t);
    else{const v=o.variant||worlds[game.world].dangers[0],draw={scorpion,snake,wolf,bear,bus,meteor,storm:stormCloud}[v];if(v==='car')car(s,t,carColors[Math.floor(o.phase*10)%carColors.length]);else draw(s,t);}
    ctx.restore();
  }
  function draw(){
    ctx.save();if(game.shake>0&&!reduceMotion){const m=game.shake*14;ctx.translate((Math.random()-.5)*m,(Math.random()-.5)*m);}
    // Steep hills: the whole street tilts (uphill rises to the right), zoomed in just enough to fill the corners.
    const tilt=eventNow()==='hill'?eventLevel()*game.hillDir*.075:0;
    if(tilt){const z=1+Math.abs(tilt)*(1+Math.max(W,H)/Math.min(W,H))*1.05;ctx.translate(W/2,H/2);ctx.rotate(tilt);ctx.scale(z,z);ctx.translate(-W/2,-H/2);}
    backdrop();ambient();
    const bolts=objects.filter(o=>o.kind==='lightning'),storm=bolts.reduce((m,o)=>o.struck||o.style!=='lightning'?m:Math.max(m,o.t/o.warn),0);
    if(storm>0){ctx.fillStyle=`rgba(18,22,40,${storm*.18})`;ctx.fillRect(-20,-20,W+40,H+40);}
    bolts.forEach(drawBoltGround);
    const list=objects.filter(o=>o.kind!=='lightning').map(o=>({y:o.y,o}));
    if(!(game.invulnerable>0&&Math.floor(game.invulnerable*10)%2))list.push({y:player.y,player:true});
    list.sort((a,b)=>a.y-b.y).forEach(e=>{if(!e.player){drawObject(e.o);return;}const x=player.x*W,y=player.y*H;runnerEffects(x,y,true);runner(x,y,player.r,player.step,game.flash>0);runnerEffects(x,y,false);});
    bolts.forEach(drawBoltSky);drawFx();drawDust();drawZeroG();ctx.restore();
    if(game.strike>0&&!reduceMotion){ctx.fillStyle=`rgba(235,242,255,${Math.min(.28,game.strike*1.1)})`;ctx.fillRect(0,0,W,H);}
    const v=ctx.createRadialGradient(W/2,H*.55,U()*.35,W/2,H*.55,Math.max(W,H)*.75);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(10,20,25,.28)');ctx.fillStyle=v;ctx.fillRect(0,0,W,H);
  }
  // ---------- Start screen: the Rushling waves in the middle, under an arch of every creature in the game (left to right:
  // desert, forest, city, sky). Its skin cycles through the four worlds, and that world's creatures glow and grow a little.
  const hero=$('#hero'),hctx=hero?.getContext('2d'),calm=matchMedia?.('(prefers-reduced-motion: reduce)').matches;let heroRaf=0;
  const ARCH=[['scorpion',0],['snake',0],['camel',0],['wolf',1],['bear',1],['deer',1],['dog',2],['storm',3],['meteor',3]];
  function drawHero(ts){
    heroRaf=0;if(!hctx||ui.opening.classList.contains('hidden'))return;
    const dp=Math.min(devicePixelRatio||1,2),SW=320,SH=200;if(hero.width!==SW*dp){hero.width=SW*dp;hero.height=SH*dp;}
    hctx.setTransform(dp,0,0,dp,0,0);hctx.clearRect(0,0,SW,SH);paintArch(hctx,ts/1000,calm);
    heroRaf=requestAnimationFrame(drawHero);
  }
  function paintArch(c,t,still){
    const skin=Math.floor(t/3)%4,draws={scorpion,snake,camel,wolf,bear,deer,dog,storm:stormCloud,meteor},keep=ctx;
    ctx=c;try{ARCH.forEach(([kind,world],i)=>{
      const a=Math.PI*(1-(i+.5)/ARCH.length),x=160+Math.cos(a)*124,y=156-Math.sin(a)*124+(still?0:Math.sin(t*2.4+i)*2.5),on=world===skin,s=(kind==='bear'||kind==='storm'?17.5:16.5)*(on?1.15:1);
      if(on){const g=c.createRadialGradient(x,y,2,x,y,s*2.2);g.addColorStop(0,worlds[world].skin.glow+'66');g.addColorStop(1,worlds[world].skin.glow+'00');c.fillStyle=g;c.beginPath();c.arc(x,y,s*2.2,0,7);c.fill();}
      c.save();c.translate(x,y);c.globalAlpha=on?1:.82;draws[kind](s,still?.7:t*1.4+i);c.restore();
    });}finally{ctx=keep;c.globalAlpha=1;}
    c.save();c.translate(160,199);c.scale(.82,.82);c.translate(-100,-182);paintHero(c,t,still,skin);c.restore();
  }  // Paints the front-facing Rushling in a 200x200 box on context c (also used to make the app icon and splash).
  window.paintRushling=(c,skin)=>paintHero(c,0,true,skin);
  function paintHero(c,t,calm,skinIndex){
    const sk=worlds[skinIndex??Math.floor(t/3)%4].skin,bounce=calm?0:Math.abs(Math.sin(t*2.2))*6,blink=!calm&&(t%3.4)<.12;
    c.save();c.translate(100,112);
    const aura=c.createRadialGradient(0,0,10,0,0,90);aura.addColorStop(0,sk.glow+'55');aura.addColorStop(1,sk.glow+'00');c.fillStyle=aura;c.beginPath();c.arc(0,0,90,0,7);c.fill();
    c.fillStyle='rgba(0,0,0,.3)';c.beginPath();c.ellipse(0,70,38-bounce*1.5,8,0,0,7);c.fill();
    c.translate(0,-bounce);c.lineCap='round';c.lineJoin='round';
    for(const s of[-1,1]){c.strokeStyle=sk.dark;c.lineWidth=9;c.beginPath();c.moveTo(s*14,30);c.lineTo(s*21,47);c.lineTo(s*16,62+bounce);c.stroke();c.lineWidth=4;for(const d of[-1,0,1]){c.beginPath();c.moveTo(s*16,62+bounce);c.lineTo(s*16+d*7+s*2,68+bounce);c.stroke();}}
    for(const s of[-1,1]){c.save();c.translate(s*13,-40);c.rotate(s*(.42+(calm?0:Math.sin(t*3+s)*.08)));c.fillStyle=s<0?sk.dark:sk.body;c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-13,-28,0,-58);c.quadraticCurveTo(13,-28,0,0);c.fill();c.strokeStyle=sk.glow;c.lineWidth=2;c.beginPath();c.moveTo(0,-4);c.lineTo(0,-52);c.stroke();c.restore();}
    for(const s of[-1,1])for(const[dx,dy,h]of[[31,-22,17],[37,-3,14],[34,15,11]]){c.save();c.translate(s*dx,dy);c.rotate(s*1.15);c.fillStyle=sk.glow;c.shadowColor=sk.glow;c.shadowBlur=12;c.beginPath();c.moveTo(-5,0);c.lineTo(0,-h);c.lineTo(5,0);c.closePath();c.fill();c.restore();}
    const g=c.createLinearGradient(0,-50,0,42);g.addColorStop(0,sk.body);g.addColorStop(1,sk.dark);c.fillStyle=g;c.beginPath();c.ellipse(0,-4,38,46,0,0,7);c.fill();
    c.fillStyle=sk.belly;c.beginPath();c.ellipse(0,15,22,24,0,0,7);c.fill();
    c.fillStyle=sk.dark;c.strokeStyle=sk.dark;c.lineWidth=2;
    if(sk.mark==='dots'){for(const s of[-1,1])for(const[x,y]of[[26,-26],[30,-14],[24,-6],[20,-34]]){c.beginPath();c.arc(s*x,y,2.2,0,7);c.fill();}}
    else if(sk.mark==='moss'){c.fillStyle='#3f8a3a';for(const[x,y,r]of[[-10,-46,7],[4,-49,6],[15,-44,5],[-20,-40,4]]){c.beginPath();c.arc(x,y,r,0,7);c.fill();}}
    else if(sk.mark==='plates'){for(const s of[-1,1]){for(const y of[-24,-12,0]){c.beginPath();c.moveTo(s*24,y);c.lineTo(s*34,y+2);c.stroke();}c.fillStyle='#e5edf5';for(const y of[-18,-6]){c.beginPath();c.arc(s*29,y,1.6,0,7);c.fill();}}}
    else{c.fillStyle='#fff7c8';for(const[x,y]of[[-26,-24],[27,-18],[-22,-6],[24,-34],[-12,-40]]){c.globalAlpha=.4+.6*(.5+.5*Math.sin(t*4+x));c.beginPath();c.arc(x,y,2,0,7);c.fill();}c.globalAlpha=1;}
    c.strokeStyle=sk.body;c.lineWidth=7;c.beginPath();c.moveTo(-33,2);c.quadraticCurveTo(-46,12,-41,24);c.stroke();
    c.save();c.translate(33,-2);c.rotate(-1.95+(calm?0:Math.sin(t*6)*.45));c.beginPath();c.moveTo(0,0);c.lineTo(19,0);c.stroke();c.fillStyle=sk.body;c.beginPath();c.arc(21,0,5.5,0,7);c.fill();c.restore();
    c.fillStyle='#fff';c.beginPath();c.ellipse(0,-20,17,18,0,0,7);c.fill();
    if(blink){c.fillStyle=sk.body;c.beginPath();c.ellipse(0,-20,17.5,18.5,0,0,7);c.fill();c.strokeStyle=sk.dark;c.lineWidth=3;c.beginPath();c.moveTo(-14,-20);c.quadraticCurveTo(0,-14,14,-20);c.stroke();}
    else{const lx=calm?0:Math.sin(t*.9)*4,ly=calm?0:Math.cos(t*1.3)*2;c.fillStyle=sk.glow;c.beginPath();c.arc(lx,-20+ly,10,0,7);c.fill();c.fillStyle='#14161c';c.beginPath();c.arc(lx,-20+ly,5.5,0,7);c.fill();c.fillStyle='#fff';c.beginPath();c.arc(lx-4,-25+ly,2.8,0,7);c.fill();}
    c.fillStyle='rgba(255,120,140,.35)';c.beginPath();c.ellipse(-21,3,6,3.5,0,0,7);c.ellipse(21,3,6,3.5,0,0,7);c.fill();
    c.strokeStyle=sk.dark;c.lineWidth=3;c.beginPath();c.arc(0,1,9,.22*Math.PI,.78*Math.PI);c.stroke();
    c.restore();
  }
  function startHero(){if(hctx&&!heroRaf)heroRaf=requestAnimationFrame(drawHero);}
  function loop(t){if(game.state!=='running')return;const dt=Math.min(.04,Math.max(0,(t-game.last)/1000));game.last=t;update(dt);draw();if(game.state==='running')raf=requestAnimationFrame(loop);}
  const keymap={ArrowLeft:'left',a:'left',A:'left',ArrowRight:'right',d:'right',D:'right',ArrowUp:'up',w:'up',W:'up',ArrowDown:'down',s:'down',S:'down'};
  window.addEventListener('keydown',e=>{if(e.target?.matches?.('input,textarea,select,[contenteditable="true"]'))return;if(keymap[e.key]&&game.state==='running'){e.preventDefault();keys[keymap[e.key]]=true;}if((e.key===' '||e.key==='Shift')&&game.state==='running'){e.preventDefault();if(!e.repeat)dash();}if(e.key==='Escape'){if(game.state==='running')pause();else if(game.state==='paused'&&$('#groupsPanel').classList.contains('hidden'))resume();}});
  window.addEventListener('keyup',e=>{if(keymap[e.key]){e.preventDefault();keys[keymap[e.key]]=false;}});window.addEventListener('blur',()=>{clearKeys();if(game.state==='running')pause();});
  const surface=document.querySelector('.shell');
  // ---------- Touch controls (phones and tablets) ----------
  // A thumb stick that appears wherever you touch, anywhere on the screen, plus a DASH button. Touch and drag: the stick
  // (#joy) jumps under the finger and the Rushling runs at exactly the angle you drag, all the way round, faster the further
  // you drag (a gentle curve: slow for small drags, full speed at about 56 px), for as long as the finger stays down. A quick tap without dragging dashes, and so
  // does a second finger while the first one steers, or the DASH button (#dashBtn); a dash goes the way the stick points.
  // Pause with the II button. With a mouse, a click dashes.
  const STICK_R=50,STICK_DEAD=10,STICK_FULL=46,TAP_MS=220,TAP_MOVE=10,STICK_SPEEDS={gentle:.75,normal:1,quick:1.25};
  function stickSpeed(){try{return STICK_SPEEDS[localStorage.getItem('rushborn-stick')]||1;}catch{return 1;}}
  // Stick speed picker (start screen and pause screen, touch devices only); both stay in step.
  const speedPicks=[...document.querySelectorAll('.stick-speed select')];
  const syncSpeed=v=>speedPicks.forEach(p=>p.value=v);try{syncSpeed(localStorage.getItem('rushborn-stick')||'normal');}catch{syncSpeed('normal');}
  speedPicks.forEach(p=>p.addEventListener('change',()=>{try{localStorage.setItem('rushborn-stick',p.value);}catch{}syncSpeed(p.value);}));
  const joy=$('#joy'),knob=$('#knob'),dashBtn=$('#dashBtn');
  function stickHome(){touchStart=null;clearKeys();if(joy){joy.style.left=joy.style.top='';joy.classList.remove('held');}if(knob)knob.style.transform='';}
  surface.addEventListener('pointerdown',e=>{
    if(game.state!=='running'||e.target.closest('button,input,select,a'))return;
    if(e.pointerType==='mouse'){dash();return;}
    if(touchStart){dash();return;} // second finger while steering
    touchStart={id:e.pointerId,x:e.clientX,y:e.clientY,t:performance.now(),far:0};
    if(joy){const r=joy.offsetWidth/2;joy.style.left=`${e.clientX-r}px`;joy.style.top=`${e.clientY-r}px`;joy.classList.add('held');}
    try{surface.setPointerCapture(e.pointerId);}catch{}
  });
  surface.addEventListener('pointermove',e=>{
    if(!touchStart||touchStart.id!==e.pointerId||game.state!=='running')return;
    const dx=e.clientX-touchStart.x,dy=e.clientY-touchStart.y,d=Math.hypot(dx,dy),k=Math.min(1,STICK_R/(d||1));touchStart.far=Math.max(touchStart.far,d);
    if(knob)knob.style.transform=`translate(${dx*k}px,${dy*k}px)`;
    const r=d<STICK_DEAD?0:Math.min(1,(d-STICK_DEAD)/STICK_FULL),m=r**1.5;stick.x=m?dx/d*m:0;stick.y=m?dy/d*m:0;
  });
  const stickUp=e=>{if(!touchStart||touchStart.id!==e.pointerId)return;const tap=e.type==='pointerup'&&touchStart.far<TAP_MOVE&&performance.now()-touchStart.t<TAP_MS;stickHome();if(tap)dash();};
  surface.addEventListener('pointerup',stickUp);surface.addEventListener('pointercancel',stickUp);
  dashBtn?.addEventListener('pointerdown',e=>{e.preventDefault();dash();});
  // html.playing shows the stick and the DASH button only during a run; the button dims while dash recharges.
  // The same watcher starts and stops the music with the run.
  (function watch(){const run=game.state==='running';document.documentElement.classList.toggle('playing',run);dashBtn?.classList.toggle('cooling',game.dashCd>0);if(run)sfx.music.play(()=>({hard:levelHard(),world:game.world,build:game.worldTime/WORLD_TIME,ev:eventNow(),evl:eventLevel()}));else{sfx.music.stop();if(touchStart)stickHome();}requestAnimationFrame(watch);})();
  // Leaving the app or switching tabs pauses the run (iOS may not send blur), and tapping Keep running wakes the sound again.
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stickHome();if(game.state==='running')pause();}});
  if(inApp)$('#menu').textContent='Main menu';
  $('#resume').addEventListener('click',()=>sfx.wake());$('#again').addEventListener('click',()=>sfx.wake());
  $('#start').addEventListener('click',()=>{sfx.wake();game.challenge=1;reset();});$('#levelTwo').addEventListener('click',()=>{game.challenge=2;reset();});$('#again').addEventListener('click',reset);$('#pause').addEventListener('click',pause);$('#resume').addEventListener('click',resume);$('#end').addEventListener('click',()=>end('quit'));$('#quitPaused').addEventListener('click',()=>end('quit'));$('#menu').addEventListener('click',()=>{game.state='menu';ui.result.classList.add('hidden');ui.opening.classList.remove('hidden');startHero();window.scoreboard?.refresh();});window.addEventListener('resize',fit);fit();updateUI();draw();startHero();
})();
