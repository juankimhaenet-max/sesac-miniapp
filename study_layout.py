"""학습 화면의 탐색 메뉴와 질문·해설 배치를 담당합니다."""
from pathlib import Path
import os

import streamlit as st

from desk_layout import answer_sections
from learning_auth import logout

MENUS = [("파이썬", "python", "code"), ("git,github 작업순서", "task", "account_tree"),
         ("git 명령어", "command", "terminal")]


def choose_mode(mode):
    st.session_state["learning_mode"] = mode


def toggle_navigation():
    st.session_state["nav_expanded"] = not st.session_state.get("nav_expanded", False)


def navigation():
    expanded = st.session_state.get("nav_expanded", False)
    mode = st.session_state.get("learning_mode", "파이썬")
    st.session_state["learning_mode"] = mode
    width = 240 if expanded else 80
    resource_width = 420 if st.session_state.get("resources_open", False) else 52
    st.html(f"<style>:root{{--resource-width:{resource_width}px}}</style>")
    st.html(f"<style>:root{{--nav-width:{width}px}} section:has(.st-key-navigation){{width:{width}px!important;min-width:{width}px!important;max-width:{width}px!important}}</style>")
    with st.sidebar, st.container(key="navigation"):
        with st.container(key="nav_open" if expanded else "nav_closed"):
            st.button("메뉴 접기" if expanded else "메뉴 펼치기", key="nav_toggle",
                      icon=":material/menu:", help="메뉴 접기" if expanded else "메뉴 펼치기",
                      on_click=toggle_navigation, width="stretch")
            with st.container(key="nav_brand"):
                st.image(str(Path(__file__).parent / "assets/learning-symbol.png"), width=44,
                         alt="고양이와 Git 계단")
                if expanded:
                    st.markdown("**코드 학습 도우미**")
                    st.caption("LEARNING SPACE")
            for label, prefix, icon in MENUS:
                st.button(label, key=f"nav_{prefix}", icon=f":material/{icon}:", help=label,
                          type="primary" if mode == label else "secondary", width="stretch",
                          on_click=choose_mode, args=(label,))
            with st.container(key="nav_account"):
                if os.getenv("LEARNING_LOCAL_MODE") == "true":
                    if expanded:
                        st.caption("로컬 모드 · 계정 동기화 꺼짐")
                else:
                    st.button("Google 계정으로 로그인됨", icon=":material/account_circle:",
                              key="nav_identity", help="Google 계정으로 로그인됨", disabled=True,
                              width="stretch")
                    st.button("로그아웃", icon=":material/logout:", key="nav_logout",
                              help="로그아웃", on_click=logout, width="stretch")
    return mode


def show_question(text, language=None):
    if text:
        with st.container(key="question_bubble", width="stretch"):
            st.caption("내 질문")
            if language:
                st.code(text, language=language)
            else:
                st.markdown(text)


def show_cards(answer, empty_titles):
    sections = answer_sections(answer) if answer else [(title, "") for title in empty_titles]
    # 응답에 항목이 더 있어도 생략하지 않고 다음 행에서 모두 표시합니다.
    for start in range(0, len(sections), 3):
        columns = st.columns(len(sections[start:start + 3]), gap="small")
        for index, (column, (title, content)) in enumerate(zip(columns, sections[start:start + 3]), start):
            with column, st.container(key=f"answer_card_{index}", height="stretch"):
                if content:
                    st.markdown(content)
                else:
                    st.subheader(title)
                    st.caption("아래 질문바에서 코드나 궁금한 점을 보내 주세요.")


def git_composer(prefix, is_task):
    with st.bottom, st.container(key="composer"):
        with st.form(f"{prefix}_form", border=False):
            text = st.text_area("하고 싶은 Git·GitHub 작업" if is_task else "설명할 Git 명령어",
                                key=f"{prefix}_input", height=68, max_chars=12000,
                                label_visibility="collapsed", persist_state="session",
                                placeholder="하고 싶은 작업이나 궁금한 명령어를 입력해 주세요.")
            context, send = st.columns([6, 1], vertical_alignment="center")
            with context:
                st.caption("Git·GitHub 작업순서" if is_task else "Git 명령어 · 실제로 실행하지 않아요")
            with send:
                submitted = st.form_submit_button("작업 순서 알아보기" if is_task else "명령어 설명 보기",
                    key="explain_task" if is_task else "explain_command", icon=":material/arrow_upward:",
                    type="primary", width="stretch", help="질문 보내기 · Ctrl+Enter")
    return text or "", submitted


def toggle_resources():
    st.session_state["resources_open"] = not st.session_state.get("resources_open", False)


def resources(prefix, feature):
    from learning_examples import render_examples
    opened = st.session_state.get("resources_open", False)
    with st.container(key="resources"):
        with st.container(key="resources_open" if opened else "resources_closed"):
            st.button("예시·기록 접기" if opened else "필수 예시 펼치기", key="resources_toggle",
                      icon=":material/menu_book:", help="예시·학습 기록 접기" if opened else "예시·학습 기록 펼치기",
                      on_click=toggle_resources, width="stretch")
            if opened:
                render_examples(prefix, feature)
