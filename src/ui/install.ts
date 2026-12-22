// 홈 화면에 설치하기 (PWA). 안드로이드·PC 크롬은 버튼으로, 아이폰은 방법 안내로
import { h } from './dom';

interface InstallEvent extends Event { prompt(): Promise<unknown> }
let ready: InstallEvent | null = null;
let refresh = () => {};

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ready = e as InstallEvent; refresh(); });
window.addEventListener('appinstalled', () => { ready = null; refresh(); });

/** 설치할 수 있을 때만 내용이 생기는 칸 */
export function installBox(): HTMLElement {
  const box = h('div', { class: 'install' });
  refresh = () => {
    const installed = matchMedia('(display-mode: standalone)').matches;
    const iphone = /iPhone|iPad/.test(navigator.userAgent);
    if (installed) box.replaceChildren();
    else if (ready) box.replaceChildren(h('button', { class: 'wide', onclick: () => {
      const e = ready;
      ready = null; // 한 번만 쓸 수 있는 요청이다
      refresh();
      void e?.prompt();
    } }, '홈 화면에 앱으로 설치'));
    else if (iphone) box.replaceChildren(h('p', { class: 'muted' }, '앱처럼 쓰려면 Safari의 공유 버튼에서 「홈 화면에 추가」를 누르세요.'));
    else box.replaceChildren();
  };
  refresh();
  return box;
}
