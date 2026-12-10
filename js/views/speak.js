// 말로 대답하기: 문법 한 장에서 배운 형태로 질문에 문장으로 대답한다
import { html, render, dayKey, toast } from '../util.js';
import { state, save } from '../store.js';
import { content, speakAudio } from '../content.js';
import { markPiece, attended } from '../logic.js';
import { say, stopAudio, canRecognize, recognizeOnce, recognizeMessage } from '../audio.js';
import { char } from '../tick.js';

const NAME = { tick: '틱', emma: '에마', mike: '마이크', sarah: '사라', staff: '직원' };

// 받아 적힌 문장을 검사하기 좋게 다듬는다 (tools/scripts/check-speak.mjs와 같은 방식)
const norm = (s) => String(s || '').toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

// 빠진 형태와 피해야 할 실수를 찾아 조언 목록으로 돌려준다
export function judge(item, text) {
  const t = norm(text);
  // 실수를 바로 짚는 조언이 있으면 그것만 보여 준다
  let tips = (item.avoid || []).filter((n) => new RegExp(n.re).test(t)).map((n) => n.tip);
  if (!tips.length) tips = (item.need || []).filter((n) => !new RegExp(n.re).test(t)).map((n) => n.tip);
  return { ok: tips.length === 0, tips: [...new Set(tips)].slice(0, 2) };
}

