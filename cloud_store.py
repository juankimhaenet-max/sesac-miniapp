"""서버에서만 사용하는 사용자별 Supabase 저장소. 비밀 키를 브라우저에 보내지 않습니다."""
from datetime import datetime, timezone
from urllib.parse import urlparse

import requests


class CloudStoreError(Exception):
    pass


class CloudStore:
    def __init__(self, url, key, owner):
        parsed = urlparse(url)
        if parsed.scheme != "https" or not parsed.hostname or not owner or not key:
            raise CloudStoreError("클라우드 저장소 설정을 확인해 주세요.")
        self.url = url.rstrip("/") + "/rest/v1/"
        self.owner = owner
        self.headers = {"apikey": key, "Content-Type": "application/json"}
        # 신규 secret key는 JWT가 아니므로 Authorization에 넣지 않습니다.
        if not key.startswith("sb_secret_"):
            self.headers["Authorization"] = "Bearer " + key

    def request(self, method, table, params=None, row=None, *, ignore_duplicates=False, count=False):
        params = dict(params or {})
        if method != "POST":
            params["owner_id"] = "eq." + self.owner
        if row is not None:
            row = {**row, "owner_id": self.owner}
        prefer = "resolution=ignore-duplicates" if ignore_duplicates else "resolution=merge-duplicates"
        prefer += ",count=exact" if count else ",return=minimal"
        try:
            result = requests.request(method, self.url + table, params=params, json=row,
                                      headers={**self.headers, "Prefer": prefer},
                                      timeout=15)
            result.raise_for_status()
            if count:
                return int(result.headers.get("Content-Range", "").rsplit("/", 1)[-1])
            return result.json() if result.content else []
        except (requests.RequestException, ValueError):
            # 원본 오류에는 요청 헤더나 응답 내용이 포함될 수 있으므로 노출하지 않습니다.
            raise CloudStoreError("클라우드 기록을 읽거나 저장하지 못했습니다. 연결과 DB 설정을 확인해 주세요.") from None

    def get_answer(self, key):
        rows = self.request("GET", "learning_answers", {"key": "eq." + key, "select": "answer"})
        if not rows:
            return None
        self.request("PATCH", "learning_answers", {"key": "eq." + key}, {"used": self.now()})
        return rows[0]["answer"]

    @staticmethod
    def now():
        return datetime.now(timezone.utc).isoformat()

    def save_answer(self, key, version, encoded, feature, answer, initial):
        import json
        self.request("POST", "learning_answers", {"on_conflict": "owner_id,key"},
                     {"key": key, "signature": version, "inputs": json.loads(encoded), "feature": feature,
                      "answer": answer, "initial": bool(initial), "used": self.now()})

    def saved_inputs(self, feature, version):
        # PostgREST의 기본 반환 상한을 넘는 기록도 페이지별로 끝까지 읽습니다.
        values, offset = [], 0
        while True:
            rows = self.request("GET", "learning_answers", {"feature": "eq." + feature,
                "signature": "eq." + version, "initial": "eq.true", "select": "inputs",
                "order": "used.desc,key.asc", "limit": "100", "offset": str(offset)})
            values.extend(row["inputs"][0] for row in rows)
            if len(rows) < 100:
                return values
            offset += len(rows)

    def save_workspace(self, feature, version, state):
        self.request("POST", "learning_workspaces", {"on_conflict": "owner_id,feature"},
                     {"feature": feature, "signature": version, "state": state})

    def insert_workspace(self, feature, version, state):
        self.request("POST", "learning_workspaces", {"on_conflict": "owner_id,feature"},
                     {"feature": feature, "signature": version, "state": state}, ignore_duplicates=True)

    def load_workspace(self, feature, version):
        rows = self.request("GET", "learning_workspaces", {"feature": "eq." + feature,
                            "signature": "eq." + version, "select": "state"})
        return rows[0]["state"] if rows else None

    def forget_workspace(self, feature):
        self.request("DELETE", "learning_workspaces", {"feature": "eq." + feature})
