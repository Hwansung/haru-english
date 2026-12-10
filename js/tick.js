// 조수 틱: 시계 모양 로봇. 바늘은 실제 현재 시각을 가리킨다.
// 외부에 의뢰한 그림이 도착하기 전까지 쓰는 임시 그림이다.
import { raw } from './util.js';

export function tickSVG(size = 72) {
  const now = new Date();
  const hourAngle = ((now.getHours() % 12) + now.getMinutes() / 60) * 30;
  const minAngle = now.getMinutes() * 6;
  return raw(`
<svg class="tick" width="${size}" height="${Math.round(size * 1.12)}" viewBox="0 0 100 112" role="img" aria-label="조수 틱">
  <line x1="50" y1="6" x2="50" y2="18" stroke="#16233B" stroke-width="4" stroke-linecap="round"/>
  <circle cx="50" cy="6" r="5" fill="#E5473B" stroke="#16233B" stroke-width="3"/>
  <rect x="30" y="94" width="14" height="12" rx="5" fill="#16233B"/>
  <rect x="56" y="94" width="14" height="12" rx="5" fill="#16233B"/>
  <circle cx="50" cy="58" r="40" fill="#FFC629" stroke="#16233B" stroke-width="4"/>
  <circle cx="50" cy="58" r="30" fill="#FFFFFF" stroke="#16233B" stroke-width="3"/>
  <g stroke="#16233B" stroke-width="3" stroke-linecap="round">
    <line x1="50" y1="31" x2="50" y2="35"/><line x1="50" y1="81" x2="50" y2="85"/>
    <line x1="23" y1="58" x2="27" y2="58"/><line x1="73" y1="58" x2="77" y2="58"/>
  </g>
  <circle cx="40" cy="50" r="3.6" fill="#16233B"/>
  <circle cx="60" cy="50" r="3.6" fill="#16233B"/>
  <path d="M41 70 Q50 77 59 70" fill="none" stroke="#16233B" stroke-width="3" stroke-linecap="round"/>
  <line x1="50" y1="58" x2="50" y2="44" stroke="#16233B" stroke-width="4" stroke-linecap="round" transform="rotate(${hourAngle.toFixed(1)} 50 58)"/>
  <line x1="50" y1="58" x2="50" y2="36" stroke="#E5473B" stroke-width="3" stroke-linecap="round" transform="rotate(${minAngle} 50 58)"/>
  <circle cx="50" cy="58" r="3" fill="#16233B"/>
</svg>`);
}
