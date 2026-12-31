(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const load = (key, fallback) => {
    try { const v = JSON.parse(localStorage.getItem('cornerman.'+key)); return v ?? fallback; }
    catch (_) { return fallback; }
  };
  const save = (key, val) => { try { localStorage.setItem('cornerman.'+key, JSON.stringify(val)); } catch (_) {} };
  const presets = {
    starter: {name:'Starter rounds', rounds:3, work:120, rest:60, prep:5},
    classic: {name:'Classic boxing', rounds:3, work:180, rest:60, prep:5},
    shadow: {name:'Shadowboxing', rounds:4, work:120, rest:45, prep:5},
    custom: {name:'Custom session', rounds:3, work:120, rest:60, prep:5}
  };
  const allowed = {
    rounds:Array.from({length:12}, (_,i)=>i+1),
    work:[30,45,60,90,120,150,180,240,300],
    rest:[0,15,30,45,60,90,120],
    prep:[0,5,10,15]
  };
  const fmt = sec => {
    const n = Math.max(0, Math.ceil(sec));
    return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  };
  let cfg = {...presets.starter, ...load('config', {})};
  for (const k of Object.keys(allowed)) if (!allowed[k].includes(cfg[k])) cfg[k] = presets.starter[k];
  if (!Object.values(presets).some(p=>p.name===cfg.name)) cfg.name = 'Custom session';
  let preferences = {...{sound:true,voice:false,awake:true},...load('preferences',{})};
  let history = load('history',[]);
  if (!Array.isArray(history)) history=[];
  history = history.filter(x=>x && Number.isFinite(x.workMs) && Number.isFinite(x.roundsDone) && Number.isFinite(x.date));

  let s = blank(), audioCtx;
  function blank() {
    return {phase:'ready', round:1, remaining:cfg.work*1000, duration:cfg.work*1000, deadline:0,
      running:false, completed:0, workMs:0, started:false, warned:false, saved:false};
  }
  function nav(tab) {
    document.querySelectorAll('.screen').forEach(view=>view.classList.toggle('active',view.id===tab));
    document.querySelectorAll('.nav-btn').forEach(button=>{
      button.classList.toggle('selected',button.dataset.tab===tab);
      if (button.dataset.tab===tab) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    });
    window.scrollTo(0,0);
    if (tab==='history'||tab==='train') refreshHistory();
    if(tab==='timer') render();
  }
  document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>nav(b.dataset.tab)));
  document.querySelectorAll('[data-open]').forEach(b=>b.addEventListener('click',()=>nav(b.dataset.open)));
  el('settingsShortcut').addEventListener('click',()=>nav('settings'));
  el('quickStart').addEventListener('click',()=>nav('timer'));

  function unlockAudio(){
    if(window.CornerManNative || !preferences.sound) return;
    try {
      const AudioCtor=window.AudioContext||window.webkitAudioContext;
      if(AudioCtor){
        if(!audioCtx) audioCtx=new AudioCtor();
        if(audioCtx.state==='suspended') audioCtx.resume().catch(()=>{});
      }
    } catch(_){}
  }
  function play(kind) {
    if (!preferences.sound) return;
    try {
      if(window.CornerManNative) {window.CornerManNative.sound(kind);return;}
      unlockAudio();
      if(!audioCtx)return;
      const start=audioCtx.currentTime, freqs=kind==='warning'?[1250]:kind==='work'?[760,1140]:[820,520];
      freqs.forEach((f,i)=>{
        const osc=audioCtx.createOscillator(), vol=audioCtx.createGain(), at=start+i*.18;
        osc.type='sine';osc.frequency.value=f;vol.gain.setValueAtTime(.0001,at);
        vol.gain.exponentialRampToValueAtTime(.12,at+.016);vol.gain.exponentialRampToValueAtTime(.0001,at+.16);
        osc.connect(vol);vol.connect(audioCtx.destination);osc.start(at);osc.stop(at+.17);
      });
    }catch(_){}
  }
  function speak(phrase) {
    if(!preferences.voice)return;
    try{
      if(window.CornerManNative){window.CornerManNative.speak(phrase);return;}
      if('speechSynthesis' in window){
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(phrase);
        utterance.rate=.93;window.speechSynthesis.speak(utterance);
      }
    }catch(_){}
  }
  function awake(){try{if(window.CornerManNative) window.CornerManNative.keepAwake(!!(s.running&&preferences.awake));}catch(_){}}
  function phase(next, seconds, cue, message, now=Date.now()){
    s.phase=next;s.duration=seconds*1000;s.remaining=s.duration;s.deadline=now+s.duration;
    s.running=true;s.warned=false;
    if(cue)play(cue);if(message)speak(message);awake();
  }
  function startWork(now){
    phase('work',cfg.work,'work','Round '+s.round+'. Begin.',now);
  }
  function start(){
    unlockAudio();s=blank();s.started=true;
    if(cfg.prep>0) phase('prep',cfg.prep,'warning','Get ready.',Date.now());
    else startWork(Date.now());
    render();
  }
  function advance(now, skipped=false){
    if(s.phase==='prep'){startWork(now);return;}
    if(s.phase==='work'){
      const elapsed = Math.max(0,s.duration-s.remaining);
      s.workMs+=elapsed;
      if(!skipped)s.completed++;
      if(s.round===cfg.rounds){finish(!skipped);return;}
      if(cfg.rest){phase('rest',cfg.rest,'rest','Rest. Next round '+(s.round+1)+'.',now);return;}
      s.round++;startWork(now);return;
    }
    if(s.phase==='rest'){s.round++;startWork(now);}
  }
  // Deadline-based timing. We pause when the Android activity is backgrounded
  // rather than silently advancing missed rounds while the app is suspended.
  function tick(){
    if(!s.running)return;
    s.remaining=Math.max(0,s.deadline-Date.now());
    if(s.remaining===0) advance(Date.now());
    else if(s.phase==='work' && s.remaining<=10000 && s.duration>10000 && !s.warned){
      s.warned=true;play('warning');speak('Ten seconds.');
    }
    render();
  }
  function pause(){
    if(!s.running)return;
    s.remaining=Math.max(0,s.deadline-Date.now());
    if(s.remaining===0){advance(Date.now());}
    s.running=false;awake();render();
  }
  function resume(){
    unlockAudio();s.deadline=Date.now()+s.remaining;s.running=true;awake();render();
  }
  function entry(completedSession){
    if(s.saved || !s.started)return;
    let ms=s.workMs;
    if(s.phase==='work')ms+=Math.max(0,s.duration-s.remaining);
    if(ms<1000&&s.completed===0)return;
    history.unshift({date:Date.now(), name:cfg.name, roundsDone:s.completed, planned:cfg.rounds, workMs:Math.round(ms), full:completedSession && s.completed===cfg.rounds});
    history=history.slice(0,250);save('history',history);s.saved=true;refreshHistory();
  }
  function finish(completedSession){
    s.phase='done';s.running=false;s.remaining=0;awake();play('rest');speak('Session complete.');
    entry(completedSession);render();
  }
  function endEarly(){
    const wasRunning=s.running;
    if(wasRunning)pause();
    if(!s.started||s.phase==='done')return;
    if(!confirm('End this session and save the work you completed?')){if(wasRunning)resume();return;}
    if(s.phase==='work')s.workMs+=Math.max(0,s.duration-s.remaining);
    s.phase='done';s.remaining=0;s.running=false;awake();entry(false);render();
  }
  function reset(){
    if(s.started && s.phase!=='done'){
      const wasRunning=s.running;
      if(wasRunning)pause();
      if(!confirm('Reset this session? Unsaved progress will be discarded.')){
        if(wasRunning&&s.phase!=='done')resume();return;
      }
    }
    s=blank();awake();render();
  }
  el('mainTimer').addEventListener('click',()=>{
    if(s.phase==='ready'||s.phase==='done')start();
    else if(s.running)pause();else resume();
  });
  el('resetTimer').addEventListener('click',reset);
  el('skipTimer').addEventListener('click',()=>{
    if(!s.started||s.phase==='done')return;
    const wasRunning=s.running;
    if(wasRunning)s.remaining=Math.max(0,s.deadline-Date.now());
    advance(Date.now(),s.remaining>0);
    if(!wasRunning&&s.phase!=='done'){s.running=false;awake();}
    render();
  });
  el('endSession').addEventListener('click',endEarly);

  function render(){
    const rest=s.phase==='rest', prep=s.phase==='prep', done=s.phase==='done', ready=s.phase==='ready';
    const secs=s.running?Math.max(0,s.deadline-Date.now())/1000:s.remaining/1000;
    el('clock').textContent=fmt(secs);
    el('phaseTag').textContent=ready?'READY':done?'COMPLETE':!s.running?'PAUSED':prep?'GET READY':rest?'REST':'WORK';
    el('phaseTag').className='status-chip'+(rest?' rest':prep?' prep':'');
    el('clockLabel').textContent=done?'SESSION ENDED':prep?'GET READY':rest?'REST TIME':'WORK TIME';
    el('timerRing').style.setProperty('--ring-color',rest?'var(--rest)':prep?'var(--gold)':'var(--red)');
    el('timerRing').style.setProperty('--ring-progress',((done?0:Math.max(0,Math.min(1,secs*1000/s.duration)))*100)+'%');
    el('roundNow').textContent=s.round;el('roundTotal').textContent=cfg.rounds;
    const dots=el('roundDots');
    if(dots.children.length!==cfg.rounds){dots.replaceChildren(...Array.from({length:cfg.rounds},()=>document.createElement('span')));}
    [...dots.children].forEach((d,i)=>{d.className=i+1<s.round?'done':i+1===s.round?(done?'done':'now'):'';});
    el('mainTimer').textContent=ready?'START':done?'AGAIN':s.running?'PAUSE':'RESUME';
    el('skipTimer').disabled=ready||done;
    el('resetTimer').disabled=ready;
    el('endSession').classList.toggle('hidden',ready||done);
    el('timerHint').textContent=ready?'Ready when you are.':done?'Session ended. Check your training history.':!s.running?'Session paused.':prep?'Get into position.':rest?'Catch your breath.':'Focus on your technique.';
    Object.keys(allowed).forEach(k=>{el(k).disabled=!ready&&!done;});
    el('activePreset').textContent=cfg.name;
    el('sessionLength').textContent=fmt(cfg.prep+cfg.rounds*cfg.work+(cfg.rounds-1)*cfg.rest);
  }

  // Session configuration is available only outside an active session.
  for(const k of Object.keys(allowed)){
    for(const value of allowed[k]){
      const o=document.createElement('option');o.value=value;
      o.textContent=k==='rounds'?value+(value===1?' round':' rounds'):value===0?'None':fmt(value);
      el(k).append(o);
    }
    el(k).value=cfg[k];
    el(k).addEventListener('change',()=>{
      cfg[k]=Number(el(k).value);cfg.name='Custom session';
      save('config',cfg);s=blank();render();
    });
  }
  document.querySelectorAll('[data-preset]').forEach(button=>button.addEventListener('click',()=>{
    if(s.started&&s.phase!=='done'){nav('timer');return;}
    const name=button.dataset.preset;
    cfg=name==='custom'?{...cfg,name:'Custom session'}:{...presets[name]};
    Object.keys(allowed).forEach(k=>el(k).value=cfg[k]);
    save('config',cfg);s=blank();render();nav('timer');
  }));

  function refreshHistory(){
    const rounds=history.reduce((a,x)=>a+x.roundsDone,0);
    const minutes=Math.floor(history.reduce((a,x)=>a+x.workMs,0)/60000);
    for(const prefix of ['home','hist']){
      el(prefix+'Sessions').textContent=history.length;
      el(prefix+'Rounds').textContent=rounds;
      el(prefix+'Minutes').textContent=minutes;
    }
    const list=el('historyList');list.replaceChildren();
    el('clearHistory').disabled=!history.length;
    if(!history.length){
      const box=document.createElement('div');box.className='empty';
      const title=document.createElement('strong');title.textContent='No sessions yet';
      const desc=document.createElement('div');desc.textContent='Finish your first workout to start tracking progress.';
      const btn=document.createElement('button');btn.className='text-btn';btn.textContent='Start training';btn.addEventListener('click',()=>nav('timer'));
      box.append(title,desc,btn);list.append(box);return;
    }
    for(const session of history){
      const item=document.createElement('div');item.className='history-entry';
      const copy=document.createElement('div');const title=document.createElement('strong');
      title.textContent=session.name||'Custom session';
      const date=document.createElement('small');date.textContent=new Date(session.date).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
      const rounds=document.createElement('small');rounds.textContent=session.roundsDone+'/'+session.planned+' rounds'+(session.full?' · Completed':' · Partial');
      copy.append(title,date,rounds);
      const time=document.createElement('div');time.className='work-time';time.textContent=fmt(Math.floor(session.workMs/1000));
      item.append(copy,time);list.append(item);
    }
  }
  el('clearHistory').addEventListener('click',()=>{
    if(confirm('Clear all training history on this device?')){history=[];save('history',history);refreshHistory();}
  });
  for(const k of ['sound','voice','awake']){
    const toggle=el(k+'Toggle');toggle.checked=!!preferences[k];
    toggle.addEventListener('change',()=>{
      preferences[k]=toggle.checked;save('preferences',preferences);awake();unlockAudio();
    });
  }
  el('testSound').addEventListener('click',()=>{
    unlockAudio();play('work');speak('CornerMan. Round one.');
    if(!preferences.sound&&!preferences.voice) alert('Enable round sounds or voice announcements first.');
  });
  function onBackground(){if(s.running)pause();}
  window.CornerMan={onBackground};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)onBackground();});
  setInterval(tick,100);
  refreshHistory();
  render();
})();
