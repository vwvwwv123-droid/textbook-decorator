// EPUB 넣기: 잠금(DRM) 없는 전자책만. 글자를 그대로 꺼내므로 OCR이 필요 없다.
import { strFromU8, unzipSync } from 'fflate';
import { EPUB_MESSAGES, epubIsProtected } from '../domain/drm';
import type { Block } from '../domain/types';
import { InputError } from './error';

const SKIP = new Set(['script', 'style', 'head', 'template', 'rt', 'rp']); // rt·rp: 글자 위의 읽는 법
const BLOCKS = new Set('address article aside blockquote body center dd details div dl dt figcaption figure footer header hr li main nav ol p section table tbody thead tr ul'.split(' '));
const IMAGE_TYPES: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };

export interface EpubBook { title: string; blocks: Block[]; original: string; chapters: { block: number; title: string }[] }

export async function readEpub(file: Blob): Promise<EpubBook> {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new InputError(EPUB_MESSAGES['not-epub']);
  }
  const text = (path: string) => (files[path] ? strFromU8(files[path]) : null);
  if (files['META-INF/rights.xml'] || files['META-INF/sinf.xml'] || epubIsProtected(text('META-INF/encryption.xml') ?? '')) throw new InputError(EPUB_MESSAGES.protected);

  const opfPath = byName(parse(text('META-INF/container.xml') ?? ''), 'rootfile')[0]?.getAttribute('full-path');
  const opfText = opfPath && text(opfPath);
  if (!opfText) throw new InputError(EPUB_MESSAGES['not-epub']);
  const opf = parse(opfText);
  const manifest = new Map(byName(opf, 'item').map((el) => [el.getAttribute('id') ?? '', {
    path: resolve(opfPath, el.getAttribute('href') ?? ''), type: el.getAttribute('media-type') ?? '', props: el.getAttribute('properties') ?? '' }]));
  const nav = [...manifest.values()].find((m) => /\bnav\b/.test(m.props));
  const ncx = [...manifest.values()].find((m) => m.type === 'application/x-dtbncx+xml');
  const names = chapterNames(nav && { path: nav.path, xml: text(nav.path) }, ncx && { path: ncx.path, xml: text(ncx.path) });

  const blocks: Block[] = [], original: string[] = [], chapters: EpubBook['chapters'] = [];
  for (const ref of byName(opf, 'itemref')) {
    const item = manifest.get(ref.getAttribute('idref') ?? '');
    const source = item && item !== nav ? text(item.path) : null;
    if (!item || !source) continue;
    if (!/<(\w+:)?(html|body|svg)\b/i.test(source)) throw new InputError(EPUB_MESSAGES.protected); // 글이 암호로 바뀌어 있다
    const body = byName(parse(source), 'body')[0];
    if (!body) continue;
    const made = toBlocks(body, (src) => picture(files, resolve(item.path, src)));
    if (made.length === 0) continue;
    const heading = made.find((b) => b.kind === 'heading');
    const name = names.get(item.path) ?? (heading?.kind === 'heading' ? heading.text : '');
    // 이름 없는 조각(표지, 장의 뒷부분)은 앞 장에 붙인다
    if (name || chapters.length === 0) chapters.push({ block: blocks.length, title: name || '처음' });
    for (const b of made) blocks.push(b);
    original.push(plain(body));
  }
  return { title: byName(opf, 'title')[0]?.textContent?.trim() ?? '', blocks, original: original.join('\n'), chapters };
}

function parse(source: string): Document {
  const doc = new DOMParser().parseFromString(source, 'application/xhtml+xml');
  return doc.getElementsByTagName('parsererror').length ? new DOMParser().parseFromString(source, 'text/html') : doc;
}

const byName = (root: Document | Element, name: string) => [...root.getElementsByTagNameNS('*', name)];

