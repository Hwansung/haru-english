// 문법 만화: 일곱 장의 지도, 만화 읽기, 한 장 정리
import { html, render, raw, on, dayKey } from '../util.js';
import { state, save } from '../store.js';
import { content, comicAudio, comicArt, artOf } from '../content.js';
import { markPiece, attended, grammarStatus } from '../logic.js';
import { say, stopAudio } from '../audio.js';
import { char } from '../tick.js';

const NAME = { jun: '준', tick: '틱', emma: '에마', mike: '마이크', sarah: '사라', staff: '직원' };
const SCENE = {
  office: '사무실', home: '집', airport: '공항', plane: '기내', hotel: '호텔', meeting: '회의실',
  restaurant: '식당', taxi: '택시', street: '거리', idea: '틱의 설명',
};

// "I *drink* coffee." → 핵심 부분을 강조
function mark(en) {
  const parts = String(en).split('*');
  return html`${parts.map((p, i) => (i % 2 ? html`<b>${p}</b>` : p))}`;
}
const plain = (en) => String(en).replace(/\*/g, '');

// ---------- 시간선 도해 ----------
function timeline(kind) {
  const NOW = 160;
  const Y = 64;
  const dot = (x, color = '#E5473B', r = 7) => `<circle cx="${x}" cy="${Y}" r="${r}" fill="${color}" stroke="#16233B" stroke-width="2"/>`;
  const label = (x, y, t, anchor = 'middle', bold = false) => `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="11" ${bold ? 'font-weight="700"' : ''} fill="#16233B">${t}</text>`;
  const habit = [40, 80, 120, 200, 240, 280].map((x) => dot(x, '#FFC629', 5)).join('') + dot(NOW, '#FFC629', 5);
  const span = `<rect x="${NOW - 34}" y="${Y - 8}" width="68" height="16" rx="8" fill="#E5473B" stroke="#16233B" stroke-width="2"/>`;
  const arc = (x1, x2, dash = false) => `<path d="M${x1} ${Y} Q${(x1 + x2) / 2} ${Y - 52} ${x2} ${Y}" fill="none" stroke="#1E9E6A" stroke-width="5" stroke-linecap="round" ${dash ? 'stroke-dasharray="2 9"' : ''}/>`;
  const shapes = {
    past: dot(78) + label(78, Y - 16, '끝난 일', 'middle', true),
    habit: habit + label(NOW, Y - 16, '되풀이되는 일', 'middle', true),
    now: span + label(NOW, Y - 16, '지금 하는 중', 'middle', true),
    will: `<circle cx="${NOW}" cy="${Y - 26}" r="9" fill="#FFC629" stroke="#16233B" stroke-width="2"/>` + arc(NOW, 244, true) + dot(244, '#fff') + label(NOW - 14, Y - 40, '지금 막 정함', 'end', true),
    plan: `<rect x="66" y="${Y - 34}" width="30" height="18" rx="3" fill="#FFC629" stroke="#16233B" stroke-width="2"/>` + arc(81, 244, true) + dot(244, '#fff') + label(81, Y - 40, '미리 정해 둠', 'middle', true),
    bridge: arc(70, NOW) + dot(70, '#1E9E6A', 6) + label(112, Y - 34, '지금까지 이어짐', 'middle', true),
    'past-vs-bridge': dot(40) + label(40, Y - 16, '끝난 일', 'middle', true) + arc(92, NOW) + dot(92, '#1E9E6A', 6) + label(126, Y - 34, '이어진 일', 'middle', true),
    'habit-vs-now': habit + span + label(64, Y - 16, '늘 하는 일', 'middle', true) + label(NOW, Y - 16, '지금 하는 중', 'middle', true),
  };
  return raw(`
<svg class="tl" viewBox="0 0 320 104" role="img" aria-label="시간선 그림">
  <line x1="14" y1="${Y}" x2="300" y2="${Y}" stroke="#16233B" stroke-width="3" stroke-linecap="round"/>
  <path d="M300 ${Y - 7} L312 ${Y} L300 ${Y + 7} Z" fill="#16233B"/>
  <line x1="${NOW}" y1="${Y - 12}" x2="${NOW}" y2="${Y + 12}" stroke="#16233B" stroke-width="3"/>
  ${shapes[kind] || ''}
  ${label(18, Y + 30, '과거', 'start')}${label(NOW, Y + 30, '지금', 'middle', true)}${label(304, Y + 30, '미래', 'end')}
</svg>`);
}

