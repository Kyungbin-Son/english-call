/* English Call — Azure 자연스러운 음성(TTS) 추가 모듈
 * index.html의 기본 기능(api, speak, fillSetup, readSetup)을 감싸서
 * Azure 음성 키가 저장돼 있으면 Sam의 답을 사람 같은 목소리(MP3)로 재생한다.
 * 키가 없거나 실패하면 기존 기기 음성으로 자동 대체. */
(() => {
  'use strict';
  const AZ_VOICES = [
    ['en-US-AvaMultilingualNeural', 'Ava (미국·여) — 추천'], ['en-US-AndrewMultilingualNeural', 'Andrew (미국·남) — 추천'],
    ['en-US-EmmaMultilingualNeural', 'Emma (미국·여)'], ['en-US-BrianMultilingualNeural', 'Brian (미국·남)'],
    ['en-US-JennyNeural', 'Jenny (미국·여)'], ['en-US-GuyNeural', 'Guy (미국·남)'],
    ['en-GB-SoniaNeural', 'Sonia (영국·여)'], ['en-GB-RyanNeural', 'Ryan (영국·남)'],
    ['en-AU-NatashaNeural', 'Natasha (호주·여)'], ['en-AU-WilliamNeural', 'William (호주·남)']
  ];
  const REGIONS = ['koreacentral', 'japaneast', 'eastus', 'westus2', 'southeastasia', 'westeurope'];
  let hasTts = false, lastAudio = null;
  const player = new Audio();
  player.preload = 'auto';
  player.setAttribute('playsinline', '');

  // iOS는 사용자가 누른 순간에 한 번 재생해 둔 오디오 요소만 이후 자동 재생을 허용 → 무음 WAV로 잠금 해제
  const SILENT = (() => {
    const n = 2205, b = new Uint8Array(44 + n), v = new DataView(b.buffer);
    const w = (o, s) => [...s].forEach((c, i) => b[o + i] = c.charCodeAt(0));
    w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 22050, true); v.setUint32(28, 22050, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
    b.fill(128, 44);
    let s = ''; b.forEach(x => s += String.fromCharCode(x));
    return 'data:audio/wav;base64,' + btoa(s);
  })();
  function unlock() { try { player.src = SILENT; const p = player.play(); if (p) p.then(() => player.pause()).catch(() => {}); } catch (e) {} }

  const cloudVoice = () => cfg.az || AZ_VOICES[0][0];
  const useCloud = () => hasTts && cfg.az !== 'device';
  const rateStr = () => { const p = Math.round((cfg.r - 1) * 100); return (p >= 0 ? '+' : '') + p + '%'; };

  function playB64(b64) {
    return new Promise(res => {
      let done = false, chk = null;
      const fin = () => { if (done) return; done = true; player.onended = player.onerror = null; clearInterval(chk); res(); };
      player.onended = fin; player.onerror = fin;
      player.src = 'data:audio/mpeg;base64,' + b64;
      chk = setInterval(() => { if (skipSpeech || (typeof active !== 'undefined' && !active && !testing)) { player.pause(); fin(); } }, 150);
      const p = player.play(); if (p) p.catch(fin);
    });
  }
  let testing = false;

  // 대화 요청에 음성 합성 옵션을 붙이고, 돌아온 MP3를 다음 speak()에서 재생
  const _api = api;
  const END_RULE = '\n\nENDING THE CALL\n- If the learner says or clearly implies she wants to stop, has to go, is out of time, or wants to finish (in any wording), reply with one or two warm goodbye sentences and put [[END]] at the very end.\n- Also put [[END]] at the end whenever you say goodbye because an app note told you to end.\n- Never write [[END]] in any other case.';
  const COACH_RULE = '\n\nCOACHING MODE (this overrides the earlier rule about not correcting)\n- She wants active speaking coaching, not just chat. When her last line has a clear grammar mistake, sounds unnatural or translated from Korean, or a plain word could be replaced by a common phrasal verb, collocation or richer word, start your reply with ONE short friendly coaching moment, for example: "Quick tip: we\'d usually say \'I went to the hospital yesterday.\' Can you say that?" or "A more natural way is \'I\'m trying to brush up on my English.\' Try it!"\n- Coach one thing at a time, and not every turn: skip it when her line was fine or the issue is tiny. About every second or third turn is right.\n- When you asked her to repeat, briefly confirm her repetition next turn (if it is still off, model it once more), then move the conversation on.\n- After a coaching moment, keep the conversation going with a question. Keep the whole turn under about 50 words.';
  const END_RE = /\s*\[\[?\s*END\s*\]\]?\s*/gi;
  api = async function (body) {
    if (body && body.action === 'chat') {
      const b = Object.assign({}, body, { system: (body.system || '') + (cfg.coach !== false ? (typeof window.ecCoachRule === 'function' ? window.ecCoachRule(COACH_RULE) : COACH_RULE) : '') + END_RULE });
      if (useCloud()) Object.assign(b, { tts: true, voice: cloudVoice(), rate: rateStr() });
      const j = await _api(b);
      if (useCloud()) { lastAudio = j.audio || null; if (j.ttsError) console.warn('TTS:', j.ttsError); }
      if (j.end || END_RE.test(j.text || '')) { j.text = String(j.text || '').replace(END_RE, ' ').trim(); ending = true; }
      END_RE.lastIndex = 0;
      return j;
    }
    return _api(body);
  };
  const _speak = speak;
  speak = async function (text) {
    if (lastAudio) { const a = lastAudio; lastAudio = null; skipSpeech = false; try { speechSynthesis.cancel(); } catch (e) {} return playB64(a); }
    return _speak(text);
  };

  // 받기 버튼: 오디오 잠금 해제 후 기존 시작 함수
  const _start = startCall;
  $('answerBtn').onclick = () => { unlock(); _start(); };

  // 설정 화면에 Azure 음성 키 칸 추가
  const card = document.createElement('div');
  card.className = 'card'; card.id = 'azCard';
  card.innerHTML = '<label>사람 같은 목소리 (Azure 음성 키 · 처음 한 번만 — 본인이 붙여 넣기)</label>' +
    '<input id="f_azkey" type="password" autocomplete="off" placeholder="Azure Speech 키 1">' +
    '<select id="f_azregion" style="margin-top:8px">' + REGIONS.map(r => '<option>' + r + '</option>').join('') + '</select>' +
    '<button class="primary" id="azBtn" style="margin-top:8px;width:100%">음성 키 저장</button>' +
    '<div class="mut" id="azOut" style="margin-top:6px">키는 Apps Script에만 저장됩니다. 지역은 Speech 리소스를 만든 지역과 같아야 해요.</div>';
  $('keyCard').after(card);
  $('azBtn').onclick = async () => {
    const key = $('f_azkey').value.trim(); if (!key) return;
    $('azOut').textContent = '확인 중…';
    try {
      const j = await _api({ action: 'saveTtsKey', key, region: $('f_azregion').value });
      $('f_azkey').value = ''; hasTts = !!(j.status && j.status.hasTts);
      $('azOut').textContent = '✔ 저장했습니다. 아래 목소리에서 고르고 ▶ 듣기로 확인하세요.'; fillSetup();
    } catch (e) { $('azOut').textContent = '✘ ' + e.message; }
  };

  // 목소리 목록: Azure가 있으면 Azure 목소리 + 기기 음성 선택지
  const _fill = fillSetup;
  fillSetup = function () {
    _fill();
    if (!hasTts) return;
    const sel = $('f_voice');
    sel.innerHTML = AZ_VOICES.map(v => '<option value="' + v[0] + '">' + v[1] + '</option>').join('') + '<option value="device">기기 기본 음성 (기계음)</option>';
    sel.value = cfg.az || AZ_VOICES[0][0];
    $('azOut').textContent = '✔ 음성 키 저장됨 (바꾸려면 새 키를 넣고 저장)';
  };
  const _read = readSetup;
  readSetup = function () {
    if (!hasTts) return _read();
    cfg.az = $('f_voice').value;
    const v = $('f_voice'); const tmp = v.innerHTML; v.innerHTML = ''; // 기기 음성 저장 로직이 Azure 값을 덮어쓰지 않게
    _read(); v.innerHTML = tmp; v.value = cfg.az; saveCfg();
  };
  const _test = $('voiceTest').onclick;
  $('voiceTest').onclick = async () => {
    if (typeof active !== 'undefined' && active) return;
    readSetup();
    if (!useCloud()) return _test && _test();
    unlock(); testing = true;
    try { const j = await _api({ action: 'tts', text: 'Hi Clair, this is Sam. How was your day today?', voice: cloudVoice(), rate: rateStr() }); await playB64(j.audio); }
    catch (e) { $('azOut').textContent = '✘ ' + e.message; }
    testing = false;
  };

  // 수신 화면에 '읽어 주기' 바로가기
  const rl = document.createElement('a'); rl.href = 'reader.html'; rl.className = 'ghost'; rl.textContent = '🔈 읽어 주기'; rl.style.cssText = 'color:var(--mut);font-size:14px;text-decoration:none';
  $('toSetup').after(rl);


  // ── 음성 인식 안정화
  // iOS Safari는 연속 모드가 불안정하고, 인식기를 매번 새로 만들면 두 번째부터 먹통이 되는 경우가 있어
  // 인식기 하나를 재사용하고, 시작 전에 이전 세션이 끝나길 기다리며, 오디오 재생 요소를 비워 마이크를 넘긴다.
  // 계속 실패하면 '🎤 눌러서 말하기' 버튼을 띄워 사용자 탭으로 시작한다(탭 시작은 iOS에서 항상 허용).
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const H = {};
  let R = null, rIdle = true, idleWaiters = [];
  function getR() {
    if (R) return R;
    R = new SR(); R.lang = 'en-US'; R.interimResults = true; R.maxAlternatives = 1; R.continuous = !isIOS;
    R.onstart = () => { rIdle = false; };
    R.onend = () => { rIdle = true; const w = idleWaiters; idleWaiters = []; w.forEach(f => f()); if (H.end) H.end(); };
    R.onresult = e => { if (H.result) H.result(e); };
    R.onerror = e => { if (H.error) H.error(e); };
    return R;
  }
  const waitIdle = () => rIdle ? Promise.resolve() : new Promise(r => { idleWaiters.push(r); setTimeout(r, 1500); });
  async function startR() {
    await waitIdle();
    try { player.pause(); player.removeAttribute('src'); player.load(); } catch (e) {}
    try { getR().lang = window.EC_LANG || 'en-US'; R.start(); rIdle = false; }
    catch (e) { try { R.abort(); } catch (_) {} rIdle = false; await waitIdle(); R.start(); rIdle = false; }
  }
  const mic = document.createElement('button');
  mic.id = 'micBtn'; mic.className = 'primary'; mic.hidden = true; mic.textContent = '🎤 눌러서 말하기';
  $('sendBtn').parentElement.before(mic);
  let micHandler = null;
  mic.onclick = () => { mic.hidden = true; if (micHandler) micHandler(); };

  listen = function () {
    return new Promise((resolve, reject) => {
      let base = [], cur = '', interim = '', silenceT = null, finished = false, noHear = null, fails = 0;
      const text = () => [...base, cur, interim].join(' ').replace(/\s+/g, ' ').trim();
      const showMic = () => { if (!finished) { mic.hidden = false; setStatus('🎤 아래 버튼을 누르고 말해 주세요'); } };
      const done = v => {
        if (finished) return; finished = true;
        clearTimeout(silenceT); clearTimeout(noHear); H.result = H.error = H.end = null; micHandler = null; mic.hidden = true;
        try { R && R.abort(); } catch (e) {}
        listenCtl = null; removeLive(); resolve(v);
      };
      const begin = () => startR().then(() => { clearTimeout(noHear); noHear = setTimeout(showMic, 12000); }).catch(() => { fails++; showMic(); });
      micHandler = () => { fails = 0; begin(); };
      H.result = e => {
        const f = []; let it = '';
        for (let i = 0; i < e.results.length; i++) {
          const s = e.results[i][0].transcript.trim(); if (!s) continue;
          if (e.results[i].isFinal) { if (f.length && s.toLowerCase().startsWith(f[f.length - 1].toLowerCase())) f[f.length - 1] = s; else f.push(s); }
          else it = s;
        }
        cur = f.join(' '); interim = it; fails = 0;
        clearTimeout(noHear); mic.hidden = true; setLive(text());
        clearTimeout(silenceT); silenceT = setTimeout(() => done(text()), cfg.s * 1000);
      };
      H.error = e => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          finished = true; H.result = H.error = H.end = null; listenCtl = null; removeLive(); mic.hidden = true;
          reject(new Error('마이크·음성 인식 권한이 꺼져 있어요. 아이폰 설정 → 앱 → Safari → 마이크(그리고 설정 → 개인정보 보호 → 음성 인식)를 허용해 주세요.'));
        } else if (e.error !== 'no-speech' && e.error !== 'aborted') { fails++; setStatus('음성 인식 오류(' + e.error + ') — 다시 시도 중…'); }
      };
      H.end = () => {
        if (finished) return;
        if (cur) base.push(cur); else if (interim) base.push(interim);
        cur = ''; interim = '';
        if (fails >= 3) { showMic(); return; }
        setTimeout(() => { if (!finished) begin(); }, 250); // 짧은 침묵으로 세션이 끝나도 말 끝 판단 시간까지 계속 듣기
      };
      listenCtl = { finish: () => done(text()), redo() { base = []; cur = ''; interim = ''; clearTimeout(silenceT); silenceT = null; setLive(''); }, peek: text };
      begin();
    });
  };

  // ── 서버 받아쓰기(Azure) 모드: 아이폰 브라우저 음성 인식이 두세 번 뒤 멈추는 문제를 피하려고
  // 마이크를 직접 녹음 → 소리 크기로 말 시작·끝을 자동 감지 → 끝나면 서버에서 받아쓰기.
  // (Azure 음성 키가 없을 때만 예전 브라우저 음성 인식을 씀)
  let actx = null, mstream = null, msrc = null, proc = null, recOn = false, chunks = [], onLevel = null, onChunk = null;
  function ensureCtx() { try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) {} }
  async function micOn() {
    ensureCtx();
    if (mstream && mstream.getAudioTracks().some(t => t.readyState === 'live')) return;
    mstream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (actx.state === 'suspended') { try { await actx.resume(); } catch (e) {} }
    msrc = actx.createMediaStreamSource(mstream);
    proc = actx.createScriptProcessor(4096, 1, 1);
    proc.onaudioprocess = ev => {
      const d = ev.inputBuffer.getChannelData(0);
      if (recOn) chunks.push(new Float32Array(d));
      if (onChunk) onChunk(d, actx.sampleRate);
      if (onLevel) { let q = 0; for (let i = 0; i < d.length; i++) q += d[i] * d[i]; onLevel(Math.sqrt(q / d.length), d.length / actx.sampleRate); }
    };
    msrc.connect(proc); proc.connect(actx.destination);
  }
  function micOff() { try { proc && proc.disconnect(); msrc && msrc.disconnect(); } catch (e) {} if (mstream) mstream.getTracks().forEach(t => t.stop()); mstream = null; proc = null; msrc = null; }
  function toWav16k(bufs, rate) {
    let n = 0; bufs.forEach(b => n += b.length);
    const all = new Float32Array(n); let pos = 0; bufs.forEach(b => { all.set(b, pos); pos += b.length; });
    const ratio = rate / 16000, outLen = Math.floor(n / ratio), out = new Int16Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const a = Math.floor(i * ratio), z = Math.min(n, Math.floor((i + 1) * ratio)); let sum = 0, c = 0;
      for (let j = a; j < z; j++) { sum += all[j]; c++; }
      let v = c ? sum / c : 0; v = Math.max(-1, Math.min(1, v)); out[i] = v < 0 ? v * 0x8000 : v * 0x7FFF;
    }
    const buf = new ArrayBuffer(44 + out.length * 2), dv = new DataView(buf);
    const w = (o, t) => { for (let i = 0; i < t.length; i++) dv.setUint8(o + i, t.charCodeAt(i)); };
    w(0, 'RIFF'); dv.setUint32(4, 36 + out.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, 16000, true); dv.setUint32(28, 32000, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, out.length * 2, true);
    new Int16Array(buf, 44).set(out);
    return new Uint8Array(buf);
  }
  function toB64(u8) { let t = ''; for (let i = 0; i < u8.length; i += 0x8000) t += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(t); }

  function listenServer() {
    return new Promise((resolve, reject) => {
      let finished = false, speaking = false, silentFor = 0, heard = 0, total = 0, calib = 0, calibN = 0, floor = 0.004, hintT = null;
      const finish = async manual => {
        if (finished) return ''; finished = true;
        recOn = false; onLevel = null; clearTimeout(hintT); listenCtl = null;
        const bufs = chunks; chunks = []; micOff();
        if ((!heard && !manual) || !bufs.length) { removeLive(); resolve(''); return ''; }
        setLive('📝 받아쓰는 중…'); setStatus('📝 받아쓰는 중…');
        let text = '';
        try { const j = await _api({ action: 'stt', audio: toB64(toWav16k(bufs, actx.sampleRate)) }); text = (j.text || '').trim(); }
        catch (err) { setStatus('⚠️ 받아쓰기 실패: ' + err.message); }
        removeLive(); resolve(text); return text;
      };
      listenCtl = { finish: () => { finish(true); }, finishText: () => finish(true), redo() { chunks = []; heard = 0; speaking = false; silentFor = 0; setLive('🎙️ 듣는 중…'); }, peek: () => '' };
      onLevel = (rms, dt) => {
        total += dt;
        if (total < 0.4) { calib += rms; calibN++; floor = Math.min(0.02, Math.max(0.003, calib / calibN)); return; }
        const th = Math.max(0.012, floor * 3.2);
        if (rms > th) { if (!speaking) { speaking = true; setLive('🎙️ 말하는 중…'); } heard += dt; silentFor = 0; }
        else if (speaking) { silentFor += dt; if (!cfg.manual && silentFor >= cfg.s && heard > 0.3) finish(false); }
        if (total > (cfg.manual ? 240 : 90)) finish(false);
      };
      micOn().then(() => {
        if (finished) { micOff(); return; }
        chunks = []; recOn = true; setLive('🎙️ 듣는 중…');
        hintT = setTimeout(() => { if (!heard && !finished) setStatus('🎙️ 듣고 있어요 — 말씀하시면 자동으로 넘어가요 (✋로 바로 보내기)'); }, 15000);
      }).catch(err => {
        finished = true; onLevel = null; listenCtl = null; removeLive();
        reject(new Error('마이크를 쓸 수 없어요(' + (err.name || err.message) + '). 아이폰 설정에서 Safari 마이크를 허용해 주세요.'));
      });
    });
  }
  // ── 실시간 받아쓰기(Azure Speech SDK): 말하는 동안 글자가 바로 보이고, 말이 끝나고 설정한 시간만큼 조용하면 자동 전송.
  // 마이크 소리는 위의 녹음 경로(받기 버튼 때 잠금 해제된 오디오)로 받아 16kHz로 바꿔 SDK에 밀어 넣는다(아이폰 호환).
  // SDK나 토큰이 안 되면 그 통화부터는 위의 '말 끝난 뒤 받아쓰기' 방식으로 자동 전환.
  const SDK_URL = 'https://cdn.jsdelivr.net/npm/microsoft-cognitiveservices-speech-sdk@1.53.0/distrib/browser/microsoft.cognitiveservices.speech.sdk.bundle-min.js';
  let sdkP = null, tok = null, liveBroken = false;
  function loadSdk() {
    if (window.SpeechSDK) return Promise.resolve(window.SpeechSDK);
    if (!sdkP) sdkP = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = SDK_URL; sc.onload = () => window.SpeechSDK ? res(window.SpeechSDK) : rej(new Error('SDK 없음')); sc.onerror = () => { sdkP = null; rej(new Error('SDK 로드 실패')); }; document.head.appendChild(sc); });
    return sdkP;
  }
  async function getToken() {
    if (tok && Date.now() - tok.t < 8 * 60 * 1000) return tok;
    const j = await _api({ action: 'sttToken' });
    if (!j.token) throw new Error('토큰 없음');
    tok = { v: j.token, r: j.region, t: Date.now() }; return tok;
  }
  function to16k(d, rate, st) {
    const ratio = rate / 16000, out = [];
    let pos = st.pos;
    while (pos < d.length) { const i = Math.floor(pos); const v = Math.max(-1, Math.min(1, d[i])); out.push(v < 0 ? v * 0x8000 : v * 0x7FFF); pos += ratio; }
    st.pos = pos - d.length;
    return new Int16Array(out).buffer;
  }
  // 말이 이어질 것 같은 끝(접속사·관사·전치사·um 등)이면 1초만 더 기다림
  const TRAIL = /\b(um+|uh+|er+|ah+|hmm+|and|but|so|because|cause|or|like|i mean|you know|the|a|an|to|of|for|with|in|on|at|about|my|your|i|i'm|is|was|are|that|which|if|when|than|very|really|kind of|sort of)$/i;
  const waitMs = t => { const tail = String(t || '').toLowerCase().replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim(); return (cfg.s + (TRAIL.test(tail) ? 1 : 0)) * 1000; };
  function listenLive() {
    return new Promise((resolve, reject) => {
      let finished = false, finals = [], interim = '', silenceT = null, hintT = null, capT = null, rec = null, push = null, started = false;
      const text = () => [...finals, interim].join(' ').replace(/\s+/g, ' ').trim();
      const cleanup = () => { clearTimeout(silenceT); clearTimeout(hintT); clearTimeout(capT); onChunk = null; listenCtl = null; };
      const close = () => new Promise(r => { if (!rec) return r(); try { rec.stopContinuousRecognitionAsync(() => { try { rec.close(); } catch (e) {} r(); }, () => { try { rec.close(); } catch (e) {} r(); }); } catch (e) { r(); } setTimeout(r, 1500); });
      const finish = async () => {
        if (finished) return text(); finished = true;
        try { push && push.close(); } catch (e) {}
        await new Promise(r => setTimeout(r, 250)); // 마지막 조각이 확정될 시간
        const t = text(); cleanup(); micOff(); close(); removeLive(); resolve(t); return t;
      };
      const fallback = why => {
        if (finished) return; finished = true; cleanup(); close(); liveBroken = true;
        console.warn('실시간 받아쓰기 → 말 끝난 뒤 받아쓰기로 전환:', why);
        micOff(); listenServer().then(resolve, reject);
      };
      const bump = () => { clearTimeout(silenceT); if (cfg.manual) return; silenceT = setTimeout(() => { if (text()) finish(); }, waitMs(text())); };
      listenCtl = { finish: () => { finish(); }, finishText: finish, redo() { finals = []; interim = ''; clearTimeout(silenceT); setLive('🎙️ 듣는 중…'); }, peek: text };
      (async () => {
        const S = await loadSdk(); const tk = await getToken();
        if (finished) return;
        const sc = S.SpeechConfig.fromAuthorizationToken(tk.v, tk.r);
        sc.speechRecognitionLanguage = window.EC_LANG || 'en-US';
        sc.setProfanity(S.ProfanityOption.Raw);
        push = S.AudioInputStream.createPushStream(S.AudioStreamFormat.getWaveFormatPCM(16000, 16, 1));
        rec = new S.SpeechRecognizer(sc, S.AudioConfig.fromStreamInput(push));
        rec.recognizing = (x, e) => { if (finished) return; interim = e.result.text || ''; setLive(text() || '🎙️ 듣는 중…'); bump(); };
        rec.recognized = (x, e) => {
          if (finished) return;
          if (e.result.reason === S.ResultReason.RecognizedSpeech && e.result.text) finals.push(e.result.text);
          interim = ''; if (text()) { setLive(text()); if (!silenceT) bump(); }
        };
        rec.canceled = (x, e) => { if (finished) return; if (e.reason === S.CancellationReason.Error) { text() ? finish() : fallback(e.errorDetails); } };
        await micOn();
        if (finished) { micOff(); return; }
        const st = { pos: 0 };
        onChunk = (d, rate) => { if (push && !finished) push.write(to16k(d, rate, st)); };
        await new Promise((res, rej) => rec.startContinuousRecognitionAsync(res, err => rej(new Error(err))));
        started = true;
        setLive('🎙️ 듣는 중…');
        hintT = setTimeout(() => { if (!text() && !finished) setStatus('🎙️ 듣고 있어요 — 말씀하시면 글자가 바로 나타나요 (✋로 바로 보내기)'); }, 15000);
        capT = setTimeout(() => { if (!finished) finish(); }, cfg.manual ? 240000 : 120000);
      })().catch(err => {
        if (finished) return;
        if (err && /NotAllowed|Permission|마이크/.test(String(err.name || err.message))) { finished = true; cleanup(); close(); micOff(); removeLive(); reject(new Error('마이크를 쓸 수 없어요(' + (err.name || err.message) + '). 아이폰 설정에서 Safari 마이크를 허용해 주세요.')); return; }
        fallback(err && err.message);
      });
    });
  }

  const listenBrowser = listen;
  listen = function () {
    const gum = navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
    if (!hasTts || !gum) return listenBrowser();
    return liveBroken ? listenServer() : listenLive();
  };
  $('answerBtn').onclick = () => { unlock(); ensureCtx(); if (hasTts) loadSdk().catch(() => {}); _start(); };

  // ── 종료 화면에 오늘 대화 전문 보여 주기(분석 결과와 별도 칸이라 지워지지 않음)
  const tx = document.createElement('div'); tx.id = 'doneTx';
  $('doneBody').after(tx);
  function renderTx() {
    if (!log.length) { tx.innerHTML = ''; return; }
    tx.innerHTML = '<h2>💬 오늘 대화 전문</h2><div class="card" style="display:flex;flex-direction:column;gap:8px">' + log.map(l =>
      '<div class="msg ' + (l.who === 'AI' ? 'ai' : 'me') + '"><b>' + (l.who === 'AI' ? 'Sam' : 'Me') + '</b> ' + esc(l.text) + '</div>').join('') + '</div>';
  }
  const _end = endCall;
  endCall = async function () { removeLive(); renderTx(); const r = await _end(); renderTx(); return r; };

  // ── 끊기: 바로 종료 화면으로 넘어가고, 말하던 중이었으면 그 말까지 받아써서 대화에 넣은 뒤 저장·교정
  let hanging = false;
  $('hangBtn').onclick = async () => {
    if (hanging) return; hanging = true;
    const wasActive = active; active = false; clearInterval(tick);
    try { player.pause(); } catch (e) {}
    try { speechSynthesis.cancel(); } catch (e) {}
    const ctl = listenCtl;
    show('done'); $('doneBody').innerHTML = ''; renderTx();
    let t = '';
    if (ctl && ctl.finishText) { $('doneStatus').textContent = '📝 마지막 말 받아쓰는 중…'; try { t = await ctl.finishText(); } catch (e) {} }
    else if (ctl && ctl.peek) t = ctl.peek();
    if (t && wasActive && !(log.length && log[log.length - 1].who === 'Me' && log[log.length - 1].text === t)) addMsg('Me', t);
    micOff(); hanging = false;
    endCall();
  };

  window.EC = { sttMode: () => (!hasTts || !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) ? 'browser' : (liveBroken ? 'server' : 'live'), _api, unlock, ensureCtx, micOff, cloudVoice, rateStr, hasTts: () => hasTts, listen: () => listen(),
    play: async b64 => { testing = true; try { await playB64(b64); } finally { testing = false; } } };
  { const sc = document.createElement('script'); sc.src = 'coach.js?v=1'; document.body.appendChild(sc); }

  // 상태 확인
  _api({ action: 'status' }).then(j => { hasTts = !!(j.status && j.status.hasTts); if (!$('setup').hidden) fillSetup(); if (hasTts) setTimeout(() => loadSdk().catch(() => {}), 1500); }).catch(() => {});
})();
