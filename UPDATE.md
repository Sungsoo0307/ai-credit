# 매일 갱신 절차

매일 아침 자동 실행이 이 문서만 보고 따라 합니다. 기준 시간대는 한국 시간(KST)이고, 날짜는 모두 `YYYY-MM-DD`로 씁니다. 아래에서 "오늘"은 실행하는 날의 한국 날짜입니다.

## 0. 원칙

- **바뀐 것이 없으면 아무 파일도 고치지 않고 커밋도 하지 않습니다.** 확인만 하고 값이 그대로인 날에 확인일만 바꾸는 커밋은 만들지 않습니다(확인일은 실제 내용이 바뀐 항목에만 갱신, 아래 각 절 참고).
- 근거는 **각 서비스의 공식 페이지**(회사 도메인의 요금표, 도움말, 공식 블로그·공지)만 씁니다. 뉴스, 블로그, 쿠폰·딜 사이트, 검색 결과 요약, SNS 재게시는 근거로 쓰지 않습니다. 단, 환율은 3절의 출처를 씁니다.
- 공식 페이지에서 직접 확인하지 못한 것은 넣지 않습니다. 페이지가 열리지 않거나(403, 로그인 필요, 지역 차단) 내용이 불분명하면 그 서비스는 **이번에 바꾸지 않습니다**(기존 항목도 그대로 둡니다. 단 종료일이 지난 항목 삭제는 예외, 2절).
- 비밀키, 토큰, 계정 정보, 로컬 경로, 개인 정보를 어떤 파일에도 넣지 않습니다.
- 고치는 파일은 원칙적으로 `data/promos.js`, `data/fx.js` 두 개뿐입니다. 요금 자체가 바뀐 경우에만 `data.js`를 고칩니다(4절).

## 1. 순서 요약

1. `node tools/check-data.js` 로 현재 데이터가 정상인지 확인합니다(문제 0건이어야 함).
2. 2절대로 프로모션을 확인하고 `data/promos.js`를 필요할 때만 고칩니다.
3. 3절대로 환율을 확인하고 `data/fx.js`를 필요할 때만 고칩니다.
4. 4절대로 요금표에 눈에 띄는 변경이 있는지 봅니다. 바뀌었으면 `main`에 바로 넣지 말고 별도 PR로 올립니다(주인이 확인 후 반영).
5. 다시 `node tools/check-data.js` → 문제 0건 확인. `index.html`을 브라우저로 열어 콘솔 오류가 없고 프로모션·원화가 보이는지 확인합니다.
6. 바뀐 파일이 있을 때만 올립니다(5절). 환율·행사는 `main`에 바로 push하고, 요금표·화면은 PR로 올립니다.

## 2. 프로모션·이벤트 — `data/promos.js`

### 파일 형식

`window.AI_PROMOS = { ... };` 의 `{ ... }` 부분은 **엄격한 JSON**입니다(큰따옴표만, 마지막 항목 뒤 쉼표 없음, 안에 주석 없음). 형식은 파일 머리말에도 있습니다.

```json
{
  "service": "elevenlabs",
  "title": "첫 달 $1",
  "summary": "Starter 첫 달 $1(이후 월 $6), Creator 첫 달 $11(이후 월 $22). 첫 달 혜택은 1회만 사용 가능.",
  "start": "",
  "end": "2026-12-29",
  "sourceUrl": "https://elevenlabs.io/pricing",
  "checkedAt": "2026-12-20"
}
```

| 필드 | 규칙 |
|---|---|
| `service` | `data.js`의 서비스 ID 20개 중 하나: chatgpt, claude, gemini, perplexity, copilot, midjourney, ideogram, leonardo, firefly, recraft, runway, pika, luma, heygen, synthesia, elevenlabs, murf, typecast, suno, aiva |
| `title` | 한국어 짧은 제목(예: "첫 달 $1", "연 결제 30% 할인") |
| `summary` | 한 줄. 무엇이 얼마나, 누구 대상인지(신규만·학생만·특정 기기만 등), 이후 가격 |
| `start` / `end` | 페이지에 적힌 날짜만. 모르면 `""`. 연도가 없으면 문맥상 가장 가까운 미래 날짜로 쓰되, 애매하면 `""`. `end`는 **그 날까지 표시**됩니다 |
| `sourceUrl` | 행사를 직접 본 공식 페이지 주소(https) |
| `checkedAt` | 그 행사를 공식 페이지에서 마지막으로 확인한 날 |

`updatedAt`은 이 파일 내용을 마지막으로 바꾼 날입니다.

### 무엇을 프로모션으로 넣나

