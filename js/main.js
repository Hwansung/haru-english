// 진입점: 기록과 자료를 불러오고, 주소(#/...)에 맞는 화면을 그린다.
import { load, flush } from './store.js';
import { loadContent } from './content.js';
import { html, render, raw, dayKey } from './util.js';
import { nav } from './nav.js';
import { homeView } from './views/home.js';
import { wordsView, wordsRun } from './views/words.js';
import { sentenceView, sentenceRun } from './views/sentence.js';
import { diagView, diagResultView } from './views/diag.js';
import { meView } from './views/me.js';
import { grammarView, grammarRead, grammarSum } from './views/grammar.js';
import { speakView } from './views/speak.js';
import { quizView } from './views/quiz.js';
import { listenView, listenPlay } from './views/listen.js';
import { scenesView } from './views/scenes.js';

const view = document.getElementById('view');
const tabs = document.getElementById('tabs');

const ICON = {
  home: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10.5V19h11v-8.5"/>',
  words: '<rect x="4.5" y="6" width="12" height="13" rx="2"/><path d="M8 3.5h9.5a2 2 0 0 1 2 2V16"/>',
  sentence: '<path d="M4 9v6"/><path d="M8 6v12"/><path d="M12 9.5v5"/><path d="M16 4.5v15"/><path d="M20 9v6"/>',
  grammar: '<path d="M5 5.5h6a2 2 0 0 1 2 2V19a2 2 0 0 0-2-2H5z"/><path d="M19 5.5h-4a2 2 0 0 0-2 2V19a2 2 0 0 1 2-2h4z"/>',
  me: '<path d="M5 19V5"/><path d="M5 19h14"/><path d="M9 16v-4"/><path d="M13 16V8"/><path d="M17 16v-6"/>',
};
const TABS = [
  { key: 'home', href: '#/', label: '홈' },
  { key: 'words', href: '#/words', label: '단어' },
  { key: 'sentence', href: '#/sentence', label: '문장' },
  { key: 'grammar', href: '#/grammar', label: '문법' },
  { key: 'me', href: '#/me', label: '기록' },
];

// 주소 → { tab, run, draw }
function match(path) {
  const seg = path.split('/').filter(Boolean);
  const [a, b, c] = seg;
  if (!a) return { tab: 'home', draw: (el) => homeView(el) };
  if (a === 'words' && b === 'run') return { tab: 'words', run: true, draw: (el) => wordsRun(el, c || 'all') };
  if (a === 'scenes') return { tab: 'words', run: true, draw: (el) => scenesView(el) };
  if (a === 'words') return { tab: 'words', draw: (el) => wordsView(el) };
  if (a === 'sentence' && b === 'run') return { tab: 'sentence', run: true, draw: (el) => sentenceRun(el, c) };
  if (a === 'sentence') return { tab: 'sentence', draw: (el) => sentenceView(el) };
  if (a === 'grammar' && b === 'read') return { tab: 'grammar', run: true, draw: (el) => grammarRead(el, c) };
  if (a === 'grammar' && b === 'speak') return { tab: 'grammar', run: true, draw: (el) => speakView(el, c) };
  if (a === 'grammar' && b === 'sum') return { tab: 'grammar', run: true, draw: (el) => grammarSum(el, c) };
  if (a === 'grammar') return { tab: 'grammar', draw: (el) => grammarView(el) };
  if (a === 'diag' && b === 'result') return { tab: 'me', run: true, draw: (el) => diagResultView(el) };
  if (a === 'diag') return { tab: 'me', run: true, draw: (el) => diagView(el) };
  if (a === 'quiz') return { tab: 'me', run: true, draw: (el) => quizView(el) };
  if (a === 'listen' && b === 'play') return { tab: 'sentence', run: true, draw: (el) => listenPlay(el, c) };
  if (a === 'listen') return { tab: 'sentence', draw: (el) => listenView(el) };
  if (a === 'me') return { tab: 'me', draw: (el) => meView(el) };
  return null;
}

let cleanup = null;
let shownDay = '';
let inRun = false;

function drawTabs(active) {
  render(tabs, html`${TABS.map((t) => html`
    <a href="${t.href}" ${t.key === active ? html`aria-current="page"` : ''}>
      <svg viewBox="0 0 24 24" aria-hidden="true">${raw(ICON[t.key])}</svg>
      <span>${t.label}</span>
    </a>`)}`);
}

function route() {
  const path = (location.hash || '#/').replace(/^#/, '');
  const m = match(path);
  if (!m) {
    location.replace('#/');
    return;
  }
  if (typeof cleanup === 'function') {
    try { cleanup(); } catch { /* 무시 */ }
  }
  cleanup = null;
  inRun = !!m.run;
  shownDay = dayKey();
  document.body.classList.toggle('is-run', inRun);
  drawTabs(m.tab);

  const screen = document.createElement('div');
  screen.className = 'screen';
  view.replaceChildren(screen);
  window.scrollTo(0, 0);
  try {
    cleanup = m.draw(screen) || null;
  } catch (e) {
    console.error(e);
    render(screen, html`
      <section class="panel">
        <h1 class="panel__title">화면을 그리지 못했습니다</h1>
        <p class="panel__sub">기록은 그대로 있습니다. 홈으로 돌아가 다시 시도해 주세요.</p>
        <a class="btn btn--wide" href="#/">홈으로</a>
      </section>`);
  }
}

nav.refresh = route;

async function boot() {
  try {
    await Promise.all([load(), loadContent()]);
  } catch (e) {
    console.error(e);
    render(view, html`
      <section class="panel">
        <h1 class="panel__title">자료를 불러오지 못했습니다</h1>
        <p class="panel__sub">인터넷 연결을 확인하고 다시 열어 주세요. 한 번 열어 둔 뒤에는 연결이 없어도 동작합니다.</p>
        <button class="btn btn--wide" id="retry">다시 시도</button>
      </section>`);
    document.getElementById('retry').addEventListener('click', () => location.reload());
    return;
  }
  window.addEventListener('hashchange', route);
  route();

  // 자정(새벽 4시 경계)을 넘긴 뒤 돌아오면 오늘 화면으로 다시 그린다. 문제를 푸는 중에는 건드리지 않는다.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !inRun && shownDay !== dayKey()) route();
    if (document.visibilityState === 'hidden') flush();
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

boot();
