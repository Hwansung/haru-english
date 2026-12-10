// 단어 학습 흐름과 출석 계산
import { state, save, settings } from './store.js';
import { content, exParts } from './content.js';
import { newCard, gradeCard, isMature, State } from './srs.js';
import { dayKey, addDays, weekStart, shuffle } from './util.js';

const GRID_SIZE = 12;
const CHECK_ONE_IN = 6;      // 안다고 한 단어 여섯 중 하나는 나중에 확인 문제로 다시 묻는다
const EARLY_MS = 20 * 60e3;  // 마무리할 때 이만큼 일찍 당겨서 다시 묻는다

export function dayRec(key = dayKey()) {
  if (!state.days[key]) state.days[key] = { p: {}, nw: [], rv: 0, ok: 0, ck: 0, an: 0 };
  const d = state.days[key];
  d.p ||= {};
  d.nw ||= [];
  d.rv ||= 0; d.ok ||= 0; d.ck ||= 0; d.an ||= 0;
  return d;
}

// 오늘의 경계(다음 새벽 4시)까지 돌아오는 복습은 오늘 분량으로 본다
function dayEndTs() {
  const d = new Date();
  const end = new Date(d);
  end.setHours(4, 0, 0, 0);
  if (d.getHours() >= 4) end.setDate(end.getDate() + 1);
  return end.getTime();
}

function learnCards() {
  const out = [];
  for (const [id, rec] of Object.entries(state.cards)) {
    if (rec.k === 'learn' && rec.c && content.byId.has(id)) out.push([id, rec]);
  }
  return out;
}

export function stats() {
  const now = Date.now();
  const end = dayEndTs();
  const today = dayKey();
  let known = 0, learning = 0, mature = 0, queued = 0, dueReview = 0, dueStep = 0, dueCheck = 0, fresh = 0;
  for (const [id, rec] of Object.entries(state.cards)) {
    if (!content.byId.has(id)) continue;
    if (rec.k === 'known') known++;
    else if (rec.k === 'check') {
      known++;
      if (rec.due <= today) dueCheck++;
    } else if (rec.k === 'q') queued++;
    else if (rec.k === 'learn') {
      if (isMature(rec.c)) mature++; else learning++;
      if (rec.c.st === State.Review && rec.c.d <= end) dueReview++;
      else if ((rec.c.st === State.Learning || rec.c.st === State.Relearning) && rec.c.d <= now + EARLY_MS) dueStep++;
      else if (rec.c.st === State.New) fresh++;
    }
  }
  const total = content.words.length;
  const d = dayRec();
  const s = settings();
  const reviewLeft = Math.max(0, Math.min(dueReview, s.reviewCap - d.rv));
  return {
    total, known, learning, mature, queued,
    have: known + mature,
    unseen: Math.max(0, total - known - learning - mature - queued),
    dueReview, dueStep, dueCheck, fresh, reviewLeft,
    backlog: dueReview > s.reviewCap,
    newToday: d.nw.length,
    newLeft: newQuota(dueReview),
  };
}

function countDueReview() {
  const end = dayEndTs();
  let n = 0;
  for (const [, rec] of learnCards()) if (rec.c.st === State.Review && rec.c.d <= end) n++;
  return n;
}

// 오늘 더 들일 수 있는 새 단어 수. 복습이 상한보다 많이 밀렸으면 새 단어를 쉬어 간다.
export function newQuota(dueReview = countDueReview()) {
  const s = settings();
  if (dueReview > s.reviewCap) return 0;
  return Math.max(0, s.newPerDay - dayRec().nw.length);
}

function nextCandidates(kind, n) {
  const list = kind === 'trip' ? content.trip : content.ngsl;
  const out = [];
  for (const w of list) {
    if (!state.cards[w.id]) {
      out.push(w);
      if (out.length >= n) break;
    }
  }
  return out;
}

// 새 단어 찾기 화면에 올릴 묶음. 하루 새 단어의 약 30%는 출장·회의 단어에서 가져온다.
export function gridBatch() {
  const s = settings();
  const d = dayRec();
  const tripTarget = Math.round(s.newPerDay * 0.3);
  const tripToday = d.nw.filter((id) => id[0] === 't').length;
  const ngslToday = d.nw.length - tripToday;
  let kind = ngslToday < s.newPerDay - tripTarget ? 'ngsl' : 'trip';
  let list = nextCandidates(kind, GRID_SIZE);
  if (!list.length) {
    kind = kind === 'ngsl' ? 'trip' : 'ngsl';
    list = nextCandidates(kind, GRID_SIZE);
  }
  return { kind, list };
}

