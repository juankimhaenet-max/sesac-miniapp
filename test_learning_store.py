from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from streamlit.testing.v1 import AppTest

from learning_store import get_answer, save_answer, saved_inputs, load_workspace, save_workspace
from learning_examples import EXAMPLES
from python_helper import explain_python

APP = Path(__file__).with_name("app.py")
REPLY = {"choices": [{"message": {"content": "### 설명\n저장된 설명입니다."}}]}


class LocalLearningTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        env = patch.dict("os.environ", {"LEARNING_LOCAL_MODE": "true", "LEARNING_CACHE_DB": str(Path(folder.name) / "learning.sqlite3"), "UPSTAGE_API_KEY": "test-key"})
        env.start()
        self.addCleanup(env.stop)
        for patcher in (patch("dotenv.load_dotenv"), patch("python_helper._PASTE", return_value=SimpleNamespace(paste=None))):
            patcher.start()
            self.addCleanup(patcher.stop)

    def test_cache_persists_and_separates_followup_contexts(self):
        save_answer(explain_python, ("enumerate",), "첫 설명")
        self.assertEqual(get_answer(explain_python, (" enumerate ",)), "첫 설명")
        self.assertIsNone(get_answer(explain_python, ("return",)))
        self.assertIsNone(get_answer(explain_python, ("enumerate", [], "질문")))
        self.assertEqual(saved_inputs(explain_python), ["enumerate"])

    def test_prompt_change_invalidates_old_answers_and_workspace(self):
        save_answer(explain_python, ("for",), "해설")
        save_workspace(explain_python, {"source": "for", "history": []})
        with patch.dict(explain_python.__globals__, {"PYTHON_PROMPT": "변경된 지침"}):
            self.assertIsNone(get_answer(explain_python, ("for",)))
            self.assertIsNone(load_workspace(explain_python))

    def test_three_features_search_examples_once_and_restore_in_new_session(self):
        for prefix, menu in [("python", "파이썬"), ("task", "git,github 작업순서"), ("command", "git 명령어")]:
            with self.subTest(feature=prefix), patch("solar.chat", return_value=REPLY) as git_chat, patch("python_helper.chat", return_value=REPLY) as python_chat:
                at = AppTest.from_file(APP).run()
                at.button(key="nav_" + prefix).click().run()
                at.button(key="resources_toggle").click().run()
                group = next(iter(EXAMPLES[prefix]))
                at.button(key=f"{prefix}_essential_{group}_0").click().run()
                self.assertFalse(at.exception)
                self.assertEqual(git_chat.call_count + python_chat.call_count, 1)
                other = AppTest.from_file(APP).run()
                other.button(key="nav_" + prefix).click().run()
                self.assertFalse(other.exception)
                self.assertIn("저장된 설명입니다.", "\n".join(x.value for x in other.markdown))
                other.button(key="resources_toggle").click().run()
                other.button(key=f"{prefix}_saved_0").click().run()
                self.assertEqual(git_chat.call_count + python_chat.call_count, 1)

    def test_example_filter_does_not_call_api(self):
        with patch("python_helper.chat") as chat:
            at = AppTest.from_file(APP).run()
            at.button(key="resources_toggle").click().run()
            at.text_input(key="python_example_filter").set_value("enumerate").run()
            self.assertFalse(at.exception)
            self.assertTrue(any("enumerate" in b.label for b in at.button))
            chat.assert_not_called()

    def test_python_followup_is_restored_after_reconnect(self):
        with patch("python_helper.chat", return_value=REPLY) as chat:
            at = AppTest.from_file(APP).run()
            at.text_area(key="python_input").set_value("enumerate")
            at.button(key="explain_python").click().run()
            at.text_area(key="python_question").set_value("1부터 시작하려면?")
            at.button(key="python_follow").click().run()
            other = AppTest.from_file(APP).run()
            self.assertEqual(len(other.session_state["python_history"]), 3)
            self.assertEqual(chat.call_count, 2)

    def test_cache_can_be_read_without_api_key(self):
        with patch("python_helper.chat", return_value=REPLY) as chat:
            at = AppTest.from_file(APP).run()
            at.text_area(key="python_input").set_value("enumerate")
            at.button(key="explain_python").click().run()
            with patch.dict("os.environ", {"UPSTAGE_API_KEY": ""}):
                other = AppTest.from_file(APP).run()
                other.button(key="resources_toggle").click().run()
                other.button(key="python_saved_0").click().run()
                self.assertFalse(other.warning)
            self.assertEqual(chat.call_count, 1)


if __name__ == "__main__":
    unittest.main()
