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
  audioChunks: new Set(),
};

async function getJSON(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  return res.json();
}

export async function loadContent() {
  const idx = await getJSON('data/index.json');
  content.index = idx;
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

  content.diag = await getJSON('data/diagnostic.json').catch(() => null);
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

// 예문의 {표시}를 떼거나 빈칸으로 바꾼다
export const plainEx = (ex) => String(ex || '').replace(/[{}]/g, '');
export const exParts = (ex) => {
  const m = String(ex || '').match(/^(.*)\{([^{}]+)\}(.*)$/);
  return m ? { before: m[1], target: m[2], after: m[3] } : { before: String(ex || ''), target: '', after: '' };
};
