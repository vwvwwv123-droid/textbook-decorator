// 백업 만들기·되살리기 버튼 (설정, 빈 책장)
import type { Doc } from '../domain/types';
import { backupName, makeBackup, readBackup } from '../store/backup';
import { addMissingDocs, listDocs } from '../store/db';
import { lastBackup, readingPlace, restoreLook, savedLook, setLastBackup, setReadingPlace } from '../store/settings';
import { h } from './dom';
import { clearToast, toastError } from './toast';

async function download(): Promise<void> {
  const docs = await listDocs();
  const places = Object.fromEntries(docs.flatMap((d) => { const p = readingPlace(d.id); return p ? [[d.id, p]] : []; }));
  const now = new Date();
  const url = URL.createObjectURL(await makeBackup({ docs, places, settings: savedLook() }));
  h('a', { href: url, download: backupName(now) }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // 저장이 끝나기 전에 지우면 빈 파일이 된다
  setLastBackup(now.toISOString());
}

async function restore(file: Blob): Promise<string> {
  const backup = await readBackup(file);
  const added = await addMissingDocs(backup.docs);
  for (const d of added) if (backup.places[d.id]) setReadingPlace(d.id, backup.places[d.id]!);
  restoreLook(backup.settings);
  const kept = backup.docs.length - added.length;
  return `책 ${added.length}권을 되살렸어요.${kept ? ` 이미 있는 ${kept}권은 그대로 뒀어요.` : ''}`;
}

/** 되살리기 버튼 + 숨은 파일 칸. done: 되살린 뒤 갈 곳 */
export function restoreButton(className: string, done: (message: string) => void): Node[] {
  // 갤럭시는 모르는 확장자를 고를 수 없게 흐리게 만들어서, 종류를 정하지 않고 열어 본 뒤 거른다
  const input = h('input', { type: 'file', class: 'hidden', 'data-testid': 'backup-input' });
  const button = h('button', { class: className, onclick: () => input.click() }, '백업 파일로 되살리기');
  input.addEventListener('change', async () => {
    const f = input.files?.[0];
    if (!f) return;
    button.disabled = true;
    clearToast();
    try { done(await restore(f)); } catch (e) { toastError(e); } finally { button.disabled = false; input.value = ''; }
  });
  return [button, input];
}

/** 설정의 백업 줄에 들어갈 것. short: 접혀 있을 때 보이는 짧은 말 */
export function backupPanel(docs: Doc[], done: (message: string) => void): { short: HTMLElement; body: Node[] } {
  const when = h('p', { 'data-testid': 'last-backup' }), short = h('span', {});
  const draw = () => {
    const last = lastBackup();
    const added = last ? docs.filter((d) => d.createdAt > last).length : 0;
    short.textContent = !last ? '아직 없음' : added ? `그 뒤에 넣은 책 ${added}권` : new Date(last).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
    when.textContent = last ? `마지막 백업: ${new Date(last).toLocaleDateString('ko-KR')}${added ? ` · 그 뒤에 넣은 책 ${added}권` : ''}` : '아직 백업한 적이 없어요.';
  };
  draw();
  const make = h('button', { class: 'wide primary', onclick: async () => {
    make.disabled = true;
    clearToast();
    try { await download(); draw(); } catch (e) { toastError(e); } finally { make.disabled = false; }
  } }, '백업 파일 만들기');
  make.disabled = docs.length === 0;
  return { short, body: [when,
    h('p', { class: 'muted' }, '책, 형광펜, 표지, 읽던 곳을 파일 하나로 저장해요. 폰을 바꾸거나 브라우저 데이터를 지웠을 때 책꾸에서 되살릴 수 있어요. API 키는 들어가지 않아요.'),
    make, ...restoreButton('wide', done),
    h('p', { class: 'muted' }, '이 파일에는 책 내용이 들어 있어요. 남에게 주지 말고, 내 드라이브처럼 폰 밖의 나만 보는 곳에 옮겨 두세요.')] };
}
