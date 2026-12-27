import type { PageDraft } from '../domain/book';
import type { SourceKind } from '../domain/types';

/** 파일에서 꺼낸 책. 사진·PDF·전자책이 모두 이 모양이 되어 같은 길로 들어간다 (점검 보고서 7-2) */
export interface Draft {
  title: string;
  source: SourceKind;
  /** 책장에 보일 쪽 수 (전자책은 장 수) */
  pages: number;
  drafts: PageDraft[];
}
