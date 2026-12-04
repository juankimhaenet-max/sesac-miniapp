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


if __name__ == "__main__":
    unittest.main()
