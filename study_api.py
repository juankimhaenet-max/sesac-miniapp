import time
from study_catalogue import BOOKS, Book, catalog, original
from uuid import UUID
from flask import jsonify, request
from learning_store import storage
from cloud_store import CloudStoreError
from study_store import PROJECTS, UNITS, StudyStore, StudyError, require, label


def register_study(app, protected):
    @app.get("/api/study/activity")
    @protected
    def activity():
        return jsonify(study_activity(storage.get()))

    @app.route("/api/study/folders", methods=["GET", "POST"])
    @protected
    def folders():
        cloud = storage.get()
        try:
            if request.method == "GET":
                return jsonify(cloud.load_workspace("study_folders", "v1") or {"folders": [], "placements": {}})
            data = request.get_json(silent=True)
            require(isinstance(data, dict))
            items, placements = data.get("folders"), data.get("placements")
            require(isinstance(items, list) and len(items) <= 100)
            require(isinstance(placements, dict) and len(placements) <= 1000)
            names = {}
            for item in items:
                require(isinstance(item, dict))
                folder_id = label(item.get("id"), 36)
                require(str(UUID(folder_id)) == folder_id and folder_id not in names)
                names[folder_id] = label(item.get("name"), 60)
            require(len({name.casefold() for name in names.values()}) == len(names))
            for project_id, folder_id in placements.items():
                require(str(UUID(project_id)) == project_id and isinstance(folder_id, str) and folder_id in names)
            order = data.get("order", [])
            require(isinstance(order, list) and len(order) <= 1000)
            for project_id in order:
                require(isinstance(project_id, str) and str(UUID(project_id)) == project_id)
            require(len(set(order)) == len(order))
            folders = []
            for item in items:
                folder = {"id":item["id"], "name":names[item["id"]]}
                for key, choices in (("color", ("blue","mint","amber","violet","rose")),
                                     ("symbol", ("","★","◆","✦","✓","π","⚡"))):
                    if key in item:
                        require(item[key] in choices)
                        folder[key] = item[key]
                folders.append(folder)
            state = {"folders": folders,
                     "placements": placements, "order": order}
            cloud.save_workspace("study_folders", "v1", state)
            return jsonify(state)
        except (StudyError, ValueError):
            return jsonify(error="폴더 이름과 프로젝트 구성을 확인해 주세요."), 400
        except CloudStoreError:
            return jsonify(error="폴더 구성을 읽거나 저장하지 못했어요. 다시 시도해 주세요."), 503

    @app.get("/api/study/<uuid:pid>/original")
    @protected
    def file_for_book(pid):
        return original(str(pid))

    @app.get("/api/study")
    @app.post("/api/study/create")
    @app.post("/api/study/<uuid:project_id>/<action>")
    @protected
    def study(project_id=None, action=None):
        store = StudyStore(storage.get())
        try:
            if request.method == "GET":
                defaults = catalog(store.cloud)
                try:
                    projects = list(store.visible(store.query("GET",PROJECTS,{"order":"updated.desc"})))
                except CloudStoreError:
                    return jsonify(projects=defaults,privateUnavailable=True)
                # 한 번에 완료한 단원 번호만 읽어 진도를 계산한다.
                counts = {}
                if projects:
                    offset = 0
                    while True:
                        rows = store.query("GET",UNITS,{"select":"id","done":"eq.true",
                            "order":"id,idx","limit":"500","offset":str(offset)})
                        for row in rows:
                            counts[row["id"]] = counts.get(row["id"],0)+1
                        if len(rows)<500:
                            break
                        offset += len(rows)
                all_books = [dict(p,completed=counts.get(p["id"],0)) for p in projects]+defaults
                return jsonify(projects=sorted(all_books,key=lambda p:p["updated"],reverse=True))
            data = request.get_json(silent=True)
            require(isinstance(data,dict))
            if project_id is None:
                if data.get("copy") is not True:
                    for book in BOOKS.values():
                        if data.get("digest")==book["digest"]:
                            return jsonify(duplicate=book["id"],status="ready")
                return jsonify(store.create(data))
            if str(project_id) in BOOKS:
                return jsonify(Book(store.cloud,str(project_id)).dispatch(action,data))
            store.pid=str(project_id)
            return jsonify(dispatch(store,str(project_id),action,data))
        except StudyError as exc:
            return jsonify(error=str(exc)),exc.status
        except CloudStoreError:
            return jsonify(error="교재 저장소에 연결하지 못했어요. 저장 공간과 Study Projects 설정을 확인한 뒤 다시 시도하세요."),503


