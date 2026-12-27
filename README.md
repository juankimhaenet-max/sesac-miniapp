# (깃허브 쉽게 배우기 Tool)

(하고 싶은 작업 또는 명령어를 입력하면 명령어의 의미와 실행했을 때 일어나는 변화를 쉬운 비유와 예시로 설명해 준다.)

미니 앱 스타터 템플릿으로 만든 공개 저장소입니다. 만드는 순서는 강의 사이트의 문서 "4일차 미니 프로젝트 1 가이드"와 "5일차 미니 프로젝트 1 가이드"에 있습니다. API 키는 `.env`(내 컴퓨터), GitHub Secrets(AI 코드 리뷰), Streamlit Secrets(배포한 앱, 5일차 전용 키)에만 둡니다. 실명과 연락처는 저장소에 적지 않습니다.

## 공개 URL

(https://sesac-miniapp.vercel.app/)

## 어디서 시작하나

| 시간 | 파일 또는 폴더 | 하는 일 |
|---|---|---|
| 4일차 오전 | `.env.example` | 키 이름만 적힌 본보기 파일입니다. 복사해 `.env` 를 만들고, 키는 `.env` 에만 적습니다. 이 파일의 키 값은 비워 둡니다 |
| 4일차 오전 | `AGENTS.md` | 맨 아래에 README 자동 기록 규칙을 붙입니다 |
| 4일차 오전 | `requirements.md` | 기획 정리, 요구사항 체크리스트, 테스트 입력 4개를 적습니다 |
| 4일차 오전, 오후 | `app.py` | Codex 에 요청해 핵심 기능 2개를 만들고, "바꿀 자리" 주석 세 곳을 내 주제에 맞게 바꿉니다 |
| 읽기만 | `solar.py` | Solar 를 호출하는 chat 함수입니다(2일차 노트북과 같음) |
| 읽기만 | `.github/workflows/ai-review.yml`, `.github/scripts/ai_review.py` | push 할 때마다 바뀐 .py 파일과 `requirements.md` 를 Solar 에 보내 AI 코드 리뷰 댓글을 답니다. 고치지 않습니다 |

## Study Projects · PDF 학습

웹 앱에서 Google 로그인 후 왼쪽 책 아이콘을 엽니다. 기본 교재 10권의 첫 단원은 바로 볼 수 있습니다. 각 교재의 원본 안내는 1쪽에 있고 학습 목차는 2쪽부터 시작합니다. 기본 교재는 공통으로 제공하며 진도, 질문, 퀴즈 결과는 계정별로 분리합니다.

- 새 프로젝트에서 텍스트 PDF 한 개를 선택하세요. 20MB·300쪽까지 지원하며 스캔본은 먼저 문자 인식이 필요합니다. 누락 쪽과 코드 들여쓰기는 원본으로 확인하세요.
- 첫 단원과 선택한 단원만 기본으로 생성합니다. 전체 생성을 켜면 교재를 열어 둔 동안 순서대로 처리합니다. 질문과 단원 텍스트는 Solar로 전달되며 AI 사용량이 발생합니다.
- 단원 완료는 직접 표시합니다. 실습 코드는 실행하지 않으며 복습 퀴즈는 제출 후 정답과 해설을 보여 줍니다. 기본 과목 기록과 Muse에는 합산하지 않습니다.
- 다른 환경에서 설치할 때는 기존 Supabase 설정 후 [전용 SQL](supabase/study_projects.sql)을 실행하고 `uv run python main.py`로 시작합니다. 개인 PDF는 비공개 버킷에 저장합니다. 기본 교재의 계정별 상태는 기존 저장소의 별도 `study.` 접두어로 구분합니다.

## 제출할 내용

아래 칸을 내 말로 채웁니다. 12-07(월) 마감 점검 전에 채워 push 하고, 12-08(화)까지 보완합니다.

### 주요 기능

하고 싶은 작업을 입력하면 필요한 순서와 각 단계의 원리를 쉬운 비유와 예시로 설명합니다.  
Git 명령어를 입력하면 명령어·옵션의 의미와 실행 후 달라지는 점을 쉬운 비유와 예시로 설명합니다.
명령어를 직접 실행하지 않고 설명을 제공하므로, 실행 전에 동작을 이해하는 데 활용할 수 있습니다.

### 시스템 구조

| 파일 | 역할 |
|---|---|
| `app.py` | 두 기능의 입력칸·버튼·답변 화면을 만들고, 기능별 설명 지침과 빈 입력·오류 처리를 담당합니다. |
| `solar.py` | `chat()` 함수로 Solar API에 요청을 보내고 응답을 받습니다. |
| `main.py` | Vercel에서 기존 Streamlit 앱을 실행하는 ASGI 진입점입니다. |
| `requirements.md` | 앱의 기획, 요구사항 체크리스트, 테스트 입력과 확인할 점을 정리합니다. |
| `test_app.py` | 기능을 테스트하고, 직접 받은 답변을 Solar가 평가하도록 합니다. |
| `test_log.md` | 자동 평가 결과를 실행 날짜·시각과 함께 누적 저장합니다. |
| `pyproject.toml`·`uv.lock` | 필요한 패키지와 버전, Vercel 실행 진입점을 관리합니다. |
| `README.md` | 앱 설명, 테스트 결과, 수정 이력을 기록합니다. |
| `.vercelignore` | `.env` 등 배포에서 제외할 파일을 지정합니다. |

### 핵심 코드 원리

| 설정 | 현재 값 | 영향 |
|---|---|---|
| `MODEL` | `solar-mini-4` | 답변을 생성할 모델을 선택합니다. |
| `TEMPERATURE` | `0.3` | 답변의 무작위성을 낮춰 같은 입력에 비교적 일관되게 답하도록 합니다. |
| `MAX_TOKENS` | `2200` | 생성할 답변의 최대 길이를 제한합니다. 너무 작으면 설명이 중간에 잘릴 수 있습니다. |

빈 입력은 text.strip() 또는 command.strip()으로 검사합니다. 빈 문자열이나 공백만 있으면 입력 안내를 표시하고 Solar를 호출하지 않습니다. 해당 기능의 이전 답변도 제거해 다시 나타나지 않게 합니다.

API 호출은 공통 함수 run_feature()에서 처리합니다. 키가 없으면 경고를 표시하고 호출을 중단합니다. 호출 중에는 대기 표시를 보여 주며, 실패하면 인증 오류·권한 오류·요청 제한·연결 실패 등에 맞는 한국어 안내를 표시합니다. 응답 구조가 예상과 달라도 오류 안내를 보여 주고, 실패한 새 요청 대신 이전 답변이 표시되지 않도록 처리합니다.

### 테스트 결과

`requirements.md` 의 테스트 입력 4개를 앱에 하나씩 넣고 확인할 점마다 예, 아니요를 적습니다.

| 번호 | 입력 | 확인할 점 | 결과(예, 아니요) |
|---|---|---|---|
| 1 | GitHub에 연결된 프로젝트에서 README.md 수정 내용 올리기 | 답변이 비어 있지 않음 / 단계별 순서와 이유 / 쉬운 비유와 명령어 예시 / 커밋과 푸시 구분 | 예 / 예 / 예 / 예 |
| 2 | `git add .` | 현재 폴더·하위 폴더 변경의 스테이징 설명 / `.`의 의미 / 쉬운 비유·예시 / 커밋·GitHub 업로드와 구분 | 예 / 예 / 예 / 예 |
| 3 | 빈 입력 및 공백만 입력 | 입력 안내 표시 / Solar 미호출 / 새 답변 미생성 | 예 / 예 / 예 |
| 4 | 오늘 저녁에 먹을 김치찌개 레시피를 알려 주세요. | 앱의 주제 안내 / Git·GitHub 관련 입력 요청 / 레시피 및 억지 연결 없음 | 예 / 예 / 예 |

2026-12-04 배포 앱에서 두 기능에 직접 입력해 확인했습니다. 빈 입력·공백의 Solar 미호출은 관련 자동 테스트 3개로 추가 확인했으며 모두 통과했습니다.

다만 배포 화면에서는 빈 입력 제출 후 이전 명령어 답변이 남아 보이는 현상을 관찰했습니다. 새 답변은 생성되지 않았지만, 이전 결과를 화면에서 지우는 동작은 추가 확인이 필요합니다.

### 자가 채점

`requirements.md` 의 요구사항 체크리스트를 앱에서 직접 눌러 보고 항목마다 예, 아니요로 확인합니다.

- 요구사항 체크리스트 (9)개 중 (9)개가 예입니다
- 안 된 항목: (없음)

### AI 코드 리뷰로 고친 점

- 지적: 리뷰를 검증하던 중, 화면 재실행 시 답변이 사라지는 문제를 확인했습니다.
- 고친 점: 답변을 세션에 보관해 입력 변경·화면 재실행 후에도 유지하고 새 답변으로 교체하도록 수정했습니다. 빈 입력 제출이나 API 호출 실패 시 저장된 이전 답변을 제거하고 관련 테스트를 추가했습니다. 다만 배포 화면에서 이전 답변이 남아 보이는 현상은 추가 확인이 필요합니다.
- 반영한 commit: `리뷰 반영: 답변을 세션에 유지하고 빈 입력과 호출 실패 시 이전 결과를 제거했습니다`

## 제출 전 확인

마친 항목은 `[ ]` 안에 알파벳 `v` 를 적어 `[v]` 로 바꿉니다.

- [v] `requirements.md` 에 기획 정리, 요구사항 체크리스트, 테스트 입력 4개를 적었습니다
- [v] 핵심 기능 2개가 앱에서 동작합니다
- [v] 테스트 입력 4개의 결과를 "테스트 결과"에 적었습니다
- [v] 요구사항 체크리스트로 자가 채점해 몇 개 중 몇 개가 예인지와 안 된 항목을 적었습니다
- [v] AI 코드 리뷰의 지적 하나 이상을 반영하고 "AI 코드 리뷰로 고친 점"에 적었습니다
- [v] 주요 기능, 시스템 구조, 핵심 코드 원리를 적었습니다
- [v] 아래 "프롬프트와 수정 이력" 표에 기록이 쌓였습니다
- [v] 저장소에 API 키, 실명, 연락처가 없습니다
- [v] commit 하고 push 했습니다

## STEP 2 기법 적용

AI 호출은 `solar.py`의 `chat()`에서 LangChain의 `ChatUpstage`를 사용하도록 변경했습니다. 각 기능은 이 함수를 통해 Solar에 메시지를 전달하고 답변을 받습니다.

### 컨텍스트 엔지니어링

- **적용한 곳:** `python_helper.py`의 `explain_python()`
- **적용한 내용:** 후속 질문을 보낼 때 원본 코드와 최초 해설을 유지하고, 이후 대화는 최근 12개 메시지만 골라 함께 전달합니다. 시스템 지침, 원본 코드, 이전 대화, 새 질문을 역할별 메시지로 구성합니다.
- **달라진 점:** 사용자가 같은 코드를 다시 붙여넣지 않아도 이어서 질문할 수 있습니다. 대화가 길어져도 이전 메시지를 무제한으로 보내지 않도록 했습니다. 다만 메시지 수를 제한한 것이므로 전체 토큰 수를 고정한 것은 아닙니다.
- **사용 예:** `enumerate`의 해설을 받은 뒤 “번호를 1부터 시작하려면?”이라고 질문하면 처음 입력한 코드와 이전 설명을 기준으로 답합니다.

### 프롬프트 엔지니어링

- **적용한 곳:** `app.py`의 `SYSTEM_PROMPT`·`COMMAND_SYSTEM_PROMPT`와 이를 사용하는 `feature_1()`·`feature_2()`, `python_helper.py`의 `PYTHON_PROMPT`와 `explain_python()`
- **적용한 내용:** AI의 역할을 입문자용 한국어 학습 도우미로 지정하고, 기능별 답변 구성·분량·주제 밖 입력 처리·주의사항을 지시했습니다. Git은 커밋과 푸시의 차이를 설명하도록 하고, 파이썬은 코드를 실행한 것처럼 답하지 않도록 했습니다.
- **달라진 점:** 자유로운 긴 답변 대신 의미나 원리, 쉬운 비유, 사용 예시를 중심으로 설명하도록 유도합니다. 주제와 관계없는 입력에는 해당 학습 내용을 입력하도록 안내합니다. 생성형 AI 응답이므로 매번 지침을 완벽하게 지킨다고 보장하지는 않습니다.

현재의 Markdown 제목 지시는 프롬프트 엔지니어링에 해당합니다. JSON 스키마나 Pydantic으로 응답을 검증하는 구조화 출력은 별도로 구현하지 않았습니다.

## 학습 위키

스터디 프로젝트의 기본 교재에서 ‘학습 위키’를 선택하면 모델이 필요할 때 search_wiki 도구로 개념을 찾습니다. 참고 문서 링크에서 원본 노트의 출처를 확인할 수 있습니다. [별도 위키 저장소](https://github.com/juankimhaenet-max/sesac-llm-wiki)의 wiki/를 복사한 시점의 내용을 사용합니다.

## RAG 적용

- 적재한 문서: 기본 교재 2·3·6·7·8·9·10·11·12·13일차의 추출 원문 10개(`data/instep_day*.txt`)
- 청크 개수: 총 308개(일차 순서대로 58, 31, 31, 26, 31, 24, 24, 24, 25, 34개)
- 적재: `uv run python study_rag.py`로 페이지 안의 빈 줄을 기준으로 문단을 나누고 교재별로 번호를 매긴다. Upstage 임베딩을 8비트로 양자화해 Supabase learning_workspaces의 공개 교재 전용 영역에 원문과 저장한다.
- 검색: 스터디 프로젝트에서 기본 교재를 열고 질문 범위를 선택한다. 서버에서 코사인 유사도 상위 5개를 찾아 Solar에 전달하고 인용된 문단을 최대 2개까지 원문으로 표시한다. 일반 질문과 개인 PDF는 기존 단원 질문을 사용한다.
- 막힌 곳: 모델이 문단 대신 교재 UUID를 반환해 검색 결과에만 임시 번호를 매기고, 응답 번호를 검증한 뒤 서버에서 원문을 연결했다.
- 실행 화면: 로컬 앱에서 11일차 LangGraph의 교재 전체를 선택해 확인했다.

![답이 있는 질문 1 - State](images/rag-q1.png)

![답이 있는 질문 2 - Node](images/rag-q2.png)

![답이 없는 질문 - 수료생 평균 연봉](images/rag-q3.png)

## 프롬프트와 수정 이력

Codex 가 파일을 바꿀 때마다 아래 표에 한 줄씩 더합니다(AGENTS.md 의 README 자동 기록 규칙).

| 날짜 | 받은 요청 | 바꾼 파일 | 바꾼 내용 |
|---|---|---|---|
| 2026-12-04 | 기획을 바탕으로 요구사항 체크리스트와 테스트 입력 4개 작성, 앱 코드 수정 제외 | requirements.md, README.md | 예·아니요로 확인할 체크리스트 9개와 유형별 테스트 입력 및 확인할 점 작성, 수정 이력 기록 |
| 2026-12-04 | 핵심 기능 1을 예시 기능 자리에 구현하고 관련 체크리스트 충족 | app.py, test_app.py, README.md | Git·GitHub 작업의 순서·원리·쉬운 비유·명령어 예시를 설명하도록 변경하고 빈 입력·결과 표시·호출 실패 테스트 추가 |
| 2026-12-04 | AI 코드 리뷰를 검증하고 필요한 개선 반영 | app.py, test_app.py, README.md | 세션에 답변을 유지하고 새 답변으로 교체하며 빈 입력·호출 실패 시 이전 결과를 제거하도록 수정하고 회귀 테스트 추가 |
| 2026-12-04 | 변경 내용을 한국어 메시지로 커밋하고 비밀정보를 제외해 푸시 | README.md | AI 코드 리뷰 반영 커밋 메시지 기록 |
| 2026-12-04 | 기능 1을 유지하며 핵심 기능 2 구현 | app.py, test_app.py, README.md | Git 명령어의 의미·상태 변화·비유·예시 설명과 별도 입력·답변 영역을 추가하고 답변 유지·교체·빈 입력·호출 실패 테스트 추가 |
| 2026-12-04 | 요구사항의 입력으로 기능 함수를 직접 호출하고 Solar 판정 표를 출력·누적 기록 | test_app.py, test_log.md, README.md | 빈 입력을 제외한 3개 입력의 자동 판정 실행과 한국 시각을 포함한 로그 추가, README에는 수정 이력만 기록 |
| 2026-12-04 | Vercel에 배포하고 접속 링크 제공 | main.py, pyproject.toml, .vercelignore, README.md | 기존 화면을 유지하는 ASGI 진입점과 배포 설정 추가, 비밀정보와 테스트 파일 배포 제외 |
| 2026-12-08 | 코드 데스크 디자인을 적용하고 한 화면에서 입력과 답변 확인 | app.py, desk_layout.py, assets/, .streamlit/config.toml, test_app.py, test_desk_layout.py, README.md | 어두운 작업대와 기능 선택 메뉴, 나란한 입력·답변 배치, 긴 답변의 항목·페이지 전환과 원문 저장 추가, 기존 기능 회귀 검사 |
| 2026-12-08 | 메인 중복 제목 제거, 움직이는 GitHub 로고, 화면 약 125% 확대 | app.py, assets/desk.css, .streamlit/config.toml, test_app.py, README.md | 제목을 사이드바로 모으고 고양이 로고 애니메이션 및 큰 글자·컨트롤 적용, 모션 줄이기 설정 지원 |
| 2026-12-08 | 핵심 설명을 가급적 1페이지, 길어도 1~2페이지로 간결하게 정리 | app.py, desk_layout.py, test_desk_layout.py, README.md | 핵심 항목의 길이와 중복 설명을 제한하고 명령어 의미·변화를 통합, 과도한 목록 페이지 분할 완화 및 짧은 답변 회귀 검사 |
| 2026-12-08 | 설명 3개를 카드로 동시에 표시하고 질문 영역 폭을 절반으로 축소 | app.py, assets/desk.css, test_app.py, README.md | 항목 선택·페이지 전환을 제거하고 답변 카드 3개를 세로로 배치, 질문 열을 절반으로 줄여 답변 공간 확보 |
| 2026-12-08 | 첨부 심볼을 원형 테두리로 정리해 사이드바 상단 중앙 배치 및 폭 축소 | app.py, assets/desk.css, assets/learning-symbol.png, README.md | 원본 심볼을 원형 배지로 표시하고 제목 중앙 정렬, 사이드바 폭을 240px에서 200px로 축소 |
| 2026-12-08 | 앱 자료와 디자인 레퍼런스로 약 7장의 반응형 HTML 발표 제작 | presentation/ | 페이퍼로지 폰트, 생성 이미지, 기능·구조·검증 설명, Chart.js와 마우스 반응을 적용한 발표 및 오프라인 HTML 제작 |
| 2026-12-08 | 발표 글자 확대, 실제 앱 캡처 추가, 채우기·단계 순환·자동 발표 적용 | presentation/ | 실제 Solar 응답 화면을 포함해 8장으로 확장, 1.5초 단계 시연과 자동 발표·일시정지 및 숫자·차트 효과 추가 |
| 2026-12-08 | 모션 레퍼런스를 참고해 슬라이드 강조 효과와 15초 영상 제작 | presentation/ | UI 형태 변환 MP4, 부드러운 장 전환·카드·연결선·밑줄 모션, 영상 재생과 모션 조절 및 오프라인 파일 갱신 |
| 2026-12-08 | 마지막 슬라이드에 영상 추가 | presentation/ | 마지막 장에서도 15초 모션그래픽 영상을 재생하도록 버튼 추가 |
| 2026-12-08 | 5번 슬라이드 예시 화면 비율 수정 | presentation/ | 캡처 원본 1366×900 비율을 유지하고 고정 높이로 생기던 좌우 여백 제거 |
| 2026-12-08 | 마지막에 영상이 직접 재생되는 슬라이드 추가 | presentation/ | 마지막 장의 영상 버튼을 제거하고 진입 시 영상이 재생되는 9번 슬라이드 추가 |
| 2026-12-08 | 1·8번 슬라이드 이미지와 배경 경계 정리 | presentation/ | 생성 이미지 가장자리에 부드러운 마스크를 적용해 검은 배경과 자연스럽게 연결 |
| 2026-12-08 | 영상 장을 마무리 앞에 옮기고 특별 영상 제목 적용 | presentation/ | 8번에 발표 내용을 담은 15초 특별 영상, 9번에 마무리 배치 |
| 2026-12-08 | 5번 예시 화면을 왼쪽으로 옮기고 설명 간격 축소 | presentation/ | 캡처를 왼쪽 정렬하고 설명을 바로 옆 18px 간격으로 배치 |
| 2026-12-08 | 5번 슬라이드 여백과 배치 균형 개선 | presentation/ | 화면 비율을 유지하며 캡처를 확대하고 설명 열을 남은 폭에 맞춰 확장, 제목·본문 크기 조정 |
| 2026-12-08 | 발표 사이트를 Vercel miniapp01_ppt 프로젝트로 배포 | presentation/ | 발표용 정적 파일을 Vercel Production으로 배포 |
| 2026-12-10 | Context7 최신 문서를 참고해 Solar 호출을 LangChain으로 전환 | solar.py, test_solar.py, pyproject.toml, uv.lock, README.md | ChatUpstage.invoke 사용, 기존 응답 형식·오류 안내 유지 및 연동 테스트 추가 |
| 2026-12-10 | 향후 기능 개발에도 LangChain 최신 공식 문서를 따르도록 지침 반영 | AGENTS.md, README.md | Context7 문서 확인, 공식 공급자 연동, 의존성 호환성과 관련 테스트 원칙을 앱 전용 개발 지침으로 명시 |
| 2026-12-10 | 사이드바를 파이썬·git,github 작업순서·git 명령어 순으로 변경 | app.py, test_app.py, README.md | 메뉴 이름과 순서를 변경하고 파이썬은 준비 화면만 추가, 기존 Git 기능 유지 |
| 2026-12-10 | 파이썬 코드·키워드 해설과 이어서 질문, 클립보드 검색 구현 | app.py, python_helper.py, test_python_helper.py, test_app.py, README.md | 의미·비유·예시 해설과 원본을 유지하는 후속 대화, 버튼 클릭 시 클립보드 검색 및 권한 실패 안내 추가 |
| 2026-12-10 | 세 기능의 필수 예시와 로컬 검색 기록 보관 | app.py, python_helper.py, learning_examples.py, learning_store.py, test_learning_store.py, test_app.py, test_python_helper.py, .gitignore, .vercelignore, requirements.md, README.md | 분야별 원클릭 예시와 저장한 검색, SQLite 결과 재사용·화면 복원 및 모델·프롬프트 변경 시 무효화 추가 |

## 로컬 학습 기록

- 파이썬은 코드·키워드를 의미, 비유, 사용 예시로 설명하고 같은 코드에 이어서 질문할 수 있습니다. 코드는 직접 실행하지 않으며 출력은 예상값입니다.
- 클립보드는 ‘복사 내용 붙여넣고 검색하기’를 누를 때만 읽습니다. 검색한 입력은 Solar에 전달됩니다. 권한이 차단되면 입력창에 직접 붙여넣을 수 있습니다.
- 세 기능에 분야별 필수 예시와 예시 찾기, 저장한 검색 구역이 있습니다. 예시 버튼을 누르면 바로 해설을 요청하거나 저장된 답변을 불러옵니다.
- 성공한 해설과 마지막 화면·파이썬 대화는 `.local/learning.sqlite3`에 저장합니다. 새 세션에서는 마지막 화면을 복원하고 같은 요청은 API를 다시 호출하지 않습니다. 실패한 요청은 캐시에 저장하지 않습니다.
- 모델·생성 설정·프롬프트·호출 코드가 바뀌면 이전 버전의 답변을 재사용하지 않습니다.
- `.local/`은 Git과 Vercel 업로드에서 제외합니다. 로컬 저장은 앱 실행 컴퓨터의 저장소이며, 클라우드에서 사용자별 영구 보관·다른 기기 동기화를 제공하는 로그인 기능은 아직 구현하지 않았습니다.
- 확인: `uv run python -X utf8 -m unittest test_learning_store test_python_helper test_app test_solar test_desk_layout -q` — 모의 응답 기반 35개 통과. 파이썬 해설과 후속 질문은 실제 Solar 응답도 브라우저에서 확인했습니다.


## Google 로그인과 클라우드 학습 기록

기본 실행은 Google 로그인 필수입니다. 로그인 계정의 검색 결과·마지막 화면·파이썬 대화를 Supabase에 보관해 다른 기기에서도 이어서 볼 수 있습니다. 계정 변경 시 화면 상태를 초기화하며, DB 오류 시 로컬 저장으로 전환하지 않습니다. 기존 로컬 기록은 자동 업로드하지 않습니다.

직접 설정할 항목과 확인 절차: [설정 안내](docs/cloud-setup.md). SQL은 `supabase/schema.sql`, 비밀값 없는 양식은 `.streamlit/secrets.example.toml`입니다. 실제 Google/Supabase 비밀값은 Streamlit Secrets에만 넣습니다. 앞선 로컬 저장 설명은 `LEARNING_LOCAL_MODE=true`로 명시한 개발 모드에 적용됩니다.

| 날짜 | 받은 요청 | 바꾼 파일 | 바꾼 내용 |
|---|---|---|---|
| 2026-12-10 | Google 로그인과 Supabase 무료 구성으로 계정별 기록 및 기기 간 복원 | learning_auth.py, cloud_store.py, learning_store.py, app.py, python_helper.py, learning_examples.py, test_cloud_learning.py, test_app.py, test_python_helper.py, test_learning_store.py, pyproject.toml, uv.lock, supabase/schema.sql, .streamlit/secrets.example.toml, docs/cloud-setup.md, requirements.md, README.md | 로그인 필수 화면·계정별 저장·세션 격리·DB 장애 시 로컬 전환 방지와 직접 설정 안내 추가 |

검증: 계정별 클라우드 저장 계약·기존 학습 기능 테스트 36개 및 타입 검사 통과. 실제 Google OAuth와 Supabase 연결, 두 기기 로그인 검증은 외부 설정 후 진행해야 합니다.

| 2026-12-10 | Google·Supabase 설정값을 직접 연결하고 로컬 로그인 확인 | .streamlit/secrets.toml(업로드 제외), README.md | 비밀값 비공개 저장, Supabase 테이블 HTTP 200 확인, 오래 실행된 앱 서버 재시작 후 Google 로그인 화면 확인 |

로그인 실확인: 2026-12-10 로컬에서 Google 계정 선택·기본 프로필 동의 후 인증된 학습 화면, 로그아웃 버튼과 저장한 검색 영역을 확인했습니다. 첫 통신 시간 초과는 재시도로 해소됐습니다. 외부 Streamlit 배포와 다른 기기 검증은 아직 수행하지 않았습니다.

| 2026-12-10 | 배포 앱의 자연스러운 Google 로그인 화면과 실제 연결을 확인하고 커밋·푸시 | learning_auth.py, test_cloud_learning.py, README.md | 중앙 로그인 카드와 학습 기능 안내, 설정 장애 시 사용자 안내 및 비활성 버튼, 배포 환경 Google 콜백·Secrets 연결 |

배포 연결 확인: 기존 Solar 설정을 유지한 채 Streamlit Secrets에 배포용 인증·저장소 설정을 저장하고 Google에 배포 콜백을 등록했습니다. 사용자가 실제 배포 앱의 로그인 성공을 확인했습니다. 관련 자동 테스트 45개와 타입 검사를 통과했습니다. Google OAuth는 기존 Testing 공개 범위를 유지합니다.

| 2026-12-10 | 승인한 다크모드 시안 적용 및 아이콘 메뉴를 기본 접힘으로 변경하고 리팩토링 메시지로 커밋·푸시 | app.py, study_layout.py, python_helper.py, learning_auth.py, assets/desk.css, assets/login-cat-stairs.png, .streamlit/config.toml, 관련 테스트, requirements.md, README.md | 중앙 해설 카드·우측 예시와 기록·하단 질문바, 펼칠 수 있는 아이콘 메뉴, 고양이 계단 다크 로그인 화면 적용 및 기존 학습·인증·기록 동작 유지 |

디자인 검증: 실제 로컬 화면에서 기본 80px 아이콘 메뉴와 펼친 240px 메뉴, 로그인·로그아웃 및 계정 기록 복원, 하단 질문바의 Ctrl+Enter 전송과 실제 Git 명령어 해설·저장을 확인했습니다. 파이썬은 하단의 ‘같은 코드에 이어서 질문’ 스위치를 끄면 새 코드 해설을 시작합니다. Google OAuth는 Testing 상태를 유지합니다.

로그인 이미지: assets/login-cat-stairs.png. 첨부된 고양이·은색 Git 계단 이미지를 내장 이미지 생성 도구로 배경 투명화해 사용했습니다. 생성 지시: 고양이·계단·크롬 Git 연결선을 보존하고 검은 배경과 반사 바닥을 제거해 다크 배경에 합성 가능한 이미지로 제작.

검증: 관련 자동 테스트 45개와 변경 파일 타입 검사 통과. 별도 로컬 실행의 Agent API에서도 메뉴 전환·접기 동작이 ready 상태이며 예외가 없음을 확인했습니다.

| 2026-12-10 | 컴팩트 질문바와 접을 수 있는 우측 패널 적용 | app.py, python_helper.py, study_layout.py, assets/desk.css, test_learning_store.py, README.md | 질문 모드·붙여넣고 바로질문·전송을 질문바 안으로 정리하고 우측 패널은 기본 접힘·펼침 폭 420px로 변경; 사용자 요청으로 테스트·브라우저 검증 생략 |

| 2026-12-14 | README에 STEP 2 기법 적용을 정리하고 main에 커밋·푸시 | README.md | ChatUpstage 호출 경로와 프롬프트·컨텍스트 엔지니어링의 적용 위치, 구현 내용, 달라진 점 및 사용 예를 추가 |

## HTML 웹 앱 · Vercel

기존 Streamlit 앱은 그대로 사용할 수 있습니다. 새 웹 화면은 HTML·CSS·JavaScript이며, 같은 Python 학습 함수와 `solar.chat()` → LangChain `ChatUpstage`를 사용합니다.

- 로컬 실행: `uv run python main.py` → http://localhost:8502
- 로그인: Authlib가 Google OIDC 토큰·state·nonce를 검증하고 HttpOnly 세션을 발급합니다. Google OAuth는 기존 Testing 상태입니다.
- 기록: 기존 Google 고유 ID 해시와 함수 캐시 서명을 유지해 같은 Supabase 계정 기록을 이어서 사용합니다. 클라우드 오류 시 공용 로컬 DB로 전환하지 않습니다.
- 화면: `web/index.html`, `web/app.css`, `web/app.js`. 기본 접힘 메뉴, 우측 예시·학습 기록, 컴팩트 질문창과 클립보드 질문, 파이썬 후속 대화, Markdown 저장을 제공합니다.
- 서버: `web_server.py:create_app()`이 로그인·질문·기록 API를 처리합니다. `web_features.py`는 고정된 원본 파일에서 학습 함수와 설정만 가져와 Streamlit 화면 실행 없이 재사용합니다. 사용자 코드는 실행하지 않습니다.
- 서버 환경 변수: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `UPSTAGE_API_KEY`, `APP_URL`. 실제 값은 Vercel 환경 변수에만 설정합니다. 로컬은 기존 `.streamlit/secrets.toml`과 프로세스 환경 변수를 사용하며 `.env`는 읽지 않습니다.
- Google 승인 리디렉션 URI에 `APP_URL/oauth2callback`을 등록해야 합니다. 로컬은 `http://localhost:8502/oauth2callback`입니다.
- 배포 준비: `uv run python deployment/prepare.py`. `.local/vercel-web`에 허용 목록의 소스와 웹 전용 의존성만 복사합니다. 해당 폴더에서 기존 `sesac-miniapp` 프로젝트로 배포합니다. `.env`, Streamlit Secrets, 로컬 DB 및 발표자료는 복사하지 않습니다.
- 관련 검증: `uv run python -m unittest test_web -q`, `node --check web/app.js`.

| 2026-12-14 | 기존 디자인·기능을 유지한 HTML·CSS·JavaScript 화면과 Vercel 배포 요청 | main.py, web_server.py, web_features.py, web/, deployment/, assets/*.webp, pyproject.toml, uv.lock, test_web.py, README.md | Flask·Authlib 로그인 및 CSRF 보호 API, 기존 ChatUpstage 함수·계정별 Supabase 기록 재사용, 반응형 다크 화면과 안전한 배포 허용 목록 추가 |

웹 전환 검증(2026-12-14): 관련 자동 테스트 11개 및 JavaScript 구문 검사 통과. Vercel에서 실제 Google 로그인, 기존 enumerate·git add . 기록 복원, 파이썬 후속 질문과 Git 명령·작업순서의 Solar 답변 생성 및 저장을 확인했습니다. 1440×900 화면에서 해설 카드 3개와 질문창이 배치되고 페이지 가로 넘침이 없음을 확인했습니다. 비밀 값은 배포 소스 허용 목록에 포함되지 않으며 Google OAuth Testing 상태는 유지합니다.

## 개발자 의견 메일 설정

Resend에서 발신 도메인을 인증하고 메일 발송 권한이 있는 API 키를 만듭니다. Vercel 프로젝트의 Production 환경 변수에 키를 `RESEND_API_KEY`로, 인증된 도메인의 발신 주소를 `FEEDBACK_FROM_EMAIL`로 등록합니다. 발신 주소 예시는 `INSTEP <feedback@example.org>`입니다.

환경 변수를 저장한 뒤 운영 배포를 다시 실행합니다. Google 로그인 후 의견 팝업에서 테스트 메시지를 한 번 보내고, 앱의 성공 메시지와 개발자 Gmail 수신함을 확인합니다.

## GitHub 자동 배포

Vercel `sesac-miniapp` 프로젝트는 이 저장소의 `main`에 연결합니다. 코드 수정 후 main에 커밋·푸시하면 자동으로 빌드·배포합니다. 배포 주소는 https://sesac-miniapp.vercel.app/ 입니다.

Vercel 설정은 Root Directory `deployment`, 루트 밖 소스 포함 활성화, Framework `Flask`입니다. `deployment/vercel.json`의 빌드 명령이 `prepare.py --git`을 실행해 공통 원본에서 웹 실행 파일과 정적 파일만 복사합니다. 웹 전용 의존성을 사용하므로 Streamlit 패키지를 웹 서버에 포함하지 않습니다. 자동 배포 시 `.local` 폴더나 수동 배포 결과를 커밋할 필요가 없습니다. API 키·Google 로그인·Supabase 비밀 값은 기존 Vercel Production 환경 변수를 사용합니다.

| 2026-12-14 | main에 커밋·푸시하면 Vercel에 자동 배포되도록 연결 | deployment/prepare.py, deployment/main.py, deployment/vercel.json, README.md 및 이전 웹 전환 파일 | 기존 프로젝트의 GitHub 연결과 main 자동 배포를 구성하고 웹 전용 빌드를 추가 |

| 2026-12-14 | 인증 후 기존 Vercel 프로젝트의 GitHub 연결과 자동 배포 확인 | README.md | main 저장소 연결 및 루트 밖 소스 변경도 빌드하도록 설정하고 Git 푸시로 배포를 확인 |

| 2026-12-14 | 왼쪽 사이드바의 기존 아이콘을 기능별 라인 아이콘으로 변경 | web/index.html, web/app.css, README.md | 상단 고양이 심볼을 메뉴 토글로 교체하고 파이썬·작업순서·명령어·로그아웃을 SVG로 통일; 기능별 포인트 색상과 선택·호버 상태 적용 |

| 2026-12-14 | X 레퍼런스의 UI·모션을 참고해 어두운 계열로 전면 개편 | web/index.html, web/app.css, web/app.js, README.md | 짙은 네이비 배경, 유리 패널·메뉴 선택 캡슐·상태 표시 변형·짧은 해설 등장 효과와 다크 로그인 화면 적용; 기존 인증·LangChain·학습 기록 경로 유지 |

모션 참고: https://x.com/motion_conquest/status/2103510103622308152 의 영상과 공개 프롬프트에서 재질·전환 원리를 참고했습니다. 앱에서는 CSS backdrop-filter와 SVG, DOM 전환으로 구현하며 원본 영상의 WebGL 광학 굴절이나 음악·자동 시연은 포함하지 않습니다. 움직임 줄이기 설정에서는 장식 애니메이션과 전환을 중지합니다.

프런트엔드 개편 확인: 기존 기능 테스트 11개와 JavaScript 구문 검사 통과. 로컬 Google 로그인·계정 기록 복원, Git 저장 답변 표시, 메뉴 캡슐 이동(116px), 패널 접기·펼치기, 완료 상태 전환을 실제 브라우저에서 확인했습니다. 1440px·390px 너비에서 안정된 레이아웃의 가로 넘침이 없고 질문창이 화면 안에 있음을 확인했습니다. 배포·커밋·푸시는 이번 수정에 포함하지 않았습니다.

| 2026-12-14 | 기본 색감을 검정·흰색·회색으로 바꾸고 남색은 포인트만 사용 | web/app.css, web/index.html, README.md | 배경·유리 패널·본문·버튼·상태 색상을 무채색으로 통일하고 선택 메뉴 캡슐에만 남색 적용; 기존 레이아웃과 모션 유지 |

| 2026-12-14 | 무채색을 유지하며 레퍼런스처럼 필요한 곳에 glass 재질 보강 | web/app.css, web/app.js, README.md | 메뉴·질문창·보조 패널·로그인 버튼에 명도 차이·반사 림·투명 표면과 포인터 반사광 추가; 해설은 불투명 표면으로 가독성 유지, 움직임 줄이기·터치 환경에서는 반사광 추적 중지 |

| 2026-12-14 | 사이드바 문양을 버튼 정중앙에 정렬하고 glass 효과 강화 | web/app.css, web/index.html, README.md | 접힘 메뉴·모바일의 아이콘 중앙 정렬, 로그아웃 문양의 시각 중심 보정, 유리 패널의 반사광·림·배경 명도와 깊이 강화; 무채색·남색 포인트 유지 |

| 2026-12-14 | 배경과 입력창·도구를 구분하도록 명암 조절 | web/app.css, README.md | 배경을 어둡게 하고 질문창·보조 패널·해설 카드의 명도를 단계별로 분리; 입력 안내·검색창·버튼 대비 및 glass 반사 유지 |

| 2026-12-14 | 배경을 이전 밝기로 복원하고 패널·해설 카드를 더 밝게 조정 | web/app.css, README.md | 배경과 회색 조명을 이전 수준으로 복원하고 패널·해설·질문창 표면의 명도만 높여 구분; glass 반사와 무채색 유지 |

| 2026-12-14 | 질문 패널 입력 안내를 볼드로 표시하고 테두리·내부를 그라데이션으로 연결 | web/app.css, README.md | 입력 placeholder 굵기 700 적용, 테두리 반사광과 안쪽 음영을 그라데이션으로 부드럽게 연결하고 포커스 상태에도 적용 |

| 2026-12-14 | 보조 사이드바를 어둡게 하고 입력창을 작게 시작해 내용에 따라 확장 | web/app.css, web/app.js, web/index.html, README.md | 양쪽 패널 반사·명도 완화, 한 줄 입력 높이와 자동 확장·상한 스크롤 적용; 예시·붙여넣기·메뉴 전환·전송 후에도 높이 동기화 |

| 2026-12-14 | 붙여넣기 버튼을 [Ctrl+V] 바로질문으로 변경하고 해설 저장 제거 | web/index.html, web/app.js, README.md | 사각형 아이콘과 상단 다운로드 버튼·연결 코드를 제거하고 클립보드 질문 동작 유지 |

| 2026-12-14 | 예시·기록 패널을 약 두 배 확대하고 예시를 한눈에 선택하도록 개편 | web/app.css, web/app.js, README.md | 데스크톱 패널 최대 760px, 카테고리 기본 펼침·다열 예시 버튼·개수 표시와 검색 유지; 좁은 화면은 넓은 서랍으로 표시하고 예시 선택 후 자동 접기 |

| 2026-12-14 | 예시 패널의 겹치는 테두리와 불균형한 여백을 수정 | web/index.html, web/app.css, README.md | 패널 프레임·고정 검색 헤더·내부 스크롤 분리, 카테고리를 세로로 정돈하고 폭에 따라 짧은 버튼을 2~4열로 배치; 높이 100% 제거로 행 늘어짐 방지 |

| 2026-12-14 | 우측 패널에서 학습 기록을 적극적으로 활용하도록 개편 | web/index.html, web/app.js, web/app.css, README.md | 예시·기록 탭과 개수·기록 검색, 질문 카드·코드 미리보기·현재 학습 표시 추가; 기록이 있으면 기본 표시하고 현재 질문 재선택 시 후속 대화 유지 |

| 2026-12-14 | 출력과 질문창 경계를 투명하게 연결하고 현재 해설 안내 문구 제거 | web/app.css, web/app.js, README.md | 출력 하단을 그라데이션 마스크로 부드럽게 처리하고 마지막 줄 여백 확보; 현재 기록 재선택 안내와 빈 안내 공간 제거, 질문창 그림자 완화 |

| 2026-12-14 | INSTEP·Innovator Step 브랜드를 좌측 상단과 로그인 화면에 적용하고 모션 추가 | web/index.html, web/app.css, README.md | 계단형 SVG 심볼·로고 타이포·브랜드명과 소개 문구 적용, 선 연결·노드 등장 모션 및 고양이 계단 이미지의 짧은 진입 효과; 기존 메뉴 동작·접근성·기능 유지 |

| 2026-12-14 | 기능 이동 시 1초 노출할 고양이 오비탈 스플래시의 모션 이미지부터 제작 | .local/instep-splash-preview/, README.md | 내장 이미지 생성으로 무채색 고양이 원본 제작, SVG 오비탈 모션·1초 GIF·독립 미리보기 구성; 50프레임·1,000ms GIF와 약 1초 노출 확인, 앱에는 미반영 |

스플래시 시안의 고양이 원본은 내장 imagegen으로 생성했습니다. 생성 지시: 기존 고양이의 흰 도자기 재질과 표정을 참고해 계단·Git 장식을 제외한 단독 고양이를 투명 배경으로 제작하고, 텍스트·오비탈은 포함하지 않음. 오비탈과 INSTEP 표기는 별도 SVG·HTML로 구성했습니다. 미리보기 파일은 Git에서 제외된 .local/instep-splash-preview에 보관합니다.

| 2026-12-14 | 승인한 고양이 오비탈 모션을 기능 이동 시 1초 스플래시로 적용 | web/index.html, web/app.css, web/app.js, web/splash.js, assets/instep-splash*, web_server.py, deployment/prepare.py, test_web.py, README.md | 세 기능 진입 시 모션을 1초 표시하고 기록 로드는 병행; 빠른 중복 전환·인증 만료 시 타이머 정리, 키보드 포커스 복원, 움직임 줄이기 정지 이미지와 배포 에셋 추가 |

| 2026-12-14 | 움직임 줄이기 설정과 관계없이 스플래시 모션 사용 | web/index.html, web/app.css, web_server.py, deployment/prepare.py, test_web.py, README.md | 정지 이미지 대체와 조건부 프리로드 제거, 세 기능 이동에서 애니메이션 GIF와 1초 노출을 항상 적용 |

스플래시 적용 검증: 서버 테스트 12개와 JavaScript 구문 검사 통과. 실제 Chrome에 고정 API 응답을 연결한 전환 테스트에서 세 기능의 노출 약 0.99~1.01초, 종료 페이드·포커스 복원, 느린 기록 요청·실패·연속 이동·인증 만료를 확인했습니다. 움직임 줄이기 설정에서도 GIF 모션이 선택되며, 승인한 GIF 원본과 배포 복사본이 동일함을 확인했습니다. 아직 커밋·푸시는 하지 않았습니다.

| 2026-12-14 | 사이드바 토글에서 로고를 제거하고 앱 심볼 자리를 별도 확보 | web/index.html, web/app.css, web/app.js, README.md | 전용 펼치기·접기 SVG 아이콘과 방향 전환 복원, 브랜드명 위에 클릭 기능이 없는 빈 심볼 영역 분리; 로그인·스플래시 심볼은 유지 |

| 2026-12-14 | 배경판 없이 접힌 사이드바에 최소 여백으로 쓸 INSTEP 심볼 3안 제안 | .local/instep-symbols/, README.md | 스텝 N·오비탈 캣·넥스트 폴드 SVG와 30px 비교 시안 제작; 앱에는 미반영 |

| 2026-12-14 | 오비탈 캣을 더 부드럽고 매력적인 브랜드 심볼로 다듬어 제안 | .local/instep-symbols/02-orbit-cat-v2.svg, refined.html, 비교 이미지, README.md | 귀·볼 윤곽과 표정, 진주빛 실버·궤도 끝 반짝임을 개선한 SVG와 30px 비교 시안 제작; 앱에는 미반영 |

| 2026-12-14 | 선택한 상승 화살표 고양이 심볼을 실제 앱에 적용 | assets/instep-symbol.svg, web/index.html, web/app.css, web_server.py, deployment/prepare.py, test_web.py, README.md | 승인한 원본 윤곽을 투명 SVG로 정리해 사이드바·로그인에 적용; 배경판·테두리 없이 최소 여백 표시, 토글과 오비탈 스플래시는 유지 |

| 2026-12-14 | 지금까지의 INSTEP 변경을 비밀 파일 제외 후 main에 커밋·푸시하고 자동 배포 확인 | README.md 및 INSTEP 프런트엔드·심볼·스플래시·배포 관련 파일 | 최종 변경 취합, 서버 테스트 12개·JavaScript 검사·새 체크아웃 형태의 Git 빌드 검증 후 배포 진행; .env·API 키·로컬 시안 제외 |

| 2026-12-14 | 전체 화면 스플래시 대신 기존 답변 대기 화면을 고양이 오비탈로 대체하고 1초 노출 유지 | web/index.html, web/app.css, web/app.js, web/splash.js, README.md | 별도 오버레이·메뉴 차단 제거, 답변 영역 안에서 모션을 최소 1초 표시하며 기록 로드 병행; 기존 기호·홍보 문구 대기 화면 제거, 빠른 재전환·입력 중 경합 방지 |

답변 영역 대기 화면 수정 검증: 세 기능의 최소 노출 약 1.01초, 메뉴·질문창 표시 유지, 저장 해설 복원, 느린 로드 시 같은 고양이 화면 유지, 연속 이동의 최신 응답 반영 및 로그인 만료를 브라우저에서 확인했습니다. 전체 화면 오버레이와 이전 기호 대기 화면은 제거했습니다. 아직 커밋·푸시하지 않았습니다.

| 2026-12-14 | 사이드바 기능 아이콘을 원형 물방울로 바꾸고 무중력 호버 모션 적용 | web/app.css, web/app.js, README.md | 원형 선택 표시·유리 물방울 표면·움직이는 반사광과 윤곽 변형 추가; 문양 중앙 고정, 펼친 메뉴·모바일 크기 유지 |

| 2026-12-14 | 마우스 포인터 끝에 옅은 빛이 따라오도록 추가 | web/app.css, web/app.js, README.md | 기본 커서 위에 작은 무채색 반사광을 포인터 위치와 동기화; 클릭·텍스트 선택 비간섭, 창 이탈·포커스 해제 시 숨김, 터치 입력 제외 |

| 2026-12-14 | 포인터 빛을 조금 더 밝게 조정 | web/app.css, README.md | 빛 크기는 유지하고 중심과 주변 반사광의 불투명도를 높임 |

| 2026-12-14 | 첨부한 실제 물 사진처럼 물방울 아이콘 질감 보강 | web/water-surface.svg, web/app.css, deployment/prepare.py, README.md | 뿌연 표면을 투명 중심·날카로운 반사 림으로 변경하고 SVG 굴절·잔물결 텍스처 추가; 문양 고정과 기존 물방울 호버 유지 |

| 2026-12-14 | 원형 버튼 느낌을 없애고 실제 물방울이 떠 있는 형태로 수정 | web/water-droplet.svg, web/app.css, deployment/prepare.py, README.md | 내장 이미지 생성으로 비정형 투명 물방울 재질 제작 후 SVG 알파 합성; 원형 림·테두리·버튼 바탕 제거, 기능별 방향과 부드러운 부유 모션으로 표현 |

새 물방울 재질 원본은 내장 imagegen으로 생성했습니다. 생성 프롬프트: 검정 배경 위 무중력 상태의 비정형 맑은 물방울, 투명한 내부와 두 개의 좁은 백색 반사광, 구형·기포·버튼·두꺼운 림·불투명 회색 면·금속광·장식·문구 제외. 앱용 재질은 web/water-droplet.svg에 보관하며 검은 배경은 SVG 알파 합성으로 투명하게 처리했습니다.

| 2026-12-14 | 지금까지 수정한 내용을 비밀 파일 제외 후 main에 한글 메시지로 커밋·푸시 | README.md 및 대기 화면·물방울·포인터·배포 관련 파일 | 답변 영역의 1초 고양이 대기 화면, 비정형 물방울 아이콘과 밝은 포인터 빛 변경을 취합; .env·API 키·로컬 시안 제외 |

| 2026-12-14 | 로그아웃 전에 계정 전환·로그아웃을 선택하는 작은 팝업 추가 | web_server.py, web/index.html, web/app.js, web/app.css, web/oauth-complete.html, web/oauth-complete.js, deployment/prepare.py, test_web.py | 현재 화면을 유지한 Google 계정 선택 창과 취소·실패 시 기존 계정 유지, 성공 시 계정별 기록 새로 불러오기 적용 |

| 2026-12-14 | 사용자 검증을 마친 계정 전환 기능을 main에 커밋·푸시 | 계정 팝업·OAuth·배포·테스트 관련 파일 및 README.md | 비밀 파일을 제외하고 계정 전환과 로그아웃 선택 팝업 변경을 반영 |

| 2026-12-14 | 질문과 답변 박스의 색상을 구분 | web/app.css, README.md | 질문 말풍선에 은은한 남색 유리 그라데이션과 밝은 테두리를 적용해 회색 답변 카드와 구분 |

| 2026-12-14 | 물방울을 없애고 메뉴 기호에 은하수 같은 호버 효과 적용 | web/app.css, web/app.js, README.md | 물방울 재질·표면 움직임을 기호 주변 별빛 입자와 백색 발광으로 교체; 메뉴 정렬·클릭 영역 및 포인터 빛 유지 |
| 2026-12-14 | 메뉴 기호에서 별빛이 퍼지는 은하수 효과 강화 | web/app.js, web/app.css, README.md | 별빛이 사방으로 퍼진 뒤 대각선으로 흐르도록 작은 별과 십자형 빛, 푸른 성운을 겹쳐 표현 |
| 2026-12-14 | 아이콘 중심에서 바깥으로 별빛이 부드럽게 퍼지도록 수정 | web/app.js, README.md | 대각선 별무리를 제거하고 중심에서 사방으로 서서히 퍼지며 사라지는 움직임 적용 |
| 2026-12-14 | 선택 없이 메뉴 별빛이 부드럽게 퍼지도록 조정 | web/app.js, README.md | 호버 첫 순간부터 별빛이 보이도록 크기와 밝기를 높이고 움직임 줄이기 설정에서도 연속 재생 |
| 2026-12-14 | 로그아웃 기호에 검은빛이 빨려 들어가는 효과 추가 | web/app.js, web/app.css, README.md | 은빛 가장자리가 있는 검은 입자가 중심으로 휘어 들어가도록 적용 |
| 2026-12-14 | 로그아웃 효과를 은은한 검은빛으로 조정 | web/app.js, README.md | 흐린 그림자 두 겹이 천천히 중심으로 스며들도록 변경 |
| 2026-12-14 | 다른 메뉴와 반대로 빛나는 검은 별이 로그아웃 기호에 모이도록 수정 | web/app.js, README.md | 일반 메뉴와 같은 방사형 경로를 역재생하고 검은 별에 은빛 윤곽과 잔광 적용 |
| 2026-12-14 | 직전 아이콘 효과로 롤백 | web/app.js, README.md | 메뉴 별빛 확산과 로그아웃의 은은한 그림자 애니메이션 복원 |
| 2026-12-14 | 로그아웃에만 검은 별 흡입 효과 적용 | web/app.js, README.md | 로그아웃 전용 그리기 함수와 광원 색을 수정해 은빛 윤곽의 검은 별이 기호 중심으로 모이도록 적용 |
| 2026-12-14 | 로그아웃 별빛을 상단 메뉴와 같은 직선 방사형으로 조정 | web/app.js, README.md | 상단 메뉴의 입자 크기와 속도 곡선을 역방향으로 적용하고 검은 중심과 은빛 잔광으로 표현 |
| 2026-12-14 | 로그아웃 별빛을 사이드바 안으로 축소 | web/app.js, README.md | 아이콘 중심과 패널 경계 사이의 거리에서 잔광 여백을 빼고 반경과 별 개수를 축소 |
| 2026-12-14 | 화면 수정 사항을 main에 커밋·푸시 | README.md, web/app.css, web/app.js | 질문 말풍선 색상과 사이드바 별빛 애니메이션 변경을 취합 |
| 2026-12-14 | 연필 편집 모드에서 기록 삭제와 드래그 정렬 | web/index.html, web/app.js, web/app.css, web_server.py, learning_store.py, test_web.py, README.md | 상단 편집 버튼으로 선택 삭제와 순서 이동을 활성화하고 계정별로 저장 |
| 2026-12-14 | 기록 드래그 시 iOS 홈 화면처럼 정렬 미리보기 | web/app.js, web/app.css, README.md | 드래그 중 빈자리를 이동하고 주변 기록이 부드럽게 밀려나도록 적용하며 놓을 때 순서 저장 |
| 2026-12-14 | 기록 카드를 직접 드래그하고 체크박스를 우측 상단으로 이동 | web/app.js, web/app.css, README.md | 편집 모드의 왼쪽 손잡이를 제거하고 카드 전체 드래그 및 우측 상단 선택 표시 적용 |
| 2026-12-14 | 현재 학습 표시를 키워드 위 NEW 표시로 변경 | web/app.js, web/app.css, README.md | 최근에 연 학습 기록의 키워드 위에 검은 배경과 흰 글씨 NEW 배지를 표시하고 편집 체크박스 공간 확보 |
| 2026-12-14 | NEW 배지를 과목명 옆으로 이동 | web/app.js, web/app.css, README.md | 키워드 위치를 복원하고 과목명과 NEW를 같은 줄에 배치 |
| 2026-12-14 | NEW 배지에 흰색 테두리 추가 | web/app.css, README.md | 검은 배경 NEW 배지에 1px 흰색 테두리 적용 |
| 2026-12-14 | NEW 글씨와 테두리를 노란색으로 변경 | web/app.css, README.md | NEW 배지의 글자색과 테두리색에 노란색 적용 |
| 2026-12-14 | History Dashboard 5열 4행 구성 요청 | docs/superpowers/specs/2026-12-14-history-dashboard-design.md, README.md | 키워드 카드 20개를 한 화면에 표시하는 설계 정리 |
| 2026-12-14 | INSTEP 심볼로 History Dashboard 열기 | web/index.html, web/app.css, web/app.js, web_server.py, test_web.py, README.md | 계정별 최근 기록을 20개씩 표시하고 과목 필터와 원문 보기 추가 |
| 2026-12-14 | 대시보드 상세 화면의 질문과 답변 구분 및 글자 축소 | web/app.css, README.md | 입력 원문은 남색 박스, 소제목은 밝은 파란색과 세로선, 본문은 13px 회색으로 정리 |
| 2026-12-14 | 대시보드 카드별 감정표현 추가 | web/app.js, web/app.css, web_server.py, learning_store.py, test_web.py, README.md | 네 가지 이모지 선택·변경·해제와 계정별 저장 및 기록 삭제 시 정리 |
| 2026-12-14 | 대시보드 중요 기록 모아보기 | web/index.html, web/app.js, web/app.css, web_server.py, test_web.py, README.md | 계정 전체 기록에서 중요 표시를 과목별로 필터링하고 해제 시 목록 갱신 |
| 2026-12-14 | 감정표현별 모아보기 | web/index.html, web/app.js, web/app.css, web_server.py, test_web.py, README.md | 과목과 별도로 감정표현 드롭다운에서 네 가지 이모지를 선택하고 과목별로 함께 필터링 |
| 2026-12-14 | 대시보드 이모지 필터 위치와 모션 변경 | web/index.html, web/app.css, web/app.js, README.md | 페이지 이동 왼쪽에 선택한 이모지를 표시하고 누르면 가로 선택창이 펼쳐지도록 변경 |
| 2026-12-14 | 이모지 선택창을 왼쪽으로 펼치기 | web/app.css, README.md | 버튼과 같은 높이에서 왼쪽으로 확장하고 작은 화면에 맞춰 폭 조정 |
| 2026-12-14 | 메인 해설을 세로 3행으로 변경하고 글자 크기 조정 | web/app.css, README.md | 세 과목 해설을 한 열로 배치하고 소제목 14px, 본문 13px, 코드 12px 적용 |
| 2026-12-14 | 메인 해설 색상을 대시보드 상세 화면에 맞춤 | web/app.css, README.md | 남색 질문 배경, 짙은 회색 해설 카드, 연한 파란 소제목과 강조색 적용 |
| 2026-12-14 | 설명과 비유는 나란히, 예시는 다음 행에 배치 | web/app.css, README.md | 메인 영역이 680px 이상이면 설명과 비유를 두 열로 정렬하고 예시는 전체 너비로 표시 |
| 2026-12-14 | 메인 해설 글자 크기 5px 확대 | web/app.css, README.md | 질문·본문 18px, 소제목 19px, 코드 예시 17px 적용 |
| 2026-12-14 | 메인 글씨는 기존보다 2px 확대하고 질문 왼쪽 정렬 | web/app.css, README.md | 질문과 본문 15px, 소제목 16px, 코드 14px로 조정하고 질문 박스를 답변 왼쪽에 맞춤 |
| 2026-12-14 | 질문 박스 크기를 텍스트에 맞게 조정 | web/app.css, README.md | 짧은 질문은 내용만큼 줄이고 긴 입력은 최대 너비에서 줄바꿈 |
| 2026-12-14 | 질문 박스 글자만 2px 확대 | web/app.css, README.md | 질문 글자 크기를 15px에서 17px로 변경 |
| 2026-12-14 | 질문 옆에서 오른쪽으로 이모지 선택창 열기 | web/app.js, web/app.css, web_server.py, test_web.py, README.md | 원 질문과 후속 질문에서 대시보드 카드의 감정표현 선택·변경·해제 및 동기화 |
| 2026-12-15 | 이모지와 오답을 반영한 복습 퀴즈 설계 | docs/superpowers/specs/2026-12-15-quiz-design.md, README.md | 출제 비율과 검토 및 재도전 흐름 정리 |
| 2026-12-15 | 맞춤형 복습 퀴즈 구현 | quiz.py, web_server.py, web/index.html, web/app.js, web/app.css, deployment/prepare.py, test_quiz.py | 학습 기록 기반 4지선다 생성과 검토, 계정별 오답 복습, 해설과 재도전 추가 |
| 2026-12-15 | 질문 임시보관과 한 줄 요약 | web/app.js, web/app.css, web_server.py, test_web.py | 탭 내 과목별 질문 초안 유지와 Solar 해설 요약 및 원문 전환 추가 |
| 2026-12-16 | 한 줄 요약을 다이어그램으로 변경 | web/app.js, web/app.css, web_server.py, test_web.py | 해설별 흐름도와 개념도 생성 및 원문 전환 |
| 2026-12-16 | 다이어그램 가독성 개선 | web/app.js, web/app.css, web_server.py | 원문 위에서 펼치고 접기, 단계 번호와 짧은 설명 및 단어 단위 줄바꿈 적용 |
| 2026-12-16 | 대시보드 진입 전환 개선 | web/app.css, web/app.js | 스플래시 배경 경계를 제거하고 기록 로딩 완료 시 부드럽게 전환 |
| 2026-12-16 | 의견 보내기 팝업 닫기 | web/app.js | 팝업 바깥을 클릭하면 닫히도록 변경 |
| 2026-12-16 | 질문창 명도 조정 | web/app.css | 하단 질문 입력창을 사이드바보다 살짝 어둡게 조정 |
| 2026-12-16 | 질문 입력 안내 명도 조정 | web/app.css | 질문창 안내 글자만 어둡게 변경 |
| 2026-12-16 | 질문 안내 문구 추가 조정 | web/app.css | 안내 글자 색상을 더 어둡게 변경 |
| 2026-12-16 | 질문창 테두리 제거 | web/app.css | 기본 그림자와 마우스 오버 밝기, 입력 시 빛 효과 적용 |
| 2026-12-16 | 질문 방식 선택 목록 개선 | web/app.js, web/app.css | 어두운 둥근 메뉴 적용 및 새 채팅 기본 선택, 이어서 질문 초안 유지 |
| 2026-12-16 | 학습 화면 사용성 개선 | web/app.js, web/app.css, solar.py, app.py, python_helper.py, learning_store.py, web_server.py, test_web.py | 실시간 답변, 선택 질문, 카드 확대, 버튼 반응, 로딩 윤곽, 알림, 스크롤바와 글자 계층 적용 |
| 2026-12-16 | 공통 화면 효과 추가 점검 | web/app.js, web/app.css | 학습 서랍과 퀴즈 기록 로딩, 버튼 반응, 저장 알림, 스크롤바와 본문 명암 통일 |
| 2026-12-16 | 사이드바 디테일과 탐색 개선 | web/app.js, web/app.css | 반사광, 자석·날씨 반응, 비활성 명도, Muse 연결점, 이동 표시와 메뉴 전환, 책갈피 호버 및 과목별 스크롤 복원 |
| 2026-12-16 | 사이드바 별빛 크기 조정 | web/app.js | 메뉴 아이콘 별빛 확산 반경 15% 축소 |
| 2026-12-16 | 빗방울 정지 현상 수정 | web/app.css | 모션 줄이기 설정에서도 사이드바 빗방울이 원래 속도로 움직이도록 수정 |
| 2026-12-16 | 눈과 구름 애니메이션 유지 | web/app.css | 모션 줄이기 설정에서도 비, 눈, 구름이 각자 원래 속도로 움직이도록 통일 |
| 2026-12-16 | 메인 학습 UX와 감성 효과 | web/app.js, web/app.css, web_server.py, test_web.py | 생성 중지, 해설 재생성, 코드 색상, 하단 이동, 답변 도구, 다이어그램 애니메이션과 시간대 조명, 정답 및 입력 효과 |
| 2026-12-16 | EX와 History 책갈피 개선 | web/index.html, web/app.css, web/app.js, web_server.py, test_web.py | 책갈피 모션, 검색 강조, 예시 접기, 기록 미리보기, 서랍 크기 조절과 단축키 추가 |
| 2026-12-16 | History Dashboard 전반 개선과 검증 | web/index.html, web/app.css, web/app.js, web_server.py, learning_store.py, quiz.py, test_web.py | 전체 검색·정렬, 카드 모션·복습, 메모와 고정, 상세 해설·다이어그램, 삭제 취소 및 선택 퀴즈 추가 |
| 2026-12-16 | 카드 고정 아이콘 변경 | web/app.js, web/app.css | 고정 전후를 기울어진 윤곽선 압정과 채워진 압정으로 구분 |
| 2026-12-16 | 대시보드 정렬 목록 디자인 통일 | web/app.css | 질문창 드롭다운 스타일을 공유하고 정렬 목록은 아래로 펼치도록 조정 |
| 2026-12-16 | 맞춤 퀴즈와 풀이 기록 UX/UI 고도화 | quiz.py, web_server.py, learning_store.py, web/app.js, web/app.css, test_quiz.py | 출제 조건과 변형 문제, 1·3·7일 복습과 졸업, 검색·필터·과목별 정답률, 원본 연결, 키보드 풀이와 결과 모션 추가 |
| 2026-12-16 | 맞춤 퀴즈와 기록 상세 UX 및 모션 개선 | quiz.py, web_server.py, web/app.js, web/app.css, test_quiz.py | 출제 가능 수와 설정 기억, 분할 진행 바, 해설 영역 고정, 이전 점수 비교, 복습 단계와 상세 탐색 및 성취 효과 추가 |
| 2026-12-16 | PDF 학습 프로젝트 설계 | docs/superpowers/specs/2026-12-16-study-projects-design.md | 교재 재구성, 단원별 카드·실습·퀴즈, 기존 학습 기록과의 분리 기준 정리 |
| 2026-12-16 | Study Projects 구현 계획 | docs/superpowers/plans/2026-12-16-study-projects.md | 계정별 저장, PDF 판독, 단원 생성 및 화면별 검증 절차 정리 |
| 2026-12-16 | PDF 프로젝트 구현과 최종 검증 | web/study*, web/vendor/pdfjs, web/app.js, web/index.html, study_*.py, web_server.py, supabase/study_projects.sql, test_study.py, tests/study-pdf.mjs | 비공개 PDF 가져오기, 단원 생성과 복습, PC·모바일 화면 및 계정 분리 검증 |
| 2026-12-16 | 학습자료 PDF마다 기본 프로젝트 구성 | study_catalog/, study_catalogue.py, README.md | 기본 교재 8개와 단원 60개, 첫 단원 교재와 계정별 학습 상태 연결 |
| 2026-12-16 | 학습 아이콘을 다시 누르면 목록으로 이동 | web/study.js | 교재 화면에서 책 아이콘을 누르면 Study Projects 목록으로 돌아가도록 수정 |
| 2026-12-16 | 사이드바 재클릭 동작 통일 | web/app.js | 맞춤 퀴즈와 퀴즈 기록 아이콘 재클릭 시 각 첫 화면으로 이동 |
| 2026-12-16 | 학습 프로젝트 카드 이미지 제거 | web/study.js, web/study.css | 이어서 학습 배너를 유지하고 카드에 제목과 진행률 표시 |
| 2026-12-16 | Vercel 학습 프로젝트 배포 복구 | deployment/prepare.py | 배포 빌드에 학습 모듈, 기본 PDF 교재, 브라우저 스크립트를 포함 |
| 2026-12-16 | 접속자 수와 의견 버튼을 스크롤바에서 분리 | web/app.css | 우측 상단 고정 영역에 오른쪽 여백 추가 |
| 2026-12-16 | 학습 프로젝트 폴더 정리 | study_api.py, web/study.js, web/study.css | 계정별 폴더 생성·이름 변경·삭제와 기본 및 개인 프로젝트 이동 추가 |
| 2026-12-16 | 운영 학습 스크립트 404 해결 | deployment/prepare.py | 학습 정적 파일을 Flask 정적 폴더에도 포함 |
| 2026-12-16 | 학습 메뉴 위에 사이드바 구분선 추가 | web/app.css | 기존 검색 기능과 학습 프로젝트 메뉴를 시각적으로 분리 |
| 2026-12-16 | 모바일 사이드바 펼치기 수정 | web/app.css | 펼침 상태에서 사이드바 너비와 메뉴 이름 표시 복구 |
| 2026-12-16 | 학습 프로젝트 편집 모드 추가 | study_api.py, web/study.js, web/study.css, test_study.py | 프로젝트 순서 저장과 폴더 이동을 목록에서 지원 |
| 2026-12-16 | 개인학습 기록과 맞춤 퀴즈 연결 | study_api.py, study_lessons.py, web_server.py, web/ | 기존 PDF 풀이 표시, 개인학습 카드와 프로젝트별 출제 추가 |
| 2026-12-16 | 학습 프로젝트 편집과 복습 개선 | study_api.py, study_lessons.py, web/study.js, web/study.css | 교재 일괄 이동, 폴더 진도, 오답과 직접 표시 단원 목록 추가 |
| 2026-12-16 | 교재를 폴더로 드래그해 정리 | web/study.js, web/study.css | 편집 중 드래그 이동과 폴더 삭제 뒤 분류 안 됨 목록 표시 |
| 2026-12-16 | 학습 폴더와 편집 화면 정리 | web/study.js, web/study.css | 실제 폴더만 표시하고 연필 버튼, 선택 도구 모음과 카드 드래그 정렬 적용 |
| 2026-12-16 | 바탕화면 방식으로 학습 교재 정리 | web/study.js, web/study.css | 폴더와 PDF 아이콘, 더블클릭·터치 열기와 상위 목록 이동 지원 |
| 2026-12-16 | 교재 카드 디자인 조정 | web/study.js, web/study.css | 문서 아이콘을 제거하고 제목과 학습 진도 중심의 반응형 카드 적용 |
| 2026-12-16 | 학습 이어보기와 원본 PDF 분할, 선택 질문, 프로젝트 종합시험 | web/study.js, web/study.css, web/study-pdf.js, web/app.js, web_server.py, study_api.py, study_lessons.py | 계정별 브라우저 위치 복원 및 교재 전 범위 3문항 출제와 검토 |
| 2026-12-16 | 학습 목록 및 교재 탐색 개선 | web/study.js, web/study.css, study_api.py, test_study.py | 보기 전환과 폴더 꾸미기, 우클릭 관리, 경로와 상태 표시, 하단 이동 및 집중 모드 추가 |
| 2026-12-16 | 이어서 학습 배너 고양이 변경 | web/study.css | 기존 INSTEP 화살표 심볼을 고양이 얼굴에 적용 |
| 2026-12-16 | 학습 폴더 편집과 PDF 추가 간소화 | web/study.js, web/study.css | 폴더 관리는 편집 중에만 표시하고 새 프로젝트 버튼에 파일 선택과 드롭 통합 |
| 2026-12-16 | 새 프로젝트 파일 드롭 안내 | web/study.js, web/study.css | 파일 진입 시 점선 강조 및 PDF 용량과 페이지 제한 상시 표시 |
| 2026-12-16 | 새 프로젝트 버튼 디자인 개선 | web/study.js, web/study.css | 업로드 아이콘과 파일 제한 안내를 버튼 내부에 배치 |
| 2026-12-16 | 업로드 아이콘 입체감 조정 | web/study.css | 실버 하이라이트와 입체 음영 적용 |
| 2026-12-16 | 공통 스플래시 고양이 얼굴 변경 | web/splash.js, web/app.css | 오비탈 애니메이션을 유지하고 표정 대신 INSTEP 곡선 화살표 표시 |
| 2026-12-16 | 맞춤 퀴즈와 퀴즈 기록 배경 모션 | web/app.js, web/app.css | 심볼처럼 곡선을 따라 가속하는 흰 별빛과 잔광 추가 |
| 2026-12-16 | 퀴즈 배경 별빛 조정 | web/app.js | 출발 위치와 간격을 무작위로 바꾸고 오른쪽 위로 가속하는 궤적으로 통일 |
| 2026-12-16 | 이동 별빛 강조 | web/app.js, web/app.css | 반짝이는 십자 광채와 흩어지는 은빛 입자 추가 |
| 2026-12-16 | 퀴즈 별빛 동시 연출 | web/app.js | 상하좌우 빈 공간에서 무작위로 별빛 2~3개를 동시에 표시 |
| 2026-12-16 | 퀴즈 별빛 등장 간격 분리 | web/app.js | 별마다 독립적인 무작위 타이머로 최대 3개까지 표시 |
| 2026-12-16 | 화면별 우클릭 메뉴와 모바일 길게 누르기 | web/context.js, web/index.html, web/app.js, web/app.css, web/study.js, web/study.css, web_server.py, test_web.py, deployment/prepare.py | 대상별 빠른 작업, 키보드 조작과 하위 메뉴, 퀴즈 채점 전 제한, 폴더 편집 제한 및 기록 고정 연동 |
| 2026-12-16 | 고양이 원본 이미지 교체 | web/study-art.png, assets/instep-splash.gif, web/study.css, web/splash.js, web/app.css | 화살표 얼굴이 포함된 배너와 50프레임 오비탈 GIF로 교체하고 얼굴 덧씌우기 제거 |
| 2026-12-16 | 이어서 학습 배너에 드리미나 원화를 참고한 고양이 아바타 추가 | web/study.js, web/study.css, web/study-pet.js, web/index.html, deployment/prepare.py | 불규칙한 산책과 휴식, 포인터 반응, 단원 완료 후 축하 동작 적용 |
| 2026-12-20 | 기존 학습 화면에 교재 근거 검색 적용 | study_rag.py, study_lessons.py, web/study.js, web/study.css, deployment/prepare.py, data, images, README.md | 교재 범위 선택과 근거 문단 및 원본 PDF 연결 추가 |
| 2026-12-22 | 12·13일차 PDF 기본 교재 추가 | study_catalog/, data/, study_catalogue.py, deployment/prepare.py, test_study.py, README.md | MCP와 멀티 에이전트 교재 14개 단원 및 검색 문단 59개 추가 |
| 2026-12-28 | 학습 위키 연결 | wiki/, study_wiki.py, study_lessons.py, solar.py, web/study.js, deployment/prepare.py, README.md | 학습 위키 검색 도구와 참고 문서 링크 추가 |
