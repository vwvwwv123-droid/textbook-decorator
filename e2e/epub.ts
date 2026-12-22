// 테스트용 EPUB 만들기 (지어낸 글)
import { strToU8, zipSync } from 'fflate';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const page = (body: string) => `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title><style>p{color:red}</style></head><body>${body}</body></html>`;
const LONG = ['작은 가게의 하루는 문을 여는 소리로 시작합니다.', '주인은 어제 남은 빵의 수를 세고 오늘 구울 양을 정합니다.', '너무 많이 구우면 버리게 되고, 너무 적게 구우면 손님이 돌아갑니다.', '그래서 날마다 적어 둔 숫자가 가장 좋은 선생님이 됩니다.'];

export function makeEpub(opts: { drm?: boolean } = {}): Buffer {
  const files: Record<string, Uint8Array> = {
    mimetype: strToU8('application/epub+zip'),
    'META-INF/container.xml': strToU8('<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/book.opf"/></rootfiles></container>'),
    'OEBPS/book.opf': strToU8(`<package xmlns="http://www.idpf.org/2007/opf"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>빵집의 숫자</dc:title></metadata><manifest>
      <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="a" href="text/a%201.xhtml" media-type="application/xhtml+xml"/><item id="b" href="text/b.xhtml" media-type="application/xhtml+xml"/><item id="i" href="img/p.png" media-type="image/png"/>
      </manifest><spine><itemref idref="nav"/><itemref idref="a"/><itemref idref="b"/></spine></package>`),
    'OEBPS/nav.xhtml': strToU8(page('<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc"><ol><li><a href="text/a%201.xhtml">첫째 장</a></li><li><a href="text/b.xhtml#x">둘째 장</a></li></ol></nav>')),
    'OEBPS/text/a 1.xhtml': strToU8(page('<h1>아침</h1>' + Array.from({ length: 14 }, (_, i) => `<p>${i + 1}번째 날. ${LONG.join(' ')}</p>`).join('\n'))),
    'OEBPS/text/b.xhtml': strToU8(page('<div><h1>저녁</h1><p>문을 <b>닫고</b><br/>불을 끕니다.</p><img src="../img/p.png" alt="빵"/><ul><li>빵 세 개</li><li>우유 하나</li></ul><table><tr><td>월</td><td>30</td></tr></table></div>')),
    'OEBPS/img/p.png': new Uint8Array(PNG),
  };
  if (opts.drm) files['META-INF/encryption.xml'] = strToU8('<encryption xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes256-cbc"/></enc:EncryptedData></encryption>');
  return Buffer.from(zipSync(files));
}