function afterBlock(a) {
  if (!a) return '';
  if (a.type === 'formula') {
    return html`
      <div class="diagram">
        <div class="slots">
          ${a.slots.map(([en, ko]) => html`<div class="slot"><b class="en">${en}</b><span>${ko}</span></div>`)}
        </div>
        ${a.ko ? html`<p class="diagram__ko">${a.ko}</p>` : ''}
      </div>`;
  }
  if (a.type === 'timeline') {
    return html`
      <div class="diagram">
        ${timeline(a.kind)}
        <p class="diagram__en en">${mark(a.en)}</p>
        <p class="diagram__ko">${a.ko}</p>
      </div>`;
  }
  return '';
}

// 그림이 오기 전의 임시 컷: 장면 색 위에 오려 둔 캐릭터를 세운다
function placeholder(ph) {
  const [scene, ...chars] = String(ph || 'idea').split('|');
  return html`
    <div class="ph ph--${scene}">
      <span class="ph__scene">${SCENE[scene] || ''}</span>
      <div class="ph__cast">
        ${chars.map((c) => {
          const [who, pose] = c.split(':');
          if (who === 'jun' || who === 'tick') {
            const face = pose.startsWith('face-');
            return char(`${who}-${pose}`, who === 'tick' ? (face ? 108 : 104) : face ? 112 : 150);
          }
          return html`<span class="ph__extra ph__extra--${who}"><i></i><b>${NAME[who] || ''}</b></span>`;
        })}
      </div>
    </div>`;
}

function panelBlock(c, p, i) {
  const art = comicArt(c, i);
  return html`
    <section class="cpanel">
      <figure class="cpanel__art">
        ${art ? html`<img src="${art}" alt="${p.art}" loading="lazy" decoding="async">` : placeholder(p.ph)}
        <span class="cpanel__no">${i + 1}</span>
      </figure>
      ${p.cap ? html`<p class="ccap">${p.cap}</p>` : ''}
      <div class="bubs">
        ${p.lines.map((l, li) => html`
          <div class="bub bub--${l.who} ${l.who === 'jun' ? 'bub--right' : ''} ${l.bad ? 'is-bad' : ''} ${l.fix ? 'is-fix' : ''} ${l.think ? 'is-think' : ''}">
            <span class="bub__who">${NAME[l.who] || ''}${l.bad ? html` <em>어색한 말</em>` : ''}${l.fix ? html` <em>바른 말</em>` : ''}</span>
            ${l.en ? html`
              <button class="bub__en en" data-say="${i}-${li}" aria-label="듣기: ${plain(l.en)}">${mark(l.en)}</button>
              <span class="bub__ko" data-ko>${l.ko}</span>` : html`<span class="bub__text">${l.ko}</span>`}
          </div>`)}
      </div>
      ${afterBlock(p.after)}
    </section>`;
}

function summaryCard(c) {
  const s = c.summary;
  return html`
    <section class="sheet">
      <p class="sheet__tag">${c.label} 한 장 정리</p>
      <h2>${c.title}</h2>
      <p class="sheet__rule">${s.rule}</p>
      <ul class="sheet__rows">
        ${s.rows.map((r) => html`
          <li>
            <span class="en">${mark(r.en)}</span>
            <span class="sheet__ko">${r.ko}</span>
            <span class="sheet__note">${r.note}</span>
          </li>`)}
      </ul>
      ${(s.tips || []).map((t) => html`<p class="sheet__tip">${t}</p>`)}
    </section>`;
}

const TRACKS = [
  { key: 'tense', title: '시제: 언제 일어난 일인가', sub: '준의 출장길을 따라 끝난 일, 지금 하는 일, 앞으로 할 일을 구분합니다.' },
  { key: 'basic', title: '기초 문법: 문장은 어떻게 생겼나', sub: '주어, 동사, 목적어 같은 문장의 재료와 낱말의 종류를 알아봅니다.' },
  { key: 'expand', title: '문장 넓히기: 5형식과 중요 문법', sub: '문장의 다섯 가지 틀, 조동사, to와 -ing, 수동태, 비교, 관계대명사를 뉴욕 출장 둘째 주 이야기로 익힙니다.' },
];
const cover = (name, cls) => { const src = artOf('cover', name); return src ? html`<img class="${cls}" src="${src}" alt="" loading="lazy" decoding="async">` : ''; };

