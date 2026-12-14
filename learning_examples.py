"""필수 예시와 저장한 검색을 기능마다 같은 방식으로 제공합니다."""
import streamlit as st

from learning_store import STORE_ERRORS, saved_inputs

EXAMPLES = {
    "python": {
        "처음 쓰는 파이썬": [
            ("print 출력", 'print("안녕하세요")'), ("input 입력", 'name = input("이름: ")'),
            ("변수에 값 저장", "price = 1200"), ("int 정수 변환", 'print(int("20") + 1)'),
            ("float 소수 변환", 'print(float("3.5"))'), ("str 문자 변환", 'print(str(3) + "개")'),
            ("type 자료형 확인", 'print(type("10"))'), ("isinstance 타입 검사", "print(isinstance(3, int))"),
            ("True 참", "파이썬에서 True는 언제 쓰나요?"), ("False 거짓", "파이썬에서 False는 언제 쓰나요?"),
            ("None 값 없음", "None은 빈 문자열과 어떻게 다른가요?"),
        ],
        "문자열 다루기": [
            ("인덱싱 · 한 글자", 'print("Python"[0])'), ("슬라이싱 · 일부 추출", 'print("2026-12-14"[:4])'),
            ("split 나누기", 'print("사과,배,귤".split(","))'),
            ("join 합치기", 'print(", ".join(["사과", "배", "귤"]))'),
            ("strip 공백 제거", 'print("  민지  ".strip())'),
            ("replace 바꾸기", 'print("010-1234".replace("-", ""))'),
            ("len 글자 수", 'print(len("안녕하세요"))'), ("f-string 값 넣기", 'name = "민지"\nprint(f"{name}님 환영합니다")'),
        ],
        "목록과 데이터": [
            ("리스트 만들기", 'tasks = ["공부", "운동"]'), ("append 하나 추가", "a = [1]\na.append(2)\nprint(a)"),
            ("extend 여러 개 추가", "a = [1]\na.extend([2, 3])\nprint(a)"), ("pop 꺼내기", "a = [1, 2]\nprint(a.pop())"),
            ("튜플", "좌표를 튜플로 저장하는 이유는 무엇인가요?"), ("언패킹", "x, y = (10, 20)"),
            ("딕셔너리 만들기", 'user = {"name": "민지"}'), ("get 기본값", 'print({}.get("점수", 0))'),
            ("items 키와 값", 'print({"연필": 500}.items())'), ("set 중복 제거", "print(set([1, 1, 2]))"),
            ("리스트 복사", "리스트를 원본과 독립적으로 복사하려면?"), ("리스트 참조", "a = [1]\nb = a\nb.append(2)\nprint(a)"),
        ],
        "조건 판단": [
            ("if 조건 검사", "점수가 60점 이상일 때만 출력하는 if문"), ("elif 조건 추가", "등급을 나눌 때 elif는 언제 검사하나요?"),
            ("else 나머지 경우", "if문에서 else는 언제 실행되나요?"), ("and 모두 충족", "두 조건을 모두 만족하는 and 예시"),
            ("or 하나 이상 충족", "둘 중 하나만 참이어도 되는 or 예시"), ("not 반대로", "not으로 로그인 상태를 반대로 검사하는 법"),
            ("in 포함 확인", 'print("@" in "me@example.com")'), ("not in 미포함", 'print("우유" not in ["빵", "물"])'),
        ],
        "반복과 집계": [
            ("for 하나씩 읽기", "for문으로 장바구니 상품을 하나씩 출력하는 법"), ("range 숫자 범위", "print(list(range(1, 6)))"),
            ("while 조건 반복", "while로 3부터 카운트다운하는 법"), ("break 반복 종료", "찾는 값이 나오면 break로 멈추는 법"),
            ("continue 건너뛰기", "continue로 빈 줄만 건너뛰는 법"), "enumerate", "zip", "리스트 컴프리헨션",
            "중첩 반복문", "for문의 else", ("sum 합계", "print(sum([80, 90, 100]))"),
        ],
        "함수 만들기": [
            ("def 함수 정의", "def로 인사 함수를 만드는 방법"), ("return 결과 반환", "return이 없으면 함수 결과는 무엇인가요?"),
            "함수 매개변수", "함수 기본값", "위치 인자", "키워드 인자", "*args", "**kwargs", "지역 변수", "전역 변수",
            "가변 객체 기본값의 주의점",
        ],
        "데이터 가공": ["lambda", "sorted", ("key 정렬 기준", "단어를 길이순으로 정렬할 때 key는 어떤 역할인가요?"),
            ("map 일괄 변환", "map으로 문자열 목록을 숫자로 바꾸는 법"), ("filter 걸러내기", "filter로 양수만 남기는 법")],
        "오류 해결": [
            ("TypeError", '왜 "3" + 1에서 TypeError가 나나요?'), ("ValueError", 'int("3.5")에서 ValueError가 나는 이유는?'),
            ("IndexError", "리스트 인덱스가 범위를 벗어나면 어떻게 고치나요?"), ("KeyError", "딕셔너리에 없는 키를 조회할 때 KeyError 해결법"),
            ("NameError", "NameError가 나면 변수 이름을 어떻게 확인하나요?"), ("들여쓰기 오류", "IndentationError를 어떻게 고치나요?"),
            ("try 오류 대비", "try 블록에는 어떤 코드를 넣나요?"), ("except 오류 처리", "except로 ValueError만 처리하는 법"),
            ("finally 마무리", "finally 블록은 언제 실행되나요?"), ("raise 오류 발생", "raise로 잘못된 입력을 알리는 방법"),
        ],
        "파일과 모듈": ["with open으로 파일 읽기", "텍스트 파일 쓰기", "encoding='utf-8'", "pathlib.Path",
            ("import 모듈 불러오기", "import math"), ("from 특정 함수 가져오기", "from math import sqrt"),
            "if __name__ == '__main__'", ("json.loads", "json.loads로 JSON 문자열을 딕셔너리로 바꾸는 법"),
            ("json.dumps", "json.dumps로 딕셔너리를 JSON 문자열로 바꾸는 법")],
        "객체와 제너레이터": ["class 정의", "__init__", "self", "제너레이터", "yield"],
        "짧은 코드 읽기": [("순번과 값 함께 꺼내기", "names = ['가', '나']\nfor number, name in enumerate(names, start=1):\n    print(number, name)"), ("조건으로 리스트 만들기", "numbers = [1, 2, 3, 4]\nevens = [n for n in numbers if n % 2 == 0]\nprint(evens)"), ("함수 결과 돌려주기", "def add(a, b):\n    return a + b\n\nresult = add(2, 3)\nprint(result)")],
    },
    "task": {
        "시작과 업로드": [("처음 프로젝트 올리기", "GitHub에 처음 프로젝트를 올리고 싶어요. Git 설치와 저장소 준비부터 순서와 이유를 알려 주세요."), ("기존 저장소 내려받기", "GitHub에 있는 프로젝트를 내 컴퓨터에 내려받아 작업을 시작하고 싶어요."), ("README 수정해서 올리기", "GitHub에 연결된 프로젝트에서 README.md 수정 내용을 올리고 싶어요."), ("변경 일부만 골라 올리기", "수정한 파일 중 일부만 골라 커밋하고 GitHub에 올리고 싶어요."), ("API 키와 .env 제외하기", "API 키와 .env가 GitHub에 올라가지 않도록 .gitignore를 설정하고 추적 여부를 확인하고 싶어요.")],
        "자주 막히는 상황": [
            ("커밋했는데 안 보여요", "로컬에서 커밋했는데 GitHub에 변경이 보이지 않아요. 무엇부터 확인하나요?"),
            ("push가 거절됐어요", "git push가 non-fast-forward로 거절됐어요. 팀원 변경을 보존하며 해결하려면?"),
            ("저장소를 못 찾아요", "git status에서 not a git repository가 나와요. 현재 폴더를 어떻게 확인하나요?"),
            ("가상환경 제외하기", "파이썬 프로젝트에서 .venv 폴더를 Git 추적 대상에서 제외하는 방법은?"),
        ],
        "브랜치와 협업": [("새 브랜치에서 작업하기", "main을 보존하면서 새 브랜치에서 기능을 개발하고 싶어요."), ("브랜치 전환하기", "작업 중인 변경을 잃지 않고 다른 브랜치로 이동하고 싶어요."), ("최신 변경 받아오기", "팀원이 GitHub에 올린 변경을 내 로컬 브랜치에 반영하고 싶어요."), ("Pull Request 만들기", "작업 브랜치를 GitHub에 올리고 Pull Request로 검토를 요청하고 싶어요."), ("충돌 해결하기", "팀원과 같은 파일을 수정해서 병합 충돌이 났어요. 해결 순서와 확인 방법을 알려 주세요."), ("작업 브랜치 병합하기", "완성된 기능 브랜치를 main에 병합하고 확인하고 싶어요.")],
        "확인과 복구": [("바뀐 내용 확인하기", "커밋하기 전에 변경 파일과 수정한 줄을 확인하고 싶어요."), ("커밋 기록 찾아보기", "이전에 어떤 작업을 했는지 커밋 기록을 확인하고 싶어요."), ("스테이징에서만 빼기", "git add한 파일을 실제 수정 내용은 유지하면서 스테이징에서만 빼고 싶어요."), ("작업 잠깐 보관하기", "커밋하지 않은 변경을 잠시 보관하고 다른 작업을 하고 싶어요."), ("공유한 커밋 되돌리기", "이미 GitHub에 공유한 커밋을 다른 사람의 기록을 덮어쓰지 않고 되돌리고 싶어요."), ("추적 중인 비밀 파일 처리", "이미 추적한 .env를 추적에서 제외하고 노출된 키를 교체하려면 어떤 순서로 해야 하나요?")],
    },
    "command": {
        "시작·상태·변경 확인": ["git init", "git clone <저장소주소>", "git status", "git status --short", "git diff", "git diff --staged", "git remote -v", "git config --global user.name"],
        "기록과 공유": ["git add .", "git add README.md", 'git commit -m "README 수정"', "git log --oneline", "git log --graph --oneline --all", "git show HEAD", "git push", "git push -u origin <브랜치명>", "git fetch origin", "git pull"],
        "브랜치와 병합": ["git branch", "git branch -a", "git switch -c <새브랜치명>", "git switch <브랜치명>", "git merge <브랜치명>", "git merge --abort", "git branch -d <브랜치명>"],
        "작업 잠시 보관": ["git stash push", "git stash list", "git stash pop"],
        "추적 제외": ["git rm --cached .env", "git check-ignore -v .env"],
        "변경 되돌리기": ["git restore --staged README.md", "git revert <커밋번호>"],
        "주의 · 작업 손실 가능": ["git restore README.md", "git reset --soft HEAD~1", "git reset --hard HEAD~1", "git push --force-with-lease"],
    },
}


