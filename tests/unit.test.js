// Модульдік тесттер: core.js және ai.js логикасы (Node.js, node:test)
const test = require('node:test');
const assert = require('node:assert/strict');
const SG = require('../src/core.js');
const AI = require('../src/ai.js');

const at = (hhmm) => { const d = new Date('2026-12-07T00:00:00'); const [h, m] = hhmm.split(':'); d.setHours(+h, +m, 0, 0); return d.getTime(); };
const mk = (t = '18:30') => SG.createState({ clock: at(t) });
const run = (st, sec) => { for (let i = 0; i < sec; i++) SG.step(st, 1); };

test('1. Бастапқы күй: қақпа жабық, ескерту жоқ, 12 ереже', () => {
  const st = mk();
  assert.equal(st.gate.pos, 0);
  assert.equal(SG.activeAlarms(st).length, 0);
  assert.equal(st.rules.length, 12);
});

test('2. Қақпа ≈12 секундта толық ашылады және цикл есептеледі', () => {
  const st = mk();
  SG.command(st, 'gate_open');
  run(st, 12);
  assert.equal(st.gate.pos, 100);
  SG.command(st, 'gate_close');
  run(st, 13);
  assert.equal(st.gate.pos, 0);
  assert.equal(st.gate.cycles, 1841);
});

test('3. CO гистерезисі: 35 ppm-де желдеткіш қосылады, 25-тен төмен түскенде ғана өшеді', () => {
  const st = mk();
  st.s.co = 36; SG.step(st, 1);
  assert.equal(st.flags.co_vent, true);
  assert.equal(st.fan.speed, 100);
  st.s.co = 30; SG.step(st, 0.1);
  assert.equal(st.flags.co_vent, true, '30 ppm — әлі де белсенді');
  st.s.co = 24; SG.step(st, 0.1);
  assert.equal(st.flags.co_vent, false);
});

test('4. Авто режим: қозғалтқыш іште — желдеткіш CO-ны 100 ppm-ге жеткізбейді', () => {
  const st = mk();
  SG.runScenario(st, 'co_auto');
  let max = 0; for (let i = 0; i < 600; i++) { SG.step(st, 1); max = Math.max(max, st.s.co); }
  assert.ok(st.flags.co_vent);
  assert.ok(max < 100, 'max CO = ' + max.toFixed(1));
  assert.ok(!st.flags.co_crit);
});

test('5. Қолмен режим: CO 100 ppm-де қауіпсіздік блоктауы қақпаны 30 %-ға ашады', () => {
  const st = mk();
  SG.runScenario(st, 'co_manual');
  run(st, 200);
  assert.ok(st.flags.co_crit, 'co_crit белсенді');
  assert.ok(st.gate.target >= 30);
  assert.ok(SG.activeAlarms(st).some((a) => a.ruleId === 'co_crit' && a.sev === 'crit'));
  assert.equal(st.siren.on, true);
});

test('6. CO қауіпті кезде қақпаны жабу командасы қабылданбайды (валидатор)', () => {
  const st = mk();
  st.flags.co_crit = true;
  const r = SG.command(st, 'gate_close', null, 'ai');
  assert.equal(r.ok, false);
});

test('7. Өрт: зарядтау мен жылытқыш өшеді, қақпа ашылады, желдеткіш бұғатталады', () => {
  const st = mk('23:30');
  SG.runScenario(st, 'fire');
  run(st, 15);
  assert.ok(st.flags.smoke);
  assert.equal(st.charger.power, 0);
  assert.equal(st.heater.on, false);
  assert.equal(st.fan.speed, 0);
  assert.equal(st.gate.target, 100);
});

test('8. Су ағуы: клапан автоматты жабылады, су деңгейі өспейді', () => {
  const st = mk();
  SG.runScenario(st, 'leak');
  run(st, 10);
  assert.equal(st.valve.open, false);
  const w = st.s.water; run(st, 20);
  assert.ok(st.s.water <= w);
  assert.equal(SG.command(st, 'valve_open').ok, false, 'ақау жойылмай клапан ашылмайды');
});

