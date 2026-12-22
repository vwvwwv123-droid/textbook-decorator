import { expect, test } from '@playwright/test';
import { makePdf } from './pdf';

test('PWA: 설치 정보·아이콘이 있고, 인터넷이 끊겨도 책장과 교재가 열린다', async ({ page, context }) => {
  await page.goto('/');
  const manifest = await page.evaluate(async () => {
    const url = (document.querySelector('link[rel=manifest]') as HTMLLinkElement).href;
    const m = await (await fetch(url)).json();
    const icons = await Promise.all(m.icons.map(async (i: { src: string }) => (await fetch(new URL(i.src, url))).ok));
    return { display: m.display, purposes: m.icons.map((i: { purpose: string }) => i.purpose), icons };
  });
  expect(manifest.display).toBe('standalone');
  expect(manifest.purposes).toContain('maskable');
  expect(manifest.icons.every(Boolean)).toBe(true);

  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // 이제 서비스 워커가 화면을 맡는다
  await page.getByTestId('pdf-input').setInputFiles({ name: 'offline.pdf', mimeType: 'application/pdf', buffer: makePdf(['Saved text stays here.']) });
  await expect(page.getByTestId('verify')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);

  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: /offline/ }).click();
  await expect(page.locator('.doc')).toContainText('Saved text stays here.');
});

test('PWA: 설치할 수 있을 때만 설치 버튼이 보인다', async ({ page }) => {
  await page.goto('/');
  const button = page.getByRole('button', { name: '홈 화면에 앱으로 설치' });
  await expect(page.getByRole('heading', { name: '내 책장' })).toBeVisible();
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt') as Event & { prompt: () => Promise<void> };
    e.prompt = async () => { document.title = '설치 창 열림'; };
    window.dispatchEvent(e);
  });
  await button.click();
  await expect(page).toHaveTitle('설치 창 열림');
  await expect(button).toBeHidden();
});
