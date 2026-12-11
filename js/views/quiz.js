// 주간 퀴즈: 이번 주에 만난 단어, 읽은 문법, 들은 문장으로 20문제를 만든다
import { html, render, shuffle, dayKey, addDays, weekStart } from '../util.js';
import { state, save } from '../store.js';
import { content, sentenceAudio, exParts } from '../content.js';
import { buildQuiz, markPiece } from '../logic.js';
import { say, stopAudio } from '../audio.js';
import { char } from '../tick.js';

const PART = { v: '단어', g: '문법', l: '듣기' };
const plainSent = (s) => s.en.replace(/[\[\]]/g, '');

export const thisWeekQuiz = () => state.quiz.find((q) => q.week === weekStart(dayKey())) || null;

// ---- 문제 만들기 ----
function vocabItems(n) {
  const from = addDays(dayKey(), -7);
  const recent = [];
  for (const [k, d] of Object.entries(state.days)) if (k >= from) recent.push(...(d.nw || []));
  const learning = Object.keys(state.cards).filter((id) => state.cards[id].k === 'learn');
  const ids = [...new Set([...shuffle(recent), ...shuffle(learning)])].filter((id) => content.byId.has(id));
  // 아직 배운 단어가 적으면 가장 자주 쓰는 단어에서 채운다
  const fill = shuffle(content.words.slice(0, 400).map((w) => w.id)).filter((id) => !ids.includes(id));
  return [...ids, ...fill].slice(0, n).map((id, i) => {
    const q = buildQuiz(id, i % 2 ? 'c' : 'm');
    const blank = q.type === 'c';
    return {
      part: 'v',
      head: blank ? '빈칸에 알맞은 단어를 고르세요' : '뜻을 고르세요',
      body: blank ? html`<p class="qz__en en">${q.parts.before}<i class="gap"></i>${q.parts.after}</p><p class="fine">${q.w.exko}</p>` : html`<p class="qz__word en">${q.w.w}</p>`,
      choices: q.choices.map((c) => c.label),
      en: blank,
      answer: q.answer,
      why: `${q.w.w} · ${q.w.ko}`,
      key: q.w.w,
    };
  });
}

function grammarItems(n) {
  const read = content.comics.filter((c) => state.gram.done[c.id]);
  const src = read.length >= 2 ? read : content.comics;
  const pool = shuffle(src.flatMap((c) => c.quiz.map((q) => ({ c, q }))));
  return pool.slice(0, n).map(({ c, q }) => {
    const order = shuffle(q.o.map((_, i) => i));
    return {
      part: 'g',
      head: `${c.label} · ${c.title}`,
      body: html`<p class="qz__q">${q.q}</p>`,
      choices: order.map((i) => q.o[i]),
      en: true,
      answer: order.indexOf(q.a),
      why: q.why,
      key: `${c.label}: ${q.o[q.a]}`,
    };
  });
}

function listenItems(n) {
  const done = new Set(state.sent.done);
  let src = content.sentences.filter((s) => done.has(s.id));
  if (src.length < n) src = content.sentences.slice(0, Math.max(n, 8));
  return shuffle(src).slice(0, n).map((s) => {
    const others = shuffle(content.sentences.filter((x) => x.id !== s.id && x.ko !== s.ko)).slice(0, 2);
    const choices = shuffle([s, ...others]);
    return {
      part: 'l',
      head: '듣고 알맞은 뜻을 고르세요',
      body: html`<div class="row row--center"><button class="btn btn--ghost" data-act="play">▶ 다시 듣기</button></div>`,
      audio: { url: sentenceAudio(s), text: plainSent(s) },
      choices: choices.map((x) => x.ko),
      en: false,
      answer: choices.indexOf(s),
      why: plainSent(s),
      whyEn: true,
      key: plainSent(s),
    };
  });
}

