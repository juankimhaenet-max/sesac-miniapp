# Google 로그인과 계정별 클라우드 기록 설정

코드는 연결 준비가 되어 있지만, 아래 외부 서비스 설정을 마쳐야 실제로 동작합니다.
Streamlit Community Cloud와 Supabase Free 프로젝트를 사용합니다. Solar 사용료는 별도이며 무료 서비스의 용량·휴면 정책은 적용됩니다.

## 1. Supabase

1. https://supabase.com/dashboard 에 로그인하고 새 조직/프로젝트를 만듭니다. Free 요금제를 선택합니다. DB 비밀번호는 본인 비밀번호 관리자에 보관합니다.
2. 프로젝트의 SQL Editor에서 저장소의 `supabase/schema.sql` 내용을 붙여 넣고 Run을 누릅니다.
3. 프로젝트 설정의 Data API/API Keys에서 Project URL과 서버용 Secret key(`sb_secret_...`)를 확인합니다. 구형 프로젝트는 service_role 키도 지원합니다. publishable/anon 키는 사용하지 않습니다.
4. 실제 키는 아래 Streamlit Secrets에만 입력합니다. 채팅·GitHub·화면 컴포넌트에 넣지 않습니다.

앱은 Streamlit의 Google 로그인 정보를 검증한 뒤 계정 ID로 모든 DB 읽기·쓰기·삭제를 제한합니다. Supabase Auth의 Google Provider 설정은 필요하지 않습니다. RLS는 켜 두고 공개 역할의 테이블 접근을 차단합니다. 서버 Secret key는 RLS를 우회하므로 서버 코드만 보관해야 합니다.

## 2. Google OAuth

1. https://console.cloud.google.com/auth/overview 에서 프로젝트를 선택하거나 생성합니다.
2. Google Auth Platform → Branding에 앱 이름과 필수 정보를 입력합니다.
3. Audience를 External로 설정합니다. Testing 상태에서는 본인과 테스트할 Google 계정을 Test users에 추가합니다. 공개 운영 시에는 게시 상태와 Google 요구사항을 확인합니다.
4. Clients → Create client → Web application을 선택합니다.
5. Authorized redirect URIs에 다음 주소를 추가합니다.
   - 로컬: `http://localhost:8501/oauth2callback`
   - 배포: `https://실제앱주소.streamlit.app/oauth2callback`
6. 생성된 Client ID와 Client secret을 보관합니다. Google 로그인은 기본 프로필 확인에만 사용하며 Drive/Gmail 권한을 요청하지 않습니다.

## 3. Streamlit Secrets

1. `.streamlit/secrets.example.toml`을 참고해 필요한 값을 입력합니다. 로컬은 `.streamlit/secrets.toml`, 배포는 Community Cloud 앱 → Settings → Secrets를 사용합니다.
2. `cookie_secret`은 다음 명령으로 직접 생성한 무작위 문자열을 넣습니다. 생성한 값은 공개하지 않습니다.
   ```powershell
   uv run python -c "import secrets; print(secrets.token_urlsafe(48))"
   ```
3. 로컬과 배포 각각 `auth.redirect_uri`를 해당 환경 주소로 설정합니다. Google에 등록한 주소와 완전히 같아야 합니다.
4. `UPSTAGE_API_KEY`는 기존 Solar 키를 최상위 항목으로 유지합니다. `.env`는 GitHub에 올리지 않습니다.
5. 배포는 이 변경을 GitHub에 반영한 후 Community Cloud가 같은 저장소·브랜치의 `app.py`를 실행하도록 합니다. 의존성은 `pyproject.toml`과 `uv.lock`을 사용합니다. 별도 requirements.txt를 사용하는 배포라면 `streamlit[auth]>=1.67`도 반영해야 합니다.
6. Secrets 저장 후 앱을 재시작합니다.

실제 `secrets.toml`은 이미 Git·Vercel 제외 대상입니다. 예시 파일에는 실제 값을 쓰지 않습니다. 설정이 빠졌으면 앱은 안내 화면에서 멈추며 로컬 기록을 공개하지 않습니다.

## 4. 실제 동작 확인

1. 계정 A로 로그인 → 세 기능에서 검색 → Python에서 이어서 질문합니다.
2. 다른 브라우저/휴대폰에서 같은 앱 주소에 계정 A로 로그인 → 저장한 검색과 마지막 화면·Python 대화가 복원되는지 확인합니다.
3. 같은 요청은 저장된 답변을 사용하며 Solar를 다시 호출하지 않는지 확인합니다.
4. 로그아웃 → 계정 B로 로그인 → A의 입력·답변·저장한 검색이 표시되지 않는지 확인합니다.
5. 계정 A로 다시 로그인하면 A의 기록이 남아 있어야 합니다.
6. DB 연결 실패 시 저장 실패 안내가 보이며 공용 SQLite로 대신 저장되지 않아야 합니다.

계정 기록은 이메일 대신 Google의 고유 계정 ID를 해시해 구분합니다. 같은 계정을 두 기기에서 동시에 쓰면 마지막 저장 화면이 우선합니다. 기존 로컬 기록은 자동 업로드하지 않습니다. 설정·프롬프트가 바뀌면 이전 결과는 남아 있어도 재사용·목록 표시 대상에서 제외됩니다.

## 로컬 모드가 꼭 필요한 개발 시

기본은 로그인 필수입니다. 개발용 로컬 저장만 사용하려면 해당 PC 터미널에서만 명시적으로 켭니다. 배포 환경에는 설정하지 않습니다.
```powershell
$env:LEARNING_LOCAL_MODE = "true"
uv run streamlit run app.py
```
계정 동기화를 테스트하기 전에는 이 환경 변수를 해제합니다.
```powershell
Remove-Item Env:LEARNING_LOCAL_MODE
```

## 공식 문서

- https://docs.streamlit.io/develop/tutorials/authentication/google
- https://supabase.com/docs/guides/api/api-keys
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/pricing
