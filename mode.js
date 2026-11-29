/* English Call — 통화 방식 고르기
 * 📞 그냥 통화: 대화만 이어 감. 통화 중에는 고치지 않고, 끊은 뒤 교정 결과·복습으로 정리.
 * 🛠 교정 통화: 중간중간 자연스러운 표현을 알려 주고 따라 말하게 함(+ 화면 💡 카드).
 * 기존 설정 화면의 '통화 중 코칭' 체크는 받을 때 고르는 방식으로 대체한다. */
(() => {
  'use strict';
  const orig = $('answerBtn').onclick;
  const st = document.createElement('style');
  st.textContent = '#modeRow{display:flex;flex-direction:column;align-items:center;gap:10px;margin:6px 0}#modeRow .sub{font-size:13px;color:var(--mut);text-align:center;margin-top:-4px}#coachCallBtn{min-width:220px}';
  document.head.appendChild(st);

  const row = document.createElement('div'); row.id = 'modeRow';
  row.innerHTML = '<div class="sub">📞 그냥 통화 — 대화만 쭉, 교정은 끊은 뒤에</div>' +
    '<button id="coachCallBtn">🛠 교정 통화</button><div class="sub">중간중간 고쳐 주고 따라 말하기</div>';
  $('answerBtn').after(row);

  const go = coach => { cfg.coach = coach; orig(); };
  $('answerBtn').onclick = () => go(false);
  $('coachCallBtn').onclick = () => go(true);

  // 설정 화면의 '통화 중 코칭' 체크는 숨김(받을 때 고르므로)
  const hide = () => { const c = $('f_coach'); if (c && c.closest('label')) c.closest('label').hidden = true; };
  hide(); setTimeout(hide, 1500);
})();
