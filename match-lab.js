window.MatchLab = (() => {
  const el = id => document.getElementById('match'+id);
  const record = el('Record'), message = el('Message'), level = el('Level');
  const Context = window.AudioContext || window.webkitAudioContext;
  let symbols, index = -1, active, standard;
  const url = i => 'assets/audio/zhuyin/F' + (i+1) + '.WAV';

  function stop(text) {
    standard?.pause();
    standard = null;
    const s = active;
    active = null;
    if (s) {
      clearTimeout(s.timeout);
      s.stream?.getTracks().forEach(t => t.stop());
      if (s.node) { s.node.onaudioprocess = null; s.node.disconnect(); }
      s.source?.disconnect();
      s.context?.close().catch(() => {});
    }
    record.textContent = '開始收音';
    level.value = 0;
    if (text) message.textContent = text;
  }

  function render(results = []) {
    const root = el('Ranks');
    root.textContent = '';
    for (let i=0; i<3; i++) {
      const row = document.createElement('div'), item = results[i];
      row.innerHTML = '<strong></strong><progress max="100" value="0"></progress><span></span>';
      row.children[0].textContent = item ? symbols[item.index] : '—';
      row.children[1].value = item?.similarity || 0;
      row.children[2].textContent = item ? item.similarity + '%' : '—';
      root.appendChild(row);
    }
  }

  function next(preferred) {
    stop('按 OK 開始，等畫面提示再唸一個音。停頓後自動比對，不儲存錄音。');
    const options = symbols.filter((_,i) => i !== index);
    const chosen = symbols.includes(preferred) ? preferred : options[Math.floor(Math.random()*options.length)];
    index = symbols.indexOf(chosen);
    el('Symbol').textContent = symbols[index];
    render();
    record.focus();
  }

  function capture(s, refs) {
    const context = s.context;
    const rate = context.sampleRate;
    const samples = new Float32Array(rate*8);
    let count = 0, floor = 0, onset = -1, last = 0, voiced = 0;
    const node = s.node = context.createScriptProcessor(rate > 32000 ? 1024 : 512,1,1);
    s.source = context.createMediaStreamSource(s.stream);
    s.source.connect(node);
    node.connect(context.destination); // Output remains silent.
    message.textContent = '正在測量環境音，請先安靜…';
    node.onaudioprocess = event => {
      if (active !== s) return;
      const data = event.inputBuffer.getChannelData(0);
      if (count + data.length > samples.length) return stop('沒收到清楚的單音，請靠近麥克風再試一次。');
      samples.set(data,count);
      let power = 0;
      for (const x of data) power += x*x;
      const rms = Math.sqrt(power/data.length);
      level.value = Math.min(100, rms*650);
      count += data.length;
      if (count <= rate*.48) {
        floor += rms * data.length / (rate*.48);
        return;
      }
      const gate = Math.max(.003, floor*3);
      if (onset < 0) message.textContent = '現在請唸「' + symbols[index] + '」，唸完停一下。';
      if (rms > gate) {
        if (onset < 0) onset = count-data.length;
        voiced += data.length;
        last = count;
        message.textContent = '正在收音，唸完請停一下…';
      }
      if (onset < 0) return;
      if (count-onset > rate*3) return stop('聲音持續太久，請在安靜處只唸一個音。');
      if (count-last < rate*.48) return;
      if (voiced < rate*.08) {
        onset = -1;
        voiced = 0;
        return;
      }
      stop('聲音太短或太小，請再試一次。');
      const clip = samples.subarray(Math.max(0,onset-rate*.12),last+rate*.08);
      const results = ZhuyinMatch.rank(ZhuyinMatch.resample(clip,rate),refs);
      if (!results.length) return;
      render(results);
      message.textContent = '比對完成。按 OK 重試同一個音，或選「換一個」。';
    };
  }

  record.onclick = async () => {
    if (active) return stop('已取消收音。');
    stop();
    render();
    if (!Context || !navigator.mediaDevices?.getUserMedia)
      return stop('瀏覽器不支援本機收音或音訊分析。請改用新版 Chrome。');
    const refs = window.ZhuyinBank;
    if (refs?.length !== symbols.length || typeof ZhuyinMatch === 'undefined' || !ZhuyinMatch.resample)
      return stop('標準音資料未載入，請重新整理網頁。');
    const s = active = {};
    record.textContent = '取消';
    let stage = '啟動音訊';
    s.timeout = setTimeout(() => stop(stage+'逾時，請重試。'),35000);
    try {
      const ctx = s.context = new Context();
      stage = '取得麥克風權限';
      message.textContent = '請允許麥克風權限，等提示出現再唸。';
      const ready = ctx.resume().then(() => true, () => false);
      const stream = await navigator.mediaDevices.getUserMedia({audio:true});
      if (active !== s) { stream.getTracks().forEach(t => t.stop()); return; }
      s.stream = stream;
      stage = '連接麥克風';
      const track = stream.getAudioTracks()[0];
      if (!track) return stop('找不到麥克風音軌，請檢查輸入裝置。');
      track.onended = () => { if (active === s) stop('麥克風已中斷。'); };
      const running = await ready;
      if (active !== s) return;
      if (!running || ctx.state !== 'running') return stop('音訊未啟動，請再按一次「開始收音」。');
      if (!ctx.createScriptProcessor) return stop('此瀏覽器不支援音訊分析，請使用新版 Chrome。');
      stage = '建立收音分析器';
      clearTimeout(s.timeout);
      s.timeout = setTimeout(() => stop('收音逾時，請檢查麥克風後重試。'),10000);
      capture(s,refs);
    } catch (error) {
      if (active !== s) return;
      const hints = {NotAllowedError:'請允許網站使用麥克風。',NotFoundError:'找不到麥克風。',NotReadableError:'請關閉其他收音程式。'};
      stop(stage+'失敗 ('+error.name+')。'+(hints[error.name] || '請重試。'));
    }
  };

  el('Next').onclick = () => next();
  el('F').onclick = () => next('ㄈ');
  el('Listen').onclick = () => {
    stop('聽完後選「開始收音」練習。');
    const audio = standard = new Audio(url(index));
    audio.play().catch(() => { if (standard === audio) message.textContent = '無法播放標準音，請檢查網路。'; });
  };
  window.addEventListener('pagehide', () => stop());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (active || standard)) stop('已停止，按「開始收音」再試一次。');
  });
  return {open(list) { symbols = list; next(new URLSearchParams(location.search).get('symbol')); }, stop};
})();
