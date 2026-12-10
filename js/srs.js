// 간격 반복(FSRS). 맞히면 다음 등장이 멀어지고, 틀리면 곧 다시 나온다.
import { fsrs, generatorParameters, createEmptyCard, Rating, State } from '../vendor/ts-fsrs.js';

const scheduler = fsrs(
  generatorParameters({
    request_retention: 0.9,
    enable_fuzz: true,
    enable_short_term: true,
  }),
);

export { Rating, State };

const pack = (c) => ({
  d: +new Date(c.due),
  s: c.stability,
  f: c.difficulty,
  e: c.elapsed_days,
  sd: c.scheduled_days,
  ls: c.learning_steps,
  r: c.reps,
  l: c.lapses,
  st: c.state,
  lr: c.last_review ? +new Date(c.last_review) : null,
});

const unpack = (p) => ({
  due: new Date(p.d),
  stability: p.s,
  difficulty: p.f,
  elapsed_days: p.e,
  scheduled_days: p.sd,
  learning_steps: p.ls || 0,
  reps: p.r,
  lapses: p.l,
  state: p.st,
  last_review: p.lr ? new Date(p.lr) : undefined,
});

export function newCard(now = Date.now()) {
  return pack(createEmptyCard(new Date(now)));
}

export function gradeCard(packed, correct, now = Date.now()) {
  const { card } = scheduler.next(unpack(packed), new Date(now), correct ? Rating.Good : Rating.Again);
  return pack(card);
}

// 충분히 익힌 카드: 복습 단계이고 기억 안정도가 3주 이상
export const isMature = (p) => p && p.st === State.Review && p.s >= 21;
