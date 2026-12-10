// 홈: 오늘의 표(조각 세 개), 이번 주 출석 도장, 단어 진행
import { html, render, on, dayKey, prettyDate } from '../util.js';
import { state, save, settings } from '../store.js';
import { stats, attendance, sentenceStatus, grammarStatus, dayRec } from '../logic.js';
import { char } from '../tick.js';
import { thisWeekQuiz } from './quiz.js';
import { diffDays, dayKey as today_ } from '../util.js';
import { nav } from '../nav.js';

const DOW = ['월', '화', '수', '목', '금', '토', '일'];

export function weekRow(att) {
  return html`
    <ol class="week" aria-label="이번 주 출석">
      ${att.week.map((d, i) => html`
        <li class="day day--${d.mark} ${d.today ? 'is-today' : ''}">
          <span class="day__dow">${DOW[i]}</span>
          <span class="day__mark" aria-label="${d.mark === 'on' ? '출석' : d.mark === 'rest' ? '쉬는 날' : '빈 날'}">${d.mark === 'on' ? '출석' : d.mark === 'rest' ? '쉼' : ''}</span>
        </li>`)}
    </ol>`;
}

function tickLine(att, today) {
  if (!att.total) return '안녕하세요, 틱이에요. 아래 표에서 하나만 골라 시작해 봐요.';
  const n = ['s', 'w', 'g'].filter((k) => today.p[k]).length;
  if (n >= 2) return n === 3 ? '오늘 표를 전부 썼어요. 정말 대단해요.' : '오늘 조각을 둘이나 끝냈어요. 내일 또 만나요.';
  if (n === 1) return '오늘 출석 도장을 찍었어요. 시간이 남으면 하나 더 해도 좋아요.';
  return '조각 하나만 해도 오늘 출석이에요.';
}