def queue_search(prefix, value):
    st.session_state[f"{prefix}_input"] = value
    st.session_state[f"{prefix}_example_requested"] = True


def render_examples(prefix, feature):
    st.subheader("필수 예시")
    query = st.text_input("예시 찾기", key=f"{prefix}_example_filter", placeholder="예시 이름이나 키워드로 찾기")
    st.caption("예시를 누르면 바로 해설을 보여줍니다. 명령어를 실행하지는 않습니다.")
    for group, entries in EXAMPLES[prefix].items():
        matches = [(entry, entry) if isinstance(entry, str) else entry for entry in entries]
        matches = [(label, value) for label, value in matches if query.casefold() in (label + value).casefold()]
        if not matches:
            continue
        with st.expander(f"{group} · {len(matches)}개", expanded=bool(query)):
            for index, (label, value) in enumerate(matches):
                st.button(label, key=f"{prefix}_essential_{group}_{index}", on_click=queue_search,
                          args=(prefix, value), width="stretch")
    st.subheader("저장한 검색")
    st.caption("내 학습 기록에서 불러옵니다. 저장된 결과는 Solar를 다시 호출하지 않습니다.")
    try:
        entries = saved_inputs(feature)
    except STORE_ERRORS:
        st.warning("학습 기록을 읽지 못했습니다. 연결 상태를 확인하고 다시 시도해 주세요.")
        return
    if not entries:
        st.caption("해설을 검색하면 여기에 쌓입니다.")
    for index, value in enumerate(entries):
        label = value.replace("\n", " ")
        st.button(label[:75] + ("…" if len(label) > 75 else ""), key=f"{prefix}_saved_{index}",
                  on_click=queue_search, args=(prefix, value), width="stretch", help=value)
