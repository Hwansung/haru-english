// 소리 재생(미리 만든 음성 파일 우선, 없으면 기기 내장 음성)과 음성 인식

let current = null;

export function stopAudio() {
  if (current) {
    try { current.pause(); } catch { /* 무시 */ }
    current = null;
  }
  try { window.speechSynthesis?.cancel(); } catch { /* 무시 */ }
}

function playUrl(url, rate) {
  return new Promise((resolve, reject) => {
    const a = new Audio(url);
    a.preload = 'auto';
    a.playbackRate = rate;
    a.preservesPitch = true;
    current = a;
    a.onended = () => resolve(true);
    a.onerror = () => reject(new Error('audio-error'));
    const p = a.play();
    if (p && p.catch) p.catch(reject);
  });
}

function pickVoice() {
  const voices = window.speechSynthesis?.getVoices?.() || [];
  return (
    voices.find((v) => v.lang === 'en-US' && /natural|google|samantha/i.test(v.name)) ||
    voices.find((v) => v.lang === 'en-US') ||
    voices.find((v) => /^en/i.test(v.lang)) ||
    null
  );
}

function speakTTS(text, rate) {
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window) || !text) return resolve(false);
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = rate;
    const v = pickVoice();
    if (v) u.voice = v;
    u.onend = () => resolve(true);
    u.onerror = () => resolve(false);
    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch {
      resolve(false);
    }
  });
}

// url이 있으면 파일을, 실패하거나 없으면 내장 음성을 쓴다
export async function say({ url, text, rate = 1 }) {
  stopAudio();
  if (url) {
    try {
      return await playUrl(url, rate);
    } catch (e) {
      if (e && e.name === 'NotAllowedError') return false;
    }
  }
  return speakTTS(text, rate);
}

// 오늘 쓸 음성을 미리 받아 둔다(인터넷이 끊겨도 재생되게)
export function warm(urls) {
  urls.filter(Boolean).slice(0, 80).forEach((u) => {
    fetch(u).catch(() => {});
  });
}

const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition;
export const canRecognize = () => !!SR();

// 한 번 듣고 받아 적는다. { ok, text, reason } 으로 끝난다.
export function recognizeOnce({ timeout = 10000 } = {}) {
  let stopFn = () => {};
  const promise = new Promise((resolve) => {
    const Ctor = SR();
    if (!Ctor) return resolve({ ok: false, reason: 'unsupported' });
    let done = false;
    let rec;
    const finish = (v) => {
      if (done) return;
      done = true;
      clearTimeout(t);
      try { rec.abort(); } catch { /* 무시 */ }
      resolve(v);
    };
    const t = setTimeout(() => finish({ ok: false, reason: 'timeout' }), timeout);
    try {
      rec = new Ctor();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (e) => {
        const text = e.results?.[0]?.[0]?.transcript || '';
        finish(text ? { ok: true, text } : { ok: false, reason: 'no-speech' });
      };
      rec.onerror = (e) => finish({ ok: false, reason: e.error || 'error' });
      rec.onend = () => finish({ ok: false, reason: 'no-speech' });
      stopFn = () => { try { rec.stop(); } catch { /* 무시 */ } };
      rec.start();
    } catch {
      finish({ ok: false, reason: 'start-failed' });
    }
  });
  promise.stop = () => stopFn();
  return promise;
}

export function recognizeMessage(reason) {
  switch (reason) {
    case 'unsupported': return '이 브라우저는 음성 인식을 지원하지 않습니다.';
    case 'not-allowed':
    case 'service-not-allowed': return '마이크 사용이 허용되지 않았습니다. 주소창의 자물쇠에서 마이크를 허용하세요.';
    case 'network': return '인터넷 연결이 필요합니다.';
    case 'no-speech':
    case 'timeout': return '소리가 들리지 않았습니다. 다시 눌러 말해 보세요.';
    default: return '받아 적지 못했습니다. 다시 눌러 말해 보세요.';
  }
}
