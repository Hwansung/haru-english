// 기록: 출석과 단어 통계, 진단 결과, 설정, 주간 기록 내보내기, 백업과 복원
import { html, render, on, toast, copyText, downloadText, dayKey, addDays, diffDays } from '../util.js';
import { thisWeekQuiz } from './quiz.js';
import { state, save, settings, exportAll, importAll, flush } from '../store.js';
import { content, artOf } from '../content.js';
import { stats, attendance } from '../logic.js';
import { weeklyReport } from '../export.js';
import { weekRow } from './home.js';
import { resultCard } from './diag.js';
import { nav } from '../nav.js';

// 값이 여러 번 쌓인 것을 막대로 나란히 보여 준다. rows: [{ label, value, text }]
function bars(title, rows, max, unit = '') {
  if (!rows.length) return '';
  const top = Math.max(max || 0, ...rows.map((r) => r.value), 1);
  const first = rows[0].value;
  const last = rows[rows.length - 1].value;
  const diff = Math.round((last - first) * 10) / 10;
  return html`
    <div class="grow">
      <p class="grow__title">${title}${rows.length > 1 ? html` <small class="${diff > 0 ? 'is-up' : ''}">${diff > 0 ? '+' : ''}${diff}${unit}</small>` : ''}</p>
      <div class="grow__bars">
        ${rows.slice(-8).map((r) => html`
          <div class="grow__col">
            <span class="grow__val">${r.text ?? r.value}</span>
            <span class="grow__bar"><i style="height:${Math.max(4, (r.value / top) * 100)}%"></i></span>
            <span class="grow__lab">${r.label}</span>
          </div>`)}
      </div>
    </div>`;
}
// 배지: 조건을 채우면 색이 들어온다
function badges(att, st, dl) {
  if (!content.art.badge.size) return '';
  const n = content.comics.length;
  const read = content.comics.filter((c) => state.gram.done[c.id]).length;
  const grew = dl.length > 1 && ((dl[dl.length - 1].vocab?.est || 0) > (dl[0].vocab?.est || 0) || (dl[dl.length - 1].grammar?.score || 0) > (dl[0].grammar?.score || 0));
  const list = [
    ['d7', '출석 7일', att.total >= 7, `${Math.min(att.total, 7)}/7일`],
    ['d30', '출석 30일', att.total >= 30, `${Math.min(att.total, 30)}/30일`],
    ['d100', '출석 100일', att.total >= 100, `${Math.min(att.total, 100)}/100일`],
    ...[500, 1000, 2000, 3000].map((k) => [`w${k}`, `단어 ${k.toLocaleString()}개`, st.have >= k, `${Math.min(st.have, k).toLocaleString()}/${k.toLocaleString()}`]),
    ['gram', '문법 만화 완주', n > 0 && read >= n, `${read}/${n}장`],
    ['diag', '첫 진단', dl.length > 0, dl.length ? '완료' : '아직'],
    ['grow', '진단 점수 향상', grew, grew ? '완료' : dl.length > 1 ? '다음 진단에서' : '두 번째 진단에서'],
  ].filter((b) => artOf('badge', b[0]));
  const got = list.filter((b) => b[2]).length;
  return html`
    <section class="card">
      <div class="card__top">
        <h2>배지</h2>
        <p class="count"><b>${got}</b> / ${list.length}</p>
      </div>
      <ul class="badges">
        ${list.map(([id, name, on, prog]) => html`
          <li class="${on ? 'is-on' : ''}">
            <img src="${artOf('badge', id)}" alt="" loading="lazy" decoding="async">
            <b>${name}</b>
            <span>${on ? '받음' : prog}</span>
          </li>`)}
      </ul>
      <p class="fine">경쟁이나 벌점은 없습니다. 쌓인 만큼 색이 들어옵니다.</p>
    </section>`;
}

const md = (key) => `${Number(key.slice(5, 7))}/${Number(key.slice(8, 10))}`;