export function speakView(root, id) {
  const c = content.comicById.get(id);
  const set = content.speakById.get(id);
  if (!c || !set) { location.hash = '#/grammar'; return undefined; }
  const items = set.items;
  const mic = canRecognize();
  const wasAttended = attended(dayKey());
  const first = new Array(items.length).fill(null);   // 첫 시도에 통과했는지
  let i = 0;
  let alive = true;
  let rec = null;

  const top = () => html`
    <div class="runbar">
      <a class="runbar__close" href="#/grammar" aria-label="문법 지도로 나가기">나가기</a>
      <p class="runbar__info">${c.label} · 말로 대답하기 ${Math.min(i + 1, items.length)} / ${items.length}</p>
    </div>
    <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${items.length}" aria-valuenow="${i}">
      <span style="width:${(i / items.length) * 100}%"></span>
    </div>`;

  const playQ = (it) => say({ url: speakAudio(set, i, 'q'), text: it.q });
  const playA = (it) => say({ url: speakAudio(set, i, 'a'), text: it.model[0] });

  function ask(heard = '', msg = '') {
    if (!alive) return;
    if (i >= items.length) return finish();
    const it = items[i];
    render(root, html`
      ${top()}
      <section class="panel talk">
        <div class="bub bub--${it.who}">
          <span class="bub__who">${NAME[it.who] || ''}</span>
          <button class="bub__en en" data-act="play" aria-label="질문 다시 듣기">${it.q}</button>
          <span class="bub__ko">${it.qko}</span>
        </div>
        <div class="cue">
          ${char('tick-point-l', 64)}
          <p><b>이렇게 대답하세요</b>${it.cue}</p>
        </div>
        ${msg ? html`<p class="note">${msg}</p>` : ''}
        <label class="fine" for="ans">내 대답 (마이크로 말하거나 직접 적으세요)</label>
        <textarea id="ans" class="textin en" rows="2" autocapitalize="off" autocomplete="off" spellcheck="false">${heard}</textarea>
        <div class="stack">
          ${mic ? html`<button class="btn btn--wide" data-act="mic">마이크로 말하기</button>` : ''}
          <button class="btn btn--wide ${mic ? 'btn--ghost' : ''}" data-act="check">확인</button>
        </div>
        <p class="fine center">한 단어 말고 문장으로 대답하세요.</p>
      </section>`);
    root.querySelector('[data-act="play"]').addEventListener('click', () => playQ(it));
    const micBtn = root.querySelector('[data-act="mic"]');
    micBtn?.addEventListener('click', async () => {
      stopAudio();
      micBtn.disabled = true;
      micBtn.textContent = '듣고 있어요… 말하세요';
      rec = recognizeOnce({ timeout: 15000 });
      const r = await rec;
      rec = null;
      if (!alive) return;
      if (!r.ok) return ask(root.querySelector('.textin')?.value.trim() || '', recognizeMessage(r.reason));
      check(it, r.text);
    });
    root.querySelector('[data-act="check"]').addEventListener('click', () => {
      const text = root.querySelector('.textin').value.trim();
      if (!text) return toast('먼저 대답을 말하거나 적어 주세요.');
      check(it, text);
    });
    if (!heard && !msg) playQ(it);
  }

  function check(it, text) {
    stopAudio();
    const r = judge(it, text);
    if (first[i] == null) first[i] = r.ok ? 1 : 0;
    state.speak.push({ ts: Date.now(), kind: 'answer', id: `${id}-${i + 1}`, q: it.q, text, ok: r.ok ? 1 : 0 });
    if (state.speak.length > 600) state.speak.splice(0, state.speak.length - 500);
    save('speak');
    const last = i === items.length - 1;
    render(root, html`
      ${top()}
      <section class="panel talk">
        <div class="heard ${r.ok ? 'is-ok' : 'is-miss'}">
          <p class="heard__label">내 대답</p>
          <p class="heard__text en">${text}</p>
        </div>
        ${r.ok
          ? html`<p class="verdict verdict--ok">좋아요. 배운 형태가 들어갔어요.</p>`
          : html`
            <p class="verdict verdict--miss">조금만 고치면 됩니다.</p>
            <ul class="tips">${r.tips.map((t) => html`<li>${t}</li>`)}</ul>`}
        <div class="model">
          <p class="heard__label">모범 대답</p>
          <button class="model__en en" data-act="model" aria-label="모범 대답 듣기">${it.model[0]}</button>
          ${it.model.length > 1 ? html`<p class="fine">이렇게도 말해요: <span class="en">${it.model.slice(1).join(' / ')}</span></p>` : ''}
        </div>
        <div class="stack">
          ${r.ok ? '' : html`<button class="btn btn--wide" data-act="retry">다시 말하기</button>`}
          <button class="btn btn--wide ${r.ok ? '' : 'btn--ghost'}" data-act="next">${last ? '끝내기' : '다음 질문'}</button>
        </div>
        <p class="fine center">모범 대답을 눌러 듣고 소리 내어 따라 해 보세요.</p>
      </section>`);
    root.querySelector('[data-act="model"]').addEventListener('click', () => playA(it));
    root.querySelector('[data-act="retry"]')?.addEventListener('click', () => { stopAudio(); ask(); });
    root.querySelector('[data-act="next"]').addEventListener('click', () => { stopAudio(); i++; ask(); });
    playA(it);
  }

  function finish() {
    const score = first.reduce((a, b) => a + (b || 0), 0);
    state.gram.speak[id] = [score, items.length, Date.now()];
    save('gram');
    markPiece('g');
    const fresh = !wasAttended;
    const next = content.comics.find((x) => !state.gram.done[x.id]);
    render(root, html`
      <section class="panel done">
        <div class="done__stamp is-fresh"><span class="stamp stamp--big">완료</span></div>
        ${char(score >= items.length - 1 ? 'jun-face-proud' : 'jun-face-happy', 104)}
        <h1 class="panel__title">${c.label} 말로 대답하기 끝</h1>
        <p class="panel__sub">첫 시도에 ${score} / ${items.length} 통과. ${fresh ? '오늘 출석 도장을 찍었어요. ' : ''}내 대답은 주간 기록에 담겨 다음 교정에 쓰입니다.</p>
        <div class="stack">
          <a class="btn btn--wide" href="#/">홈으로</a>
          ${next ? html`<a class="btn btn--wide btn--ghost" href="#/grammar/read/${next.id}">다음 만화: ${next.label}</a>` : ''}
          <a class="btn btn--wide btn--ghost" href="#/grammar">문법 지도</a>
        </div>
      </section>`);
  }

  ask();
  return () => { alive = false; stopAudio(); rec?.stop?.(); };
}
