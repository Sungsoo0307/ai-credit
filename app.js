/*
 * AI 크레딧 비교 — 화면 로직 (UTF-8)
 * 외부 라이브러리·모듈·네트워크 요청 없이 data.js 다음에 실행됩니다.
 * 처리 순서: ① 데이터 검증 → ② 환산 → ③ 필터 → ④ 정렬 → ⑤ 요약 카드·표·상세
 * 요약 카드와 표는 한 번 계산한 결과(model)를 함께 씁니다.
 */
(function () {
  'use strict';

  var app = document.getElementById('app');
  var D = window.AI_DATA;
  if (!app) return;
  if (!D || typeof D !== 'object') {
    app.innerHTML = '<p class="fatal" role="alert">data.js를 불러오지 못했습니다. index.html과 같은 폴더에 data.js가 있는지 확인하세요.</p>';
    return;
  }

  /* ───────────────────────── 공통 도구 ───────────────────────── */
  var hasOwn = Object.prototype.hasOwnProperty;
  function own(o, k) { return o != null && hasOwn.call(o, k); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;';
    });
  }
  function arr(v) { return v == null ? [] : (Array.isArray(v) ? v : [v]); }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function uniq(list) {
    var seen = {}, out = [];
    for (var i = 0; i < list.length; i++) {
      var k = typeof list[i] + ':' + String(list[i]);
      if (!own(seen, k)) { seen[k] = 1; out.push(list[i]); }
    }
    return out;
  }
  function byId(list) { var m = {}; list.forEach(function (x) { m[x.id] = x; }); return m; }
  function push(m, k, v) { if (!own(m, k)) m[k] = []; m[k].push(v); }
  function pad(n, w) { var s = String(n); while (s.length < w) s = '0' + s; return s; }
  function group3(s) { return String(s).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function clean(x) { return Math.round(x * 1e6) / 1e6; }
  function fmtNum(n) {
    if (!isNum(n)) return '';
    var s = String(clean(Math.abs(n))), i = s.indexOf('.');
    return (n < 0 ? '-' : '') + group3(i < 0 ? s : s.slice(0, i)) + (i < 0 ? '' : s.slice(i));
  }
  function decimals(x) { var s = String(clean(x)), i = s.indexOf('.'); return i < 0 ? 0 : s.length - i - 1; }
  function toCents(usd) { return Math.round(usd * 100); }
  /* 분수 {n, d}: 값 = n/d 센트. 반올림 전 비교는 정수 교차 곱으로 합니다. */
  function roundDiv(n, d) { return Math.floor((2 * n + d) / (2 * d)); }
  function fmtCents(c) { return '$' + group3(Math.floor(c / 100)) + '.' + pad(c % 100, 2); }
  function fmtMoney(f) { return fmtCents(roundDiv(f.n, f.d)); }
  function fmtUnit(f) {
    if (f.n * 100 < f.d) return '$0.0001 미만';
    var u = roundDiv(f.n * 100, f.d);
    var frac = pad(u % 10000, 4).replace(/0+$/, '');
    if (frac.length < 2) frac = (frac + '00').slice(0, 2);
    return '$' + group3(Math.floor(u / 10000)) + '.' + frac;
  }
  /* 원화 병기: data/fx.js 의 환율 하나로만 계산합니다(원화 값을 따로 저장하지 않음). 환율이 없거나 잘못되면 원화를 숨깁니다. */
  var FX = window.AI_FX;
  var FX_OK = !!(FX && isNum(FX.usdKrw) && FX.usdKrw > 0 && /^\d{4}-\d{2}-\d{2}$/.test(String(FX.date || '')));
  /* 화면에 보이는 원화 값(반올림 후). 월 예산 판정도 이 값을 그대로 써서 화면 숫자와 판정이 어긋나지 않게 합니다. */
  function krwShown(cents) {
    var w = cents / 100 * FX.usdKrw;
    return w < 10 ? Math.round(w * 10) / 10 : Math.round(w);
  }
  function krwText(cents) {
    if (!FX_OK || !isNum(cents)) return '';
    var w = cents / 100 * FX.usdKrw;
    if (w < 1) return '₩1 미만';
    if (w < 10) return '₩' + krwShown(cents).toFixed(1);
    return '₩' + group3(krwShown(cents));
  }
  function krw(cents) { var t = krwText(cents); return t ? '<span class="krw">≈' + t + '</span>' : ''; }
  function moneyK(f) { return fmtMoney(f) + krw(f.n / f.d); }
  function centsK(c) { return fmtCents(c) + krw(c); }
  function unitK(f) { return fmtUnit(f) + krw(f.n / f.d); }
  function cmpFrac(a, b) { var l = a.n * b.d, r = b.n * a.d; return l < r ? -1 : (l > r ? 1 : 0); }
  /* 소수 크레딧은 10의 거듭제곱으로 정수화한 뒤 나눕니다. */
  function floorDiv(a, c) {
    var k = Math.pow(10, Math.max(decimals(a), decimals(c)));
    var A = Math.round(a * k), C = Math.round(c * k);
    var jobs = Math.floor(A / C);
    return { jobs: jobs, left: clean((A - jobs * C) / k) };
  }
  var collator = (window.Intl && Intl.Collator) ? new Intl.Collator('ko', { sensitivity: 'base', numeric: true }) : null;
  function cmpStr(a, b) {
    a = String(a == null ? '' : a); b = String(b == null ? '' : b);
    return collator ? collator.compare(a, b) : (a < b ? -1 : (a > b ? 1 : 0));
  }
  function norm(s) {
    s = String(s == null ? '' : s);
    if (s.normalize) s = s.normalize('NFC');
    return s.replace(/\s+/g, ' ').trim().toLowerCase();
  }

  /* ───────────────────────── ① 데이터 검증 ───────────────────────── */
  var LISTS = ['sources', 'services', 'plans', 'offers', 'pools', 'rules', 'profiles'];
  var LIST_KO = { sources: '출처', services: '서비스', plans: '요금제', offers: '가격', pools: '지급량', rules: '차감 규칙', profiles: '작업 조건' };
  var STATE_OK = { verified: 1, unknown: 1, unavailable: 1, reference: 1 };
  var PER_OK = { job: 1, second: 1, minute: 1, character: 1, direct: 1 };
  var PERIOD_OK = { once: 1, day: 1, week: 1, month: 1, year: 1, rolling: 1 };
  var MODE_OK = { fixed: 1, variable: 1, unlimited: 1, unknown: 1 };
  var BASIS_OK = { paid: 1, free: 1, bonus: 1 };
  var KIND_OK = { free: 1, paid: 1, trial: 1 };
  var BILL_OK = { monthly: 1, annual: 1, free: 1 };
  var issues = [];
  function addIssue(list, id, msg) { issues.push({ list: list, id: id, msg: msg }); }
  function markBad(obj, field, why) { if (!obj._bad) obj._bad = {}; obj._bad[field] = why; }

  LISTS.forEach(function (name) {
    if (!Array.isArray(D[name])) { addIssue(name, '-', '목록이 없음'); D[name] = []; }
    var seen = {};
    D[name] = D[name].filter(function (x) {
      if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !x.id) { addIssue(name, '?', 'ID 없는 항목 — 제외'); return false; }
      if (own(seen, x.id)) { addIssue(name, x.id, 'ID 중복 — 뒤 항목 제외'); return false; }
      seen[x.id] = 1;
      return true;
    });
  });
  if (!D.meta || typeof D.meta !== 'object') D.meta = {};

  var SRC = byId(D.sources), SVC = byId(D.services), PLAN = byId(D.plans), OFFER = byId(D.offers), PROF = byId(D.profiles);

  D.sources.forEach(function (s) {
    if (!/^https:\/\/\S+$/.test(s.url || '')) addIssue('sources', s.id, 'URL 형식 오류');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.checkedAt || '')) { addIssue('sources', s.id, '확인일 없음 — 이 출처만 근거인 수치는 계산에서 제외'); s._noDate = true; }
  });
  function srcUsable(id) { return own(SRC, id) && !SRC[id]._noDate; }

  function checkEvidence(list, obj, numeric) {
    var ev = obj.evidence;
    if (!ev || typeof ev !== 'object') { addIssue(list, obj.id, '근거(evidence) 없음'); ev = obj.evidence = {}; }
    Object.keys(ev).forEach(function (k) {
      var e = ev[k];
      if (!e || !STATE_OK[e.state]) {
        addIssue(list, obj.id, k + ' 근거의 상태값 오류');
        ev[k] = { state: 'unknown', sourceIds: [], reason: '근거 상태값 오류' };
        return;
      }
      arr(e.sourceIds).forEach(function (sid) { if (!own(SRC, sid)) addIssue(list, obj.id, k + ' 근거의 출처 ' + sid + ' 없음'); });
      if ((e.state === 'unknown' || e.state === 'unavailable') && !e.reason) addIssue(list, obj.id, k + ' 근거에 이유 없음');
      if (e.state === 'verified' && !arr(e.sourceIds).length) addIssue(list, obj.id, k + ' 확인 상태인데 출처 없음');
    });
    numeric.forEach(function (f) {
      var v = obj[f];
      if (v == null) return;
      if (!isNum(v) || v < 0) { addIssue(list, obj.id, f + ' 값이 숫자가 아님 — 계산 제외'); markBad(obj, f, '숫자가 아님'); return; }
      var e = ev[f] || ev['*'], ids = e ? arr(e.sourceIds) : [];
      if (!e || !ids.length || !ids.every(srcUsable)) { addIssue(list, obj.id, f + ' 수치에 출처·확인일 없음 — 계산 제외'); markBad(obj, f, '출처·확인일 없음'); }
    });
  }

  D.services.forEach(function (s) {
    s.categories = arr(s.categories); s.subcategories = arr(s.subcategories); s.aliases = arr(s.aliases);
    if (!s.name) { addIssue('services', s.id, '이름 없음'); s.name = s.id; }
    if (!/^https:\/\//.test(s.pricingUrl || '')) addIssue('services', s.id, '공식 요금 링크 없음');
  });
  D.plans.forEach(function (p) {
    if (!own(SVC, p.serviceId)) { addIssue('plans', p.id, '없는 서비스 ' + p.serviceId + ' — 제외'); p._orphan = true; }
    if (!KIND_OK[p.kind]) { addIssue('plans', p.id, '요금제 종류(kind) 오류 — 제외'); p._orphan = true; }
    if (!p.name) { addIssue('plans', p.id, '이름 없음'); p.name = p.id; }
    checkEvidence('plans', p, []);
  });
  D.offers.forEach(function (o) {
    if (!own(PLAN, o.planId) || PLAN[o.planId]._orphan) { addIssue('offers', o.id, '없는 요금제 ' + o.planId + ' — 제외'); o._orphan = true; }
    if (!BILL_OK[o.billing]) { addIssue('offers', o.id, '결제 방식 오류 — 제외'); o._orphan = true; }
    checkEvidence('offers', o, ['monthlyUsd', 'annualUsd', 'annualMonthlyUsd']);
  });
  D.pools.forEach(function (x) {
    if (!own(OFFER, x.offerId) || OFFER[x.offerId]._orphan) { addIssue('pools', x.id, '없는 가격 ' + x.offerId + ' — 제외'); x._orphan = true; }
    if (!x.unit) { addIssue('pools', x.id, '단위 없음 — 제외'); x._orphan = true; }
    if (!PERIOD_OK[x.period]) { addIssue('pools', x.id, '지급 주기 오류 — 제외'); x._orphan = true; }
    if (!MODE_OK[x.mode]) { addIssue('pools', x.id, '지급 방식(mode) 오류 — 제외'); x._orphan = true; }
    if (!BASIS_OK[x.basis]) { addIssue('pools', x.id, '유료·무료 구분(basis) 오류 — 제외'); x._orphan = true; }
    checkEvidence('pools', x, ['amount']);
  });
  D.rules.forEach(function (r) {
    if (!own(SVC, r.serviceId)) { addIssue('rules', r.id, '없는 서비스 ' + r.serviceId + ' — 제외'); r._orphan = true; }
    if (!r.unit) { addIssue('rules', r.id, '단위 없음 — 제외'); r._orphan = true; }
    if (!PER_OK[r.per]) { addIssue('rules', r.id, '차감 단위(per) 오류 — 제외'); r._orphan = true; }
    if (!r.model) { addIssue('rules', r.id, '모델 이름 없음'); r.model = r.id; }
    if (!r.settings || typeof r.settings !== 'object') r.settings = {};
    arr(r.planIds).forEach(function (pid) {
      if (!own(PLAN, pid) || PLAN[pid].serviceId !== r.serviceId) addIssue('rules', r.id, '적용 요금제 ' + pid + ' 참조 오류');
    });
    if (own(SVC, r.serviceId) && SVC[r.serviceId].categories.indexOf(r.category) < 0) { addIssue('rules', r.id, '서비스 분야에 없는 분야 — 제외'); r._orphan = true; }
    checkEvidence('rules', r, ['cost', 'outputs', 'perAmount']);
  });
  D.profiles.forEach(function (p) {
    if (!p.unit || !isNum(p.size) || p.size <= 0 || !p.sizeUnit || !p.label) { addIssue('profiles', p.id, '단위·크기·이름 없음 — 제외'); p._orphan = true; }
    if (!p.conditions || typeof p.conditions !== 'object') p.conditions = {};
    if (!p.excludes || typeof p.excludes !== 'object') p.excludes = {};
  });

  /* 색인 */
  var plansBySvc = {}, offersByPlan = {}, poolsByOffer = {}, rulesBySvc = {};
  D.plans.forEach(function (p) { if (!p._orphan) push(plansBySvc, p.serviceId, p); });
  Object.keys(plansBySvc).forEach(function (k) {
    plansBySvc[k].sort(function (a, b) { return (a.order || 0) - (b.order || 0) || cmpStr(a.name, b.name); });
  });
  D.offers.forEach(function (o) { if (!o._orphan) push(offersByPlan, o.planId, o); });
  D.pools.forEach(function (x) { if (!x._orphan) push(poolsByOffer, x.offerId, x); });
  D.rules.forEach(function (r) { if (!r._orphan) push(rulesBySvc, r.serviceId, r); });
  var PROFILES = D.profiles.filter(function (p) { return !p._orphan; });

  /* ───────────────────────── 표시용 이름 ───────────────────────── */
  var TABS = ['chat', 'image', 'video', 'audio'];
  var TAB_LABEL = { chat: '채팅', image: '이미지', video: '영상', audio: '음성' };
  (D.meta.categories || []).forEach(function (c) { if (c && c.id && c.label) TAB_LABEL[c.id] = c.label; });
  var SUB_LABEL = { tts: '음성 합성', music: '음악' };
  var BILL_LABEL = { monthly: '월 결제', annual: '연 결제' };
  var PERIOD_WORD = { once: '1회 지급', day: '매일', week: '매주', month: '매월', year: '1년 통합', rolling: '시간·주 단위 갱신' };
  var PERIOD_SLASH = { once: '1회', day: '일', week: '주', month: '월', year: '년', rolling: '' };
  var KEY_LABEL = { action: '작업', kind: '종류', input: '입력', resolution: '해상도', duration: '길이', quality: '품질', dynamicRange: 'SDR/HDR', keyframes: '키프레임', audio: '오디오', speed: '처리', songLength: '곡 길이' };
  var VAL_LABEL = {
    action: { generate: '생성', edit: '편집·수정', upscale: '업스케일', download: '다운로드', transcribe: '전사(받아쓰기)', motion: '모션 제어' },
    kind: { clip: '생성 영상', avatar: '아바타 영상', song: '곡' },
    input: { text: '텍스트', image: '이미지', video: '영상' },
    keyframes: { yes: '사용', no: '미사용' },
    audio: { yes: '포함', no: '없음', any: '유무 같은 요금' },
    speed: { relax: '느린 대기열', fast: '빠른 처리' }
  };
  var REASON_LABEL = { action: '작업 종류', kind: '영상 종류', input: '입력 방식', resolution: '해상도', quality: '품질', dynamicRange: 'SDR/HDR', keyframes: '키프레임 사용 여부', audio: '오디오 여부', songLength: '곡 길이', duration: '길이', speed: '처리 속도' };
  var SETTING_ORDER = ['action', 'kind', 'input', 'resolution', 'duration', 'quality', 'dynamicRange', 'keyframes', 'audio', 'speed', 'songLength'];
  function valText(k, v) {
    if (v == null) return '';
    if (k === 'duration') return arr(v).join('·') + '초';
    return arr(v).map(function (x) { return (VAL_LABEL[k] && VAL_LABEL[k][x]) || String(x); }).join('·');
  }
  function settingsText(s) {
    var out = [];
    SETTING_ORDER.forEach(function (k) { if (s && s[k] != null) out.push(KEY_LABEL[k] + ' ' + valText(k, s[k])); });
    return out.join(' · ');
  }
  var TAG = {
    official: ['공식', 't-off'], calc: ['계산', 't-calc'], ref: ['참고', 't-ref'], unknown: ['미확인', 't-unk'],
    unavailable: ['제공 안 함', 't-na'], na: ['해당 없음', 't-na'], nc: ['환산 불가', 't-nc']
  };
  function tag(kind, text) { var t = TAG[kind] || TAG.na; return '<span class="tag ' + t[1] + '">' + esc(text || t[0]) + '</span>'; }
  function stateTag(st) { return st === 'unavailable' ? tag('unavailable') : st === 'reference' ? tag('ref') : tag('unknown'); }
  function unitHead(p) { return (/^\d/.test(p.unit) ? p.unit : '1' + p.unit) + '당'; }
  // 음성 탭은 '음성 합성 / 음악'을 먼저 고르므로 작업 이름 앞의 같은 말을 되풀이하지 않는다
  function profLabel(p) {
    var s = p.sub && SUB_LABEL[p.sub] ? SUB_LABEL[p.sub] + ' · ' : '';
    return s && p.label.indexOf(s) === 0 ? p.label.slice(s.length) : p.label;
  }
  function tabUnitPhrase(tab) { return { image: '1장당 비용', video: '1편당 비용' }[tab] || '작업 단위당 비용'; }
  function unitWord(rule) {
    if (rule.category === 'image') return '장';
    if (rule.category === 'video') return '편';
    if (rule.settings && rule.settings.kind === 'song') return '곡';
    return '회';
  }
  function periodLabel(p) {
    if (p.period === 'once') return /다운로드/.test(p.unit) ? '일회성 다운로드' : '일회성';
    if (p.period === 'day') return '매일 지급';
    return PERIOD_WORD[p.period] || p.period;
  }

  /* ───────────────────────── ② 환산 ───────────────────────── */
  function fi(obj, f) {
    var ev = (obj && obj.evidence) || {}, e = ev[f] || ev['*'] || null, v = obj ? obj[f] : null;
    if (obj && obj._bad && obj._bad[f]) return { value: null, state: 'unknown', reason: '데이터 검증 실패(' + obj._bad[f] + ')', sourceIds: e ? arr(e.sourceIds) : [] };
    if (!e) return { value: v, state: 'unknown', reason: '근거 없음', sourceIds: [] };
    return { value: v, state: e.state, reason: e.reason || '', sourceIds: arr(e.sourceIds) };
  }
  function usable(x) { return x.state === 'verified' && isNum(x.value); }

  function inScope(svc, tab, sub) { return svc.categories.indexOf(tab) >= 0 && (tab !== 'audio' || svc.subcategories.indexOf(sub) >= 0); }
  function poolInTab(p, tab) { return !p.categories || arr(p.categories).indexOf(tab) >= 0; }
  function ruleInScope(r, tab, sub) { return r.category === tab && (tab !== 'audio' || r.sub === sub); }
  function rulesForPlan(svcId, planId, tab, sub) {
    return (rulesBySvc[svcId] || []).filter(function (r) {
      return ruleInScope(r, tab, sub) && (!r.planIds || arr(r.planIds).indexOf(planId) >= 0);
    });
  }
  function offerFor(planId, billing) {
    var l = offersByPlan[planId] || [];
    for (var i = 0; i < l.length; i++) if (l[i].billing === billing) return l[i];
    return null;
  }
  function gapFor(svc, tab, sub, profId) {
    var g = svc.ruleGaps || {};
    return (profId && g[profId]) || (sub && g[sub]) || g[tab] || '';
  }

  /* 가격: 월 결제는 월 청구액, 연 결제는 연 총액 ÷ 12. 공식 월 환산가만 있으면 그 값(연 총액 미확인). */
  function priceInfo(offer) {
    var r = { status: 'unknown', monthly: null, total: null, kind: '', reason: '', ref: '', totalReason: '', original: null, shown: null };
    if (!offer) { r.reason = '이 결제 방식의 가격 정보 없음'; return r; }
    r.original = offer.originalPrice || null;
    if (offer.billing === 'free') { r.status = 'free'; return r; }
    if (offer.billing === 'monthly') {
      var m = fi(offer, 'monthlyUsd');
      if (usable(m)) { r.status = 'ok'; r.kind = 'monthly'; r.monthly = { n: toCents(m.value), d: 1 }; }
      else { r.status = m.state === 'verified' ? 'unknown' : m.state; r.reason = m.reason || '월 결제 가격 미확인'; }
      return r;
    }
    var t = fi(offer, 'annualUsd'), am = fi(offer, 'annualMonthlyUsd');
    if (usable(t)) {
      r.status = 'ok'; r.kind = 'annual-total'; r.total = toCents(t.value); r.monthly = { n: r.total, d: 12 };
      if (isNum(am.value)) r.shown = { cents: toCents(am.value), state: am.state, reason: am.reason };
    } else if (usable(am)) {
      r.status = 'ok'; r.kind = 'annual-equiv'; r.monthly = { n: toCents(am.value), d: 1 };
      r.totalReason = t.reason || '연 총액 표기 없음';
    } else {
      var st = (t.state === 'unavailable' || am.state === 'unavailable') ? 'unavailable'
        : (t.state === 'reference' || am.state === 'reference') ? 'reference' : 'unknown';
      r.status = st;
      r.reason = t.reason || am.reason || (st === 'unavailable' ? '연 결제 미제공' : '연 결제 가격 미확인');
      if (st === 'reference') {
        var bits = [];
        var kt;
        if (isNum(am.value)) { kt = krwText(toCents(am.value)); bits.push('월 ' + fmtCents(toCents(am.value)) + (kt ? ' (≈' + kt + ')' : '')); }
        if (isNum(t.value)) { kt = krwText(toCents(t.value)); bits.push('연 ' + fmtCents(toCents(t.value)) + (kt ? ' (≈' + kt + ')' : '')); }
        r.ref = bits.join(' · ');
      }
    }
    return r;
  }

  function evIds(obj) {
    var ids = [], ev = (obj && obj.evidence) || {};
    Object.keys(ev).forEach(function (k) { ids = ids.concat(arr(ev[k] && ev[k].sourceIds)); });
    return ids;
  }
  function setSources(row, objs, extraIds) {
    var ids = [];
    objs.forEach(function (o) { if (o) ids = ids.concat(evIds(o)); });
    if (extraIds) ids = ids.concat(extraIds);
    row.srcIds = uniq(ids).filter(function (id) { return own(SRC, id); });
    var dates = row.srcIds.map(function (id) { return SRC[id].checkedAt; })
      .filter(function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d || ''); }).sort();
    row.checkedAt = dates.length ? dates[0] : null;
  }

  function baseFor(plan, billing, tab) {
    var svc = SVC[plan.serviceId], offer = offerFor(plan.id, billing), pi = priceInfo(offer);
    var pools = offer ? (poolsByOffer[offer.id] || []).filter(function (p) { return poolInTab(p, tab); }) : [];
    var b = { svc: svc, plan: plan, offer: offer, pi: pi, pools: pools, billing: billing, alt: null,
      paid: pools.filter(function (p) { return p.basis === 'paid'; }) };
    if (billing === 'annual' && pi.status !== 'ok') {
      var mp = priceInfo(offerFor(plan.id, 'monthly'));
      if (mp.status === 'ok') b.alt = mp.monthly;
    }
    return b;
  }
  function mkRow(b, kind, suffix) {
    return { key: b.plan.id + '~' + suffix, kind: kind, svc: b.svc, plan: b.plan, offer: b.offer, pi: b.pi,
      pools: b.pools, paid: b.paid, billing: b.billing, alt: b.alt, model: '', reason: '', up: null };
  }

  /* 작업 조건과 차감 규칙 맞추기 — null이면 다른 작업(후보 아님), reasons가 있으면 후보지만 비교 제외 */
  var SEC = { second: 1, minute: 60 };
  var DIRECT = { 'hour>minute': 60, 'minute>minute': 1, 'download>job': 1 };
  function covers(l, sec) { return (l.min == null || sec >= l.min) && (l.max == null || sec <= l.max); }
  function matchRule(rule, prof) {
    var s = rule.settings || {}, reasons = [], k;
    var ex = prof.excludes || {};
    for (k in ex) {
      if (!own(ex, k) || s[k] == null || s[k] === 'any') continue;
      var vals = arr(s[k]), bad = arr(ex[k]);
      if (vals.every(function (v) { return bad.indexOf(v) >= 0; })) return null;
    }
    var cond = prof.conditions || {};
    for (k in cond) {
      if (!own(cond, k) || k === 'duration') continue;
      var want = cond[k];
      if (k === 'model') { if (rule.model !== want) return null; continue; }
      var have = s[k];
      if (have == null) { reasons.push((REASON_LABEL[k] || k) + ' 미명시'); continue; }
      if (have === 'any') continue;
      if (arr(have).indexOf(want) < 0) return null;
    }
    arr(prof.requires).forEach(function (rk) { if (s[rk] == null) reasons.push((REASON_LABEL[rk] || rk) + ' 미명시'); });
    var factor = null;
    if (rule.per === 'job') {
      if (SEC[prof.sizeUnit]) {
        var sec = prof.size * SEC[prof.sizeUnit];
        if (s.duration != null) { if (arr(s.duration).indexOf(sec) < 0) return null; }
        else if (rule.lengths) { if (!covers(rule.lengths, sec)) return null; }
        else reasons.push('길이 미명시');
      } else if (prof.sizeUnit !== 'job') return null;
      factor = 1;
    } else if (SEC[rule.per]) {
      if (!SEC[prof.sizeUnit]) return null;
      var secs = prof.size * SEC[prof.sizeUnit], units = secs / SEC[rule.per];
      if (units !== Math.floor(units)) return null;
      if (rule.lengths && !covers(rule.lengths, secs)) return null;
      if (units !== 1 && !rule.lengths) reasons.push('지원 길이 미명시');
      if (s.duration != null && arr(s.duration).indexOf(secs) < 0) return null;
      factor = units;
    } else if (rule.per === 'character') {
      if (prof.sizeUnit !== 'character') return null;
      factor = prof.size / (isNum(rule.perAmount) && rule.perAmount > 0 ? rule.perAmount : 1);
    } else if (rule.per === 'direct') {
      var f = DIRECT[s.directUnit + '>' + prof.sizeUnit];
      if (!f) return null;
      factor = f;
    }
    return { reasons: reasons, factor: factor };
  }

  function evaluate(b, rule, prof, m) {
    var row = mkRow(b, 'excl', rule.id);
    row.rule = rule; row.prof = prof; row.model = rule.model; row.match = m;
    function excl(reason, nc) { row.kind = 'excl'; row.reason = reason; row.nc = !!nc; setSources(row, [b.plan, b.offer, row.pool, rule]); return row; }
    var cost = fi(rule, 'cost'), outs = fi(rule, 'outputs');
    if (m.reasons.length) {
      var rs = m.reasons.slice();
      if (rule.mode === 'unlimited') rs.push('조건부 무제한');
      else if (rule.mode === 'variable') rs.push('차감량 가변');
      else if (rule.per !== 'direct' && !usable(cost)) rs.push(cost.state === 'reference' ? '차감량은 참고값만 공개' : '차감량 미확인');
      if (!usable(outs)) rs.push('1회 결과 수 미확인');
      return excl(rs.join(', '));
    }
    if (rule.mode === 'unlimited') return excl('조건부 무제한 — 수량·단가로 바꾸지 않음', true);
    if (rule.mode === 'variable') return excl('차감량 가변' + (cost.reason ? '(' + cost.reason + ')' : ''), true);
    if (!usable(outs) || outs.value <= 0) return excl('1회 결과 수 미확인' + (outs.reason ? '(' + outs.reason + ')' : ''));
    if (rule.per !== 'direct' && !usable(cost)) return excl((cost.state === 'reference' ? '참고값만 공개' : '차감량 미확인') + (cost.reason ? '(' + cost.reason + ')' : ''));
    var pool = null;
    for (var i = 0; i < b.paid.length; i++) if (b.paid[i].unit === rule.unit) { pool = b.paid[i]; break; }
    if (!pool) return excl(b.offer && b.pi.status !== 'unavailable' ? '이 요금제에 ‘' + rule.unit + '’ 유료 지급량 없음' : '이 결제 방식 없음');
    row.pool = pool;
    if (pool.mode === 'unlimited') return excl('지급량이 조건부 무제한', true);
    var amt = fi(pool, 'amount');
    if (!usable(amt)) return excl('기본량 미확인' + (amt.reason ? '(' + amt.reason + ')' : ''));
    row.A = amt.value; row.B = outs.value;
    if (rule.per === 'direct') {
      row.direct = clean(amt.value * m.factor);
      var qd = floorDiv(row.direct, prof.size);
      row.C = prof.size; row.jobs = qd.jobs; row.left = qd.left;
    } else {
      var C = clean(cost.value * m.factor);
      if (!(C > 0)) return excl('1회 차감 0 — 환산 불가', true);
      var q = floorDiv(amt.value, C);
      row.C = C; row.jobs = q.jobs; row.left = q.left;
    }
    row.Q = row.jobs * row.B;
    row.kind = 'ok';
    if (prof.sizeUnit === 'second') row.totalSec = row.Q * prof.size;
    unitCost(row);
    setSources(row, [b.plan, b.offer, pool, rule]);
    return row;
  }

  /* 단가: 매월 지급 = 월 비용 ÷ 월 수량, 1년 통합 = 연 청구액 ÷ 연 수량, 그 밖의 주기는 수량만 */
  function unitCost(row) {
    row.up = null; row.upNote = '';
    if (!row.Q) { row.upNote = '기본량으로 1회 불가'; return; }
    var pi = row.pi, per = row.pool.period;
    if (pi.status !== 'ok') { row.upNote = pi.status === 'unavailable' ? '이 결제 방식 없음' : pi.status === 'reference' ? '가격이 참고값뿐' : '가격 미확인'; return; }
    if (per === 'month') { row.up = { n: pi.monthly.n, d: pi.monthly.d * row.Q }; row.upBasis = 'month'; }
    else if (per === 'year') {
      if (pi.total == null) { row.upNote = '연 총액 미확인'; return; }
      row.up = { n: pi.total, d: row.Q }; row.upBasis = 'year';
    } else row.upNote = periodLabel(row.pool) + ' 한도 — 수량만 표시';
  }

  function groupExcluded(b, list, prof) {
    var row = mkRow(b, 'excl', 'excluded');
    row.items = list; row.prof = prof;
    row.model = list.length === 1 ? list[0].model : list[0].model + ' 외 ' + (list.length - 1) + '개';
    var cnt = {}, order = [];
    list.forEach(function (r) { if (!own(cnt, r.reason)) { cnt[r.reason] = 0; order.push(r.reason); } cnt[r.reason]++; });
    order.sort(function (a, c) { return cnt[c] - cnt[a]; });
    row.reason = order.map(function (x) { return x + (list.length > 1 ? ' ' + cnt[x] + '개' : ''); }).join(' · ');
    row.nc = list.every(function (r) { return r.nc; });
    var ids = [];
    list.forEach(function (r) { ids = ids.concat(r.srcIds || []); });
    setSources(row, [b.plan, b.offer].concat(b.paid), ids);
    return row;
  }
  function noRuleRow(b, prof, rules) {
    var row = mkRow(b, 'norule', 'norule');
    row.prof = prof;
    row.reason = gapFor(b.svc, prof.category, prof.sub, prof.id) || (rules.length ? '이 작업 조건에 해당하는 공식 차감 항목 없음' : '차감 규칙 미확인');
    setSources(row, [b.plan, b.offer].concat(b.paid));
    return row;
  }
  function planRow(b, kind, tab, sub) {
    var row = mkRow(b, kind, kind);
    row.rules = kind === 'plan' ? rulesForPlan(b.svc.id, b.plan.id, tab, sub) : [];
    row.ruleGap = kind === 'plan' ? gapFor(b.svc, tab, sub) : '';
    setSources(row, [b.plan, b.offer].concat(b.paid));
    return row;
  }
  function taskRows(b, prof, tab, sub) {
    var rules = rulesForPlan(b.svc.id, b.plan.id, tab, sub), ok = [], ex = [];
    rules.forEach(function (rule) {
      var m = matchRule(rule, prof);
      if (!m) return;
      var r = evaluate(b, rule, prof, m);
      (r.kind === 'ok' ? ok : ex).push(r);
    });
    var out = ok.slice();
    if (ex.length) out.push(groupExcluded(b, ex, prof));
    if (!ok.length && !ex.length) out.push(noRuleRow(b, prof, rules));
    return out;
  }
  function computeRows(tab, sub, billing, prof) {
    var rows = [];
    D.services.forEach(function (svc) {
      if (!inScope(svc, tab, sub)) return;
      (plansBySvc[svc.id] || []).forEach(function (plan) {
        if (plan.kind !== 'paid') return;
        var b = baseFor(plan, billing, tab);
        if (tab === 'chat') rows.push(planRow(b, 'chat', tab, sub));
        else if (!prof) rows.push(planRow(b, 'plan', tab, sub));
        else rows.push.apply(rows, taskRows(b, prof, tab, sub));
      });
    });
    return rows;
  }

  /* 무료·체험 */
  var FREE_RANK = { always: 0, once: 1, trial: 2, zero: 3 };
  var FREE_LABEL = { always: '상시 무료', once: '일회성', trial: '체험', zero: '확인된 0' };
  function freeClass(pools) {
    var live = pools.filter(function (p) { var a = fi(p, 'amount'); return !(usable(a) && a.value === 0); });
    if (!live.length) return 'zero';
    return live.every(function (p) { return p.period === 'once'; }) ? 'once' : 'always';
  }
  function freeRows(tab, sub, q) {
    var out = [];
    D.services.forEach(function (svc) {
      if (!inScope(svc, tab, sub)) return;
      (plansBySvc[svc.id] || []).forEach(function (plan) {
        if (plan.kind === 'paid') return;
        var offer = offerFor(plan.id, 'free');
        if (!offer) return;
        var pools = (poolsByOffer[offer.id] || []).filter(function (p) { return poolInTab(p, tab); });
        if (!pools.length) return;
        if (q && norm(svcHay(svc) + ' ' + plan.name).indexOf(q) < 0) return;
        var row = { key: plan.id, svc: svc, plan: plan, offer: offer, pools: pools, cls: plan.kind === 'trial' ? 'trial' : freeClass(pools) };
        setSources(row, [plan, offer].concat(pools));
        out.push(row);
      });
    });
    out.sort(function (a, b) {
      return FREE_RANK[a.cls] - FREE_RANK[b.cls] || cmpStr(a.svc.name, b.svc.name) || (a.plan.order || 0) - (b.plan.order || 0);
    });
    return out;
  }

  /* ───────────────────────── ③ 필터 · ④ 정렬 ───────────────────────── */
  /* 월 예산: 화면에 보이는 원화 환산 월 비용(연 결제는 월 환산액)이 예산 이하인 유료 요금제만 남깁니다(경계값 포함).
   * 가격을 모르는 요금제(미확인·참고값·이 결제 방식 없음)는 예산을 고르면 숨기고 건수만 알립니다. 환율이 없으면 쓰지 않습니다. */
  var BUDGET_PRESETS = [10000, 30000, 50000, 100000];
  var BUDGET_MAX = 100000000;
  function budgetOk(n) { return isNum(n) && n === Math.floor(n) && n >= 1 && n <= BUDGET_MAX; }
  function budgetOf(st) { return FX_OK && budgetOk(st.budget) ? st.budget : 0; }
  function budgetLabel(n) {
    if (n >= 1e8 && n % 1e8 === 0) return group3(n / 1e8) + '억 원';
    if (n >= 1e4 && n % 1e4 === 0) return group3(n / 1e4) + '만 원';
    return group3(n) + '원';
  }
  function rowKrw(r) { return r.pi.status === 'ok' ? krwShown(r.pi.monthly.n / r.pi.monthly.d) : null; }
  function budgetVerdict(r, B) {
    if (r.pi.status === 'ok') return rowKrw(r) <= B ? 'in' : 'over';
    return r.pi.status === 'unavailable' ? 'nobill' : 'unk';
  }
  function applyBudget(rows, B) {
    if (!B) return { rows: rows, B: 0 };
    var out = { rows: [], B: B, over: 0, unk: [], nobill: 0 };
    rows.forEach(function (r) {
      var v = budgetVerdict(r, B);
      if (v === 'in') out.rows.push(r);
      else if (v === 'over') out.over++;
      else if (v === 'unk') out.unk.push(r);
      else out.nobill++;
    });
    out.hidden = out.over + out.unk.length + out.nobill;
    return out;
  }
  function svcHay(svc) { return [svc.name].concat(svc.aliases).join(' '); }
  function rowHay(r) {
    if (r._hay != null) return r._hay;
    var parts = [svcHay(r.svc), r.plan.name, r.model || ''];
    // 접힌 줄에서 숨긴 부가 설정(해상도·키프레임 등)으로도 찾을 수 있게 검색어 대상에 넣는다
    if (r.rule) parts.push(settingsText(r.rule.settings));
    (r.items || []).forEach(function (x) { parts.push(x.model, settingsText(x.rule.settings)); });
    (r.rules || []).forEach(function (x) { parts.push(x.model); });
    r._hay = norm(parts.join(' '));
    return r._hay;
  }
  var SORTS = {
    'cost-asc': ['cost', 1], 'cost-desc': ['cost', -1], 'name-asc': ['name', 1], 'name-desc': ['name', -1],
    'date-desc': ['date', -1], 'date-asc': ['date', 1], 'unit-asc': ['unit', 1], 'unit-desc': ['unit', -1],
    'qty-desc': ['qty', -1], 'qty-asc': ['qty', 1], 'pop': ['pop', 1]
  };
  var DEFAULT_DIR = { name: 1, cost: 1, unit: 1, qty: -1, date: -1 };
  function sortLabel(key, prof) {
    var u = prof ? unitHead(prof) : '단가';
    return {
      'cost-asc': '월 비용 낮은 순', 'cost-desc': '월 비용 높은 순', 'name-asc': '서비스 이름순', 'name-desc': '서비스 이름 역순',
      'date-desc': '확인일 최근 순', 'date-asc': '확인일 오래된 순', 'unit-asc': u + ' 낮은 순', 'unit-desc': u + ' 높은 순',
      'qty-desc': '완성 수량 많은 순', 'qty-asc': '완성 수량 적은 순', 'pop': '서비스 인기순'
    }[key] || key;
  }
  var KIND_RANK = { chat: 0, plan: 0, ok: 0, excl: 1, norule: 2 };
  function tieBreak(a, b) {
    return cmpStr(a.svc.name, b.svc.name) || ((a.plan.order || 0) - (b.plan.order || 0)) || cmpStr(a.plan.name, b.plan.name) ||
      (KIND_RANK[a.kind] - KIND_RANK[b.kind]) || cmpStr(a.model, b.model) || cmpStr(a.key, b.key);
  }
  function complete(r, task) { return task ? !!r.up : r.pi.status === 'ok'; }
  function sortKey(r, field) {
    if (field === 'cost') return r.pi.status === 'ok' ? r.pi.monthly : null;
    if (field === 'unit') return r.up || null;
    if (field === 'qty') return (r.kind === 'ok' && isNum(r.Q)) ? { n: r.Q, d: 1 } : null;
    return null;
  }
  /* 가격·단가가 빠진 행은 정렬 방향과 관계없이 뒤로 보냅니다. 동점은 서비스·요금제·모델 순. */
  function sortRows(rows, sort, task) {
    var def = SORTS[sort] || SORTS['cost-asc'], field = def[0], dir = def[1];
    rows.sort(function (a, b) {
      // 서비스 인기순: data/popularity.js 순위(없는 서비스는 뒤) → 같은 서비스 안에서는 월 비용 낮은 순, 가격 미확인은 그 서비스 안에서 뒤
      if (field === 'pop') {
        var pa = popRank(a.svc.id), pb2 = popRank(b.svc.id);
        if (pa !== pb2) return pa - pb2;
        if (a.svc.id !== b.svc.id) return cmpStr(a.svc.name, b.svc.name);
        var ma = a.pi.status === 'ok' ? a.pi.monthly : null, mb = b.pi.status === 'ok' ? b.pi.monthly : null;
        if (!ma !== !mb) return ma ? -1 : 1;
        return (ma && mb ? cmpFrac(ma, mb) : 0) || tieBreak(a, b);
      }
      if (field === 'name') return dir * cmpStr(a.svc.name, b.svc.name) || tieBreak(a, b);
      if (field === 'date') {
        if (!a.checkedAt || !b.checkedAt) return (!a.checkedAt && !b.checkedAt) ? tieBreak(a, b) : (a.checkedAt ? -1 : 1);
        var cd = a.checkedAt < b.checkedAt ? -1 : (a.checkedAt > b.checkedAt ? 1 : 0);
        return dir * cd || (KIND_RANK[a.kind] - KIND_RANK[b.kind]) || tieBreak(a, b);
      }
      var ca = complete(a, task), cb = complete(b, task);
      if (ca !== cb) return ca ? -1 : 1;
      var ka = sortKey(a, field), kb = sortKey(b, field);
      if (ka == null || kb == null) {
        if (ka == null && kb == null) return (KIND_RANK[a.kind] - KIND_RANK[b.kind]) || tieBreak(a, b);
        return ka == null ? 1 : -1;
      }
      return dir * cmpFrac(ka, kb) || tieBreak(a, b);
    });
  }

  function makeCards(m) {
    var c = {};
    if (m.tab === 'chat') c.unit = { mode: 'chat' };
    else if (!m.prof) c.unit = { mode: 'pick' };
    else {
      var priced = m.rows.filter(function (r) { return r.up; }), min = null;
      priced.forEach(function (r) { if (!min || cmpFrac(r.up, min) < 0) min = r.up; });
      var best = min ? priced.filter(function (r) { return cmpFrac(r.up, min) === 0; }) : [];
      best.sort(tieBreak);
      c.unit = { mode: 'task', n: uniq(priced.map(function (r) { return r.svc.id; })).length, min: min, best: best };
    }
    var seen = {}, plans = [];
    m.rows.forEach(function (r) {
      if (r.pi.status !== 'ok' || (m.prof && !r.up) || own(seen, r.plan.id)) return;
      seen[r.plan.id] = 1; plans.push(r);
    });
    var minC = null;
    plans.forEach(function (r) { if (!minC || cmpFrac(r.pi.monthly, minC) < 0) minC = r.pi.monthly; });
    var bestC = minC ? plans.filter(function (r) { return cmpFrac(r.pi.monthly, minC) === 0; }) : [];
    bestC.sort(tieBreak);
    c.cost = { min: minC, best: bestC, plans: plans.length, svcs: uniq(plans.map(function (r) { return r.svc.id; })).length };
    function svcsOf(cls) { return uniq(m.free.filter(function (f) { return f.cls === cls; }).map(function (f) { return f.svc.name; })); }
    c.free = { always: svcsOf('always'), once: svcsOf('once'), trial: svcsOf('trial') };
    return c;
  }

  function exclusions(m) {
    var groups = [], idx = {};
    m.rows.forEach(function (r) {
      var reason, what = '';
      if (m.prof) {
        if (r.up) return;
        if (r.kind === 'ok') reason = r.upNote + (r.upNote !== '기본량으로 1회 불가' && r.pi.reason ? ' — ' + r.pi.reason : '');
        else { reason = r.reason; what = r.model; }
      } else {
        if (r.pi.status === 'ok') return;
        reason = (r.pi.status === 'unavailable' ? (r.billing === 'annual' ? '연 결제 미제공' : '제공 안 함') : r.pi.status === 'reference' ? '가격이 참고값뿐' : '가격 미확인') + ' — ' + r.pi.reason;
      }
      var key = r.svc.id + '|' + what + '|' + reason;
      if (!own(idx, key)) { idx[key] = groups.length; groups.push({ svc: r.svc, what: what, reason: reason, plans: [] }); }
      groups[idx[key]].plans.push(r.plan.name);
    });
    return groups;
  }

  function taskOptions(st) {
    var tab = st.tab, sub = tab === 'audio' ? st.sub : null;
    return PROFILES.filter(function (p) { return p.category === tab && (tab !== 'audio' || p.sub === sub); }).map(function (p) {
      var rows = applyBudget(computeRows(tab, sub, st.billing, p), budgetOf(st)).rows;
      var n = uniq(rows.filter(function (r) { return r.up; }).map(function (r) { return r.svc.id; })).length, why = '';
      if (!n) {
        var cnt = {};
        rows.forEach(function (r) {
          var list = r.items ? r.items.map(function (x) { return x.reason; }) : [r.kind === 'ok' ? r.upNote : r.reason];
          var parts = [];
          list.forEach(function (x) { String(x || '').split(', ').forEach(function (y) { y = y.replace(/\(.*$/, '').trim(); if (y) parts.push(y); }); });
          uniq(parts).forEach(function (y) { cnt[y] = (cnt[y] || 0) + 1; });
        });
        why = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a] || cmpStr(a, b); }).slice(0, 2).join(' · ') || '해당 데이터 없음';
      }
      return { p: p, n: n, why: why };
    });
  }

  function otherTabs(q, st) {
    var out = [];
    TABS.forEach(function (t) {
      (t === 'audio' ? ['tts', 'music'] : [null]).forEach(function (s) {
        if (t === st.tab && (t !== 'audio' || s === st.sub)) return;
        var n = 0;
        D.services.forEach(function (svc) {
          if (!inScope(svc, t, s)) return;
          var hit = norm(svcHay(svc)).indexOf(q) >= 0 ||
            (plansBySvc[svc.id] || []).some(function (p) { return norm(p.name).indexOf(q) >= 0; }) ||
            (rulesBySvc[svc.id] || []).some(function (r) { return ruleInScope(r, t, s) && norm(r.model).indexOf(q) >= 0; });
          if (hit) n++;
        });
        if (n) out.push({ tab: t, sub: s, n: n });
      });
    });
    return out;
  }

  function build(st) {
    var tab = st.tab, sub = tab === 'audio' ? st.sub : null, prof = hasTask(st) ? PROF[st.task] : null;
    var all = computeRows(tab, sub, st.billing, prof), q = norm(st.q);
    // 검색 → 월 예산 순으로 거른다. 요약 카드·최저 표시·건수·제외 사유는 모두 예산 안의 행(rows)으로 계산
    var hit = q ? all.filter(function (r) { return rowHay(r).indexOf(q) >= 0; }) : all;
    var bud = applyBudget(hit, budgetOf(st)), rows = bud.rows;
    var shown = st.only ? rows.filter(function (r) { return complete(r, !!prof); }) : rows.slice();
    sortRows(shown, st.sort, !!prof);
    var m = { tab: tab, sub: sub, prof: prof, billing: st.billing, all: all, hit: hit, bud: bud, rows: rows, shown: shown, q: q, free: freeRows(tab, sub, q) };
    m.cards = makeCards(m);
    m.excl = exclusions(m);
    m.other = (q && !hit.length) ? otherTabs(q, st) : [];
    m.byKey = {};
    rows.forEach(function (r) { m.byKey[r.key] = r; });
    m.diff = diffLabels(all);
    // 예산 안에 아무것도 없을 때 알려 줄, 이 조건(검색 포함)에서 가장 싼 월 비용
    m.cheapest = null;
    hit.forEach(function (r) { if (r.pi.status === 'ok' && (!m.cheapest || cmpFrac(r.pi.monthly, m.cheapest.pi.monthly) < 0)) m.cheapest = r; });
    return m;
  }
  /* 접힌 줄에는 부가 설정(작업·종류·해상도 등)을 보이지 않는다. 다만 같은 요금제·같은 모델 이름의 줄이 여럿이면
   * 서로 다른 설정만 짧게 남겨 구분한다(예: 키프레임 사용 / 미사용). 전체 설정은 펼친 상세에 있다. */
  function diffLabels(rows) {
    var groups = {}, out = {};
    rows.forEach(function (r) { if (r.kind === 'ok') push(groups, r.plan.id + '|' + r.model, r); });
    Object.keys(groups).forEach(function (g) {
      var list = groups[g];
      if (list.length < 2) return;
      var keys = SETTING_ORDER.filter(function (k) {
        var seen = {};
        list.forEach(function (r) { seen[JSON.stringify(r.rule.settings[k] == null ? null : r.rule.settings[k])] = 1; });
        return Object.keys(seen).length > 1;
      });
      list.forEach(function (r) {
        var s = r.rule.settings, bits = keys.map(function (k) { return KEY_LABEL[k] + ' ' + (s[k] == null ? '미명시' : valText(k, s[k])); });
        out[r.key] = bits.length ? bits.join(' · ') : (r.rule.notes || r.rule.id);
      });
    });
    return out;
  }

  /* ───────────────────────── 상태(주소 #) ───────────────────────── */
  /* 작업 조건: task = 작업 ID, ALL_TASK = ‘전체 조건(모델별 수량)’, '' = 아직 안 고름(→ 탭의 기본 작업).
   * 기본 작업은 주소에 적지 않고, 전체 조건은 task=all 로 적습니다. 예전 링크의 task=작업ID 는 그대로 읽습니다. */
  var ALL_TASK = 'all';
  var DEFAULT_TASK = { image: 'img-t2i-1k', video: 'vid-720-5', tts: 'tts-gen-1000', music: 'music-gen-1min' };
  function taskFits(id, tab, sub) {
    var p = id ? PROF[id] : null;
    return !!(p && !p._orphan && tab !== 'chat' && p.category === tab && (tab !== 'audio' || p.sub === sub));
  }
  function defaultTask(tab, sub) {
    if (tab === 'chat') return '';
    var id = DEFAULT_TASK[tab === 'audio' ? sub : tab];
    return taskFits(id, tab, sub) ? id : ALL_TASK;
  }
  function hasTask(st) { return !!st.task && st.task !== ALL_TASK; }
  function defaultSort(st) { return hasTask(st) ? 'unit-asc' : 'cost-asc'; }
  function defaults() {
    return { tab: 'chat', sub: 'tts', billing: 'monthly', task: '', sort: 'cost-asc', q: '', budget: 0, only: false, open: [], free: false, excl: false, basis: false };
  }
  // 주소의 월 예산: 1 ~ 1억 사이의 정수(원)만 읽고, 그 밖의 값은 무시(= 전체)
  function parseBudget(v) { return /^\d{1,9}$/.test(v) && budgetOk(+v) ? +v : 0; }
  function parseHash() {
    var st = defaults(), h = (location.hash || '').replace(/^#/, '');
    st.sort = ''; // 주소에 정렬이 없으면 작업 유무에 맞는 기본 정렬(sanitize)을 쓴다 — hashString이 기본 정렬을 생략하므로
    h.split('&').forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('='), k = i < 0 ? kv : kv.slice(0, i), v = i < 0 ? '' : kv.slice(i + 1);
      try { v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) { v = ''; }
      if (k === 'tab') st.tab = v;
      else if (k === 'sub') st.sub = v;
      else if (k === 'bill') st.billing = v;
      else if (k === 'task') st.task = v;
      else if (k === 'sort') st.sort = v;
      else if (k === 'q') st.q = v;
      else if (k === 'budget') st.budget = parseBudget(v);
      else if (k === 'only') st.only = v === '1';
      else if (k === 'free') st.free = v === '1';
      else if (k === 'excl') st.excl = v === '1';
      else if (k === 'basis') st.basis = v === '1';
      else if (k === 'open') st.open = v ? v.split(',') : [];
    });
    return st;
  }
  function sanitize(st) {
    if (TABS.indexOf(st.tab) < 0) st.tab = 'chat';
    if (st.sub !== 'tts' && st.sub !== 'music') st.sub = 'tts';
    if (!BILL_LABEL[st.billing]) st.billing = 'monthly';
    if (st.tab === 'chat') st.task = '';
    else if (st.task !== ALL_TASK && !taskFits(st.task, st.tab, st.sub)) st.task = defaultTask(st.tab, st.sub);
    if (!SORTS[st.sort] || (!hasTask(st) && /^(unit|qty)/.test(st.sort))) st.sort = defaultSort(st);
    if (typeof st.q !== 'string') st.q = '';
    if (st.q.length > 100) st.q = st.q.slice(0, 100);
    if (!budgetOk(st.budget)) st.budget = 0;
    st.open = uniq(arr(st.open).filter(function (x) { return typeof x === 'string' && x; })).slice(0, 30);
  }
  function hashString(st) {
    var parts = [];
    if (st.tab !== 'chat') parts.push('tab=' + st.tab);
    if (st.tab === 'audio' && st.sub !== 'tts') parts.push('sub=' + st.sub);
    if (st.billing !== 'monthly') parts.push('bill=' + st.billing);
    if (st.task && st.task !== defaultTask(st.tab, st.sub)) parts.push('task=' + encodeURIComponent(st.task));
    if (st.sort !== defaultSort(st)) parts.push('sort=' + st.sort);
    if (st.q) parts.push('q=' + encodeURIComponent(st.q));
    if (st.budget) parts.push('budget=' + st.budget);
    if (st.only) parts.push('only=1');
    if (st.open.length) parts.push('open=' + st.open.map(encodeURIComponent).join(','));
    if (st.free) parts.push('free=1');
    if (st.excl) parts.push('excl=1');
    if (st.basis) parts.push('basis=1');
    return parts.join('&');
  }
  // 주소(#) 동기화는 잠깐 모았다가 한 번에 쓴다 — 빠른 입력이나 연속 펼치기로 브라우저의 주소 변경 횟수 제한에 걸리지 않게
  function curHash() { return (location.hash || '').replace(/^#/, ''); }
  var lastHash = curHash(), hashTimer = 0;
  function writeHash() {
    if (hashTimer) clearTimeout(hashTimer);
    hashTimer = setTimeout(flushHash, 150);
  }
  function flushHash() {
    hashTimer = 0;
    // 그사이 주소가 밖에서 바뀌었으면(직접 입력 등) 덮어쓰지 않고 hashchange 처리에 맡긴다
    if (curHash() !== lastHash) return;
    var h = hashString(state);
    if (h === lastHash) return;
    try { history.replaceState(null, '', location.href.split('#')[0] + (h ? '#' + h : '')); } catch (e) { /* 주소 동기화만 건너뜀 */ }
    lastHash = curHash(); // 브라우저가 실제로 기록한 값 기준
  }

  /* ───────────────────────── ⑤ 화면 ───────────────────────── */
  var el = {};
  ['basisBtn', 'basisPanel', 'basisData', 'tabs', 'panel', 'billing', 'subBar', 'q', 'task', 'sort', 'reset', 'condLine', 'cards', 'noteText',
    'exclBtn', 'exclPanel', 'results', 'resultCount', 'onlyCmp', 'tableWrap', 'thead', 'tbody', 'empty', 'free', 'freeCount', 'freeBtn',
    'freeBody', 'meta', 'live', 'promos', 'fxBadge', 'budget', 'budgetCustom', 'budgetInput', 'budgetMsg', 'budgetNote'].forEach(function (id) { el[id] = document.getElementById(id); });

  var state = parseHash(), model = null, lastTaskHtml = '', lastSortHtml = '';
  // 월 예산 ‘직접 입력’ 칸: 입력 중인 글자와 안내는 화면에만 두고, 올바른 금액만 state.budget(주소)에 넣는다
  var budgetCustom = false, budgetErr = '';
  function syncBudgetMode() { budgetCustom = !!state.budget && BUDGET_PRESETS.indexOf(state.budget) < 0; budgetErr = ''; }
  syncBudgetMode();

  function linkHtml(url, text) {
    return '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(text) + '&nbsp;↗<span class="sr-only">(새 창)</span></a>';
  }
  function sourcesHtml(ids, svc) {
    var h = '<ul class="srcs">';
    ids.forEach(function (id) {
      var s = SRC[id];
      h += '<li>' + linkHtml(s.url, s.title || s.url) + ' <span class="sub">' + esc(s.section || '') + ' · 확인일 ' + esc(s.checkedAt || '없음') + '</span></li>';
    });
    if (svc && svc.pricingUrl) h += '<li>' + linkHtml(svc.pricingUrl, svc.name + ' 공식 요금표') + '</li>';
    return h + '</ul>';
  }
  function poolAmount(p) {
    var a = fi(p, 'amount'), per = PERIOD_SLASH[p.period];
    var tail = p.period === 'once' ? ' · 1회' : (per ? ' / ' + per : '');
    if (p.mode === 'unlimited') return esc(p.unit) + ' ' + tag('nc', '조건부 무제한');
    if (usable(a)) return '<span class="v">' + fmtNum(a.value) + ' ' + esc(p.unit) + tail + '</span>' + (a.value === 0 ? ' ' + tag('official', '확인된 0') : '');
    if (a.state === 'reference' && isNum(a.value)) return '<span class="v">' + fmtNum(a.value) + ' ' + esc(p.unit) + tail + '</span> ' + tag('ref');
    return esc(p.notes || p.unit) + ' ' + tag('unknown', '수치 미공개');
  }
  function poolDesc(p) {
    var a = fi(p, 'amount'), s;
    if (p.mode === 'unlimited') s = esc(p.unit) + ' ' + tag('nc', '조건부 무제한');
    else if (usable(a)) s = fmtNum(a.value) + ' ' + esc(p.unit) + ' ' + tag('official');
    else if (a.state === 'reference' && isNum(a.value)) s = fmtNum(a.value) + ' ' + esc(p.unit) + ' ' + tag('ref') + (a.reason ? ' ' + esc(a.reason) : '');
    else s = esc(p.unit) + ' ' + tag('unknown') + (a.reason ? ' ' + esc(a.reason) : '');
    s += ' · ' + esc(periodLabel(p));
    if (p.scope) s += ' · 사용처: ' + esc(p.scope);
    var ro = fi(p, 'rollover');
    if (p.rollover) s += ' · ' + esc(p.rollover);
    else if (own(p.evidence, 'rollover') && ro.state === 'unknown') s += ' · 이월 ' + tag('unknown');
    if (p.notes) s += '<span class="sub">' + esc(p.notes) + '</span>';
    return s;
  }
  function poolBlock(p) { return '<div>' + poolDesc(p) + '</div>'; }
  function costText(rule) {
    var c = fi(rule, 'cost'), o = fi(rule, 'outputs'), s = rule.settings || {};
    if (rule.per === 'direct') return '직접 공시(지급량이 ' + (s.directUnit === 'hour' ? '생성 시간' : '횟수') + ')';
    if (rule.mode === 'unlimited') return tag('nc', '조건부 무제한');
    if (!usable(c)) return stateTag(c.state) + ' ' + esc(c.reason || '');
    var v = fmtNum(c.value) + ' ' + esc(rule.unit), t;
    if (rule.per === 'job') t = v + ' / 1회' + (usable(o) && o.value > 1 ? '(' + fmtNum(o.value) + unitWord(rule) + ')' : '') + (s.duration != null ? ' · ' + valText('duration', s.duration) : '');
    else if (rule.per === 'second') t = '초당 ' + v;
    else if (rule.per === 'minute') t = '분당 ' + v;
    else t = fmtNum(rule.perAmount || 1) + '자당 ' + v;
    t += ' ' + (rule.costFormula ? tag('calc') + ' (' + esc(rule.costFormula) + ')' : tag('official'));
    if (!usable(o)) t += ' · 1회 결과 수 ' + tag('unknown');
    if (rule.lengths) t += '<span class="sub">지원 길이 ' + (rule.lengths.min != null ? rule.lengths.min + '초' : '') + '~' + (rule.lengths.max != null ? rule.lengths.max + '초' : '') + '</span>';
    return t;
  }
  function nativeQty(rule, r) {
    if (rule.mode === 'unlimited') return tag('nc', '조건부 무제한');
    var c = fi(rule, 'cost');
    if (rule.mode === 'variable') return tag('nc', '가변') + (c.reason ? '<span class="sub">' + esc(c.reason) + '</span>' : '');
    var pool = null;
    r.paid.forEach(function (p) { if (!pool && p.unit === rule.unit) pool = p; });
    if (!pool) return '<span class="sub">이 요금제에 해당 지급량 없음</span>';
    if (pool.mode === 'unlimited') return tag('nc', '조건부 무제한');
    var a = fi(pool, 'amount');
    if (!usable(a)) return tag('unknown', '기본량 미확인');
    var per = PERIOD_SLASH[pool.period] ? ' / ' + PERIOD_SLASH[pool.period] : '';
    var s = rule.settings || {};
    if (rule.per === 'direct') {
      if (s.directUnit === 'hour') return fmtNum(a.value * 60) + '분' + per + ' ' + tag('calc');
      return fmtNum(a.value) + '회' + per + ' ' + tag('official');
    }
    if (!usable(c)) return stateTag(c.state);
    var o = fi(rule, 'outputs'), q = floorDiv(a.value, c.value);
    if (rule.per === 'job') {
      if (!usable(o)) return fmtNum(q.jobs) + '회' + per + '<span class="sub">1회 결과 수 미확인</span>';
      return fmtNum(q.jobs * o.value) + unitWord(rule) + per + (s.duration != null ? '<span class="sub">각 ' + valText('duration', s.duration) + '</span>' : '') + ' ' + tag('calc');
    }
    if (rule.per === 'second') return fmtNum(q.jobs) + '초 분량' + per + ' ' + tag('calc') + '<span class="sub">1편 길이 제한은 별도</span>';
    if (rule.per === 'minute') return fmtNum(q.jobs) + '분 분량' + per + ' ' + tag('calc');
    return fmtNum(q.jobs * (rule.perAmount || 1)) + '자' + per + ' ' + tag('calc');
  }

  function priceDetail(r) {
    var pi = r.pi, o = r.offer, out = [];
    if (pi.status === 'ok') {
      if (pi.kind === 'monthly') out.push('월 결제 ' + moneyK(pi.monthly) + ' ' + tag('official'));
      else if (pi.kind === 'annual-total') {
        out.push('연 청구액 ' + centsK(pi.total) + ' ' + tag('official') + ' ÷ 12 = 월 환산 ' + moneyK(pi.monthly) + ' ' + tag('calc'));
        if (pi.shown) out.push('요금표의 월 표시 ' + centsK(pi.shown.cents) + ' ' + (pi.shown.state === 'verified' ? tag('official') : tag('ref')) + (pi.shown.reason ? ' ' + esc(pi.shown.reason) : ''));
      } else out.push('연 결제 시 월 ' + moneyK(pi.monthly) + ' ' + tag('official') + ' · 연 총액 ' + tag('unknown') + ' ' + esc(pi.totalReason));
    } else {
      out.push(stateTag(pi.status) + ' ' + esc(pi.reason));
      if (pi.ref) out.push('참고 표기: ' + esc(pi.ref) + ' ' + tag('ref') + ' (순위에 쓰지 않음)');
      if (r.alt) out.push('월 결제 ' + moneyK(r.alt) + ' ' + tag('official') + ' — 연 결제 가격으로 대신 쓰지 않음');
    }
    if (pi.original) out.push('원문 가격 ' + esc(pi.original.text) + ' ' + tag('ref', '원문') + ' — 환율 환산 안 함');
    if (o && o.tax) out.push('세금: ' + esc(o.tax));
    if (o && o.notes) out.push(esc(o.notes));
    return out.join('<br>');
  }
  function notCountedPools(r, used) {
    var list = r.pools.filter(function (p) { return p !== used && (p.basis !== 'paid' || p.mode === 'unlimited'); });
    if (!list.length) return '';
    return '<ul class="srcs">' + list.map(function (p) {
      var why = p.basis === 'free' ? '무료분' : p.basis === 'bonus' ? '별도 혜택' : '조건부 무제한';
      return '<li>' + tag('na', why + ' — 더하지 않음') + ' ' + poolDesc(p) + '</li>';
    }).join('') + '</ul>';
  }
  function dl(pairs) {
    return '<dl class="kv">' + pairs.filter(function (p) { return p && p[1]; }).map(function (p) {
      return '<dt>' + esc(p[0]) + '</dt><dd>' + p[1] + '</dd>';
    }).join('') + '</dl>';
  }
  function qtyText(r) {
    if (r.prof.sizeUnit === 'character') return fmtNum(r.prof.size) + '자 × ' + fmtNum(r.Q) + '회';
    return fmtNum(r.Q) + r.prof.unit + (r.totalSec != null ? '·' + fmtNum(r.totalSec) + '초' : '');
  }

  function detailOk(r) {
    var p = r.prof, rule = r.rule, pool = r.pool, s = rule.settings || {}, calc = [];
    var perWord = PERIOD_WORD[pool.period] || '';
    if (rule.per === 'direct') {
      calc.push('공시 지급량 ' + fmtNum(r.A) + ' ' + esc(pool.unit) + ' (' + esc(perWord) + ')' + (s.directUnit === 'hour' ? ' × 60 = ' + fmtNum(r.direct) + '분 (1시간 = 60분)' : '') + ' ' + tag('calc'));
      calc.push(fmtNum(r.direct) + ' ÷ ' + fmtNum(p.size) + ' = ' + fmtNum(r.Q) + p.unit + ' (' + esc(perWord) + ')' + (r.left ? ', 남는 ' + fmtNum(r.left) : ''));
    } else {
      var ct;
      if (rule.per === 'job') ct = '1회 차감 = ' + fmtNum(r.C) + (rule.costFormula ? ' (= ' + esc(rule.costFormula) + ', 공식 수치 합산)' : ' (작업당 요금 그대로)');
      else if (rule.per === 'character') ct = '1회 차감 = ' + fmtNum(rule.perAmount || 1) + '자당 ' + fmtNum(rule.cost) + ' × (' + fmtNum(p.size) + ' ÷ ' + fmtNum(rule.perAmount || 1) + ') = ' + fmtNum(r.C);
      else ct = '1회 차감 = ' + (rule.per === 'second' ? '초당 ' : '분당 ') + fmtNum(rule.cost) + ' × ' + fmtNum(r.match.factor) + (rule.per === 'second' ? '초' : '분') + ' = ' + fmtNum(r.C) + (rule.lengths ? ' (지원 길이 안)' : '');
      calc.push(ct + ' ' + tag('calc'));
      calc.push(fmtNum(r.A) + ' ÷ ' + fmtNum(r.C) + ' = ' + fmtNum(r.jobs) + '회 (소수점 아래 버림' + ((decimals(r.C) || decimals(r.A)) ? ', 소수 크레딧은 정수로 바꿔 나눔' : '') + ')');
      calc.push(fmtNum(r.jobs) + '회 × 1회 ' + fmtNum(r.B) + unitWord(rule) + ' = ' + qtyText(r) + ' (' + esc(perWord) + ') ' + tag('calc'));
      calc.push('남는 ' + esc(rule.unit) + ' ' + fmtNum(r.left) + (pool.rollover ? ' — ' + esc(pool.rollover) : ''));
    }
    if (r.totalSec != null) calc.push('총 길이 ' + fmtNum(r.Q) + '편 × ' + fmtNum(p.size) + '초 = ' + fmtNum(r.totalSec) + '초');
    if (r.billing === 'annual' && pool.period === 'month') calc.push('연 결제도 매월 같은 양을 지급 — 매월 같은 조건이면 12개월에 ' + fmtNum(r.Q * 12) + p.unit + ' (월별 잔액·이월분은 더하지 않음)');
    var up;
    if (r.up) {
      var qd = fmtNum(r.Q) + (p.sizeUnit === 'character' ? '회' : p.unit);
      if (r.upBasis === 'year') up = '연 청구액 ' + fmtCents(r.pi.total) + ' ÷ 연 ' + qd + ' = ' + unitK(r.up) + ' ' + tag('calc') + '<span class="sub">1년 통합 한도라 월 수량으로 나누지 않음</span>';
      else up = (r.pi.kind === 'monthly' ? '월 비용 ' : r.pi.kind === 'annual-total' ? '월 환산 ' : '연 결제 시 월 ') + fmtMoney(r.pi.monthly) + ' ÷ 월 ' + qd + ' = ' + unitK(r.up) + ' ' + tag('calc') +
        (r.pi.kind === 'annual-total' ? '<span class="sub">= 연 청구액 ' + fmtCents(r.pi.total) + ' ÷ 12 ÷ ' + fmtNum(r.Q) + ' (반올림 전 값으로 비교)</span>' : '');
    } else up = esc(r.upNote) + (r.pi.reason ? ' — ' + esc(r.pi.reason) : '');
    return dl([
      ['작업 조건', esc(p.label) + (p.notes ? '<span class="sub">' + esc(p.notes) + '</span>' : '')],
      ['이 항목', '<b>' + esc(rule.model) + '</b> · ' + esc(settingsText(s)) + (rule.notes ? '<span class="sub">' + esc(rule.notes) + '</span>' : '')],
      ['원래 단위', '<div>기본량 ' + poolDesc(pool) + '</div><div>차감 ' + costText(rule) + '</div>'],
      ['계산', calc.join('<br>')],
      [unitHead(p), up],
      ['가격', priceDetail(r)],
      ['기본량에 넣지 않은 것', notCountedPools(r, pool)],
      ['출처', sourcesHtml(r.srcIds, r.svc)]
    ]);
  }
  function itemsTable(items) {
    var h = '<div class="mt-wrap"><table class="mt"><caption class="sr-only">비교에서 제외된 항목</caption><thead><tr><th scope="col">모델</th><th scope="col">이 항목 조건</th><th scope="col">차감</th><th scope="col">제외 이유</th></tr></thead><tbody>';
    items.forEach(function (x) {
      h += '<tr><td>' + esc(x.model) + '</td><td>' + esc(settingsText(x.rule.settings)) + '</td><td>' + costText(x.rule) + '</td><td>' + (x.nc ? tag('nc') + ' ' : '') + esc(x.reason) + '</td></tr>';
    });
    return h + '</tbody></table></div>';
  }
  function detailExcl(r) {
    return dl([
      ['작업 조건', esc(r.prof.label) + (r.prof.notes ? '<span class="sub">' + esc(r.prof.notes) + '</span>' : '')],
      ['제외된 항목', itemsTable(r.items)],
      ['가격', priceDetail(r)],
      ['기본량', r.paid.length ? r.paid.map(poolBlock).join('') : '<span class="sub">이 결제 방식의 지급량 정보 없음</span>'],
      ['출처', sourcesHtml(r.srcIds, r.svc)]
    ]);
  }
  function detailNoRule(r) {
    return dl([
      ['작업 조건', esc(r.prof.label)],
      ['비교하지 못한 이유', esc(r.reason) + '<span class="sub">‘전체 조건’에서 이 요금제의 모델별 수량을 볼 수 있습니다.</span>'],
      ['가격', priceDetail(r)],
      ['기본량', r.paid.length ? r.paid.map(poolBlock).join('') : '<span class="sub">이 결제 방식의 지급량 정보 없음</span>'],
      ['출처', sourcesHtml(r.srcIds, r.svc)]
    ]);
  }
  function modelTable(r) {
    if (!r.rules.length) return esc(r.ruleGap || '차감 규칙 미확인');
    var h = '<div class="mt-wrap"><table class="mt"><caption class="sr-only">모델별 차감과 이 요금제 기본량으로 가능한 수량</caption><thead><tr><th scope="col">모델</th><th scope="col">조건</th><th scope="col">차감</th><th scope="col" class="num">이 요금제 기본량으로</th></tr></thead><tbody>';
    r.rules.forEach(function (rule) {
      h += '<tr><td>' + esc(rule.model) + '</td><td>' + esc(settingsText(rule.settings)) + '</td><td>' + costText(rule) + '</td><td class="num">' + nativeQty(rule, r) + '</td></tr>';
    });
    return h + '</tbody></table></div>' + (r.ruleGap ? '<span class="sub">' + esc(r.ruleGap) + '</span>' : '');
  }
  function detailPlan(r) {
    var chat = r.kind === 'chat';
    var paid = r.paid.length ? r.paid.map(poolBlock).join('') : '<span class="sub">이 결제 방식의 지급량 정보 없음</span>';
    return dl([
      ['가격', priceDetail(r)],
      [chat ? '사용 한도' : '기본량', paid],
      [chat ? '별도 혜택·무료분' : '기본량에 넣지 않은 것', notCountedPools(r, null)],
      ['요금제 설명', r.plan.notes ? esc(r.plan.notes) : ''],
      chat ? ['비교 방식', '메시지 수가 공개되지 않아 메시지당 비용을 계산하지 않습니다. 월 비용과 한도만 비교합니다.'] : ['모델별 수량', modelTable(r) + '<span class="sub">서로 다른 작업이라 단가순으로 정렬하지 않습니다. 작업 조건을 고르면 ' + tabUnitPhrase(state.tab) + '을 계산합니다.</span>'],
      ['출처', sourcesHtml(r.srcIds, r.svc)]
    ]);
  }
  function detailHtml(r) {
    if (r.kind === 'ok') return detailOk(r);
    if (r.kind === 'excl') return detailExcl(r);
    if (r.kind === 'norule') return detailNoRule(r);
    return detailPlan(r);
  }

  function costCell(r) {
    var pi = r.pi;
    if (pi.status === 'ok') {
      if (pi.kind === 'monthly') return '<span class="v">' + fmtMoney(pi.monthly) + '</span>' + tag('official') + krw(pi.monthly.n / pi.monthly.d);
      if (pi.kind === 'annual-total') return '<span class="v">월 환산 ' + fmtMoney(pi.monthly) + '</span>' + tag('calc') + krw(pi.monthly.n / pi.monthly.d) + '<span class="sub">연 청구액 ' + centsK(pi.total) + ' ' + tag('official') + '</span>';
      return '<span class="v">연 결제 시 월 ' + fmtMoney(pi.monthly) + '</span>' + tag('official') + krw(pi.monthly.n / pi.monthly.d) + '<span class="sub">연 총액 ' + tag('unknown') + '</span>';
    }
    var h;
    if (pi.status === 'unavailable') h = '<span class="v">' + (r.billing === 'annual' ? '연 결제 미제공' : '제공 안 함') + '</span>';
    else if (pi.status === 'reference') h = tag('ref') + ' <span class="v">순위 제외</span><span class="sub">' + esc(pi.ref) + ' · ' + esc(pi.reason) + '</span>';
    else h = tag('unknown') + '<span class="why">' + esc(pi.reason) + '</span>';
    if (pi.original) h += '<span class="sub">원문 ' + esc(pi.original.text) + '</span>';
    if (r.alt) h += '<span class="sub">월 결제 ' + moneyK(r.alt) + '</span>';
    return h;
  }
  function poolCell(r) {
    if (r.kind === 'ok') return poolAmount(r.pool) + (r.pool.rollover ? '<span class="sub">' + esc(r.pool.rollover) + '</span>' : '');
    if (!r.paid.length) return '<span class="sub">' + (r.pi.status === 'unavailable' ? '—' : r.pi.status === 'unknown' ? '이 결제 방식의 지급량 미확인' : '지급량 정보 없음') + '</span>';
    var list = r.paid.slice(0, 3).map(function (p) { return '<div>' + poolAmount(p) + '</div>'; }).join('');
    if (r.paid.length > 3) list += '<span class="sub">외 ' + (r.paid.length - 3) + '개</span>';
    return list;
  }
  function qtyCell(r) {
    if (r.kind === 'chat') return tag('nc') + '<span class="why">사용 한도만 공개</span>';
    if (r.kind === 'plan') {
      if (!r.rules.length) return '<span class="why">' + esc(r.ruleGap || '차감 규칙 미확인') + '</span>';
      return '<span class="v">모델 ' + r.rules.length + '개</span><span class="sub">상세에서 모델별 수량</span>';
    }
    if (r.kind === 'norule') return '<span class="why">' + esc(r.reason) + '</span>';
    if (r.kind === 'excl') return (r.nc ? tag('nc') : tag('unknown', '비교 제외')) + '<span class="why">' + esc(r.reason) + '</span>';
    if (!r.Q) return '<span class="v">기본량으로 1회 불가</span><span class="sub">1회 ' + fmtNum(r.C) + ' 필요</span>';
    var h = '<span class="v">' + qtyText(r) + '</span>' + tag('calc');
    h += '<span class="sub">' + esc(PERIOD_WORD[r.pool.period] || '') + (r.left ? ' · 남는 ' + fmtNum(r.left) : '') + '</span>';
    return h;
  }
  function unitCell(r, best, joint) {
    if (r.kind === 'chat') return tag('na');
    if (r.kind === 'plan') return '<span class="sub">작업 선택 필요</span>';
    if (r.up) {
      return '<span class="v">' + fmtUnit(r.up) + '</span>' + tag('calc') + krw(r.up.n / r.up.d) +
        (best ? '<span class="best-label">' + (joint ? '공동 최저' : '최저') + '</span>' : '') +
        (r.upBasis === 'year' ? '<span class="sub">연 청구액 기준</span>' : '');
    }
    if (r.kind === 'ok') return (r.upNote === '기본량으로 1회 불가' ? '' : tag('unknown')) + '<span class="why">' + esc(r.upNote) + '</span>';
    return '<span class="sub">—</span>';
  }
  function safeId(k) { return 'd-' + String(k).replace(/[^A-Za-z0-9_-]/g, '_'); }
  function rowHtml(r, bestKeys, joint, showUnit, ncol) {
    var open = state.open.indexOf(r.key) >= 0, did = safeId(r.key), best = own(bestKeys, r.key);
    var name = '<span class="svc">' + esc(r.svc.name) + '</span> ' + esc(r.plan.name) +
      (own(PROMO_SVC, r.svc.id) ? ' <span class="promo-badge" title="이 서비스는 진행 중인 행사가 있습니다(맨 위 행사 배너 참고)">행사 중</span>' : '');
    var sub = '';
    if (r.kind === 'ok') { name += ' · <span class="md">' + esc(r.model) + '</span>'; sub = own(model.diff, r.key) ? model.diff[r.key] : ''; }
    else if (r.kind === 'excl') { name += ' · ' + esc(r.model); sub = '이 조건의 비교에서 제외'; }
    else if (r.kind === 'norule') sub = '이 작업 조건의 차감 항목 없음';
    var h = '<tr class="r r-' + r.kind + (best ? ' best' : '') + '" data-key="' + esc(r.key) + '">';
    h += '<td class="c-name"><div class="name-cell"><button type="button" class="exp" aria-expanded="' + open + '" aria-controls="' + did + '">' +
      '<span class="ico" aria-hidden="true">' + (open ? '▾' : '▸') + '</span><span class="sr-only">' + esc(r.svc.name + ' ' + r.plan.name) + ' 상세 ' + (open ? '접기' : '펼치기') + '</span></button>' +
      '<div class="nm">' + name + (sub ? '<span class="sub">' + esc(sub) + '</span>' : '') + '</div></div></td>';
    h += '<td class="num c-cost">' + costCell(r) + '</td>';
    h += '<td class="c-pool">' + poolCell(r) + '</td>';
    h += '<td class="num c-qty">' + qtyCell(r) + '</td>';
    if (showUnit) h += '<td class="num c-unit">' + unitCell(r, best, joint) + '</td>';
    h += '<td class="c-date">' + (r.checkedAt ? esc(r.checkedAt) : tag('unknown')) + '</td></tr>';
    h += '<tr class="detail" id="' + did + '"' + (open ? '' : ' hidden') + '><td colspan="' + ncol + '">' + (open ? detailHtml(r) : '') + '</td></tr>';
    return h;
  }

  function renderControls() {
    Array.prototype.forEach.call(el.tabs.querySelectorAll('[role="tab"]'), function (b) {
      var on = b.getAttribute('data-tab') === state.tab;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    el.panel.setAttribute('aria-labelledby', 'tab-' + state.tab);
    Array.prototype.forEach.call(el.billing.querySelectorAll('[data-billing]'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-billing') === state.billing ? 'true' : 'false');
    });
    el.subBar.hidden = state.tab !== 'audio';
    Array.prototype.forEach.call(el.subBar.querySelectorAll('[data-sub]'), function (b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-sub') === state.sub ? 'true' : 'false');
    });
    if (el.q.value !== state.q) el.q.value = state.q;
    el.onlyCmp.checked = !!state.only;

    var th;
    if (state.tab === 'chat') { th = '<option value="">채팅은 사용 한도만 비교</option>'; el.task.disabled = true; }
    else {
      el.task.disabled = false;
      var opts = taskOptions(state), yes = opts.filter(function (o) { return o.n > 0; }), no = opts.filter(function (o) { return !o.n; });
      th = '<option value="' + ALL_TASK + '"' + (hasTask(state) ? '' : ' selected') + '>전체 조건 (모델별 수량)</option>';
      if (yes.length) th += '<optgroup label="작업 조건 · 비교 가능한 서비스 수">' + yes.map(function (o) {
        return '<option value="' + esc(o.p.id) + '"' + (state.task === o.p.id ? ' selected' : '') + '>' + esc(profLabel(o.p)) + ' · ' + o.n + '곳</option>';
      }).join('') + '</optgroup>';
      // 단가를 계산할 수 있는 곳이 0이어도 고를 수 있게 둔다 — 수량과 제외 사유를 표에서 보여 주고 카드는 ‘비교 가능한 단가 없음’
      if (no.length) th += '<optgroup label="단가 계산 불가 · 수량과 사유만 보기">' + no.map(function (o) {
        return '<option value="' + esc(o.p.id) + '" title="' + esc(o.why) + '"' + (state.task === o.p.id ? ' selected' : '') + '>' + esc(profLabel(o.p)) + ' · 0곳</option>';
      }).join('') + '</optgroup>';
    }
    if (th !== lastTaskHtml) { el.task.innerHTML = th; lastTaskHtml = th; }
    el.task.value = state.task || '';

    var keys = (state.tab === 'chat' || !hasTask(state)) ? ['cost-asc', 'cost-desc', 'pop', 'name-asc', 'name-desc', 'date-desc', 'date-asc']
      : ['unit-asc', 'unit-desc', 'qty-desc', 'qty-asc', 'cost-asc', 'cost-desc', 'pop', 'name-asc', 'name-desc', 'date-desc', 'date-asc'];
    var sh = keys.map(function (k) { return '<option value="' + k + '"' + (k === state.sort ? ' selected' : '') + '>' + esc(sortLabel(k, model.prof)) + '</option>'; }).join('');
    if (sh !== lastSortHtml) { el.sort.innerHTML = sh; lastSortHtml = sh; }
    el.sort.value = state.sort;

    var bits = [esc(TAB_LABEL[state.tab] + (state.tab === 'audio' ? ' · ' + SUB_LABEL[state.sub] : ''))];
    if (state.tab !== 'chat') bits.push(model.prof ? '<strong>' + esc(profLabel(model.prof)) + '</strong>' : '<strong>전체 조건</strong> (모델별 수량, 작업 간 단가 정렬 없음)');
    bits.push(esc(BILL_LABEL[state.billing]));
    bits.push(esc(sortLabel(state.sort, model.prof)));
    if (state.q.trim()) bits.push('검색 ‘' + esc(state.q.trim()) + '’');
    var B = model.bud.B;
    if (B) bits.push('<strong>월 예산 ' + esc(budgetLabel(B)) + ' 이하</strong>');
    if (state.only) bits.push('비교 가능만');
    el.condLine.innerHTML = bits.join(' · ');
    renderBudget();
    el.noteText.textContent = state.tab === 'chat' ? '채팅은 월 비용과 공개된 사용 한도만 비교합니다.'
      : model.prof ? '유료 기본량을 이 작업에 전부 쓸 때의 비용입니다.'
      : '작업을 고르면 유료 기본량을 그 작업에 전부 쓸 때의 ' + tabUnitPhrase(state.tab) + '을 계산합니다.';
  }

  function renderBudget() {
    var B = model.bud.B, sel = el.budget;
    if (!FX_OK) {
      // 환율이 없으면 원화 기준을 만들 수 없어 필터를 끈다(주소의 예산 값은 그대로 두어 환율이 돌아오면 다시 적용)
      sel.disabled = true; sel.value = ''; el.budgetCustom.hidden = true;
      el.budgetNote.hidden = false;
      el.budgetNote.className = 'budget-note warn';
      el.budgetNote.textContent = '환율 정보(data/fx.js)를 불러오지 못해 원화 기준 월 예산 필터를 쓸 수 없습니다. 모든 요금제를 보여 줍니다.';
      return;
    }
    sel.disabled = false;
    sel.value = budgetCustom ? 'custom' : (state.budget ? String(state.budget) : '');
    el.budgetCustom.hidden = !budgetCustom;
    if (budgetCustom && document.activeElement !== el.budgetInput) el.budgetInput.value = state.budget ? String(state.budget) : '';
    el.budgetInput.setAttribute('aria-invalid', budgetErr ? 'true' : 'false');
    el.budgetMsg.textContent = budgetCustom ? (budgetErr || (B ? '' : '금액을 입력하면 적용됩니다')) : '';
    el.budgetMsg.className = 'f-msg' + (budgetErr ? ' err' : '');
    if (!B) { el.budgetNote.hidden = true; el.budgetNote.innerHTML = ''; return; }
    var bd = model.bud, hid = [];
    if (bd.over) hid.push('예산 초과 ' + bd.over + '건');
    if (bd.unk.length) hid.push('가격 미확인 ' + bd.unk.length + '건');
    if (bd.nobill) hid.push((state.billing === 'annual' ? '연 결제 미제공 ' : '이 결제 방식 없음 ') + bd.nobill + '건');
    var h = '<b>월 예산 ' + esc(budgetLabel(B)) + ' 이하 적용 중</b> — 화면의 원화 월 비용(≈₩) 기준, ' + esc(budgetLabel(B)) + '도 포함. ' +
      (hid.length ? '예산으로 숨긴 항목: ' + hid.join(' · ') + '.' : '예산으로 숨긴 항목 없음.') +
      (state.billing === 'annual' ? ' <span class="annual">연 결제는 월 환산액으로 거릅니다. 실제로는 1년치를 한 번에 냅니다.</span>' : '') +
      ' 무료·체험은 예산과 관계없이 그대로 보입니다. <button type="button" class="btn btn-link" data-act="budget-all">예산 전체로 보기</button>';
    el.budgetNote.className = 'budget-note';
    el.budgetNote.innerHTML = h;
    el.budgetNote.hidden = false;
  }

  function namesOf(rows, withModel) {
    var list = rows.map(function (r) { return r.svc.name + ' · ' + r.plan.name + (withModel && r.model ? ' · ' + r.model : ''); });
    var shown = list.slice(0, 3).join(', ');
    return esc(shown) + (list.length > 3 ? ' 외 ' + (list.length - 3) + '건' : '');
  }
  function renderCards() {
    var c = model.cards, p = model.prof, h = '', B = model.bud.B;
    var inB = B ? '<p class="cs budget-in">월 예산 ' + esc(budgetLabel(B)) + ' 이하 안에서</p>' : '';
    h += '<section class="card" aria-labelledby="c1t">';
    if (c.unit.mode === 'chat') {
      h += '<h3 id="c1t">사용 제한 보기</h3><p class="cv">메시지당 비용 없음</p><p class="cs muted">채팅 요금제는 5시간·주간 한도처럼 수치가 공개되지 않아 1회당 비용을 계산하지 않습니다.</p><button type="button" class="btn" data-act="goto-table">표에서 한도 보기</button>';
    } else if (c.unit.mode === 'pick') {
      h += '<h3 id="c1t">비교할 작업 선택</h3><p class="cv">작업 조건 고르기</p><p class="cs muted">지금은 요금제별 모델 수량만 보입니다. 작업을 고르면 ' + tabUnitPhrase(state.tab) + '을 계산합니다.</p><button type="button" class="btn" data-act="focus-task">작업 조건 고르기</button>';
    } else {
      var u = c.unit, joint = u.best.length > 1;
      if (u.n >= 2) {
        h += '<h3 id="c1t">' + esc(p.short) + ' 최저가</h3><p class="cs">' + (joint ? '<b>공동 최저</b> ' : '') + namesOf(u.best, true) + '</p>' +
          '<p class="cv">' + fmtUnit(u.min) + ' <small>/ ' + esc(p.unit) + ' · ' + u.n + '곳 비교</small></p>' + (FX_OK ? '<p class="cs krw-line">≈' + krwText(u.min.n / u.min.d) + ' / ' + esc(p.unit) + '</p>' : '');
      } else if (u.n === 1) {
        h += '<h3 id="c1t">' + esc(p.short) + ' 단가</h3><p class="cv">계산 가능 1곳</p><p class="cs">' + namesOf(u.best, true) + ' ' + unitK(u.min) + ' / ' + esc(p.unit) + '</p><p class="cs muted">최저가는 유료 서비스 2곳 이상을 비교할 때만 보입니다.</p>';
      } else {
        h += '<h3 id="c1t">' + esc(p.short) + ' 최저가</h3><p class="cv">비교 가능한 단가 없음</p><p class="cs muted">‘비교 제외 사유’에서 이유를 볼 수 있습니다.</p>';
      }
      h += inB;
    }
    h += '</section><section class="card" aria-labelledby="c2t"><h3 id="c2t">월 비용 최저</h3>' + inB;
    if (c.cost.min) {
      var b0 = c.cost.best[0];
      h += '<p class="cs">' + (c.cost.best.length > 1 ? '<b>공동 최저</b> ' : '') + namesOf(c.cost.best, false) + '</p>' +
        '<p class="cv">' + fmtMoney(c.cost.min) + ' <small>/ 월' + (b0.pi.kind === 'annual-total' ? ' 환산' : b0.pi.kind === 'annual-equiv' ? ' (연 결제 시)' : '') + '</small></p>';
      if (FX_OK) h += '<p class="cs krw-line">≈' + krwText(c.cost.min.n / c.cost.min.d) + ' / 월</p>';
      if (b0.pi.kind === 'annual-total' && c.cost.best.length === 1) h += '<p class="cs muted">연 청구액 ' + centsK(b0.pi.total) + '</p>';
      h += '<p class="cs muted">비교 대상 ' + c.cost.plans + '개 요금제 · ' + c.cost.svcs + '곳' + (p ? ' (이 작업을 계산할 수 있는 요금제)' : ' (가격이 확인된 유료 요금제)') + '</p>';
    } else h += '<p class="cv">비교 가능한 월 비용 없음</p><p class="cs muted">비교 대상 0개 요금제</p>';
    h += '</section><section class="card" aria-labelledby="c3t"><h3 id="c3t">무료 이용 가능</h3>' +
      '<p class="cv">' + c.free.always.length + '곳 <small>상시 무료 확인</small></p>' +
      (c.free.always.length ? '<p class="cs">' + esc(c.free.always.join(', ')) + '</p>' : '') +
      '<p class="cs muted">일회성 혜택 별도' + (c.free.once.length ? ': ' + esc(c.free.once.join(', ')) : ' — 없음') + (c.free.trial.length ? ' · 체험 ' + esc(c.free.trial.join(', ')) : '') + '</p>' +
      '<button type="button" class="btn" data-act="show-free" aria-controls="freeBody">무료 보기</button></section>';
    el.cards.innerHTML = h;
  }

  function renderExcl() {
    var g = model.excl, h = '';
    el.exclBtn.textContent = '비교 제외 사유 ' + g.length + '건';
    el.exclBtn.setAttribute('aria-expanded', state.excl ? 'true' : 'false');
    el.exclPanel.hidden = !state.excl;
    if (model.tab === 'chat') h += '<p>채팅 요금제는 메시지 수 등 한도 수치가 공개되지 않아 1회당 비용을 계산하지 않습니다. 아래는 월 비용을 비교하지 못한 요금제입니다.</p>';
    else if (!model.prof) h += '<p>‘전체 조건’에서는 서로 다른 작업을 단가로 비교하지 않습니다. 아래는 월 비용을 비교하지 못한 요금제입니다.</p>';
    else h += '<p>‘' + esc(profLabel(model.prof)) + '’ 조건에서 ' + esc(unitHead(model.prof)) + ' 비용을 계산하지 못한 항목입니다.</p>';
    h += g.length ? '<ul>' + g.map(function (x) {
      return '<li><b>' + esc(x.svc.name) + '</b> ' + esc(uniq(x.plans).join('·')) + (x.what ? ' — ' + esc(x.what) : '') + ': ' + esc(x.reason) + '</li>';
    }).join('') + '</ul>' : '<p>제외된 항목이 없습니다.</p>';
    var bd = model.bud;
    if (bd.B && bd.hidden) {
      h += '<p><b>월 예산 ' + esc(budgetLabel(bd.B)) + ' 이하로 숨긴 항목 ' + bd.hidden + '건</b> — 위 목록과 요약 카드에는 넣지 않았습니다.</p><ul>';
      if (bd.over) h += '<li>예산 초과(원화 월 비용이 ' + esc(budgetLabel(bd.B)) + '보다 큼) ' + bd.over + '건</li>';
      if (bd.nobill) h += '<li>' + (model.billing === 'annual' ? '연 결제 미제공' : '이 결제 방식 없음') + ' ' + bd.nobill + '건</li>';
      var ug = [], ui = {};
      bd.unk.forEach(function (r) {
        var k = r.svc.id;
        if (!own(ui, k)) { ui[k] = ug.length; ug.push({ svc: r.svc, plans: [] }); }
        ug[ui[k]].plans.push(r.plan.name);
      });
      ug.forEach(function (x) { h += '<li><b>' + esc(x.svc.name) + '</b> ' + esc(uniq(x.plans).join('·')) + ': 가격 미확인이라 예산과 비교할 수 없어 숨김</li>'; });
      h += '</ul>';
    }
    el.exclPanel.innerHTML = h;
  }

  function renderTable() {
    var p = model.prof, chat = model.tab === 'chat', cur = SORTS[state.sort];
    var cols = [
      { key: 'name', label: '서비스 / 요금제 / 모델', cls: 'c-name' },
      { key: 'cost', label: state.billing === 'annual' ? '월 비용 (월 환산)' : '월 비용', cls: 'num c-cost' },
      { key: null, label: chat ? '사용 한도 / 주기' : '기본량 / 주기', cls: 'c-pool' },
      { key: p ? 'qty' : null, label: '완성 수량', cls: 'num c-qty' },
      // 작업을 고르지 않았으면(‘전체 조건’·채팅) 단가 칸이 모두 ‘작업 선택 필요’·‘해당 없음’이라 칸째 숨긴다
      p ? { key: 'unit', label: unitHead(p), cls: 'num c-unit' } : null,
      { key: 'date', label: '확인일', cls: 'c-date' }
    ].filter(Boolean);
    var showUnit = !!p;
    document.getElementById('tbl').classList.toggle('no-unit', !showUnit);
    var popOn = cur[0] === 'pop';
    el.thead.innerHTML = '<tr>' + cols.map(function (c) {
      var on = c.key && cur[0] === c.key;
      // 서비스 인기순은 이름 칸에 ‘인기순’으로 표시(오름·내림이 아닌 정렬이라 aria-sort="other")
      var pop = popOn && c.key === 'name';
      var aria = on ? ' aria-sort="' + (cur[1] > 0 ? 'ascending' : 'descending') + '"' : pop ? ' aria-sort="other"' : '';
      var inner = c.key ? '<button type="button" class="sorth" data-sort="' + c.key + '">' + esc(c.label) +
        (pop ? '<span class="arrow pop-mark">인기순</span>' : '<span class="arrow" aria-hidden="true">' + (on ? (cur[1] > 0 ? '▲' : '▼') : '↕') + '</span>') + '</button>' : esc(c.label);
      return '<th scope="col" class="' + c.cls + '"' + aria + '>' + inner + '</th>';
    }).join('') + '</tr>';
    var bestKeys = {}, joint = false;
    if (model.cards.unit.mode === 'task' && model.cards.unit.n >= 2) {
      model.cards.unit.best.forEach(function (r) { bestKeys[r.key] = 1; });
      joint = model.cards.unit.best.length > 1;
    }
    el.tbody.innerHTML = model.shown.map(function (r) { return rowHtml(r, bestKeys, joint, showUnit, cols.length); }).join('');
    var nCmp = model.rows.filter(function (r) { return complete(r, !!p); }).length, B = model.bud.B;
    el.resultCount.textContent = model.shown.length + '건' + (p ? ' · ' + unitHead(p) + ' 비용 계산 ' + nCmp + '건' : ' · 가격 확인 ' + nCmp + '건') +
      (B ? ' · 월 예산 ' + budgetLabel(B) + ' 이하' : '');
    el.tableWrap.hidden = !model.shown.length;
    if (!model.shown.length) {
      var e = '';
      if (!model.hit.length && model.q) {
        e += '<p><b>검색 결과가 없습니다</b> — ‘' + esc(state.q.trim()) + '’와 일치하는 ' + esc(TAB_LABEL[state.tab]) + ' 요금제가 없습니다.</p>';
        if (model.other.length) e += '<p>다른 탭에서 찾기: ' + model.other.map(function (o) {
          return '<button type="button" class="btn" data-act="goto-tab" data-tab="' + o.tab + '" data-sub="' + (o.sub || '') + '">' + esc(TAB_LABEL[o.tab] + (o.sub ? ' · ' + SUB_LABEL[o.sub] : '')) + ' ' + o.n + '곳</button>';
        }).join('') + '</p>';
      } else if (B && !model.rows.length) {
        var c = model.cheapest;
        e += '<p><b>월 예산 ' + esc(budgetLabel(B)) + ' 이하인 유료 요금제가 없습니다</b> — ' +
          (c ? (model.q ? '이 검색 조건에서' : '이 탭에서') + ' 가장 싼 요금제는 ' + esc(c.svc.name + ' · ' + c.plan.name) + ' 월 ' + fmtMoney(c.pi.monthly) + ' (≈' + krwText(c.pi.monthly.n / c.pi.monthly.d) + ')입니다.'
            : '가격이 확인된 요금제가 없습니다.') + '</p>';
      } else e += '<p><b>비교 가능한 행이 없습니다</b> — ‘비교 가능만’을 끄면 제외 사유와 함께 모든 행을 볼 수 있습니다.</p>';
      if (B) e += '<button type="button" class="btn" data-act="budget-all">예산 전체로 보기</button>';
      e += '<button type="button" class="btn" data-act="reset">초기화</button>';
      el.empty.innerHTML = e;
      el.empty.hidden = false;
    } else { el.empty.hidden = true; el.empty.innerHTML = ''; }
    // 화면 읽기 프로그램: 결과 수와 지금 적용된 예산·숨긴 건수를 함께 알림
    el.live.textContent = '결과 ' + model.shown.length + '건' + (B ? ', 월 예산 ' + budgetLabel(B) + ' 이하' + (model.bud.hidden ? ', 예산으로 숨긴 ' + model.bud.hidden + '건' : '') : '');
  }

  function renderFree() {
    var list = model.free;
    el.freeCount.textContent = list.length + '건';
    el.freeBtn.setAttribute('aria-expanded', state.free ? 'true' : 'false');
    el.freeBtn.textContent = state.free ? '접기' : '펼치기';
    el.freeBody.hidden = !state.free;
    if (!state.free) { el.freeBody.innerHTML = ''; return; }
    if (!list.length) { el.freeBody.innerHTML = '<p class="sub">이 탭과 검색 조건에 해당하는 무료·체험 항목이 없습니다.</p>'; return; }
    var h = '<p class="sub">무료·일회성·체험 지급량은 유료 요금제 비교와 최저가에 넣지 않습니다. 일·주·일회성 한도는 수량만 보입니다.</p>' +
      '<div class="free-wrap"><table class="ft"><caption class="sr-only">무료 이용 및 체험</caption><thead><tr>' +
      '<th scope="col">서비스 / 무료 조건</th><th scope="col">구분</th><th scope="col">무료 지급량</th><th scope="col">주기</th><th scope="col">사용처</th><th scope="col">만료·이월</th><th scope="col">확인일</th><th scope="col">출처</th>' +
      '</tr></thead><tbody>';
    list.forEach(function (f) {
      var trial = f.offer.trial, tinfo = '';
      if (trial) {
        var te = fi(f.offer, 'trial');
        tinfo = te.state === 'unknown' ? '기간·이후 청구 ' + tag('unknown') + ' ' + esc(te.reason) : '기간 ' + esc(trial.duration || '') + ' · 이후 ' + esc(trial.after || '');
      }
      f.pools.forEach(function (p, i) {
        var ro = fi(p, 'rollover');
        h += '<tr><td>' + (i === 0 ? '<b>' + esc(f.svc.name) + '</b> ' + esc(f.plan.name) + (f.plan.notes ? '<span class="sub">' + esc(f.plan.notes) + '</span>' : '') : '<span class="sub">' + esc(f.svc.name) + ' (이어서)</span>') + '</td>' +
          '<td><span class="cls cls-' + f.cls + '">' + esc(FREE_LABEL[f.cls]) + '</span></td>' +
          '<td>' + poolAmount(p) + (p.notes && fi(p, 'amount').state !== 'unknown' ? '<span class="sub">' + esc(p.notes) + '</span>' : '') + '</td>' +
          '<td class="nowrap">' + esc(periodLabel(p)) + '</td>' +
          '<td>' + esc(p.scope || '') + '</td>' +
          '<td>' + (p.rollover ? esc(p.rollover) : (own(p.evidence, 'rollover') && ro.state === 'unknown' ? tag('unknown') : '—')) + (tinfo ? '<span class="sub">' + tinfo + '</span>' : '') + '</td>' +
          '<td class="nowrap">' + (f.checkedAt ? esc(f.checkedAt) : tag('unknown')) + '</td>' +
          '<td>' + (i === 0 ? f.srcIds.map(function (id) { return linkHtml(SRC[id].url, SRC[id].title || '출처'); }).join('<br>') : '') + '</td></tr>';
      });
    });
    el.freeBody.innerHTML = h + '</tbody></table></div>';
  }

  function renderBasis() {
    el.basisBtn.setAttribute('aria-expanded', state.basis ? 'true' : 'false');
    el.basisPanel.hidden = !state.basis;
  }
  function renderStatic() {
    var dates = D.sources.map(function (s) { return s.checkedAt; }).filter(Boolean).sort();
    var range = dates.length ? (dates[0] === dates[dates.length - 1] ? dates[0] : dates[0] + ' ~ ' + dates[dates.length - 1]) : '없음';
    var h = '<p class="basis-data">데이터: 서비스 ' + D.services.length + '개 · 요금제 ' + D.plans.length + '개 · 출처 ' + D.sources.length + '개 · 확인일 ' + esc(range) +
      ' · 데이터 검증 문제 ' + issues.length + '건' + (issues.length ? ' (문제 값은 계산에서 빼고 사유를 표시)' : '') + '</p>';
    if (issues.length) h += '<ul class="issues">' + issues.map(function (x) { return '<li>' + esc((LIST_KO[x.list] || x.list) + ' ' + x.id + ': ' + x.msg) + '</li>'; }).join('') + '</ul>';
    el.basisData.innerHTML = h;
    var fxLine = FX_OK
      ? '원화(₩)는 환율 1달러 = ' + esc(fmtNum(FX.usdKrw)) + '원(환율 기준일 ' + esc(FX.date) + ', ' + (FX.sourceUrl ? linkHtml(FX.sourceUrl, FX.source || '출처') : esc(FX.source || '출처 미기재')) + ')으로 계산한 참고값입니다. 실제 결제 금액은 카드사 환율·수수료·세금에 따라 다릅니다.'
      : '환율 데이터(data/fx.js)를 불러오지 못해 원화를 표시하지 않습니다.';
    el.meta.innerHTML = '<p class="disclaimer"><b>안내</b> — 가격은 확인일 기준이며 실제와 다를 수 있습니다. 결제 전에 각 서비스의 공식 요금표를 꼭 확인하세요.</p>' +
      '<p>' + fxLine + '</p>' +
      '<p>서비스 ' + D.services.length + '개 · 출처 ' + D.sources.length + '개 · 가격 확인일 ' + esc(range) + ' · 가격과 크레딧은 각 행의 출처(↗)에서 다시 확인할 수 있습니다. 외부 사이트는 링크를 누를 때만 열립니다.' +
      (issues.length ? ' · 데이터 검증 문제 ' + issues.length + '건(계산 기준 참고)' : '') + '</p>' +
      '<p>이 사이트는 개인이 만든 비교 자료이며 각 서비스와 관계가 없고, 제휴 링크나 광고가 없습니다.</p>';
    if (el.fxBadge) el.fxBadge.textContent = FX_OK ? '₩ 환율 기준일 ' + FX.date + ' · 1달러 ' + fmtNum(FX.usdKrw) + '원' : '';
    if (el.fxBadge) el.fxBadge.hidden = !FX_OK;
  }

  /* 프로모션·이벤트: data/promos.js 의 항목 중 오늘(브라우저 날짜) 진행 중인 것만 보입니다.
   * 종료일이 지났거나 시작일이 아직 안 된 항목, 형식이 틀린 항목은 숨깁니다. 하나도 없으면 영역 자체를 숨깁니다.
   * 순서: 서비스 이용자 순위(data/popularity.js, 순위가 없는 서비스는 맨 뒤) → 같은 서비스는 종료일이 가까운 순(종료일 미공개는 뒤). */
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  function todayStr() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2); }
  var POP_RANK = {};
  (function () {
    var R = window.AI_POPULARITY, order = R && Array.isArray(R.order) ? R.order : [];
    order.forEach(function (id, i) { if (typeof id === 'string' && !own(POP_RANK, id)) POP_RANK[id] = i; });
  })();
  function popRank(id) { return own(POP_RANK, id) ? POP_RANK[id] : 1e6; }
  function activePromos(today) {
    var P = window.AI_PROMOS, list = P && Array.isArray(P.promos) ? P.promos : [];
    return list.filter(function (x) {
      if (!x || !own(SVC, x.service) || !x.title || !/^https:\/\//.test(String(x.sourceUrl || '')) || !DATE_RE.test(String(x.checkedAt || ''))) return false;
      if (x.start && (!DATE_RE.test(x.start) || x.start > today)) return false;
      if (x.end && (!DATE_RE.test(x.end) || x.end < today)) return false;
      return true;
    }).sort(function (a, b) {
      var ra = popRank(a.service), rb = popRank(b.service);
      if (ra !== rb) return ra - rb;
      if (a.service !== b.service) return cmpStr(SVC[a.service].name, SVC[b.service].name);
      var ea = a.end || '9999-99-99', eb = b.end || '9999-99-99';
      return ea < eb ? -1 : ea > eb ? 1 : cmpStr(a.title, b.title);
    });
  }
  var PROMOS = activePromos(todayStr());
  var PROMO_SVC = {};
  PROMOS.forEach(function (x) { PROMO_SVC[x.service] = (PROMO_SVC[x.service] || 0) + 1; });

  /* 행사 배너: 한 번에 한 장씩 넘어가는 배너. 그림은 이 파일의 SVG와 CSS로만 그립니다(회사 로고·외부 이미지 없음).
   * 서비스 색은 배경 그라데이션용이며, 흰 글자가 잘 읽히도록 어두운 색을 씁니다. */
  var PROMO_ART = {
    chatgpt: ['#0b6b55', '#10a37f'], claude: ['#8a3b1f', '#c8643f'], gemini: ['#2445a8', '#7b4fd6'], perplexity: ['#114e55', '#1f8a95'],
    copilot: ['#164f9c', '#11867a'], midjourney: ['#1d2340', '#46508a'], ideogram: ['#26262c', '#5a4fa3'], leonardo: ['#3b1f73', '#7c3fc4'],
    firefly: ['#8f1410', '#d9461b'], recraft: ['#7a2d10', '#c4541d'], runway: ['#1b1d22', '#4a5260'], pika: ['#7c1f55', '#c2397f'],
    luma: ['#1c2a5a', '#3f63c4'], heygen: ['#3a2482', '#6b4fe0'], synthesia: ['#22307a', '#4a5fd8'], elevenlabs: ['#202124', '#575c66'],
    murf: ['#4a1f78', '#8240c4'], typecast: ['#123f80', '#2f76d2'], suno: ['#7a2a12', '#c9542a'], aiva: ['#152a4a', '#2f5a8f']
  };
  function promoMotif(svc) {
    var c = svc.categories[0], music = svc.subcategories.length === 1 && svc.subcategories[0] === 'music';
    var o = '<svg class="pb-art" viewBox="0 0 200 140" aria-hidden="true" focusable="false">' +
      '<circle cx="150" cy="30" r="62" fill="#fff" fill-opacity=".08"/><circle cx="40" cy="128" r="46" fill="#fff" fill-opacity=".07"/>';
    if (c === 'chat') {
      o += '<rect x="34" y="26" width="104" height="58" rx="16" fill="#fff" fill-opacity=".92"/><path d="M58 84 L50 104 L78 84Z" fill="#fff" fill-opacity=".92"/>' +
        '<circle cx="66" cy="55" r="6" fill="currentColor"/><circle cx="86" cy="55" r="6" fill="currentColor"/><circle cx="106" cy="55" r="6" fill="currentColor"/>' +
        '<rect x="104" y="74" width="72" height="42" rx="13" fill="#fff" fill-opacity=".35"/><path d="M160 116 L168 130 L146 116Z" fill="#fff" fill-opacity=".35"/>';
    } else if (c === 'image') {
      o += '<rect x="40" y="22" width="120" height="92" rx="10" fill="#fff" fill-opacity=".92"/><rect x="50" y="32" width="100" height="72" rx="5" fill="currentColor" fill-opacity=".25"/>' +
        '<circle cx="126" cy="50" r="9" fill="#fff"/><path d="M50 104 L82 62 L104 88 L118 74 L150 104Z" fill="currentColor" fill-opacity=".75"/>' +
        '<path d="M170 20 l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4Z" fill="#fff"/><path d="M28 104 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3Z" fill="#fff" fill-opacity=".8"/>';
    } else if (c === 'video') {
      o += '<rect x="30" y="30" width="140" height="82" rx="12" fill="#fff" fill-opacity=".92"/>' +
        '<rect x="30" y="30" width="140" height="14" rx="6" fill="currentColor" fill-opacity=".3"/><rect x="30" y="98" width="140" height="14" rx="6" fill="currentColor" fill-opacity=".3"/>' +
        '<path d="M88 54 L120 71 L88 88Z" fill="currentColor"/>' +
        '<g fill="#fff"><rect x="38" y="34" width="10" height="6" rx="2"/><rect x="58" y="34" width="10" height="6" rx="2"/><rect x="78" y="34" width="10" height="6" rx="2"/><rect x="98" y="34" width="10" height="6" rx="2"/><rect x="118" y="34" width="10" height="6" rx="2"/><rect x="138" y="34" width="10" height="6" rx="2"/><rect x="158" y="34" width="6" height="6" rx="2"/>' +
        '<rect x="38" y="102" width="10" height="6" rx="2"/><rect x="58" y="102" width="10" height="6" rx="2"/><rect x="78" y="102" width="10" height="6" rx="2"/><rect x="98" y="102" width="10" height="6" rx="2"/><rect x="118" y="102" width="10" height="6" rx="2"/><rect x="138" y="102" width="10" height="6" rx="2"/><rect x="158" y="102" width="6" height="6" rx="2"/></g>';
    } else if (music) {
      o += '<g fill="#fff" fill-opacity=".92"><rect x="84" y="26" width="8" height="66" rx="3"/><rect x="134" y="16" width="8" height="66" rx="3"/><path d="M84 26 L142 16 L142 34 L84 44Z"/>' +
        '<ellipse cx="76" cy="94" rx="16" ry="12"/><ellipse cx="126" cy="84" rx="16" ry="12"/></g>' +
        '<path d="M30 70 q12 -24 24 0 t24 0" stroke="#fff" stroke-opacity=".5" stroke-width="5" fill="none" stroke-linecap="round"/>';
    } else {
      o += '<g fill="#fff">' + [10, 26, 44, 30, 58, 72, 52, 36, 64, 40, 24, 46, 30, 16].map(function (hgt, i) {
        return '<rect x="' + (28 + i * 11) + '" y="' + (70 - hgt / 2) + '" width="7" height="' + hgt + '" rx="3.5" fill-opacity="' + (i % 3 === 0 ? '.55' : '.92') + '"/>';
      }).join('') + '</g>';
    }
    return o + '</svg>';
  }
  var PB_DELAY = 6000;
  var pb = { i: 0, n: 0, timer: 0, userPaused: false, hover: false, focus: false, list: false, reduce: false };
  var PB_MAX_ITEMS = 2; // 배너 한 장에 보이는 같은 서비스 행사 수(넘으면 ‘모두 보기’)
  function promoPeriod(x) {
    if (!x.start && !x.end) return '기간 미공개';
    return '기간 ' + (x.start ? esc(x.start) : '시작일 미공개') + ' ~ ' + (x.end ? esc(x.end) : '종료일 미공개');
  }
  function renderPromos() {
    if (!el.promos) return;
    pbStop();
    if (!PROMOS.length) { el.promos.hidden = true; el.promos.innerHTML = ''; return; }
    // 같은 서비스의 행사는 배너 한 장으로 합친다(PROMOS가 이미 서비스 순위 → 종료일 순이라 처음 나온 순서를 그대로 씀)
    var groups = [], gi = {};
    PROMOS.forEach(function (x) {
      if (!own(gi, x.service)) { gi[x.service] = groups.length; groups.push({ svc: SVC[x.service], items: [] }); }
      groups[gi[x.service]].items.push(x);
    });
    var n = groups.length, multi = n > 1;
    var hasMore = groups.some(function (g) { return g.items.length > PB_MAX_ITEMS; });
    pb.n = n; if (pb.i >= n) pb.i = 0;
    var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    pb.reduce = !!(mq && mq.matches);
    var h = '<div class="pb-head"><h2 id="promosTitle">진행 중인 행사 <span class="sub-inline">' + PROMOS.length + '건' +
      (n !== PROMOS.length ? ' · 서비스 ' + n + '곳' : '') + '</span></h2>';
    if (multi || hasMore) {
      h += '<div class="pb-ctrl">';
      if (multi) h += '<button type="button" class="pb-btn" data-pb="prev" aria-controls="pbTrack"><span aria-hidden="true">‹</span><span class="sr-only">이전 배너</span></button>' +
        '<span class="pb-count" id="pbCount" aria-hidden="true"></span>' +
        '<button type="button" class="pb-btn" data-pb="next" aria-controls="pbTrack"><span aria-hidden="true">›</span><span class="sr-only">다음 배너</span></button>' +
        '<button type="button" class="pb-btn pb-play" data-pb="play" id="pbPlay"></button>';
      h += '<button type="button" class="btn btn-link pb-all" data-pb="list" aria-controls="pbTrack" aria-expanded="false">모두 보기</button></div>';
    }
    h += '</div><div class="pb-view" id="pbView"><ul class="pb-track" id="pbTrack" aria-live="off">';
    groups.forEach(function (g, i) {
      var svc = g.svc, c = PROMO_ART[svc.id] || ['#24324a', '#4a5f86'], k = g.items.length;
      h += '<li class="pb-slide' + (k > 1 ? ' pb-multi' : '') + '" role="group" aria-roledescription="배너" aria-label="' + (i + 1) + ' / ' + n + ': ' + esc(svc.name) + (k > 1 ? ', 행사 ' + k + '건' : '') + '" ' +
        'style="--c1:' + c[0] + ';--c2:' + c[1] + ';color:' + c[0] + '">' + promoMotif(svc) +
        '<div class="pb-text"><p class="pb-svc">' + esc(svc.name) + (k > 1 ? ' <span class="pb-n">행사 ' + k + '건</span>' : '') + '</p>';
      if (k === 1) {
        var x = g.items[0];
        h += '<h3 class="pb-title">' + esc(x.title) + '</h3>' +
          (x.summary ? '<p class="pb-sum">' + esc(x.summary) + '</p>' : '') +
          '<p class="pb-meta"><span>' + promoPeriod(x) + '</span><span>확인일 ' + esc(x.checkedAt) + '</span>' + linkHtml(x.sourceUrl, '공식 출처에서 대상·조건 보기') + '</p>';
      } else {
        // 한 장 안에서 행사마다 칸을 나눔. 배너에서는 앞의 PB_MAX_ITEMS건만, 나머지는 ‘모두 보기’에서
        h += '<ol class="pb-items">' + g.items.map(function (x, j) {
          return '<li class="pb-item' + (j >= PB_MAX_ITEMS ? ' pb-extra' : '') + '"><h3 class="pb-ititle">' + esc(x.title) + '</h3>' +
            (x.summary ? '<p class="pb-isum">' + esc(x.summary) + '</p>' : '') +
            '<p class="pb-meta"><span>' + promoPeriod(x) + '</span><span class="pb-chk">확인일 ' + esc(x.checkedAt) + '</span>' + linkHtml(x.sourceUrl, '공식 출처') + '</p></li>';
        }).join('') + '</ol>';
        if (k > PB_MAX_ITEMS) h += '<button type="button" class="pb-more" data-pb="list">이 서비스 행사 ' + (k - PB_MAX_ITEMS) + '건 더 · 모두 보기</button>';
      }
      h += '</div></li>';
    });
    h += '</ul></div><p class="pb-note">각 서비스 공식 페이지에서 확인한 기간 한정 행사입니다. 할인가는 아래 요금표의 정가 비교에 넣지 않습니다.</p>';
    el.promos.innerHTML = h;
    el.promos.hidden = false;
    if (multi) el.promos.setAttribute('aria-roledescription', '배너 모음'); else el.promos.removeAttribute('aria-roledescription');
    el.promos.classList.toggle('pb-single', !multi);
    pbShow(pb.i, true);
    pbSchedule();
  }
  function pbRunning() { return pb.n > 1 && !pb.list && !pb.reduce && !pb.userPaused && !pb.hover && !pb.focus && !document.hidden; }
  function pbStop() { if (pb.timer) { clearTimeout(pb.timer); pb.timer = 0; } }
  function pbSchedule() {
    pbStop();
    var track = document.getElementById('pbTrack'), play = document.getElementById('pbPlay');
    if (track) track.setAttribute('aria-live', pbRunning() ? 'off' : 'polite');
    if (play) {
      var paused = pb.userPaused || pb.reduce;
      play.innerHTML = '<span aria-hidden="true">' + (paused ? '▶' : '❚❚') + '</span><span class="sr-only">' + (paused ? '자동 넘김 켜기' : '자동 넘김 멈추기') + '</span>';
      play.title = paused ? '자동 넘김 켜기' : '자동 넘김 멈추기';
      play.hidden = pb.list;
    }
    if (pbRunning()) pb.timer = setTimeout(function () { pbShow(pb.i + 1); pbSchedule(); }, PB_DELAY);
  }
  function pbShow(i, instant) {
    var track = document.getElementById('pbTrack');
    if (!track || !pb.n) return;
    pb.i = (i % pb.n + pb.n) % pb.n;
    var slides = track.children;
    if (instant) track.classList.add('pb-instant');
    track.style.transform = pb.list ? '' : 'translateX(' + (-100 * pb.i) + '%)';
    if (instant) { void track.offsetWidth; track.classList.remove('pb-instant'); }
    for (var k = 0; k < slides.length; k++) {
      var on = pb.list || k === pb.i;
      if (on) { slides[k].removeAttribute('aria-hidden'); slides[k].inert = false; }
      else { slides[k].setAttribute('aria-hidden', 'true'); slides[k].inert = true; }
    }
    var cnt = document.getElementById('pbCount');
    if (cnt) cnt.textContent = (pb.i + 1) + ' / ' + pb.n;
  }
  function pbList(on) {
    pb.list = on;
    el.promos.classList.toggle('pb-listmode', on);
    var b = el.promos.querySelector('[data-pb="list"]');
    if (b) { b.setAttribute('aria-expanded', on ? 'true' : 'false'); b.textContent = on ? '배너로 보기' : '모두 보기'; }
    Array.prototype.forEach.call(el.promos.querySelectorAll('[data-pb="prev"],[data-pb="next"],#pbCount'), function (x) { x.hidden = on; });
    pbShow(pb.i, true);
    pbSchedule();
  }
  if (el.promos) {
    el.promos.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-pb]') : null;
      if (!b) return;
      var a = b.getAttribute('data-pb');
      if (a === 'prev') pbShow(pb.i - 1);
      else if (a === 'next') pbShow(pb.i + 1);
      else if (a === 'play') { if (pb.reduce) { pb.reduce = false; pb.userPaused = false; } else pb.userPaused = !pb.userPaused; }
      else if (a === 'list') pbList(!pb.list);
      pbSchedule();
    });
    el.promos.addEventListener('mouseenter', function () { pb.hover = true; pbSchedule(); });
    el.promos.addEventListener('mouseleave', function () { pb.hover = false; pbSchedule(); });
    el.promos.addEventListener('focusin', function () { pb.focus = true; pbSchedule(); });
    el.promos.addEventListener('focusout', function (e) { if (!e.relatedTarget || !el.promos.contains(e.relatedTarget)) { pb.focus = false; pbSchedule(); } });
    document.addEventListener('visibilitychange', pbSchedule);
    // 휴대폰 밀기: 가로로 40px 넘게 밀면 이전·다음. 세로 스크롤은 그대로 둔다(CSS touch-action: pan-y)
    var tx = null, ty = 0, tdx = 0;
    el.promos.addEventListener('touchstart', function (e) {
      if (pb.list || pb.n < 2 || !e.target.closest('#pbView')) return;
      tx = e.touches[0].clientX; ty = e.touches[0].clientY; tdx = 0;
      pb.hover = true; pbSchedule();
    }, { passive: true });
    el.promos.addEventListener('touchmove', function (e) {
      if (tx == null) return;
      var dx = e.touches[0].clientX - tx, dy = e.touches[0].clientY - ty;
      if (Math.abs(dx) < Math.abs(dy)) return;
      tdx = dx;
      var track = document.getElementById('pbTrack');
      if (track) { track.classList.add('pb-instant'); track.style.transform = 'translateX(calc(' + (-100 * pb.i) + '% + ' + Math.round(dx) + 'px))'; }
    }, { passive: true });
    el.promos.addEventListener('touchend', function () {
      if (tx == null) return;
      var track = document.getElementById('pbTrack');
      if (track) track.classList.remove('pb-instant');
      var d = tdx; tx = null; tdx = 0; pb.hover = false;
      pbShow(d <= -40 ? pb.i + 1 : d >= 40 ? pb.i - 1 : pb.i);
      pbSchedule();
    });
    el.promos.addEventListener('touchcancel', function () { tx = null; tdx = 0; pb.hover = false; pbShow(pb.i); pbSchedule(); });
  }

  function render() {
    sanitize(state);
    model = build(state);
    renderControls();
    renderCards();
    renderExcl();
    renderTable();
    renderFree();
    renderBasis();
    writeHash();
  }

  /* ───────────────────────── 조작 ───────────────────────── */
  function focusTab() { var b = document.getElementById('tab-' + state.tab); if (b) b.focus(); }
  // 탭·음성 종류를 바꾸면 그쪽의 기본 작업으로. 정렬은 사용자가 따로 고른 것(이름·확인일 등)만 유지하고, 기본 정렬이었으면 새 작업의 기본 정렬로
  function switchScope(tab, sub) {
    var keepSort = state.sort !== defaultSort(state) && !/^(unit|qty)/.test(state.sort);
    state.tab = tab; if (sub) state.sub = sub;
    state.task = ''; state.open = [];
    if (!keepSort) state.sort = '';
  }
  function setTab(t, focus) {
    if (t !== state.tab) {
      switchScope(t, null);
      render();
    }
    if (focus) focusTab();
  }
  // 초기화: 지금 보는 탭(음성은 종류까지)은 그대로 두고 검색·결제 등을 처음 상태로, 작업 조건은 ‘전체 조건’, 정렬은 ‘서비스 인기순’
  // (처음 접속 화면은 기본 작업·단가순 그대로 — 초기화만 이 상태로 감)
  function resetAll() {
    var tab = state.tab, sub = state.sub;
    state = defaults();
    state.tab = tab; state.sub = sub; state.task = tab === 'chat' ? '' : ALL_TASK; state.sort = 'pop';
    syncBudgetMode(); // 월 예산도 ‘전체’로
    el.q.value = '';
    render();
    window.scrollTo(0, 0);
    focusTab();
  }

  el.tabs.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-tab]') : null;
    if (b) setTab(b.getAttribute('data-tab'), false);
  });
  el.tabs.addEventListener('keydown', function (e) {
    var i = TABS.indexOf(state.tab), n = null;
    if (e.key === 'ArrowRight') n = (i + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') n = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = TABS.length - 1;
    if (n == null) return;
    e.preventDefault();
    setTab(TABS[n], true);
  });
  el.billing.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-billing]') : null;
    if (!b || b.getAttribute('data-billing') === state.billing) return;
    state.billing = b.getAttribute('data-billing');
    render();
  });
  el.subBar.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-sub]') : null;
    if (!b || b.getAttribute('data-sub') === state.sub) return;
    switchScope(state.tab, b.getAttribute('data-sub'));
    render();
  });
  el.q.addEventListener('input', function () { state.q = el.q.value; state.open = []; render(); });
  el.task.addEventListener('change', function () {
    state.task = el.task.value || ALL_TASK; state.open = [];
    if (hasTask(state)) state.sort = 'unit-asc';
    else if (/^(unit|qty)/.test(state.sort)) state.sort = 'cost-asc';
    render();
  });
  el.sort.addEventListener('change', function () { state.sort = el.sort.value; render(); });
  el.budget.addEventListener('change', function () {
    var v = el.budget.value;
    budgetErr = '';
    state.open = [];
    if (v === 'custom') {
      // 직접 입력: 지금 예산을 칸에 그대로 넣어 두고(바로 고칠 수 있게) 입력 칸으로 이동
      budgetCustom = true;
      el.budgetInput.value = state.budget ? String(state.budget) : '';
      render();
      el.budgetInput.focus();
      return;
    }
    budgetCustom = false;
    state.budget = parseBudget(v);
    render();
  });
  // 직접 입력: 쉼표·공백·‘원’은 무시. 빈 값·0·숫자가 아닌 글자·1억 원 초과는 적용하지 않고(= 전체) 이유를 칸 옆에 보인다
  el.budgetInput.addEventListener('input', function () {
    var s = el.budgetInput.value.replace(/[\s,원₩]/g, '');
    budgetErr = '';
    if (!s) state.budget = 0;
    else if (!/^\d+$/.test(s)) { state.budget = 0; budgetErr = '숫자만 입력하세요'; }
    else if (s.length > 9 || +s > BUDGET_MAX) { state.budget = 0; budgetErr = '1억 원 이하로 입력하세요'; }
    else if (+s < 1) { state.budget = 0; budgetErr = '1원 이상 입력하세요'; }
    else state.budget = +s;
    state.open = [];
    render();
  });
  el.budgetInput.addEventListener('blur', function () { if (!budgetErr) renderBudget(); });
  el.onlyCmp.addEventListener('change', function () { state.only = el.onlyCmp.checked; render(); });
  el.thead.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-sort]') : null;
    if (!b) return;
    var f = b.getAttribute('data-sort'), cur = SORTS[state.sort], dir = cur[0] === f ? -cur[1] : DEFAULT_DIR[f], key = null;
    Object.keys(SORTS).forEach(function (k) { if (SORTS[k][0] === f && SORTS[k][1] === dir) key = k; });
    if (!key) return;
    state.sort = key;
    render();
    var nb = el.thead.querySelector('[data-sort="' + f + '"]');
    if (nb) nb.focus();
  });
  el.tbody.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('button.exp') : null;
    if (!b) return;
    var tr = b.closest('tr'), key = tr.getAttribute('data-key'), i = state.open.indexOf(key), open = i < 0;
    if (open) state.open.push(key); else state.open.splice(i, 1);
    var d = document.getElementById(b.getAttribute('aria-controls')), row = model.byKey[key];
    if (d) {
      d.firstChild.innerHTML = open && row ? detailHtml(row) : '';
      d.hidden = !open;
    }
    b.setAttribute('aria-expanded', open ? 'true' : 'false');
    b.querySelector('.ico').textContent = open ? '▾' : '▸';
    b.querySelector('.sr-only').textContent = (row ? row.svc.name + ' ' + row.plan.name + ' ' : '') + '상세 ' + (open ? '접기' : '펼치기');
    writeHash();
  });
  app.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!b) return;
    var act = b.getAttribute('data-act');
    if (act === 'reset') resetAll();
    else if (act === 'budget-all') {
      state.budget = 0; budgetCustom = false; budgetErr = ''; state.open = [];
      render();
      el.budget.focus();
    } else if (act === 'show-free') {
      state.free = true; renderFree(); writeHash();
      el.free.scrollIntoView({ block: 'start' }); el.free.focus({ preventScroll: true });
    } else if (act === 'focus-task') el.task.focus();
    else if (act === 'goto-table') { el.results.scrollIntoView({ block: 'start' }); el.tableWrap.focus({ preventScroll: true }); }
    else if (act === 'goto-tab') {
      switchScope(b.getAttribute('data-tab'), b.getAttribute('data-sub') || null);
      render(); focusTab();
    }
  });
  el.freeBtn.addEventListener('click', function () { state.free = !state.free; renderFree(); writeHash(); });
  el.exclBtn.addEventListener('click', function () { state.excl = !state.excl; renderExcl(); writeHash(); });
  el.basisBtn.addEventListener('click', function () { state.basis = !state.basis; renderBasis(); writeHash(); });
  var skip = document.querySelector('a.skip');
  if (skip) skip.addEventListener('click', function (e) {
    e.preventDefault(); // 주소(#)는 화면 상태용이라 건너뛰기 링크가 바꾸지 않게 한다
    el.results.scrollIntoView({ block: 'start' }); el.tableWrap.focus({ preventScroll: true });
  });
  window.addEventListener('pagehide', function () { if (hashTimer) { clearTimeout(hashTimer); flushHash(); } });
  window.addEventListener('hashchange', function () {
    if (hashTimer) { clearTimeout(hashTimer); hashTimer = 0; } // 직접 고친 주소가 대기 중인 동기화에 덮이지 않게
    var cur = curHash();
    if (cur === lastHash) return;
    lastHash = cur;
    if (cur && cur.indexOf('=') < 0) { flushHash(); return; } // 쪽 안 이동(#results 등)은 화면 상태로 읽지 않고 주소만 되돌림
    state = parseHash(); lastTaskHtml = ''; lastSortHtml = '';
    syncBudgetMode();
    render();
  });

  renderStatic();
  renderPromos();
  render();
})();
