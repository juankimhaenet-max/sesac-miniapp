"""설명 결과와 마지막 학습 화면을 PC의 SQLite 파일에 보관합니다."""
from contextlib import closing
from hashlib import sha256
import inspect
import json
import os
from pathlib import Path
import sqlite3
from contextvars import ContextVar

from cloud_store import CloudStore, CloudStoreError

storage: ContextVar[CloudStore | None] = ContextVar("learning_storage", default=None)


def connect():
    path = Path(os.getenv("LEARNING_CACHE_DB", str(Path(__file__).parent / ".local/learning.sqlite3")))
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=10)
    db.execute("CREATE TABLE IF NOT EXISTS answers (key TEXT PRIMARY KEY, feature TEXT, signature TEXT, inputs TEXT, answer TEXT, initial INTEGER, used TEXT DEFAULT CURRENT_TIMESTAMP)")
    db.execute("CREATE TABLE IF NOT EXISTS workspaces (feature TEXT PRIMARY KEY, signature TEXT, state TEXT)")
    db.commit()
    return db


# 스트리밍 도입 전과 생성 조건이 동일한 세 버전만 이전 기록 키를 사용한다.
STREAM_COMPAT = {
    "9ca566e64224f95b910d53adb591ef50d1053461b6fb4e62b42cac30397e989f": "c68e568f987a6ada95e8f623ff0b8347cc0a057b58d8fecc1872b4beac13375f",
    "394ac826b9bac5f6e8abf000108de882cbfad788c33eadebbb0df60c24a2e86e": "65d87b3cb0cab4e59e7b8c24f1c26bb8d8da6b9569a7839ef11f4da12f9dc0f3",
    "3dc8cf5ef952b692353647b0029146c14459e44456ce9dc49868dee2efde200d": "e26b2ee5df5954d6e10958912326dc876300a617fc3edf1ce1017cf8a08e953b",
}


def signature(feature):
    config = {name: value for name, value in feature.__globals__.items()
              if name.endswith("PROMPT") or name in ("MODEL", "TEMPERATURE", "MAX_TOKENS", "MAX_INPUT")}
    gateway = Path(__file__).with_name("solar.py").read_text(encoding="utf-8")
    version = sha256((inspect.getsource(feature) + gateway + json.dumps(config, sort_keys=True, ensure_ascii=False)).encode()).hexdigest()
    return STREAM_COMPAT.get(version, version)


def identity(feature, inputs):
    values = list(inputs)
    if values and isinstance(values[0], str):
        values[0] = values[0].strip()
    encoded = json.dumps(values, ensure_ascii=False, sort_keys=True)
    version = signature(feature)
    key = sha256((feature.__name__ + version + encoded).encode()).hexdigest()
    return key, version, encoded


def get_answer(feature, inputs):
    key, _, _ = identity(feature, inputs)
    if cloud := storage.get():
        return cloud.get_answer(key)
    with closing(connect()) as db, db:
        row = db.execute("SELECT answer FROM answers WHERE key=?", (key,)).fetchone()
        if row:
            db.execute("UPDATE answers SET used=CURRENT_TIMESTAMP WHERE key=?", (key,))
            return row[0]
    return None


def save_answer(feature, inputs, answer):
    if not isinstance(answer, str) or not answer.strip():
        return
    key, version, encoded = identity(feature, inputs)
    if cloud := storage.get():
        return cloud.save_answer(key, version, encoded, feature.__name__, answer, len(inputs) == 1)
    with closing(connect()) as db, db:
        db.execute("INSERT OR REPLACE INTO answers(key,feature,signature,inputs,answer,initial) VALUES(?,?,?,?,?,?)",
                   (key, feature.__name__, version, encoded, answer, int(len(inputs) == 1)))


def saved_inputs(feature):
    if cloud := storage.get():
        values = cloud.saved_inputs(feature.__name__, signature(feature))
        order = cloud.load_workspace("history_order:" + feature.__name__, signature(feature)) or []
        return [item for item in order if item in values] + [item for item in values if item not in order]
    with closing(connect()) as db:
        rows = db.execute("SELECT inputs FROM answers WHERE feature=? AND signature=? AND initial=1 ORDER BY used DESC,rowid DESC",
                          (feature.__name__, signature(feature))).fetchall()
    return [json.loads(row[0])[0] for row in rows]


def edit_history(feature, order=None, deleted=None):
    cloud = storage.get()
    if cloud is None:
        raise ValueError("계정에 로그인한 뒤 기록을 편집해 주세요.")
    version = signature(feature)
    if deleted:
        # 질문 원문이 같은 초기 해설과 후속 답변의 캐시를 함께 삭제합니다.
        for text in deleted:
            cloud.request("DELETE", "learning_answers",
                          {"feature": "eq." + feature.__name__, "signature": "eq." + version,
                           "inputs->>0": "eq." + text})
            key = identity(feature, (text,))[0]
            cloud.forget_workspace("reaction_" + key)
            cloud.forget_workspace("card_" + key)
        removed = {identity(feature, (text,))[0] for text in deleted}
        for name in ("quiz_misses", "quiz_review"):
            states = cloud.load_workspace(name, "v1")
            if isinstance(states, dict) and removed.intersection(states):
                cloud.save_workspace(name, "v1", {k:v for k,v in states.items() if k not in removed})
        order_key = "history_order:" + feature.__name__
        order = cloud.load_workspace(order_key, version)
        if isinstance(order, list):
            cloud.save_workspace(order_key, version, [item for item in order if item not in deleted])
        workspace = load_workspace(feature)
        if workspace and workspace.get("source", "").strip() in deleted:
            forget_workspace(feature)
        return
    existing = saved_inputs(feature)
    if len(order) != len(existing) or set(order) != set(existing):
        raise ValueError("기록이 변경되었습니다. 새로고침한 뒤 다시 정렬해 주세요.")
    cloud.save_workspace("history_order:" + feature.__name__, version, order)


def save_workspace(feature, state):
    if cloud := storage.get():
        return cloud.save_workspace(feature.__name__, signature(feature), state)
    with closing(connect()) as db, db:
        db.execute("INSERT OR REPLACE INTO workspaces VALUES(?,?,?)",
                   (feature.__name__, signature(feature), json.dumps(state, ensure_ascii=False)))


def load_workspace(feature):
    if cloud := storage.get():
        return cloud.load_workspace(feature.__name__, signature(feature))
    with closing(connect()) as db:
        row = db.execute("SELECT state FROM workspaces WHERE feature=? AND signature=?",
                         (feature.__name__, signature(feature))).fetchone()
    return json.loads(row[0]) if row else None


def forget_workspace(feature):
    if cloud := storage.get():
        return cloud.forget_workspace(feature.__name__)
    with closing(connect()) as db, db:
        db.execute("DELETE FROM workspaces WHERE feature=?", (feature.__name__,))


STORE_ERRORS = (OSError, sqlite3.Error, ValueError, CloudStoreError)
