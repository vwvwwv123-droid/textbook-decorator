// 뒤로 가기: 화면의 ‹ 버튼과 갤럭시·브라우저의 뒤로 가기가 똑같이 움직이게 한다.
// 첫 화면이 아닌 곳에서는 방문 기록을 한 칸만 쌓아 두고, 뒤로 가면 그 화면이 정한 곳으로 보낸다.
let back: (() => void) | null = null;
let leaving = false;
const inside = () => (history.state as { inside?: boolean } | null)?.inside === true;

window.addEventListener('popstate', () => {
  if (leaving) {
    leaving = false;
    if (back) history.pushState({ inside: true }, ''); // 돌아가는 사이에 새 화면이 열렸다
    return;
  }
  const go = back;
  back = null;
  go?.();
});

/** 지금 화면에서 뒤로 갔을 때 할 일. 첫 화면은 null */
export function setBack(go: (() => void) | null): void {
  back = go;
  if (leaving) return;
  if (go && !inside()) history.pushState({ inside: true }, '');
  if (!go && inside()) { leaving = true; history.back(); }
}

export const goBack = () => history.back();