function markNew(id) {
  state.cards[id] = { k: 'learn', c: newCard(), t: dayKey() };
  dayRec().nw.push(id);
}

// 찾기 화면의 결과를 반영한다. 고르지 않은 단어는 아는 단어, 고른 단어는 오늘의 새 단어가 된다.
export function applyGrid(list, unknownIds) {
  const today = dayKey();
  const unknown = new Set(unknownIds);
  for (const w of list) {
    if (unknown.has(w.id)) continue;
    if (Math.floor(Math.random() * CHECK_ONE_IN) === 0) {
      state.cards[w.id] = { k: 'check', t: today, due: addDays(today, 3 + Math.floor(Math.random() * 7)) };
    } else {
      state.cards[w.id] = { k: 'known', t: today };
    }
  }
  let left = newQuota();
  const intro = [];
  for (const w of list) {
    if (!unknown.has(w.id)) continue;
    if (left > 0) {
      markNew(w.id);
      intro.push(w.id);
      left--;
    } else {
      state.cards[w.id] = { k: 'q', t: today };   // 오늘 분량이 찼으면 다음 날로 넘긴다
    }
  }
  save('cards', 'days');
  return intro;
}

// 전날 넘겨 둔 단어를 오늘의 새 단어로 꺼낸다
export function takeQueued() {
  let left = newQuota();
  const out = [];
  if (left <= 0) return out;
  for (const [id, rec] of Object.entries(state.cards)) {
    if (left <= 0) break;
    if (rec.k === 'q' && content.byId.has(id)) {
      markNew(id);
      out.push(id);
      left--;
    }
  }
  if (out.length) save('cards', 'days');
  return out;
}

function choose(list, lastId) {
  if (!list.length) return null;
  const other = list.filter(([id]) => id !== lastId);
  const from = other.length ? other : list;
  return from[0][0];
}

// 다음에 할 일 하나를 고른다. mode: 'all' | 'review' | 'new'
export function nextItem(mode = 'all', lastId = null) {
  const now = Date.now();
  const end = dayEndTs();
  const today = dayKey();
  const s = settings();
  const d = dayRec();
  const L = learnCards();
  const byDue = (a, b) => a[1].c.d - b[1].c.d;
  const isStep = ([, r]) => r.c.st === State.Learning || r.c.st === State.Relearning;

  let id = choose(L.filter((x) => isStep(x) && x[1].c.d <= now).sort(byDue), lastId);
  if (id) return { kind: 'quiz', id };

  if (mode !== 'new') {
    if (d.rv < s.reviewCap) {
      id = choose(L.filter(([, r]) => r.c.st === State.Review && r.c.d <= end).sort(byDue), lastId);
      if (id) return { kind: 'quiz', id };
    }
    if (d.ck < s.checkCap) {
      for (const [cid, rec] of Object.entries(state.cards)) {
        if (rec.k === 'check' && rec.due <= today && content.byId.has(cid)) return { kind: 'quiz', id: cid, check: true };
      }
    }
  }

  if (mode !== 'review') {
    if (newQuota() > 0) {
      const queued = takeQueued();
      if (queued.length) return { kind: 'intro', ids: queued };
      const batch = gridBatch();
      if (batch.list.length) return { kind: 'grid', group: batch.kind, list: batch.list };
    }
    id = choose(L.filter(([, r]) => r.c.st === State.New), lastId);
    if (id) return { kind: 'quiz', id };
  }

  id = choose(L.filter((x) => isStep(x) && x[1].c.d <= now + EARLY_MS).sort(byDue), lastId);
  if (id) return { kind: 'quiz', id };
  return { kind: 'done' };
}

// 답을 반영한다
export function answer(id, correct, type, ms) {
  const rec = state.cards[id];
  if (!rec) return;
  const d = dayRec();
  if (rec.k === 'check') {
    d.ck++;
    if (correct) {
      rec.k = 'known';
      delete rec.due;
    } else {
      rec.k = 'learn';
      rec.c = newCard();
      rec.t = dayKey();
      delete rec.due;
    }
  } else if (rec.k === 'learn') {
    if (rec.c.st === State.Review) d.rv++;
    rec.c = gradeCard(rec.c, correct);
  }
  d.an++;
  if (correct) d.ok++;
  if (d.an >= 10) d.p.w = 1;
  state.log.push([Date.now(), id, type, correct ? 1 : 0, Math.min(Math.round(ms), 60000)]);
  if (state.log.length > 6000) state.log.splice(0, state.log.length - 5000);
  save('cards', 'days', 'log');
}

