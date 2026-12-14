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
    def test_cache_and_isolation(self):
        self.login('alice')
        owners=[]
        def cached(*args):owners.append(storage.get().owner);return 'stored answer'
        with patch('web_server.store.get_answer',side_effect=cached),patch('web_server.store.forget_workspace'),patch('web_server.store.save_workspace'),patch('web_server.store.saved_inputs',return_value=[]):
            self.assertTrue(self.ask(feature='command',text='git add .').json['cached'])
            self.login('bob');self.ask(feature='command',text='git add .')
        self.assertEqual(owners,['alice','bob']);self.assertIsNone(storage.get())
    def test_follow_uses_server_history(self):
        self.login()
        saved={'source':'print(1)','history':[{'role':'assistant','content':'first'}]}
        with patch('web_server.store.load_workspace',return_value=saved),patch('web_server.store.get_answer',return_value='follow') as cached,patch('web_server.store.save_workspace'),patch('web_server.store.saved_inputs',return_value=[]):
            result=self.ask(feature='python',text='왜?',follow=True,source='malicious',history=[])
            self.assertEqual(cached.call_args.args[1],('print(1)',saved['history'],'왜?'))
            self.assertEqual(len(result.json['workspace']['history']),3)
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

if __name__=='__main__':unittest.main()
