import copy
import unittest
from unittest.mock import patch

from cloud_store import CloudStore, CloudStoreError
import test_web
from study_store import StudyStore


class MemoryDB:
    def __init__(self):
        self.tables = {"study_projects": [], "study_units": []}

    def request(self, cloud, method, table, params=None, row=None, **kw):
        rows = self.tables[table]
        filters = {k: v[3:] for k, v in (params or {}).items() if v.startswith("eq.")}
        found = [r for r in rows if r["owner_id"] == cloud.owner and all(
            str(r[k]) == v for k, v in filters.items())]
        if method == "GET":
            return copy.deepcopy(found)
        if method == "POST":
            item = dict(row, owner_id=cloud.owner)
            if not any(all(r.get(k) == item.get(k) for k in ("id","idx","owner_id")) for r in rows):
                rows.append(item)
        for r in found:
            if method == "PATCH":
                r.update(row)
            if method == "DELETE":
                rows.remove(r)
        return len(found)


class Base(unittest.TestCase):
    def setUp(self):
        test_web.WebTests.setUp(self)
        self.db = MemoryDB()
        self.login()
        for mock in (patch.object(CloudStore, "request", autospec=True, side_effect=self.db.request),
                     patch.object(StudyStore, "file", return_value="https://example.supabase.co/file")):
            mock.start()
            self.addCleanup(mock.stop)
        self.meta = dict(title="교재", digest="a"*64, total=1, pages=1, size=100)
        self.pid = self.post("create", **self.meta).json["id"]
        self.post(self.pid+"/unit", idx=1, title="개념", source=[dict(page=1,text="실습")])
        self.post(self.pid+"/finish")

    login = test_web.WebTests.login

    def post(self, action, **body):
        return self.client.post("/api/study/"+action, json=body, headers={"X-CSRF-Token":"csrf"})


class StoreTests(Base):
    def test_scope(self):
        self.assertEqual(self.client.post("/api/study/create", json={}).status_code, 403)
        self.assertEqual(self.post("create", **self.meta).json["duplicate"], self.pid)
        self.login("bob")
        for action in ("read","delete","progress","lesson"):
            self.assertEqual(self.post(self.pid+"/"+action, idx=1).status_code,404)
        self.assertNotIn("duplicate", self.post("create", **self.meta).json)

    def test_delete_retry(self):
        with patch.object(StudyStore,"file",side_effect=CloudStoreError()):
            self.assertGreaterEqual(self.post(self.pid+"/delete").status_code,400)
        self.assertEqual(self.post(self.pid+"/read").status_code,409)
        self.assertEqual(self.post(self.pid+"/delete").status_code,200)
        self.assertEqual(self.post(self.pid+"/read").status_code,404)

LESSON = dict(title="파이썬 실습",sections=[dict(title="출력",text="값을 화면에 보여 줍니다.",page=1)],
    concepts=[dict(title="출력",text="값을 보여 줍니다.",example="print(1)",analogy="게시판",page=1)],
    diagram=["입력","출력"],code="print(1)")
QUESTION = dict(question="어떤 함수가 값을 보여 주나요?",options=["print","input","type","len"],
                correct=0,reason="출력 함수입니다.",page=1)


class LessonTests(Base):
    def run_action(self, name, **fields):
        return self.post(self.pid+"/"+name, idx=1, **fields)

    def test_cache(self):
        with patch("study_lessons.generate",return_value=LESSON) as generate:
            self.assertEqual(self.run_action("lesson").status_code,200)
            self.assertEqual(self.run_action("lesson").status_code,200)
            self.assertEqual(generate.call_count,1)
        with patch("study_lessons.generate",side_effect=[{"questions":[QUESTION]},{"answers":[0]}]):
            result = self.run_action("quiz").json
            self.assertNotIn("correct",result["quiz"][0])
            self.assertNotIn("reason",result["quiz"][0])
            self.assertEqual(self.run_action("answer",choices=[1]).json["attempts"][0]["results"][0]["correct"],0)

    def test_citations_and_retry(self):
        with patch("study_lessons.generate",return_value=dict(LESSON,sections=[dict(title="출력",text="예",page=5)])):
            self.assertEqual(self.run_action("lesson").status_code,502)
        with patch("study_lessons.generate",return_value=LESSON):
            self.assertEqual(self.run_action("lesson").status_code,200)

    def test_concurrent(self):
        def during(*args):
            with self.app.test_client() as client:
                with client.session_transaction() as s:s.update(owner='alice',csrf='csrf')
                resp=client.post('/api/study/'+self.pid+'/lesson',json={"idx":1},headers={'X-CSRF-Token':'csrf'})
                self.assertEqual(resp.status_code,409)
            self.db.tables["study_projects"][0]["status"]="deleting"
            return LESSON
        with patch("study_lessons.generate",side_effect=during):
            self.assertEqual(self.run_action("lesson").status_code,409)
            self.assertFalse(self.db.tables["study_units"][0].get("lesson"))

class CatalogTests(unittest.TestCase):
    def test_default_projects(self):
        import hashlib
        from study_catalogue import BOOKS, ROOT, book_units
        self.assertEqual(len(BOOKS),10)
        for pid,book in BOOKS.items():
            self.assertEqual(hashlib.sha256((ROOT/f"day{book['day']}.pdf").read_bytes()).hexdigest(),book["digest"])
            units=book_units(pid)
            self.assertEqual(len(units),book["total"])
            self.assertEqual([p["page"] for u in units for p in u["source"]], list(range(2,book["pages"]+1)))
            self.assertTrue(units[0]["lesson"]["concepts"])

