from tempfile import TemporaryDirectory
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import requests
from streamlit.testing.v1 import AppTest

from python_helper import explain_python

APP = Path(__file__).with_name("app.py")
ANSWER = "### 어떤 코드인가요?\n순번과 항목을 함께 꺼냅니다.\n### 쉬운 비유\n출석부입니다.\n### 사용 예시\n```python\nprint(list(enumerate(['가'])))\n```\n예상 출력: [(0, '가')]"


def response(text):
    return {"choices": [{"message": {"content": text}}]}


class PythonHelperTests(unittest.TestCase):
    def setUp(self):
        cache_dir = TemporaryDirectory()
        self.addCleanup(cache_dir.cleanup)
        cache_env = patch.dict("os.environ", {"LEARNING_LOCAL_MODE": "true", "LEARNING_CACHE_DB": str(Path(cache_dir.name) / "learning.sqlite3")})
        cache_env.start()
        self.addCleanup(cache_env.stop)
        for patcher in (patch.dict("os.environ", {"UPSTAGE_API_KEY": "test-key"}),
                        patch("dotenv.load_dotenv"),
                        patch("python_helper._PASTE", return_value=SimpleNamespace(paste=None))):
            patcher.start()
            self.addCleanup(patcher.stop)

    def test_topic_heading_and_code_heading(self):
        for source, heading in [
            ("문자열 인덱싱과 슬라이싱", "어떤 주제인가요?"),
            ("input", "어떤 주제인가요?"),
            ('print("hello")', "어떤 코드인가요?"),
        ]:
            with self.subTest(source=source), patch("python_helper.chat", return_value=response(ANSWER)):
                self.assertTrue(explain_python(source).startswith("### " + heading))

    def test_first_explanation_uses_langchain_gateway_and_parameters(self):
        with patch("python_helper.chat", return_value=response(ANSWER)) as chat:
            self.assertEqual(explain_python(" enumerate "), ANSWER.replace("어떤 코드인가요?", "어떤 주제인가요?"))
            messages = chat.call_args.args[0]
            self.assertEqual(messages[1], {"role": "user", "content": "enumerate"})
            self.assertEqual(chat.call_args.kwargs["model"], "solar-mini-4")

    def test_followup_keeps_original_code_and_first_explanation(self):
        history = [{"role": "assistant", "content": ANSWER}]
        with patch("python_helper.chat", return_value=response("0부터입니다.")) as chat:
            explain_python("enumerate", history, "왜 0부터인가요")
            self.assertEqual(chat.call_args.args[0][1:3], [{"role": "user", "content": "enumerate"}, history[0]])

    def test_invalid_input_never_calls_solar(self):
        with patch("python_helper.chat") as chat:
            for source in ("", "  ", "a" * 12001):
                with self.subTest(source_length=len(source)), self.assertRaises(ValueError):
                    explain_python(source)
            with self.assertRaises(ValueError):
                explain_python("for", [], " ")
            chat.assert_not_called()

    def test_followup_context_is_bounded(self):
        history = [{"role": "assistant", "content": ANSWER}] + [
            {"role": role, "content": str(i)} for i in range(15) for role in ("user", "assistant")]
        with patch("python_helper.chat", return_value=response("설명")) as chat:
            explain_python("for", history, "다시 설명")
            self.assertEqual(len(chat.call_args.args[0]), 16)

    def test_explanation_followup_and_new_source_reset(self):
        with patch("python_helper.chat", side_effect=[response(ANSWER), response("순번은 0부터 시작합니다."), response("새 코드 설명")]):
            at = AppTest.from_file(APP).run()
            at.text_area(key="python_input").set_value("enumerate")
            at.button(key="explain_python").click().run()
            self.assertFalse(at.exception)
            self.assertIn("쉬운 비유", "\n".join(x.value for x in at.markdown))
            at.text_area(key="python_question").set_value("왜 0부터 시작하나요?")
            at.button(key="python_follow").click().run()
            self.assertEqual(len(at.session_state["python_history"]), 3)
            at.button(key="nav_command").click().run()
            at.button(key="nav_python").click().run()
            self.assertEqual(at.session_state["python_source"], "enumerate")
            at.toggle(key="python_continue").set_value(False).run()
            at.text_area(key="python_input").set_value("return")
            at.button(key="explain_python").click().run()
            self.assertEqual(len(at.session_state["python_history"]), 1)
            self.assertEqual(at.session_state["python_source"], "return")

    def test_blank_submission_clears_previous_explanation(self):
        with patch("python_helper.chat", return_value=response(ANSWER)) as chat:
            at = AppTest.from_file(APP).run()
            at.text_area(key="python_input").set_value("for")
            at.button(key="explain_python").click().run()
            at.toggle(key="python_continue").set_value(False).run()
            at.text_area(key="python_input").set_value("  ")
            at.button(key="explain_python").click().run()
            self.assertTrue(at.info)
            self.assertNotIn("python_source", at.session_state)
            self.assertEqual(chat.call_count, 1)

    def test_failed_request_removes_old_answer(self):
        with patch("python_helper.chat", side_effect=[response(ANSWER), requests.ConnectionError()]):
            at = AppTest.from_file(APP).run()
            at.text_area(key="python_input").set_value("for")
            at.button(key="explain_python").click().run()
            at.toggle(key="python_continue").set_value(False).run()
            at.text_area(key="python_input").set_value("while")
            at.button(key="explain_python").click().run()
            self.assertTrue(at.error)
            self.assertNotIn("python_history", at.session_state)

    def test_clipboard_event_pastes_searches_once_and_preserves_indentation(self):
        payload = {"id": "test-event", "text": "for x in range(2):\n    print(x)"}
        with patch("python_helper._PASTE", return_value=SimpleNamespace(paste=payload)), patch("python_helper.chat", return_value=response(ANSWER)) as chat:
            at = AppTest.from_file(APP).run()
            self.assertFalse(at.exception)
            self.assertEqual(at.session_state["python_source"], payload["text"])
            at.run()
            self.assertEqual(chat.call_count, 1)


if __name__ == "__main__":
    unittest.main()
