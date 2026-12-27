# Solar 호출은 LangChain의 공식 Upstage 연동을 사용합니다.
# 키는 호출할 때마다 환경 변수에서 읽으며 기존 chat() 반환 형식을 유지합니다.
import os

import openai
import requests
from langchain_upstage import ChatUpstage


def chat(messages, model="solar-mini-4", *, stream=False, tools=None, **settings):
    client = ChatUpstage(
        model=model,
        api_key=os.getenv("UPSTAGE_API_KEY", ""),
        max_retries=0,
        **settings,
    )
    try:
        if stream:
            return (chunk.text for chunk in client.stream(messages) if chunk.text)
        if tools:
            return client.bind_tools(tools).invoke(messages)
        answer = client.invoke(messages)
    except openai.APIStatusError as error:
        response = requests.Response()
        response.status_code = error.status_code
        raise requests.HTTPError("Solar API 호출 실패", response=response) from error
    except openai.APIConnectionError as error:
        raise requests.ConnectionError("Solar 연결 실패") from error
    # 화면과 기존 평가 스크립트가 같은 방식으로 답변을 읽도록 변환합니다.
    return {"choices": [{"message": {"content": answer.text}}]}
