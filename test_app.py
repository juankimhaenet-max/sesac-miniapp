import unittest
from pathlib import Path
from unittest.mock import patch

import requests
from streamlit.testing.v1 import AppTest


APP = Path(__file__).with_name("app.py")
TASK = "이미 GitHub 저장소에 연결된 프로젝트의 README.md 수정 내용을 GitHub에 올리고 싶어요."


class FeatureOneTests(unittest.TestCase):
    def setUp(self):
        # 실제 키 파일과 외부 API를 사용하지 않고 화면 동작을 검증합니다.
        env = patch.dict("os.environ", {"UPSTAGE_API_KEY": "test-key"})
        dotenv = patch("dotenv.load_dotenv")
        env.start()
        dotenv.start()
        self.addCleanup(env.stop)
        self.addCleanup(dotenv.stop)

    def test_task_screen_opens(self):
        at = AppTest.from_file(APP).run()
        self.assertFalse(at.exception)
        self.assertIn("깃허브", at.title[0].value)
        self.assertIn("작업", at.text_area[0].label)
        self.assertIn("순서", at.button[0].label)

    def test_blank_and_whitespace_do_not_call_solar(self):
        with patch("solar.chat") as chat:
            at = AppTest.from_file(APP).run()
            for value in ("", "   \n "):
                with self.subTest(value=value):
                    at.text_area[0].set_value(value)
                    at.button[0].click().run()
                    self.assertFalse(at.exception)
                    self.assertTrue(at.info)
            chat.assert_not_called()

    def test_task_result_is_displayed_and_old_result_clears_on_blank(self):
        reply = "### 사용 순서\n1. 변경 확인\n2. 스테이징\n3. 커밋\n4. 푸시"
        with patch("solar.chat", return_value={"choices": [{"message": {"content": reply}}]}):
            at = AppTest.from_file(APP).run()
            at.text_area[0].set_value(TASK)
            at.button[0].click().run()
            self.assertFalse(at.exception)
            self.assertIn(reply, [item.value for item in at.markdown])
            at.text_area[0].set_value("")
            at.button[0].click().run()
            self.assertNotIn(reply, [item.value for item in at.markdown])

    def test_api_failure_shows_korean_error(self):
        with patch("solar.chat", side_effect=requests.ConnectionError()):
            at = AppTest.from_file(APP).run()
            at.text_area[0].set_value(TASK)
            at.button[0].click().run()
            self.assertFalse(at.exception)
            self.assertIn("연결", at.error[0].value)

    def test_answer_survives_rerun_and_new_answer_replaces_it(self):
        first = "### 첫 설명\n```bash\ngit status\n```"
        second = "### 새 설명\n```bash\ngit switch -c practice\n```"
        responses = [{"choices": [{"message": {"content": value}}]} for value in (first, second)]
        with patch("solar.chat", side_effect=responses) as chat:
            at = AppTest.from_file(APP).run()
            at.text_area[0].set_value(TASK)
            at.button[0].click().run()
            at.run()
            self.assertIn(first, [item.value for item in at.markdown])
            at.text_area[0].set_value("새 브랜치를 만들고 싶어요.").run()
            self.assertIn(first, [item.value for item in at.markdown])
            at.button[0].click().run()
            at.run()
            self.assertFalse(at.exception)
            displayed = [item.value for item in at.markdown]
            self.assertIn(second, displayed)
            self.assertNotIn(first, displayed)
            self.assertEqual(chat.call_count, 2)

    def test_blank_submit_clears_saved_answer_without_another_call(self):
        reply = "### 작업 설명\n변경 사항을 확인합니다."
        for value in ("", "   \n "):
            with self.subTest(value=value), patch(
                "solar.chat", return_value={"choices": [{"message": {"content": reply}}]}
            ) as chat:
                at = AppTest.from_file(APP).run()
                at.text_area[0].set_value(TASK)
                at.button[0].click().run()
                at.text_area[0].set_value(value)
                at.button[0].click().run()
                self.assertTrue(at.info)
                self.assertNotIn(reply, [item.value for item in at.markdown])
                at.run()
                self.assertNotIn(reply, [item.value for item in at.markdown])
                self.assertEqual(chat.call_count, 1)

    def test_failed_new_request_does_not_restore_old_answer(self):
        old = "### 이전 답변\n기존 작업 설명"
        with patch("solar.chat", side_effect=[
            {"choices": [{"message": {"content": old}}]}, requests.ConnectionError()
        ]):
            at = AppTest.from_file(APP).run()
            at.text_area[0].set_value(TASK)
            at.button[0].click().run()
            at.text_area[0].set_value("새 브랜치를 만들고 싶어요.")
            at.button[0].click().run()
            self.assertTrue(at.error)
            at.run()
            self.assertNotIn(old, [item.value for item in at.markdown])


