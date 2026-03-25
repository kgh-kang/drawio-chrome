# Confluence draw.io Extension

Confluence Cloud 편집 페이지에서 draw.io로 다이어그램을 바로 그리고 삽입할 수 있는 Chrome 확장 프로그램입니다.

> Atlassian Forge 앱으로 공식 배포를 시도했으나 CSP(Content Security Policy) 제한으로 draw.io iframe 삽입이 차단되어, Chrome 확장 프로그램 방식으로 우회 구현했습니다.

---

## 스크린샷

| draw.io 에디터 모달 | 편집 버튼 오버레이 |
|---|---|
| Alt+D로 전체화면 에디터 오픈 | 삽입된 이미지 위에 ✏️ 버튼 표시 |

---

## 기능

- **단축키(Alt+D)** 또는 **확장 아이콘 클릭**으로 draw.io 에디터 모달 오픈
- Ctrl+S로 저장 → PNG 자동 변환 → 클립보드 복사
- Confluence 에디터에 Ctrl+V로 붙여넣기
- 삽입된 다이어그램 이미지 위에 **✏️ 편집 버튼** 자동 표시
- 편집 버튼 클릭 시 기존 XML 불러와서 재편집 가능
- 다이어그램 데이터(XML)는 브라우저 로컬 스토리지에 저장

---

## 설치 방법

Chrome Web Store 미등록 확장이므로 개발자 모드로 설치합니다.

1. 이 저장소를 ZIP으로 다운로드 후 압축 해제
2. Chrome 주소창에 `chrome://extensions` 입력
3. 우측 상단 **개발자 모드** 토글 ON
4. **"압축해제된 확장 프로그램을 로드합니다"** 클릭
5. 압축 해제한 폴더 선택

---

## 사용 방법

1. Confluence 페이지 **편집 모드** 진입
2. `Alt+D` 또는 확장 아이콘 클릭
3. draw.io 에디터에서 다이어그램 작성
4. `Ctrl+S` 저장
5. 우측 하단 **📋 클립보드에 복사** 버튼 클릭
6. Confluence 에디터에서 `Ctrl+V` 붙여넣기

### 재편집

1. Confluence **편집 모드**에서 다이어그램 이미지 위에 마우스 올리기
2. **✏️ 편집** 버튼 클릭
3. 기존 다이어그램이 draw.io에 로드됨

---

## 제한사항

- Chrome 전용 (Firefox 미지원)
- 재편집 데이터는 **로컬 스토리지**에 저장 → 브라우저 데이터 삭제 시 재편집 불가
- 처음 그린 PC에서만 재편집 가능 (다른 PC에서는 새 다이어그램으로 시작)
- Confluence 편집 모드에서만 동작

---

## 기술 스택

- Chrome Extension Manifest V3
- [draw.io embed API](https://www.drawio.com/doc/faq/embed-mode) (postMessage 방식)
- Vanilla JS (프레임워크 없음)

---

## 파일 구조

```
├── manifest.json     # 확장 프로그램 설정
├── background.js     # 아이콘 클릭 → content script 메시지 전달
├── content.js        # Confluence 페이지 주입 스크립트 (단축키, 모달, 편집 버튼)
├── editor.html       # draw.io 에디터 페이지 (확장 내부 페이지)
├── editor.js         # draw.io postMessage 핸들링
└── icon*.png         # 확장 아이콘 (16/48/128px)
```

---

## 왜 Forge 앱이 아닌 Chrome 확장인가

Confluence Cloud는 외부 iframe(`frame-src`) 삽입을 CSP로 차단합니다. Atlassian Forge manifest에서 `frame-src` 허용 설정이 불가능하여, Chrome 확장 프로그램의 별도 페이지 컨텍스트(`chrome-extension://`)를 이용해 우회했습니다.

```
Confluence 편집 페이지 (Atlassian CSP 적용)
  └─ 모달 오버레이
       └─ chrome-extension://ID/editor.html  ← CSP 미적용
              └─ embed.diagrams.net iframe   ← draw.io 정상 동작
```
