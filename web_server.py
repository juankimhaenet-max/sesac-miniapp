"""HTML 앱용 Python API. OAuth와 비밀 키는 서버에서 처리합니다."""
from datetime import datetime, timezone
from functools import wraps
from hashlib import sha256
import hmac
import quiz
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
        response.headers["Content-Security-Policy"] = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://*.googleusercontent.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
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
        return jsonify(authenticated=bool(ready() and session.get("owner")), configured=bool(ready()),
                       csrf=session["csrf"], account_name=session.get("account_name", ""),
                       account_email=session.get("account_email", ""),
                       account_picture=session.get("account_picture", ""))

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
        claims = token["userinfo"]
        picture = claims.get("picture", "")
        parsed_picture = urlsplit(picture)
        if parsed_picture.scheme != "https" or not (parsed_picture.hostname or "").endswith(".googleusercontent.com"):
            picture = ""
        session.update(owner=owner, csrf=secrets.token_urlsafe(32),
                       account_name=claims.get("name", ""), account_email=claims.get("email", ""),
                       account_picture=picture)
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

    def reaction_keys(filters, reaction):
        cloud = store.storage.get()
        ranked = []
        offset = 0
        while True:
            reactions = cloud.request("GET", "learning_workspaces", {
                "feature": "like.reaction_*", "select": "feature,state",
                "order": "feature.asc", "limit": 100, "offset": offset,
            })
            keys = [row["feature"].removeprefix("reaction_") for row in reactions
                    if row["state"] == reaction and row["feature"].startswith("reaction_")]
            for start in range(0, len(keys), 50):
                ranked.extend(cloud.request("GET", "learning_answers", {
                    **filters, "key": "in.(" + ",".join(keys[start:start+50]) + ")",
                    "select": "key,used",
                }))
            if len(reactions) < 100:
                break
            offset += len(reactions)
        ranked.sort(key=lambda row: row["key"])
        ranked.sort(key=lambda row: row["used"], reverse=True)
        return [row["key"] for row in ranked]

    def ordered_keys(query, order, reaction=""):
        if reaction:
            keys = reaction_keys(query, reaction)
        else:
            keys = []
            while True:
                batch = store.storage.get().request("GET", "learning_answers", {
                    **query, "select": "key", "order": "used.desc,key.asc",
                    "limit": 500, "offset": len(keys)})
                keys.extend(row["key"] for row in batch)
                if len(batch) < 500:
                    break
        current, known = set(keys), set(order)
        return [k for k in keys if k not in known] + [k for k in order if k in current]

    @app.post("/api/dashboard/order")
    @protected
    def dashboard_order():
        data = request.get_json(silent=True)
        items = data.get("items") if isinstance(data, dict) else None
        if (not isinstance(items, list) or not 2 <= len(items) <= 20
                or not all(isinstance(k, str) for k in items) or len(set(items)) != len(items)):
            raise ValueError("정렬할 카드를 확인해 주세요.")
        cloud = store.storage.get()
        order = cloud.load_workspace("dashboard_order", "v1") or []
        filters = [f"and(feature.eq.{fn.__name__},signature.eq.{store.signature(fn)})"
                   for fn in FEATURES.values()]
        keys = ordered_keys({"initial":"eq.true", "or":"(" + ",".join(filters) + ")"}, order)
        chosen = set(items)
        if not chosen.issubset(keys):
            raise ValueError("학습 기록이 바뀌었습니다. 다시 시도해 주세요.")
        replacements = iter(items)
        cloud.save_workspace("dashboard_order", "v1",
                             [next(replacements) if k in chosen else k for k in keys])
        return jsonify(ok=True)

    @app.post("/api/quiz/start")
    @protected
    def quiz_start():
        cloud = store.storage.get()
        try:
            questions = quiz.create(cloud, cloud.load_workspace("quiz_misses", "v1") or {})
        except CloudStoreError:
            raise
        except Exception:
            return jsonify(error="문제를 만들거나 검토하지 못했어요. 잠시 후 다시 시도해 주세요."), 502
        token = secrets.token_hex(16)
        if questions:
            cloud.save_workspace("quiz_round", "v1", dict(token=token, questions=questions))
        return jsonify(token=token, questions=[{k:v for k,v in q.items()
            if k in ("feature","question","code","options")} for q in questions])

    @app.post("/api/quiz/answer")
    @protected
    def quiz_answer():
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            raise ValueError("선택한 보기를 확인해 주세요.")
        cloud = store.storage.get()
        active = cloud.load_workspace("quiz_round", "v1")
        index, choice = data.get("index"), data.get("choice")
        if not active or active["token"] != data.get("token"):
            raise ValueError("퀴즈가 만료됐어요. 새로 시작해 주세요.")
        if (type(index) is not int or not 0 <= index < len(active["questions"])
                or type(choice) is not int or not 0 <= choice < 4):
            raise ValueError("선택한 보기를 확인해 주세요.")
        q = active["questions"][index]
        misses = cloud.load_workspace("quiz_misses", "v1") or {}
        if choice == q["correct"]:
            misses.pop(q["key"], None)
        else:
            misses[q["key"]] = q["question"]
        cloud.save_workspace("quiz_misses", "v1", misses)
        now = datetime.now(timezone.utc)
        entry = {k:q[k] for k in ("feature", "question", "code", "options", "correct", "reasons") if k in q}
        entry.update(choice=choice, answered=now.isoformat(),
                     result="correct" if choice == q["correct"] else "wrong")
        cloud.save_workspace("quizlog_" + now.strftime("%Y%m%d%H%M%S%f") + secrets.token_hex(6), "v1", entry)
        return jsonify(q)

    @app.get("/api/quiz/history")
    @protected
    def quiz_history():
        page = int(request.args.get("page", "0"))
        result = request.args.get("result", "all")
        if not 0 <= page <= 100000 or result not in ("all", "correct", "wrong"):
            raise ValueError("퀴즈 기록 조건을 확인해 주세요.")
        query = {"feature": "like.quizlog_*", "signature": "eq.v1", "select": "state",
                 "order": "feature.desc", "offset": page * 20, "limit": 21}
        subject = request.args.get("feature", "all")
        if subject != "all":
            feature(subject)
            query["state->>feature"] = "eq." + subject
        if result != "all":
            query["state->>result"] = "eq." + result
        rows = store.storage.get().request("GET", "learning_workspaces", query)
        return jsonify(items=[row["state"] for row in rows[:20]], more=len(rows)>20)

    @app.get("/api/dashboard")
    @protected
    def dashboard():
        subject = request.args.get("feature", "all")
        page = int(request.args.get("page", "0"))
        if not 0 <= page <= 100000:
            raise ValueError("페이지 번호를 확인해 주세요.")
        subjects = FEATURES if subject == "all" else {subject: feature(subject)}
        names = {fn.__name__: name for name, fn in subjects.items()}
        filters = [f"and(feature.eq.{fn.__name__},signature.eq.{store.signature(fn)})"
                   for fn in subjects.values()]
        query = {"initial": "eq.true", "or": "(" + ",".join(filters) + ")"}
        default_filter = "important" if request.args.get("important") == "1" else ""
        reaction = request.args.get("reaction", default_filter)
        if reaction not in ("", "unknown", "hard", "unsure", "important"):
            raise ValueError("감정표현을 확인해 주세요.")
        order = store.storage.get().load_workspace("dashboard_order", "v1") or []
        keys = []
        if reaction or order:
            keys = ordered_keys(query, order, reaction)[page*20:page*20+21]
            if not keys:
                return jsonify(cards=[], more=False)
            query["key"] = "in.(" + ",".join(keys) + ")"
        rows = store.storage.get().request("GET", "learning_answers", {
            **query, "select": "key,feature,inputs,answer", "order": "used.desc,key.asc",
            "limit": 21, "offset": 0 if keys else page * 20,
        })
        if keys:
            rows.sort(key=lambda row: keys.index(row["key"]))
        cards = [dict(key=row["key"], feature=names[row["feature"]], source=row["inputs"][0],
                      answer=row["answer"]) for row in rows[:20]]
        if reaction:
            for card in cards:
                card["reaction"] = reaction
        elif cards:
            keys = ",".join("reaction_" + card["key"] for card in cards)
            reactions = store.storage.get().request("GET", "learning_workspaces", {
                "feature": f"in.({keys})", "select": "feature,state"
            })
            saved = {row["feature"]: row["state"] for row in reactions}
            for card in cards:
                card["reaction"] = saved.get("reaction_" + card["key"], "")
        return jsonify(cards=cards, more=len(rows)>20)

    @app.post("/api/dashboard/reaction")
    @protected
    def set_reaction():
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            raise ValueError("학습 기록을 확인해 주세요.")
        key, reaction = data.get("key"), data.get("reaction")
        if (not isinstance(key, str) or len(key) != 64 or any(c not in "0123456789abcdef" for c in key)
                or reaction not in ("", "unknown", "hard", "unsure", "important")):
            raise ValueError("감정표현을 확인해 주세요.")
        cloud = store.storage.get()
        if not cloud.request("GET", "learning_answers", {
                "key": "eq." + key, "initial": "eq.true", "select": "key"}):
            return jsonify(error="기록을 찾을 수 없어요."), 404
        if reaction:
            cloud.save_workspace("reaction_" + key, "v1", reaction)
        else:
            cloud.forget_workspace("reaction_" + key)
        return jsonify(reaction=reaction)

    def with_reaction(fn, workspace):
        if not workspace:
            return workspace
        if fn.__name__ == "explain_python" and workspace.get("history"):
            from web_features import python
            adapt_python_heading = python["adapt_python_heading"]
            workspace = {**workspace, "history": [dict(message) for message in workspace["history"]]}
            workspace["history"][0]["content"] = adapt_python_heading(
                workspace["source"], workspace["history"][0]["content"])
        key = store.identity(fn, (workspace["source"],))[0]
        reaction = store.storage.get().load_workspace("reaction_" + key, "v1")
        return {**workspace, "key": key, "reaction": reaction or ""}

    @app.get("/api/state")
    @protected
    def get_state():
        name = request.args.get("feature")
        fn = feature(name)
        return jsonify(workspace=with_reaction(fn, store.load_workspace(fn)), history=store.saved_inputs(fn), examples=EXAMPLES[name])

    @app.post("/api/history")
    @protected
    def update_history():
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            raise ValueError("기록 편집 내용을 확인해 주세요.")
        fn = feature(data.get("feature"))
        action = data.get("action")
        items = data.get("items")
        if action not in ("delete", "reorder") or not isinstance(items, list) or not items or any(
                not isinstance(item, str) or not item.strip() or len(item) > 12000 for item in items):
            raise ValueError("편집할 기록을 선택해 주세요.")
        if len(set(items)) != len(items):
            raise ValueError("중복된 기록을 확인해 주세요.")
        if action == "delete":
            store.edit_history(fn, deleted=items)
        else:
            store.edit_history(fn, order=items)
        return jsonify(workspace=with_reaction(fn, store.load_workspace(fn)), history=store.saved_inputs(fn))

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
        return jsonify(workspace=with_reaction(fn, workspace), cached=cached, history=store.saved_inputs(fn))

    @app.errorhandler(ValueError)
    def invalid(error):
        return jsonify(error=str(error)), 400

    @app.errorhandler(CloudStoreError)
    def unavailable(error):
        return jsonify(error=str(error)), 503

    return app

