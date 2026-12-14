"""HTML 앱용 Python API. OAuth와 비밀 키는 서버에서 처리합니다."""
from functools import wraps
from hashlib import sha256
import hmac
import os
from pathlib import Path
import secrets
import tomllib
from authlib.integrations.flask_client import OAuth
from flask import Flask, jsonify, redirect, request, send_from_directory, session, render_template_string
from urllib.parse import urlsplit
from cloud_store import CloudStore, CloudStoreError
import learning_store as store
from web_features import EXAMPLES, FEATURES

ROOT = Path(__file__).parent

def configuration():
    values = dict(os.environ)
    path = ROOT / ".streamlit/secrets.toml"
    if not values.get("VERCEL") and path.exists():
        local = tomllib.loads(path.read_text(encoding="utf-8"))
        auth, db = local.get("auth", {}), local.get("supabase", {})
        defaults = {"GOOGLE_CLIENT_ID": auth.get("client_id"), "GOOGLE_CLIENT_SECRET": auth.get("client_secret"),
                    "SESSION_SECRET": auth.get("cookie_secret"), "SUPABASE_URL": db.get("url"),
                    "SUPABASE_SECRET_KEY": db.get("secret_key"), "UPSTAGE_API_KEY": local.get("UPSTAGE_API_KEY")}
        for key, value in defaults.items():
            if value:
                values.setdefault(key, value)
    if not values.get("VERCEL"):
        values.setdefault("APP_URL", "http://localhost:8502")
    return values

def owner_id(claims):
    if claims.get("iss") not in ("https://accounts.google.com", "accounts.google.com") or not claims.get("sub"):
        raise ValueError("Google 계정 정보를 확인할 수 없습니다.")
    return sha256(("https://accounts.google.com:" + claims["sub"]).encode()).hexdigest()

