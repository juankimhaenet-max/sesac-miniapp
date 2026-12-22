"""공용 교재는 읽기 전용, 진도와 생성 결과는 로그인 계정별로 저장한다."""
from functools import lru_cache
import json
import time
from pathlib import Path

from flask import send_file

from study_store import VERSION, StudyError, require

ROOT = Path(__file__).parent / "study_catalog"
BOOKS = {p["id"]:p for p in json.loads((ROOT/"index.json").read_text("utf8"))}
TABLE = "learning_workspaces"


@lru_cache(maxsize=len(BOOKS))
def book_units(pid):
    path = ROOT / f"day{BOOKS[pid]['day']}.json"
    return json.loads(path.read_text("utf8"))


def key(pid,idx):
    return f"study.{pid}.{idx}"


def catalog(cloud):
    rows = cloud.request("GET",TABLE,{"feature":"like.study.*","select":
        "feature,done:state->>done,current_unit:state->>current_unit,updated:state->>updated"})
    states = {r["feature"]:r for r in rows}
    projects = []
    for pid,book in BOOKS.items():
        meta = states.get(key(pid,0),{})
        completed = sum(states.get(key(pid,i),{}).get("done")=="true" for i in range(1,book["total"]+1))
        projects.append(dict(book,default=True,current_unit=int(meta.get("current_unit") or 1),
            auto_generate=states.get(key(pid,-1),{}).get("done")=="true",updated=meta.get("updated") or "",completed=completed,status="ready"))
    return projects


class Book:
    def __init__(self,cloud,pid):
        self.cloud=cloud
        self.pid=pid

    def project(self,pid):
        return dict(BOOKS[pid],status="ready",default=True)

    def load(self,idx):
        state=self.cloud.load_workspace(key(self.pid,idx),"v1") or {}
        return dict({"done":False,"lease":0,"revision":0,"version":VERSION,"state":"pending",
                     "chat":[],"attempts":[],**book_units(self.pid)[idx-1]},**state)

    def patch(self,idx,revision,changes):
        name=key(self.pid,idx)
        self.cloud.insert_workspace(name,"v1",{"revision":0})
        state=self.cloud.load_workspace(name,"v1")
        if not state or state["revision"]!=revision:
            return False
        return self.cloud.request("PATCH",TABLE,{"feature":"eq."+name,"state->>revision":f"eq.{revision}"},
            {"state":dict(state,**changes)},count=True)

    def dispatch(self,action,data):
        from study_api import index
        from study_lessons import handle
        pid=self.pid
        if action=="read":
            return dict(url=f"/api/study/{pid}/original")
        if action=="detail":
            project=next(p for p in catalog(self.cloud) if p["id"]==pid)
            rows=self.cloud.request("GET",TABLE,{"feature":f"like.study.{pid}.*",
                "select":"feature,done:state->>done,status:state->>state,lease:state->>lease"})
            states={r["feature"]:r for r in rows}
            units=[]
            for u in book_units(pid):
                r=states.get(key(pid,u["idx"]),{})
                units.append(dict(idx=u["idx"],title=u["title"],first_page=u["first_page"],
                    last_page=u["last_page"],done=r.get("done")=="true",lease=int(r.get("lease") or 0),
                    state=r.get("status") or ("ready" if u.get("lesson") else "pending")))
            return dict(project=project,units=units)
        if action=="auto":
            require(type(data.get("enabled")) is bool)
            self.cloud.save_workspace(key(pid,-1),"v1",dict(done=data["enabled"]))
            return {"saved":True}
        idx=index(BOOKS[pid],data)
        if action=="progress":
            if "done" in data:
                require(type(data["done"]) is bool)
                u=self.load(idx)
                if u["lease"]>time.time() or not self.patch(idx,u["revision"],dict(done=data["done"],revision=u["revision"]+1)):
                    raise StudyError("처리 중이에요. 잠시 후 다시 시도하세요.",409)
            else:
                self.cloud.save_workspace(key(pid,0),"v1",dict(current_unit=idx,updated=self.cloud.now()))
            return {"saved":True}
        return handle(self,pid,idx,action,data)


def original(pid):
    if pid not in BOOKS:
        return "",404
    return send_file(ROOT/f"day{BOOKS[pid]['day']}.pdf",mimetype="application/pdf",conditional=True)
