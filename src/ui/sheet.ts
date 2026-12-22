// 아래에서 올라오는 판. <dialog>라서 Esc·갤럭시 뒤로 가기·초점 이동을 브라우저가 처리한다
import { h } from './dom';
import { icon } from './icons';

export function openSheet(title: string, content: (close: () => void) => (Node | string | null)[], className = ''): void {
  const dialog = h('dialog', { class: `sheet-box ${className}`, 'aria-label': title });
  const close = () => dialog.close();
  dialog.append(h('div', { class: 'sheet-in' },
    h('div', { class: 'sheet-head' }, h('b', {}, title), h('button', { class: 'icon-btn', 'aria-label': '닫기', onclick: close }, icon('close'))),
    ...content(close)));
  dialog.addEventListener('close', () => dialog.remove());
  // 길게 눌러 판을 열면, 손을 떼는 순간의 click이 새로 뜬 판(이나 그 안의 버튼)에 떨어진다.
  // 판이 뜬 뒤에 새로 누른 것만 받는다 (detail 0은 키보드로 누른 것)
  let pressed = false;
  dialog.addEventListener('pointerdown', () => { pressed = true; }, true);
  dialog.addEventListener('click', (e) => { if (!pressed && e.detail) { e.stopPropagation(); e.preventDefault(); } }, true);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); }); // 바깥을 누르면 닫기
  document.body.append(dialog);
  dialog.showModal();
}

export const sheetItem = (label: Node | string, onclick: () => void) => h('button', { class: 'sheet-item', onclick }, label);