/** 전자책 안의 상대 주소 → 압축 파일 안의 경로 */
function resolve(from: string, href: string): string {
  let path = href.split('#')[0]!;
  try { path = decodeURIComponent(path); } catch { /* 이미 풀린 주소 */ }
  const parts = path.startsWith('/') ? [] : from.split('/').slice(0, -1);
  for (const p of path.split('/')) { if (p === '..') parts.pop(); else if (p && p !== '.') parts.push(p); }
  return parts.join('/');
}

type Source = { path: string; xml: string | null } | undefined;
function chapterNames(nav: Source, ncx: Source): Map<string, string> {
  const names = new Map<string, string>();
  const add = (path: string, title: string | null | undefined) => { const t = title?.replace(/\s+/g, ' ').trim(); if (t && !names.has(path)) names.set(path, t); };
  if (nav?.xml) {
    const navs = byName(parse(nav.xml), 'nav');
    const list = navs.find((n) => /\btoc\b/.test(n.getAttribute('epub:type') ?? n.getAttribute('role') ?? '')) ?? navs[0];
    for (const a of list ? byName(list, 'a') : []) add(resolve(nav.path, a.getAttribute('href') ?? ''), a.textContent);
  } else if (ncx?.xml) {
    for (const p of byName(parse(ncx.xml), 'navPoint')) add(resolve(ncx.path, byName(p, 'content')[0]?.getAttribute('src') ?? ''), byName(p, 'text')[0]?.textContent);
  }
  return names;
}

function picture(files: Record<string, Uint8Array>, path: string): Blob | undefined {
  const data = files[path], type = IMAGE_TYPES[path.split('.').pop()!.toLowerCase()];
  return data && type ? new Blob([data as Uint8Array<ArrayBuffer>], { type }) : undefined;
}

/** 원문 글자 그대로 (원문 대조용). 칸 나누기와 따로 모아야 서로 비교할 수 있다 */
function plain(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) return node.nodeValue ?? '';
  if (!(node instanceof Element) || SKIP.has(node.localName.toLowerCase())) return '';
  const inner = [...node.childNodes].map(plain).join('');
  return BLOCKS.has(node.localName.toLowerCase()) || /^h[1-6]$/i.test(node.localName) ? `\n${inner}\n` : inner;
}

function toBlocks(body: Element, image: (src: string) => Blob | undefined): Block[] {
  const out: Block[] = [];
  let line = '';
  const flush = () => {
    const text = line.replace(/ *\n\s*/g, '\n').replace(/ {2,}/g, ' ').trim();
    if (text) out.push({ kind: 'paragraph', text });
    line = '';
  };
  const figure = (el: Element) => {
    const src = el.getAttribute('src') ?? el.getAttribute('href') ?? el.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
    const blob = src ? image(src) : undefined;
    if (blob) { flush(); out.push({ kind: 'figure', caption: '', image: blob }); }
  };
  const visit = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) { line += (node.nodeValue ?? '').replace(/\s+/g, ' '); return; }
    if (!(node instanceof Element)) return;
    const tag = node.localName.toLowerCase();
    if (SKIP.has(tag)) return;
    if (tag === 'br') { line += '\n'; return; }
    if (tag === 'img' || tag === 'image') { figure(node); return; }
    if (/^h[1-6]$/.test(tag)) {
      flush();
      [...byName(node, 'img'), ...byName(node, 'image')].forEach(figure);
      const text = [...node.childNodes].map(plain).join('').replace(/\s+/g, ' ').trim();
      if (text) out.push({ kind: 'heading', level: Math.min(3, Number(tag[1])) as 1 | 2 | 3, text });
      return;
    }
    if (tag === 'pre') {
      flush();
      const text = [...node.childNodes].map(plain).join('').replace(/^\n+|\s+$/g, '');
      if (text) out.push({ kind: 'code', text });
      return;
    }
    const block = BLOCKS.has(tag);
    if (block) flush();
    node.childNodes.forEach(visit);
    if (tag === 'td' || tag === 'th') line += '  ';
    if (block) flush();
  };
  visit(body);
  flush();
  return out;
}
