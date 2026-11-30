/* English Call — 한국어로 묻기
 * 통화 중 '🇰🇷 한국어로' 버튼을 누르면 다음 한마디를 한국어로 받아쓴다.
 * ("이럴 땐 영어로 어떻게 말해?" 같은 질문) Sam은 자연스러운 영어 표현을 알려 주고 따라 말하게 한 뒤 대화를 이어 간다.
 * 서버 받아쓰기(영어 전용)로 넘어간 상태면, 키보드(🎤 받아쓰기 포함)로 한국어를 입력하는 칸을 띄운다. */
(() => {
  'use strict';
  const MARK = '(한국어)';
  let want = false;

  // ── 통화 화면 버튼과 입력 칸
  const btn = $('koBtn'), lb = btn.querySelector('.lb');
  const setBtn = on => { btn.classList.toggle('on', on); lb.textContent = on ? '한국어 대기' : '한국어로'; };
  const box = document.createElement('div');
  box.id = 'koBox'; box.hidden = true; box.className = 'row';
  box.innerHTML = '<input id="koIn" placeholder="한국어로 입력 (키보드 🎤로 말해도 돼요)" style="flex:1"><button id="koGo" style="flex:0 0 auto">보내기</button>';
  $('hangBtn').before(box);

  btn.onclick = () => {
    if (!active) return;
    want = true; setBtn(true);
    if (listenCtl) { listenCtl.redo(); listenCtl.finish(); }       // 지금 듣던 영어는 버리고 한국어로 다시 듣기
    else { skipSpeech = true; try { speechSynthesis.cancel(); } catch (e) {} } // Sam이 말하는 중이면 끊고 바로 듣기
  };

  function typed() {
    return new Promise(resolve => {
      box.hidden = false; $('koIn').value = ''; $('koIn').focus();
      const done = () => { box.hidden = true; $('koGo').onclick = null; $('koIn').onkeydown = null; resolve($('koIn').value.trim()); };
      $('koGo').onclick = done;
      $('koIn').onkeydown = ev => { if (ev.key === 'Enter') done(); };
    });
  }

  async function listenKo() {
    setStatus('🇰🇷 한국어로 말하세요 — 예: "이럴 땐 영어로 어떻게 말해?"');
    if (window.EC && EC.sttMode && EC.sttMode() === 'server') return typed();
    window.EC_LANG = 'ko-KR';
    try { return await prev(); } finally { window.EC_LANG = 'en-US'; }
  }

  const prev = listen;
  listen = async function () {
    let said = '';
    if (!want) said = await prev();
    if (want && active) {
      want = false; setBtn(false);
      const ko = (await listenKo() || '').trim();
      if (ko) said = MARK + ' ' + ko;
      else said = '';
    }
    return said;
  };

  // ── Sam에게 한국어 줄을 다루는 규칙을 붙임(모든 대화 모드 공통)
  const KO_RULE = '\n\nKOREAN HELP REQUESTS\n- Sometimes a learner line starts with "' + MARK + '": she switched to Korean because she got stuck. Usually she is asking how to say something in English, or saying in Korean what she meant.\n- You understand Korean. Answer in English: give one or two natural ways to say it (short, spoken, at her level; include a useful phrasal verb or collocation when it fits), then continue the conversation or the interview where you left off. (She chose a coaching call only if the earlier rules say COACHING MODE; only then ask her to try saying it once herself. Otherwise do not make her repeat it.)\n- Use Korean only if she explicitly asks what an English word means; then one short Korean gloss is fine. Never switch the conversation into Korean.';
  const _api = api;
  api = function (body) {
    if (body && body.action === 'chat' && body.system) body = Object.assign({}, body, { system: body.system + KO_RULE });
    return _api(body);
  };

  // 끊으면 대기 상태 초기화
  const _end = endCall;
  endCall = function () { want = false; setBtn(false); box.hidden = true; return _end.apply(this, arguments); };
})();
