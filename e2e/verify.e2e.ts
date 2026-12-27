import { expect, test } from '@playwright/test';
import { add, more } from './app';
import { makePdf } from './pdf';

test('원문 대조: 그대로면 ✅, 내용이 바뀌면 ⚠ 와 바뀐 문장 (F8)', async ({ page }) => {
  await page.goto('/');
  const pdf = makePdf(['3.5 Consistent Hashing', '', 'Only a few keys move when a node is added.', '', 'function getNode(key) {', 'return 1;', '}']);
  await add(page, 'pdf', { name: 'hashing.pdf', mimeType: 'application/pdf', buffer: pdf });
  await more(page, '원문 확인');
  await expect(page.getByTestId('verify')).toContainText('빠짐없이 들어 있어요');

  // 저장된 칸의 글자를 몰래 바꿔 본다 (꾸미기가 내용을 바꾼 상황 흉내)
  await page.evaluate(() => new Promise<void>((res) => {
    const r = indexedDB.open('textbook-decorator');
    r.onsuccess = () => {
      const s = r.result.transaction('pages', 'readwrite').objectStore('pages');
      s.getAll().onsuccess = (e) => {
        const first = (e.target as IDBRequest).result[0];
        first.blocks = first.blocks.map((b: { text?: string }) => ({ ...b, text: b.text?.replace('a few', 'all') }));
        s.put(first).onsuccess = () => res();
      };
    };
  }));
  await page.reload();
  await page.getByRole('button', { name: /hashing/ }).click();
  await more(page, '원문 확인');
  await expect(page.getByTestId('verify')).toContainText('원문과 다른 곳 1군데');
  await page.getByText('원문과 다른 곳').click();
  await expect(page.getByTestId('verify')).toContainText('Only a few keys move');
  await expect(page.getByTestId('verify')).toContainText('Only all keys move');
});
