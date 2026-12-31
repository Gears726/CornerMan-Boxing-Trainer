const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assets = path.join(__dirname, '..', 'app/src/main/assets');
const html = fs.readFileSync(path.join(assets,'index.html'),'utf8');
const js = fs.readFileSync(path.join(assets,'app.js'),'utf8');

class Node {
  constructor(id='', dataset={}) {
    this.id=id; this.dataset=dataset; this.children=[]; this.events={}; this.value=''; this.textContent='';
    this.attributes={}; this.style={setProperty(){}};
    this.className=''; this.classList={toggle:(name,on)=>{
      const set=new Set(this.className.split(/\s+/).filter(Boolean));
      if(on)set.add(name);else set.delete(name);
      this.className=[...set].join(' ');
    }};
  }
  addEventListener(name,fn){this.events[name]=fn;}
  click(){if(!this.disabled)this.events.click?.();}
  change(v){this.value=v;this.events.change?.();}
  append(...els){this.children.push(...els);}
  replaceChildren(...els){this.children=els;}
  setAttribute(k,v){this.attributes[k]=v;}
  removeAttribute(k){delete this.attributes[k];}
}
let now=1700000000000, storage=new Map(), sounds=[], spoken=[], awake=[], confirmAnswer=true;
function boot(){
  const ids = Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Node(m[1])]));
  const groups={'.screen':['train','timer','history','settings'].map(id=>ids[id]),
    '[data-tab]':['train','timer','history','settings'].map(tab=>new Node('',{tab})),
    '[data-preset]':['starter','classic','shadow','custom'].map(preset=>new Node('',{preset})),
    '[data-open]':[new Node('',{open:'history'})]};
  groups['.nav-btn']=groups['[data-tab]'];
  const document = {getElementById:id=>{assert.ok(ids[id],'missing DOM id '+id);return ids[id];},
    querySelectorAll:sel=>groups[sel]||[],createElement:()=>new Node(),addEventListener(){},hidden:false};
  const bridge={sound:k=>sounds.push(k),speak:p=>spoken.push(p),keepAwake:v=>awake.push(v)};
  const window={CornerManNative:bridge,scrollTo(){}};
  class Clock extends Date{constructor(...args){super(...(args.length?args:[now]));} static now(){return now;}}
  let interval;
  vm.runInNewContext(js,{document,window,Date:Clock,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},confirm:()=>confirmAnswer,alert(){},setInterval:fn=>{interval=fn;},console});
  return {ids,groups,window,step(ms){now+=ms;interval();},tap:(id)=>ids[id].click(),change:(id,v)=>ids[id].change(String(v))};
}
let app=boot();
const el=id=>app.ids[id];
assert.equal(el('clock').textContent,'02:00');
app.groups['[data-preset]'][1].click();assert.equal(el('clock').textContent,'03:00');
app.groups['[data-preset]'][3].click();
app.change('rounds',2);app.change('work',30);app.change('rest',15);app.change('prep',0);
assert.equal(el('sessionLength').textContent,'01:15');
app.tap('mainTimer');assert.equal(el('phaseTag').textContent,'WORK');assert.equal(awake.at(-1),true);
app.step(5000);assert.equal(el('clock').textContent,'00:25');
app.tap('mainTimer');app.step(12000);assert.equal(el('clock').textContent,'00:25');assert.equal(el('phaseTag').textContent,'PAUSED');assert.equal(awake.at(-1),false);
app.tap('mainTimer');app.step(15000);assert.ok(sounds.includes('warning'));
app.step(10000);assert.equal(el('phaseTag').textContent,'REST');assert.equal(el('clock').textContent,'00:15');
app.step(15000);assert.equal(el('roundNow').textContent,2);assert.equal(el('phaseTag').textContent,'WORK');
app.step(30000);assert.equal(el('phaseTag').textContent,'COMPLETE');
assert.equal(el('histSessions').textContent,1);assert.equal(el('histRounds').textContent,2);assert.equal(el('histMinutes').textContent,1);
app=boot();assert.equal(el('histSessions').textContent,1);
app.tap('mainTimer');app.step(3000);confirmAnswer=false;app.tap('endSession');assert.equal(el('phaseTag').textContent,'WORK');confirmAnswer=true;
app.step(2000);app.tap('endSession');assert.equal(el('histSessions').textContent,2);assert.equal(el('histRounds').textContent,2);
app.tap('resetTimer');app.change('prep',5);app.tap('mainTimer');assert.equal(el('phaseTag').textContent,'GET READY');app.step(5000);assert.equal(el('phaseTag').textContent,'WORK');
app.step(2000);app.window.CornerMan.onBackground();assert.equal(el('phaseTag').textContent,'PAUSED');app.step(6000);assert.equal(el('clock').textContent,'00:28');
app.tap('mainTimer');app.step(1000);app.tap('skipTimer');assert.equal(el('phaseTag').textContent,'REST');app.tap('skipTimer');assert.equal(el('roundNow').textContent,2);app.step(30000);
assert.equal(el('histSessions').textContent,3);assert.equal(el('histRounds').textContent,3);
app.tap('clearHistory');assert.equal(el('histSessions').textContent,0);
console.log('PASS: preset selection; custom timing; start, pause/resume, warning, work/rest transition; complete/partial sessions; persistence; countdown; background pause; skipped rounds; clearing history.');
