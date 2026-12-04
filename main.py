from pathlib import Path

import streamlit as st

# Vercel의 Python ASGI 진입점입니다. 기존 Streamlit 화면은 그대로 실행합니다.
app = st.App(Path(__file__).with_name("app.py"))