class LifecycleTests(Base):
    def test_progress_and_auto(self):
        self.assertEqual(self.post(self.pid+"/auto",enabled=True).status_code,200)
        self.assertTrue(self.post(self.pid+"/detail").json["project"]["auto_generate"])
        self.db.tables["study_projects"][0]["current_unit"]=2
        self.post(self.pid+"/progress",idx=1,done=True)
        self.assertEqual(self.db.tables["study_projects"][0]["current_unit"],2)

    def test_outstanding_upload(self):
        self.db.tables["study_projects"][0]["upload_until"]=9999999999
        self.post(self.pid+"/delete")
        self.assertEqual(self.db.tables["study_projects"][0]["status"],"retired")
        self.assertEqual(self.post(self.pid+"/read").status_code,404)
        self.assertFalse(self.db.tables["study_units"])


class FolderTests(Base):
    def test_folder_storage_is_account_scoped(self):
        folder_id = "11111111-1111-4111-8111-111111111111"
        saved = {}
        with patch.object(CloudStore, "save_workspace", autospec=True,
                          side_effect=lambda cloud, key, version, state: saved.update({cloud.owner: state})), patch.object(
                CloudStore, "load_workspace", autospec=True,
                side_effect=lambda cloud, key, version: saved.get(cloud.owner)):
            state = {"folders": [{"id": folder_id, "name": "AI 기초", "color":"mint", "symbol":"★"}],
                     "placements": {self.pid: folder_id, "22222222-2222-4222-8222-222222222222": folder_id},
                     "order": [self.pid]}
            self.assertEqual(self.post("folders", **state).status_code, 200)
            self.assertEqual(self.client.get("/api/study/folders").json, state)
            self.login("bob")
            self.assertEqual(self.client.get("/api/study/folders").json["placements"], {})
            self.assertEqual(self.post("folders", folders=[], placements=state["placements"]).status_code, 400)


class StudyIntegrationTests(Base):
    def test_exam_covers_unopened_units(self):
        from study_catalogue import BOOKS
        pid = next(iter(BOOKS))
        questions = [dict(QUESTION, page=i, question=f"문제 {i}") for i in (1, 2, 3)]
        with patch("study_lessons.build_quiz", return_value=questions), patch.object(
                CloudStore, "load_workspace", return_value=None), patch.object(CloudStore, "save_workspace") as save:
            reply = self.client.post("/api/quiz/start",
                json={"subject":"study", "project":pid, "exam":True, "count":3},
                headers={"X-CSRF-Token":"csrf"})
            self.assertEqual(reply.status_code, 200)
            self.assertEqual(len(reply.json["questions"]), 3)
            self.assertTrue(all("correct" not in q for q in reply.json["questions"]))
            saved = save.call_args.args[2]
            self.assertEqual(saved["origin"], "exam")
            n = BOOKS[pid]["total"]
            for i, q in enumerate(saved["questions"]):
                self.assertTrue(i*n//3 < q["unit"] <= (i+1)*n//3)
                self.assertEqual(q["project_id"], pid)

    def test_previous_attempts_and_project_scope(self):
        projects = [{"id": self.pid, "title": "첫 교재"},
                    {"id": "22222222-2222-4222-8222-222222222222", "title": "두 번째 교재"}]
        attempt = {"date": "2026-12-16T00:00:00Z", "results": [{"choice": 1, "correct": 0}]}
        units = [(project, dict(idx=1, title=project["title"], lesson=LESSON,
                               quiz=[dict(QUESTION, question=project["title"])], attempts=[attempt]))
                 for project in projects]
        with patch("study_api.learning_units", return_value=units), patch.object(
                CloudStore, "request", return_value=[]), patch.object(
                CloudStore, "load_workspace", return_value=None), patch.object(CloudStore, "save_workspace") as save:
            activity = self.client.get("/api/study/activity").json
            self.assertEqual(len(activity["cards"]), 2)
            self.assertEqual(len(activity["review"]), 2)
            self.assertTrue(all(unit["wrong"] for unit in activity["review"]))
            self.assertTrue(all(log["feature"] == "study" for log in activity["logs"]))
            reply = self.client.post("/api/quiz/start",
                json={"subject": "study", "project": projects[1]["id"], "count": 3},
                headers={"X-CSRF-Token": "csrf"})
            self.assertEqual(reply.status_code, 200)
            self.assertEqual([q["question"] for q in reply.json["questions"]], ["두 번째 교재"])
            self.assertNotIn("correct", reply.json["questions"][0])
            self.assertEqual(save.call_args.args[2]["questions"][0]["project_id"], projects[1]["id"])


    def test_manually_marked_unit_without_attempts(self):
        project = dict(id=self.pid,title="첫 교재")
        unit = dict(idx=1,title="첫 단원",lesson=LESSON)
        mark = {"feature":f"studymark_{self.pid}_1","state":{"saved":True}}
        with patch("study_api.learning_units", return_value=[(project,unit)]), patch.object(
                CloudStore,"request",side_effect=[[],[mark]]):
            activity = self.client.get("/api/study/activity").json
        self.assertEqual(activity["review"], [
            dict(project="첫 교재",project_id=self.pid,unit=1,title="첫 단원",wrong=False,marked=True)
        ])
        self.assertEqual(activity["logs"], [])
