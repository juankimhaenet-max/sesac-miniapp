"""필수 예시와 저장한 검색을 기능마다 같은 방식으로 제공합니다."""
import streamlit as st

from learning_store import STORE_ERRORS, saved_inputs

EXAMPLES = {
    "python": {
        "자료형·입출력": ["print", "input", "int / float / str", "type / isinstance", "문자열 인덱싱과 슬라이싱", "f-string", "문자열 split / join / strip", "리스트 append / extend / pop", "튜플과 언패킹", "딕셔너리 get / items", "set과 중복 제거", "None / True / False"],
        "조건·반복": ["if / elif / else", "and / or / not", "in / not in", "for / range", "while / break / continue", "enumerate", "zip", "리스트 컴프리헨션", "중첩 반복문", "for문의 else"],
        "함수·자료 처리": ["def / return과 print의 차이", "함수 매개변수와 기본값", "위치 인자와 키워드 인자", "*args / **kwargs", "지역 변수와 전역 변수", "lambda", "sorted와 key", "map / filter", "리스트 복사와 참조", "가변 객체 기본값의 주의점"],
        "파일·오류·모듈": ["try / except / finally", "raise", "with open과 파일 읽기", "encoding='utf-8'", "import / from", "if __name__ == '__main__'", "pathlib.Path", "json.loads / json.dumps", "class / __init__ / self", "제너레이터와 yield"],
        "짧은 코드 읽기": [("순번과 값 함께 꺼내기", "names = ['가', '나']\nfor number, name in enumerate(names, start=1):\n    print(number, name)"), ("조건으로 리스트 만들기", "numbers = [1, 2, 3, 4]\nevens = [n for n in numbers if n % 2 == 0]\nprint(evens)"), ("함수 결과 돌려주기", "def add(a, b):\n    return a + b\n\nresult = add(2, 3)\nprint(result)")],
    },
    "task": {
        "시작과 업로드": [("처음 프로젝트 올리기", "GitHub에 처음 프로젝트를 올리고 싶어요. Git 설치와 저장소 준비부터 순서와 이유를 알려 주세요."), ("기존 저장소 내려받기", "GitHub에 있는 프로젝트를 내 컴퓨터에 내려받아 작업을 시작하고 싶어요."), ("README 수정해서 올리기", "GitHub에 연결된 프로젝트에서 README.md 수정 내용을 올리고 싶어요."), ("변경 일부만 골라 올리기", "수정한 파일 중 일부만 골라 커밋하고 GitHub에 올리고 싶어요."), ("API 키와 .env 제외하기", "API 키와 .env가 GitHub에 올라가지 않도록 .gitignore를 설정하고 추적 여부를 확인하고 싶어요.")],
        "브랜치와 협업": [("새 브랜치에서 작업하기", "main을 보존하면서 새 브랜치에서 기능을 개발하고 싶어요."), ("브랜치 전환하기", "작업 중인 변경을 잃지 않고 다른 브랜치로 이동하고 싶어요."), ("최신 변경 받아오기", "팀원이 GitHub에 올린 변경을 내 로컬 브랜치에 반영하고 싶어요."), ("Pull Request 만들기", "작업 브랜치를 GitHub에 올리고 Pull Request로 검토를 요청하고 싶어요."), ("충돌 해결하기", "팀원과 같은 파일을 수정해서 병합 충돌이 났어요. 해결 순서와 확인 방법을 알려 주세요."), ("작업 브랜치 병합하기", "완성된 기능 브랜치를 main에 병합하고 확인하고 싶어요.")],
        "확인과 복구": [("바뀐 내용 확인하기", "커밋하기 전에 변경 파일과 수정한 줄을 확인하고 싶어요."), ("커밋 기록 찾아보기", "이전에 어떤 작업을 했는지 커밋 기록을 확인하고 싶어요."), ("스테이징에서만 빼기", "git add한 파일을 실제 수정 내용은 유지하면서 스테이징에서만 빼고 싶어요."), ("작업 잠깐 보관하기", "커밋하지 않은 변경을 잠시 보관하고 다른 작업을 하고 싶어요."), ("공유한 커밋 되돌리기", "이미 GitHub에 공유한 커밋을 다른 사람의 기록을 덮어쓰지 않고 되돌리고 싶어요."), ("추적 중인 비밀 파일 처리", "이미 추적한 .env를 추적에서 제외하고 노출된 키를 교체하려면 어떤 순서로 해야 하나요?")],
    },
    "command": {
        "시작·상태·변경 확인": ["git init", "git clone <저장소주소>", "git status", "git status --short", "git diff", "git diff --staged", "git remote -v", "git config --global user.name"],
        "기록과 공유": ["git add .", "git add README.md", 'git commit -m "README 수정"', "git log --oneline", "git log --graph --oneline --all", "git show HEAD", "git push", "git push -u origin <브랜치명>", "git fetch origin", "git pull"],
        "브랜치와 병합": ["git branch", "git branch -a", "git switch -c <새브랜치명>", "git switch <브랜치명>", "git merge <브랜치명>", "git merge --abort", "git branch -d <브랜치명>"],
        "보관·되돌리기·주의 명령": ["git restore --staged README.md", "git stash push", "git stash list", "git stash pop", "git revert <커밋번호>", "git rm --cached .env", "git check-ignore -v .env", "git restore README.md", "git reset --soft HEAD~1", "git reset --hard HEAD~1", "git push --force-with-lease"],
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