// 시제 갈래의 출장 지도: 그림 위 일곱 정거장 자리에 번호를 얹는다 (자리: 왼쪽 %, 위 %)
const STOPS = [[15, 87.2], [58.3, 71.3], [30.2, 59.1], [71.2, 44.7], [24.4, 33.2], [66, 25.4], [77.5, 17.4]];
function tripMap(list, done, next) {
  if (!content.art.map || list.length !== STOPS.length) return '';
  return html`
    <details class="tmap">
      <summary>출장 지도 보기 <small>서울에서 뉴욕까지 ${list.filter((c) => done[c.id]).length} / ${list.length} 정거장</small></summary>
      <div class="tmap__pic">
        <img src="img/map.webp" alt="서울에서 뉴욕까지 일곱 정거장이 이어진 길" loading="lazy" decoding="async">
        ${list.map((c, i) => html`<a class="tmap__stop ${done[c.id] ? 'is-done' : ''} ${next && next.id === c.id ? 'is-next' : ''}" style="left:${STOPS[i][0]}%;top:${STOPS[i][1]}%" href="#/grammar/read/${c.id}" aria-label="${c.unit}장 ${c.title}">${c.unit}</a>`)}
      </div>
    </details>`;
}

// ---------- 지도 ----------
export function grammarView(root) {
  const gs = grammarStatus();
  const done = state.gram.done;
  render(root, html`
    <header class="page-head">
      <h1>문법 만화</h1>
      <p>만화로 먼저 이해하고, 한 장 정리는 필요할 때 꺼내 보세요. 어느 갈래부터 읽어도 되지만, 문장 넓히기는 앞의 두 갈래를 읽은 뒤가 쉽습니다.</p>
    </header>

    ${TRACKS.map((t) => {
      const list = content.comics.filter((c) => (c.track || 'tense') === t.key);
      if (!list.length) return '';
      return html`
    <section class="track">
      ${cover(t.key, 'track__art')}
      <h2 class="track__title">${t.title} <small>${list.filter((c) => done[c.id]).length}/${list.length}</small></h2>
      <p class="fine">${t.sub}</p>
      ${t.key === 'tense' ? tripMap(list, done, gs.next) : ''}
    <ol class="route">
      ${list.map((c) => {
        const isDone = !!done[c.id];
        const isNext = gs.next && gs.next.id === c.id;
        return html`
          <li class="station ${isDone ? 'is-done' : ''} ${isNext ? 'is-next' : ''}">
            <span class="station__no" aria-hidden="true">${c.unit}</span>
            <div class="station__body">
              ${cover(c.id, 'station__art')}
              <p class="station__place">${c.place}</p>
              <h2>${c.title}</h2>
              <p class="station__sub">${c.sub}</p>
              <p class="fine">${c.hook}</p>
              ${c.artSet.size ? '' : html`<p class="fine">그림은 준비 중입니다. 지금은 캐릭터 임시 그림으로 읽을 수 있어요.</p>`}
              <div class="row">
                <a class="btn ${isNext ? '' : 'btn--ghost'}" href="#/grammar/read/${c.id}">${isDone ? '다시 읽기' : '만화 읽기'}</a>
                <a class="btn btn--ghost" href="#/grammar/sum/${c.id}">한 장 정리</a>
                ${content.speakById.has(c.id) ? html`<a class="btn btn--ghost" href="#/grammar/speak/${c.id}">말로 대답${state.gram.speak[c.id] ? ` ${state.gram.speak[c.id][0]}/${state.gram.speak[c.id][1]}` : ''}</a>` : ''}
              </div>
            </div>
            ${isDone ? html`<span class="stamp" aria-label="읽음">완료</span>` : ''}
          </li>`;
      })}
    </ol>
    </section>`;
    })}
    ${content.comics.length ? '' : html`<p class="note">만화를 준비하고 있습니다.</p>`}
  `);
}

// ---------- 한 장 정리 ----------
export function grammarSum(root, id) {
  const c = content.comicById.get(id);
  if (!c) { location.hash = '#/grammar'; return; }
  render(root, html`
    <div class="runbar">
      <a class="runbar__close" href="#/grammar" aria-label="문법 지도로">지도로</a>
      <p class="runbar__info">${c.label} · 한 장 정리</p>
    </div>
    <div class="panel">
      ${summaryCard(c)}
      ${content.speakById.has(c.id) ? html`<a class="btn btn--wide" href="#/grammar/speak/${c.id}">말로 대답하기</a>` : ''}
      <a class="btn btn--wide btn--ghost" href="#/grammar/read/${c.id}">만화로 보기</a>
    </div>`);
}