// ---- 화면 ----
export function quizView(root) {
  const done = thisWeekQuiz();
  let items = [];
  let i = 0;
  let alive = true;
  const result = { v: [0, 0], g: [0, 0], l: [0, 0] };
  const wrong = [];

  function intro() {
    render(root, html`
      <div class="runbar"><a class="runbar__close" href="#/me">나가기</a><p class="runbar__info">주간 퀴즈</p></div>
      <section class="panel">
        <div class="duo">${char('jun-face-think', 84)}${char('tick-point-l', 84)}</div>
        <h1 class="panel__title">이번 주 퀴즈</h1>
        <p class="panel__sub">이번 주에 만난 단어, 읽은 문법, 들은 문장에서 스무 문제를 냅니다. 약 8분이 걸리고, 점수는 기록 화면의 그래프에 쌓입니다.</p>
        <ol class="partlist">
          <li><b>단어</b><span>뜻 고르기와 빈칸 채우기 10문제</span></li>
          <li><b>문법</b><span>읽은 만화의 확인 문제 6문제</span></li>
          <li><b>듣기</b><span>문장을 듣고 뜻 고르기 4문제</span></li>
        </ol>
        ${done ? html`<p class="note">이번 주에는 이미 풀었습니다 (${done.score} / ${done.total}). 다시 풀면 새 점수로 바뀝니다.</p>` : ''}
        <button class="btn btn--wide" data-act="start">시작</button>
      </section>`);
    root.querySelector('[data-act="start"]').addEventListener('click', () => {
      items = [...vocabItems(10), ...grammarItems(6), ...listenItems(4)];
      show();
    });
  }

  function show() {
    if (!alive) return;
    if (i >= items.length) return finish();
    const it = items[i];
    let answered = false;
    render(root, html`
      <div class="runbar"><a class="runbar__close" href="#/me">나가기</a><p class="runbar__info">주간 퀴즈 · ${PART[it.part]} ${i + 1} / ${items.length}</p></div>
      <div class="bar bar--thin" aria-hidden="true"><span class="bar__have" style="width:${(i / items.length) * 100}%"></span></div>
      <section class="panel qz">
        <p class="eyebrow">${it.head}</p>
        ${it.body}
        <div class="choices ${it.en ? 'choices--en' : ''}">
          ${it.choices.map((c, ci) => html`<button class="choice ${it.en ? 'en' : ''}" data-c="${ci}">${c}</button>`)}
        </div>
        <div data-after></div>
      </section>`);
    const play = () => it.audio && say(it.audio);
    root.querySelector('[data-act="play"]')?.addEventListener('click', play);
    play();
    root.querySelectorAll('.choice').forEach((b) => b.addEventListener('click', () => {
      if (answered) return;
      answered = true;
      const ci = Number(b.dataset.c);
      const ok = ci === it.answer;
      result[it.part][1]++;
      if (ok) result[it.part][0]++;
      else wrong.push({ part: it.part, key: it.key, picked: it.choices[ci] });
      root.querySelectorAll('.choice').forEach((x, xi) => {
        x.disabled = true;
        x.classList.add(xi === it.answer ? 'is-right' : xi === ci ? 'is-wrong' : 'is-dim');
      });
      render(root.querySelector('[data-after]'), html`
        <p class="cq__why ${it.whyEn ? 'en' : ''}">${it.why}</p>
        <button class="btn btn--wide" data-act="next">${i === items.length - 1 ? '결과 보기' : '다음'}</button>`);
      root.querySelector('[data-act="next"]').addEventListener('click', () => { stopAudio(); i++; show(); });
    }));
  }

  function finish() {
    const score = result.v[0] + result.g[0] + result.l[0];
    const total = items.length;
    const week = weekStart(dayKey());
    const entry = { week, date: dayKey(), at: Date.now(), score, total, parts: result, wrong };
    const at = state.quiz.findIndex((q) => q.week === week);
    if (at >= 0) state.quiz[at] = entry; else state.quiz.push(entry);
    if (state.quiz.length > 60) state.quiz.splice(0, state.quiz.length - 60);
    save('quiz');
    markPiece('q');
    render(root, html`
      <section class="panel done">
        <div class="done__stamp is-fresh"><span class="stamp stamp--big">완료</span></div>
        ${char(score >= total * 0.8 ? 'tick-party' : 'tick-cheer', 96)}
        <h1 class="panel__title">${score} / ${total}</h1>
        <dl class="facts">
          ${['v', 'g', 'l'].map((p) => html`<div><dt>${PART[p]}</dt><dd>${result[p][0]} <small>/ ${result[p][1]}</small></dd></div>`)}
        </dl>
        ${wrong.length ? html`
          <div class="qz__wrong">
            <p class="heard__label">다시 볼 것</p>
            <ul>${wrong.map((w) => html`<li><b>${PART[w.part]}</b> <span class="${w.part === 'v' ? '' : 'en'}">${w.key}</span></li>`)}</ul>
          </div>` : html`<p class="note">모두 맞혔습니다.</p>`}
        <p class="fine">틀린 문제는 주간 기록에 담겨 다음 주 자료에 반영됩니다.</p>
        <div class="stack">
          <a class="btn btn--wide" href="#/me">기록 보기</a>
          <a class="btn btn--wide btn--ghost" href="#/">홈으로</a>
        </div>
      </section>`);
  }

  intro();
  return () => { alive = false; stopAudio(); };
}
