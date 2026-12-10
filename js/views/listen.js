// 유튜브 듣기: 영상은 유튜브의 공식 플레이어로 재생만 한다. 내려받지 않고 자막을 가져오지 않는다.
import { html, render, on, toast, dayKey } from '../util.js';
import { state, save } from '../store.js';
import { content } from '../content.js';
import { nav } from '../nav.js';

const GROUP = {
  easy: '느리고 또렷한 듣기',
  sounds: '이어지는 소리와 줄임말',
  talk: '원어민의 실제 대화',
  work: '회의와 출장',
  story: '짧은 이야기와 강연',
};
const STEPS = [
  ['그냥 한 번 듣기', '자막 없이 끝까지. 못 알아들어도 멈추지 않습니다.'],
  ['느리게 끊어 듣기', '0.75배속으로, 안 들리는 곳은 5초 뒤로 돌리거나 구간 반복을 겁니다.'],
  ['자막 켜고 확인하기', '플레이어의 자막 버튼을 켜고, 안 들렸던 부분이 무슨 말이었는지 봅니다.'],
];

// 유튜브 주소나 영상 번호에서 11자 번호만 꺼낸다
export function videoId(input) {
  const s = String(input || '').trim();
  const m = s.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/) || s.match(/^([\w-]{11})$/);
  return m ? m[1] : null;
}

const rec = (id) => state.listen.rec[id];
const passes = (id) => (rec(id)?.p || []).filter(Boolean).length;

function row(v) {
  const n = passes(v.id);
  return html`
    <li class="vid">
      <a class="vid__main" href="#/listen/play/${v.id}">
        <img class="vid__thumb" src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg" alt="" loading="lazy" width="120" height="68">
        <span class="vid__text">
          <b>${v.title || '제목은 재생하면 표시됩니다'}</b>
          <small>${v.channel || ''}${n ? ` · ${n}/3단계` : ''}</small>
        </span>
      </a>
      ${v.mine ? html`<button class="vid__del" data-del="${v.id}" aria-label="목록에서 빼기">빼기</button>` : ''}
    </li>`;
}

export function listenView(root) {
  const items = content.listen?.items || [];
  const mine = state.listen.mine.map((m) => ({ ...m, mine: true }));
  render(root, html`
    <header class="page-head">
      <h1>유튜브 듣기</h1>
      <p>원어민의 실제 말소리에 귀를 맞추는 연습입니다. 한 영상을 세 번, 방법을 바꿔 듣습니다. 영상은 유튜브에서 바로 재생됩니다.</p>
    </header>

    <section class="card">
      <h2>듣는 방법</h2>
      <ol class="howto">${STEPS.map(([t, d]) => html`<li><b>${t}</b><span>${d}</span></li>`)}</ol>
      <p class="fine">들으면서 적은 메모는 주간 기록에 담깁니다. 붙여 주시면 그 영상에 맞춘 단어와 표현 정리를 받을 수 있습니다.</p>
    </section>

    <section class="card">
      <h2>내 영상 추가</h2>
      <p class="fine">듣고 싶은 유튜브 영상의 주소를 붙여 넣으세요.</p>
      <div class="addrow">
        <input class="textin" id="yt" type="url" inputmode="url" placeholder="https://youtu.be/..." autocomplete="off">
        <button class="btn" data-act="add">추가</button>
      </div>
      ${mine.length ? html`<ul class="vids">${mine.map(row)}</ul>` : ''}
    </section>

    ${Object.keys(GROUP).map((g) => {
      const list = items.filter((v) => v.group === g);
      if (!list.length) return '';
      return html`
        <section class="card">
          <h2>${GROUP[g]}</h2>
          <ul class="vids">${list.map(row)}</ul>
        </section>`;
    })}
    ${items.length ? html`<p class="fine">추천 목록은 ${content.listen.checked}에 재생 가능 여부를 확인했습니다. 영상의 저작권은 각 채널에 있습니다.</p>` : ''}
  `);

  on(root, 'click', '[data-act="add"]', () => {
    const id = videoId(root.querySelector('#yt').value);
    if (!id) return toast('유튜브 영상 주소를 알아보지 못했습니다. 주소를 다시 확인해 주세요.', 3000);
    if (!state.listen.mine.some((m) => m.id === id) && !items.some((v) => v.id === id)) {
      state.listen.mine.unshift({ id, title: '', at: Date.now() });
      save('listen');
    }
    location.hash = `#/listen/play/${id}`;
  });
  on(root, 'click', '[data-del]', (e, t) => {
    state.listen.mine = state.listen.mine.filter((m) => m.id !== t.dataset.del);
    save('listen');
    nav.refresh();
  });
}

