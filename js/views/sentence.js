// 오늘의 문장: 듣기 → 빈칸 받아쓰기 → 대본 → 따라 말하기 3회
import { html, render, on, raw, dayKey, matchRatio, sameWord } from '../util.js';
import { state, save, settings } from '../store.js';
import { content, sentenceAudio, artOf } from '../content.js';
import { sentenceStatus, markPiece, attended } from '../logic.js';
import { say, stopAudio, canRecognize, recognizeOnce, recognizeMessage } from '../audio.js';
import { char } from '../tick.js';

const plain = (s) => s.en.replace(/[\[\]]/g, '');

// "[do] you" 꼴의 문장을 낱말로 나눈다. blank가 true인 낱말이 받아쓰기 빈칸이다.
function tokens(s) {
  return s.en.split(/\s+/).map((tok) => {
    const m = tok.match(/^(\W*)\[(.+?)\](\W*)$/);
    if (m) return { pre: m[1], word: m[2], post: m[3], blank: true };
    return { pre: '', word: tok, post: '', blank: false };
  });
}

function play(s, slow) {
  return say({ url: sentenceAudio(s), text: plain(s), rate: slow ? 0.75 : 1 });
}

// 그 편의 장소 그림(있을 때만)
const scenePic = (s) => { const src = s.bg && artOf('bg', s.bg); return src ? html`<img class="scenepic" src="${src}" alt="" decoding="async">` : ''; };

// ---------- 목록 ----------
export function sentenceView(root) {
  const ss = sentenceStatus();
  const done = new Set(state.sent.done);
  const past = content.sentences.filter((s) => done.has(s.id)).reverse();

  render(root, html`
    <header class="page-head">
      <h1>문장</h1>
      <p>준의 뉴욕 출장 이야기를 하루 한 문장씩 따라갑니다. 글자 없이 먼저 듣고, 받아쓰고, 소리 내어 따라 말합니다.</p>
    </header>

    <a class="linkcard" href="#/listen"><b>유튜브 듣기</b><span>원어민의 실제 말소리를 세 번에 나눠 듣는 연습</span></a>

    <div class="cols">
      <section class="card">
        <h2>오늘의 문장</h2>
        ${ss.doneToday ? html`<p class="note">오늘 문장은 끝냈습니다. 내일 다음 편이 열립니다.</p>` : ss.next ? html`
          ${scenePic(ss.next)}
          <p class="stub__code">제${ss.next.ep}편</p>
          <p class="lead">${ss.next.title}</p>
          <p class="fine">${ss.next.scene}</p>
          <a class="btn btn--wide" href="#/sentence/run/${ss.next.id}">시작</a>` : html`
          <p class="note">준비된 편을 모두 들었습니다. 새 편이 곧 올라옵니다.</p>`}
        <p class="fine">${ss.doneCount} / ${ss.total}편 완료</p>
      </section>

      <section class="card">
        <h2>지난 편</h2>
        ${past.length ? html`
          <ul class="eplist">
            ${past.map((s) => html`
              <li>
                <a href="#/sentence/run/${s.id}">
                  <span class="eplist__ep">제${s.ep}편</span>
                  <span class="eplist__title">${s.title}</span>
                  <span class="eplist__en en">${plain(s)}</span>
                </a>
              </li>`)}
          </ul>` : html`<p class="note">끝낸 편이 여기에 쌓입니다. 언제든 다시 들을 수 있어요.</p>`}
      </section>
    </div>
  `);
}

