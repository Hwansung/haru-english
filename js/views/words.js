// 단어: 한눈에 보기 화면과 퀴즈 진행 화면
import { html, render, on, raw, dayKey } from '../util.js';
import { state, settings } from '../store.js';
import { content, wordAudio, exampleAudio, plainEx, exParts } from '../content.js';
import { stats, nextItem, applyGrid, answer, buildQuiz, finishWords, dayRec, attended } from '../logic.js';
import { say, stopAudio, warm } from '../audio.js';
import { char } from '../tick.js';

const POS = {
  n: '명사', v: '동사', adj: '형용사', adv: '부사', prep: '전치사', conj: '접속사',
  pron: '대명사', det: '한정사', num: '수', aux: '조동사', int: '감탄사', phr: '표현',
};

const exHtml = (w) => {
  const p = exParts(w.ex);
  return html`${p.before}<b>${p.target}</b>${p.after}`;
};

function playWord(w) {
  return say({ url: wordAudio(w), text: w.w });
}
function playExample(w) {
  return say({ url: exampleAudio(w), text: plainEx(w.ex) });
}

// ---------- 한눈에 보기 ----------
export function wordsView(root) {
  const st = stats();
  const s = settings();
  const d = dayRec();
  const todays = d.nw.map((id) => content.byId.get(id)).filter(Boolean);
  const anything = st.reviewLeft + st.dueStep + st.fresh + st.newLeft + st.dueCheck > 0;

  render(root, html`
    <header class="page-head">
      <h1>단어</h1>
      <p>외우지 않아도 됩니다. 문제를 풀면 맞힌 단어는 멀어지고 틀린 단어는 곧 다시 나옵니다.</p>
    </header>

    ${content.trip.length ? html`<a class="linkcard" href="#/scenes"><b>장면으로 보는 출장 단어</b><span>공항, 호텔, 회의, 식당. 그림과 함께 훑어보기</span></a>` : ''}

    <div class="cols">
      <section class="card">
        <h2>오늘 할 일</h2>
        <dl class="facts">
          <div><dt>복습</dt><dd>${st.reviewLeft}개</dd></div>
          <div><dt>새 단어</dt><dd>${st.newToday} / ${s.newPerDay}</dd></div>
          <div><dt>확인 문제</dt><dd>${st.dueCheck}개</dd></div>
        </dl>
        ${st.backlog ? html`<p class="note">복습이 ${s.reviewCap}개 넘게 밀려 오늘은 새 단어를 쉬어 갑니다. 하루에 ${s.reviewCap}개까지만 풀면 됩니다.</p>` : ''}
        ${anything ? html`
          <div class="stack">
            <a class="btn btn--wide" href="#/words/run/all">이어서 하기</a>
            <div class="row">
              <a class="btn btn--ghost" href="#/words/run/review">복습만</a>
              <a class="btn btn--ghost" href="#/words/run/new">새 단어만</a>
            </div>
          </div>` : html`<p class="note">지금 풀 문제가 없습니다. 내일 새 분량이 열립니다.</p>`}
      </section>

      <div class="side">
        <section class="card">
          <div class="card__top">
            <h2>아는 단어</h2>
            <p class="count"><b>${st.have.toLocaleString()}</b> / ${st.total.toLocaleString()}</p>
          </div>
          <div class="bar" role="img" aria-label="아는 단어 ${st.have}개">
            <span class="bar__have" style="width:${st.total ? (st.have / st.total) * 100 : 0}%"></span>
            <span class="bar__learn" style="width:${st.total ? (st.learning / st.total) * 100 : 0}%"></span>
          </div>
          <p class="fine">익히는 중 ${st.learning}개 · 내일로 넘긴 단어 ${st.queued}개 · 아직 안 본 단어 ${st.unseen.toLocaleString()}개</p>
        </section>

        ${todays.length ? html`
          <section class="card">
            <h2>오늘 만난 단어</h2>
            <ul class="wordlist">
              ${todays.map((w) => html`
                <li>
                  <button class="say" data-say="${w.id}" aria-label="${w.w} 듣기">▶</button>
                  <span class="en">${w.w}</span>
                  <span class="ko">${w.ko}</span>
                </li>`)}
            </ul>
          </section>` : ''}
      </div>
    </div>
  `);

  on(root, 'click', '[data-say]', (e, t) => {
    const w = content.byId.get(t.dataset.say);
    if (w) playWord(w);
  });
  return stopAudio;
}

