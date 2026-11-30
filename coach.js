/* English Call — 코칭·복습 모듈
 * 1) 통화 중(교정 통화): 내가 말할 때마다 화면에 '💡 더 자연스럽게' 카드
 * 2) 종료 화면 '저장된 교정' 칸: 교정마다 대안 표현·예문 — 모든 영어 문장에 🔊(듣기)·🐢(천천히)
 * 3) 복습(쉐도잉): 고친 표현을 크게 보여 주고 → 들려주고 → 따라 말하기. '퀴즈 먼저'를 켜면 스스로 고쳐 말해 본 뒤 공개
 * 4) 말 끊김 방지 설정: '✋ 눌러야만 보내기' 모드 */
(() => {
  'use strict';
  if (!window.EC) return;
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wait = ms => new Promise(r => setTimeout(r, ms));

  const css = document.createElement('style');
  css.textContent =
    '.tip{align-self:flex-end;max-width:88%;background:#0b1222;border-left:3px solid var(--yel);border-radius:10px;padding:8px 10px;font-size:15px}' +
    '.tip b{color:#86efac}.tip .mut{font-size:14px}.pill2{display:inline-block;font-size:12px;padding:2px 8px;border-radius:999px;background:var(--line);color:var(--fg);margin-bottom:6px}' +
    '.snd{background:#334155;border-radius:999px;padding:3px 9px;font-size:15px;font-weight:400;margin-left:6px;vertical-align:middle;line-height:1.3}.snd:active{background:var(--blue)}' +
    '.en{font-size:19px;line-height:1.45}.en2{font-size:17px;line-height:1.45}.lab{font-size:13px;color:var(--mut);margin-top:8px}' +
    '.alt{display:block;margin-top:6px}' +
    '#drill .orig{font-size:16px;color:#fca5a5;text-decoration:line-through}#drill .target{font-size:24px;font-weight:700;color:#86efac;line-height:1.4;margin:6px 0}' +
    '#drill .card{font-size:16px}#drFeed>div{margin-top:8px;font-size:16px}#drQuizSw{font-size:13px;color:var(--mut);display:flex;align-items:center;gap:6px}#drQuizSw input{width:auto}';
  document.head.appendChild(css);

  // ── 🔊 듣기 버튼(문서 전체에서 공용)
  window.ecSnd = (t, slow = true) => t ? '<button class="snd" data-say="' + e(t) + '" aria-label="듣기">🔊</button>' + (slow ? '<button class="snd" data-say="' + e(t) + '" data-slow="1" aria-label="천천히">🐢</button>' : '') : '';
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('.snd'); if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    EC.unlock && EC.unlock();
    EC.say(b.dataset.say, !!b.dataset.slow).catch(err => alert('소리를 못 냈어요: ' + err.message));
  }, true);
  const snd = window.ecSnd;

  // ── 설정
  if (cfg.coach === undefined) { cfg.coach = false; saveCfg(); }
  const card = document.createElement('div');
  card.className = 'card'; card.id = 'coachCard';
  card.innerHTML = '<label>말 끊김 방지</label>' +
    '<label class="sw"><input type="checkbox" id="f_coach"> 통화 중 코칭</label>' +
    '<label class="sw"><input type="checkbox" id="f_manual"> ✋ 눌러야만 보내기 (자동 전송 안 함)</label>';
  ($('azCard') || $('keyCard')).after(card);
  const _fill = fillSetup;
  fillSetup = function () { _fill(); $('f_coach').checked = cfg.coach !== false; $('f_manual').checked = !!cfg.manual; };
  const _read = readSetup;
  readSetup = function () { _read(); cfg.coach = $('f_coach').checked; cfg.manual = $('f_manual').checked; saveCfg(); };
  if (!$('setup').hidden) fillSetup();

  const _status = setStatus;
  setStatus = function (t) { if (cfg.manual && /^🎙️ (듣는 중|계속)/.test(t || '')) t = '🎙️ 듣는 중 — 다 말했으면 ✋ 보내기'; _status(t); };

  // ── 통화 중 💡 카드 (교정 통화만)
  let tips = [];
  const _add = addMsg;
  addMsg = function (who, text) {
    if (log.length === 0) tips = [];
    _add(who, text);
    if (who !== 'Me' || !active || cfg.coach === false) return;
    const bubble = $('log').lastElementChild;
    let prev = ''; for (let i = log.length - 2; i >= 0; i--) if (log[i].who === 'AI') { prev = log[i].text; break; }
    EC._api({ action: 'tip', said: text, prev }).then(j => {
      if (!j || !j.better || !bubble.isConnected) return;
      tips.push({ said: text, better: j.better, alt: j.alt, note_ko: j.note_ko });
      const d = document.createElement('div'); d.className = 'tip';
      d.innerHTML = '💡 <b>' + e(j.better) + '</b>' + (j.alt ? '<div>🔁 ' + e(j.alt) + '</div>' : '') + (j.note_ko ? '<div class="mut">' + e(j.note_ko) + '</div>' : '');
      bubble.after(d); d.scrollIntoView({ block: 'nearest' });
    }).catch(() => {});
  };
  window.ecTips = () => tips;

  // ── 종료 화면: 서버가 저장한 교정(다음 복습에 나옴)
  const CAT = { grammar: '문법', naturalness: '자연스러움', 'phrasal verb': '구동사', vocabulary: '어휘', collocation: '단어 궁합', 'word choice': '단어 선택', expression: '표현' };
  const toDrill = r => [].concat(
    (r.corrections || []).map(c => ({ id: c.id, type: 'fix', original: c.original, corrected: c.corrected, explanation_ko: c.explanation_ko, alternatives: c.alternatives || [], example: c.example || '' })),
    (r.expressions || []).map(x => ({ id: x.id, type: 'expr', original: x.situation_ko, corrected: x.expression, explanation_ko: x.meaning_ko, alternatives: [], example: x.example || '' })));
  const corrCard = c => '<div class="corr"><span class="pill2">' + e(CAT[c.category] || c.category || '교정') + '</span>' +
    '<div><s>' + e(c.original) + '</s></div><div class="en">→ <b>' + e(c.corrected) + '</b>' + snd(c.corrected) + '</div>' +
    ((c.alternatives || []).length ? '<div class="lab">이렇게도 말해요</div>' + c.alternatives.map(a => '<span class="alt en2">' + e(a) + snd(a, false) + '</span>').join('') : '') +
    (c.example ? '<div class="lab">예문</div><div class="en2">' + e(c.example) + snd(c.example, false) + '</div>' : '') +
    '<div class="mut" style="margin-top:6px">' + e(c.explanation_ko) + '</div></div>';
  window.ecCorrCard = corrCard;
  renderResult = function (r) {
    r = r || {};
    let h = '';
    if (r.summary_ko) h += '<div class="card">' + e(r.summary_ko) + '</div>';
    const items = toDrill(r);
    if (items.length) h += '<button class="primary" id="drNow" style="width:100%;margin-top:10px">🎧 이 교정들 듣고 따라 말하기 (' + items.length + '개)</button>';
    if (r.review_results && r.review_results.length) {
      h += '<h2>지난 표현 복습 결과</h2><div class="card">';
      for (const x of r.review_results) { const it = review.find(v => v.id === x.id); h += '<div class="' + (x.result === 'correct' ? 'ok' : x.result === 'incorrect' ? 'bad' : 'mut') + '">' + (x.result === 'correct' ? '✔' : x.result === 'incorrect' ? '✘' : '–') + ' ' + e(it ? it.corrected : x.id) + '</div>'; }
      h += '</div>';
    }
    if ((r.corrections || []).length) { h += '<h2>✏️ 다음 복습에 저장된 교정</h2>'; h += r.corrections.map(corrCard).join(''); }
    if ((r.expressions || []).length) {
      h += '<h2>💬 이럴 땐 이렇게</h2>';
      for (const x of r.expressions) h += '<div class="corr"><div class="mut">' + e(x.situation_ko) + '</div><div class="en"><b>' + e(x.expression) + '</b>' + snd(x.expression) + '</div><div class="mut">' + e(x.meaning_ko) + '</div>' + (x.example ? '<div class="en2" style="margin-top:6px">' + e(x.example) + snd(x.example, false) + '</div>' : '') + '</div>';
    }
    if (tips.length) {
      h += '<h2>💡 통화 중 코칭 메모</h2>';
      for (const t of tips) h += '<div class="corr"><div class="mut">' + e(t.said) + '</div><div class="en">→ <b>' + e(t.better) + '</b>' + snd(t.better) + '</div>' + (t.alt ? '<div class="en2">🔁 ' + e(t.alt) + snd(t.alt, false) + '</div>' : '') + (t.note_ko ? '<div class="mut">' + e(t.note_ko) + '</div>' : '') + '</div>';
    }
    if ((r.good_expressions || []).length) h += '<h2>👍 잘한 표현</h2><div class="card">' + r.good_expressions.map(g => e(g)).join('<br>') + '</div>';
    $('doneBody').innerHTML = h || '<p class="mut">결과가 비어 있습니다.</p>';
    if ($('drNow')) $('drNow').onclick = () => runDrill(items, false);
    if (window.ecOnServerResult) window.ecOnServerResult(r);
  };

  // ── 복습(쉐도잉) 화면
  const sec = document.createElement('section');
  sec.id = 'drill'; sec.hidden = true;
  sec.innerHTML = '<div class="top"><span id="drProg" class="mut"></span><label id="drQuizSw"><input type="checkbox" id="drQuiz"> 퀴즈 먼저</label><button class="ghost" id="drQuit">그만하기</button></div>' +
    '<div class="card" id="drCard"></div>' +
    '<div id="drLive" class="msg live" style="max-width:100%;min-height:22px;align-self:stretch"></div><div id="drHint" class="mut" style="font-size:14px"></div>' +
    '<div id="drFeed"></div>' +
    '<div class="row" id="drBtns"><button id="drSend">✋ 다 말함</button><button id="drAgain">🔁 다시</button><button class="primary" id="drNext">다음 ▶</button></div>' +
    '<div id="drEnd" hidden><button class="primary" id="drHome" style="width:100%">처음 화면으로</button></div>';
  document.body.insertBefore(sec, document.querySelector('script'));
  $('drQuiz').checked = !!cfg.drillQuiz;
  $('drQuiz').onchange = () => { cfg.drillQuiz = $('drQuiz').checked; saveCfg(); };

  const ringBtn = $('drillBtn');
  ringBtn.onclick = async () => {
    EC.unlock(); EC.ensureCtx();
    ringBtn.disabled = true;
    try { const j = await EC._api({ action: 'drillItems' }); runDrill(j.items || [], true); }
    catch (err) { alert('불러오지 못했어요: ' + err.message); }
    ringBtn.disabled = false;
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
  const passMark = t => expand(t).length > 10 ? 0.7 : 0.8;

  let drillOn = false, act = null; // act: 'next' | 'again'
  async function hear() { try { return await EC.listen(); } catch (err) { setStatus('⚠️ ' + err.message); await wait(1500); return ''; } }
  const stopAll = () => { EC.stopAudio(); if (listenCtl) listenCtl.finish(); };
  $('drSend').onclick = () => { if (listenCtl) listenCtl.finish(); };
  $('drNext').onclick = () => { act = 'next'; stopAll(); };
  $('drAgain').onclick = () => { act = 'again'; stopAll(); };
  $('drQuit').onclick = () => { drillOn = false; stopAll(); show('ring'); };
  $('drHome').onclick = () => show('ring');

  function cardHtml(it, reveal) {
    const expr = it.type === 'expr';
    let h = (expr ? '<div class="lab" style="margin-top:0">💬 이럴 땐 영어로?</div><div style="font-size:18px">' + e(it.original) + '</div>'
      : '<div class="lab" style="margin-top:0">통화 때 한 말</div><div class="orig">' + e(it.original) + '</div>');
    if (it.explanation_ko) h += '<div class="mut" style="margin-top:4px">' + e(it.explanation_ko) + '</div>';
    if (!reveal) return h + '<div class="target" style="color:var(--mut)">🤔 …</div>';
    h += '<div class="target">' + e(it.corrected) + snd(it.corrected) + '</div>';
    if ((it.alternatives || []).length) h += '<div class="lab">이렇게도 말해요</div>' + it.alternatives.map(a => '<span class="alt en2">' + e(a) + snd(a, false) + '</span>').join('');
    if (it.example) h += '<div class="lab">예문</div><div class="en2">' + e(it.example) + snd(it.example, false) + '</div>';
    return h;
  }
  const feed = html => { $('drFeed').insertAdjacentHTML('beforeend', '<div>' + html + '</div>'); };
  const waitAct = () => new Promise(r => { const t = setInterval(() => { if (act || !drillOn) { clearInterval(t); r(); } }, 100); });

  async function drillOne(it, i, n) {
    act = null; $('drProg').textContent = (i + 1) + ' / ' + n; $('drLive').textContent = ''; $('drFeed').innerHTML = '';
    let quiz = null;
    if (cfg.drillQuiz) {   // 퀴즈 먼저: 스스로 고쳐 말해 보기
      $('drCard').innerHTML = cardHtml(it, false);
      setStatus((it.type === 'expr' ? '🎙️ 영어로 말해 보세요' : '🎙️ 자연스럽게 고쳐 말해 보세요') + ' (모르겠으면 🔁 → 정답 보기)');
      const a1 = await hear(); if (!drillOn || act === 'next') return { id: it.id, quiz: false, rep: false, skipped: act === 'next' };
      const s1 = act ? 0 : Math.max.apply(null, [it.corrected].concat(it.alternatives || []).map(t => sim(a1, t)));
      quiz = s1 >= 0.75; act = null;
      if (a1) feed('내 답: ' + e(a1) + ' — <span class="' + (quiz ? 'ok">✔ 맞았어요' : 'bad">이렇게 말해요 👇') + '</span>');
    }
    $('drCard').innerHTML = cardHtml(it, true);
    // 쉐도잉: 듣기 → 따라 말하기 (못 따라 하면 천천히 한 번 더)
    let rep = false;
    for (let t = 0; t < 3 && drillOn; t++) {
      act = null; $('drLive').textContent = '';
      setStatus(t === 1 ? '🐢 천천히 들어 보세요' : '🔊 들어 보세요');
      await EC.say(it.corrected, t === 1).catch(() => {}); if (!drillOn) break; if (act === 'next') break;
      act = null; setStatus('🎙️ 따라 말해 보세요');
      const a2 = await hear(); if (!drillOn || act === 'next') break; if (act === 'again') { t--; continue; }
      const sc = sim(a2, it.corrected);
      if (sc >= passMark(it.corrected)) { rep = true; feed('<span class="ok">👍 좋아요! (' + Math.round(sc * 100) + '%)</span>'); break; }
      feed('<span class="mut">' + (a2 ? '들린 말: ' + e(a2) + ' (' + Math.round(sc * 100) + '%)' : '잘 안 들렸어요') + (t < 2 ? ' — 한 번 더' : '') + '</span>');
    }
    if (drillOn && act !== 'next') { setStatus('🔊 버튼으로 몇 번이든 더 들을 수 있어요 · 🔁 다시 따라 하기 · 다음 ▶'); act = null; await waitAct(); if (act === 'again' && drillOn) return drillOne(it, i, n); }
    return { id: it.id, quiz, rep };
  }

  async function runDrill(items, record) {
    items = (items || []).filter(x => x && x.corrected);
    if (!items.length) { alert('연습할 표현이 아직 없어요. 통화를 하면 쌓입니다.'); return; }
    EC.unlock(); EC.ensureCtx();
    const saved = { manual: cfg.manual, setLive, removeLive, setStatus };
    cfg.manual = false;
    setLive = t => { $('drLive').textContent = t || ''; }; removeLive = () => {}; setStatus = t => { $('drHint').textContent = t || ''; };
    $('drEnd').hidden = true; $('drBtns').hidden = false; show('drill');
    drillOn = true; const res = [];
    try { for (let i = 0; i < items.length && drillOn; i++) { const r = await drillOne(items[i], i, items.length); if (r) res.push(r); } }
    finally { cfg.manual = saved.manual; setLive = saved.setLive; removeLive = saved.removeLive; setStatus = saved.setStatus; EC.micOff(true); }
    if (!drillOn) return;
    drillOn = false;
    let applied = 0, recorded = false;
    const graded = res.filter(r => r.id && r.quiz !== null && !r.skipped);
    if (record && graded.length) { recorded = true; try { applied = (await EC._api({ action: 'drillResult', results: graded.map(r => ({ id: r.id, result: r.quiz ? 'correct' : 'incorrect' })) })).applied || 0; } catch (err) {} }
    const rp = res.filter(r => r.rep).length, q = graded.filter(r => r.quiz).length;
    $('drProg').textContent = '끝!'; $('drLive').textContent = ''; $('drHint').textContent = ''; $('drFeed').innerHTML = '';
    $('drCard').innerHTML = '<div class="target" style="color:var(--fg)">🎉 ' + res.length + '개 연습 완료</div><div>따라 말하기 성공 ' + rp + '개' + (graded.length ? ' · 스스로 맞힌 것 ' + q + '개' : '') + '</div>' +
      '<div class="mut" style="margin-top:6px">' + (record ? (recorded ? (applied ? '복습 기록에 ' + applied + '개 반영했어요.' : '오늘 이미 반영된 표현이라 기록은 그대로예요.') : '복습 기록(졸업)에 반영하려면 위의 \'퀴즈 먼저\'를 켜고 연습하세요.') : '이 표현들은 노트에서 언제든 다시 들을 수 있어요.') + '</div>';
    $('drBtns').hidden = true; $('drEnd').hidden = false;
  }
  window.ecDrill = runDrill;
})();
