"""실제 계정·키 없이 계정 격리와 클라우드 저장 계약을 검증합니다."""
from contextvars import copy_context
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import patch, Mock

import requests
from streamlit.testing.v1 import AppTest

from cloud_store import CloudStore, CloudStoreError
from learning_auth import account_id, switch_account
from learning_store import storage, get_answer, save_answer, save_workspace, load_workspace, saved_inputs
from python_helper import explain_python


class CloudLearningTests(unittest.TestCase):
    def tearDown(self):
        storage.set(None)

    def test_identity_uses_verified_google_subject_not_email(self):
        a = account_id({"iss": "https://accounts.google.com", "sub": "a", "email": "old"})
        self.assertEqual(a, account_id({"iss": "accounts.google.com", "sub": "a", "email": "new"}))
        self.assertNotEqual(a, account_id({"iss": "accounts.google.com", "sub": "b"}))
        for claims in ({}, {"iss": "attacker", "sub": "a"}):
            with self.assertRaises(ValueError):
                account_id(claims)

    def test_account_switch_clears_previous_ui_and_same_account_keeps_it(self):
        state = {"_account_id": "a", "python_history": ["private"], "task_answer": "private"}
        with patch("learning_auth.st.session_state", state):
            switch_account("a")
            self.assertIn("task_answer", state)
            switch_account("b")
            self.assertEqual(state, {"_account_id": "b"})

    def test_rest_filters_every_read_update_delete_and_stamps_writes(self):
        reply = Mock(content=b"[]")
        reply.json.return_value = []
        with patch("cloud_store.requests.request", return_value=reply) as request:
            for owner in ("a", "b"):
                store = CloudStore("https://test.supabase.co", "sb_secret_fake", owner)
                store.request("GET", "learning_answers")
                self.assertEqual(request.call_args.kwargs["params"]["owner_id"], "eq." + owner)
                store.forget_workspace("explain_python")
                self.assertEqual(request.call_args.kwargs["params"]["owner_id"], "eq." + owner)
                store.save_workspace("explain_python", "v", {"source": "enumerate"})
                self.assertEqual(request.call_args.kwargs["json"]["owner_id"], owner)
                self.assertNotIn("Authorization", request.call_args.kwargs["headers"])
                store.request("PATCH", "learning_answers", row={"used": "today"})
                self.assertEqual(request.call_args.kwargs["params"]["owner_id"], "eq." + owner)

    def test_cloud_routes_all_existing_store_operations_without_sqlite(self):
        cloud = Mock()
        storage.set(cloud)
        with patch("learning_store.connect", side_effect=AssertionError("no local fallback")):
            save_answer(explain_python, ("enumerate",), "answer")
            get_answer(explain_python, ("enumerate",))
            saved_inputs(explain_python)
            save_workspace(explain_python, {"history": ["answer"]})
            load_workspace(explain_python)
        for name in ("save_answer", "get_answer", "saved_inputs", "save_workspace", "load_workspace"):
            self.assertTrue(getattr(cloud, name).called)

    def test_connection_failure_is_sanitized_and_never_falls_back(self):
        storage.set(CloudStore("https://test.supabase.co", "sb_secret_fake", "a"))
        with patch("cloud_store.requests.request", side_effect=requests.ConnectionError("sensitive-value")), patch("learning_store.connect") as local:
            with self.assertRaises(CloudStoreError) as error:
                get_answer(explain_python, ("enumerate",))
            self.assertNotIn("sensitive-value", str(error.exception))
            local.assert_not_called()

    def test_sessions_keep_different_cloud_contexts(self):
        storage.set(CloudStore("https://test.supabase.co", "sb_secret_fake", "a"))
        other = copy_context()
        other.run(storage.set, CloudStore("https://test.supabase.co", "sb_secret_fake", "b"))
        current = storage.get()
        second = other.run(storage.get)
        assert current is not None and second is not None
        self.assertEqual(current.owner, "a")
        self.assertEqual(second.owner, "b")

    def test_saved_inputs_paginates_without_total_limit(self):
        cloud = CloudStore("https://test.supabase.co", "sb_secret_fake", "a")
        with patch.object(cloud, "request", side_effect=[[{"inputs": [str(i)]} for i in range(100)], [{"inputs": ["last"]}]]) as request:
            self.assertEqual(len(cloud.saved_inputs("explain_python", "v")), 101)
            self.assertEqual(request.call_args.args[2]["offset"], "100")

    def test_unconfigured_app_is_closed_before_reading_records_or_solar(self):
        with patch.dict("os.environ", {"LEARNING_LOCAL_MODE": "false"}), patch("learning_auth.st.secrets", {}), patch("learning_store.connect") as db, patch("solar.chat") as solar:
            app = AppTest.from_file(str(Path(__file__).with_name("app.py"))).run()
            self.assertFalse(app.exception)
            self.assertEqual(app.title[0].value, "한 계단씩, 코드가 쉬워져요.")
            self.assertTrue(app.button[0].disabled)
            self.assertTrue(app.info)
            db.assert_not_called()
            solar.assert_not_called()

    def test_logged_out_configured_app_only_shows_google_login(self):
        secrets = {"auth": {"client_id": "id", "client_secret": "secret", "redirect_uri": "http://localhost:8501/oauth2callback", "cookie_secret": "cookie", "server_metadata_url": "https://accounts.google.com/.well-known/openid-configuration"}, "supabase": {"url": "https://test.supabase.co", "secret_key": "sb_secret_fake"}}
        with patch.dict("os.environ", {"LEARNING_LOCAL_MODE": "false"}), patch("learning_auth.st.secrets", secrets), patch("learning_auth.st.user", SimpleNamespace(is_logged_in=False)), patch("learning_store.connect") as db:
            app = AppTest.from_file(str(Path(__file__).with_name("app.py"))).run()
            self.assertFalse(app.exception)
            self.assertEqual(app.button[0].label, "Google로 로그인")
            self.assertFalse(app.button[0].disabled)
            self.assertEqual(app.title[0].value, "한 계단씩, 코드가 쉬워져요.")
            self.assertFalse(app.text_area)
            db.assert_not_called()

    def test_same_account_new_device_restores_workspace_other_account_cannot(self):
        rows = {}
        def rest(method, url, params, json, **kwargs):
            table = url.rsplit("/", 1)[-1]
            if method == "POST":
                key = json.get("key", json.get("feature"))
                rows[(table, json["owner_id"], key)] = json
                result = []
            else:
                result = [v for (t, _, _), v in rows.items() if t == table and all(str(v.get(k)) == value[3:] for k, value in params.items() if value.startswith("eq."))]
            reply = Mock(content=b"json")
            reply.json.return_value = result
            return reply
        with patch("cloud_store.requests.request", side_effect=rest):
            first = CloudStore("https://test.supabase.co", "sb_secret_fake", "account-a")
            first.save_workspace("explain_python", "v", {"source": "enumerate", "history": [{"role": "assistant", "content": "첫 설명"}, {"role": "user", "content": "질문"}]})
            second_device = CloudStore("https://test.supabase.co", "sb_secret_fake", "account-a")
            self.assertEqual(second_device.load_workspace("explain_python", "v")["history"][1]["content"], "질문")
            other = CloudStore("https://test.supabase.co", "sb_secret_fake", "account-b")
            self.assertIsNone(other.load_workspace("explain_python", "v"))


if __name__ == "__main__":
    unittest.main()