export function homeView(root) {
  const key = dayKey();
  const att = attendance();
  const st = stats();
  const ss = sentenceStatus();
  const today = dayRec(key);
  const s = settings();
  const wq = thisWeekQuiz();
  const weekend = [0, 6].includes(new Date(Date.now() - 4 * 3600e3).getDay());
  const lastDiag = state.diag[state.diag.length - 1];
  const sinceDiag = lastDiag ? diffDays(lastDiag.date, today_()) : 0;
  const rediag = sinceDiag >= 28 && !state.meta.diagDraft ? sinceDiag : 0;
  const gs = grammarStatus();
  const pieces = ['s', 'w', 'g'].filter((k) => today.p[k]).length;
  const needDiag = !state.diag.length && !state.meta.diagSkipped;
  const draft = state.meta.diagDraft;

  const sentStub = (() => {
    if (today.p.s) {
      return html`
        <li class="stub is-done">
          <div class="stub__body">
            <p class="stub__code">문장 · 오늘 완료</p>
            <h3 class="stub__title">오늘의 문장</h3>
            <a class="stub__link" href="#/sentence">지난 편 다시 듣기</a>
          </div>
          <span class="stamp" aria-hidden="true">완료</span>
        </li>`;
    }
    if (!ss.next) {
      return html`
        <li class="stub">
          <div class="stub__body">
            <p class="stub__code">문장</p>
            <h3 class="stub__title">새 편을 준비하고 있어요</h3>
            <a class="stub__link" href="#/sentence">지난 편 다시 듣기</a>
          </div>
        </li>`;
    }
    return html`
      <li class="stub">
        <div class="stub__body">
          <p class="stub__code">문장 · 제${ss.next.ep}편 · 3~5분</p>
          <h3 class="stub__title">${ss.next.title}</h3>
          <p class="stub__meta">듣기, 빈칸 받아쓰기, 따라 말하기</p>
        </div>
        <a class="btn" href="#/sentence/run/${ss.next.id}">시작</a>
      </li>`;
  })();

  const wordMeta = st.backlog
    ? `복습 ${st.reviewLeft}개 · 복습이 밀려 새 단어는 쉬어 가요`
    : `복습 ${st.reviewLeft}개 · 새 단어 ${st.newToday}/${s.newPerDay}`;
  const wordsLeft = st.reviewLeft + st.dueStep + st.fresh + st.newLeft > 0;
  const wordStub = today.p.w
    ? html`
      <li class="stub is-done">
        <div class="stub__body">
          <p class="stub__code">단어 · 오늘 완료</p>
          <h3 class="stub__title">단어 퀴즈</h3>
          ${wordsLeft
            ? html`<a class="stub__link" href="#/words/run/all">${wordMeta} · 더 하기</a>`
            : html`<a class="stub__link" href="#/words">오늘 만난 단어 보기</a>`}
        </div>
        <span class="stamp" aria-hidden="true">완료</span>
      </li>`
    : html`
      <li class="stub">
        <div class="stub__body">
          <p class="stub__code">단어 · 약 12분</p>
          <h3 class="stub__title">단어 퀴즈</h3>
          <p class="stub__meta">${wordMeta}</p>
        </div>
        ${wordsLeft
          ? html`<a class="btn" href="#/words/run/all">시작</a>`
          : html`<a class="btn btn--ghost" href="#/words">보기</a>`}
      </li>`;

  const gramStub = today.p.g
    ? html`
      <li class="stub is-done">
        <div class="stub__body">
          <p class="stub__code">문법 · 오늘 완료</p>
          <h3 class="stub__title">문법 만화</h3>
          <a class="stub__link" href="#/grammar">${gs.next ? `다음은 ${gs.next.label} · 지도 보기` : '한 장 정리 다시 보기'}</a>
        </div>
        <span class="stamp" aria-hidden="true">완료</span>
      </li>`
    : gs.nextSpeak ? html`
      <li class="stub">
        <div class="stub__body">
          <p class="stub__code">말로 대답하기 · ${gs.nextSpeak.label} · 약 5분</p>
          <h3 class="stub__title">${gs.nextSpeak.title}</h3>
          <p class="stub__meta">읽은 만화의 형태로 질문 여섯 개에 대답합니다.</p>
          ${gs.next ? html`<a class="stub__link" href="#/grammar/read/${gs.next.id}">다음 만화 먼저 읽기</a>` : ''}
        </div>
        <a class="btn" href="#/grammar/speak/${gs.nextSpeak.id}">시작</a>
      </li>`
    : gs.next ? html`
      <li class="stub">
        <div class="stub__body">
          <p class="stub__code">문법 만화 · ${gs.next.label} · 약 10분</p>
          <h3 class="stub__title">${gs.next.title}</h3>
          <p class="stub__meta">${gs.next.sub}</p>
        </div>
        <a class="btn" href="#/grammar/read/${gs.next.id}">읽기</a>
      </li>` : html`
      <li class="stub">
        <div class="stub__body">
          <p class="stub__code">문법 만화 · ${gs.doneCount}/${gs.total}장 완료</p>
          <h3 class="stub__title">한 장 정리 다시 보기</h3>
          <p class="stub__meta">만화와 말로 대답하기를 모두 마쳤습니다. 다시 해 보세요.</p>
        </div>
        <a class="btn btn--ghost" href="#/grammar">지도</a>
      </li>`;

  render(root, html`
    <header class="hello">
      ${char(pieces >= 2 ? 'tick-jump' : pieces === 1 ? 'tick-wave' : 'tick-stand', 84)}
      <div class="hello__text">
        <p class="hello__date">${prettyDate(key)}</p>
        <p class="bubble">${tickLine(att, today)}</p>
      </div>
    </header>

    <div class="cols">
      <section class="ticket" aria-labelledby="ticket-title">
        <div class="ticket__head">
          <h2 id="ticket-title">오늘의 표</h2>
          <p class="ticket__route" aria-hidden="true"><span>SEOUL</span><i></i><span>NEW YORK</span></p>
        </div>
        <ul class="stubs">
          ${sentStub}
          ${wordStub}
          ${gramStub}
        </ul>
      </section>

      <div class="side">
        ${needDiag ? html`
          <section class="card card--note">
            <h2>${draft ? '시작 진단 이어서 하기' : '시작 진단'}</h2>
            <p>지금 실력을 재서 출발점을 정합니다. 약 20분이고, 중간에 멈춰도 이어서 할 수 있어요.</p>
            <div class="row">
              <a class="btn" href="#/diag">${draft ? '이어서 하기' : '진단 시작'}</a>
              <button class="btn btn--ghost" data-act="skip-diag">나중에</button>
            </div>
          </section>` : ''}

        ${rediag ? html`
          <section class="card card--note">
            <h2>다시 진단할 때가 됐어요</h2>
            <p>지난 진단에서 ${rediag}일이 지났습니다. 다른 문제로 다시 재서 얼마나 늘었는지 그래프로 확인하세요.</p>
            <a class="btn" href="#/diag">다시 진단하기</a>
          </section>` : ''}

        <section class="card ${weekend && !wq ? 'card--note' : ''}">
          <h2>더 해 보기</h2>
          <a class="morerow" href="#/quiz"><b>주간 퀴즈</b><span>${wq ? `이번 주 ${wq.score} / ${wq.total} · 다시 풀기` : weekend ? '이번 주 배운 것 스무 문제 · 약 8분' : '주말에 한 번, 스무 문제'}</span></a>
          <a class="morerow" href="#/listen"><b>유튜브 듣기</b><span>원어민의 실제 말소리에 귀 맞추기</span></a>
          <a class="morerow" href="#/scenes"><b>장면으로 보는 출장 단어</b><span>공항, 호텔, 회의, 식당의 말을 그림과 함께</span></a>
        </section>

        <section class="card">
          <div class="card__top">
            <h2>이번 주</h2>
            <p class="count"><b>${att.weekCount}</b> / 5일</p>
          </div>
          ${weekRow(att)}
          <p class="fine">누적 출석 ${att.total}일${att.streak > 1 ? ` · ${att.streak}일째 이어 가는 중` : ''}</p>
        </section>

        <section class="card">
          <div class="card__top">
            <h2>아는 단어</h2>
            <p class="count"><b>${st.have.toLocaleString()}</b> / ${st.total.toLocaleString()}</p>
          </div>
          <div class="bar" role="img" aria-label="아는 단어 ${st.have}개, 익히는 중 ${st.learning}개, 전체 ${st.total}개">
            <span class="bar__have" style="width:${st.total ? (st.have / st.total) * 100 : 0}%"></span>
            <span class="bar__learn" style="width:${st.total ? (st.learning / st.total) * 100 : 0}%"></span>
          </div>
          <p class="fine">익히는 중 ${st.learning}개 · 아직 안 본 단어 ${st.unseen.toLocaleString()}개</p>
        </section>
      </div>
    </div>
  `);

  on(root, 'click', '[data-act="skip-diag"]', () => {
    state.meta.diagSkipped = true;
    save('meta');
    nav.refresh();
  });
}