def dispatch(store,pid,action,data):
    project = store.project(pid)
    filters = {"id":"eq."+pid}
    if action == "delete":
        return store.delete(pid)
    status = project["status"]
    if status == "deleting":
        raise StudyError("삭제를 다시 시도해 주세요.",409)
    if action == "detail":
        return dict(project=project,units=store.units(pid))
    if status == "draft":
        if action == "upload":
            if not store.query("PATCH",PROJECTS,dict(filters,status="eq.draft"),
                               {"upload_until":int(time.time())+7800},count=True):
                raise StudyError("가져오기를 다시 시작하세요.",409)
            return dict(url=store.file(pid,"upload"))
        if action == "unit":
            store.add_unit(project,data,index(project,data))
            return {"saved":True}
        if action == "finish":
            units = store.units(pid)
            require([u["idx"] for u in units] == list(range(1,project["total"]+1)))
            require(all(a["last_page"] <= b["first_page"] for a,b in zip(units,units[1:])))
            store.file(pid,"read")
            store.query("PATCH",PROJECTS,dict(filters,status="eq.draft"),{"status":"ready"})
            return {"ready":True}
        raise StudyError("PDF 가져오기를 먼저 완료해 주세요.",409)
    if action == "finish":
        return {"ready":True}
    if action == "read":
        return dict(url=store.file(pid,"read"))
    update = {"updated":store.cloud.now()}
    if action == "auto":
        require(type(data.get("enabled")) is bool)
        update["auto_generate"] = data["enabled"]
    elif action == "rename":
        update["title"] = label(data.get("title"))
    else:
        idx = index(project,data)
        if action != "progress":
            from study_lessons import handle
            return handle(store,pid,idx,action,data)
        if "done" not in data:
            update["current_unit"] = idx
        if "done" in data:
            require(type(data["done"]) is bool)
            store.query("PATCH",UNITS,dict(filters,idx=f"eq.{idx}"),{"done":data["done"]})
    store.query("PATCH",PROJECTS,dict(filters,status="eq.ready"),update)
    return update


def index(project,data):
    idx = data.get("idx")
    require(type(idx) is int and 1 <= idx <= project["total"])
    return idx


def learning_units(cloud):
    """Read existing PDF activity from the owner's underlying stores."""
    states = {}
    for offset in range(0, 100000, 200):
        rows = cloud.request("GET", "learning_workspaces", {
            "feature": "like.study.*", "select": "feature,state",
            "order": "feature.asc", "limit": 200, "offset": offset})
        states.update((row["feature"], row["state"]) for row in rows)
        if len(rows) < 200:
            break
    from study_catalogue import book_units, key
    for pid, project in BOOKS.items():
        for unit in book_units(pid):
            saved = states.get(key(pid, unit["idx"]))
            current = states.get(key(pid, 0), {}).get("current_unit")
            if saved or current == unit["idx"]:
                yield project, {**unit, **(saved or {})}
    try:
        projects = cloud.request("GET", PROJECTS, {"status": "eq.ready", "order": "id"})
        for project in projects:
            for unit in cloud.request("GET", UNITS, {"id": "eq."+project["id"], "order": "idx"}):
                if unit.get("lesson"):
                    yield project, unit
    except CloudStoreError:
        return


def study_questions(project, unit):
    from hashlib import sha256
    for i, question in enumerate(unit.get("quiz") or []):
        yield {**question, "feature": "study", "code": "",
               "key": sha256(f"{project['id']}:{unit['idx']}:{i}".encode()).hexdigest(),
               "project": project["title"], "project_id": project["id"], "unit": unit["idx"],
               "reasons": [question["reason"] if j == question["correct"] else "" for j in range(4)]}


