// 시작 진단: 단어 수준, 문법 고르기, 받아쓰기, 말하기. 중간에 멈춰도 이어서 할 수 있다.
import { html, render, shuffle, matchRatio, normWords, dayKey } from '../util.js';
import { state, save } from '../store.js';
import { content, diagAudio, wordAudio } from '../content.js';
import { buildQuiz } from '../logic.js';
import { say, stopAudio, canRecognize, recognizeOnce, recognizeMessage } from '../audio.js';
import { char } from '../tick.js';

const BANDS = 5;
const PER_BAND = 8;
const PARTS = ['vocab', 'grammar', 'dict', 'speak'];
const PART_NAME = { vocab: '단어', grammar: '문법', dict: '받아쓰기', speak: '말하기' };

function bands() {
  const list = content.ngsl;
  const size = Math.ceil(list.length / BANDS);
  return Array.from({ length: BANDS }, (_, i) => list.slice(i * size, (i + 1) * size));
}

export function diagView(root) {
  // 이어서 하는 중이면 그 문제지를, 아니면 지난번과 다른 문제지를 쓴다
  const last = state.diag[state.diag.length - 1];
  const formKey = state.meta.diagDraft?.form || (last && last.form === 'A' && content.diagForms.B ? 'B' : 'A');
  const D = content.diagForms[formKey] || content.diag;
  if (!D) {
    render(root, html`<section class="panel"><p class="note">진단 자료를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 열어 주세요.</p><a class="btn" href="#/">홈으로</a></section>`);
    return undefined;
  }
  let alive = true;
  let rec = null;
  let timer = null;
  const draft = state.meta.diagDraft || { form: D.form, startedAt: Date.now() };

  const saveDraft = () => {
    state.meta.diagDraft = draft;
    save('meta');
  };

  const top = (part, i, n) => html`
    <div class="runbar">
      <a class="runbar__close" href="#/" aria-label="홈으로 나가기">나가기</a>
      <p class="runbar__info">진단 · ${PART_NAME[part]} ${i + 1}/${n}</p>
    </div>
    <div class="bar bar--thin" aria-hidden="true"><span class="bar__have" style="width:${((i) / n) * 100}%"></span></div>`;

  function nextPart() {
    if (!alive) return;
    const part = PARTS.find((p) => !draft[p]);
    if (!part) return finish();
    ({ vocab: runVocab, grammar: runGrammar, dict: runDict, speak: runSpeak })[part]();
  }

  function intro() {
    const doneParts = PARTS.filter((p) => draft[p]).length;
    render(root, html`
      <section class="panel">
        <div class="duo">${char('jun-face-think', 84)}${char('tick-point-l', 84)}</div>
        <p class="eyebrow">${state.diag.length ? `${state.diag.length + 1}번째 진단 · 지난번과 다른 문제` : '시작 진단'}</p>
        <h1 class="panel__title">${doneParts ? '이어서 진단하기' : '지금 실력을 재 봅니다'}</h1>
        <p class="panel__sub">점수를 매기려는 시험이 아닙니다. 어디서 출발할지 정하고, 4주 뒤에 얼마나 늘었는지 비교하기 위한 기록입니다. 모르는 문제는 찍지 말고 '모르겠어요'를 누르세요.</p>
        <ol class="partlist">
          ${PARTS.map((p) => html`
            <li class="${draft[p] ? 'is-done' : ''}">
              <b>${PART_NAME[p]}</b>
              <span>${{ vocab: '뜻 고르기 40문제 · 약 5분', grammar: '알맞은 말 고르기 15문제 · 약 5분', dict: '듣고 받아 적기 5문장 · 약 5분', speak: '질문 듣고 말로 대답하기 4문제 · 약 5분' }[p]}</span>
            </li>`)}
        </ol>
        <p class="fine">말하기에서는 마이크를 씁니다. 받아 적는 데 구글의 음성 인식이 쓰이며 말소리가 구글 서버로 전송됩니다. 원하지 않으면 글자로 답할 수 있습니다.</p>
        <button class="btn btn--wide" data-act="go">${doneParts ? '이어서 하기' : '시작'}</button>
        <a class="btn btn--wide btn--ghost" href="#/">나중에</a>
      </section>`);
    root.querySelector('[data-act="go"]').addEventListener('click', nextPart);
  }

  // ---- 단어 ----
  function runVocab() {
    const items = [];
    bands().forEach((band, b) => {
      shuffle(band).slice(0, PER_BAND).forEach((w) => items.push({ band: b, id: w.id }));
    });
    const scores = new Array(BANDS).fill(0);
    const sizes = bands().map((b) => b.length);
    let i = 0;
    const show = () => {
      if (!alive) return;
      if (i >= items.length) {
        const est = Math.round(scores.reduce((sum, c, b) => sum + Math.max(0, (c / PER_BAND - 0.25) / 0.75) * sizes[b], 0));
        draft.vocab = { scores, per: PER_BAND, est, of: content.ngsl.length };
        saveDraft();
        return nextPart();
      }
      const it = items[i];
      const q = buildQuiz(it.id, 'm');
      render(root, html`
        ${top('vocab', i, items.length)}
        <section class="panel quiz">
          <div class="quiz__prompt">
            <p class="eyebrow">뜻을 고르세요</p>
            <p class="quiz__w en">${q.w.w}</p>
          </div>
          <div class="choices">
            ${q.choices.map((c, ci) => html`<button class="choice" data-i="${ci}">${c.label}</button>`)}
            <button class="choice choice--skip" data-i="-1">모르겠어요</button>
          </div>
        </section>`);
      root.querySelectorAll('.choice').forEach((b) => {
        b.addEventListener('click', () => {
          if (Number(b.dataset.i) === q.answer) scores[it.band]++;
          i++;
          show();
        });
      });
    };
    show();
  }

  // ---- 문법 ----
  function runGrammar() {
    const items = D.grammar;
    const wrong = [];
    let score = 0;
    let i = 0;
    const show = () => {
      if (!alive) return;
      if (i >= items.length) {
        draft.grammar = { score, total: items.length, wrong };
        saveDraft();
        return nextPart();
      }
      const g = items[i];
      const opts = shuffle(g.o.map((label, oi) => ({ label, right: oi === 0 })));
      render(root, html`
        ${top('grammar', i, items.length)}
        <section class="panel quiz">
          <div class="quiz__prompt">
            <p class="eyebrow">${g.q ? '빈칸에 알맞은 말을 고르세요' : '바르게 쓴 문장을 고르세요'}</p>
            <p class="quiz__ko">${g.ko}</p>
            ${g.q ? html`<p class="quiz__ex en">${g.q}</p>` : ''}
          </div>
          <div class="choices choices--en">
            ${opts.map((o, oi) => html`<button class="choice en" data-i="${oi}">${o.label}</button>`)}
            <button class="choice choice--skip" data-i="-1">모르겠어요</button>
          </div>
        </section>`);
      root.querySelectorAll('.choice').forEach((b) => {
        b.addEventListener('click', () => {
          const pick = opts[Number(b.dataset.i)];
          if (pick && pick.right) score++;
          else wrong.push(g.id);
          i++;
          show();
        });
      });
    };
    show();
  }

  // ---- 받아쓰기 ----
  function runDict() {
    const items = D.dict;
    const out = [];
    let i = 0;
    const show = () => {
      if (!alive) return;
      if (i >= items.length) {
        const avg = Math.round(out.reduce((s, x) => s + x.ratio, 0) / out.length);
        draft.dict = { avg, items: out };
        saveDraft();
        return nextPart();
      }
      const d = items[i];
      const playIt = () => say({ url: diagAudio(d.id), text: d.en });
      render(root, html`
        ${top('dict', i, items.length)}
        <section class="panel">
          <p class="eyebrow">들리는 대로 영어로 적으세요</p>
          <div class="row row--center">
            <button class="btn btn--round" data-act="play">▶ 듣기</button>
          </div>
          <p class="fine center">세 번까지 들어 보세요. 철자가 틀려도 괜찮습니다.</p>
          <textarea class="textin en" rows="3" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="들은 문장"></textarea>
          <button class="btn btn--wide" data-act="next">다음</button>
        </section>`);
      root.querySelector('[data-act="play"]').addEventListener('click', playIt);
      root.querySelector('[data-act="next"]').addEventListener('click', () => {
        const typed = root.querySelector('.textin').value.trim();
        out.push({ id: d.id, typed, ratio: Math.round(matchRatio(d.en, typed) * 100) });
        stopAudio();
        i++;
        show();
      });
      playIt();
    };
    show();
  }

  // ---- 말하기 ----
  function runSpeak() {
    const items = D.speak;
    const out = [];
    const mic = canRecognize();
    let i = 0;
    const show = (heard = '', msg = '') => {
      if (!alive) return;
      if (i >= items.length) {
        const words = out.map((x) => normWords(x.text).length);
        draft.speak = { avgWords: Math.round((words.reduce((a, b) => a + b, 0) / words.length) * 10) / 10, items: out };
        saveDraft();
        return nextPart();
      }
      const p = items[i];
      const playIt = () => say({ url: diagAudio(p.id), text: p.en });
      render(root, html`
        ${top('speak', i, items.length)}
        <section class="panel">
          <p class="eyebrow">질문에 영어 문장으로 대답하세요</p>
          <p class="script en">${p.en}</p>
          <p class="script__ko">${p.ko}</p>
          <div class="row row--center">
            <button class="btn btn--ghost" data-act="play">▶ 질문 듣기</button>
          </div>
          ${msg ? html`<p class="note">${msg}</p>` : ''}
          <label class="fine" for="ans">내 대답 (마이크로 말하거나 직접 적으세요)</label>
          <textarea id="ans" class="textin en" rows="3" autocapitalize="off" autocomplete="off" spellcheck="false">${heard}</textarea>
          <div class="stack">
            ${mic ? html`<button class="btn btn--wide" data-act="mic">마이크로 말하기</button>` : ''}
            <button class="btn btn--wide btn--ghost" data-act="next">${heard ? '이 대답으로 다음' : '다음'}</button>
          </div>
          <p class="fine center">한 단어 말고 문장으로, 두세 문장이면 더 좋습니다.</p>
        </section>`);
      root.querySelector('[data-act="play"]').addEventListener('click', playIt);
      const micBtn = root.querySelector('[data-act="mic"]');
      micBtn?.addEventListener('click', async () => {
        stopAudio();
        micBtn.disabled = true;
        micBtn.textContent = '듣고 있어요… 말하세요';
        const before = root.querySelector('.textin').value.trim();
        rec = recognizeOnce({ timeout: 15000 });
        const r = await rec;
        rec = null;
        if (!alive) return;
        if (!r.ok) return show(before, recognizeMessage(r.reason));
        show(`${before} ${r.text}`.trim());
      });
      root.querySelector('[data-act="next"]').addEventListener('click', () => {
        const text = root.querySelector('.textin').value.trim();
        out.push({ id: p.id, tense: p.tense, text });
        state.speak.push({ ts: Date.now(), kind: 'diag', id: p.id, q: p.en, text });
        save('speak');
        stopAudio();
        i++;
        show();
      });
      if (!heard && !msg) playIt();
    };
    show();
  }

  function finish() {
    const result = {
      date: dayKey(), at: Date.now(), form: draft.form,
      vocab: draft.vocab, grammar: draft.grammar, dict: draft.dict, speak: draft.speak,
    };
    state.diag.push(result);
    state.meta.diagDraft = null;
    save('diag', 'meta');
    location.hash = '#/diag/result';
  }

  intro();
  return () => {
    alive = false;
    clearTimeout(timer);
    try { rec?.stop(); } catch { /* 무시 */ }
    stopAudio();
  };
}

