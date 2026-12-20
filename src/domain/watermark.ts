// 워터마크 (F7, 설계 D6)
// 보이는 것: 화면·인쇄물에 흐리게 "이름 · 기기번호 · 날짜" (억지 효과)
// 숨은 것: 본문 첫 문단에 눈에 안 보이는 글자(폭 0 문자)로 기기번호를 넣는다.
//          글을 복사해 퍼뜨리면 그 글자도 같이 복사되어 어느 기기에서 나왔는지 알 수 있다 (추적).

const ZERO = '\u{200b}'; // 0
const ONE = '\u{200c}'; // 1
const MARK = '\u{2060}'; // 시작·끝 표시

export function visibleText(owner: string, deviceId: string, date: Date): string {
  // 기기 시간(한국 시간) 기준 날짜. toISOString()은 세계 표준시라 오전 9시 전에는 어제 날짜가 된다
  const d = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return `${owner || '개인 사용'} · ${deviceId.slice(0, 6)} · ${d} · 공유 금지`;
}

/** 기기번호(영문·숫자) → 폭 0 문자열 */
export function encodeHidden(id: string): string {
  const bits = [...id].map((c) => c.charCodeAt(0).toString(2).padStart(8, '0')).join('');
  return MARK + [...bits].map((b) => (b === '1' ? ONE : ZERO)).join('') + MARK;
}

/** 복사된 글에서 숨은 기기번호 찾기. 없으면 null */
export function decodeHidden(text: string): string | null {
  const m = new RegExp(MARK + '([' + ZERO + ONE + ']+)' + MARK, 'u').exec(text);
  if (!m) return null;
  const bits = [...m[1]!].map((c) => (c === ONE ? '1' : '0')).join('');
  if (bits.length % 8 !== 0) return null;
  let out = '';
  for (let i = 0; i < bits.length; i += 8) out += String.fromCharCode(parseInt(bits.slice(i, i + 8), 2));
  return out;
}

/** 눈에 안 보이는 글자 지우기 (원문 대조할 때) */
export function stripHidden(text: string): string {
  return text.replace(new RegExp('[' + ZERO + ONE + MARK + ']', 'gu'), '');
}
