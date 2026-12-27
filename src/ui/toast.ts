// 화면을 바꾸지 않고 잠깐 알려 주는 말 (저장 실패 등)
import { h } from './dom';

/** 다시 해서 잘됐을 때, 앞의 실패 알림이 남아 있지 않게 */
export const clearToast = () => document.querySelector('.toast')?.remove();

/** calm: 문제가 아니라 그냥 알림 */
export function toast(message: string, calm = false): void {
  clearToast();
  const box = h('div', { class: calm ? 'toast calm' : 'toast', role: 'alert' }, message);
  box.addEventListener('click', () => box.remove());
  document.body.append(box);
  setTimeout(() => box.remove(), 7000);
}

/** 저장 오류는 이미 쉬운 말로 되어 있다 */
export const toastError = (e: unknown) => toast(e instanceof Error ? e.message : '저장하지 못했어요. 다시 해 주세요.');