// ---------- 읽기 ----------
export function grammarRead(root, id) {
  const c = content.comicById.get(id);
  if (!c) { location.hash = '#/grammar'; return undefined; }
  const wasAttended = attended(dayKey());
  let showKo = true;
  const answers = new Array(c.quiz.length).fill(null);

  render(root, html`
    <div class="runbar">
      <a class="runbar__close" href="#/grammar" aria-label="문법 지도로 나가기">나가기</a>
      <button class="runbar__close" data-act="ko" aria-pressed="true">해석 켬</button>
    </div>
    <article class="comic">
      ${cover(c.id, 'cover__art')}
      <header class="cover">
        <p class="cover__no">${c.unit}<small>장</small></p>
        <div>
          <p class="cover__place">${{ tense: '시제', basic: '기초 문법', expand: '문장 넓히기' }[c.track || 'tense']} · ${c.place}</p>
          <h1>${c.title}</h1>
          <p class="cover__sub">${c.sub}</p>
        </div>
        <p class="cover__hook">${c.hook}</p>
      </header>

      ${c.panels.map((p, i) => panelBlock(c, p, i))}

      ${summaryCard(c)}

      <section class="cquiz">
        <h2>확인 세 문제</h2>
        ${c.quiz.map((q, qi) => html`
          <div class="cq" data-q="${qi}">
            <p class="cq__q">${qi + 1}. ${q.q}</p>
            <div class="choices choices--en">
              ${q.o.map((o, oi) => html`<button class="choice en" data-q="${qi}" data-o="${oi}">${o}</button>`)}
            </div>
            <p class="cq__why" hidden>${q.why}</p>
          </div>`)}
      </section>
      <div class="cend" data-end></div>
    </article>`);

  on(root, 'click', '[data-say]', (e, t) => {
    const [pi, li] = t.dataset.say.split('-').map(Number);
    const l = c.panels[pi].lines[li];
    say({ url: l.bad ? null : comicAudio(c, pi, li), text: plain(l.en) });
  });

  on(root, 'click', '[data-act="ko"]', (e, t) => {
    showKo = !showKo;
    t.setAttribute('aria-pressed', showKo ? 'true' : 'false');
    t.textContent = showKo ? '해석 켬' : '해석 끔';
    root.querySelector('.comic').classList.toggle('hide-ko', !showKo);
  });

  on(root, 'click', '.cq .choice', (e, t) => {
    const qi = Number(t.dataset.q);
    if (answers[qi] != null) return;
    const oi = Number(t.dataset.o);
    const q = c.quiz[qi];
    answers[qi] = oi === q.a ? 1 : 0;
    const box = root.querySelector(`.cq[data-q="${qi}"]`);
    box.querySelectorAll('.choice').forEach((b, bi) => {
      b.disabled = true;
      if (bi === q.a) b.classList.add('is-right');
      else if (bi === oi) b.classList.add('is-wrong');
      else b.classList.add('is-dim');
    });
    box.querySelector('.cq__why').hidden = false;
    if (answers.every((a) => a != null)) finish();
  });

  function finish() {
    const first = !state.gram.done[c.id];
    const score = answers.reduce((a, b) => a + b, 0);
    state.gram.done[c.id] = Date.now();
    state.gram.quiz[c.id] = [score, answers.length];
    save('gram');
    markPiece('g');
    const fresh = !wasAttended;
    const next = content.comics.find((x) => !state.gram.done[x.id]);
    render(root.querySelector('[data-end]'), html`
      <div class="done__stamp is-fresh"><span class="stamp stamp--big">완료</span></div>
      ${char(score === answers.length ? 'tick-party' : 'tick-cheer', 96)}
      <p class="panel__title">${c.label} 읽기 끝 · ${score} / ${answers.length}</p>
      <p class="panel__sub">${fresh ? '오늘 출석 도장을 찍었어요. ' : ''}${first && next ? `다음 정거장은 ${next.label} '${next.title}'입니다.` : '한 장 정리는 문법 지도에서 언제든 다시 볼 수 있어요.'}</p>
      <div class="stack">
        ${content.speakById.has(c.id) ? html`<a class="btn btn--wide" href="#/grammar/speak/${c.id}">배운 것 말로 대답하기</a>` : ''}
        <a class="btn btn--wide ${content.speakById.has(c.id) ? 'btn--ghost' : ''}" href="#/">홈으로</a>
        <a class="btn btn--wide btn--ghost" href="#/grammar">문법 지도</a>
      </div>`);
    root.querySelector('[data-end]').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  return stopAudio;
}
