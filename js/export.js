// 주간 기록(교정용 요약)을 만든다. 전체 백업과 달리 대화창에 붙여 넣을 수 있을 만큼 작다.
import { state, settings } from './store.js';
import { content } from './content.js';
import { stats, attendance } from './logic.js';
import { dayKey, addDays } from './util.js';

export function weeklyReport(days = 14) {
  const today = dayKey();
  const from = addDays(today, -(days - 1));
  const fromTs = Date.now() - days * 86400e3;
  const st = stats();
  const att = attendance();

  const dayRows = {};
  for (const [k, d] of Object.entries(state.days)) {
    if (k < from) continue;
    dayRows[k] = { pieces: Object.keys(d.p || {}).join(''), new: (d.nw || []).length, answers: d.an || 0, correct: d.ok || 0, reviews: d.rv || 0 };
  }

  // 틀린 단어: 최근 기간에 틀린 횟수가 많은 순
  const miss = new Map();
  let answers = 0;
  let correct = 0;
  for (const [ts, id, type, ok] of state.log) {
    if (ts < fromTs) continue;
    answers++;
    if (ok) { correct++; continue; }
    const m = miss.get(id) || { n: 0, types: new Set() };
    m.n++;
    m.types.add(type);
    miss.set(id, m);
  }
  const wrongWords = [...miss.entries()]
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, 60)
    .map(([id, m]) => {
      const w = content.byId.get(id);
      return { w: w ? w.w : id, ko: w ? w.ko : '', n: m.n, types: [...m.types].join('') };
    });

  const sentences = state.sent.done
    .filter((id) => (state.sent.att[id]?.at || 0) >= fromTs)
    .map((id) => {
      const a = state.sent.att[id] || {};
      return { id, dict: a.dict, shadow: a.shadow };
    });

  const speak = state.speak
    .filter((x) => x.ts >= fromTs)
    .map((x) => ({ date: dayKey(new Date(x.ts)), kind: x.kind, id: x.id, q: x.q, text: x.text, ratio: x.ratio, ok: x.ok }));

  const diag = state.diag[state.diag.length - 1] || null;

  return {
    app: 'haru-english',
    kind: 'weekly',
    v: 1,
    at: new Date().toISOString(),
    range: [from, today],
    content: content.index?.version || '',
    settings: settings(),
    attendance: { total: att.total, thisWeek: att.weekCount, streak: att.streak },
    words: {
      total: st.total, known: st.known, mature: st.mature, learning: st.learning, queued: st.queued,
      unseen: st.unseen, dueReview: st.dueReview, answers, correct,
    },
    days: dayRows,
    wrongWords,
    sentences,
    sentenceProgress: `${state.sent.done.length}/${content.sentences.length}`,
    speak,
    grammar: { done: Object.keys(state.gram.done), quiz: state.gram.quiz, speak: state.gram.speak },
    quiz: state.quiz.filter((q) => q.at >= fromTs).map((q) => ({ week: q.week, score: q.score, total: q.total, parts: q.parts, wrong: q.wrong })),
    listen: Object.entries(state.listen.rec).filter(([, r]) => (r.at || 0) >= fromTs).map(([id, r]) => ({ id, title: r.title, steps: r.p.filter(Boolean).length, notes: r.notes })),
    diag,
    diagHistory: state.diag.map((d) => ({ date: d.date, form: d.form, vocab: d.vocab?.est, grammar: d.grammar?.score, dict: d.dict?.avg, speak: d.speak?.avgWords })),
  };
}
