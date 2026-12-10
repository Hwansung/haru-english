// 학습 자료(단어, 문장, 진단 문항)를 불러온다. 자료는 data/ 폴더에 날짜·묶음별 파일로 들어 있다.

export const content = {
  index: null,
  words: [],
  byId: new Map(),
  ngsl: [],       // 일반 단어, 빈도 순
  trip: [],       // 출장·회의 단어, 장면 순
  sentences: [],
  sentById: new Map(),
  diag: null,
  diagForms: {},
  listen: null,
  comics: [],
  art: { cover: new Set(), bg: new Set(), scene: new Set(), badge: new Set(), map: false },
  comicById: new Map(),
  speakById: new Map(),
  audioChunks: new Set(),
};

async function getJSON(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return res.json();
}

const TRACK_ORDER = ['tense', 'basic', 'expand'];
export const TRACK_NAME = { tense: '시제', basic: '기초', expand: '넓히기' };

// 덧붙인 그림이 있으면 주소를, 없으면 null을 돌려준다. kind: cover | bg | scene | badge
export function artOf(kind, name) {
  return content.art[kind]?.has(name) ? `img/${kind}/${name}.webp` : null;
}

export async function loadContent() {
  const idx = await getJSON('data/index.json');
  content.index = idx;
  const a = idx.art || {};
  content.art = { cover: new Set(a.cover || []), bg: new Set(a.bg || []), scene: new Set(a.scene || []), badge: new Set(a.badge || []), map: !!a.map };
  content.audioChunks = new Set(idx.audio?.words || []);

  const lists = await Promise.all(
    (idx.words || []).map((f) =>
      getJSON(`data/words/${f}`)
        .then((arr) => arr.map((e) => ({ ...e, chunk: f.replace(/\.json$/, '') })))
        .catch(() => []),
    ),
  );
  content.words = lists.flat();
  content.byId = new Map(content.words.map((w) => [w.id, w]));
  content.ngsl = content.words.filter((w) => w.id[0] === 'n').sort((a, b) => a.r - b.r);
  content.trip = content.words.filter((w) => w.id[0] === 't');

  const sents = await Promise.all(
    (idx.sentences || []).map((f) => getJSON(`data/sentences/${f}`).catch(() => [])),
  );
  content.sentences = sents.flat();
  content.sentById = new Map(content.sentences.map((s) => [s.id, s]));

  // 진단 문제지 두 벌(A, B)을 번갈아 쓴다
  const [fa, fb, listen] = await Promise.all([
    getJSON('data/diagnostic.json').catch(() => null),
    getJSON('data/diagnostic-b.json').catch(() => null),
    getJSON('data/listen.json').catch(() => null),
  ]);
  content.diag = fa;
  content.diagForms = {};
  if (fa) content.diagForms[fa.form || 'A'] = fa;
  if (fb) content.diagForms[fb.form || 'B'] = fb;
  content.listen = listen;

  const comics = await Promise.all(
    (idx.comics || []).map((m) => getJSON(`data/comics/${m.id}.json`).then((c) => ({ ...c, artSet: new Set(m.art || []), hasAudio: !!m.audio })).catch(() => null)),
  );
  // 시제 갈래(c)가 먼저, 기초 문법 갈래(b)가 다음
  const rank = (c) => (TRACK_ORDER.indexOf(c.track || 'tense')) * 100 + c.unit;
  content.comics = comics.filter(Boolean).map((c) => ({ ...c, label: `${TRACK_NAME[c.track || 'tense']} ${c.unit}장` })).sort((a, b) => rank(a) - rank(b));
  content.comicById = new Map(content.comics.map((c) => [c.id, c]));

  // 말로 대답하기: 만화가 공개된 장만
  const speak = await Promise.all(
    (idx.speak || []).filter((m) => content.comicById.has(m.id)).map((m) => getJSON(`data/speak/${m.id}.json`).then((d) => ({ ...d, hasAudio: !!m.audio })).catch(() => null)),
  );
  content.speakById = new Map(speak.filter(Boolean).map((d) => [d.id, d]));
}

export const targetTotal = () => content.index?.target || 3000;

export function wordAudio(w) {
  return content.audioChunks.has(w.chunk) ? `audio/w/${w.id}.mp3` : null;
}
export function exampleAudio(w) {
  return content.audioChunks.has(w.chunk) ? `audio/x/${w.id}.mp3` : null;
}
export function sentenceAudio(s) {
  return content.index?.audio?.sentences ? `audio/s/${s.id}.mp3` : null;
}
export function diagAudio(id) {
  return content.index?.audio?.diag ? `audio/d/${id}.mp3` : null;
}

const p2 = (n) => String(n).padStart(2, '0');
// 만화 컷 그림(도착한 것만)과 대사 음성
export function comicArt(c, i) {
  return c.artSet.has(i + 1) ? `img/comic/${c.id}/${p2(i + 1)}.webp` : null;
}
// 말하기 연습의 질문(q)과 모범 대답(a) 음성
export function speakAudio(set, i, kind) {
  return set.hasAudio ? `audio/k/${set.id}-${i + 1}-${kind}.mp3` : null;
}
export function comicAudio(c, pi, li) {
  return c.hasAudio ? `audio/c/${c.id}-${pi + 1}-${li + 1}.mp3` : null;
}

// 예문의 {표시}를 떼거나 빈칸으로 바꾼다
export const plainEx = (ex) => String(ex || '').replace(/[{}]/g, '');
export const exParts = (ex) => {
  const m = String(ex || '').match(/^(.*)\{([^{}]+)\}(.*)$/);
  return m ? { before: m[1], target: m[2], after: m[3] } : { before: String(ex || ''), target: '', after: '' };
};