// 유튜브 플레이어 스크립트는 처음 재생할 때 한 번만 불러온다
let apiPromise = null;
function loadApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT); };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = () => { apiPromise = null; reject(new Error('load')); };
      document.head.appendChild(s);
      setTimeout(() => { if (!window.YT?.Player) { apiPromise = null; reject(new Error('timeout')); } }, 12000);
    });
  }
  return apiPromise;
}

const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export function listenPlay(root, id) {
  if (!videoId(id)) { location.hash = '#/listen'; return undefined; }
  const known = (content.listen?.items || []).find((v) => v.id === id) || state.listen.mine.find((m) => m.id === id) || { id };
  const r = state.listen.rec[id] || (state.listen.rec[id] = { p: [false, false, false], notes: '', title: known.title || '', at: Date.now() });
  let player = null;
  let alive = true;
  let loop = { a: null, b: null };
  let tick = null;
  let saveTimer = null;

  render(root, html`
    <div class="runbar">
      <a class="runbar__close" href="#/listen">목록으로</a>
      <a class="runbar__close" href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener">유튜브에서 열기</a>
    </div>
    <article class="watch">
      <div class="watch__frame"><div id="ytp"></div><p class="watch__msg" data-msg>플레이어를 불러오는 중입니다…</p></div>
      <h1 class="watch__title" data-title>${r.title || known.title || ''}</h1>

      <div class="watch__ctl" role="group" aria-label="재생 조절">
        <button class="btn btn--ghost" data-act="back">5초 뒤로</button>
        <button class="btn btn--ghost" data-act="rate" aria-pressed="false">0.75배속</button>
      </div>
      <div class="watch__ctl" role="group" aria-label="구간 반복">
        <button class="btn btn--ghost" data-act="a">반복 시작점</button>
        <button class="btn btn--ghost" data-act="b">반복 끝점</button>
        <button class="btn btn--ghost" data-act="clear">해제</button>
      </div>
      <p class="fine" data-loop>안 들리는 곳에서 시작점과 끝점을 찍으면 그 구간만 되풀이합니다.</p>

      <section class="card">
        <h2>세 번 듣기</h2>
        <ul class="checks">
          ${STEPS.map(([t, d], i) => html`
            <li><label><input type="checkbox" data-step="${i}" ${r.p[i] ? html`checked` : ''}><span><b>${i + 1}. ${t}</b><small>${d}</small></span></label></li>`)}
        </ul>
      </section>

      <section class="card">
        <h2>듣기 메모</h2>
        <label class="fine" for="memo">들린 표현, 모르는 단어, 몇 분 몇 초가 안 들렸는지 적어 두세요.</label>
        <textarea id="memo" class="textin" rows="5" placeholder="예) 1:20 쯤 'gonna' 다음이 안 들림 / schedule 발음이 다르게 들림">${r.notes}</textarea>
        <p class="fine">메모는 이 폰에 저장되고 주간 기록에 담깁니다.</p>
      </section>
    </article>`);

  const msg = root.querySelector('[data-msg]');
  const loopText = root.querySelector('[data-loop]');
  const fail = (text) => { if (alive) { msg.hidden = false; msg.textContent = text; } };
  const touch = () => { r.at = Date.now(); save('listen'); };

  loadApi().then((YT) => {
    if (!alive) return;
    player = new YT.Player('ytp', {
      videoId: id,
      host: 'https://www.youtube-nocookie.com',
      playerVars: { playsinline: 1, rel: 0, modestbranding: 1, cc_load_policy: 0 },
      events: {
        onReady: () => {
          if (!alive) return;
          msg.hidden = true;
          const title = player.getVideoData?.().title;
          if (title && r.title !== title) {
            r.title = title;
            const m = state.listen.mine.find((x) => x.id === id);
            if (m) m.title = title;
            root.querySelector('[data-title]').textContent = title;
            touch();
          }
        },
        onError: (e) => fail([101, 150].includes(e.data)
          ? '이 영상은 다른 곳에서 재생할 수 없게 설정되어 있습니다. 위의 "유튜브에서 열기"로 보세요.'
          : '영상을 재생하지 못했습니다. 주소가 맞는지 확인하거나 "유튜브에서 열기"로 보세요.'),
      },
    });
    // 구간 반복: 끝점을 지나면 시작점으로 돌아간다
    tick = setInterval(() => {
      if (loop.a == null || loop.b == null || !player?.getCurrentTime) return;
      const t = player.getCurrentTime();
      if (t >= loop.b || t < loop.a - 1) player.seekTo(loop.a, true);
    }, 250);
  }).catch(() => fail('유튜브 플레이어를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.'));

  const now = () => (player?.getCurrentTime ? player.getCurrentTime() : null);
  const showLoop = () => {
    loopText.textContent = loop.a == null
      ? '안 들리는 곳에서 시작점과 끝점을 찍으면 그 구간만 되풀이합니다.'
      : loop.b == null ? `시작점 ${mmss(loop.a)} · 끝점을 찍어 주세요.` : `${mmss(loop.a)} ~ ${mmss(loop.b)} 구간을 되풀이하는 중입니다.`;
  };
  on(root, 'click', '[data-act="back"]', () => { const t = now(); if (t != null) player.seekTo(Math.max(0, t - 5), true); });
  on(root, 'click', '[data-act="rate"]', (e, b) => {
    if (!player?.setPlaybackRate) return;
    const slow = b.getAttribute('aria-pressed') !== 'true';
    player.setPlaybackRate(slow ? 0.75 : 1);
    b.setAttribute('aria-pressed', slow ? 'true' : 'false');
    b.textContent = slow ? '0.75배속 켬' : '0.75배속';
  });
  on(root, 'click', '[data-act="a"]', () => { const t = now(); if (t == null) return; loop = { a: t, b: null }; showLoop(); });
  on(root, 'click', '[data-act="b"]', () => {
    const t = now();
    if (t == null || loop.a == null) return toast('먼저 반복 시작점을 찍어 주세요.');
    if (t - loop.a < 1) return toast('끝점은 시작점보다 1초 이상 뒤여야 합니다.');
    loop.b = t;
    player.seekTo(loop.a, true);
    showLoop();
  });
  on(root, 'click', '[data-act="clear"]', () => { loop = { a: null, b: null }; showLoop(); });
  on(root, 'change', '[data-step]', (e, t) => {
    r.p[Number(t.dataset.step)] = t.checked;
    r.day = dayKey();
    touch();
  });
  on(root, 'input', '#memo', (e, t) => {
    r.notes = t.value.slice(0, 2000);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(touch, 600);
  });

  return () => {
    alive = false;
    clearInterval(tick);
    clearTimeout(saveTimer);
    if (!r.notes && !r.p.some(Boolean) && !r.title) delete state.listen.rec[id];
    save('listen');
    try { player?.destroy(); } catch { /* 무시 */ }
  };
}