test('9. Аяздан қорғау Қолмен режимде де жылытқышты қосады', () => {
  const st = mk();
  SG.command(st, 'mode', 'manual');
  st.s.temp = 2.5; SG.step(st, 1);
  assert.ok(st.flags.frost);
  assert.equal(st.heater.on, true);
});

test('10. Фотодатчик: жабылып жатқан қақпа кедергіде кері ашылады', () => {
  const st = mk();
  st.gate.pos = 60; st.gate.target = 0; st.faults.obstacle = true;
  SG.step(st, 1);
  assert.equal(st.gate.target, 100);
  assert.ok(SG.activeAlarms(st).some((a) => a.ruleId === 'obstacle'));
});

test('11. ANPR: иесінің көлігі танылып, қақпа ашылады және көлік тұраққа қойылады', () => {
  const st = mk();
  SG.runScenario(st, 'arrive');
  run(st, 40);
  assert.equal(st.lastScan.plate, '777 AAA 02');
  assert.ok(st.lastScan.match);
  assert.equal(st.car.state, 'parked');
  assert.ok(st.s.dist < 50);
  run(st, 60);
  assert.equal(st.gate.pos, 0, 'қақпа автоматты жабылды');
});

test('12. Бөгде көлік: рұқсат сұралады, бас тартса кетеді', () => {
  const st = mk();
  SG.runScenario(st, 'visitor');
  run(st, 15);
  assert.ok(st.pending);
  assert.equal(st.gate.pos, 0);
  SG.command(st, 'deny_visitor');
  assert.equal(st.pending, null);
  assert.equal(st.access[0].ok, false);
});

test('13. Қонақ рұқсаты мерзімі ішінде жұмыс істейді, өткен соң — жоқ', () => {
  const st = mk();
  SG.command(st, 'guest_add', { plate: '512 kza 02', hours: 2 });
  assert.equal(SG.lookupPlate(st, '512KZA02').kind, 'guest');
  st.clock += 3 * 3600e3;
  assert.equal(SG.lookupPlate(st, '512KZA02'), null);
});

test('14. Күзет: PIN қате болса өшпейді, дұрыс болса өшеді', () => {
  const st = mk();
  SG.command(st, 'arm');
  assert.equal(SG.command(st, 'disarm', '0000').ok, false);
  assert.equal(st.armed, true);
  assert.equal(SG.command(st, 'disarm', '1234').ok, true);
  assert.equal(st.armed, false);
});

test('15. Күзет қосулы кезде қозғалыс — апаттық дабыл', () => {
  const st = mk();
  SG.runScenario(st, 'intrusion');
  SG.step(st, 1);
  assert.ok(SG.activeAlarms(st).some((a) => a.ruleId === 'intrusion' && a.sev === 'crit'));
  assert.equal(st.light.on, true);
});

test('16. Жүктеме теңгерімі: жалпы қуат 9 кВт шегінен аспайды', () => {
  const st = mk();
  SG.runScenario(st, 'peak');
  let max = 0; for (let i = 0; i < 120; i++) { SG.step(st, 1); max = Math.max(max, st.s.power); }
  assert.ok(max <= 9.0 + 1e-9, 'max = ' + max.toFixed(2));
  assert.ok(st.charger.power > 0 && st.charger.limited);
});

test('17. Ақылды зарядтау: күндіз күтеді, 23:00-де түнгі тарифпен басталады', () => {
  const st = mk('22:55');
  run(st, 60);
  assert.equal(st.charger.power, 0);
  run(st, 300);
  assert.ok(st.charger.power > 0, 'түнгі тарифте зарядталады');
});

test('18. Кету уақытына үлгермесе, күндіз де зарядтайды (дедлайн)', () => {
  const st = mk('15:00');
  SG.command(st, 'charge_departure', '15:30');
  st.car.soc = 20;
  SG.step(st, 1);
  assert.ok(st.charger.power > 0);
  assert.match(SG.chargePlan(st).why, /үлгеру/);
});

