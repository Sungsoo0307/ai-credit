/*
 * 환율 (UTF-8) — 화면의 모든 원화(₩) 값은 이 숫자 하나로 계산합니다. 원화 값을 다른 곳에 적지 않습니다.
 * 고치는 법은 UPDATE.md 「3. 환율」을 따릅니다. 아래 window.AI_FX = 다음의 { ... } 부분은 엄격한 JSON으로 유지합니다
 * (큰따옴표, 마지막 항목 뒤 쉼표 없음, 주석 없음). index.html을 파일로 바로 열어도(file://) 읽히도록 .js로 둡니다.
 *   usdKrw    : 1달러당 원(숫자)
 *   date      : 환율 기준일 YYYY-MM-DD (그 환율이 정해진 거래일)
 *   source    : 출처 이름
 *   sourceUrl : 출처 링크(https)
 *   checkedAt : 이 값을 마지막으로 확인한 날 YYYY-MM-DD
 */
window.AI_FX = {
  "usdKrw": 1338.1,
  "date": "2026-12-18",
  "source": "서울 외환시장 원·달러 현물환 종가(오후 3시 30분), 아시아경제 보도",
  "sourceUrl": "https://view.asiae.co.kr/article/2026121815354201003",
  "checkedAt": "2026-12-20"
};
