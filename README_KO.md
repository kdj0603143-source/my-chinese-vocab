# 나만의 중국어 단어장 (무료 배포용)

아이폰/컴퓨터에서 함께 쓰는 개인 단어장입니다. 화면은 Minimal 디자인이며 카드/목록 보기, 단어 추가·수정·삭제, 검색, 랜덤 학습, 한자/병음/뜻 가리기, 암기 완료, 즐겨찾기, QR 접속을 지원합니다.

## 구성과 보안
- Cloudflare Pages Functions + D1 데이터베이스 사용
- 비밀번호는 Cloudflare의 암호화된 Secret `APP_PASSWORD`에 저장합니다.
- 로그인 세션은 서버에서 HMAC 서명하고 `HttpOnly; Secure; SameSite=Strict` 쿠키로 관리합니다.\n- IP별 로그인 실패 횟수를 15분 동안 8회로 제한합니다.
- 단어 데이터는 브라우저가 아니라 D1에 저장되므로 여러 기기에서 동기화됩니다.
- 회원가입 화면은 없으며 비밀번호를 아는 사람만 이용합니다.
- QR코드는 배포된 사이트 주소를 표시합니다. QR 자체는 비밀번호를 대체하지 않습니다.

## 배포 전에 필요한 것
1. Cloudflare 계정 (무료)
2. GitHub 계정 (무료)
3. 이 프로젝트 파일을 GitHub 저장소에 업로드할 수 있는 컴퓨터 권장

## 1단계: GitHub에 프로젝트 올리기
1. GitHub에 로그인하고 `New repository`를 누릅니다.
2. 저장소 이름을 `my-chinese-vocab`으로 입력하고 `Private`를 선택합니다.
3. `Create repository`를 누릅니다.
4. 압축을 푼 프로젝트 안의 파일과 폴더를 저장소에 업로드합니다. 최상위에 `public`, `functions`, `migrations`, `wrangler.toml`이 보여야 합니다.
5. `Commit changes`를 누릅니다.

## 2단계: Cloudflare D1 데이터베이스 만들기
1. https://dash.cloudflare.com 에 로그인합니다.
2. 왼쪽 메뉴에서 `Storage & databases` 또는 `Workers & Pages` 안의 `D1 SQL Database`를 찾습니다.
3. `Create database`를 누르고 이름을 `my-chinese-vocab-db`로 만듭니다.
4. 생성된 데이터베이스의 Database ID를 복사합니다.
5. GitHub 저장소의 `wrangler.toml` 파일에서 `REPLACE_WITH_YOUR_D1_DATABASE_ID`를 실제 Database ID로 바꿉니다.
6. Cloudflare D1 데이터베이스의 `Console` 또는 `Query` 화면을 열고 `migrations/0001_create_words.sql`의 내용을 붙여넣어 실행합니다.

## 3단계: Cloudflare Pages에 배포
1. Cloudflare 대시보드에서 `Workers & Pages` → `Create application` → `Pages` → `Connect to Git`을 선택합니다.
2. GitHub를 연결하고 `my-chinese-vocab` 저장소를 선택합니다.
3. Framework preset은 `None`으로 둡니다.
4. Build command는 비워두고 Build output directory에 `public`을 입력합니다.
5. 저장 후 배포합니다. 완료되면 `https://프로젝트이름.pages.dev` 주소가 생깁니다.

## 4단계: D1 연결과 비밀번호 설정
1. Pages 프로젝트 → `Settings` → `Bindings` → `Add` → `D1 database`를 선택합니다.
2. Variable name은 반드시 `DB`, 데이터베이스는 `my-chinese-vocab-db`로 지정하고 저장합니다.
3. `Settings` → `Variables and Secrets`에서 다음 Secret 두 개를 추가합니다.
   - `APP_PASSWORD`: 직접 정한 긴 비밀번호
   - `SESSION_SECRET`: 32자 이상의 무작위 비밀 문자열
4. 두 항목 모두 일반 Variable이 아니라 **Encrypt/Secret**으로 저장합니다.
5. 저장 후 `Deployments`에서 새 배포를 실행합니다. 바인딩/Secret 변경은 재배포 후 적용됩니다.

## 5단계: 접속 및 QR
1. 배포된 `pages.dev` 주소를 엽니다.
2. `APP_PASSWORD`에 설정한 비밀번호로 로그인합니다.
3. 화면의 `QR 접속`을 누르면 현재 홈페이지 주소의 QR이 표시됩니다.
4. 아이폰 카메라로 QR을 스캔해 접속하고 같은 비밀번호로 로그인합니다.

## 사용 방법
- 새 단어 추가: 한자, 병음, 한국어 뜻을 입력하고 `단어 저장`
- 카드에서 가리기: 한자/병음/뜻 체크박스를 각각 선택
- 정답 보기: 가리기 해제
- 목록 관리: 검색, 수정, 삭제, 암기 완료
- 랜덤 단어: 학습 카드의 랜덤 단어 버튼
- 카드/목록 보기: 내 단어 목록의 보기 방식 선택

## 중요
- `APP_PASSWORD`와 `SESSION_SECRET`을 GitHub 코드에 적지 마세요.
- GitHub 저장소는 Private으로 유지하는 것을 권장합니다.
- 비밀번호를 잊으면 Cloudflare Secret에서 `APP_PASSWORD`를 새 값으로 바꾸고 재배포하면 됩니다.
- 무료 플랜의 사용량 한도는 서비스 정책에 따라 바뀔 수 있습니다.
- QR 생성 라이브러리는 CDN에서 불러옵니다. QR 생성이 안 되더라도 주소 복사 기능으로 접속할 수 있습니다.