// ---------- 퀴즈 진행 ----------
export function wordsRun(root, mode = 'all') {
  let lastId = null;
  let answered = 0;
  let right = 0;
  let introQueue = [];
  let alive = true;
  let timer = null;
  const wasAttended = attended(dayKey());

  const top = () => {
    const st = stats();
    const s = settings();
    return html`
      <div class="runbar">
        <a class="runbar__close" href="#/words" aria-label="단어 화면으로 나가기">나가기</a>
        <p class="runbar__info">복습 ${st.reviewLeft} · 새 단어 ${st.newToday}/${s.newPerDay}</p>
      </div>`;
  };

  function step() {
    if (!alive) return;
    clearTimeout(timer);
    if (introQueue.length) return showIntro(introQueue.shift());
    const item = nextItem(mode, lastId);
    if (item.kind === 'quiz') return showQuiz(item);
    if (item.kind === 'grid') return showGrid(item);
    if (item.kind === 'intro') {
      introQueue = item.ids;
      return step();
    }
    return showDone();
  }

  // 새 단어 찾기: 모르는 단어만 누른다
  function showGrid(batch) {
    const picked = new Set();
    const label = () => (picked.size ? `${picked.size}개 모름 · 다음` : '전부 알아요 · 다음');
    render(root, html`
      ${top()}
      <section class="panel">
        <p class="eyebrow">${batch.group === 'trip' ? '새 단어 찾기 · 출장과 회의' : '새 단어 찾기'}</p>
        <h1 class="panel__title">모르는 단어만 누르세요</h1>
        <p class="panel__sub">누르지 않은 단어는 아는 단어로 넘어갑니다. 헷갈리면 누르세요.</p>
        <div class="grid">
          ${batch.list.map((w) => html`<button class="chip en" data-id="${w.id}" aria-pressed="false">${w.w}</button>`)}
        </div>
        <button class="btn btn--wide" data-act="grid-next">${label()}</button>
      </section>`);
    const nextBtn = root.querySelector('[data-act="grid-next"]');
    root.querySelectorAll('.chip').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.id;
        if (picked.has(id)) picked.delete(id); else picked.add(id);
        b.setAttribute('aria-pressed', picked.has(id) ? 'true' : 'false');
        nextBtn.textContent = label();
      });
    });
    nextBtn.addEventListener('click', () => {
      introQueue = applyGrid(batch.list, [...picked]);
      warm(introQueue.map((id) => content.byId.get(id)).flatMap((w) => [wordAudio(w), exampleAudio(w)]));
      step();
    });
  }

  // 새 단어 소개
  function showIntro(id) {
    const w = content.byId.get(id);
    if (!w) return step();
    render(root, html`
      ${top()}
      <section class="panel">
        <p class="eyebrow">새 단어${w.scene ? ` · ${w.scene}` : ''}</p>
        <div class="wordcard">
          <p class="wordcard__w en">${w.w}</p>
          <p class="wordcard__pos">${POS[w.pos] || ''}</p>
          <p class="wordcard__ko">${w.ko}</p>
          <div class="row row--center">
            <button class="btn btn--ghost" data-act="say-w">단어 듣기</button>
            <button class="btn btn--ghost" data-act="say-x">예문 듣기</button>
          </div>
          <div class="example">
            <p class="example__en en">${exHtml(w)}</p>
            <p class="example__ko">${w.exko}</p>
          </div>
        </div>
        <button class="btn btn--wide" data-act="intro-next">다음</button>
      </section>`);
    root.querySelector('[data-act="say-w"]').addEventListener('click', () => playWord(w));
    root.querySelector('[data-act="say-x"]').addEventListener('click', () => playExample(w));
    root.querySelector('[data-act="intro-next"]').addEventListener('click', () => { stopAudio(); step(); });
    playWord(w);
  }

  function showQuiz(item) {
    const q = buildQuiz(item.id, item.check ? 'm' : undefined);
    const w = q.w;
    const started = performance.now();
    let locked = false;

    const prompt = (() => {
      if (q.type === 'l') {
        return html`
          <p class="eyebrow">소리를 듣고 뜻을 고르세요</p>
          <button class="listen" data-act="replay" aria-label="다시 듣기">
            <span class="listen__icon" aria-hidden="true">▶</span><span>다시 듣기</span>
          </button>
          <p class="quiz__w en is-hidden" data-reveal>${w.w}</p>`;
      }
      if (q.type === 'c') {
        return html`
          <p class="eyebrow">빈칸에 들어갈 단어를 고르세요</p>
          <p class="quiz__ko">${w.exko}</p>
          <p class="quiz__ex en">${q.parts.before}<span class="blank" data-blank>&nbsp;</span>${q.parts.after}</p>`;
      }
      return html`
        <p class="eyebrow">${item.check ? '확인 문제 · 안다고 한 단어예요' : '뜻을 고르세요'}</p>
        <p class="quiz__w en">${w.w}</p>
        <button class="say say--center" data-act="replay" aria-label="${w.w} 듣기">▶</button>`;
    })();

    render(root, html`
      ${top()}
      <section class="panel quiz">
        <div class="quiz__prompt">${prompt}</div>
        <div class="choices ${q.type === 'c' ? 'choices--en' : ''}">
          ${q.choices.map((c, i) => html`<button class="choice ${q.type === 'c' ? 'en' : ''}" data-i="${i}">${c.label}</button>`)}
        </div>
        <div class="feedback" data-feedback aria-live="polite"></div>
      </section>`);

    const replay = root.querySelector('[data-act="replay"]');
    if (replay) replay.addEventListener('click', () => playWord(w));
    if (q.type !== 'c') playWord(w);

    root.querySelectorAll('.choice').forEach((b) => {
      b.addEventListener('click', () => {
        if (locked) return;
        locked = true;
        const i = Number(b.dataset.i);
        const ok = i === q.answer;
        const ms = performance.now() - started;
        answer(w.id, ok, q.type, ms);
        answered++;
        if (ok) right++;
        lastId = w.id;

        root.querySelectorAll('.choice').forEach((x, xi) => {
          x.disabled = true;
          if (xi === q.answer) x.classList.add('is-right');
          else if (xi === i) x.classList.add('is-wrong');
          else x.classList.add('is-dim');
        });
        const hidden = root.querySelector('[data-reveal]');
        if (hidden) hidden.classList.remove('is-hidden');
        const blank = root.querySelector('[data-blank]');
        if (blank) { blank.textContent = q.parts.target; blank.classList.add('is-filled'); }

        const fb = root.querySelector('[data-feedback]');
        if (ok) {
          fb.innerHTML = String(html`<p class="fb fb--ok"><b class="en">${w.w}</b> ${w.ko}</p>`);
          timer = setTimeout(step, q.type === 'c' ? 1100 : 750);
        } else {
          fb.innerHTML = String(html`
            <div class="fb fb--no">
              <p class="fb__head"><b class="en">${w.w}</b> ${w.ko}</p>
              <p class="example__en en">${exHtml(w)}</p>
              <p class="example__ko">${w.exko}</p>
              <p class="fine">곧 다시 나옵니다.</p>
            </div>
            <button class="btn btn--wide" data-act="next">다음</button>`);
          fb.querySelector('[data-act="next"]').addEventListener('click', () => { stopAudio(); step(); });
          if (q.type === 'c') playExample(w); else playWord(w);
        }
      });
    });
  }

  function showDone() {
    stopAudio();
    finishWords();
    const d = dayRec();
    const first = !wasAttended && attended(dayKey()) && answered > 0;
    const todays = d.nw.map((id) => content.byId.get(id)).filter(Boolean);
    const rate = answered ? Math.round((right / answered) * 100) : 0;
    render(root, html`
      <section class="panel done">
        ${answered ? html`
          <div class="done__stamp ${first ? 'is-fresh' : ''}"><span class="stamp stamp--big">완료</span></div>
          ${char('jun-face-happy', 88)}
          <h1 class="panel__title">오늘 단어 끝</h1>
          <p class="panel__sub">${answered}문제를 풀었고 ${rate}%를 맞혔습니다.${first ? ' 오늘 출석 도장을 찍었어요.' : ''}</p>` : html`
          ${char('tick-face-sleepy', 96)}
          <h1 class="panel__title">지금 풀 문제가 없습니다</h1>
          <p class="panel__sub">오늘 분량을 모두 마쳤습니다. 내일 새 분량이 열립니다.</p>`}
        ${todays.length ? html`
          <div class="card">
            <h2>오늘 만난 단어 ${todays.length}개</h2>
            <ul class="wordlist">
              ${todays.map((w) => html`<li><span class="en">${w.w}</span><span class="ko">${w.ko}</span></li>`)}
            </ul>
          </div>` : ''}
        <a class="btn btn--wide" href="#/">홈으로</a>
      </section>`);
  }

  step();
  return () => {
    alive = false;
    clearTimeout(timer);
    stopAudio();
  };
}
