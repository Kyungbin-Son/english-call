/* English Call — 기록·교정 노트 화면 + 서버 주소 직접 연결
 * - 수신 화면/결과 화면에서 '📚 기록·교정 노트'로 지난 통화와 교정 항목 전체를 본다.
 * - 홈 화면 앱처럼 저장소가 따로인 경우를 위해, 서버 주소(자동화용 URL)를 붙여 넣어 연결할 수 있게 한다. */
(() => {
  'use strict';
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDate = d => { const x = new Date(d); return isNaN(x) ? '' : (x.getMonth() + 1) + '/' + x.getDate() + ' ' + String(x.getHours()).padStart(2, '0') + ':' + String(x.getMinutes()).padStart(2, '0'); };
  const day = t => { const x = new Date(t); return isNaN(x) ? '-' : (x.getMonth() + 1) + '/' + x.getDate(); };

  // ── 스타일
  const st = document.createElement('style');
  st.textContent = '.tabs{display:flex;gap:8px}.tabs button{flex:1}.tabs button.on{background:#22c55e;color:#052e16}' +
    '.hitem{background:var(--card);border-radius:14px;padding:12px 14px;margin-bottom:10px}.hitem summary{cursor:pointer;list-style:none}' +
    '.hitem summary::-webkit-details-marker{display:none}.hmeta{color:var(--mut);font-size:13px}.tr{white-space:pre-wrap;font-size:13px;color:var(--mut);margin-top:8px;max-height:260px;overflow:auto}' +
    '.pill{display:inline-block;font-size:12px;padding:2px 8px;border-radius:99px;background:#334155;margin-left:6px}.pill.ok{background:#14532d}';
  document.head.appendChild(st);

  // ── 기록 화면
  const sec = document.createElement('section');
  sec.id = 'history'; sec.hidden = true;
  sec.innerHTML = '<h1>📚 기록·교정 노트</h1>' +
    '<div class="tabs"><button id="tabNotes" class="on">교정 노트</button><button id="tabCalls">통화 기록</button></div>' +
    '<div id="histStatus" class="mut"></div><div id="histBody"></div>' +
    '<button class="primary" id="histHome">처음 화면으로</button>';
  document.body.insertBefore(sec, document.querySelector('script'));

  let data = null, tab = 'notes';
  async function load() {
    $('histStatus').textContent = '불러오는 중…'; $('histBody').innerHTML = '';
    try { data = await api({ action: 'history' }); $('histStatus').textContent = ''; render(); }
    catch (err) { $('histStatus').textContent = '✘ ' + err.message; }
  }
  function render() {
    if (!data) return;
    $('tabNotes').classList.toggle('on', tab === 'notes'); $('tabCalls').classList.toggle('on', tab === 'calls');
    let h = '';
    if (tab === 'notes') {
      const c = (data.corrections || []).slice();
      const active = c.filter(x => x.status !== 'mastered').sort((a, b) => a.nextReview - b.nextReview);
      const done = c.filter(x => x.status === 'mastered').sort((a, b) => b.lastReviewed - a.lastReviewed);
      h += '<p class="mut">복습 중 ' + active.length + '개 · 졸업 ' + done.length + '개 — 다음 복습일이 된 항목은 통화 첫머리에 Sam이 퀴즈로 물어보고, 수신 화면의 \'🔁 복습 연습\'에서 언제든 따라 말하기로 연습할 수 있어요.</p>';
      if (!c.length) h += '<p class="mut">아직 교정 항목이 없어요. 통화를 하면 쌓입니다.</p>';
      const card = x => '<div class="corr">' + (x.type === 'expr' ? '<div class="mut">💬 ' + e(x.original) + '</div><div><b>' + e(x.corrected) + '</b>' : '<div><s>' + e(x.original) + '</s></div><div>→ <b>' + e(x.corrected) + '</b>') +
        (x.status === 'mastered' ? '<span class="pill ok">졸업</span>' : '<span class="pill">다음 복습 ' + day(x.nextReview) + ' · 연속 정답 ' + (x.correctStreak || 0) + '</span>') +
        '</div>' + ((x.alternatives || []).length ? '<div class="mut">🔁 이렇게도: ' + x.alternatives.map(e).join(' / ') + '</div>' : '') +
        (x.example ? '<div class="mut">📝 예문: ' + e(x.example) + '</div>' : '') + '<div class="mut">' + e(x.explanation_ko) + '</div></div>';
      if (active.length) h += '<h2>복습 중</h2>' + active.map(card).join('');
      if (done.length) h += '<h2>졸업한 표현</h2>' + done.map(card).join('');
    } else {
      const s = (data.sessions || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
      if (!s.length) h += '<p class="mut">아직 통화 기록이 없어요.</p>';
      h += s.map(x => {
        const r = x.result || {};
        const corr = (r.corrections || []).map(c => '<div class="corr"><div><s>' + e(c.original) + '</s></div><div>→ <b>' + e(c.corrected) + '</b></div><div class="mut">' + e(c.explanation_ko) + '</div></div>').join('');
        const exprs = (r.expressions || []).map(x => '<div class="corr"><div class="mut">💬 ' + e(x.situation_ko) + '</div><div><b>' + e(x.expression) + '</b></div><div class="mut">' + e(x.meaning_ko) + '</div></div>').join('');
        const good = (r.good_expressions || []).length ? '<div class="mut" style="margin-top:6px">👍 ' + r.good_expressions.map(e).join(' · ') + '</div>' : '';
        return '<details class="hitem"><summary><b>' + fmtDate(x.date) + '</b> <span class="hmeta">' + Math.round((x.durationSec || 0) / 60) + '분' +
          (x.status !== 'done' ? ' · 분석 대기' : '') + '</span><div class="hmeta">' + e(x.summary_ko || '') + '</div></summary>' +
          corr + exprs + good + (x.transcript ? '<div class="tr">' + e(x.transcript) + '</div>' : '') + '</details>';
      }).join('');
    }
    $('histBody').innerHTML = h;
  }
  $('tabNotes').onclick = () => { tab = 'notes'; render(); };
  $('tabCalls').onclick = () => { tab = 'calls'; render(); };
  $('histHome').onclick = () => show('ring');
  window.openHistory = (t) => { if (t) tab = t; show('history'); load(); };

  // ── 진입 버튼: 수신 화면 + 결과 화면
  const b1 = document.createElement('button'); b1.className = 'ghost'; b1.textContent = '📚 기록·교정 노트';
  b1.onclick = () => openHistory('notes'); $('toSetup').before(b1);
  const b2 = document.createElement('button'); b2.textContent = '📚 지난 기록·교정 노트 보기';
  b2.onclick = () => openHistory('notes'); $('againBtn').before(b2);

  // ── 서버 주소 직접 연결 (홈 화면 앱은 Safari와 저장소가 따로라 #e= 주소를 못 받는 경우)
  const pc = document.createElement('div'); pc.className = 'card'; pc.id = 'epCard';
  pc.innerHTML = '<label>서버 연결 — 자동화용 주소(https://kyungbin-son.github.io/…#e=…)를 통째로 붙여 넣기</label>' +
    '<input id="f_ep" autocomplete="off" placeholder="https://kyungbin-son.github.io/english-call/#e=…">' +
    '<button class="primary" id="epBtn" style="margin-top:8px;width:100%">연결</button><div class="mut" id="epOut" style="margin-top:6px"></div>';
  $('setup').insertBefore(pc, $('keyCard'));
  const refreshEp = () => { $('epOut').textContent = EP ? '✔ 서버 연결됨' : '연결된 서버가 없습니다. 한 번만 붙여 넣으면 이 앱에 저장돼요.'; };
  refreshEp();
  $('epBtn').onclick = async () => {
    const v = $('f_ep').value.trim(); let ep = '';
    try { const u = new URL(v); ep = new URLSearchParams(u.hash.slice(1)).get('e') || (u.hostname === 'script.google.com' ? v : ''); } catch (err) {}
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(ep)) { $('epOut').textContent = '✘ 주소 형식이 맞지 않아요. 자동화용 주소 전체를 붙여 넣어 주세요.'; return; }
    EP = ep; store.set('englishCall.ep', EP);
    $('epOut').textContent = '확인 중…';
    try { await api({ action: 'status' }); $('f_ep').value = ''; $('epOut').textContent = '✔ 연결됐어요. 새로고침합니다…'; setTimeout(() => location.reload(), 800); }
    catch (err) { $('epOut').textContent = '✘ ' + err.message; }
  };
  if (!EP) { fillSetup(); show('setup'); }
})();
