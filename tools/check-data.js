// 데이터 점검: node tools/check-data.js [YYYY-MM-DD]
// data/fx.js, data/promos.js, data/popularity.js 가 엄격한 JSON 형식인지, 필드가 맞는지 확인하고 오늘 화면에 나올 프로모션을 출력합니다.
// 문제가 있으면 종료 코드 1. 외부 패키지·네트워크를 쓰지 않습니다.
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const errors = [];

function readJson(file, name) {
  const s = fs.readFileSync(path.join(root, file), 'utf8');
  const marker = 'window.' + name + ' = ';
  const i = s.lastIndexOf(marker);
  if (i < 0) { errors.push(file + ': "' + marker + '" 줄이 없음'); return null; }
  const body = s.slice(i + marker.length).trim().replace(/;$/, '');
  try { return JSON.parse(body); } catch (e) { errors.push(file + ': JSON 형식 오류 — ' + e.message); return null; }
}

const services = (() => {
  const s = fs.readFileSync(path.join(root, 'data.js'), 'utf8');
  return new Set([...s.matchAll(/\{ id: '([a-z0-9-]+)', name: /g)].map(m => m[1]));
})();

const today = process.argv[2] || new Date().toISOString().slice(0, 10);

const fx = readJson('data/fx.js', 'AI_FX');
if (fx) {
  if (typeof fx.usdKrw !== 'number' || !(fx.usdKrw > 500 && fx.usdKrw < 3000)) errors.push('fx.usdKrw 이상: ' + fx.usdKrw);
  if (!DATE.test(fx.date || '')) errors.push('fx.date 형식 오류');
  if (!DATE.test(fx.checkedAt || '')) errors.push('fx.checkedAt 형식 오류');
  if (!/^https:\/\//.test(fx.sourceUrl || '')) errors.push('fx.sourceUrl 은 https 링크');
  if (!fx.source) errors.push('fx.source 비어 있음');
  console.log('환율: 1달러 = ' + fx.usdKrw + '원 (기준일 ' + fx.date + ', 확인일 ' + fx.checkedAt + ')');
}

const P = readJson('data/promos.js', 'AI_PROMOS');
if (P) {
  if (!DATE.test(P.updatedAt || '')) errors.push('promos.updatedAt 형식 오류');
  if (!Array.isArray(P.promos)) errors.push('promos.promos 는 배열');
  const keys = ['service', 'title', 'summary', 'start', 'end', 'sourceUrl', 'checkedAt'];
  (P.promos || []).forEach((x, n) => {
    const at = 'promos[' + n + '] ';
    keys.forEach(k => { if (typeof x[k] !== 'string') errors.push(at + k + ' 없음(모르면 "")'); });
    Object.keys(x).forEach(k => { if (!keys.includes(k)) errors.push(at + '알 수 없는 필드 ' + k); });
    if (!services.has(x.service)) errors.push(at + '서비스 ID 오류: ' + x.service);
    if (!x.title) errors.push(at + 'title 비어 있음');
    if (x.start && !DATE.test(x.start)) errors.push(at + 'start 형식 오류');
    if (x.end && !DATE.test(x.end)) errors.push(at + 'end 형식 오류');
    if (!/^https:\/\//.test(x.sourceUrl || '')) errors.push(at + 'sourceUrl 은 https 링크');
    if (!DATE.test(x.checkedAt || '')) errors.push(at + 'checkedAt 형식 오류');
  });
  const active = (P.promos || []).filter(x => (!x.start || x.start <= today) && (!x.end || x.end >= today));
  const expired = (P.promos || []).filter(x => x.end && x.end < today);
  console.log('프로모션: 전체 ' + (P.promos || []).length + '건, ' + today + ' 화면 표시 ' + active.length + '건, 종료됨 ' + expired.length + '건');
  active.forEach(x => console.log('  - ' + x.service + ': ' + x.title + ' (' + (x.start || '?') + ' ~ ' + (x.end || '?') + ')'));
  expired.forEach(x => console.log('  (종료) ' + x.service + ': ' + x.title + ' — ' + x.end));
}

// 행사 배너 순서용 이용자 순위(data/popularity.js): 서비스 ID만, 중복 없이
const R = readJson('data/popularity.js', 'AI_POPULARITY');
if (R) {
  if (!DATE.test(R.checkedAt || '')) errors.push('popularity.checkedAt 형식 오류');
  if (!R.metric) errors.push('popularity.metric 비어 있음');
  if (!Array.isArray(R.order)) errors.push('popularity.order 는 배열');
  else {
    const seen = new Set();
    R.order.forEach(id => {
      if (!services.has(id)) errors.push('popularity.order 서비스 ID 오류: ' + id);
      if (seen.has(id)) errors.push('popularity.order 중복: ' + id);
      seen.add(id);
    });
    const missing = [...services].filter(id => !seen.has(id));
    console.log('이용자 순위: ' + R.order.length + '개 서비스 (' + R.checkedAt + ' 확인)' + (missing.length ? ', 순위 없음(배너 맨 뒤): ' + missing.join(', ') : ''));
  }
}

if (errors.length) { console.error('문제 ' + errors.length + '건:\n  ' + errors.join('\n  ')); process.exit(1); }
console.log('문제 0건');
