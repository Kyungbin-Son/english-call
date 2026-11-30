/* English Call — 통화 후 정밀 분석 (헤이링 방식)
 * 끊으면 대화 전문을 Gemini(서버의 chat)에 보내 두 갈래로 분석한다(동시에 요청 → 빠르고, 답이 길어 잘리는 위험도 줄임).
 *   A: 틀린 표현(문법·단어 선택·구동사·전치사…) / 더 정확한 단어 / 구동사 / 비슷한 말 구분(revise·rewrite…) / 일상 vs 학술 표현
 *   B: 내가 길게 말한 문단을 원어민처럼 자연스럽게, 한 단계 위(격식·학술)로 패러프레이징 + 외울 덩어리 표현
 * 종료 화면은 탭으로 정리: 틀린 표현 · 다시 말하기 · 어휘·구동사 · 저장된 교정 · (면접 피드백) · 전문
 * 결과는 이 폰에 저장해 '노트 → 통화 분석'에서 다시 볼 수 있다. 모든 영어 문장에 🔊(듣기)·🐢(천천히). */
(() => {
  'use strict';
  if (!window.EC) return;
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const snd = (t, slow) => window.ecSnd ? window.ecSnd(t, slow !== false) : '';
  const LS_A = 'englishCall.analysis.v1';

  const css = document.createElement('style');
  css.textContent = '.atabs{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px;-webkit-overflow-scrolling:touch}.atabs button{flex:0 0 auto;padding:9px 12px;font-size:14px;border-radius:999px}.atabs button.on{background:var(--acc);color:#052e16}' +
    '.apane .corr{border-left-color:var(--blue)}.apane .err{border-left-color:#f87171}.apane .para{border-left-color:#a78bfa}.reg{display:inline-block;font-size:12px;padding:1px 8px;border-radius:999px;margin-left:6px;vertical-align:middle}' +
    '.reg.daily{background:#14532d}.reg.academic{background:#1e3a8a}.reg.both{background:#334155}.chips span{display:inline-block;background:#334155;border-radius:999px;padding:3px 10px;margin:4px 6px 0 0;font-size:16px}' +
    '.akey{font-size:21px;font-weight:700;color:#86efac}.saidx{font-size:16px;color:#fca5a5;text-decoration:line-through}.asum{line-height:1.6}';
  document.head.appendChild(css);

  /* ───── 종료 화면 탭 ───── */
  const top = document.createElement('div'); top.id = 'anaTop';
  const tabs = document.createElement('div'); tabs.className = 'atabs'; tabs.id = 'anaTabs';
  $('doneStatus').after(top); top.after(tabs);
  const P = {};
  const PANES = [['err', '틀린 표현'], ['para', '다시 말하기'], ['vocab', '어휘·구동사'], ['saved', '저장된 교정'], ['prof', '면접 피드백'], ['tx', '전문']];
  let last = tabs;
  for (const [k, label] of PANES) {
    const b = document.createElement('button'); b.dataset.k = k; b.textContent = label; tabs.appendChild(b);
    const d = document.createElement('div'); d.className = 'apane'; d.id = 'ap_' + k; d.hidden = true; last.after(d); last = d; P[k] = { b, d, label };
  }
  P.saved.d.appendChild($('doneBody'));
  if ($('profFb')) P.prof.d.appendChild($('profFb'));
  if ($('doneTx')) P.tx.d.appendChild($('doneTx'));
  function pick(k) { for (const x in P) { P[x].b.classList.toggle('on', x === k); P[x].d.hidden = x !== k; } }
  tabs.onclick = ev => { const b = ev.target.closest('button'); if (b) pick(b.dataset.k); };
  const setCount = (k, n) => { P[k].b.textContent = P[k].label + (n ? ' ' + n : ''); };

  /* ───── 분석 요청 ───── */
  const COMMON = 'You are an expert ESL speaking coach. Below is the transcript of a spoken practice phone call between a tutor (Sam, or a professor in interview practice) and Clair, an upper-intermediate adult Korean learner of English (a clinical psychologist who needs both everyday and academic English). Her lines come from speech recognition: ignore punctuation and capitalisation, and do not "correct" words that were obviously mis-recognised. Lines starting with "(한국어)" are Korean help requests; do not treat them as errors, but you may use the English she needed. All explanations (fields ending in _ko) are in natural Korean; everything else in natural spoken English. Return ONLY one JSON object, no markdown, no comments.';
  const PROMPT_A = COMMON + `

JSON shape:
{"errors":[{"said":"the short clause from her line that contains the problem, copied as she said it","fixed":"the same clause minimally corrected so it is correct and natural","type":"grammar|tense|article|preposition|word choice|collocation|phrasal verb|word order|Konglish|naturalness","why_ko":"한 문장 설명"}],
 "vocab":[{"used":"plain, vague or repeated word/phrase she used","better":["more precise or natural option","another option"],"register":"daily|academic|both","note_ko":"선택지 사이 뉘앙스 차이 1~2문장","example":"one natural example sentence about what she talked about"}],
 "phrasal":[{"phrasal":"a useful phrasal verb","instead_of":"the word or phrase she used (or could have used) instead","meaning_ko":"뜻","example":"example sentence tied to her topic"}],
 "nuance":[{"words":["revise","rewrite","edit"],"diff_ko":"쓰임 차이 2문장 이내","examples":["short example 1","short example 2"]}],
 "register":[{"daily":"how to say it casually","academic":"how to say it in academic or professional English","note_ko":"언제 어느 쪽을 쓰는지"}]}

Rules:
- errors: real mistakes only, the most important first, at most 12. Merge repeated identical mistakes into one. Keep her meaning. In "fixed" change only what is needed.
- vocab: up to 6. phrasal: up to 6. nuance: up to 4 groups of near-synonyms she used or needed. register: up to 4 pairs tied to what she actually talked about.
- Use empty arrays when there is nothing worth listing.`;
  const PROMPT_B = COMMON + `

JSON shape:
{"overall_ko":"2~3문장: 오늘 잘한 점과 가장 먼저 고칠 패턴 2가지",
 "paraphrases":[{"original":"her turn as she said it (remove only fillers like um/uh)","natural":"how a fluent speaker would say the same thing in natural spoken English: keep ALL her meaning and roughly the same length","advanced":"a more polished version (professional or academic register when the topic allows)","changes_ko":["주요 변경점 1","주요 변경점 2"],"chunks":["reusable phrase from natural","another"]}]}

Rules:
- Choose her longest or most important turns, at most 6, each at least about 12 words. Skip turns that are already natural.
- changes_ko: at most 3 short items. chunks: at most 3 short phrases worth memorising.`;

  function parseLoose(t) {
    t = String(t || '').replace(/```(?:json)?/gi, '');
    const a = t.indexOf('{'); if (a < 0) throw new Error('JSON 없음');
    t = t.slice(a);
    try { return JSON.parse(t.slice(0, t.lastIndexOf('}') + 1)); } catch (x) {}
    // 잘린 답: 마지막으로 완성된 값까지만 남기고 괄호를 닫음
    const st = []; let inS = false, esc = false, cut = -1;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (inS) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inS = false; continue; }
      if (c === '"') inS = true;
      else if (c === '{' || c === '[') st.push(c === '{' ? '}' : ']');
      else if (c === '}' || c === ']') { st.pop(); cut = i; }
      else if (c === ',') cut = i - 1;
    }
    for (let i = cut; i > 0; i--) {
      const head = t.slice(0, i + 1).replace(/,\s*$/, '');
      const s2 = []; let q = false, es = false;
      for (const c of head) { if (q) { if (es) es = false; else if (c === '\\') es = true; else if (c === '"') q = false; continue; } if (c === '"') q = true; else if (c === '{' || c === '[') s2.push(c === '{' ? '}' : ']'); else if (c === '}' || c === ']') s2.pop(); }
      if (q) continue;
      try { return JSON.parse(head + s2.reverse().join('')); } catch (x) {}
    }
    throw new Error('분석 결과를 읽지 못했어요');
  }
  async function ask(system, transcript) {
    const j = await EC._api({ action: 'chat', system, contents: [{ role: 'user', parts: [{ text: 'TRANSCRIPT\n' + transcript }] }] });
    return parseLoose(j.text);
  }

  /* ───── 그리기 ───── */
  const REG = { daily: '일상', academic: '학술', both: '둘 다' };
  const TYPE = { grammar: '문법', tense: '시제', article: '관사', preposition: '전치사', 'word choice': '단어 선택', collocation: '단어 궁합', 'phrasal verb': '구동사', 'word order': '어순', Konglish: '콩글리시', naturalness: '자연스러움' };
  const arr = x => Array.isArray(x) ? x : [];
  function htmlErr(a) {
    const L = arr(a && a.errors).filter(x => x && x.fixed);
    if (!L.length) return '<p class="mut">눈에 띄는 오류가 없었어요 👍</p>';
    return '<button class="primary" data-drill="err" style="width:100%;margin:6px 0">🎧 고친 문장 듣고 따라 말하기 (' + L.length + '개)</button>' +
      L.map(x => '<div class="corr err"><span class="pill2">' + e(TYPE[x.type] || x.type || '교정') + '</span><div class="saidx">' + e(x.said) + '</div>' +
        '<div class="akey">' + e(x.fixed) + snd(x.fixed) + '</div><div class="mut" style="margin-top:4px">' + e(x.why_ko) + '</div></div>').join('');
  }
  function htmlPara(b) {
    const L = arr(b && b.paraphrases).filter(x => x && x.natural);
    if (!L.length) return '<p class="mut">길게 말한 문단이 없어서 패러프레이징할 게 없어요.</p>';
    return '<button class="primary" data-drill="para" style="width:100%;margin:6px 0">🎧 자연스러운 버전 쉐도잉 (' + L.length + '개)</button>' +
      L.map(x => '<div class="corr para"><div class="lab" style="margin-top:0">내가 한 말</div><div class="mut" style="font-size:15px">' + e(x.original) + '</div>' +
        '<div class="lab">원어민처럼 자연스럽게</div><div class="en">' + e(x.natural) + snd(x.natural) + '</div>' +
        (x.advanced ? '<div class="lab">한 단계 위 (격식·학술)</div><div class="en2">' + e(x.advanced) + snd(x.advanced) + '</div>' : '') +
        (arr(x.changes_ko).length ? '<div class="lab">바뀐 점</div><div class="mut">' + arr(x.changes_ko).map(c => '· ' + e(c)).join('<br>') + '</div>' : '') +
        (arr(x.chunks).length ? '<div class="lab">외워 둘 표현</div><div class="chips">' + arr(x.chunks).map(c => '<span>' + e(c) + snd(c, false) + '</span>').join('') + '</div>' : '') + '</div>').join('');
  }
  function htmlVocab(a) {
    let h = '';
    const V = arr(a && a.vocab), PH = arr(a && a.phrasal), N = arr(a && a.nuance), RG = arr(a && a.register);
    if (V.length) h += '<h2>🔎 더 정확한 단어</h2>' + V.map(x => '<div class="corr"><div class="saidx" style="text-decoration:none;color:var(--mut)">' + e(x.used) + ' →</div>' +
      arr(x.better).map(w => '<span class="alt akey" style="font-size:19px">' + e(w) + snd(w, false) + '</span>').join('') +
      (x.register ? '<span class="reg ' + e(x.register) + '">' + e(REG[x.register] || x.register) + '</span>' : '') +
      '<div class="mut" style="margin-top:6px">' + e(x.note_ko) + '</div>' + (x.example ? '<div class="en2" style="margin-top:6px">' + e(x.example) + snd(x.example, false) + '</div>' : '') + '</div>').join('');
    if (PH.length) h += '<h2>🧩 구동사</h2>' + PH.map(x => '<div class="corr"><div class="akey">' + e(x.phrasal) + snd(x.phrasal, false) + '</div><div class="mut">' + e(x.meaning_ko) + (x.instead_of ? ' · <s>' + e(x.instead_of) + '</s> 대신' : '') + '</div>' +
      (x.example ? '<div class="en2" style="margin-top:6px">' + e(x.example) + snd(x.example, false) + '</div>' : '') + '</div>').join('');
    if (N.length) h += '<h2>⚖️ 비슷한 말 구분</h2>' + N.map(x => '<div class="corr"><div class="chips">' + arr(x.words).map(w => '<span>' + e(w) + '</span>').join('') + '</div><div class="mut" style="margin-top:6px">' + e(x.diff_ko) + '</div>' +
      arr(x.examples).map(s => '<div class="en2" style="margin-top:6px">' + e(s) + snd(s, false) + '</div>').join('') + '</div>').join('');
    if (RG.length) h += '<h2>🎓 일상 ↔ 학술 표현</h2>' + RG.map(x => '<div class="corr"><div class="lab" style="margin-top:0"><span class="reg daily" style="margin:0">일상</span></div><div class="en2">' + e(x.daily) + snd(x.daily, false) + '</div>' +
      '<div class="lab"><span class="reg academic" style="margin:0">학술</span></div><div class="en2">' + e(x.academic) + snd(x.academic, false) + '</div><div class="mut" style="margin-top:6px">' + e(x.note_ko) + '</div></div>').join('');
    return h || '<p class="mut">이번 통화에서는 따로 정리할 어휘가 없었어요.</p>';
  }
  const drillItems = (k, a, b) => k === 'err'
    ? arr(a && a.errors).filter(x => x && x.fixed).map(x => ({ type: 'fix', original: x.said, corrected: x.fixed, explanation_ko: x.why_ko, alternatives: [], example: '' }))
    : arr(b && b.paraphrases).filter(x => x && x.natural).map(x => ({ type: 'fix', original: x.original, corrected: x.natural, explanation_ko: arr(x.changes_ko).join(' · '), alternatives: x.advanced ? [x.advanced] : [], example: '' }));
  function bindDrill(root, a, b) { root.querySelectorAll('[data-drill]').forEach(btn => { btn.onclick = () => window.ecDrill && window.ecDrill(drillItems(btn.dataset.drill, a, b), false); }); }

  // 노트 화면에서도 쓰는 전체 렌더
  window.ecRenderAnalysis = (res, root) => {
    const a = res.a || {}, b = res.b || {};
    root.innerHTML = (b.overall_ko ? '<div class="card asum">' + e(b.overall_ko) + '</div>' : '') +
      '<h2>❌ 틀린 표현</h2>' + htmlErr(a) + '<h2>🔄 다시 말하기 (패러프레이징)</h2>' + htmlPara(b) + htmlVocab(a);
    bindDrill(root, a, b);
  };

  /* ───── 저장 ───── */
  const loadAll = () => { try { return JSON.parse(localStorage.getItem(LS_A) || '[]'); } catch (x) { return []; } };
  function saveOne(rec) { try { const all = loadAll().filter(x => x.sid !== rec.sid); all.unshift(rec); localStorage.setItem(LS_A, JSON.stringify(all.slice(0, 40))); } catch (x) {} }
  window.ecAnalyses = loadAll;

  /* ───── 끊을 때 ───── */
  const _end = endCall;
  endCall = async function () {
    const has = log.some(l => l.who === 'Me');
    const prof = /^(grenyer|sellbom|research)$/.test(cfg.topic);
    P.prof.b.hidden = !prof; P.saved.b.hidden = false;
    top.innerHTML = ''; tabs.hidden = !has;
    P.err.d.innerHTML = P.para.d.innerHTML = P.vocab.d.innerHTML = ''; setCount('saved', 0);
    if (has) {
      const transcript = log.map(l => (l.who === 'AI' ? 'Sam: ' : 'Clair: ') + l.text).join('\n');
      const sid = sessionId, meta = { sid, date: new Date(startedAt || Date.now()).toISOString(), mins: Math.round((Date.now() - startedAt) / 60000), topic: cfg.topic };
      const wait = '<div class="card mut">분석 중… (10~40초)</div>';
      P.err.d.innerHTML = P.para.d.innerHTML = P.vocab.d.innerHTML = wait;
      top.innerHTML = '<div class="card mut asum" id="anaSum">통화 전체를 분석하고 있어요…</div>';
      setCount('err', 0); pick('err');
      const pa = ask(PROMPT_A, transcript), pb = ask(PROMPT_B, transcript);
      const res = { a: null, b: null };
      const fail = (k, err) => '<div class="card mut">⚠️ 분석을 받지 못했어요(' + e(err.message) + '). 저장된 교정·전문 탭은 그대로 볼 수 있어요.</div>';
      pa.then(a => {
        res.a = a; P.err.d.innerHTML = htmlErr(a); P.vocab.d.innerHTML = htmlVocab(a);
        setCount('err', arr(a.errors).length); bindDrill(P.err.d, res.a, res.b);
      }).catch(err => { P.err.d.innerHTML = P.vocab.d.innerHTML = fail('a', err); });
      pb.then(b => {
        res.b = b; P.para.d.innerHTML = htmlPara(b); bindDrill(P.para.d, res.a, res.b);
        top.innerHTML = b.overall_ko ? '<div class="card asum">' + e(b.overall_ko) + '</div>' : '';
      }).catch(err => { P.para.d.innerHTML = fail('b', err); top.innerHTML = ''; });
      Promise.allSettled([pa, pb]).then(() => { if (res.a || res.b) saveOne(Object.assign(meta, res)); });
    }
    return _end.apply(this, arguments);
  };
  // 서버 결과(저장된 교정)가 오면 탭 이름에 개수 표시
  window.ecOnServerResult = r => setCount('saved', (r.corrections || []).length + (r.expressions || []).length);
  const _ag = $('againBtn').onclick;
  $('againBtn').onclick = () => { EC.stopAudio(); _ag && _ag(); };
})();
