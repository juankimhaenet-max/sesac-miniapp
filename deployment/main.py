"""Git 자동 배포 진입점. prepare.py가 빌드 중 원본 코드를 복사합니다."""
from web_server import create_app
app = create_app()
