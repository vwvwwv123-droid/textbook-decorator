import { expect, test, type Page } from '@playwright/test';
import { add, home, more } from './app';
import { makePdf } from './pdf';

/** 지어낸 표지 그림 */
async function coverPng(page: Page) {
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 600; c.height = 840;
    const g = c.getContext('2d')!;
    g.fillStyle = '#f4e7cf'; g.fillRect(0, 0, 600, 840);
    g.fillStyle = '#24506b'; g.font = '900 72px "Malgun Gothic", sans-serif'; g.fillText('자료구조', 60, 130);
    g.fillStyle = '#e8663c'; g.beginPath(); g.arc(400, 400, 80, 0, 7); g.fill();
    g.fillStyle = '#24506b'; g.fillRect(0, 580, 600, 260);
    return c.toDataURL('image/png').split(',')[1]!;
  });
  return { name: 'cover.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
}
const shot = async (page: Page, name: string) => { if (process.env.COVER_SHOT) await page.screenshot({ path: `${process.env.COVER_SHOT}_${name}.png` }); };
const PDF = { name: 'hashing.pdf', mimeType: 'application/pdf', buffer: makePdf(['3.5 Consistent Hashing', '', 'Consistent hashing spreads data across nodes.']) };

test('표지: 길게 누르기 → 사진 → 후보·색 고르기 → 책장, 다시 열어도 유지', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await add(page, 'pdf', PDF);
  await expect(page.getByTestId('reader')).toBeVisible();
  await page.goBack();
  await home(page);
  await expect(page.getByText('책을 길게 누르면')).toBeVisible();

  // 길게 누르면 표지 설정이 나오고, 손을 떼도 책이 열리거나 판이 닫히지 않는다
  const box = (await page.getByRole('button', { name: /hashing/ }).boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + 80);
  await page.mouse.down();
  await expect(page.getByRole('dialog', { name: '책 설정' })).toBeVisible();
  await page.mouse.up();
  await page.waitForTimeout(200);
  await expect(page.getByRole('dialog', { name: '책 설정' })).toBeVisible();
  await expect(page.getByTestId('reader')).toHaveCount(0);
  await shot(page, 'sheet');

  await page.getByTestId('cover-input').setInputFiles(await coverPng(page));
  await expect(page.getByRole('heading', { name: '표지 찍기' })).toBeVisible();
  if (process.env.COVER_SHOT) { // 제목 읽기는 글자 데이터를 내려받아야 해서 직접 확인할 때만
    await page.getByRole('button', { name: /읽은 제목 쓰기: .*자료구조/ }).click({ timeout: 60_000 });
    await expect(page.getByLabel('책 제목')).toHaveValue(/자료구조/);
  }
  await page.getByLabel('책 제목').fill('처음 만나는 자료구조');
  // 네모는 책처럼 세로로 길다
  const crop = (await page.locator('.crop-box').boundingBox())!;
  expect(crop.height / crop.width).toBeCloseTo(1.4, 1);
  await shot(page, 'crop');
  await page.getByRole('button', { name: '표지 후보 만들기' }).click();
  // 사진 계산이라 느린 컴퓨터에서는 5초를 넘기기도 한다
  await expect(page.getByRole('radio', { name: '원본 색' })).toHaveAttribute('aria-checked', 'true', { timeout: 30_000 });
  await expect(page.getByTestId('cover-preview').locator('canvas')).toBeVisible();
  const designs = page.getByRole('radiogroup', { name: '디자인' }).getByRole('radio');
  await expect(designs).toHaveCount(6);
  // 후보 여섯 개가 모두 다른 그림이다
  expect(new Set(await designs.locator('canvas').evaluateAll((all) => all.map((c) => (c as HTMLCanvasElement).toDataURL()))).size).toBe(6);
  await expect(page.getByRole('button', { name: '이 표지로 하기' })).toBeInViewport({ ratio: 1 }); // 내리지 않아도 저장까지 보인다
  await shot(page, 'pick');
  await page.getByRole('radio', { name: '둥근 창' }).click();
  // 그림을 제목 그림이나 그림 없이로 바꿀 수 있고, 돌아오면 사진 그림이 그대로 있다
  const pics = page.getByRole('radiogroup', { name: '그림' });
  await expect(pics.getByRole('radio', { name: '사진 그림' })).toHaveAttribute('aria-checked', 'true');
  await pics.getByRole('radio', { name: '그림 없이' }).click();
  await expect(designs).toHaveCount(6);
  await expect(page.getByRole('radio', { name: '이름표' })).toBeVisible();
  await pics.getByRole('radio', { name: '사진 그림' }).click();

  await page.getByRole('radio', { name: '토마토' }).click();
  await page.getByRole('button', { name: '이 표지로 하기' }).click();
  await home(page);
  await page.reload();
  const book = page.getByRole('button', { name: /처음 만나는 자료구조/ });
  await expect(book.locator('canvas')).toBeVisible();
  await expect(book.locator('.book-title')).toHaveText('처음 만나는 자료구조'); // 책장에 제목도 보인다
  await expect(page.getByText('책을 길게 누르면')).toHaveCount(0);
  await shot(page, 'home');
  expect(await book.locator('.cover').evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(240, 67, 43)');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  // 표지·제목만 바뀌고 본문은 그대로
  await book.click();
  await more(page, '원문 확인');
  await expect(page.getByTestId('verify')).toContainText('빠짐없이 들어 있어요');
});

