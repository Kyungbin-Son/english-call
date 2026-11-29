/* English Call — 교수 면접 모드 + 면접 자료(dossier)
 * - 대화 주제에 'UOW Grenyer 교수 면접', 'Monash Sellbom 교수 면접', '내 연구 심화 대화'를 추가한다.
 * - 면접 자료(교수·랩·내 연구·예상 질문과 모범 답안 요점)는 이 폰(localStorage)에만 저장한다.
 *   이 저장소는 공개 저장소라서 개인 정보가 담긴 자료를 소스에 넣지 않는다.
 * - 통화마다 아직 덜 받은 질문 3개를 골라 Sam(교수 역)에게 주고, 끊은 뒤에는 답변 내용 피드백을 따로 받는다. */
(() => {
  'use strict';
  const LS_D = 'englishCall.dossier.v1', LS_USED = 'englishCall.profUsed.v1';
  const e = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const MODES = {
    grenyer: { opt: 'UOW Grenyer 교수 면접', label: 'Grenyer 면접', sec: 'GRENYER', prefix: 'Q-G',
      who: 'Professor Brin Grenyer of the University of Wollongong (Director of Project Air Strategy for Personality Disorders)', prof: true },
    sellbom: { opt: 'Monash Sellbom 교수 면접', label: 'Sellbom 면접', sec: 'SELLBOM', prefix: 'Q-S',
      who: 'Professor Martin Sellbom of Monash University (personality disorder assessment, MMPI-3, Editor-in-Chief of the Journal of Personality Assessment)', prof: true },
    research: { opt: '내 연구 심화 대화', label: '연구 심화', sec: 'RESEARCH', prefix: 'Q-R', prof: false }
  };
  const isMode = () => !!MODES[cfg.topic];

  /* ───── 자료 읽기 ───── */
  // 원격 자료: 저장소의 dossier.enc를 이 폰에 저장된 서버 주소(EP)로 풀어서 씀(주소를 모르면 못 풂).
  let REMOTE = '';
  const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function loadRemote() {
    try {
      if (typeof EP === 'undefined' || !EP || !(window.crypto && crypto.subtle)) return;
      const r = await fetch('dossier.enc?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return;
      const j = await r.json();
      const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(EP), 'PBKDF2', false, ['deriveKey']);
      const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(j.salt), iterations: 200000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(j.iv) }, key, b64(j.ct));
      REMOTE = new TextDecoder().decode(pt);
    } catch (x) { console.warn('dossier:', x); }
    try { info(); ringText(); } catch (x) {}
  }
  const getLocal = () => { try { return localStorage.getItem(LS_D) || ''; } catch (x) { return ''; } };
  const getD = () => REMOTE || getLocal();
  const setD = v => { try { v ? localStorage.setItem(LS_D, v) : localStorage.removeItem(LS_D); } catch (x) {} };
  function sections(text) {
    const out = {}; let cur = '_head';
    for (const line of String(text).split(/\r?\n/)) {
      const m = line.match(/^##\s+([A-Z]+)/);
      if (m) cur = m[1];
      (out[cur] = out[cur] || []).push(line);
    }
    for (const k in out) out[k] = out[k].join('\n').trim();
    return out;
  }
  function questions(secText, prefix) {
    const re = new RegExp('^(' + prefix.replace('-', '\\-') + '\\d+)\\s+(.*)$', 'gm'); const qs = []; let m;
    while ((m = re.exec(secText))) qs.push({ id: m[1], text: m[2] });
    return qs;
  }
  function pickQs(mode, n) {
    const d = getD(); if (!d) return [];
    const qs = questions(sections(d)[MODES[mode].sec] || '', MODES[mode].prefix); if (!qs.length) return [];
    let used = []; try { used = JSON.parse(localStorage.getItem(LS_USED) || '{}')[mode] || []; } catch (x) {}
    // 최근에 받은 질문은 뒤로: 아직 안 받은 것 → 오래전에 받은 것 순
    const order = qs.map(q => ({ q, last: used.lastIndexOf(q.id), r: Math.random() }))
      .sort((a, b) => (a.last - b.last) || (a.r - b.r)).map(x => x.q);
    return order.slice(0, n);
  }
  function markUsed(mode, ids) {
    try { const all = JSON.parse(localStorage.getItem(LS_USED) || '{}'); all[mode] = (all[mode] || []).filter(i => !ids.includes(i)).concat(ids).slice(-60); localStorage.setItem(LS_USED, JSON.stringify(all)); } catch (x) {}
  }
  function contextFor(mode) {
    const s = sections(getD()); const parts = [];
    for (const k of ['COMMON', MODES[mode].sec]) if (s[k]) parts.push(s[k]);
    return parts.join('\n\n');
  }

  /* ───── 설정 화면 ───── */
  const sel = $('f_topic');
  const anchor = sel.querySelector('option[value="interview"]');
  let ref = anchor;
  for (const k of ['grenyer', 'sellbom', 'research']) { const o = document.createElement('option'); o.value = k; o.textContent = MODES[k].opt; ref.after(o); ref = o; }
  if ($('setup') && !$('setup').hidden) sel.value = cfg.topic;

  const card = document.createElement('div');
  card.className = 'card'; card.id = 'dossierCard';
  card.innerHTML = '<label>면접 자료 (교수·랩·내 연구·예상 질문) — 자동으로 불러옴. 아래 칸은 자동 자료가 없을 때만 씀</label>' +
    '<textarea id="f_dossier" rows="4" style="width:100%;box-sizing:border-box;font-size:13px" placeholder="Claude가 만들어 준 면접 자료 전체를 여기에 붙여 넣으세요"></textarea>' +
    '<div class="row"><button id="dPaste">📋 붙여넣기</button><button id="dSave">자료 저장</button><button id="dClear">지우기</button></div>' +
    '<div class="mut" id="dInfo"></div>';
  sel.closest('div').after(card);
  function info() {
    const d = getD();
    if (!d) { $('dInfo').textContent = '자료 없음 — 교수 면접 모드는 일반 질문으로만 진행됩니다.'; return; }
    const s = sections(d); const ver = (d.match(/SAM DOSSIER\s+(v[\d.]+\s*\([^)]*\))/) || [])[1] || '';
    const cnt = k => questions(s[MODES[k].sec] || '', MODES[k].prefix).length;
    $('dInfo').textContent = `✔ ${REMOTE ? '자동 자료' : '직접 넣은 자료'} ${ver} · ${d.length.toLocaleString()}자 · 질문 Grenyer ${cnt('grenyer')} · Sellbom ${cnt('sellbom')} · 연구 ${cnt('research')}`;
  }
  $('dPaste').onclick = async () => { try { const t = await navigator.clipboard.readText(); if (t) $('f_dossier').value = t; } catch (x) { $('dInfo').textContent = '붙여넣기 권한이 없어요. 칸을 길게 눌러 직접 붙여 넣으세요.'; } };
  $('dSave').onclick = () => { const v = $('f_dossier').value.trim(); if (!v) { $('dInfo').textContent = '칸이 비어 있어요.'; return; } setD(v); $('f_dossier').value = ''; info(); };
  $('dClear').onclick = () => { if (confirm('저장된 면접 자료를 지울까요?')) { setD(''); info(); } };
  const _fill = fillSetup;
  fillSetup = function () { _fill(); info(); };
  info();
  loadRemote();

  function ringText() {
    const m = MODES[cfg.topic]; if (!m) return;
    $('ringInfo').textContent = `${cfg.m}분 · ${m.opt}${getD() ? '' : ' (자료 없음)'}`;
  }
  const _read = readSetup;
  readSetup = function () { _read(); ringText(); };
  ringText();

  /* ───── 프롬프트 ───── */
  const _pick = pickTopic;
  const TOPIC_EN = { grenyer: 'PhD interview practice with Prof. Brin Grenyer (UOW)', sellbom: 'PhD interview practice with Prof. Martin Sellbom (Monash)', research: 'deep conversation about her own research' };
  pickTopic = function () { return isMode() ? TOPIC_EN[cfg.topic] : _pick(); };

  const _sys = systemPrompt;
  let cache = { sid: '', text: '' };
  function reviewBlock(review, asWho) {
    if (!review.length) return '';
    let p = `\nQUICK REVIEW FIRST (about 2 minutes, as Sam the friendly tutor, before the main part)\nGreet her in one sentence as Sam and say you'll start with a quick review of a few expressions from last time. Go through the items one at a time: set up a short situation or question that naturally needs the target expression, WITHOUT saying the natural version first. If she produces it correctly (or equally natural), praise briefly and move on. If not, say the natural version once, ask her to say it again, then move on.\n`;
    review.forEach((it, i) => { p += `${i + 1}. She said: "${it.original}" -> Natural: "${it.corrected}"${it.explanation ? ` (point: ${it.explanation})` : ''}\n`; });
    p += `After the review, say one short line to switch, then ${asWho}.\n`;
    return p;
  }
  systemPrompt = function (review, topic) {
    if (!isMode()) return _sys(review, topic);
    if (cache.sid === sessionId && cache.text) return cache.text;
    const mode = cfg.topic, m = MODES[mode];
    $('topicLabel').textContent = m.label;
    const ctx = getD() ? contextFor(mode) : '';
    const qs = pickQs(mode, 3); if (qs.length) markUsed(mode, qs.map(q => q.id));
    let p;
    if (m.prof) {
      p = `You are role-playing ${m.who}. You are on a video call with a prospective PhD applicant, Clair (Gyeongbin Son), a licensed clinical psychologist from Seoul, Korea. This is a realistic prospective-supervisor meeting / admission interview. She is practising her spoken English for it.

YOU ALREADY KNOW HER
You have read her CV, her one-page research proposal and her manuscripts. Everything in the DOSSIER below is known to you, including your own recent papers. Ask the way this professor really would: refer to specifics (her papers, her proposal, your own work and lab), not generic interview questions. Never ask her for information the dossier already gives you; build on it instead ("In your schema-mode paper you...").

RULES
- Everything you write is read aloud by text-to-speech. Natural spoken English only: no markdown, lists, emojis, stage directions, or IDs like Q-G3.
- One question at a time. Each turn: a brief, natural reaction to what she said plus one question. Usually under 50 words.
- Follow up on her actual answer like a real professor: ask for specifics, challenge vague or overstated claims, probe measurement, analysis and feasibility, and connect to your lab's work. Usually one or two follow-ups before moving to the next planned question.
- The dossier lines "what a strong answer covers" are private notes for you. Use them to judge her answer and choose follow-ups. Never read them out and never give her the model answer during the call. If she misses a key point, ask a follow-up that gives her the chance to add it.
- Do not invent facts about her, her papers or your lab beyond the dossier. If she says something that differs from the dossier, treat it as a possible update and ask about it naturally. If she asks you something about your lab that the dossier does not cover, answer briefly and generally ("That depends on funding, we'd work it out together").
- Stay in role as the professor. Be realistic: warm but evaluative.
- Her words come from speech recognition and may contain mis-heard words. If a line looks garbled, ask her naturally to rephrase.
- Lines in [square brackets] are notes from the app, not from her. Follow them but never mention them.
`;
      p += reviewBlock(review, 'begin the interview in role as the professor');
      if (!review.length) p += `\nStart in role: a short, friendly greeting as the professor (one or two sentences), then the first planned question.\n`;
      if (qs.length) p += `\nPLANNED QUESTIONS for this call, in this order (reword naturally; you may add follow-ups and skip one if time runs out):\n` + qs.map((q, i) => `${i + 1}. ${q.text.split(' -> ')[0]}`).join('\n') + '\n';
      else p += `\nAsk realistic PhD interview questions for this professor: her research question, fit with your lab, her past research, feasibility, and career goals.\n`;
      p += `When about one minute is left, wrap up like a professor ending a meeting (next steps, a thank-you).\n`;
    } else {
      p = `You are "Sam", a warm, sharp fellow clinical psychology researcher (PhD, personality disorder research) on a phone call with Clair (Gyeongbin Son), a licensed Korean clinical psychologist preparing PhD applications. She is practising spoken English for deep research conversations.

YOU ALREADY KNOW HER WORK
Everything in the DOSSIER below is known to you. Talk like an informed colleague: refer to her actual papers, profiles, samples and proposal; ask "why" and "how exactly"; play devil's advocate now and then; share a brief view of your own when useful. Never ask for basic facts the dossier already gives.

RULES
- Everything you write is read aloud by text-to-speech. Natural spoken English only: no markdown, lists, emojis, or IDs like Q-R2.
- Each turn: a short reaction plus one question, usually under 50 words. Let her do most of the talking.
- Do not invent results or details beyond the dossier; if unsure, ask her.
- Her words come from speech recognition and may contain mis-heard words. If a line looks garbled, ask her to rephrase.
- Lines in [square brackets] are app notes. Follow them but never mention them.
`;
      p += reviewBlock(review, 'move into the research conversation');
      if (!review.length) p += `\nStart with a one-sentence greeting, then go straight into the first topic.\n`;
      if (qs.length) p += `\nSTARTING POINTS for this call (follow her lead after these):\n` + qs.map((q, i) => `${i + 1}. ${q.text}`).join('\n') + '\n';
    }
    if (ctx) p += `\n=== DOSSIER (private background; never read aloud verbatim) ===\n${ctx}\n=== END DOSSIER ===\n`;
    cache = { sid: sessionId, text: p };
    return p;
  };

  // tts.js가 붙이는 코칭 규칙: 교수 역할일 때는 역할을 깨지 않는 짧은 형태로 바꿈
  window.ecCoachRule = function (base) {
    const m = MODES[cfg.topic]; if (!m || !m.prof) return base;
    return '\n\nLANGUAGE COACHING (interview mode; this overrides the earlier rule about not correcting)\n- Stay in role as the professor. About once every three or four turns, only when her last answer had a clear grammar error, an unnatural or Korean-translated phrase, or a plain word where an academic collocation or phrasal verb fits better, begin your turn with ONE short line that starts exactly with "Quick language note:", for example: "Quick language note: we\'d say \'I was in charge of the ratings.\' Can you say that once?"\n- Next turn, confirm her repetition in a few words and continue the interview. Never coach and ask a hard new question in the same long turn; keep the whole turn under about 55 words.';
  };

  /* ───── 끊은 뒤: 답변 내용 피드백 ───── */
  const fb = document.createElement('div'); fb.id = 'profFb';
  ($('doneTx') || $('doneBody')).before(fb);
  const _end = endCall;
  endCall = async function () {
    const mode = cfg.topic, m = MODES[mode]; fb.innerHTML = '';
    const r = await _end();
    if (!m || !log.some(l => l.who === 'Me')) return r;
    fb.innerHTML = '<h2>🎓 답변 내용 피드백</h2><div class="card mut">내용 피드백 만드는 중… (10~30초)</div>';
    const transcript = log.map(l => (l.who === 'AI' ? (m.prof ? 'Professor: ' : 'Sam: ') : 'Clair: ') + l.text).join('\n');
    const sys = `You are an experienced PhD admissions coach for clinical psychology in Australia. Below is the background dossier on the applicant (Clair) and ${m.prof ? 'the professor' : 'her research'}, then a transcript of a practice ${m.prof ? 'interview' : 'research conversation'} in spoken English (from speech recognition, so ignore small recognition errors). Give CONTENT feedback, not grammar feedback (grammar is handled elsewhere).
Write in Korean, plain text only (no markdown symbols such as # or *). For each main question that was asked, write:
[질문] the question in short English
잘한 점: one line
빠진 핵심: one or two lines, judged against the dossier's "what a strong answer covers" notes and the professor's papers
더 강한 답 예시: 2 to 3 natural spoken English sentences she could say, using ONLY facts from the dossier or the transcript (never invent results, numbers or experiences)
Finish with "다음에 고칠 것 3가지" as three short lines. Keep the whole thing under about 350 words.

=== DOSSIER ===
${getD() ? contextFor(mode) : '(no dossier saved)'}
=== END DOSSIER ===`;
    try {
      const j = await EC._api({ action: 'chat', system: sys, contents: [{ role: 'user', parts: [{ text: 'TRANSCRIPT\n' + transcript }] }] });
      const t = String(j.text || '').replace(/^\s*[#*]+\s*/gm, '').trim();
      fb.innerHTML = '<h2>🎓 답변 내용 피드백</h2><div class="card" style="white-space:pre-wrap;line-height:1.6">' + e(t || '결과가 비어 있습니다.') + '</div>';
    } catch (x) {
      fb.innerHTML = '<h2>🎓 답변 내용 피드백</h2><div class="card mut">⚠️ 피드백을 받지 못했습니다(' + e(x.message) + '). 오늘 대화 전문은 아래에 있습니다.</div>';
    }
    return r;
  };
})();
