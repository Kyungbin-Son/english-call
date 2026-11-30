/* English Call — 통화 방식 고르기 (수신 화면의 두 버튼)
 * 📞 그냥 통화: 대화만 이어 감. 지난 실수는 Sam이 처음에 짧게 짚어 주기만 하고(퀴즈 없음), 통화 중 교정 없음. 끊은 뒤 분석·복습.
 * 🛠 교정 통화: 시작할 때 지난 표현 퀴즈 + 중간중간 자연스러운 표현을 알려 주고 따라 말하게 함(+ 화면 💡 카드). */
(() => {
  'use strict';
  const orig = $('answerBtn').onclick;
  const go = coach => { cfg.coach = coach; orig(); };
  $('answerBtn').onclick = () => go(false);
  $('coachCallBtn').onclick = () => go(true);
  // 설정 화면의 '통화 중 코칭' 체크는 숨김(받을 때 고르므로)
  const c = $('f_coach'); if (c && c.closest('label')) c.closest('label').hidden = true;
})();
