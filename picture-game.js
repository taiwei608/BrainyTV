const PictureGame = (() => {
  const el = id => document.getElementById(id);
  const words = new Map(PictureWords.map(item => [item.symbol,item]));
  let selected = 'ㄅㄆㄇㄈ', randomOrder = false, cards = [], cursor = 0, audio, timer;
  const pool = level => level === 'mixed' ? PictureWords : [...level].map(s => words.get(s));

  function stop() {
    clearTimeout(timer);
    if (audio) {
      audio.onended = audio.onplaying = audio.onerror = null;
      audio.pause();
      audio = null;
    }
  }

  function chant(item, art, letter, hint) {
    stop();
    const word = 'assets/audio/pokemon/' + item.id + '.wav';
    const sound = 'assets/audio/zhuyin/F' + (ZHUYIN.indexOf(item.symbol)+1) + '.WAV';
    const parts = [word,word,sound,sound,sound];
    const player = audio = new Audio();
    player.defaultPlaybackRate = 2;
    player.preservesPitch = true;
    let n = 0;
    function failed() {
      if (player !== audio) return;
      stop();
      hint.textContent = hint.id === 'pictureHint' ? '播放中斷，請按 OK 再聽一次。' : '播放中斷，按 OK 繼續';
    }
    function play() {
      if (audio !== player) return;
      player.src = parts[n];
      player.playbackRate = player.defaultPlaybackRate;
      player.play()?.catch(failed);
    }
    player.onerror = failed;
    player.onplaying = () => {
      const target = n < 2 ? art : letter;
      if (target.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches)
        target.animate([{transform:'scale(1)'},{transform:'scale(1.1)'},{transform:'scale(1)'}],400);
    };
    player.onended = () => {
      if (++n < parts.length) timer = setTimeout(play,90);
      else stop();
    };
    play();
  }

  function drawChoice(node,symbol) {
    const item = words.get(symbol);
    node.setAttribute('aria-label',item.word);
    const img = new Image();
    img.alt = item.word;
    img.onerror = () => {
      if (node.firstChild === img) node.textContent = item.word;
    };
    img.src = item.image;
    node.replaceChildren(img);
  }

  function question(record,level,previous) {
    const group = pool(level);
    const list = group.filter(w => w.symbol !== previous);
    const weights = list.map(w => questionWeight(record.questionStats[w.symbol] || {}));
    let pick = Math.random()*weights.reduce((sum,v) => sum+v,0);
    const item = list.find((w,i) => (pick -= weights[i]) <= 0) || list[0];
    const valid = w => w !== item && !w.syllable.includes(item.symbol);
    const near = shuffle(group.filter(valid));
    const extra = shuffle(PictureWords.filter(w => valid(w) && !near.includes(w)));
    const others = [...near,...extra].slice(0,3).map(w => w.symbol);
    return {picture:true,key:item.symbol,answer:item.symbol,prompt:item.symbol,
      answerName:item.word+'（'+item.symbol+'）',choices:shuffle([item.symbol,...others])};
  }

  function feedback(q) {
    const art = document.querySelector('.answer-btn.correct');
    chant(words.get(q.answer),art,el('questionText'),el('remoteHint'));
  }

  function select(level) {
    selected = level;
    el('pictureGroups').querySelectorAll('button').forEach(btn =>
      btn.setAttribute('aria-pressed',String(btn.dataset.group === level)));
    const player = currentPlayer();
    const record = playerRecord(player,'pictures',level);
    renderScoreboardRows(player,'pictures',el('pictureScores'),[level]);
    renderScoreHistory(player,'pictures',el('pictureHistory'));
    const best = leaderboardResult('pictures',level);
    el('pictureBest').textContent = player.name+' · 本組最高 '+record.highScore+' 分';
    const leader = best ? '冠軍 '+best.players.map(p => p.name).join('、')+' '+best.highScore+' 分' : '還沒有挑戰紀錄';
    el('pictureInfo').textContent = LEVEL_DEFINITIONS[level].label+' ｜ '+leader+' ｜ 60 秒，答對加 10 分，答錯扣 5 秒';
  }

  function open() {
    const root = el('pictureGroups');
    root.replaceChildren();
    const levels = GAME_DEFINITIONS.pictures.levels;
    [...levels.slice(1),levels[0]].forEach((level,i) => {
      const button = document.createElement('button');
      button.dataset.group = level;
      button.innerHTML = '<small>'+(level === 'mixed' ? '綜合挑戰' : '第 '+(i+1)+' 組')+'</small>'+LEVEL_DEFINITIONS[level].label;
      button.onclick = () => { select(level); focusWithoutScroll(el('learnPictures')); };
      root.appendChild(button);
    });
    select(selected);
    showScreen('pictures');
    requestAnimationFrame(() => focusWithoutScroll(root.querySelector('[aria-pressed=true]')));
  }

  function highlight(node,text,i) {
    const mark = document.createElement('mark');
    mark.textContent = text[i];
    node.replaceChildren(text.slice(0,i),mark,text.slice(i+1));
  }
  function step(delta) {
    cursor = (cursor+delta+cards.length)%cards.length;
    const item = cards[cursor];
    el('picturePage').textContent = (randomOrder ? '隨機' : '順序')+' · '+(cursor+1)+' / '+cards.length;
    el('pictureLetter').textContent = item.symbol;
    drawChoice(el('pictureArt'),item.symbol);
    highlight(el('pictureName'),item.word,item.accent);
    highlight(el('pictureSound'),item.syllable,item.syllable.indexOf(item.symbol));
    el('pictureHint').textContent = '左右鍵換卡 · OK 再聽一次 · 返回鍵選組';
    chant(item,el('pictureArt'),el('pictureLetter'),el('pictureHint'));
    requestAnimationFrame(() => focusWithoutScroll(el('pictureReplay')));
  }

  el('pictureOrder').onclick = () => {
    randomOrder = !randomOrder;
    el('pictureOrder').textContent = randomOrder ? '隨機學習' : '順序學習';
  };
  el('learnPictures').onclick = () => {
    cards = [...pool(selected)];
    if (randomOrder) shuffle(cards);
    cursor = 0;
    showScreen('cards');
    step(0);
  };
  el('pictureReplay').onclick = () => step(0);
  el('picturePrev').onclick = () => step(-1);
  el('pictureNext').onclick = () => step(1);
  el('playPictures').onclick = () => {
    state.settings.gameType = 'pictures';
    saveState();
    startGame();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  return {open,step,question,feedback,drawChoice,stop,group:() => selected};
})();
