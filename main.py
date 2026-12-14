"""Vercel Flask 진입점. 기존 Streamlit 앱은 app.py로 실행합니다."""
from web_server import create_app
app = create_app()
if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8502)