넣는 것: 기간 한정 할인, 첫 달·첫 해 할인가, 무료 개월 증정, 보너스·무료 크레딧 증정, 시즌 세일, 특정 조건(기기·제휴) 한정 무료 혜택.
넣지 않는 것: 상시 연 결제 할인("연 결제 시 20% 절약", "2개월 무료"), 상시 무료 요금제·무료 체험, 학생·비영리·기업 상시 할인 프로그램, 팀·기업 전용 행사, API 전용 행사, 이미 끝난 행사, 공식 페이지에 없는 쿠폰 코드.

### 어디서 확인하나

각 서비스에서 아래 순서로 봅니다. 맨 위 배너, 요금 카드의 취소선 가격, "Limited time"·"first month"·"Holiday"·"Sale"·"Save"·"bonus credits" 문구, 약관 링크(기간이 약관에만 있는 경우가 많음)를 확인합니다.

| 서비스 | 1순위 | 2순위 |
|---|---|---|
| ChatGPT | https://chatgpt.com/pricing/ | https://help.openai.com/en/articles/10492689-chatgpt-plus-promotions-referrals |
| Claude | https://claude.com/pricing | https://www.anthropic.com/news |
| Gemini | https://gemini.google/subscriptions/ | https://one.google.com/about/plans |
| Perplexity | https://www.perplexity.ai/pro | https://www.perplexity.ai/hub/partnerships-hp-consumer · https://www.perplexity.ai/help-center/en/articles/11385821-partner-promotions-and-referral-programs |
| Microsoft Copilot | https://www.microsoft.com/en-us/microsoft-365/buy/compare-all-microsoft-365-products | |
| Midjourney | https://docs.midjourney.com/hc/en-us/articles/27870484040333-Comparing-Midjourney-Plans | https://www.midjourney.com/account (로그인 필요하면 생략) |
| Ideogram | https://ideogram.ai/pricing/ | |
| Leonardo.Ai | https://leonardo.ai/pricing | https://leonardo.ai/news |
| Adobe Firefly | https://www.adobe.com/products/firefly/plans.html | 페이지의 offer terms 링크 |
| Recraft | https://www.recraft.ai/pricing | |
| Runway | https://runway.com/pricing | |
| Pika | https://pika.art/pricing | |
| Luma | https://lumalabs.ai/pricing | |
| HeyGen | https://www.heygen.com/pricing | |
| Synthesia | https://www.synthesia.io/pricing | 페이지 하단 offer terms |
| ElevenLabs | https://elevenlabs.io/pricing | |
| Murf | https://murf.ai/pricing | |
| Typecast | https://typecast.ai/pricing/ | |
| Suno | https://suno.com/pricing | |
| AIVA | https://www.aiva.ai/pricing | |

미국 기준 페이지를 봅니다(기존 가격 데이터가 미국 웹 정가 기준). 한국 전용 행사만 있는 경우 summary에 "한국 한정"을 적습니다.

### 고치는 규칙

1. **종료일이 지난 항목**(`end` < 오늘)은 삭제합니다. 화면은 자동으로 숨기지만 파일을 깨끗하게 유지하려고 지웁니다. 이것만으로도 "바뀐 것"입니다.
2. **새 행사**를 공식 페이지에서 확인했으면 항목을 추가하고 `checkedAt` = 오늘.
3. **기존 행사**가 페이지에 그대로 있으면: 내용이 같으면 **아무것도 고치지 않습니다**(`checkedAt`도 그대로). 내용(가격·조건·날짜)이 달라졌으면 그 항목을 고치고 `checkedAt` = 오늘.
4. **기존 행사가 페이지에서 사라졌으면**(종료일 전이라도) 항목을 삭제합니다. 단, 페이지가 열리지 않아 확인 못 한 경우는 지우지 않습니다.
5. 하나라도 바꿨으면 `updatedAt` = 오늘.
6. 같은 서비스에 행사가 여럿이면 각각 따로 항목을 둡니다. 파일 안 순서는 상관없습니다(화면이 서비스 이용자 순위 → 같은 서비스는 종료일 가까운 순으로 정렬, 6절).

## 3. 환율 — `data/fx.js`

화면의 모든 원화 값은 `usdKrw` 하나로 계산됩니다. 원화 값을 다른 파일에 적지 않습니다.

- **값**: 직전 영업일 서울 외환시장 원·달러 현물환 **종가**(오후 3시 30분 기준, 1달러당 원, 소수 첫째 자리까지).
- **어디서**: 1순위 한국은행 경제통계시스템 https://ecos.bok.or.kr (주요국 통화 대원화 환율 → 원/미국달러 매매기준율) 또는 서울외국환중개 https://www.smbs.biz/ExRate/TodayExRate.jsp 의 매매기준율. 이것이 열리지 않으면 2순위로 주요 언론의 "원·달러 환율 ○○원 마감" 기사(오후 3시 30분 종가). 쓴 곳을 `source`와 `sourceUrl`에 그대로 적습니다.
- **`date`**: 그 환율이 정해진 거래일(주말·공휴일이면 직전 거래일).
- **갱신 규칙**: 직전 영업일 값이 `date`보다 새로우면 `usdKrw`, `date`, `source`, `sourceUrl`, `checkedAt`(= 오늘)를 함께 바꿉니다. 거래일이 같아서 값이 그대로면(주말·공휴일) **아무것도 고치지 않습니다**.
- 화면 머리말 배지에 "₩ 환율 기준일 …"로, 맨 아래 안내에 출처와 함께 보입니다.
- 값이 500~3,000 범위를 벗어나면 `tools/check-data.js`가 오류를 냅니다. 오류가 나면 고치지 말고 보고합니다.

