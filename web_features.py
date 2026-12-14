"""기존 함수의 원본 행 번호와 캐시 서명을 보존해 화면 없이 재사용합니다."""
import ast
import re
from pathlib import Path
from solar import chat

ROOT = Path(__file__).parent

def definitions(filename, names):
    path = ROOT / filename
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    nodes = [n for n in tree.body if
             (isinstance(n, ast.FunctionDef) and n.name in names) or
             (isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id in names for t in n.targets))]
    namespace = {"chat": chat, "ast": ast, "re": re}
    # 고정된 저장소 파일만 실행하며 사용자 입력은 실행하지 않습니다.
    exec(compile(ast.Module(body=nodes, type_ignores=[]), str(path), "exec"), namespace)
    return namespace

git = definitions("app.py", {"SYSTEM_PROMPT", "COMMAND_SYSTEM_PROMPT", "MODEL", "TEMPERATURE", "MAX_TOKENS", "feature_1", "feature_2"})
python = definitions("python_helper.py", {"PYTHON_PROMPT", "MAX_INPUT", "adapt_python_heading", "explain_python"})
FEATURES = {"python": python["explain_python"], "task": git["feature_1"], "command": git["feature_2"]}
EXAMPLES = definitions("learning_examples.py", {"EXAMPLES"})["EXAMPLES"]
