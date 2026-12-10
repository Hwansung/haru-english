// 장면으로 보는 출장 단어: 그림 한 장과 그 장면에서 쓰는 단어를 함께 본다
import { html, render, on } from '../util.js';
import { state } from '../store.js';
import { content, artOf, wordAudio, exampleAudio, plainEx, exParts } from '../content.js';
import { say, stopAudio } from '../audio.js';

// 단어 자료의 scene 값 → 그림 이름
const PICS = {
  '공항': ['checkin', 'security', 'baggage'],   // 장면 그림이 없으면 FALLBACK의 장소 그림을 쓴다
  '기내': ['inflight'],
  '이동': ['taxi'],
  '호텔': ['hotel'],
  '첫인사': ['cards'],
  '가벼운 대화': ['directions'],
  '회의': ['present'],
  '되묻기': ['immigration'],
  '식당': ['order', 'pay'],
};
const FALLBACK = { '공항': 'airport', '기내': 'plane', '이동': 'taxi', '호텔': 'hotel', '회의': 'meeting', '식당': 'restaurant', '되묻기': 'meeting', '가벼운 대화': 'street', '첫인사': 'office' };
const ORDER = ['공항', '기내', '이동', '호텔', '첫인사', '가벼운 대화', '회의', '되묻기', '식당'];

function groups() {
  const by = new Map();
  for (const w of content.trip) {
    if (!by.has(w.scene)) by.set(w.scene, []);
    by.get(w.scene).push(w);
  }
  const names = [...ORDER.filter((n) => by.has(n)), ...[...by.keys()].filter((n) => !ORDER.includes(n))];
  return names.map((name) => {
    let pics = (PICS[name] || []).map((p) => artOf('scene', p)).filter(Boolean);
    if (!pics.length) pics = [artOf('bg', FALLBACK[name])].filter(Boolean);
    return { name, words: by.get(name), pics };
  });
}

const ex = (w) => { const p = exParts(w.ex); return html`${p.before}<b>${p.target}</b>${p.after}`; };

// 이미 아는 단어(알던 단어이거나 익히는 중인 단어)인지
const met = (w) => { const r = state.cards[w.id]; return !!r && r.k !== 'q'; };

export function scenesView(root) {
  const list = groups();
  render(root, html`
    <div class="runbar">
      <a class="runbar__close" href="#/words">단어로</a>
      <p class="runbar__info">장면으로 보는 출장 단어</p>
    </div>
    <header class="page-head">
      <h1>장면으로 보는 출장 단어</h1>
      <p>출장길의 장면마다 쓰는 말을 모았습니다. 그림을 떠올리며 훑어보고, 단어를 누르면 소리가 납니다. 외우는 것은 단어 퀴즈가 맡으니 여기서는 구경만 해도 됩니다.</p>
    </header>
    <div class="scenes">
      ${list.map((g, gi) => html`
        <details class="sc" ${gi === 0 ? 'open' : ''}>
          <summary>
            ${g.pics[0] ? html`<img src="${g.pics[0]}" alt="" loading="lazy" decoding="async">` : ''}
            <span class="sc__name">${g.name}</span>
            <span class="sc__count">${g.words.filter(met).length} / ${g.words.length}</span>
          </summary>
          ${g.pics.length > 1 ? html`<div class="sc__more">${g.pics.slice(1).map((p) => html`<img src="${p}" alt="" loading="lazy" decoding="async">`)}</div>` : ''}
          <ul class="sc__words">
            ${g.words.map((w) => html`
              <li class="${met(w) ? 'is-met' : ''}">
                <button class="sc__w en" data-w="${w.id}" aria-label="듣기: ${w.w}">${w.w}</button>
                <span class="sc__ko">${w.ko}</span>
                <button class="sc__ex en" data-ex="${w.id}" aria-label="예문 듣기">${ex(w)}</button>
                <span class="sc__exko">${w.exko}</span>
              </li>`)}
          </ul>
        </details>`)}
    </div>
    ${list.length ? '' : html`<p class="note">출장 단어를 준비하고 있습니다.</p>`}
  `);

  on(root, 'click', '[data-w]', (e, t) => {
    const w = content.byId.get(t.dataset.w);
    if (w) say({ url: wordAudio(w), text: w.w });
  });
  on(root, 'click', '[data-ex]', (e, t) => {
    const w = content.byId.get(t.dataset.ex);
    if (w) say({ url: exampleAudio(w), text: plainEx(w.ex) });
  });
  return stopAudio;
}