## 4. 요금·크레딧 — `data.js` (PR로만 고침)

2절에서 요금 페이지를 볼 때 **정가**(USD 월·연 가격, 기본 크레딧 수량)가 `data.js`와 다른지 봅니다.

- 이미 있는 요금제의 숫자만 분명하게 바뀌었으면 `data.js`의 해당 수치를 고치고 근거가 된 `sources[]`의 `checkedAt`을 갱신해 **별도 PR**로 올립니다(5절 「요금표·화면」). `main`에 바로 넣지 않습니다.
- 요금제가 생기거나 없어졌을 때, 단위나 구조가 바뀌었을 때, 지역·세금 기준이 달라 애매할 때는 고치지 않고 보고에 "서비스 · 요금제 · 화면 값 → 페이지 값 · 링크"로 적습니다.

모르는 값은 `null`로 두고 `evidence`에 `state: 'unknown'`과 이유를 적습니다(화면에 ‘미확인’으로 보이고 순위에서 빠짐). 형식이 틀린 값은 화면 ‘계산 기준’ 패널의 ‘데이터 검증 문제’에 나옵니다.

## 5. 확인과 올리기

공개 저장소는 `Sungsoo0307/ai-credit`입니다(https://github.com/Sungsoo0307/ai-credit). 공개 사이트는 이 저장소의 `main` 루트를 GitHub Pages로 배포합니다: https://sungsoo0307.github.io/ai-credit/

| 바뀐 것 | 올리는 방법 |
|---|---|
| 환율·행사(`data/fx.js`, `data/promos.js`) | 검사를 통과하면 `main`에 바로 push |
| 요금표(`data.js`), 화면·기능(`index.html`, `app.js`, `styles.css`, `tools/`) | PR로 올리고, 저장소 주인이 합치라고 한 뒤에만 merge |

**로컬 클론 위치**: 이 PC의 `%USERPROFILE%\Documents\ChatGPT\ai-credit` (PowerShell: `$env:USERPROFILE\Documents\ChatGPT\ai-credit`). 매일 갱신은 이 폴더에서 합니다. 폴더가 없으면 `git clone https://github.com/Sungsoo0307/ai-credit.git "$env:USERPROFILE\Documents\ChatGPT\ai-credit"` 로 만들고 아래 작성자 설정을 합니다. 비공개 저장소(ai-credit-compare)나 그 작업 폴더에서는 매일 갱신을 하지 않습니다.

이 저장소의 모든 커밋 작성자는 GitHub noreply 주소로 고정합니다. 개인 이메일을 쓰지 않습니다. 작업 폴더에서 처음 한 번(또는 매번) 저장소 범위로 설정합니다:

```sh
git config user.name "Sungsoo0307"
git config user.email "56568357+Sungsoo0307@users.noreply.github.com"
```

커밋 전에 `git config user.email`이 위 주소인지 확인합니다. 다르면 커밋하지 않습니다.

### 환율·행사 — `main`에 바로

```sh
git switch main
git pull --ff-only                  # 최신 상태에서 시작
node tools/check-data.js            # 문제 0건, 오늘 표시될 프로모션 목록 출력
git status --short                  # 바뀐 파일이 없으면 여기서 끝(커밋하지 않음)
git add data/promos.js data/fx.js   # 실제로 바뀐 파일만
git diff --cached --name-only       # 이 두 파일 말고 다른 파일이 있으면 push하지 않음
git commit -m "data: YYYY-MM-DD 프로모션·환율 갱신"
git push origin main                # 거절되면 pull --ff-only 후 다시 검사. 강제 push 금지
```

검사에서 문제가 하나라도 나오면 push하지 않고 보고합니다. 커밋 메시지 본문에 추가·삭제·변경한 프로모션(서비스·제목)과 환율 변경(이전 → 새 값, 기준일), 확인하지 못한 서비스를 한 줄씩 적습니다.

GitHub Pages는 push 후 몇 분 안에 자동으로 다시 배포됩니다. 배포 뒤 공개 주소를 열어 바뀐 내용이 보이는지 확인합니다.

### 요금표·화면 — PR로

최신 `main`에서 새 브랜치를 만들어 고치고 PR을 올립니다. 매일 갱신에서 찾은 요금 변경은 `price-update` 브랜치를 쓰고, 열린 PR이 있으면 새로 만들지 않고 이어서 커밋합니다. 환율·행사 변경과 한 커밋에 섞지 않습니다.

PR 본문에는 이전 값 → 새 값과 공식 페이지 링크를 한 줄씩 적습니다.

커밋과 PR 본문에 로컬 경로, 개인 이메일, 비밀키·토큰이 없는지 항상 확인합니다.

### PR 합치기

저장소 주인이 합치라고 하면 `gh pr merge <번호> --squash --delete-branch`로 합칩니다. GitHub Pages는 merge 후 몇 분 안에 자동으로 다시 배포됩니다. 배포 뒤 공개 주소를 열어 바뀐 내용이 보이는지 확인합니다.

## 6. 화면 동작(참고)

- 프로모션은 맨 위 "진행 중인 행사" 배너에 한 번에 한 장씩 보이고 6초마다 다음 장으로 넘어갑니다(이전·다음 버튼, 휴대폰 밀기, 멈춤 버튼, "모두 보기"로 전체 목록). 마우스를 올리거나 배너 안에 포커스가 있으면 멈추고, 기기의 '동작 줄이기' 설정이 켜져 있으면 자동으로 넘기지 않습니다. 행사가 1건이면 넘김 없이 한 장만 보입니다.
- 같은 서비스의 행사는 배너 한 장으로 합쳐 행사마다 칸을 나눠 보입니다(한 장에 2건까지, 더 있으면 "모두 보기"). 그래서 배너 수(예: 1 / 6)와 전체 행사 건수(예: 7건)가 다를 수 있습니다.
- 배너 순서는 서비스 이용자 순위(`data/popularity.js`, 많은 순)이고, 같은 서비스의 행사는 종료일이 가까운 순(종료일 미공개는 뒤)입니다. `data/popularity.js`는 매일 갱신에서 고치지 않습니다(바꿀 때는 PR). 순위에 없는 서비스의 행사는 맨 뒤에 보입니다.
- 프로모션은 방문자 브라우저의 오늘 날짜 기준으로 `start` 전이거나 `end`가 지난 항목을 숨깁니다. 표시할 항목이 없으면 배너 영역이 통째로 사라집니다.
- 배너의 내용(summary)은 길면 2~3줄까지만 보이고, "모두 보기"를 누르면 전체가 보입니다. 대상·조건·이후 가격 같은 중요한 내용은 summary 앞쪽에 씁니다.
- 행사가 있는 서비스는 요금표 이름 옆에 "행사 중" 표시가 붙습니다. 할인가는 정가 비교·순위에 넣지 않습니다.
- 이미지·영상·음성 탭은 처음부터 기본 작업(이미지 ‘텍스트 → 이미지 · 1K’, 영상 ‘영상 1편 · 720p · 5초’, 음성 합성 ‘입력 1,000자 · 생성’, 음악 ‘음악 생성 · 1분 분량’)이 골라져 1장·1편·작업당 단가 낮은 순으로 정렬됩니다. ‘전체 조건’을 고르면 주소에 `task=all`이 남습니다. 초기화하면 보고 있던 탭에서 ‘전체 조건’과 ‘서비스 인기순’ 정렬(`data/popularity.js` 순위 → 같은 서비스 안에서 월 비용 낮은 순), 월 예산 ‘전체’가 됩니다.
- ‘전체 조건’과 채팅 탭에서는 요금표의 단가 칸(1장당·1편당 등)을 숨깁니다. 작업을 고르면 다시 보입니다.
- ‘월 예산’(전체, 1만·3만·5만·10만 원 이하, 직접 입력)을 고르면 화면에 보이는 원화 월 비용(≈₩, 반올림한 값)이 예산 이하인 유료 요금제만 보입니다(같은 금액 포함, 연 결제는 월 환산액 기준). 요약 카드·‘최저’ 표시·건수·비교 제외 사유가 모두 예산 안에서 다시 계산되고, 가격 미확인 요금제는 숨긴 뒤 건수를 알려 줍니다. 무료·체험은 그대로입니다. 고른 예산은 주소에 `budget=30000`처럼 남고 탭을 바꿔도 유지됩니다. 환율이 바뀌면 원화 값이 달라져 같은 예산이라도 결과가 달라질 수 있습니다.
- 요금표의 접힌 줄에는 서비스·요금제·모델 이름과 "행사 중" 표시만 보이고, 작업·해상도 같은 설정은 펼친 상세에 있습니다. 같은 요금제·모델 줄이 여럿이면 다른 설정만 짧게 적습니다.
- `data/fx.js`가 없거나 형식이 틀리면 원화를 숨기고 월 예산 필터를 끈 뒤(이유 표시) 나머지는 그대로 동작합니다.
