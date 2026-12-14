# History Dashboard 구현 계획

목표는 INSTEP 심볼에서 계정별 복습 카드 20개를 한 화면에 여는 것이다.

1. test_web.py에서 인증과 페이지 크기 검증 후 web_server.py에 GET /api/dashboard를 추가한다. 기존 CloudStore로 과목과 버전을 묶어 최근 사용순 21건을 읽고 20건과 다음 페이지 여부를 반환한다.
2. web/index.html과 web/app.js에서 심볼, 과목 필터, 페이지 이동, 원문 대화상자를 연결한다. 저장된 답변의 첫 설명과 예시를 사용하고 빈 목록과 실패를 구분한다.
3. web/app.css로 5열 4행과 모바일 배치를 구성한다. uv run python -m unittest test_web 및 브라우저에서 1366×768 배치, 상세 열기, 필터와 기존 학습 복귀를 확인한다.
