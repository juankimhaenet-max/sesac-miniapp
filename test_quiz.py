import unittest
from unittest.mock import patch
from quiz import pick, generate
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
