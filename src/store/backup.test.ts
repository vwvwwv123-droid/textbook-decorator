import 'fake-indexeddb/auto';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { Doc } from '../domain/types';
import { backupName, makeBackup, readBackup } from './backup';
import { addMissingDocs, getDoc, saveDoc } from './db';

const doc: Doc = {
  id: 'a', title: '빵집의 숫자', createdAt: '2026-12-20T00:00:00Z', source: 'epub', engine: 'free', pages: 2, originalText: '아침\n빵 "세" 개', theme: 'mono',
  blocks: [{ kind: 'heading', level: 1, text: '아침' }, { kind: 'figure', caption: '', image: new Blob([new Uint8Array([1, 2, 250])], { type: 'image/png' }) }, { kind: 'paragraph', text: '빵 "세" 개' }],
  explanations: [], marks: { '2:0': 'pink' }, cover: { bg: '#123456', pop: '#ffffff', style: 'half', pic: 'none' }, chapters: [{ block: 0, title: '아침' }],
};
const zip = (json: unknown) => new Blob([zipSync({ 'backup.json': strToU8(JSON.stringify(json)) }) as Uint8Array<ArrayBuffer>]);

describe('백업 (D12)', () => {
  it('만들고 읽으면 책·형광펜·표지·그림·읽던 곳이 그대로', async () => {
    const back = await readBackup(await makeBackup({ docs: [doc], places: { a: '2:0' }, settings: { shelfColor: '#dbe4dc' } }));
    const { blocks, ...rest } = back.docs[0]!, { blocks: before, ...restBefore } = doc;
    expect(rest).toEqual(restBefore);
    expect([blocks[0], blocks[2]]).toEqual([before[0], before[2]]);
    const image = (blocks[1] as { image: Blob }).image;
    expect(image.type).toBe('image/png');
    expect([...new Uint8Array(await image.arrayBuffer())]).toEqual([1, 2, 250]);
    expect(back.places).toEqual({ a: '2:0' });
    expect(back.settings).toEqual({ shelfColor: '#dbe4dc' });
  });
  it('다른 파일·망가진 파일·더 새 버전은 이유를 말하고 거절', async () => {
    await expect(readBackup(new Blob(['안녕']))).rejects.toThrow('백업 파일이 아니에요');
    await expect(readBackup(zip({ app: '다른 앱' }))).rejects.toThrow('백업 파일이 아니에요');
    await expect(readBackup(zip({ app: 'chaekku-backup', version: 1, docs: [{ id: 'x' }] }))).rejects.toThrow('망가져');
    await expect(readBackup(zip({ app: 'chaekku-backup', version: 1, docs: [{ ...doc, blocks: [{ kind: 'figure', caption: '', image: { file: 'img/9', type: 'image/png' } }] }] }))).rejects.toThrow('망가져');
    await expect(readBackup(zip({ app: 'chaekku-backup', version: 2, docs: [] }))).rejects.toThrow('더 새 버전');
  });
  it('이미 있는 책은 덮어쓰지 않는다', async () => {
    await saveDoc({ ...doc, marks: { '0:0': 'blue' } });
    expect((await addMissingDocs([doc, { ...doc, id: 'b' }])).map((d) => d.id)).toEqual(['b']);
    expect((await getDoc('a'))?.marks).toEqual({ '0:0': 'blue' });
    expect((await getDoc('b'))?.marks).toEqual({ '2:0': 'pink' });
  });
  it('파일 이름은 기기 시간의 날짜', () => expect(backupName(new Date(2026, 0, 5, 1))).toBe('책꾸-백업-2026-01-05.chaekku'));
});
