# Study Projects Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** PDF 한 권을 원문 순서의 독립 교재로 만들고 단원별 질문·실습·퀴즈·이어보기를 제공한다.

**Architecture:** 브라우저에서 페이지와 목차를 읽어 업로드 전에 범위를 보여준다. Flask는 계정별 비공개 원본과 단원 데이터를 관리하고, 화면에서 한 단원씩 생성을 요청한다. 기존 학습 기록과 출제 대상은 유지한다.

**Tech Stack:** Python 3.12, Flask, Supabase, LangChain ChatUpstage, PDF.js, HTML·CSS·JavaScript

**Spec:** [승인된 설계](../specs/2026-12-16-study-projects-design.md)

## Global Constraints

- 로그인 계정별 격리, POST 요청 CSRF 검사, 저장소의 서버용 키는 브라우저로 전송 금지.
- 한 파일 20MB, 300쪽 이내. 텍스트 PDF만 지원. OCR과 임의 코드 실행 제외.
- 최초 단원 자동 생성. 전체 생성은 사용자 선택 시에만 화면을 열어 둔 동안 순차 실행.
- 학습 완료는 수동 표시. 단원 퀴즈는 처음 요청할 때 최대 3문항 생성하고 독립 검토.
- 기존 세 과목, 대시보드, 학습 서랍, Quiz History와 Muse 기록에 추가하지 않음.
- 기존 solar.chat 사용, Context7에서 ChatUpstage 호출을 확인했다. 설치된 langchain-upstage 0.7.7과 langchain-core 1.9.3을 유지한다. .env와 .github 변경 금지.

## Review Focus

- 다른 계정에서 프로젝트 ID로 접근하면 원본과 단원 정보 모두 차단.
- 일부 스캔 페이지와 파이썬 들여쓰기는 누락 안내 및 원문 대조 제공.
- 중복 요청과 삭제 직후 도착한 응답은 비용 중복과 데이터 복원을 방지.
- 네트워크·할당량 오류는 중단한 단원부터 재개.
- 답안 제출 전 정답 비공개, 잘못된 페이지 번호와 자료 속 명령은 신뢰하지 않음.

---

### Task 1. 프로젝트 보관과 접근 제어

**Files:** supabase/study_projects.sql, study_store.py, study_api.py, web_server.py, test_study.py

**Interfaces:** `register_study(app, protected)`가 /api/study 아래 목록, 생성, 원본 업로드·열람 권한, 이름 변경, 진도, 삭제를 연결한다. `StudyStore(cloud)`는 인증된 세션 소유자로만 조회한다.

- [x] 다른 계정, CSRF, 중복 파일, 삭제 중 재시도 테스트 작성. `assert other.get(url).status_code == 404`, `assert post_without_csrf.status_code == 403`.
- [x] `uv run python -m unittest test_study.StoreTests`로 구현 전 실패 확인.
- [x] study_projects와 study_units에 소유자·프로젝트 복합키 및 단원별 상태를 둔다. 비공개 버킷의 원본 경로는 서버가 발급하고 임시 권한으로 전송한다. 삭제 중 표시 후 원본과 단원을 정리한다.
- [x] 같은 명령으로 통과 확인. 설정 누락 시 기본 앱은 정상이어야 한다. 저장·권한 부분만 별도 변경 단위로 정리한다.

### Task 2. PDF 읽기와 가져오기

**Files:** web/study-pdf.js, web/vendor/pdfjs/, web/study.js, web/index.html, web_server.py, tests/study-pdf.mjs

**Interfaces:** `readStudyPdf(file)` → `{hash,pageCount,units,warnings}`. 각 단원은 제목, 페이지 번호별 텍스트를 가진다.

- [x] 경계 테스트 작성. `assert.equal(result.pageCount,300)`, `assert.rejects(readStudyPdf(tooLarge))`, `assert.ok(result.warnings.length)` 및 목차 없는 PDF·암호·빈 PDF 검사.
- [x] `node --test tests/study-pdf.mjs`로 구현 전 실패 확인.
- [x] PDF.js와 같은 버전의 워커·라이선스를 앱에 포함한다. 물리 페이지, 들여쓰기, 머리글, 목차와 대체 분할을 처리한다. 업로드 전 확인, 중복 선택과 전송 실패 복구를 연결한다.
- [x] 같은 테스트 통과와 실제 브라우저 드롭·원본 페이지 열람을 확인한다. PDF 처리 부분만 별도 변경 단위로 정리한다.

