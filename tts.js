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
  api = async function (body) {
    if (body && body.action === 'chat' && useCloud()) {
      const j = await _api(Object.assign({}, body, { tts: true, voice: cloudVoice(), rate: rateStr() }));
      lastAudio = j.audio || null;
      if (j.ttsError) console.warn('TTS:', j.ttsError);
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

  // 상태 확인
  _api({ action: 'status' }).then(j => { hasTts = !!(j.status && j.status.hasTts); if (!$('setup').hidden) fillSetup(); }).catch(() => {});
})();
