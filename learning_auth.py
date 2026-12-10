"""Google OIDC 로그인과 실행 세션별 저장소 선택."""
from hashlib import sha256
import os
from pathlib import Path

import streamlit as st

from cloud_store import CloudStore, CloudStoreError
from learning_store import storage


def account_id(claims):
    issuer = claims.get("iss")
    subject = claims.get("sub")
    if issuer not in ("https://accounts.google.com", "accounts.google.com") or not subject:
        raise ValueError("Google 계정 정보를 확인할 수 없습니다. 다시 로그인해 주세요.")
    # 이메일 변경과 무관하게 동일 계정으로 연결합니다. 이메일은 DB에 저장하지 않습니다.
    return sha256(("https://accounts.google.com:" + subject).encode()).hexdigest()


def switch_account(owner):
    if st.session_state.get("_account_id") != owner:
        st.session_state.clear()
        st.session_state["_account_id"] = owner


def logout():
    st.session_state.clear()
    storage.set(None)
    st.logout()


def login_screen(ready=True):
    _, center, _ = st.columns([1, 1.6, 1], gap="large")
    with center:
        with st.container(border=True, key="login_panel"):
            st.image(str(Path(__file__).parent / "assets" / "learning-symbol.png"), width=80)
            st.caption("PYTHON · GIT · GITHUB")
            st.title("막히는 코드, 함께 풀어봐요")
            st.write("코드와 명령어를 쉬운 말로 이해하고, 내 학습 기록을 이어가세요.")
            st.markdown("- **파이썬** — 코드 해설과 이어서 질문\n- **Git·GitHub 작업순서** — 해야 할 일과 이유\n- **Git 명령어** — 의미와 실행 후 변화")
            st.divider()
            st.button("Google로 로그인", on_click=st.login if ready else None,
                      type="primary", width="stretch", disabled=not ready)
            if not ready:
                st.info("지금은 로그인 연결을 준비하고 있어요. 잠시 후 다시 접속해 주세요.")
            st.caption("같은 Google 계정으로 로그인하면 다른 기기에서도 저장한 기록을 볼 수 있어요.")


def require_account():
    storage.set(None)  # 매 실행마다 초기화. 다른 사용자의 저장소 객체를 공유하지 않습니다.
    if os.getenv("LEARNING_LOCAL_MODE") == "true":
        switch_account("local")
        st.sidebar.caption("로컬 모드 · 계정 동기화가 꺼져 있습니다.")
        return
    try:
        auth = st.secrets.get("auth", {})
        config = st.secrets.get("supabase", {})
        configured = all(auth.get(k) for k in ("client_id", "client_secret", "redirect_uri", "cookie_secret"))
        configured = configured and auth.get("server_metadata_url") == "https://accounts.google.com/.well-known/openid-configuration"
        configured = configured and config.get("url") and config.get("secret_key")
    except (FileNotFoundError, KeyError):
        configured = False
    if not configured:
        switch_account("signed-out")
        login_screen(ready=False)
        st.stop()
    if not st.user.is_logged_in:
        switch_account("signed-out")
        login_screen()
        st.stop()
    try:
        owner = account_id(st.user)
        switch_account(owner)
        storage.set(CloudStore(config["url"], config["secret_key"], owner))
    except (ValueError, CloudStoreError):
        switch_account("signed-out")
        st.error("로그인 또는 저장소 설정을 확인해 주세요.")
        st.button("다시 로그인하기", on_click=logout)
        st.stop()
    with st.sidebar:
        st.caption("Google 계정으로 로그인됨 · 계정별 클라우드 기록")
        st.button("로그아웃", on_click=logout)
