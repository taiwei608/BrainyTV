(() => {
  const byId = id => document.getElementById(id);
  const start = byId('micStart'), speech = byId('micSpeech');
  const meter = byId('micMeter'), status = byId('micStatus');
  const Context = window.AudioContext || window.webkitAudioContext;
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const audioAvailable = !!(navigator.mediaDevices?.getUserMedia && Context);
  start.disabled = !audioAvailable;
  speech.disabled = !Recognition;
  byId('micSupport').textContent = '網頁收音 ' + (audioAvailable ? '可測試' : '不支援') +
    '　／　中文辨識 ' + (Recognition ? '可測試' : '不支援');
  status.textContent = audioAvailable ? '等待開始。說話時觀察音量條是否跟著跳動。' :
    '瀏覽器未提供網頁收音功能。請確認使用 HTTPS，或換瀏覽器測試。';

  let active;
  function stop(message) {
    const session = active;
    if (!session) return;
    active = null;
    clearTimeout(session.timer);
    cancelAnimationFrame(session.frame);
    session.stream?.getTracks().forEach(track => track.stop());
    session.context?.close().catch(() => {});
    session.recognition?.abort();
    meter.value = 0;
    start.textContent = '開始收音';
    speech.textContent = '測試中文辨識';
    status.textContent = message || (session.stream
      ? '已停止。最高音量 ' + session.peak + '%。' + (session.peak ? '請確認音量變化與說話同步。' : '沒有訊號，請檢查麥克風及權限。')
      : '測試已停止。');
  }

  const errors = {
    NotAllowedError: '請在 Google TV 的應用程式權限及瀏覽器網站設定中允許麥克風。',
    NotFoundError: '找不到可用的輸入裝置。系統可能沒有開放遙控器麥克風。',
    NotReadableError: '無法讀取麥克風，請關閉其他收音程式再試。'
  };

  start.onclick = async () => {
    if (active?.mode === 'level') return stop();
    stop();
    const s = active = { mode: 'level', peak: 0 };
    start.textContent = '停止收音';
    status.textContent = '等待麥克風權限，請選「允許」。';
    s.timer = setTimeout(() => stop('等待逾時。請檢查瀏覽器的麥克風權限。'), 30000);
    try {
      const context = s.context = new Context();
      const resumed = context.resume().catch(() => {});
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      if (active !== s) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      s.stream = stream;
      const track = stream.getAudioTracks()[0];
      track.onended = () => { if (active === s) stop('麥克風已中斷，請重新開始。'); };
      await resumed;
      if (active !== s) return;
      if (context.state !== 'running') return stop('瀏覽器無法啟動音量分析，請再試一次。');
      const analyser = context.createAnalyser();
      s.source = context.createMediaStreamSource(stream);
      s.source.connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      clearTimeout(s.timer);
      s.timer = setTimeout(() => stop(), 30000);
      status.textContent = '收音中 · ' + (track.label || '預設輸入') + '。請說話，再停一下，觀察音量變化。';
      function draw() {
        if (active !== s) return;
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (const x of samples) sum += (x - 128) ** 2;
        const level = Math.min(100, Math.round(400 * Math.sqrt(sum / samples.length) / 128));
        meter.value = Math.max(level, meter.value * .84);
        s.peak = Math.max(s.peak, level);
        s.frame = requestAnimationFrame(draw);
      }
      draw();
    } catch (error) {
      if (active === s) stop((errors[error.name] || '收音失敗，請重試。') + ' (' + error.name + ')');
    }
  };

  speech.onclick = () => {
    if (active?.mode === 'speech') return stop();
    stop();
    const s = active = {mode: 'speech'};
    try {
      const r = s.recognition = new Recognition();
      r.lang = 'zh-TW';
      speech.textContent = '停止辨識';
      status.textContent = '正在啟動中文辨識…';
      r.onstart = () => { if (active === s) status.textContent = '請唸「ㄅ、ㄆ、ㄇ、ㄈ」，唸完停一下。'; };
      r.onresult = e => {
        if (active === s) stop('辨識結果「' + e.results[0][0].transcript.slice(0, 45) + '」　僅供測試，不評分。');
      };
      r.onerror = e => { if (active === s) stop('辨識失敗 (' + e.error + ')。請檢查權限、網路及瀏覽器支援。'); };
      r.onend = () => { if (active === s) stop('未辨識出文字。可再試說「今天天氣很好」。'); };
      s.timer = setTimeout(() => stop('辨識逾時，請重新測試。'), 15000);
      r.start();
    } catch (error) { stop('無法啟動辨識 (' + error.name + ')'); }
  };

  window.MicTest = {stop};
  window.addEventListener('pagehide', () => stop());
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
})();
