---
tags: [project, 교재꾸미기]
---

# 교재꾸미기

교재 사진·PDF·웹 글을 넣으면 글자를 읽어 **내 테마로 다시 꾸미고**, 어려운 부분에 **해설**을 붙이고, **A4로 인쇄**할 수 있게 해 주는 앱. 글의 내용은 바꾸지 않고 모양만 바꾼다. ("폰꾸"처럼 교재를 꾸미는 느낌)

상태: **M4 유료 엔진 자리 완료 · 배포됨** (2026-12-21, 혼자 쓰며 보완 중, 실제 API는 아직 안 불러 봄) · 앱: https://vwvwwv123-droid.github.io/textbook-decorator/ · 다음 M5 출시 결정 시 유료 엔진 교체 · 기록: [[log/2026-12-21_교재꾸미기]] · 설계: [[교재꾸미기/docs/설계]]

> ⚠ **출시 전 필수: 무료 엔진 → 유료 엔진(Claude API)으로 반드시 바꾼다.** 무료 엔진은 해설을 못 만들고, 돌아간 사진·코드·그림 글자를 자주 틀린다. (설계 D2)

## 개발

처음 한 번: `npm install` (이 폴더에서)

| 명령 | 하는 일 |
|---|---|
| `npm run dev` | 개발 서버 실행 → 브라우저에서 주소 열기 |
| `npm test` | 자동 테스트 (칸 나누기·DRM 감지·테마·워터마크·기기 DB) |
| `npm run e2e` | 빌드 후 실제 브라우저로 PDF 넣기·DRM 거절·테마·워터마크·A4·원문 대조·유료 엔진(가짜 API) 확인 |
| `npm run build` | 타입 검사 + 배포용 파일(`dist/`) |

실제 사진으로 무료 엔진 품질 보기 (교재 사진은 저장소에 넣지 않는다):

```
$env:OCR_PHOTO="사진경로"; npx playwright test ocr-manual
```

### 배포 (폰에서 쓰기)

앱 주소: https://vwvwwv123-droid.github.io/textbook-decorator/ → 폰에서 열고 「홈 화면에 추가」.

이 폴더만 떼어 공개 저장소 `vwvwwv123-droid/textbook-decorator` main에 올리면 GitHub Actions(`.github/workflows/deploy.yml`)가 테스트 → 빌드 → Pages 배포를 한다. 1~2분 뒤 반영.

vault 폴더(`challenge`)에서, 커밋한 뒤:

```
git -c core.quotepath=false subtree split --prefix=교재꾸미기 -b textbook-deploy
git push https://vwvwwv123-droid@github.com/vwvwwv123-droid/textbook-decorator.git textbook-deploy:main
git branch -D textbook-deploy
```

- 공개 저장소다. API 키·교재 사진·교재 본문·개인 정보를 이 폴더에 넣지 않는다.
- 문서와 API 키는 각자 기기에만 저장된다. 주소를 아는 사람도 내 문서는 못 본다.

배포 주소 확인 (손 실행): `$env:LIVE_URL="https://vwvwwv123-droid.github.io/textbook-decorator/"; npx playwright test live-manual`

### 폴더

| 폴더 | 역할 |
|---|---|
| `src/domain/` | 규칙: 칸 나누기, PDF·OCR 줄 → 문단, DRM 감지, 테마, 워터마크, 원문 대조. 화면·저장을 모른다 |
| `src/engine/` | 엔진. `free.ts`(Tesseract, 기본) / `claude.ts`(Claude API, 설정에서 켬, **출시 전 필수**) |
| `src/input/` | 사진 돌리기, PDF 읽기 |
| `src/store/` | 기기 DB(IndexedDB) |
| `src/ui/` | 화면 |
| `e2e/` | 화면 흐름 테스트 |

### 원문 대조가 확인하는 것 (M3)

- 확인함: 엔진이 읽은 글자 → 칸 나누기 → 테마 화면까지 오는 동안 **글자가 바뀌거나 빠지거나 더해지지 않았는지**. 띄어쓰기·줄바꿈·숨은 워터마크는 뺀다.
- 확인 못 함: **엔진이 책을 잘못 읽은 것**(OCR 오타). 원문이 "엔진이 읽은 글자"이기 때문이다. 이건 사람이 사진과 비교해야 한다.

### 유료 엔진 쓰는 법 (M4, 혼자 쓸 때)

1. console.anthropic.com에서 크레딧 충전 → API 키 만들기.
2. 앱 ⚙ 설정 → 엔진 「유료 (Claude API)」, 모델 고르기, 키 붙여 넣기 → 저장.
3. 사진을 넣으면 한 번 요청으로 **받아 적기 + 칸 + 해설**을 받는다. 받아 적기와 칸을 원문 대조로 서로 비교한다(D8).
4. 문서 화면 위쪽과 설정 화면에 쪽당 비용이 나온다 (응답의 실제 토큰 수 × 공식 가격표, `src/domain/cost.ts`).

- 키는 이 기기 브라우저(localStorage)에만 저장된다. **출시할 때는 이 방식을 쓰지 않는다** → 중계 서버(M5).
- 기본 모델은 Opus 5.5. 비용을 줄이려면 설정에서 Sonnet·Haiku로 바꾸고 품질을 비교한다.
- Opus·Sonnet은 거절되면 서버가 다른 모델로 대신 답하게 해 뒀다(`fallbacks: "default"`). Haiku는 이 기능이 없다.
- 테스트는 가짜 API로만 했다. **실제 키로는 아직 한 번도 불러 보지 않았다.**

### 무료 엔진으로 확인한 한계 (2026-12-21)

- 본문 한글은 대부분 읽지만, 휘어진 사진에서는 문단이 잘 안 나뉘고 옆 페이지·여백 잡음이 섞인다.
- 사진이 옆으로 누워 있으면 직접 「↻ 돌리기」를 눌러야 한다.
- 글자 데이터를 처음 한 번 인터넷에서 받는다 (오프라인 OCR은 아직 안 됨).

## 정한 것

| 날짜 | 무엇 | 내용 |
|---|---|---|
| 2026-12-21 | 가능성 확인 | 교재 사진 3장(3.5 일관된 해싱)으로 실험 → 글자 읽기·테마·해설·A4 인쇄 모두 됨 |
| 2026-12-21 | 형태 | PWA (영어공부 앱과 같은 Vite + TypeScript) |
| 2026-12-21 | 개발 순서 | 무료 엔진으로 뼈대 → 유료 엔진 자리 → **출시 전 유료 엔진으로 교체** |
| 2026-12-21 | 대상 | 일단 나 혼자. 출시하다 문제가 생기면 혼자 쓴다 |
| 2026-12-21 | 유출 방지 | 공유 기능 없음, 기기 안에만 저장, 워터마크, DRM 파일 거절 |

## 실험 결과물

2026-12-21 실험 파일(교재 본문이 들어 있음)은 저작권 때문에 이 폴더(git)에 넣지 않았다. 임시 폴더에만 있다.
