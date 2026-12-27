// 공부 기능: 찾기, 메모, 칠한 문장으로 복습
import { blanks } from '../domain/review';
import { search } from '../domain/search';
import type { Doc } from '../domain/types';
import { h } from './dom';
import { openSheet, sheetItem } from './sheet';

export function openSearchSheet(doc: Doc, go: (at: string) => void): void {
  const LIMIT = 100;
  openSheet('찾기', (close) => {
    const input = h('input', { type: 'search', class: 'field', 'aria-label': '찾을 말', placeholder: '찾을 말', autofocus: true, enterkeyhint: 'search' });
    const count = h('p', { class: 'muted', role: 'status' }), list = h('div', {});
    input.addEventListener('input', () => {
      const found = search(doc.blocks, input.value, LIMIT);
      count.textContent = !input.value.trim() ? '' : found.length === 0 ? '이 책에 없는 말이에요.' : found.length === LIMIT ? `처음 ${LIMIT}문장만 보여요. 더 길게 적어 보세요.` : `${found.length}문장`;
      list.replaceChildren(...found.map((f) => {
        // 긴 문장은 찾은 말이 앞쪽에 보이게 자른다
        const from = f.from > 24 ? f.from - 16 : 0;
        return sheetItem(h('span', { class: 'hit' }, from ? '…' : '', f.text.slice(from, f.from), h('mark', {}, f.text.slice(f.from, f.to)), f.text.slice(f.to)), () => { close(); go(f.at); });
      }));
    });
    // 엔터는 키보드를 내려 결과를 보여 준다
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) input.blur(); });
    return [input, count, list];
  }, 'reading tall');
}

export function openMemoSheet(sentence: string, now: string, save: (memo: string | null) => void): void {
  openSheet('메모', (close) => {
    const input = h('textarea', { class: 'field', 'aria-label': '메모', rows: '4', placeholder: '왜 중요한지, 무엇이 헷갈리는지', autofocus: true });
    input.value = now;
    const done = (memo: string | null) => { close(); if ((memo ?? '') !== now) save(memo); };
    return [
      h('p', { class: 'quote' }, sentence), input,
      h('button', { class: 'wide primary', onclick: () => done(input.value.trim() || null) }, '저장'),
      now ? h('button', { class: 'wide', onclick: () => done(null) }, '메모 지우기') : null,
    ];
  }, 'reading tall');
}

export interface Card { text: string; memo?: string | undefined }

/** 낱말을 가린 문장을 하나씩. 「다시 볼래요」는 뒤에서 다른 낱말을 가리고 또 나온다 */
export function openReview(cards: Card[]): void {
  openSheet('복습', (close) => {
    const box = h('div', { class: 'review' });
    let queue = cards.map((card) => ({ card, round: 0 }));
    let again = 0;
    const next = () => {
      const now = queue[0];
      if (!now) {
        box.replaceChildren(
          h('p', { class: 'r-card' }, `${cards.length}문장을 모두 떠올렸어요.`),
          h('p', { class: 'muted' }, again ? `다시 본 횟수: ${again}번` : '한 번에 다 맞혔어요.'),
          h('button', { class: 'wide primary', onclick: close }, '끝내기'),
          h('button', { class: 'wide', onclick: () => { queue = cards.map((card) => ({ card, round: 1 })); again = 0; next(); } }, '다른 낱말로 한 번 더'));
        return;
      }
      const words = blanks(now.card.text, now.round).map((p) => {
        if (typeof p === 'string') return p;
        const b = h('button', { class: 'blank', 'aria-label': '가린 낱말 보기' }, p.word);
        b.addEventListener('click', () => { open(b); if (words.every((w) => typeof w === 'string' || w.classList.contains('shown'))) reveal(); });
        return b;
      });
      const open = (b: HTMLElement) => { b.classList.add('shown'); b.removeAttribute('aria-label'); };
      const memo = now.card.memo ? h('p', { class: 'muted' }, `메모: ${now.card.memo}`) : null;
      if (memo) memo.hidden = true; // 메모에 답이 있을 수 있어서 나중에 보여 준다
      const show = h('button', { class: 'wide primary', onclick: () => reveal() }, '모두 보기');
      const answer = h('div', { class: 'p-pair' },
        h('button', { onclick: () => { again++; queue = [...queue.slice(1), { card: now.card, round: now.round + 1 }]; next(); } }, '다시 볼래요'),
        h('button', { class: 'primary', onclick: () => { queue = queue.slice(1); next(); } }, '알겠어요'));
      answer.hidden = true;
      const reveal = () => { for (const w of words) if (typeof w !== 'string') open(w); show.hidden = true; answer.hidden = false; if (memo) memo.hidden = false; };
      box.replaceChildren(h('p', { class: 'muted', 'data-testid': 'review-left' }, `남은 문장 ${queue.length}`), h('p', { class: 'r-card' }, ...words), ...(memo ? [memo] : []), show, answer);
    };
    next();
    return [box];
  }, 'reading tall');
}