### Task 3. 교재·질문·복습 생성

**Files:** study_lessons.py, study_api.py, study_store.py, test_study.py

**Interfaces:** `build_lesson(unit)` → 설명·카드·도식·실습·근거 쪽, `answer_question(unit, history, question)` → 답과 출처, `build_quiz(unit)` → 검토한 문항 목록. 단원별 lesson, ask, quiz, answer 요청으로 제공한다.

- [x] 테스트 작성. `assert calls == 1`로 재요청 캐시, `assert "correct" not in public_question`, 범위 밖 페이지·삭제된 단원·중단된 생성 검사.
- [x] `uv run python -m unittest test_study.LessonTests`로 실패 확인.
- [x] 생성 버전과 상태에 따라 요청을 선점하고 성공한 결과만 저장한다. 모델 입력은 해당 단원과 최근 대화로 제한한다. 자료 속 지시를 무시하고 출처를 검증한다. 퀴즈 정답은 서버에서만 채점한다.
- [x] 같은 테스트로 통과 확인. 기존 퀴즈와 데이터 격리 확인 후 생성 부분을 별도 변경 단위로 정리한다.

### Task 4. 시안 두 화면과 통합 검증

**Files:** web/index.html, web/app.js, web/study.js, web/study.css, assets/, README.md, test_study.py

**Interfaces:** 학습 메뉴와 별도 Study Projects 영역. 목록 → 단원 → 질문·퀴즈 → 이어보기로 연결한다.

- [x] 빈 목록, 메뉴 전환, 기존 질문 초안 유지, 모바일 넘침, 자동 생성 정지·재개를 확인하는 브라우저 시나리오를 준비한다. 구현 전 메뉴가 없는 상태를 확인한다.
- [x] 책 아이콘, 이어보기, 프로젝트 카드, 검색·정렬과 이름 변경·삭제, 데스크톱 3열 및 모바일 1열 구현.
- [x] 단원 목차, 완료 토글, 출처, 개념 카드, 도식, 실습, 단원 질문과 퀴즈를 연결한다. 수동 요청 우선, 오류 시 정지, 메뉴 이탈 후 새 요청 금지.
- [x] `uv run python -m unittest test_study test_quiz`와 PDF 테스트, PC·모바일 브라우저 시나리오를 통과시킨다. 원본 비교와 다른 계정 접근을 확인하고 실제 서비스와 대체 응답 검증을 구분한다.
- [ ] README에 설정과 변경 이력을 기록한다. 사용자 요청 전 원격 배포하지 않는다.

## 구현 기록

- 1단계 · 계정 격리와 삭제 재시도 테스트 후 저장소 및 API 구현. 실제 비공개 버킷 업로드와 다운로드 바이트 일치 확인.
- 2단계 · PDF.js 판독 경계와 한글 자료 검증. 실제 브라우저에서 드롭과 원본 페이지 이동 확인.
- 3단계 · 출처 범위, 생성 충돌, 정답 비공개, 실패 후 재시도 검증. Solar로 교재와 단원 질문 및 퀴즈 확인.
- 4단계 · 1366px와 390px에서 3열과 1열, 검색, 진도, 초안 유지, 자동 생성 정지 및 재개 확인.
- 추가 요청 · 기본 교재 8개는 원본과 첫 단원을 공유하고 계정 상태만 별도 저장. 개인 업로드와 달리 기본 교재 원본은 수정하거나 삭제할 수 없음.
- 검토 반영 · 늦은 업로드에 대비해 삭제 직후 원본과 단원을 지우고 권한 만료 후 다음 목록 조회에서 잔여 원본 재확인. 자동 생성 선택을 저장하고 완료 표시와 최근 단원 갱신을 분리.