export function resultCard(r, D) {
  if (!r) return '';
  D = content.diagForms?.[r.form] || D;
  const units = D?.units || {};
  const byId = new Map((D?.grammar || []).map((g) => [g.id, g]));
  const weak = [...new Set((r.grammar?.wrong || []).map((id) => byId.get(id)?.unit).filter(Boolean))]
    .sort()
    .map((u) => units[u])
    .filter(Boolean);
  return html`
    <dl class="facts facts--wide">
      <div><dt>아는 단어 추정</dt><dd>약 ${r.vocab.est.toLocaleString()}개 <small>/ ${r.vocab.of.toLocaleString()}</small></dd></div>
      <div><dt>문법 고르기</dt><dd>${r.grammar.score} <small>/ ${r.grammar.total}</small></dd></div>
      <div><dt>받아쓰기 일치</dt><dd>${r.dict.avg}%</dd></div>
      <div><dt>대답 길이</dt><dd>평균 ${r.speak.avgWords}단어</dd></div>
    </dl>
    <div class="bandrow" aria-label="빈도 구간별 단어 정답 수">
      ${r.vocab.scores.map((c, i) => html`
        <div class="band">
          <span class="band__bar"><i style="height:${(c / r.vocab.per) * 100}%"></i></span>
          <span class="band__n">${c}/${r.vocab.per}</span>
          <span class="band__l">${i + 1}구간</span>
        </div>`)}
    </div>
    <p class="fine">1구간이 가장 자주 쓰는 단어, 5구간이 가장 드문 단어입니다.</p>
    ${weak.length ? html`<p class="note">문법에서 놓친 부분: ${weak.join(', ')}</p>` : html`<p class="note">문법 고르기는 모두 맞혔습니다.</p>`}
  `;
}

export function diagResultView(root) {
  const r = state.diag[state.diag.length - 1];
  if (!r) {
    location.hash = '#/diag';
    return;
  }
  render(root, html`
    <section class="panel">
      <p class="eyebrow">진단 결과 · ${r.date}</p>
      <div class="duo">${char('jun-face-proud', 84)}${char('tick-jump', 84)}</div>
      <h1 class="panel__title">출발점이 정해졌습니다</h1>
      <div class="card">${resultCard(r, content.diag)}</div>
      <p class="panel__sub">말하기 대답은 주간 기록에 담깁니다. 주 1회 기록을 보내 주시면 시제와 문장 구조를 함께 살펴보고 다음 주 자료에 반영합니다.</p>
      <a class="btn btn--wide" href="#/">홈으로</a>
    </section>`);
}