// ---------- 진행 ----------
export function sentenceRun(root, id) {
  const s = content.sentById.get(id);
  if (!s) {
    render(root, html`<section class="panel"><p class="note">이 편을 찾을 수 없습니다.</p><a class="btn" href="#/sentence">문장 목록으로</a></section>`);
    return undefined;
  }
  const isReplay = state.sent.done.includes(id);
  const ss = sentenceStatus();
  if (!isReplay && ss.doneToday) {
    render(root, html`
      <section class="panel">
        <h1 class="panel__title">오늘 문장은 끝냈습니다</h1>
        <p class="panel__sub">하루에 한 편씩 열립니다. 내일 이어서 들어요.</p>
        <a class="btn btn--wide" href="#/sentence">문장 목록으로</a>
      </section>`);
    return undefined;
  }

  const toks = tokens(s);
  const blanks = toks.filter((t) => t.blank);
  let slow = !!settings().slow;
  let alive = true;
  let rec = null;
  const result = { dict: null, shadow: [] };
  const wasAttended = attended(dayKey());

  const top = (label) => html`
    <div class="runbar">
      <a class="runbar__close" href="#/sentence" aria-label="문장 목록으로 나가기">나가기</a>
      <p class="runbar__info">제${s.ep}편 · ${label}</p>
    </div>`;

  const steps = (n) => html`
    <ol class="steps" aria-label="진행 단계">
      ${['듣기', '받아쓰기', '대본', '따라 말하기'].map((name, i) => html`<li class="${i < n ? 'is-done' : i === n ? 'is-now' : ''}">${name}</li>`)}
    </ol>`;

  const listenButtons = () => html`
    <div class="row row--center">
      <button class="btn btn--round" data-act="play" aria-label="문장 듣기">▶ 듣기</button>
      <button class="btn btn--ghost" data-act="slow" aria-pressed="${slow ? 'true' : 'false'}">느리게</button>
    </div>`;

  function wireListen() {
    root.querySelector('[data-act="play"]')?.addEventListener('click', () => play(s, slow));
    const sb = root.querySelector('[data-act="slow"]');
    sb?.addEventListener('click', () => {
      slow = !slow;
      sb.setAttribute('aria-pressed', slow ? 'true' : 'false');
      play(s, slow);
    });
  }

  function stepListen() {
    render(root, html`
      ${top('듣기')}
      <section class="panel">
        ${steps(0)}
        ${scenePic(s)}
        <p class="scene">${s.scene}</p>
        <div class="listener">${char('jun-listen', 128)}<p class="speaker">${s.speaker}</p></div>
        <div class="hidden-line" aria-hidden="true">
          ${toks.map((t) => html`<span style="width:${Math.max(2, t.word.length) * 0.62}em"></span>`)}
        </div>
        ${listenButtons()}
        <p class="fine center">글자 없이 두세 번 들어 보세요. 다 못 알아들어도 괜찮습니다.</p>
        <button class="btn btn--wide" data-act="next">받아쓰기로</button>
      </section>`);
    wireListen();
    root.querySelector('[data-act="next"]').addEventListener('click', stepDict);
    play(s, slow);
  }

  function stepDict() {
    render(root, html`
      ${top('받아쓰기')}
      <section class="panel">
        ${steps(1)}
        <p class="scene">${s.scene}</p>
        <p class="dict en">
          ${toks.map((t, i) => t.blank
            ? html`${t.pre}<input class="dict__in" data-i="${i}" size="${Math.max(3, t.word.length + 1)}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="빈칸">${t.post} `
            : html`<span>${t.word}</span> `)}
        </p>
        ${listenButtons()}
        <button class="btn btn--wide" data-act="check">확인</button>
      </section>`);
    wireListen();
    const inputs = [...root.querySelectorAll('.dict__in')];
    inputs[0]?.focus();
    inputs.forEach((inp, idx) => {
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (inputs[idx + 1]) inputs[idx + 1].focus();
          else root.querySelector('[data-act="check"]').click();
        }
      });
    });
    root.querySelector('[data-act="check"]').addEventListener('click', () => {
      let ok = 0;
      inputs.forEach((inp) => {
        const t = toks[Number(inp.dataset.i)];
        const good = sameWord(inp.value, t.word);
        if (good) ok++;
        inp.classList.add(good ? 'is-right' : 'is-wrong');
        inp.readOnly = true;
        if (!good) inp.insertAdjacentHTML('afterend', String(html`<b class="dict__fix">${t.word}</b>`));
      });
      result.dict = [ok, blanks.length];
      const btn = root.querySelector('[data-act="check"]');
      btn.textContent = '대본 보기';
      btn.dataset.act = 'next';
      btn.replaceWith(btn.cloneNode(true));
      root.querySelector('[data-act="next"]').addEventListener('click', stepScript);
      root.querySelector('.panel').insertAdjacentHTML('beforeend', String(html`
        <p class="fine center">${ok === blanks.length ? '빈칸을 모두 맞혔습니다.' : '놓친 소리는 다음 화면에서 이유를 알려 드립니다.'}</p>`));
    });
  }

  function stepScript() {
    render(root, html`
      ${top('대본')}
      <section class="panel">
        ${steps(2)}
        <p class="speaker">${s.speaker}</p>
        <p class="script en">${plain(s)}</p>
        <p class="script__ko">${s.ko}</p>
        ${listenButtons()}
        ${(s.sound || []).map((x) => html`
          <div class="soundnote">
            <p class="soundnote__t"><span class="tag">소리</span> <b class="en">${x.t}</b></p>
            <p>${x.n}</p>
          </div>`)}
        ${(s.words || []).length ? html`
          <ul class="wordlist wordlist--plain">
            ${s.words.map((w) => html`<li><span class="en">${w.w}</span><span class="ko">${w.ko}</span></li>`)}
          </ul>` : ''}
        ${s.reply && s.reply.en ? html`
          <div class="reply">
            <p class="reply__label">이렇게 대답할 수 있어요</p>
            <p class="reply__en en">${s.reply.en}</p>
            <p class="reply__ko">${s.reply.ko}</p>
          </div>` : ''}
        <button class="btn btn--wide" data-act="next">따라 말하기</button>
      </section>`);
    wireListen();
    root.querySelector('[data-act="next"]').addEventListener('click', stepShadow);
  }

  function stepShadow() {
    const ROUNDS = 3;
    const mic = canRecognize();
    const draw = (msg) => {
      const n = result.shadow.length;
      render(root, html`
        ${top('따라 말하기')}
        <section class="panel">
          ${steps(3)}
          <p class="script en">${plain(s)}</p>
          <p class="script__ko">${s.ko}</p>
          <p class="rounds" aria-label="${ROUNDS}회 중 ${n}회 완료">
            ${Array.from({ length: ROUNDS }, (_, i) => html`<span class="${i < n ? 'is-done' : ''}"></span>`)}
          </p>
          ${listenButtons()}
          <div class="shadow__out" aria-live="polite">${msg || html`<p class="fine center">듣고 나서 같은 속도와 리듬으로 소리 내어 따라 말하세요.</p>`}</div>
          ${n < ROUNDS ? html`
            <div class="stack">
              ${mic ? html`<button class="btn btn--wide" data-act="mic">마이크로 말하기</button>` : ''}
              <button class="btn btn--wide ${mic ? 'btn--ghost' : ''}" data-act="said">소리 내어 말했어요</button>
            </div>` : html`<button class="btn btn--wide" data-act="finish">끝내기</button>`}
        </section>`);
      wireListen();
      root.querySelector('[data-act="said"]')?.addEventListener('click', () => {
        result.shadow.push(null);
        draw();
      });
      root.querySelector('[data-act="finish"]')?.addEventListener('click', finish);
      const micBtn = root.querySelector('[data-act="mic"]');
      micBtn?.addEventListener('click', async () => {
        stopAudio();
        micBtn.disabled = true;
        micBtn.textContent = '듣고 있어요… 말하세요';
        rec = recognizeOnce();
        const r = await rec;
        rec = null;
        if (!alive) return;
        if (!r.ok) return draw(html`<p class="note">${recognizeMessage(r.reason)}</p>`);
        const ratio = matchRatio(plain(s), r.text);
        result.shadow.push(Math.round(ratio * 100));
        state.speak.push({ ts: Date.now(), kind: 'shadow', id: s.id, text: r.text, ratio: Math.round(ratio * 100) });
        if (state.speak.length > 600) state.speak.splice(0, state.speak.length - 500);
        save('speak');
        draw(html`
          <div class="heard">
            <p class="heard__label">받아 적힌 문장</p>
            <p class="heard__text en">${r.text}</p>
            <p class="heard__score">일치 ${Math.round(ratio * 100)}%</p>
          </div>`);
      });
    };
    draw();
  }

  function finish() {
    stopAudio();
    const first = !state.sent.done.includes(s.id);
    if (first) state.sent.done.push(s.id);
    state.sent.att[s.id] = { at: Date.now(), dict: result.dict, shadow: result.shadow };
    save('sent');
    if (first) markPiece('s');
    const fresh = first && !wasAttended;
    render(root, html`
      <section class="panel done">
        <div class="done__stamp ${first ? 'is-fresh' : ''}"><span class="stamp stamp--big">완료</span></div>
        ${char('jun-wave', 120)}
        <h1 class="panel__title">제${s.ep}편 완료</h1>
        <p class="panel__sub">${first ? (fresh ? '오늘 출석 도장을 찍었어요. ' : '') + '내일 다음 편이 열립니다.' : '다시 듣기를 마쳤습니다.'}</p>
        <p class="script en">${plain(s)}</p>
        <p class="script__ko">${s.ko}</p>
        <div class="stack">
          <a class="btn btn--wide" href="#/">홈으로</a>
          <a class="btn btn--wide btn--ghost" href="#/words/run/all">단어 퀴즈 하러 가기</a>
        </div>
      </section>`);
  }

  stepListen();
  return () => {
    alive = false;
    try { rec?.stop(); } catch { /* 무시 */ }
    stopAudio();
  };
}
