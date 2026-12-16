import ast
import unittest
from unittest.mock import patch
from hashlib import sha256
from web_server import create_app, owner_id
from web_features import FEATURES, definitions
from learning_store import signature, storage

class WebTests(unittest.TestCase):
    def setUp(self):
        self.app=create_app({'TESTING':True,'SESSION_SECRET':'test-session','GOOGLE_CLIENT_ID':'test', 'GOOGLE_CLIENT_SECRET':'test','SUPABASE_URL':'https://example.supabase.co','SUPABASE_SECRET_KEY':'test','APP_URL':'http://localhost:8502'})
        self.client=self.app.test_client()
    def login(self,owner='alice'):
        with self.client.session_transaction() as s:s.update(owner=owner,csrf='csrf')
    def ask(self,**body):
        return self.client.post('/api/ask',json=body,headers={'X-CSRF-Token':'csrf'})
    def test_dashboard_library_and_notes(self):
        from cloud_store import CloudStore
        from learning_store import identity
        key = identity(FEATURES["python"], ("print",))[0]
        row = dict(key=key, feature=FEATURES["python"].__name__, inputs=["print"],
                   answer="출력", used="2026-12-16T00:00:00Z")
        headers = {"X-CSRF-Token": "csrf"}
        url = "/api/dashboard/library"
        self.assertEqual(self.client.get(url).status_code, 401)
        self.login()
        saved = {}
        def request(cloud, method, table, params=None, body=None, **kwargs):
            if table == "learning_answers":
                return [row] if cloud.owner == "alice" else []
            if method == "POST":
                saved[body["feature"]] = body["state"]
                return []
            return [dict(feature=k, state=v) for k, v in saved.items()]
        with patch.object(CloudStore, "request", autospec=True, side_effect=request):
            def update(**fields):
                return self.client.post("/api/dashboard/card", json=dict(key=key, **fields), headers=headers)
            self.assertEqual(update(note="기억할 점").status_code, 200)
            self.assertEqual(update(note="x"*501).status_code, 400)
            update(pinned=True)
            update(view=True)
            data = self.client.get(url).json
            self.assertEqual(data["cards"][0]["source"], "print")
            state = data["states"]["card_"+key]
            self.assertEqual((state["views"], state["pinned"], state["note"]), (1, True, "기억할 점"))
            self.login("bob")
            self.assertEqual(update(note="수정").status_code, 400)

    def test_dashboard_selected_quiz(self):
        self.login()
        def start(keys):
            return self.client.post("/api/quiz/start", json={"keys":keys}, headers={"X-CSRF-Token":"csrf"})
        key = "b"*64
        for keys in ([], [key,key], ["invalid"], [str(i)*64 for i in range(6)]):
            self.assertEqual(start(keys).status_code, 400)
        row = dict(key=key, feature=FEATURES["python"].__name__, inputs=["print"], answer="출력")
        with patch("cloud_store.CloudStore.load_workspace",return_value={}), patch(
                "cloud_store.CloudStore.request",return_value=[row]) as query, patch(
                "cloud_store.CloudStore.save_workspace"), patch("quiz.generate", return_value=[
                    dict(question="문제",feature="python",correct=1,options=["a","b","c","d"])]) as generate:
            result = start([key])
            self.assertEqual(result.status_code, 200)
            self.assertNotIn("correct", result.json["questions"][0])
            self.assertEqual(query.call_args.args[2]["key"], "in.("+key+")")
            self.assertEqual(generate.call_args.args[0][0]["key"], key)
            query.return_value=[]
            self.assertNotEqual(start([key]).status_code, 200)
            generate.assert_called_once()

    @patch("cloud_store.CloudStore.request")
    def test_history_preview(self, request):
        url = "/api/history/preview"
        body = {"feature": "python", "text": "print"}
        headers = {"X-CSRF-Token": "csrf"}
        self.assertEqual(self.client.post(url, json=body).status_code, 401)
        self.login()
        self.assertEqual(self.client.post(url, json=body).status_code, 403)
        request.assert_not_called()
        request.return_value = [{"answer": "### 설명\n**출력**하는 `print`"}]
        result = self.client.post(url, json=body, headers=headers)
        self.assertEqual(result.json, {"preview": "출력하는 print"})
        request.assert_called_once()
        self.assertEqual(request.call_args.args[:2], ("GET", "learning_answers"))
        request.side_effect = [[{"answer":"print"}], [{"state":{"pinned":True}}], [{"state":"hard"}]]
        result = self.client.post(url, json={**body,"card":True}, headers=headers)
        self.assertEqual(len(result.json["key"]), 64)
        self.assertTrue(result.json["pinned"])
        self.assertEqual(result.json["reaction"], "hard")
        request.side_effect = [[]]
        self.assertEqual(self.client.post(url, json={**body,"card":True}, headers=headers).status_code, 404)

    @patch("cloud_store.CloudStore.request")
    def test_history_pin_scope(self, request):
        from learning_store import identity
        self.login()
        key = identity(FEATURES["python"], ("print",))[0]
        def read(method, table, params, **kwargs):
            if table == "learning_answers":
                return [{"inputs":["print"]},{"inputs":["input"]}]
            if params.get("state->>pinned") == "eq.true":
                return [{"feature":"card_"+key},{"feature":"card_"+"b"*64}]
            return []
        request.side_effect = read
        data = self.client.get("/api/state?feature=python")
        self.assertEqual(data.json["pins"], ["print"])

    @patch("web_server.requests.get")
    def test_sidebar_weather(self, get):
        url = "/api/sidebar-weather"
        self.assertEqual(self.client.get(url).status_code, 401)
        self.login()
        self.app.config["VERCEL"] = True
        self.assertIsNone(self.client.get(url).json["effect"])
        get.assert_not_called()
        headers = {"X-Vercel-IP-Latitude": "37.51", "X-Vercel-IP-Longitude": "127.02"}
        for rain, showers, snow, cover, expected in [
            (0, 0, 0, 79, None), (0, 0, 0, 80, "cloud"), (1, 0, 0, 95, "rain"),
            (0, 1, 0, 90, "rain"), (1, 0, 1, 100, "snow"),
        ]:
            get.return_value.json.return_value = {"current": dict(
                rain=rain, showers=showers, snowfall=snow, cloud_cover=cover)}
            self.assertEqual(self.client.get(url, headers=headers).json["effect"], expected)
            self.assertEqual(get.call_args.kwargs["params"]["latitude"], 37.5)
        self.app.config["VERCEL"] = False
        get.reset_mock()
        get.return_value.text = "37.51,127.02"
        self.assertEqual(self.client.get(url).json["effect"], "snow")
        self.assertEqual(get.call_args_list[0].args[0], "https://ipinfo.io/loc")

    @patch("web_server.store.load_workspace")
    @patch("web_server.chat")
    def test_diagram(self, chat, load):
        from learning_store import identity
        body = dict(feature="python", key=identity(FEATURES["python"], ("print",))[0], index=2)
        def diagram():
            return self.client.post("/api/diagram", json=body, headers={"X-CSRF-Token":"csrf"})
        self.assertEqual(diagram().status_code, 401)
        self.login()
        load.return_value = {"source":"print", "history":[
            {"role":"assistant","content":"첫 해설"}, {"role":"user","content":"추가 질문"},
            {"role":"assistant","content":"추가 해설"}]}
        import json
        result = dict(type="tree", title="출력", nodes=[
            dict(label="sep", detail="구분자"), dict(label="end", detail="끝 문자")])
        chat.return_value = {"choices":[{"message":{"content":json.dumps(result)}}]}
        self.assertEqual(diagram().json, result)
        self.assertEqual(chat.call_args.args[0][-1]["content"], "추가 해설")
        with patch("cloud_store.CloudStore.request",return_value=[dict(inputs=["print"],answer="저장 해설")]):
            body.update(dashboard=True,index=0)
            self.assertEqual(diagram().json,result)
            self.assertEqual(chat.call_args.args[0][-1]["content"], "저장 해설")
            body.update(dashboard=False,index=2)
        result.update(type="flow", nodes=[dict(label=str(i), detail="단계") for i in range(5)])
        chat.return_value = {"choices":[{"message":{"content":json.dumps(result)}}]}
        self.assertEqual(diagram().json, result)
        chat.return_value = {"choices":[{"message":{"content":'{"type":"tree","nodes":[]}'}}]}
        self.assertEqual(diagram().status_code, 502)
        body["index"] = 1
        self.assertEqual(diagram().status_code, 400)
        body.update(feature="command", index=0)
        self.assertEqual(diagram().status_code, 409)
        body["key"] = identity(FEATURES["command"], ("print",))[0]
        load.return_value = {"source":"print","answer":"Git 해설"}
        chat.side_effect = RuntimeError()
        self.assertEqual(diagram().status_code, 502)
        self.assertEqual(chat.call_args.args[0][-1]["content"], "Git 해설")

    def test_feedback_reuses_delivery_key_on_retry(self):
        import requests

        url = "/api/feedback"
        body = {"message": "의견 본문"}
        csrf = {"X-CSRF-Token": "csrf"}
        self.app.config.update(RESEND_API_KEY="", FEEDBACK_FROM_EMAIL="")
        self.assertEqual(self.client.post(url, json=body).status_code, 401)
        self.login()
        self.assertEqual(self.client.post(url, json=body).status_code, 403)
        self.assertEqual(self.client.post(url, json=body, headers=csrf).status_code, 503)
        self.app.config.update(RESEND_API_KEY="fake", FEEDBACK_FROM_EMAIL="INSTEP <feedback@example.org>")
        with patch("web_server.requests.post") as send:
            accepted = send.return_value
            accepted.status_code = 200
            accepted.json.return_value = {"id": "accepted"}
            send.side_effect = [requests.Timeout(), accepted]
            self.assertEqual(self.client.post(url, json={"message": " "}, headers=csrf).status_code, 400)
            self.assertEqual(self.client.post(url, json=body, headers=csrf).status_code, 502)
            self.assertEqual(self.client.post(url, json=body, headers=csrf).json, {"ok": True})
            self.assertEqual(self.client.post(url, json=body, headers=csrf).status_code, 429)
            first, second = [call.kwargs for call in send.call_args_list]
            self.assertEqual(first["headers"]["Idempotency-Key"], second["headers"]["Idempotency-Key"])
            self.assertEqual(second["json"]["to"], ["juankim.haenet@gmail.com"])
            self.assertFalse(second["allow_redirects"])

    def test_muse_connection_lifecycle(self):
        from unittest.mock import patch

        saved = {}
        with patch("cloud_store.CloudStore.load_workspace", autospec=True,
                   side_effect=lambda cloud, key, version: saved.get((cloud.owner, key))), patch(
                   "cloud_store.CloudStore.save_workspace", autospec=True,
                   side_effect=lambda cloud, key, version, value: saved.update({(cloud.owner, key): value})), patch(
                   "cloud_store.CloudStore.forget_workspace", autospec=True,
                   side_effect=lambda cloud, key: saved.pop((cloud.owner, key), None)):
            owner = "a" * 64
            self.login(owner)
            path = "/api/muse/connection"
            csrf = {"X-CSRF-Token": "csrf"}
            self.assertEqual(self.client.post(path, json={"action": "issue"}).status_code, 403)
            token = self.client.post(path, json={"action": "issue"}, headers=csrf).json["token"]
            self.assertEqual(self.client.get(path).json["status"], "pending")
            auth = {"Authorization": "Bearer " + token}
            self.assertEqual(self.client.get("/api/muse/verify").status_code, 401)
            self.assertEqual(self.client.get("/api/muse/verify", headers=auth).json,
                             {"connected": True, "scope": "quiz:prepare,quiz:read,quiz:answer"})
            self.assertEqual(self.client.get(path).json["status"], "connected")
            question = dict(key="card", feature="python", question="Test?", code="",
                            options=["A", "B", "C", "D"], correct=2, reasons=["a", "b", "c", "d"])
            def insert(cloud, key, version, value):
                saved.setdefault((cloud.owner, key), value)
            with patch("quiz.create", return_value=[question]) as create, patch(
                "cloud_store.CloudStore.insert_workspace", autospec=True, side_effect=insert
            ):
                payload = {"subject": "python", "count": 1, "run_id": "morning_20261216"}
                endpoint = "/api/muse/quiz"
                prepared = self.client.post(endpoint, json=payload, headers=auth)
                self.assertEqual(prepared.status_code, 200)
                self.assertNotIn("correct", prepared.json["questions"][0])
                self.assertEqual(self.client.post(endpoint, json=payload, headers=auth).json, prepared.json)
                create.assert_called_once()
                self.assertEqual(self.client.get("/api/quiz/scheduled").json, prepared.json)
                answer = {"round_id": prepared.json["round_id"], "index": 0, "choice": 1}
                graded = self.client.post(endpoint + "/answer", json=answer, headers=auth)
                self.assertEqual(set(graded.json), {"correct", "choice", "reasons"})
                self.assertEqual(graded.json["correct"], 2)
                answer["choice"] = 2
                self.assertEqual(self.client.post(endpoint + "/answer", json=answer, headers=auth).json["choice"], 1)
                entries = [value for (account, key), value in saved.items()
                           if account == owner and key.startswith("quizlog_")]
                self.assertEqual(len(entries), 1)
                self.assertEqual(entries[0]["result"], "wrong")
                schedule_path = "/api/muse/schedule"
                schedule = dict(enabled=True, days=[0, 2], time="08:30", subject="command", count=1)
                for invalid in (dict(days=[]), dict(time="24:00"), dict(count=6), dict(subject="unknown")):
                    response = self.client.post(schedule_path, json={**schedule, **invalid}, headers=csrf)
                    self.assertEqual(response.status_code, 400)
                self.assertEqual(self.client.post(schedule_path, json=schedule, headers=csrf).status_code, 200)
                self.assertEqual(self.client.get(path).json["schedule"], schedule)
                payload.update(run_id="next", count=3)
                self.assertEqual(self.client.post(endpoint, json=payload, headers=auth).status_code, 200)
                self.assertEqual(create.call_args.args[2:], ("command", 1))
                schedule["enabled"] = False
                self.client.post(schedule_path, json=schedule, headers=csrf)
                self.assertEqual(self.client.post(endpoint, json=payload, headers=auth).status_code, 409)
            self.login("b" * 64)
            self.assertIsNone(self.client.get(path).json["schedule"])
            self.assertEqual(self.client.get(path).json["status"], "disconnected")
            self.login(owner)
            replacement = self.client.post(path, json={"action": "issue"}, headers=csrf).json["token"]
            self.assertEqual(self.client.get("/api/muse/verify", headers=auth).status_code, 401)
            self.assertEqual(self.client.get(path).json["status"], "pending")
            self.client.post(path, json={"action": "disconnect"}, headers=csrf)
            self.assertEqual(self.client.get(path).json["status"], "disconnected")
            self.assertEqual(self.client.get("/api/muse/verify", headers={"Authorization": "Bearer " + replacement}).status_code, 401)

    @patch("cloud_store.CloudStore.load_workspace", return_value=None)
    def test_dashboard_reaction_filters(self, _order):
        self.login()
        for value in ('unknown','hard','unsure','important'):
            with self.subTest(value=value), patch('cloud_store.CloudStore.request') as query:
                query.side_effect = [[dict(feature='reaction_a',state=value),dict(feature='reaction_b',state='')],[]]
                result=self.client.get('/api/dashboard?reaction='+value)
                self.assertEqual(result.status_code,200)
                self.assertEqual(query.call_args.args[2]['key'],'in.(a)')
        self.assertEqual(self.client.get('/api/dashboard?reaction=invalid').status_code,400)

    @patch("cloud_store.CloudStore.load_workspace", return_value=None)
    def test_important_dashboard(self, _order):
        self.login()
        rows = [dict(feature='reaction_'+str(i), state='important') for i in range(21)]
        rows.append(dict(feature='reaction_other', state='hard'))
        ranked = [dict(key=str(i), used=f'{i:02}') for i in range(21)]
        answer = dict(key='0', feature=FEATURES['python'].__name__, inputs=['range'], answer='설명')
        with patch('cloud_store.CloudStore.request', side_effect=[rows, ranked, [answer]]) as query:
            result = self.client.get('/api/dashboard?feature=python&important=1&page=1').json
            self.assertEqual(result['cards'][0]['reaction'], 'important')
            self.assertNotIn('other', query.call_args_list[1].args[2]['key'])
            self.assertEqual(query.call_args.args[2]['key'], 'in.(0)')
            self.assertNotIn('feature_1', query.call_args.args[2]['or'])

    @patch("cloud_store.CloudStore.load_workspace", return_value=None)
    def test_dashboard(self, _order):
        self.assertEqual(self.client.get('/api/dashboard').status_code,401)
        self.login()
        fn=FEATURES['python']
        rows=[dict(key='a'*64,feature=fn.__name__, inputs=['range(3)'], answer='설명')]*21
        with patch('cloud_store.CloudStore.request',side_effect=[rows,[{'feature':'reaction_'+'a'*64,'state':'important'}]]) as query:
            data=self.client.get('/api/dashboard?feature=python&page=1').json
            self.assertTrue(data['more'])
            self.assertEqual(len(data['cards']),20)
            self.assertEqual(query.call_args_list[0].args[2]['offset'],20)
            self.assertEqual(data['cards'][0]['reaction'],'important')
            self.assertEqual(data['cards'][0]['feature'],'python')
            self.assertEqual(self.client.get('/api/dashboard?feature=bad').status_code,400)

    def test_anonymous_and_csrf(self):
        self.assertEqual(self.client.get('/api/state?feature=python').status_code,401)
        self.login()
        self.assertEqual(self.client.post('/api/ask',json={}).status_code,403)
    def test_account_compatibility(self):
        self.assertEqual(owner_id({'iss':'accounts.google.com','sub':'123'}),sha256(b'https://accounts.google.com:123').hexdigest())
        with self.assertRaises(ValueError):owner_id({'iss':'bad','sub':'123'})
    def test_invalid_callback(self):
        self.login()
        self.assertEqual(self.client.get('/oauth2callback?code=invalid').status_code,302)
        self.assertTrue(self.client.get('/api/session').json['authenticated'])
    def start_switch(self):
        from flask import redirect
        google=self.app.extensions['learning_oauth'].google
        with patch.object(google,'authorize_redirect',return_value=redirect('https://accounts.google.com/example')) as authorize:
            response=self.client.post('/auth/switch',json={},headers={'X-CSRF-Token':'csrf'})
        self.assertEqual(response.status_code,200)
        self.assertEqual(authorize.call_args.kwargs['prompt'],'select_account')
        with self.client.session_transaction() as s:
            self.assertEqual(s['owner'],'alice')
            self.assertEqual(s['switch_state'],authorize.call_args.kwargs['state'])
            return s['switch_state']
    def test_switch_requires_login_and_csrf(self):
        self.assertEqual(self.client.post('/auth/switch').status_code,401)
        self.login()
        self.assertEqual(self.client.post('/auth/switch').status_code,403)
    def test_switch_success(self):
        self.login();state=self.start_switch()
        with patch.object(self.app.extensions['learning_oauth'].google,'authorize_access_token',return_value={'userinfo':{'iss':'https://accounts.google.com','sub':'bob'}}):
            response=self.client.get('/oauth2callback',query_string={'code':'valid','state':state})
        self.assertIn(b'data-status="success"',response.data)
        self.assertIn(b'/static/oauth-complete.js',response.data)
        self.assertIn(b'data-origin="http://localhost:8502"',response.data)
        self.assertEqual(response.headers['Cache-Control'],'no-store')
        with self.client.session_transaction() as s:
            self.assertEqual(s['owner'],owner_id({'iss':'accounts.google.com','sub':'bob'}))
            self.assertNotEqual(s['csrf'],'csrf')
            self.assertNotIn('switch_state',s)
    def test_switch_failure_preserves_account(self):
        self.login();state=self.start_switch()
        with patch.object(self.app.extensions['learning_oauth'].google,'authorize_access_token',side_effect=ValueError('cancelled')):
            response=self.client.get('/oauth2callback',query_string={'error':'access_denied','state':state})
        self.assertIn(b'data-status="cancelled"',response.data)
        with self.client.session_transaction() as s:
            self.assertEqual(s['owner'],'alice');self.assertEqual(s['csrf'],'csrf')
            self.assertNotIn('switch_state',s)
    def test_switch_invalid_state_cannot_change_account(self):
        self.login();self.start_switch()
        # Exercise Authlib state validation with no mocked token exchange.
        self.client.get('/oauth2callback?code=invalid&state=unknown')
        with self.client.session_transaction() as s:self.assertEqual(s['owner'],'alice')
    def test_verified_callback(self):
        with patch.object(self.app.extensions['learning_oauth'].google,'authorize_access_token',return_value={'userinfo':{'iss':'https://accounts.google.com','sub':'123'}}):
            self.client.get('/oauth2callback')
        with self.client.session_transaction() as s:self.assertEqual(s['owner'],owner_id({'iss':'accounts.google.com','sub':'123'}))
    def test_blank_and_limits(self):
        self.login()
        with patch('web_server.store.forget_workspace') as clear,patch('web_server.store.get_answer') as ai:
            self.assertEqual(self.ask(feature='python',text='  ').status_code,400)
            clear.assert_called_once();ai.assert_not_called()
            self.assertEqual(self.ask(feature='python',text='x'*12001).status_code,400)
            self.assertEqual(self.ask(feature=[],text='x').status_code,400)
    def test_regenerate_selected_answer(self):
        from learning_store import identity
        self.login()
        saved = dict(source="print",history=[
            dict(role="assistant",content="첫 답"),dict(role="user",content="질문"),
            dict(role="assistant",content="둘째 답"),dict(role="user",content="추가"),
            dict(role="assistant",content="셋째 답")])
        key = identity(FEATURES["python"], ("print",))[0]
        with patch("web_server.store.load_workspace",return_value=saved), patch(
            "web_server.store.get_answer") as cache, patch("web_server.store.save_answer"), patch(
            "web_server.store.save_workspace"), patch("web_server.store.saved_inputs",return_value=[]), patch(
            "cloud_store.CloudStore.load_workspace",return_value=None), patch.dict(
            FEATURES["python"].__globals__,chat=lambda *a,**kw:{"choices":[{"message":{"content":"새 답"}}]}):
            data=dict(feature="python",text="print",key=key,regenerate=2,expected="둘째 답")
            result=self.ask(**data)
            self.assertEqual([m["content"] for m in result.json["workspace"]["history"]],
                             ["첫 답","질문","새 답","추가","셋째 답"])
            self.assertEqual(self.ask(**data).status_code,409)
            cache.assert_not_called()

    def test_stream_commits_only_complete_answers(self):
        import json
        self.login()
        def stream():
            return self.client.post('/api/ask',json=dict(feature='command',text='git add .'),
                headers={'X-CSRF-Token':'csrf','Accept':'application/x-ndjson'},buffered=False)
        def broken():
            yield '일부'
            raise RuntimeError()
        with patch('cloud_store.CloudStore.load_workspace',return_value=None), patch(
            'web_server.store.get_answer',return_value=None), patch('web_server.store.forget_workspace'), patch(
            'web_server.store.save_answer') as save, patch('web_server.store.save_workspace') as workspace, patch(
            'web_server.store.saved_inputs',return_value=[]), patch.dict(FEATURES['command'].__globals__,
            chat=lambda *a,**kw:iter(['첫',' 답변'])):
            response=stream()
            parts=iter(response.response)
            self.assertEqual(json.loads(next(parts)), {'delta':'첫'})
            save.assert_not_called()
            self.assertEqual([json.loads(line) for line in parts][-1]['done']['workspace']['answer'],'첫 답변')
            save.assert_called_once()
            workspace.assert_called_once()
            with patch.dict(FEATURES['command'].__globals__,chat=lambda *a,**kw:broken()):
                self.assertIn('error',[json.loads(line) for line in stream().response][-1])
            save.assert_called_once()
            workspace.assert_called_once()
        self.assertIsNone(storage.get())

    def test_cache_and_isolation(self):
        self.login('alice')
        owners=[]
        def cached(*args):owners.append(storage.get().owner);return 'stored answer'
        with patch('cloud_store.CloudStore.load_workspace',return_value=None),patch('web_server.store.get_answer',side_effect=cached),patch('web_server.store.forget_workspace'),patch('web_server.store.save_workspace'),patch('web_server.store.saved_inputs',return_value=[]):
            self.assertTrue(self.ask(feature='command',text='git add .').json['cached'])
            self.login('bob');self.ask(feature='command',text='git add .')
        self.assertEqual(owners,['alice','bob']);self.assertIsNone(storage.get())
    def test_new_python_topic_is_saved_as_own_record(self):
        self.login()
        saved = {"source": "print(1)", "history": []}
        with patch("web_server.chat", return_value={"choices": [{"message": {"content": "NEW"}}]}), patch(
            "web_server.store.load_workspace", return_value=saved
        ), patch("web_server.store.forget_workspace"), patch("web_server.store.get_answer", return_value=None), patch.dict(
            FEATURES, {"python": lambda text: "딕셔너리 해설"}
        ), patch("web_server.store.save_answer") as record, patch("web_server.store.save_workspace"), patch(
            "web_server.store.saved_inputs", return_value=["딕셔너리"]
        ), patch("cloud_store.CloudStore.load_workspace", return_value=None):
            result = self.ask(feature="python", text="딕셔너리", follow=True)
        self.assertEqual(result.status_code, 200)
        self.assertEqual(record.call_args.args[1], ("딕셔너리",))
        self.assertEqual(result.json["workspace"]["source"], "딕셔너리")
        self.assertEqual(len(result.json["workspace"]["history"]), 1)

    def test_follow_uses_server_history(self):
        self.login()
        saved={'source':'print(1)','history':[{'role':'assistant','content':'first'}]}
        with patch('web_server.starts_new_python_topic',return_value=False),patch('cloud_store.CloudStore.load_workspace',return_value='hard') as reaction,patch('web_server.store.load_workspace',return_value=saved),patch('web_server.store.get_answer',return_value='follow') as cached,patch('web_server.store.save_workspace'),patch('web_server.store.saved_inputs',return_value=[]):
            result=self.ask(feature='python',text='왜?',follow=True,source='malicious',history=[])
            self.assertEqual(cached.call_args.args[1],('print(1)',saved['history'],'왜?'))
            self.assertEqual(len(result.json['workspace']['history']),3)
            from learning_store import identity
            key = identity(FEATURES['python'], ('print(1)',))[0]
            self.assertEqual(result.json['workspace']['key'],key)
            self.assertEqual(result.json['workspace']['reaction'],'hard')
            reaction.assert_called_once_with('reaction_'+key,'v1')
    def test_failed_generation_not_saved(self):
        self.login()
        with patch('web_server.store.forget_workspace') as clear, patch('web_server.store.get_answer',return_value=None), patch('web_server.store.save_answer') as save, patch.dict(FEATURES['command'].__globals__,{'chat':lambda *a,**kw: (_ for _ in ()).throw(RuntimeError('private detail'))}):
            result=self.ask(feature='command',text='git status')
            self.assertEqual(result.status_code,502)
            self.assertNotIn('private detail',result.json['error'])
            clear.assert_called_once();save.assert_not_called()
    def test_cloud_failure_no_local_fallback(self):
        from cloud_store import CloudStoreError
        self.login()
        with patch('web_server.store.load_workspace',side_effect=CloudStoreError('기록 연결 오류')), patch('learning_store.connect') as local:
            self.assertEqual(self.client.get('/api/state?feature=python').status_code,503)
            local.assert_not_called()
    def test_source_signatures(self):
        # 원본의 모든 캐시 대상 설정과 함수가 보존되는지 확인합니다.
        source=definitions('app.py',{'SYSTEM_PROMPT','COMMAND_SYSTEM_PROMPT','MODEL','TEMPERATURE','MAX_TOKENS','feature_1','feature_2'})
        self.assertEqual(signature(FEATURES['task']),signature(source['feature_1']))
        py=definitions('python_helper.py',{'PYTHON_PROMPT','MAX_INPUT','explain_python'})
        self.assertEqual(signature(FEATURES['python']),signature(py['explain_python']))
    def test_splash_assets(self):
        for path,content_type in [('/assets/instep-symbol.svg','image/svg+xml'),('/assets/instep-splash.gif','image/gif'),('/static/splash.js','javascript')]:
            response=self.client.get(path)
            self.assertEqual(response.status_code,200,path)
            self.assertIn(content_type,response.content_type)
            response.close()
    def test_static_security(self):
        response=self.client.get('/')
        self.assertEqual(response.status_code,200)
        self.assertIn("frame-ancestors 'none'",response.headers['Content-Security-Policy'])
        response.close()
        self.assertEqual(self.client.get('/assets/secrets.toml').status_code,404)

    def test_history_edit_auth_and_validation(self):
        self.assertEqual(self.client.post('/api/history',json={}).status_code,401)
        self.login()
        self.assertEqual(self.client.post('/api/history',json={}).status_code,403)
        headers={'X-CSRF-Token':'csrf'}
        for items in (None,[],['x','x'],[123]):
            response=self.client.post('/api/history',json={'feature':'python','action':'delete','items':items},headers=headers)
            self.assertEqual(response.status_code,400)

    def test_history_order_persistence_and_account_scope(self):
        from cloud_store import CloudStore
        import learning_store as store
        self.login()
        with patch.object(CloudStore,'saved_inputs',return_value=['a','b']),patch.object(CloudStore,'load_workspace',return_value=None),patch.object(CloudStore,'save_workspace') as save:
            response=self.client.post('/api/history',json={'feature':'python','action':'reorder','items':['b','a']},headers={'X-CSRF-Token':'csrf'})
            self.assertEqual(response.status_code,200)
            self.assertEqual(save.call_args.args[-1],['b','a'])
            self.assertTrue(save.call_args.args[0].startswith('history_order:'))
        with patch.object(CloudStore,'saved_inputs',return_value=['a','b']),patch.object(CloudStore,'load_workspace',return_value=None),patch.object(CloudStore,'save_workspace') as save:
            response=self.client.post('/api/history',json={'feature':'python','action':'reorder','items':['foreign']},headers={'X-CSRF-Token':'csrf'})
            self.assertEqual(response.status_code,400);save.assert_not_called()

    def test_history_delete_clears_current_workspace(self):
        from cloud_store import CloudStore
        self.login()
        with patch.object(CloudStore,'request',return_value=[] ) as request,patch.object(CloudStore,'load_workspace',return_value={'source':'a'}),patch.object(CloudStore,'forget_workspace') as clear,patch.object(CloudStore,'saved_inputs',return_value=[]):
            response=self.client.post('/api/history',json={'feature':'python','action':'delete','items':['a']},headers={'X-CSRF-Token':'csrf'})
            self.assertEqual(response.status_code,200)
            self.assertEqual(request.call_args.args[0],'DELETE')
            self.assertEqual(request.call_args.args[2]['inputs->>0'],'eq.a')
            clear.assert_any_call('reaction_'+__import__('learning_store').identity(FEATURES['python'],('a',))[0])
            clear.assert_any_call(FEATURES['python'].__name__)

    def test_dashboard_order_preserves_hidden_cards(self):
        self.login()
        rows = [dict(key=k) for k in "abc"]
        with patch("cloud_store.CloudStore.load_workspace", return_value=None), \
             patch("cloud_store.CloudStore.request", return_value=rows), \
             patch("cloud_store.CloudStore.save_workspace") as save:
            response = self.client.post("/api/dashboard/order", json={"items": ["c", "a"]},
                                        headers={"X-CSRF-Token": "csrf"})
            self.assertEqual(response.status_code, 200)
            save.assert_called_once_with("dashboard_order", "v1", ["c", "b", "a"])
        with patch("cloud_store.CloudStore.load_workspace", return_value=["c", "b", "a"]), \
             patch("cloud_store.CloudStore.request", side_effect=[rows, [
                 dict(key=k, feature=FEATURES["python"].__name__, inputs=[k], answer="설명")
                 for k in "abc"], []]):
            cards = self.client.get("/api/dashboard").json["cards"]
            self.assertEqual([card["key"] for card in cards], ["c", "b", "a"])

    def test_dashboard_reaction(self):
        self.login()
        def submit(value):
            return self.client.post('/api/dashboard/reaction',json={'key':'a'*64,'reaction':value},
                                    headers={'X-CSRF-Token':'csrf'})
        self.assertEqual(submit('invalid').status_code,400)
        with patch('cloud_store.CloudStore.request',return_value=[]) as query:
            self.assertEqual(submit('hard').status_code,404)
            query.assert_called_once()
        with patch('cloud_store.CloudStore.request',return_value=[{'key':'a'*64}]) as query:
            self.assertEqual(submit('hard').status_code,200)
            self.assertEqual(query.call_args.args[3]['state'],'hard')
            self.assertEqual(submit('').status_code,200)
            self.assertEqual(query.call_args.args[0],'DELETE')

if __name__=='__main__':unittest.main()
