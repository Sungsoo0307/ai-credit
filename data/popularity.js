/*
 * 서비스 이용자 순위 (UTF-8) — 맨 위 행사 배너의 순서와 요금표의 ‘서비스 인기순’ 정렬에 씁니다(요금 비교·최저가에는 쓰지 않음).
 * 매일 갱신 대상이 아닙니다. 순위를 바꿀 때는 PR로 올립니다.
 * window.AI_POPULARITY = 다음의 { ... } 부분은 엄격한 JSON으로 유지합니다(큰따옴표, 마지막 항목 뒤 쉼표 없음, 안에 주석 없음).
 *
 * 기준: Similarweb 추정 월간 웹 방문 수(전 세계, 데스크톱+모바일 웹), 2026년 11월. 확인일 2026-12-30.
 *       출처: https://www.similarweb.com/website/<도메인>/ — 서비스마다 아래 도메인의 페이지를 봤습니다.
 *       웹 방문 수라 앱 사용은 빠져 있습니다(앱 비중이 큰 서비스는 실제보다 낮게 잡힘). 같은 값은 이름 순.
 *
 *  1 chatgpt     chatgpt.com                                  약 59억
 *  2 gemini      gemini.google.com (하위 도메인만, google.com 전체 아님)  약 25억
 *  3 claude      claude.ai                                    약 14억
 *  4 perplexity  perplexity.ai                                약 7,990만
 *  5 suno        suno.com                                     약 7,510만
 *  6 elevenlabs  elevenlabs.io                                약 5,210만
 *  7 copilot     copilot.com 4,320만 + copilot.microsoft.com 630만 (microsoft.com 전체 아님)  약 4,950만
 *  8 firefly     firefly.adobe.com (하위 도메인만, adobe.com 전체 아님)  약 2,340만
 *  9 heygen      heygen.com                                   약 1,100만
 * 10 runway      runwayml.com 630만 + runway.com 450만          약 1,080만
 * 11 midjourney  midjourney.com                               약 780만
 * 12 leonardo    leonardo.ai                                  약 680만
 * 13 luma        lumalabs.ai                                  약 160만
 * 14 ideogram    ideogram.ai                                  약 150만
 * 15 recraft     recraft.ai                                   약 150만
 * 16 synthesia   synthesia.io                                 약 150만
 * 17 typecast    typecast.ai                                  약 110만
 * 18 pika        pika.art                                     약 79만
 * 19 murf        murf.ai                                      약 40만
 * 20 aiva        aiva.ai                                      약 9만
 *
 * order: 많은 순서의 서비스 ID(data.js services[].id). 여기에 없는 서비스는 맨 뒤로 갑니다(확인 못 한 서비스는 추측해 넣지 않음).
 */
window.AI_POPULARITY = {
  "metric": "Similarweb 월간 웹 방문 수(전 세계), 2026년 11월",
  "checkedAt": "2026-12-30",
  "order": [
    "chatgpt", "gemini", "claude", "perplexity", "suno",
    "elevenlabs", "copilot", "firefly", "heygen", "runway",
    "midjourney", "leonardo", "luma", "ideogram", "recraft",
    "synthesia", "typecast", "pika", "murf", "aiva"
  ]
};
