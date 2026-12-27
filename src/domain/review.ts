// 칠한 문장으로 복습: 중요한 낱말을 가리고 떠올린다. 뜻을 이해하는 것이 아니라 낱말 모양으로 고른다.

/** 그대로 보이는 글자, 또는 가린 낱말 */
export type Part = string | { word: string };

/** 낱말 뒤에 붙는 말. 떼고 남은 것만 가려야 문장이 자연스럽다 ("해싱은" → [해싱]은) */
const PARTICLE = /(?:으로써|으로서|에서는|에서도|이라는|에게|에서|으로|까지|부터|보다|처럼|마다|이나|라는|이란|은|는|이|가|을|를|의|에|로|와|과|도|만|란)$/;
/** 풀이하는 말이나 잇는 말은 가려도 외울 것이 없다. 뒤에 붙은 말을 뗀 낱말은 이름일 때가 많아 VERB만 본다 ("빛에너지를") */
const ENDING = /(?:다|요|고|며|면|서|게|지|니|야|한|된|할|될)$/;
const VERB = /(?:하|되|있|없)$/;
const COMMON = /^(?:그리고|하지만|그러나|그래서|따라서|그런데|또는|또한|이것|그것|모든|모두|가장|아주|매우|너무|우리|때문|경우|사이)/;
const MOST = 4;

interface Word { from: number; to: number }

function candidates(text: string): Word[] {
  const all = [...text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}.%-]*[\p{L}\p{N}%]|[\p{L}\p{N}]/gu)].map((m) => {
    const word = m[0], stem = /[가-힣]$/.test(word) ? word.replace(PARTICLE, '') : word;
    // 떼고 나면 한 글자만 남는 한글 낱말은 붙은 말이 아닐 수 있다 ("나이", "차이")
    const kept = stem.length >= 2 || /^[\dA-Za-z]+$/.test(stem) ? stem : word;
    return { from: m.index, to: m.index + kept.length, kept, word };
  });
  const good = all.filter((w) => (/\d/.test(w.kept) || w.kept.length >= 2) && !COMMON.test(w.kept) && !(w.kept === w.word ? ENDING : VERB).test(w.kept));
  if (good.length) return good;
  return [...all].sort((a, b) => b.kept.length - a.kept.length).slice(0, 1);
}

/** 문장을 가린 낱말과 나머지로 나눈다. 이어 붙이면 원래 글자다. round가 바뀌면 다른 낱말을 가린다 */
export function blanks(text: string, round = 0): Part[] {
  const words = candidates(text);
  if (!words.length) return [text];
  const step = Math.max(2, Math.ceil(words.length / MOST));
  let chosen = words.filter((_, i) => i % step === round % step);
  if (!chosen.length) chosen = [words[round % words.length]!];
  const out: Part[] = [];
  let at = 0;
  for (const w of chosen) {
    if (w.from > at) out.push(text.slice(at, w.from));
    out.push({ word: text.slice(w.from, w.to) });
    at = w.to;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}