class FeatureTwoTests(unittest.TestCase):
    def setUp(self):
        env = patch.dict("os.environ", {"UPSTAGE_API_KEY": "test-key"})
        dotenv = patch("dotenv.load_dotenv")
        env.start()
        dotenv.start()
        self.addCleanup(env.stop)
        self.addCleanup(dotenv.stop)

    def test_command_answer_replaces_only_its_own_result_and_survives_rerun(self):
        task_reply = "### 작업 순서\n기능 1의 답변"
        command_reply = "### 명령어의 의미\n스테이징합니다."
        new_reply = "### 명령어의 의미\n현재 상태를 확인합니다."
        responses = [{"choices": [{"message": {"content": value}}]}
                     for value in (task_reply, command_reply, new_reply)]
        with patch("solar.chat", side_effect=responses) as chat:
            at = AppTest.from_file(APP).run()
            at.text_area(key="task_input").set_value(TASK)
            at.button(key="explain_task").click().run()
            at.text_area(key="command_input").set_value("  git add .  ")
            at.button(key="explain_command").click().run()
            self.assertEqual(chat.call_args.args[0][1]["content"], "git add .")
            at.run()
            displayed = [item.value for item in at.markdown]
            self.assertIn(task_reply, displayed)
            self.assertIn(command_reply, displayed)
            at.text_area(key="command_input").set_value("git status")
            at.button(key="explain_command").click().run()
            at.run()
            displayed = [item.value for item in at.markdown]
            self.assertFalse(at.exception)
            self.assertIn(task_reply, displayed)
            self.assertIn(new_reply, displayed)
            self.assertNotIn(command_reply, displayed)
            self.assertEqual(chat.call_count, 3)

    def test_blank_command_clears_its_answer_without_calling_solar(self):
        reply = "### 명령어 설명\n현재 폴더의 변경을 스테이징합니다."
        for value in ("", "  \n "):
            with self.subTest(value=value), patch("solar.chat", return_value={
                "choices": [{"message": {"content": reply}}]
            }) as chat:
                at = AppTest.from_file(APP).run()
                at.text_area(key="command_input").set_value("git add .")
                at.button(key="explain_command").click().run()
                at.text_area(key="command_input").set_value(value)
                at.button(key="explain_command").click().run()
                self.assertTrue(at.info)
                at.run()
                self.assertNotIn(reply, [item.value for item in at.markdown])
                self.assertEqual(chat.call_count, 1)

    def test_command_api_failure_clears_previous_command_answer(self):
        reply = "### 이전 명령어 답변"
        with patch("solar.chat", side_effect=[
            {"choices": [{"message": {"content": reply}}]}, requests.ConnectionError()
        ]):
            at = AppTest.from_file(APP).run()
            at.text_area(key="command_input").set_value("git add .")
            at.button(key="explain_command").click().run()
            at.button(key="explain_command").click().run()
            self.assertFalse(at.exception)
            self.assertIn("연결", at.error[0].value)
            at.run()
            self.assertNotIn(reply, [item.value for item in at.markdown])


if __name__ == "__main__":
    unittest.main()
