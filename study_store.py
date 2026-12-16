"""인증된 소유자의 PDF와 교재만 관리한다."""
import time
from uuid import uuid4

import requests
from cloud_store import CloudStoreError

PROJECTS = "study_projects"
UNITS = "study_units"
VERSION = 1


class StudyError(Exception):
    def __init__(self, message="입력 내용을 확인해 주세요.", status=400):
        super().__init__(message)
        self.status = status


def require(ok):
    if not ok:
        raise StudyError()


def label(value, limit=120):
    require(isinstance(value, str) and 0 < len(value.strip()) <= limit and "\0" not in value)
    return value.strip()


class StudyStore:
    def __init__(self, cloud):
        self.cloud = cloud
        self.query = cloud.request

    def file(self, pid, operation):
        base = self.cloud.url.split("/rest/v1/")[0] + "/storage/v1"
        path = f"/instep-study/{self.cloud.owner}/{pid}.pdf"
        route = {"upload":"/object/upload/sign", "read":"/object/sign", "delete":"/object"}[operation]
        try:
            result = requests.request("DELETE" if operation=="delete" else "POST",
                                      base + route + path, headers=self.cloud.headers,
                                      json={"expiresIn":300} if operation=="read" else {},
                                      timeout=15)
            if operation == "delete":
                if result.status_code in (400,404) and result.json().get("error") in ("not_found","NoSuchKey"):
                    return
                result.raise_for_status()
                return
            result.raise_for_status()
            url = result.json()["url" if operation=="upload" else "signedURL"]
            if url.startswith(route + path + "?"):
                return base + url
        except (requests.RequestException, ValueError, KeyError, TypeError, AttributeError):
            pass
        raise CloudStoreError()

    def project(self, pid):
        rows = self.query("GET", PROJECTS, {"id":"eq."+pid})
        if not rows or rows[0]["status"]=="retired":
            raise StudyError("프로젝트를 찾을 수 없어요.",404)
        return rows[0]

    def load(self,idx):
        rows = self.query("GET",UNITS,{"id":"eq."+self.pid,"idx":f"eq.{idx}"})
        if not rows:
            raise StudyError("단원이 없어요.",404)
        return rows[0]

    def patch(self,idx,revision,changes):
        return self.query("PATCH",UNITS,{"id":"eq."+self.pid,"idx":f"eq.{idx}",
            "revision":f"eq.{revision}"},changes,count=True)

    def units(self, pid):
        return self.query("GET", UNITS, {"id":"eq."+pid, "order":"idx.asc",
            "select":"idx,title,first_page,last_page,done,state,version,lease"})

    def create(self, data):
        import re
        title = label(data.get("title"))
        digest = label(data.get("digest"),64)
        require(re.fullmatch("[0-9a-f]{64}",digest))
        for name, maximum in (("pages",300),("size",20971520),("total",900)):
            require(type(data.get(name)) is int and 1 <= data[name] <= maximum)
        if data.get("copy") is not True:
            rows = self.query("GET", PROJECTS, {"digest":"eq."+digest,"order":"updated.desc"})
            if rows:
                return {"duplicate":rows[0]["id"],"status":rows[0]["status"]}
        pid = str(uuid4())
        self.query("POST",PROJECTS,row=dict(id=pid,title=title,digest=digest,status="draft",
            total=data["total"],pages=data["pages"],size=data["size"],current_unit=1,
            warnings=str(data.get("warnings",""))[:2000],updated=self.cloud.now()))
        return {"id":pid}

    def add_unit(self, project, data, idx):
        source = data.get("source")
        require(isinstance(source,list) and 1 <= len(source) <= 10)
        previous = 1
        clean = []
        for page in source:
            require(isinstance(page,dict) and type(page.get("page")) is int
                    and previous <= page["page"] <= project["pages"])
            previous = page["page"]
            label(page.get("text"),8000)
            clean.append(dict(page=previous,text=page["text"]))
        require(sum(len(p["text"]) for p in clean) <= 8000)
        self.query("POST",UNITS,row=dict(id=project["id"],idx=idx,title=label(data.get("title")),
            first_page=clean[0]["page"],last_page=previous,source=clean,done=False,
            version=VERSION,state="pending",revision=0,lease=0,chat=[],attempts=[]),
            ignore_duplicates=True)

    def visible(self, projects):
        for project in projects:
            if project["status"]!="retired":
                yield project
            elif project["upload_until"]<=time.time():
                try:
                    self.file(project["id"],"delete")
                    self.query("DELETE",PROJECTS,{"id":"eq."+project["id"],"status":"eq.retired"})
                except CloudStoreError:
                    pass

    def delete(self, pid):
        filters = {"id":"eq."+pid}
        self.query("PATCH",PROJECTS,filters,{"status":"deleting"})
        self.file(pid,"delete")
        if self.project(pid).get("upload_until",0) > time.time():
            # 이미 발급된 PUT이 삭제 뒤 완료될 수 있다. 권한 만료 후 한 번 더 정리한다.
            self.query("DELETE",UNITS,filters)
            self.query("PATCH",PROJECTS,filters,dict(status="retired",title="",warnings="",digest="",
                pages=1,total=1,current_unit=1,size=0,auto_generate=False))
        else:
            self.query("DELETE",PROJECTS,filters)
        return {"deleted":True}
