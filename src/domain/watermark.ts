// 워터마크 (F7, 설계 D6): 인쇄물에 흐리게 "이름 · 기기번호 · 날짜" (억지 효과)
// 본문에 숨겨 넣던 기기번호는 2026-12-27에 뺐다. 종이에는 남지 않고, 효과에 비해 복잡했다.

export function visibleText(owner: string, deviceId: string, date: Date): string {
  // 기기 시간(한국 시간) 기준 날짜. toISOString()은 세계 표준시라 오전 9시 전에는 어제 날짜가 된다
  const d = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return `${owner || '개인 사용'} · ${deviceId.slice(0, 6)} · ${d} · 공유 금지`;
}
