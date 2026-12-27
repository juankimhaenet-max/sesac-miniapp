"""비밀 파일을 제외한 명시적 허용 목록으로 Vercel 배포 소스를 준비합니다."""
from pathlib import Path
import shutil
ROOT=Path(__file__).resolve().parent.parent
TARGET=ROOT/'.local/vercel-web'
FILES=['quiz.py','main.py','web_server.py','web_features.py','solar.py','cloud_store.py','learning_store.py',
       'app.py','python_helper.py','learning_examples.py','web/index.html','web/app.css','web/app.js','web/splash.js','web/oauth-complete.html','web/oauth-complete.js','web/water-surface.svg','web/water-droplet.svg',
       'assets/login-cat-stairs.webp','assets/learning-symbol.webp','assets/instep-splash.gif','assets/instep-symbol.svg']
STUDY_MODULES = ('study_wiki.py', 'study_rag.py', 'study_api.py', 'study_catalogue.py', 'study_lessons.py', 'study_store.py')
STUDY_STATIC = ('context.js', 'study-pet.js', 'study.js', 'study.css', 'study-pdf.js', 'study-art.png')
STUDY_CATALOG = ('index.json',) + tuple(
    f'day{day}.{ext}' for day in (2, 3, 6, 7, 8, 9, 10, 11, 12, 13) for ext in ('json', 'pdf')
)

def prepare(target=None):
    global TARGET
    TARGET = Path(target) if target else TARGET
    TARGET.mkdir(parents=True,exist_ok=True)
    shutil.copytree(ROOT/"wiki", TARGET/"wiki", dirs_exist_ok=True)
    for name in [*FILES, *STUDY_MODULES, *(f'study_catalog/{name}' for name in STUDY_CATALOG), *(f'web/{name}' for name in STUDY_STATIC)]:
        output=TARGET/name
        output.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(ROOT/name,output)
    if (ROOT/'deployment/pyproject.toml').resolve() != (TARGET/'pyproject.toml').resolve():
        shutil.copyfile(ROOT/'deployment/pyproject.toml',TARGET/'pyproject.toml')
    # Vercel은 public 파일을 CDN으로 제공합니다.
    for source,target in [('web/oauth-complete.js','public/static/oauth-complete.js'),('web/app.css','public/static/app.css'),('web/app.js','public/static/app.js'),('web/splash.js','public/static/splash.js'),('web/water-surface.svg','public/static/water-surface.svg'),('web/water-droplet.svg','public/static/water-droplet.svg'),
                          ('assets/login-cat-stairs.webp','public/assets/login-cat-stairs.webp'),
                          ('assets/learning-symbol.webp','public/assets/learning-symbol.webp'),
                          ('assets/instep-splash.gif','public/assets/instep-splash.gif'),
                          ('assets/instep-symbol.svg','public/assets/instep-symbol.svg')]:
        dest=TARGET/target;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(ROOT/source,dest)
    for name in STUDY_STATIC:
        shutil.copyfile(ROOT / 'web' / name, TARGET / 'public/static' / name)
    shutil.copytree(ROOT / 'web/vendor/pdfjs', TARGET / 'public/static/vendor/pdfjs', dirs_exist_ok=True)
    shutil.copytree(ROOT / 'web/vendor/pdfjs', TARGET / 'web/vendor/pdfjs', dirs_exist_ok=True)
    return TARGET
if __name__=='__main__':
    import sys
    print(prepare(Path(__file__).parent if '--git' in sys.argv else None))
