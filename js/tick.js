// 캐릭터 그림(준, 틱). 설정표에서 오려 낸 투명 배경 그림을 쓴다.
import { raw } from './util.js';

const ALT = { tick: '조수 틱', jun: '준' };

// name 예: 'tick-wave', 'jun-face-happy'
export function char(name, size = 72, cls = '') {
  const who = name.split('-')[0];
  return raw(`<img class="char ${cls}" src="img/char/${name}.webp" alt="${ALT[who] || ''}" style="height:${size}px" decoding="async">`);
}

export const tickSVG = (size = 72) => char('tick-front', size);