test('표지: 손가락으로 길게 누르기, 짧게 누르기, 밀기', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto('/');
  await add(page, 'pdf', PDF);
  await expect(page.getByTestId('reader')).toBeVisible();
  await page.goBack();
  await home(page);
  const book = page.getByRole('button', { name: /hashing/ }), sheet = page.getByRole('dialog', { name: '책 설정' });
  const box = (await book.boundingBox())!, at = { x: box.x + 60, y: box.y + 60 };
  const touch = await context.newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });

  await send('touchStart', at); // 밀면 아무것도 안 나온다
  await send('touchMove', { x: at.x, y: at.y + 60 });
  await page.waitForTimeout(700);
  await send('touchEnd');
  await expect(sheet).toHaveCount(0);
  await home(page);

  await send('touchStart', at);
  await expect(sheet).toBeVisible();
  await send('touchEnd');
  await page.waitForTimeout(300);
  await expect(sheet).toBeVisible();

  // 손가락 자리에 판의 버튼이 올라와도, 손을 뗄 때 눌리지 않는다
  await page.getByRole('button', { name: '닫기' }).tap();
  await page.setViewportSize({ width: 360, height: 420 });
  await send('touchStart', { x: at.x, y: 270 });
  await expect(sheet).toBeVisible();
  await send('touchEnd');
  await page.waitForTimeout(300);
  await expect(sheet).toBeVisible();
  await page.setViewportSize({ width: 360, height: 640 });

  // 바깥을 새로 누르면 닫힌다
  await page.touchscreen.tap(180, 30);
  await expect(sheet).toHaveCount(0);
  await send('touchStart', at);
  await expect(sheet).toBeVisible();
  await send('touchEnd');

  // 사진 없이 디자인·색만
  await sheet.getByRole('button', { name: '표지' , exact: true }).tap();
  await page.getByRole('button', { name: '디자인과 색' }).tap();
  await expect(page.getByRole('radiogroup', { name: '색' }).getByRole('radio')).toHaveCount(7);
  await expect(page.getByRole('button', { name: '이 표지로 하기' })).toBeInViewport({ ratio: 1 });
  await page.getByRole('radio', { name: '반복 무늬' }).tap();
  await shot(page, 'small');
  await page.getByRole('button', { name: '사진·제목' }).tap();
  await page.getByLabel('책 제목').fill('새 이름');
  await page.getByRole('button', { name: '닫기' }).tap();
  await page.getByRole('button', { name: '직접', exact: true }).tap();
  await page.getByLabel('바탕색 직접 고르기').fill('#123456');
  await page.getByRole('button', { name: '닫기' }).tap();
  await expect(page.getByText('직접 고른 색')).toBeVisible();
  await page.getByRole('button', { name: '이 표지로 하기' }).tap();
  await home(page);
  await page.getByRole('button', { name: /새 이름/ }).tap(); // 짧게 누르면 책이 열린다
  await expect(page.getByTestId('reader')).toBeVisible();
  await more(page, '표지 바꾸기');
  await expect(page.getByRole('radio', { name: '반복 무늬' })).toHaveAttribute('aria-checked', 'true');
  await page.setViewportSize({ width: 1280, height: 800 });
  await shot(page, 'tablet');
  await context.close();
});
