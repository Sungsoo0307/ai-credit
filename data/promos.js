/*
 * 프로모션·이벤트 (UTF-8) — 매일 갱신 작업은 이 파일만 고칩니다. 절차는 UPDATE.md 「2. 프로모션·이벤트」.
 * window.AI_PROMOS = 다음의 { ... } 부분은 엄격한 JSON으로 유지합니다(큰따옴표, 마지막 항목 뒤 쉼표 없음, 주석 없음).
 * index.html을 파일로 바로 열어도(file://) 읽히도록 .json 대신 .js로 둡니다.
 *
 * promos[] 항목:
 *   service   : 서비스 ID(data.js services[].id — chatgpt, claude, gemini, perplexity, copilot, midjourney, ideogram, leonardo,
 *               firefly, recraft, runway, pika, luma, heygen, synthesia, elevenlabs, murf, typecast, suno, aiva)
 *   title     : 행사 제목(한국어, 짧게)
 *   summary   : 내용 한 줄(대상·조건 포함)
 *   start     : 시작일 YYYY-MM-DD, 모르면 ""
 *   end       : 종료일 YYYY-MM-DD(이 날까지 표시), 모르면 ""
 *   sourceUrl : 행사를 확인한 공식 페이지(https)
 *   checkedAt : 공식 페이지에서 마지막으로 확인한 날 YYYY-MM-DD
 * 화면은 오늘 날짜 기준으로 시작 전·종료 후 항목과 형식이 틀린 항목을 숨기고, 표시할 항목이 없으면 영역 전체를 숨깁니다.
 */
window.AI_PROMOS = {
  "updatedAt": "2026-12-30",
  "promos": [
    {
      "service": "synthesia",
      "title": "새해 행사 — 첫 달 할인",
      "summary": "신규 고객·무료 요금제에서 유료로 올리는 사용자 대상, 월 결제 첫 달 할인(Pro 첫 달 $19 → 이후 월 $89, Starter 첫 달 $14 → 이후 월 $29). 기존 유료 구독자 제외.",
      "start": "2026-12-22",
      "end": "2027-01-11",
      "sourceUrl": "https://www.synthesia.io/pricing",
      "checkedAt": "2026-12-28"
    },
    {
      "service": "synthesia",
      "title": "Syren 전용 무료 크레딧 증정",
      "summary": "AI 영상 에이전트 Syren에서만 쓰는 무료 크레딧을 기간 한정 증정(Basic 1,000, Starter·Pro 1,500). 받은 뒤 1개월간 유효하고 이후에는 일반 크레딧 차감. 종료일은 페이지에 표시 없음.",
      "start": "",
      "end": "",
      "sourceUrl": "https://www.synthesia.io/pricing",
      "checkedAt": "2026-12-30"
    },
    {
      "service": "elevenlabs",
      "title": "첫 달 $1",
      "summary": "Starter 첫 달 $1(이후 월 $6), Creator 첫 달 $11(이후 월 $22). 첫 달 혜택은 1회만 사용 가능.",
      "start": "",
      "end": "2027-01-12",
      "sourceUrl": "https://elevenlabs.io/pricing",
      "checkedAt": "2026-12-24"
    },
    {
      "service": "pika",
      "title": "Fish Audio S3 Pro 무료 사용",
      "summary": "Free·Starter·Creator·Fancy 요금제에서 Fish Audio S3 Pro(음성 합성·받아쓰기)를 기간 한정 무료로 사용(Free는 하루 50회). 요금제 가격 할인은 아님.",
      "start": "",
      "end": "2026-12-31",
      "sourceUrl": "https://pika.art/pricing",
      "checkedAt": "2026-12-24"
    },
    {
      "service": "copilot",
      "title": "Microsoft 365 기간 한정 30% 할인",
      "summary": "Microsoft 365 Personal 첫 달 $6.99·첫해 $69.99(정가 $9.99·$99.99), Premium 첫 달 $13.99·첫해 $139.99(정가 $19.99·$199.99). 이후 정가로 자동 갱신, 1개월 체험과 중복 불가.",
      "start": "",
      "end": "",
      "sourceUrl": "https://www.microsoft.com/en-us/microsoft-365/buy/compare-all-microsoft-365-products",
      "checkedAt": "2026-12-23"
    },
    {
      "service": "firefly",
      "title": "Creative Cloud Pro 첫 3개월 50% 할인",
      "summary": "신규 구독자 대상, Firefly가 포함된 Creative Cloud Pro를 첫 3개월 50% 할인. 세부 조건은 Adobe 약관 참고.",
      "start": "",
      "end": "",
      "sourceUrl": "https://www.adobe.com/products/firefly/plans.html",
      "checkedAt": "2026-12-20"
    },
    {
      "service": "perplexity",
      "title": "HP PC 사용자 Pro 1개월 무료 + 보너스 1,000 크레딧",
      "summary": "대상 HP PC의 Perplexity Windows 앱에서 코드 PERPLEXITYHP 입력 시 신규 구독자에게 Pro 1개월 무료와 Computer 크레딧 1,000. 30일 뒤 정가 갱신.",
      "start": "",
      "end": "2027-03-31",
      "sourceUrl": "https://www.perplexity.ai/hub/partnerships-hp-consumer",
      "checkedAt": "2026-12-20"
    },
    {
      "service": "perplexity",
      "title": "Computer 보너스 크레딧 증정",
      "summary": "기간 한정으로 Pro에 $40, Max에 $350 상당의 Computer 보너스 크레딧 증정. 종료일과 세부 조건은 페이지에 표시 없음.",
      "start": "",
      "end": "",
      "sourceUrl": "https://www.perplexity.ai/pro",
      "checkedAt": "2026-12-28"
    }
  ]
};
