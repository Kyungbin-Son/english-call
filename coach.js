/* English Call — 코칭·복습 모듈
 * 1) 통화 중: 내가 말할 때마다 화면에 '💡 더 자연스럽게' 카드(대안 표현·구동사 포함)
 * 2) 종료 화면: 교정마다 대안 표현·예문, '이럴 땐 이렇게' 표현, 통화 중 코칭 메모
 * 3) 복습 연습: 고쳐 말하기 퀴즈 → Sam 발음 듣고 따라 말하기 (종료 직후 / 수신 화면에서 언제든)
 * 4) 말 끊김 방지 설정: 기본 대기 3.5초, '✋ 눌러야만 보내기' 모드 */
(() => {
  'use strict';
  if (!window.EC) return;
  const e = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const wait = ms => new Promise(r => setTimeout(r, ms));

  const css = document.createElement('style');
  css.textContent = '.tip{align-self:flex-end;max-width:88%;background:#0b1222;border-left:3px solid var(--yel);border-radius:10px;padding:8px 10px;font-size:14px}' +
    '.tip b{color:#86efac}.tip .mut{font-size:12px}.pill2{display:inline-block;font-size:11px;padding:2px 8px;border-radius:999px;background:var(--line);color:var(--fg);margin-bottom:4px}' +
    '#drill .big{font-size:18px;margin:6px 0}#drAns>div{margin-top:6px}.sw{display:flex;align-items:center;gap:10px;margin:8px 0}.sw input{width:auto;transform:scale(1.3)}';
  document.head.appendChild(css);

  // ── 설정: 코칭은 기본으로 켬 (말 끝 대기 시간은 사용자가 정한 값 그대로)
  if (cfg.coach === undefined) { cfg.coach = true; saveCfg(); }
  const card = document.createElement('div');
  card.className = 'card'; card.id = 'coachCard';
  card.innerHTML = '<label>코칭 · 말 끊김 방지</label>' +
    '<label class="sw"><input type="checkbox" id="f_coach"> 통화 중 코칭 (Sam이 자연스러운 표현을 알려 주고 따라 말하게 함 + 화면에 💡 카드)</label>' +
    '<label class="sw"><input type="checkbox" id="f_manual"> ✋ 눌러야만 보내기 (생각할 시간이 필요할 때 — 자동 전송 안 함)</label>' +
    '<div class="mut">자동 전송일 때는 위의 \'말 끝 판단(초)\'만큼 조용하면 보냅니다. um·and·because처럼 말이 이어질 단어로 끝날 때만 1초 더 기다려요.</div>';
  ($('azCard') || $('keyCard')).after(card);
  const _fill = fillSetup;
  fillSetup = function () { _fill(); $('f_coach').checked = cfg.coach !== false; $('f_manual').checked = !!cfg.manual; };
  const _read = readSetup;
  readSetup = function () { _read(); cfg.coach = $('f_coach').checked; cfg.manual = $('f_manual').checked; saveCfg(); };
  if (!$('setup').hidden) fillSetup();

  // 수동 모드 안내 문구
  const _status = setStatus;
  setStatus = function (t) { if (cfg.manual && /자동 전송/.test(t || '')) t = '🎙️ 듣는 중 — 다 말했으면 ✋ 버튼을 눌러 주세요'; _status(t); };

  // ── 통화 중 💡 카드
  let tips = [];
  const _add = addMsg;
  addMsg = function (who, text) {
    if (log.length === 0) tips = [];
    _add(who, text);
    if (who !== 'Me' || !active || cfg.coach === false) return;
    const bubble = $('log').lastElementChild;
    let prev = ''; for (let i = log.length - 2; i >= 0; i--) if (log[i].who === 'AI') { prev = log[i].text; break; }
    EC._api({ action: 'tip', said: text, prev }).then(j => {
      if (!j || !j.better) return;
      tips.push({ said: text, better: j.better, alt: j.alt, note_ko: j.note_ko });
      const d = document.createElement('div'); d.className = 'tip';
      d.innerHTML = '💡 <b>' + e(j.better) + '</b>' + (j.alt ? '<div>🔁 ' + e(j.alt) + '</div>' : '') + (j.note_ko ? '<div class="mut">' + e(j.note_ko) + '</div>' : '');
      if (bubble && bubble.parentNode) { bubble.after(d); d.scrollIntoView({ block: 'nearest' }); }
    }).catch(() => {});
  };

  // ── 종료 화면: 풍부한 교정 결과
  const CAT = { grammar: '문법', naturalness: '자연스러움', 'phrasal verb': '구동사', vocabulary: '어휘', collocation: '단어 궁합', 'word choice': '단어 선택', expression: '표현' };
  const toDrill = r => [].concat(
    (r.corrections || []).map(c => ({ id: c.id, type: 'fix', original: c.original, corrected: c.corrected, explanation_ko: c.explanation_ko, alternatives: c.alternatives || [], example: c.example || '' })),
    (r.expressions || []).map(x => ({ id: x.id, type: 'expr', original: x.situation_ko, corrected: x.expression, explanation_ko: x.meaning_ko, alternatives: [], example: x.example || '' })));
  renderResult = function (r) {
    r = r || {};
    let h = '';
    if (r.summary_ko) h += '<div class="card">' + e(r.summary_ko) + '</div>';
    const items = toDrill(r);
    if (items.length) h += '<button class="primary" id="drNow" style="width:100%;margin-top:10px">🔁 지금 바로 고쳐 말하기·따라 말하기 (' + items.length + '개)</button>';
    if (r.review_results && r.review_results.length) {
      h += '<h2>복습 결과</h2><div class="card">';
      for (const x of r.review_results) { const it = review.find(v => v.id === x.id); h += '<div class="' + (x.result === 'correct' ? 'ok' : x.result === 'incorrect' ? 'bad' : 'mut') + '">' + (x.result === 'correct' ? '✔' : x.result === 'incorrect' ? '✘' : '–') + ' ' + e(it ? it.corrected : x.id) + '</div>'; }
      h += '</div>';
    }
    if ((r.corrections || []).length) {
      h += '<h2>✏️ 교정 · 더 자연스럽게</h2>';
      for (const c of r.corrections) h += '<div class="corr"><span class="pill2">' + e(CAT[c.category] || c.category || '교정') + '</span><div><s>' + e(c.original) + '</s></div><div>→ <b>' + e(c.corrected) + '</b></div>' +
        ((c.alternatives || []).length ? '<div class="mut">🔁 이렇게도: ' + c.alternatives.map(e).join(' / ') + '</div>' : '') +
        (c.example ? '<div class="mut">📝 예문: ' + e(c.example) + '</div>' : '') + '<div class="mut">' + e(c.explanation_ko) + '</div></div>';
    }
    if ((r.expressions || []).length) {
      h += '<h2>💬 이럴 땐 이렇게</h2>';
      for (const x of r.expressions) h += '<div class="corr"><div class="mut">' + e(x.situation_ko) + '</div><div><b>' + e(x.expression) + '</b></div><div class="mut">' + e(x.meaning_ko) + '</div>' + (x.example ? '<div class="mut">📝 ' + e(x.example) + '</div>' : '') + '</div>';
    }
    if (tips.length) {
      h += '<h2>💡 통화 중 코칭 메모</h2>';
      for (const t of tips) h += '<div class="corr"><div class="mut">' + e(t.said) + '</div><div>→ <b>' + e(t.better) + '</b></div>' + (t.alt ? '<div class="mut">🔁 ' + e(t.alt) + '</div>' : '') + (t.note_ko ? '<div class="mut">' + e(t.note_ko) + '</div>' : '') + '</div>';
    }
    if ((r.good_expressions || []).length) h += '<h2>잘한 표현</h2><div class="card">' + r.good_expressions.map(g => '👍 ' + e(g)).join('<br>') + '</div>';
    $('doneBody').innerHTML = h || '<p class="mut">결과가 비어 있습니다.</p>';
    if ($('drNow')) $('drNow').onclick = () => runDrill(items, false);
  };

  // ── 복습 연습 화면
  const sec = document.createElement('section');
  sec.id = 'drill'; sec.hidden = true;
  sec.innerHTML = '<div class="top"><span id="drProg"></span><button class="ghost" id="drQuit">그만하기</button></div>' +
    '<h1 style="margin:6px 0">🔁 복습 연습</h1><div class="card" id="drCard"></div>' +
    '<div id="drLive" class="msg live" style="margin:10px 0;max-width:100%;min-height:22px"></div><div id="drHint" class="mut"></div>' +
    '<div class="row" id="drBtns" style="margin-top:10px"><button id="drSend">✋ 말 끝</button><button id="drSkip">건너뛰기 ▶</button></div>' +
    '<div id="drEnd" hidden style="margin-top:10px"><button class="primary" id="drHome" style="width:100%">처음 화면으로</button></div>';
  document.body.insertBefore(sec, document.querySelector('script'));

  const ringBtn = document.createElement('button');
  ringBtn.id = 'drillBtn'; ringBtn.textContent = '🔁 복습 연습 (고쳐 말하기·따라 말하기)'; ringBtn.style.cssText = 'margin-top:10px;width:100%';
  $('toSetup').before(ringBtn);
  ringBtn.onclick = async () => {
    EC.unlock(); EC.ensureCtx();
    ringBtn.disabled = true; ringBtn.textContent = '불러오는 중…';
    try { const j = await EC._api({ action: 'drillItems' }); runDrill(j.items || [], true); }
    catch (err) { alert('불러오지 못했어요: ' + err.message); }
    ringBtn.disabled = false; ringBtn.textContent = '🔁 복습 연습 (고쳐 말하기·따라 말하기)';
  };

  const expand = s => String(s || '').toLowerCase().replace(/[’‘]/g, "'").replace(/\bcan't\b/g, 'can not').replace(/\bwon't\b/g, 'will not')
    .replace(/n't\b/g, ' not').replace(/'re\b/g, ' are').replace(/'ve\b/g, ' have').replace(/'ll\b/g, ' will').replace(/'m\b/g, ' am').replace(/'d\b/g, ' would')
    .replace(/\b(it|that|what|he|she|there|here|who|where)'s\b/g, '$1 is').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  function sim(a, b) {
    const x = expand(a), y = expand(b); if (!x.length || !y.length) return 0;
    const dp = new Array(y.length + 1).fill(0);
    for (let i = 1; i <= x.length; i++) { let prev = 0; for (let j = 1; j <= y.length; j++) { const t = dp[j]; dp[j] = x[i - 1] === y[j - 1] ? prev + 1 : Math.max(dp[j], dp[j - 1]); prev = t; } }
    return 2 * dp[y.length] / (x.length + y.length);
  }

  let drillOn = false, skipFlag = false;
  async function hear() { try { return await EC.listen(); } catch (err) { setStatus('⚠️ ' + err.message); await wait(1500); return ''; } }
  async function sayText(t) {
    skipSpeech = false;
    try {
      if (EC.hasTts()) { const j = await EC._api({ action: 'tts', text: t, voice: EC.cloudVoice(), rate: EC.rateStr() }); if (!drillOn || skipFlag) return; await EC.play(j.audio); }
      else await new Promise(res => { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; u.onend = u.onerror = res; speechSynthesis.speak(u); } catch (er) { res(); } });
    } catch (err) { setStatus('⚠️ 소리 재생 실패: ' + err.message); }
  }
  $('drSend').onclick = () => { if (listenCtl) listenCtl.finish(); };
  $('drSkip').onclick = () => { skipFlag = true; skipSpeech = true; if (listenCtl) listenCtl.finish(); };
  $('drQuit').onclick = () => { drillOn = false; skipSpeech = true; if (listenCtl) listenCtl.finish(); show('ring'); };
  $('drHome').onclick = () => show('ring');

  async function drillOne(it, i, n) {
    skipFlag = false;
    $('drProg').textContent = (i + 1) + ' / ' + n; $('drLive').textContent = '';
    const expr = it.type === 'expr';
    $('drCard').innerHTML = (expr
      ? '<div class="mut">💬 이럴 땐 영어로 뭐라고 할까요?</div><div class="big"><b>' + e(it.original) + '</b></div><div class="mut">' + e(it.explanation_ko) + '</div>'
      : '<div class="mut">통화 때 한 말</div><div class="big"><s style="color:#fca5a5">' + e(it.original) + '</s></div><div class="mut">' + e(it.explanation_ko) + '</div>') + '<div id="drAns"></div>';
    const ans = html => { $('drAns').insertAdjacentHTML('beforeend', '<div>' + html + '</div>'); };
    // 1단계: 스스로 말해 보기
    setStatus(expr ? '🎙️ 영어로 말해 보세요 (모르겠으면 건너뛰기)' : '🎙️ 자연스럽게 고쳐서 말해 보세요 (모르겠으면 건너뛰기)');
    const a1 = await hear(); if (!drillOn) return null;
    const s1 = skipFlag ? 0 : Math.max.apply(null, [it.corrected].concat(it.alternatives || []).map(t => sim(a1, t)));
    const quiz = s1 >= 0.75;
    if (a1 && !skipFlag) ans('내 답: ' + e(a1));
    ans('<span class="' + (quiz ? 'ok' : 'bad') + '">' + (quiz ? '✔ 맞았어요!' : '이렇게 말해요 👇') + '</span>');
    ans('✅ <b class="ok">' + e(it.corrected) + '</b>');
    if ((it.alternatives || []).length) ans('<span class="mut">🔁 이렇게도: ' + it.alternatives.map(e).join(' / ') + '</span>');
    if (it.example) ans('<span class="mut">📝 예문: ' + e(it.example) + '</span>');
    // 2단계: 듣고 따라 말하기 (최대 2번)
    skipFlag = false; let rep = false;
    for (let t = 0; t < 2 && drillOn && !skipFlag; t++) {
      setStatus('🔊 들어 보세요'); $('drLive').textContent = '';
      await sayText(it.corrected); if (!drillOn || skipFlag) break;
      setStatus('🎙️ 따라 말해 보세요');
      const a2 = await hear(); if (!drillOn || skipFlag) break;
      if (sim(a2, it.corrected) >= 0.8) { rep = true; ans('<span class="ok">👍 좋아요! 정확해요.</span>'); break; }
      ans('<span class="mut">' + (a2 ? '들린 말: ' + e(a2) + ' — ' : '') + (t === 0 ? '한 번 더 들어 볼게요' : '괜찮아요, 다음에 또 연습해요') + '</span>');
    }
    if (drillOn) await wait(skipFlag ? 200 : 1500);
    return { id: it.id, quiz, rep };
  }

  async function runDrill(items, record) {
    items = (items || []).filter(x => x && x.corrected);
    if (!items.length) { alert('연습할 표현이 아직 없어요. 통화를 하면 쌓입니다.'); return; }
    EC.unlock(); EC.ensureCtx();
    const saved = { s: cfg.s, manual: cfg.manual, setLive, removeLive, setStatus };
    cfg.s = 2.2; cfg.manual = false;
    setLive = t => { $('drLive').textContent = t || ''; }; removeLive = () => {}; setStatus = t => { $('drHint').textContent = t || ''; };
    $('drEnd').hidden = true; $('drBtns').hidden = false; show('drill');
    drillOn = true; const res = [];
    try { for (let i = 0; i < items.length && drillOn; i++) { const r = await drillOne(items[i], i, items.length); if (r) res.push(r); } }
    finally { cfg.s = saved.s; cfg.manual = saved.manual; setLive = saved.setLive; removeLive = saved.removeLive; setStatus = saved.setStatus; EC.micOff(); }
    if (!drillOn) return;
    drillOn = false;
    let applied = 0;
    if (record && res.length) { try { applied = (await EC._api({ action: 'drillResult', results: res.filter(r => r.id).map(r => ({ id: r.id, result: r.quiz ? 'correct' : 'incorrect' })) })).applied || 0; } catch (err) {} }
    const q = res.filter(r => r.quiz).length, rp = res.filter(r => r.rep).length;
    $('drProg').textContent = '끝!'; $('drLive').textContent = ''; $('drHint').textContent = '';
    $('drCard').innerHTML = '<div class="big">🎉 ' + res.length + '개 연습 완료</div><div>스스로 맞힌 것 ' + q + '개 · 따라 말하기 성공 ' + rp + '개</div>' +
      (record ? '<div class="mut" style="margin-top:6px">' + (applied ? '복습 기록에 ' + applied + '개 반영했어요 (같은 표현은 하루 한 번만 반영).' : '오늘 이미 복습한 표현이라 기록은 그대로예요. 연습은 얼마든지 더 해도 돼요.') + '</div>'
        : '<div class="mut" style="margin-top:6px">오늘 표현은 내일부터 통화 첫머리 퀴즈와 \'복습 연습\'에 나옵니다.</div>');
    $('drBtns').hidden = true; $('drEnd').hidden = false;
  }
})();