export function finishWords() {
  const d = dayRec();
  if (d.an > 0) {
    d.p.w = 1;
    save('days');
  }
}

const glosses = (ko) => String(ko).split(/[,(]/).map((s) => s.trim()).filter(Boolean);

function distractors(w, n, useWord) {
  const mine = new Set(glosses(w.ko));
  const ok = (o) =>
    o.id !== w.id && o.w !== w.w && o.ko !== w.ko && !glosses(o.ko).some((g) => mine.has(g));
  const near = (o) => (w.r && o.r ? Math.abs(o.r - w.r) <= 600 : true);
  const tiers = [
    content.words.filter((o) => ok(o) && o.pos === w.pos && near(o)),
    content.words.filter((o) => ok(o) && o.pos === w.pos),
    content.words.filter(ok),
  ];
  const out = [];
  const used = new Set();
  for (const tier of tiers) {
    for (const o of shuffle(tier)) {
      const key = useWord ? o.w : o.ko;
      if (used.has(key)) continue;
      used.add(key);
      out.push(o);
      if (out.length >= n) return out;
    }
  }
  return out;
}

// 문제 하나를 만든다. m: 단어 보고 뜻, l: 소리 듣고 뜻, c: 예문 빈칸에 들어갈 단어
export function buildQuiz(id, forceType) {
  const w = content.byId.get(id);
  const rec = state.cards[id];
  let type = 'm';
  if (rec && rec.k === 'learn' && rec.c.st === State.Review) {
    const r = Math.random();
    type = r < 0.4 ? 'm' : r < 0.7 ? 'l' : 'c';
  }
  if (forceType) type = forceType;
  const parts = exParts(w.ex);
  if (type === 'c' && !parts.target) type = 'm';
  const useWord = type === 'c';
  const others = distractors(w, 3, useWord);
  const choices = shuffle([w, ...others]).map((o) => ({ id: o.id, label: useWord ? o.w : o.ko }));
  return { type, w, parts, choices, answer: choices.findIndex((c) => c.id === w.id) };
}

// ---- 출석 ----
export function attended(key) {
  const d = state.days[key];
  return !!(d && d.p && (d.p.s || d.p.w || d.p.g || d.p.q));
}

export function markPiece(piece) {
  const d = dayRec();
  const first = !attended(dayKey());
  d.p[piece] = 1;
  save('days');
  return first;
}

export function attendance() {
  const today = dayKey();
  const keys = Object.keys(state.days).filter(attended).sort();
  const total = keys.length;
  const ws = weekStart(today);
  let rests = 0;
  const week = Array.from({ length: 7 }, (_, i) => {
    const key = addDays(ws, i);
    const on = attended(key);
    let mark = on ? 'on' : 'empty';
    if (!on && key < today && total && key >= keys[0]) {
      rests++;
      if (rests <= 2) mark = 'rest';   // 주 2일까지는 쉬어도 이어진 것으로 본다
    }
    return { key, mark, today: key === today };
  });
  const weekCount = week.filter((x) => x.mark === 'on').length;

  let streak = 0;
  if (total) {
    const first = keys[0];
    const miss = {};
    let k = attended(today) ? today : addDays(today, -1);
    while (k >= first) {
      if (attended(k)) streak++;
      else {
        const w = weekStart(k);
        miss[w] = (miss[w] || 0) + 1;
        if (miss[w] > 2) break;
      }
      k = addDays(k, -1);
    }
  }
  return { total, week, weekCount, streak };
}

// ---- 문법 만화 진도 ----
export function grammarStatus() {
  const next = content.comics.find((c) => !state.gram.done[c.id]) || null;
  // 만화는 읽었지만 아직 말로 대답해 보지 않은 장
  const nextSpeak = content.comics.find((c) => state.gram.done[c.id] && content.speakById.has(c.id) && !state.gram.speak[c.id]) || null;
  return { next, nextSpeak, doneToday: !!dayRec().p.g, doneCount: Object.keys(state.gram.done).length, total: content.comics.length };
}

// ---- 오늘의 문장 진도 ----
export function sentenceStatus() {
  const done = new Set(state.sent.done);
  const next = content.sentences.find((s) => !done.has(s.id)) || null;
  const doneToday = !!dayRec().p.s;
  return { next, doneToday, doneCount: state.sent.done.length, total: content.sentences.length };
}
