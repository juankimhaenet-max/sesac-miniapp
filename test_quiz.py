import unittest
from unittest.mock import patch
from quiz import pick, generate, advance_review, create
import test_web

class QuizTests(unittest.TestCase):
    def test_pick(self):
        rows = [dict(key=str(i),feature='python') for i in range(9)]
        result = pick(rows, {'1':'hard','2':'unknown','3':'important'}, {'0':'전 문제'})
        self.assertEqual(result[0]['key'],'0')
        self.assertEqual(len({r['key'] for r in result}),5)
        self.assertTrue({'1','2','3'} <= {r['key'] for r in result})
        self.assertEqual(pick([], {}, {}), [])

    def test_review(self):
        row = dict(key='k',feature='python',inputs=['len'],answer='길이')
        q = dict(id=0,question='len("가나")의 결과는?',options=['1','2','3','4'],correct=1,
                 reasons=['한 글자가 아닙니다','두 글자입니다','세 글자가 아닙니다','네 글자가 아닙니다'])
        bad = dict(q,options=['1']*4)
        with patch('quiz.ask_json',side_effect=[[bad],[q],[dict(id=0,correct=1,valid=True,feedback=dict(zip(q["options"],q["reasons"])))]]):
            result=generate([row],{})
            self.assertEqual(result[0]['options'][result[0]['correct']],'2')
        with patch('quiz.ask_json',side_effect=[[q],[],[q],[]]):
            self.assertFalse(generate([row],{}))

    def test_quiz_account(self):
        web=test_web.WebTests()
        web.setUp()
        def post(path,body):
            return web.client.post('/api/quiz/'+path,json=body,headers={'X-CSRF-Token':'csrf'})
        self.assertEqual(post('start',{}).status_code,401)
        self.assertEqual(web.client.get('/api/quiz/history').status_code,401)
        web.login()
        saved={}
        q=dict(key='k',feature='python',question='문제',options=list('abcd'),correct=2,reasons=list('가나다라'))
        with patch('quiz.create',return_value=[q]),patch('cloud_store.CloudStore.load_workspace',autospec=True,
            side_effect=lambda c,k,v:saved.get((c.owner,k))),patch('cloud_store.CloudStore.save_workspace',autospec=True,
            side_effect=lambda c,k,v,s:saved.update({(c.owner,k):s})):
            data=post('start',{}).json
            self.assertNotIn('correct',data['questions'][0])
            body=dict(token=data['token'],index=0,choice=1)
            self.assertEqual(post('answer',body).json['correct'],2)
            self.assertIn('k',saved['alice','quiz_misses'])
            web.login('bob')
            self.assertEqual(post('answer',body).status_code,400)
            web.login()
            body['choice']=2
            self.assertEqual(post('answer',body).status_code,200)
            self.assertFalse(saved['alice','quiz_misses'])
            entries=[v for (owner,k),v in saved.items() if owner=='alice' and k.startswith('quizlog_')]
            self.assertEqual([e['result'] for e in entries],['wrong','correct'])
            self.assertEqual(entries[0]['choice'],1)
            self.assertEqual(entries[0]['reasons'],q['reasons'])
            with patch('cloud_store.CloudStore.request',return_value=[{'state':entries[0]}]) as query:
                response=web.client.get('/api/quiz/history?result=wrong&feature=python')
                self.assertEqual(response.json,dict(items=entries[:1],more=False))
                self.assertEqual(query.call_args.args[2]['state->>result'],'eq.wrong')
                self.assertEqual(query.call_args.args[2]['state->>feature'],'eq.python')
                self.assertEqual(web.client.get('/api/quiz/history?feature=bad').status_code,400)

    def test_review_calendar(self):
        q = dict(feature="python", question="출력은?")
        state = advance_review(None, q, False, "2026-12-16")
        self.assertEqual(state["due"], "2026-12-17")
        for day, step, due in [("16",0,"17"),("17",1,"19"),("17",1,"19"),("19",2,"23")]:
            state = advance_review(state, q, True, "2026-12-"+day)
            self.assertEqual(state["step"],step)
            self.assertEqual(state["due"],"2026-12-"+due)
        state = advance_review(state, q, True, "2026-12-23")
        self.assertEqual(state["graduated"],"2026-12-23")
        self.assertIsNone(state["due"])
        state = advance_review(state, q, False, "2026-12-30")
        self.assertNotIn("graduated",state)
        self.assertEqual(state["step"],0)

    def test_review_selection_and_batches(self):
        from unittest.mock import Mock
        from web_features import FEATURES
        cloud = Mock()
        rows = [dict(feature=FEATURES["python"].__name__, key=str(i)) for i in range(12)]
        def query(method, table, params):
            if table == "learning_workspaces":
                return [dict(feature="reaction_4",state="hard")]
            if "key" not in params:
                return rows
            return [dict(rows[int(k)],inputs=[k],answer="설명") for k in params["key"][4:-1].split(",")]
        cloud.request.side_effect=query
        def generate_batch(batch, previous, difficulty, codes):
            return [dict(question=r["key"]) for r in batch]
        review = {"4":dict(due="2000-01-01"), "3":dict(due="2999-01-01")}
        with patch("quiz.generate",side_effect=generate_batch) as generate_mock:
            questions = create(cloud,{},count=10,review=review,difficulty="applied")
            self.assertEqual(len(questions),10)
            self.assertEqual(generate_mock.call_count,2)
            self.assertEqual(generate_mock.call_args.args[2],"applied")
            self.assertEqual(create(cloud,{},mode="due",review=review),[dict(question="4")])
            self.assertEqual(create(cloud,{},mode="wrong",reaction="hard",review=review),[dict(question="4")])
            self.assertEqual(create(cloud,{},mode="wrong",review={}),[])

    def test_quiz_settings_and_record_access(self):
        web=test_web.WebTests()
        web.setUp()
        web.login()
        headers={"X-CSRF-Token":"csrf"}
        def post(path, data):
            return web.client.post("/api/quiz/"+path,json=data,headers=headers)
        for invalid in (dict(subject="bad"),dict(mode="bad"),dict(count=6),dict(reaction="all"),dict(difficulty=5)):
            self.assertEqual(post("start",invalid).status_code,400)
        self.assertEqual(post("record",dict(id="dashboard_order",action="delete")).status_code,400)
        entry=dict(question="원래 질문",code="print(1)",key="a"*64,choice=1)
        with patch("cloud_store.CloudStore.load_workspace",return_value=entry), patch(
                "cloud_store.CloudStore.save_workspace") as save, patch("quiz.create",return_value=[]) as build:
            name="quizlog_muse_test"
            self.assertEqual(post("record",dict(id=name,pinned=True)).status_code,200)
            self.assertTrue(save.call_args.args[2]["pinned"])
            self.assertEqual(post("start",dict(variant=name)).status_code,200)
            self.assertEqual(build.call_args.kwargs["selected"],[entry["key"]])
            self.assertEqual(build.call_args.args[1][entry["key"]],"원래 질문")
            self.assertEqual(post("record",dict(id=name,action="delete")).status_code,200)
            self.assertEqual(save.call_args.args[2],dict(choice=1,deleted=True))
        with patch("cloud_store.CloudStore.load_workspace",return_value=None):
            self.assertEqual(web.client.get("/api/quiz/original?id=quizlog_a").status_code,400)

    def test_variant_rejects_reused_code(self):
        row = dict(key="k", feature="python", inputs=["print"], answer="출력")
        q = dict(id=0, question="결과는?", code="print(1)", options=list("1234"),
                 correct=0, reasons=list("가나다라"))
        review = dict(id=0, correct=0, valid=True, feedback=dict(zip(q["options"],q["reasons"])))
        with patch("quiz.ask_json", side_effect=[[q],[review],[q],[review]]):
            self.assertFalse(generate([row], {"k":"기존 문제"}, "basic", {"k":"print(1)"}))

    def test_review_deleted_with_learning_card(self):
        import learning_store as store
        from unittest.mock import Mock
        from web_features import FEATURES
        fn = FEATURES["python"]
        key = store.identity(fn, ("print",))[0]
        cloud = Mock()
        cloud.load_workspace.side_effect=lambda name, version: {key:"old","keep":"other"} if name.startswith("quiz_") else None
        token = store.storage.set(cloud)
        try:
            store.edit_history(fn, deleted=["print"])
        finally:
            store.storage.reset(token)
        for name in ("quiz_review","quiz_misses"):
            cloud.save_workspace.assert_any_call(name, "v1", {"keep":"other"})

    def test_preferences_and_first_attempt_comparison(self):
        web = test_web.WebTests()
        web.setUp()
        web.login()
        headers = {"X-CSRF-Token":"csrf"}
        state = {}
        def post(path, data):
            return web.client.post("/api/quiz/"+path, json=data, headers=headers).json
        def answer(token, choice):
            return post("answer", dict(token=token, index=0, choice=choice))
        card = dict(key="x", feature="python", question="첫 글자는?", options=list("abcd"),
                    correct=0, reasons=list("가나다라"))
        prefs = dict(subject="python", count=3, mode="auto", difficulty="basic", reaction="hard")
        with patch("quiz.create", return_value=[card]), patch(
                "cloud_store.CloudStore.load_workspace", side_effect=lambda k,v:state.get(k)), patch(
                "cloud_store.CloudStore.save_workspace", side_effect=lambda k,v,s:state.update({k:s})), patch(
                "cloud_store.CloudStore.request", return_value=[]):
            token = post("start",prefs)["token"]
            self.assertIsNone(answer(token,1)["previous"])
            answer(token,0)
            self.assertEqual(answer(post("start",prefs)["token"],0)["previous"],0)
            self.assertEqual(web.client.get("/api/quiz/review?options=1").json["preferences"],prefs)
            self.assertIsNone(answer(post("start",dict(prefs,count=5))["token"],0)["previous"])

    def test_available_card_conditions(self):
        from unittest.mock import Mock
        from quiz import available_cards
        from web_features import FEATURES
        cloud = Mock()
        cloud.load_workspace.return_value = {"b":"오답"}
        cloud.request.side_effect = [[dict(feature="reaction_a",state="hard")],
            [dict(feature=FEATURES["python"].__name__,key=k) for k in "abc"]]
        rows = available_cards(cloud, {"a":{"due":"2026-12-16"}}, "2026-12-16")
        self.assertEqual(rows[0],dict(subject="python",reaction="hard",wrong=True,due=True))
        self.assertTrue(rows[1]["wrong"])
        self.assertFalse(rows[2]["wrong"])
