import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Doc } from '../domain/types';
import { deleteDoc, getDoc, listDocs, saveDoc } from './db';

const doc = (id: string, createdAt: string): Doc => ({
  id, title: id, createdAt, source: 'photo', engine: 'free', pages: 1,
  blocks: [{ kind: 'paragraph', text: '본문' }], explanations: [],
});

describe('기기 DB (N1)', () => {
  it('저장·읽기·최신순 목록·지우기', async () => {
    await saveDoc(doc('a', '2026-12-20T00:00:00Z'));
    await saveDoc(doc('b', '2026-12-21T00:00:00Z'));
    expect((await getDoc('a'))?.blocks[0]).toEqual({ kind: 'paragraph', text: '본문' });
    expect((await listDocs()).map((d) => d.id)).toEqual(['b', 'a']);
    await deleteDoc('a');
    expect(await getDoc('a')).toBeUndefined();
  });
});