export function meView(root) {
  const dl = state.diag;
  const wq = thisWeekQuiz();
  const nextDiag = dl.length ? addDays(dl[dl.length - 1].date, 28) : '';
  const untilDiag = nextDiag ? diffDays(dayKey(), nextDiag) : 0;
  const st = stats();
  const att = attendance();
  const s = settings();
  const diag = state.diag[state.diag.length - 1];
  const idx = content.index || {};

  render(root, html`
    <header class="page-head">
      <h1>기록</h1>
      <p>학습 기록은 이 폰 안에만 저장됩니다. 주 1회 기록을 내보내 교정을 받고, 그 파일을 백업으로 삼으세요.</p>
    </header>

    <div class="cols">
      <div class="side">
        <section class="card">
          <div class="card__top">
            <h2>출석</h2>
            <p class="count"><b>${att.total}</b>일</p>
          </div>
          ${weekRow(att)}
          <p class="fine">이번 주 ${att.weekCount} / 5일${att.streak > 1 ? ` · ${att.streak}일째 이어 가는 중` : ''} · 주 2일은 쉬어도 이어집니다.</p>
        </section>

        ${badges(att, st, dl)}

        <section class="card">
          <h2>단어</h2>
          <dl class="facts">
            <div><dt>아는 단어</dt><dd>${st.have.toLocaleString()}</dd></div>
            <div><dt>익히는 중</dt><dd>${st.learning}</dd></div>
            <div><dt>남은 단어</dt><dd>${(st.unseen + st.queued).toLocaleString()}</dd></div>
          </dl>
          <p class="fine">아는 단어는 처음부터 알던 단어와 3주 이상 기억이 유지된 단어를 합친 수입니다. 목표는 ${st.total.toLocaleString()}개입니다.</p>
        </section>

        <section class="card">
          <div class="card__top">
            <h2>주간 퀴즈</h2>
            ${wq ? html`<p class="count"><b>${wq.score}</b> / ${wq.total}</p>` : ''}
          </div>
          ${state.quiz.length ? bars('주마다 맞힌 문제 수', state.quiz.map((q) => ({ label: md(q.week), value: q.score })), 20, '문제') : html`<p class="note">아직 푼 퀴즈가 없습니다. 주말에 한 번, 스무 문제로 한 주를 점검합니다.</p>`}
          <a class="btn ${wq ? 'btn--ghost' : ''}" href="#/quiz">${wq ? '이번 주 퀴즈 다시 풀기' : '이번 주 퀴즈 풀기'}</a>
        </section>

        ${dl.length ? html`
        <section class="card">
          <h2>성장 그래프</h2>
          ${dl.length < 2 ? html`<p class="note">진단을 두 번 이상 하면 변화가 보입니다. 다음 진단은 ${untilDiag > 0 ? `${untilDiag}일 뒤(${md(nextDiag)})를 권합니다` : '지금 해도 좋습니다'}.</p>` : html`<p class="fine">진단할 때마다 한 칸씩 쌓입니다. ${untilDiag > 0 ? `다음 진단은 ${untilDiag}일 뒤를 권합니다.` : '다시 진단할 때가 됐습니다.'}</p>`}
          ${bars('아는 단어 추정', dl.map((d) => ({ label: md(d.date), value: d.vocab?.est || 0, text: (d.vocab?.est || 0).toLocaleString() })), dl[0].vocab?.of, '개')}
          ${bars('문법 고르기', dl.map((d) => ({ label: md(d.date), value: d.grammar?.score || 0 })), dl[0].grammar?.total, '문제')}
          ${bars('받아쓰기 일치', dl.map((d) => ({ label: md(d.date), value: d.dict?.avg || 0, text: `${d.dict?.avg || 0}%` })), 100, '%')}
          ${bars('대답 길이(평균 단어 수)', dl.map((d) => ({ label: md(d.date), value: d.speak?.avgWords || 0 })), 12, '단어')}
        </section>` : ''}

        <section class="card">
          <h2>진단</h2>
          ${diag ? html`
            <p class="fine">${diag.date}에 잰 결과${state.diag.length > 1 ? ` · 지금까지 ${state.diag.length}번` : ''}</p>
            ${resultCard(diag, content.diag)}
            <a class="btn btn--ghost" href="#/diag">다시 진단하기</a>` : html`
            <p class="note">아직 진단을 하지 않았습니다. 약 20분이 걸립니다.</p>
            <a class="btn" href="#/diag">${state.meta.diagDraft ? '이어서 하기' : '진단 시작'}</a>`}
        </section>
      </div>

      <div class="side">
        <section class="card">
          <h2>하루 새 단어</h2>
          <div class="seg" role="group" aria-label="하루 새 단어 수">
            ${[8, 10, 12, 15, 20].map((n) => html`<button data-new="${n}" aria-pressed="${s.newPerDay === n ? 'true' : 'false'}">${n}개</button>`)}
          </div>
          <p class="fine">복습은 새 단어의 열 배쯤 쌓입니다. 12개면 하루 약 12분, 20개면 약 20분이 듭니다.</p>
        </section>

        <section class="card">
          <h2>주간 기록 보내기</h2>
          <p>최근 2주의 출석, 틀린 단어, 따라 말하기, 말하기 대답, 주간 퀴즈, 듣기 메모를 묶습니다. 복사해서 Claude 대화창에 붙여 넣으면 틀린 패턴을 분석해 다음 주 자료에 반영합니다.</p>
          <div class="row">
            <button class="btn" data-act="copy-weekly">주간 기록 복사</button>
            <button class="btn btn--ghost" data-act="save-weekly">파일로 저장</button>
          </div>
        </section>

        <section class="card">
          <h2>백업과 복원</h2>
          <p>브라우저의 사이트 데이터를 지우면 기록이 사라집니다. 가끔 전체 백업을 저장해 두세요.</p>
          <div class="row">
            <button class="btn btn--ghost" data-act="backup">전체 백업 저장</button>
            <label class="btn btn--ghost filebtn">백업에서 복원<input type="file" accept="application/json,.json" data-act="restore"></label>
          </div>
        </section>

        <section class="card">
          <h2>알림 받기</h2>
          <p>앱이 직접 알림을 보내는 기능은 아직 없습니다. 폰의 리마인더나 시계 앱에 반복 알림을 만들고, 메모에 이 앱의 주소를 넣어 두면 눌러서 바로 들어올 수 있습니다.</p>
          <button class="btn btn--ghost" data-act="copy-url">앱 주소 복사</button>
        </section>

        <section class="card">
          <h2>자료 출처</h2>
          <p class="fine">일반 단어 목록은 <a href="https://www.newgeneralservicelist.com" target="_blank" rel="noopener">New General Service List</a> 1.2 (Browne, C., Culligan, B., Phillips, J.)를 바탕으로 하며 <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a> 조건으로 이용합니다. 한국어 뜻과 예문, 출장·회의 단어, 문장과 진단 문항은 이 앱을 위해 새로 썼습니다. 음성은 Kokoro-82M으로 미리 만들었습니다.</p>
          <p class="fine">자료 판 ${idx.version || '-'} · 단어 ${content.words.length.toLocaleString()}개 · 문장 ${content.sentences.length}편</p>
        </section>
      </div>
    </div>
  `);

  on(root, 'click', '[data-new]', (e, t) => {
    s.newPerDay = Number(t.dataset.new);
    save('meta');
    nav.refresh();
    toast(`하루 새 단어를 ${s.newPerDay}개로 바꿨습니다.`);
  });

  on(root, 'click', '[data-act="copy-weekly"]', async () => {
    const ok = await copyText(JSON.stringify(weeklyReport()));
    toast(ok ? '주간 기록을 복사했습니다. 대화창에 붙여 넣으세요.' : '복사하지 못했습니다. 파일로 저장해 주세요.');
  });
  on(root, 'click', '[data-act="save-weekly"]', () => {
    downloadText(`haru-weekly-${dayKey()}.json`, JSON.stringify(weeklyReport(), null, 1));
    toast('주간 기록 파일을 저장했습니다.');
  });
  on(root, 'click', '[data-act="backup"]', async () => {
    await flush();
    downloadText(`haru-backup-${dayKey()}.json`, JSON.stringify(exportAll()));
    toast('전체 백업 파일을 저장했습니다.');
  });
  on(root, 'change', '[data-act="restore"]', async (e, t) => {
    const file = t.files && t.files[0];
    if (!file) return;
    if (!window.confirm('지금 이 폰의 기록을 백업 파일의 내용으로 바꿉니다. 계속할까요?')) {
      t.value = '';
      return;
    }
    try {
      await importAll(JSON.parse(await file.text()));
      toast('백업에서 복원했습니다.');
      nav.refresh();
    } catch (err) {
      toast(err.message || '복원하지 못했습니다. 파일을 확인해 주세요.', 3500);
    }
  });
  on(root, 'click', '[data-act="copy-url"]', async () => {
    const ok = await copyText(location.origin + location.pathname);
    toast(ok ? '앱 주소를 복사했습니다.' : '복사하지 못했습니다.');
  });
}
