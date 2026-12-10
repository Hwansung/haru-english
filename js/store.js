// 학습 기록 저장소. 기기 안(IndexedDB)에만 저장한다.

const DB_NAME = 'haru-english';
const STORE = 'kv';
const KEYS = ['meta', 'cards', 'log', 'days', 'sent', 'diag', 'speak', 'gram', 'quiz', 'listen'];

const defaults = () => ({
  meta: {
    v: 1,
    createdAt: Date.now(),
    settings: { newPerDay: 12, reviewCap: 150, checkCap: 15, slow: false },
    diagDraft: null,
    diagSkipped: false,
  },
  cards: {},   // 단어 id → { k: 'learn' | 'known' | 'check', c?: 복습 카드, t: 날짜, due?: 날짜 }
  log: [],     // [시각, 단어 id, 문제 종류, 정답 여부, 걸린 ms]
  days: {},    // 날짜 → { p: {s, w, g}, nw: [새 단어 id], rv, ok, ck }
  sent: { done: [], att: {} },
  diag: [],
  speak: [],
  gram: { done: {}, quiz: {}, speak: {} },
  quiz: [],    // 주간 퀴즈 결과 (주에 하나)
  listen: { mine: [], rec: {} },   // 유튜브 듣기: 내가 추가한 영상, 영상별 단계와 메모
   // 문법 만화: 읽은 장과 확인 문제 점수
});

export const state = defaults();

let dbPromise = null;
let useLocal = false;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function idbGetAll() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const out = {};
    const tx = db.transaction(STORE, 'readonly');
    const store = tx.objectStore(STORE);
    KEYS.forEach((k) => {
      const r = store.get(k);
      r.onsuccess = () => { out[k] = r.result; };
    });
    tx.oncomplete = () => resolve(out);
    tx.onerror = () => reject(tx.error);
  });
}

async function idbPut(entries) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    entries.forEach(([k, v]) => store.put(v, k));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function mergeDefaults(loaded) {
  const base = defaults();
  for (const k of KEYS) {
    if (loaded[k] != null) base[k] = loaded[k];
  }
  base.meta.settings = { ...defaults().meta.settings, ...(base.meta.settings || {}) };
  if (!base.sent.done) base.sent.done = [];
  if (!base.sent.att) base.sent.att = {};
  if (!base.gram.done) base.gram.done = {};
  if (!base.gram.quiz) base.gram.quiz = {};
  if (!base.gram.speak) base.gram.speak = {};
  if (!Array.isArray(base.quiz)) base.quiz = [];
  if (!Array.isArray(base.listen.mine)) base.listen.mine = [];
  if (!base.listen.rec) base.listen.rec = {};
  return base;
}

export async function load() {
  let loaded = {};
  try {
    loaded = await idbGetAll();
  } catch {
    useLocal = true;
    for (const k of KEYS) {
      try {
        const s = localStorage.getItem(`haru:${k}`);
        if (s) loaded[k] = JSON.parse(s);
      } catch { /* 읽지 못한 항목은 기본값 */ }
    }
  }
  Object.assign(state, mergeDefaults(loaded));
  // 브라우저가 저장 공간을 임의로 비우지 않도록 요청
  try { navigator.storage?.persist?.(); } catch { /* 무시 */ }
}

const dirty = new Set();
let timer = null;

export function save(...keys) {
  keys.forEach((k) => dirty.add(k));
  clearTimeout(timer);
  timer = setTimeout(flush, 250);
}

export async function flush() {
  clearTimeout(timer);
  if (!dirty.size) return;
  const keys = [...dirty];
  dirty.clear();
  try {
    if (useLocal) {
      keys.forEach((k) => localStorage.setItem(`haru:${k}`, JSON.stringify(state[k])));
    } else {
      await idbPut(keys.map((k) => [k, state[k]]));
    }
  } catch (e) {
    keys.forEach((k) => dirty.add(k));
    console.warn('저장 실패', e);
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flush();
});
window.addEventListener('pagehide', () => { flush(); });

export function exportAll() {
  const out = { app: 'haru-english', kind: 'backup', v: 1, at: new Date().toISOString() };
  KEYS.forEach((k) => { out[k] = state[k]; });
  return out;
}

export async function importAll(obj) {
  if (!obj || obj.app !== 'haru-english' || obj.kind !== 'backup') {
    throw new Error('하루영어 백업 파일이 아닙니다.');
  }
  if (typeof obj.cards !== 'object' || typeof obj.days !== 'object') {
    throw new Error('백업 파일의 내용이 손상되었습니다.');
  }
  Object.assign(state, mergeDefaults(obj));
  KEYS.forEach((k) => dirty.add(k));
  await flush();
}

export function settings() {
  return state.meta.settings;
}
