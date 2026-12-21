const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const read = file => fs.readFileSync(file,'utf8');
const source = read('app.js');
const ctx = vm.createContext({ document:{getElementById:()=>({}),addEventListener(){}}, Math:Object.create(Math) });
vm.runInContext(source.slice(source.indexOf('const GAME_DEFINITIONS'),source.indexOf('const defaultState')),ctx);
for (const name of ['questionWeight','shuffle']) {
  const start = source.indexOf('function '+name+'(');
  vm.runInContext(source.slice(start,source.indexOf('\n}',start)+2),ctx);
}
vm.runInContext(read('picture-words.js')+'\n'+read('picture-game.js')+
  '\nthis.api=PictureGame;this.entries=PictureWords;this.groups=GAME_DEFINITIONS.pictures.levels;',ctx);
const symbols = ctx.entries.map(w => w.symbol);
assert.equal(new Set(symbols).size,37);
assert.equal(new Set(ctx.entries.map(w=>w.image)).size,37);
ctx.window = {};
vm.runInContext(read('pokemon-data.js'),ctx);
assert.equal(ctx.groups.slice(1).join(''),symbols.join(''));
for (const entry of ctx.entries) {
  assert.ok(entry.syllable.includes(entry.symbol) && entry.word[entry.accent]);
  const species = ctx.window.POKEMON_DATA.species.find(s=>s.name===entry.word);
  assert.equal(entry.image, 'assets/pokemon/quiz/'+species.id+'.png');
  assert.equal(fs.readFileSync(entry.image).toString('ascii',1,4),'PNG');
  const wav = fs.readFileSync('assets/audio/pokemon/'+entry.id+'.wav');
  assert.equal(wav.toString('ascii',8,12),'WAVE');
  assert.ok(wav.length>10000);
}
for (const level of ctx.groups) {
  const group = level === 'mixed' ? symbols : [...level];
  group.forEach((symbol,i)=>{
    ctx.Math.random = () => (i+.5)/group.length;
    const q = ctx.api.question({questionStats:{}},level);
    assert.equal(q.answer,symbol);
    assert.equal(q.prompt,symbol);
    assert.equal(new Set(q.choices).size,4);
    assert.equal(q.choices.length,4);
    assert.ok(q.choices.includes(symbol));
    assert.notEqual(ctx.api.question({questionStats:{}},level,symbol).answer,symbol);
    for(const s of q.choices) if(s!==symbol) assert.ok(!ctx.entries.find(w=>w.symbol===s).syllable.includes(symbol));
  });
}
console.log('PASS: 37 cards, vocabulary audio, 10 groups and mixed quiz, unique choices, no immediate repeat.');

for (const name of ['emptyRecord','ensurePlayerProgress','playerRecord','selectedLevel','localDateKey',
  'relativeDateKey','dailyScore','updateDailyHighScore','renderScoreboardRows','renderScoreHistory']) {
  const start = source.indexOf('function '+name+'(');
  vm.runInContext(source.slice(start,source.indexOf('\n}',start)+2),ctx);
}
function box() {
  return { children:[], dataset:{}, set innerHTML(value){this.children=[];this.html=value;},
    appendChild(child){this.children.push(child);}, replaceChildren(){this.children=[];},
    querySelectorAll(){return this.children;}, setAttribute(){} };
}
const nodes = {};
ctx.document.createElement = box;
ctx.document.getElementById = id => nodes[id] ??= box();
const chart = box();
nodes.pictureHistory = {querySelector:s => s==='.score-history' ? chart : box()};
let player = {name:'測試'};
Object.assign(ctx,{currentPlayer:()=>player,leaderboardResult:()=>null,showScreen(){},
  requestAnimationFrame(){},focusWithoutScroll(){}});
const first = ctx.playerRecord(player,'pictures',ctx.groups[1]);
Object.assign(first,{highScore:150,lastScore:0,plays:16});
for(let i=0;i<15;i++) first.dailyHighScores[ctx.relativeDateKey(i)] = 150-i*10;
ctx.updateDailyHighScore(first,0);
player = JSON.parse(JSON.stringify(player));
ctx.api.open();
assert.match(nodes.pictureScores.children[0].html,/歷史最高 150 分 · 最近 0 分 · 16 次/);
assert.equal(chart.children.length,14);
assert.match(chart.children[0].html,/history-score">20</);
assert.match(chart.children[13].html,/history-score">150</);
nodes.pictureGroups.children.at(-1).onclick();
assert.equal(chart.children[0].className,'history-empty');
ctx.updateDailyHighScore(ctx.playerRecord(player,'pictures','mixed'),80);
ctx.api.open();
assert.equal(chart.children.length,1);
assert.match(chart.children[0].html,/history-score">80</);
player = {name:'另一位玩家'};
ctx.api.open();
assert.equal(chart.children[0].className,'history-empty');
console.log('PASS: picture score history, latest 14 daily highs, group switching and player isolation.');