test('19. Энергия тарифке сай есептеледі (түнгі тариф арзан)', () => {
  assert.equal(SG.util.tariff(at('23:30')), SG.CFG.tariffNight);
  assert.equal(SG.util.tariff(at('12:00')), SG.CFG.tariffDay);
  const st = mk('12:00');
  SG.command(st, 'heater_on');
  run(st, 3600);
  assert.ok(st.energy.kwh > 1 && st.energy.cost > 20);
});

test('20. Сақтау және қалпына келтіру (localStorage пішімі)', () => {
  const st = mk();
  st.rules.find((r) => r.id === 'co_vent').on = 40;
  SG.command(st, 'whitelist_add', { plate: '100 ABC 01', owner: 'Тест' });
  const json = SG.serialize(st);
  const st2 = mk();
  assert.ok(SG.restore(st2, json));
  assert.equal(st2.rules.find((r) => r.id === 'co_vent').on, 40);
  assert.equal(st2.whitelist.length, 3);
  assert.equal(SG.restore(st2, '{бұзылған'), false);
});

test('21. ИИ: ниетті анықтау (қазақша және орысша)', () => {
  assert.equal(AI.parse('қақпаны аш').cmd, 'gate_open');
  assert.equal(AI.parse('открой ворота').cmd, 'gate_open');
  assert.equal(AI.parse('қақпа ашық па?').intent, 'q_gate');
  assert.equal(AI.parse('жылытуды 15 градусқа қой').cmd, 'heater_set');
  assert.equal(AI.parse('зарядтау қашан толады?').intent, 'charge_plan');
  assert.equal(AI.parse('күзетті өшір').intent, 'need_pin');
});

test('22. ИИ: бір сөйлемдегі екі команда орындалады', () => {
  const st = mk();
  SG.command(st, 'light_on'); SG.command(st, 'gate_open');
  const r = AI.reply(st, 'қақпаны жауып, жарықты өшір');
  assert.equal(r.actions.length, 2);
  assert.ok(r.actions.every((a) => a.ok));
  assert.equal(st.gate.target, 0);
  assert.equal(st.light.user, false);
});

test('23. ИИ: күзетті өшіру PIN сұрайды, PIN-ді болжамайды', () => {
  const st = mk(); SG.command(st, 'arm');
  const r1 = AI.reply(st, 'күзетті өшір');
  assert.ok(r1.ctx.awaitPin);
  assert.equal(st.armed, true);
  AI.reply(st, '1234', r1.ctx);
  assert.equal(st.armed, false);
});

test('24. ИИ: жылытқыш ақауын модель арқылы анықтайды, жалған дабыл бермейді', () => {
  const ok = mk(); run(ok, 300);
  assert.equal(AI.heaterDiagnosis(ok), null, 'қалыпты жағдайда ақау жоқ');
  const st = mk(); SG.runScenario(st, 'frost'); run(st, 300);
  const d = AI.heaterDiagnosis(st);
  assert.ok(d && d.conf > 0.8);
  // ашық қақпа кезінде де жалған дабыл жоқ
  const g = mk(); SG.runScenario(g, 'arrive'); run(g, 160);
  assert.equal(AI.heaterDiagnosis(g), null);
});

test('25. ИИ: қақпа моторының тозуын регрессиямен болжайды', () => {
  const st = mk();
  const p = AI.predictGate(st);
  assert.ok(p.slope > 0 && p.r2 > 0.5);
  assert.ok(p.cyclesLeft > 1000 && isFinite(p.days));
  const lr = AI.linreg([1, 2, 3, 4], [3, 5, 7, 9]);
  assert.ok(Math.abs(lr.a - 2) < 1e-9 && Math.abs(lr.b - 1) < 1e-9 && Math.abs(lr.r2 - 1) < 1e-9);
});
