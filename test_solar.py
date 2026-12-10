import unittest
from unittest.mock import patch

import httpx2 as httpx
import openai
import requests
from langchain_core.messages import AIMessage

from solar import chat


class LangChainSolarTests(unittest.TestCase):
    def test_invoke_preserves_messages_parameters_and_response(self):
        messages = [{"role": "system", "content": "지침"}, {"role": "user", "content": "git add ."}]
        with patch.dict("os.environ", {"UPSTAGE_API_KEY": "test-key"}), patch("solar.ChatUpstage") as model:
            model.return_value.invoke.return_value = AIMessage(content="설명")
            result = chat(messages, temperature=0.3, max_tokens=1200)
            model.assert_called_once_with(model="solar-mini-4", api_key="test-key", max_retries=0, temperature=0.3, max_tokens=1200)
            model.return_value.invoke.assert_called_once_with(messages)
            self.assertEqual(result["choices"][0]["message"]["content"], "설명")

    def test_status_error_remains_compatible_with_ui(self):
        for status in (401, 403, 429, 500):
            with self.subTest(status=status), patch("solar.ChatUpstage") as model:
                response = httpx.Response(status, request=httpx.Request("POST", "https://example.com"))
                model.return_value.invoke.side_effect = openai.APIStatusError("실패", response=response, body=None)
                with self.assertRaises(requests.HTTPError) as caught:
                    chat([])
                self.assertIsNotNone(caught.exception.response)
                assert caught.exception.response is not None
                self.assertEqual(caught.exception.response.status_code, status)

    def test_connection_error_remains_compatible_with_ui(self):
        with patch("solar.ChatUpstage") as model:
            model.return_value.invoke.side_effect = openai.APIConnectionError(request=httpx.Request("POST", "https://example.com"))
            with self.assertRaises(requests.ConnectionError):
                chat([])


if __name__ == "__main__":
    unittest.main()