def create_app(config=None):
    settings = configuration()
    settings.update(config or {})
    app = Flask(__name__, static_folder="web", static_url_path="/static")
    app.config.update(SECRET_KEY=settings.get("SESSION_SECRET") or secrets.token_hex(32),
                      SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax",
                      SESSION_COOKIE_SECURE=bool(settings.get("VERCEL")), MAX_CONTENT_LENGTH=64 * 1024)
    app.config.update(settings)
    if settings.get("UPSTAGE_API_KEY"):
        os.environ["UPSTAGE_API_KEY"] = settings["UPSTAGE_API_KEY"]
    oauth = OAuth(app)
    oauth.register("google", client_id=settings.get("GOOGLE_CLIENT_ID"), client_secret=settings.get("GOOGLE_CLIENT_SECRET"),
                   server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
                   client_kwargs={"scope": "openid email profile"})
    app.extensions["learning_oauth"] = oauth

    def ready():
        return all(app.config.get(k) for k in ("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "SESSION_SECRET", "SUPABASE_URL", "SUPABASE_SECRET_KEY", "APP_URL"))

    def protected(function):
        @wraps(function)
        def wrapper(*args, **kwargs):
            if not ready() or not session.get("owner"):
                return jsonify(error="Google 로그인이 필요합니다."), 401
            if request.method != "GET" and not hmac.compare_digest(request.headers.get("X-CSRF-Token", ""), session.get("csrf", "invalid")):
                return jsonify(error="화면을 새로고침한 뒤 다시 시도해 주세요."), 403
            token = store.storage.set(CloudStore(app.config["SUPABASE_URL"], app.config["SUPABASE_SECRET_KEY"], session["owner"]))
            try:
                return function(*args, **kwargs)
            finally:
                store.storage.reset(token)
        return wrapper

    @app.after_request
    def headers(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "same-origin"
        response.headers["Content-Security-Policy"] = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
        if request.path.startswith(("/api/", "/auth/", "/oauth2callback")):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.get("/")
    def index():
        return send_from_directory(ROOT / "web", "index.html")

    @app.get("/assets/<name>")
    def asset(name):
        if name not in ("login-cat-stairs.webp", "learning-symbol.webp", "github.svg", "instep-splash.gif", "instep-symbol.svg"):
            return "", 404
        return send_from_directory(ROOT / "assets", name)

    @app.get("/api/session")
    def identity():
        session.setdefault("csrf", secrets.token_urlsafe(32))
        return jsonify(authenticated=bool(ready() and session.get("owner")), configured=bool(ready()), csrf=session["csrf"])

    @app.get("/auth/login")
    def login():
        if not ready():
            return redirect("/?login=unavailable")
        session.clear()
        return oauth.google.authorize_redirect(app.config["APP_URL"].rstrip("/") + "/oauth2callback")

    @app.post("/auth/switch")
    @protected
    def switch_account():
        state = secrets.token_urlsafe(32)
        response = oauth.google.authorize_redirect(
            app.config["APP_URL"].rstrip("/") + "/oauth2callback",
            state=state, prompt="select_account")
        session["switch_state"] = state
        return jsonify(url=response.headers["Location"])

    def switch_result(status):
        origin = urlsplit(app.config["APP_URL"])
        return render_template_string(
            (ROOT / "web/oauth-complete.html").read_text(encoding="utf-8"),
            origin=f"{origin.scheme}://{origin.netloc}", status=status)

    @app.get("/oauth2callback")
    def callback():
        switching = bool(session.get("switch_state") and hmac.compare_digest(
            request.args.get("state", ""), session["switch_state"]))
        if switching:
            session.pop("switch_state", None)
        try:
            token = oauth.google.authorize_access_token()
            owner = owner_id(token["userinfo"])
        except Exception:
            if switching:
                return switch_result("cancelled")
            if not session.get("owner"):
                session.clear()
            return redirect("/?login=failed")
        session.clear()
        session.update(owner=owner, csrf=secrets.token_urlsafe(32))
        if switching:
            return switch_result("success")
        return redirect("/")

    @app.post("/auth/logout")
    @protected
    def logout():
        session.clear()
        return jsonify(ok=True)

    def feature(name):
        if not isinstance(name, str) or name not in FEATURES:
            raise ValueError("학습 메뉴를 선택해 주세요.")
        return FEATURES[name]

    @app.get("/api/state")
    @protected
    def get_state():
        name = request.args.get("feature")
        fn = feature(name)
        return jsonify(workspace=store.load_workspace(fn), history=store.saved_inputs(fn), examples=EXAMPLES[name])

    @app.post("/api/ask")
    @protected
    def ask():
        data = request.get_json(silent=True) or {}
        if not isinstance(data, dict):
            raise ValueError("입력 형식을 확인해 주세요.")
        name = data.get("feature")
        fn = feature(name)
        text = data.get("text")
        if not isinstance(text, str) or not text.strip():
            store.forget_workspace(fn)
            raise ValueError("코드나 질문을 입력해 주세요.")
        if len(text) > 12000:
            raise ValueError("입력은 12,000자 이내로 줄여 주세요.")
        text = text.strip()
        previous = store.load_workspace(fn) if name == "python" and data.get("follow") is True else None
        if previous:
            inputs = (previous["source"], previous["history"], text)
        else:
            store.forget_workspace(fn)
            inputs = (text,)
        answer = store.get_answer(fn, inputs)
        cached = answer is not None
        if not cached:
            try:
                answer = fn(*inputs)
                if not isinstance(answer, str) or not answer.strip():
                    raise ValueError("빈 답변")
            except Exception:
                return jsonify(error="답변을 생성하지 못했습니다. 잠시 후 다시 시도해 주세요."), 502
            store.save_answer(fn, inputs, answer)
        if name == "python":
            workspace = {"source": previous["source"] if previous else text,
                         "history": previous["history"] + [{"role": "user", "content": text}, {"role": "assistant", "content": answer}] if previous else [{"role": "assistant", "content": answer}]}
        else:
            workspace = {"source": text, "answer": answer}
        store.save_workspace(fn, workspace)
        return jsonify(workspace=workspace, cached=cached, history=store.saved_inputs(fn))

    @app.errorhandler(ValueError)
    def invalid(error):
        return jsonify(error=str(error)), 400

    @app.errorhandler(CloudStoreError)
    def unavailable(error):
        return jsonify(error=str(error)), 503

    return app