def study_exam(cloud, pid):
    from hashlib import sha256
    from random import choice
    from study_catalogue import book_units
    from study_lessons import build_quiz

    if not isinstance(pid, str):
        raise ValueError
    if pid in BOOKS:
        project = BOOKS[pid]
        units = book_units(pid)
    else:
        pid = str(UUID(pid))
        store = StudyStore(cloud)
        project = store.project(pid)
        require(project["status"] == "ready")
        units = store.units(pid)
    if not units:
        raise ValueError
    n = len(units)
    picks = [choice(units[i*n//3:max(i*n//3+1, (i+1)*n//3)]) for i in range(3)]
    if pid not in BOOKS:
        indices = ",".join(str(u["idx"]) for u in picks)
        rows = store.query("GET", UNITS, {"id":"eq."+pid, "idx":f"in.({indices})", "select":"idx,source"})
        sources = {u["idx"]:u["source"] for u in rows}
        for unit in picks:
            unit["source"] = sources[unit["idx"]]
    # 가상 쪽 번호로 출제 구간을 구별하고 검토 후 실제 쪽으로 되돌린다.
    pages = []
    for i, unit in enumerate(picks):
        candidates = sorted(unit["source"], key=lambda p:len(p["text"]), reverse=True)
        pages.append(candidates[sum(u["idx"] == unit["idx"] for u in picks[:i]) % len(candidates)])
    source = [dict(page=i+1, text=p["text"][:4500]) for i,p in enumerate(pages)]
    verified = build_quiz({"source":source, "exam":True})
    if {q["page"] for q in verified} != {1,2,3} or len({q["question"] for q in verified}) != 3:
        raise ValueError
    result = []
    for q in sorted(verified, key=lambda q:q["page"]):
        i = q["page"] - 1
        unit = dict(idx=picks[i]["idx"], quiz=[dict(q,page=pages[i]["page"])])
        item = next(study_questions(project, unit))
        item["key"] = sha256((item["key"] + q["question"]).encode()).hexdigest()
        result.append(item)
    return result


def study_quiz(cloud, project_id, count, mode, unit_idx=None):
    from study_lessons import build_quiz
    questions = []
    for project, unit in learning_units(cloud):
        if (project_id and project["id"] != project_id) or (unit_idx is not None and unit["idx"] != unit_idx):
            continue
        if mode == "wrong":
            attempts = unit.get("attempts") or []
            if attempts:
                questions.extend(q for q, result in zip(study_questions(project, unit), attempts[-1]["results"])
                                 if result["choice"] != result["correct"])
        elif mode == "auto" and unit.get("lesson"):
            if not unit.get("quiz"):
                unit = {**unit, "quiz": build_quiz(unit)}
            questions.extend(study_questions(project, unit))
        if len(questions) >= count:
            break
    if not questions:
        raise ValueError()
    return questions[:count]


def study_activity(cloud):
    cards, logs, projects, review = [], [], {}, []
    visibility = {r["feature"]:r["state"]["saved"] for r in cloud.request(
        "GET", "learning_workspaces", {"feature":"like.studycard_*","select":"feature,state"})}
    marks = {r["feature"] for r in cloud.request("GET", "learning_workspaces", {
        "feature":"like.studymark_*", "select":"feature,state"}) if r["state"].get("saved")}
    for project, unit in learning_units(cloud):
        projects[project["id"]] = project["title"]
        attempts = unit.get("attempts") or []
        visible = visibility.get(f"studycard_{project['id']}_{unit['idx']}", bool(attempts))
        latest = attempts[-1] if attempts else None
        wrong = bool(latest and any(r["choice"] != r["correct"] for r in latest["results"]))
        marked = f"studymark_{project['id']}_{unit['idx']}" in marks
        if wrong or marked:
            review.append(dict(project=project["title"], project_id=project["id"],
                               unit=unit["idx"], title=unit["title"], wrong=wrong, marked=marked))
        concepts = (unit.get("lesson") or {}).get("concepts", [])
        summary = "\n".join(c["title"] + " · " + c["text"] for c in concepts)
        if visible:
            cards.append(dict(project=project["title"], project_id=project["id"], unit=unit["idx"],
                          title=unit["title"], summary=summary,
                          score=sum(r["choice"]==r["correct"] for r in latest["results"]) if latest else None,
                          total=len(latest["results"]) if latest else None))
        questions = list(study_questions(project, unit))
        for attempt in attempts:
            for q, result in zip(questions, attempt["results"]):
                logs.append({**q, "id": "study_" + q["key"] + attempt["date"],
                             "origin": "study", "answered": attempt["date"], "choice": result["choice"],
                             "result": "correct" if result["choice"] == result["correct"] else "wrong"})
    return dict(cards=cards, logs=logs, projects=projects, review=review)
