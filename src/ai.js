/* =====================================================================
 * ai.js — «Гараж-ИИ» көмекшісі.
 *  1) Жергілікті ИИ (интернетсіз): қазақ/орыс тіліндегі сөйлемді талдау
 *     (ниетті анықтау), команданы орындау, сұраққа жауап беру.
 *  2) Талдау модульдері: мотор тозуын болжау (сызықтық регрессия),
 *     аномалияны анықтау (z-баға), жылытқыш ақауын модель арқылы табу,
 *     ақылды зарядтау кеңесі, энергия болжамы, күндізгі есеп.
 *  3) Бұлттық режим (міндетті емес): Claude API — сол командалар арқылы.
 * Барлық команда core.js ішіндегі бірыңғай қауіпсіздік валидаторынан өтеді.
 * ===================================================================== */
(function (root, factory) {
  const api = factory(root.SG || (typeof require === 'function' ? require('./core.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SGAI = api;
})(typeof self !== 'undefined' ? self : this, function (SG) {
  'use strict';
  const U = SG.util;
  const f1 = (v) => (Math.round(v * 10) / 10).toString().replace('.', ',');
  const f2 = (v) => v.toFixed(2).replace('.', ',');
  const f0 = (v) => Math.round(v).toLocaleString('ru-RU').replace(/ /g, ' ');

  /* ---------- Статистика ---------- */
  function linreg(xs, ys) {
    const n = xs.length; if (n < 2) return { a: 0, b: ys[0] || 0, r2: 0 };
    let sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0;
    for (let i = 0; i < n; i++) { sx += xs[i]; sy += ys[i]; sxx += xs[i] * xs[i]; sxy += xs[i] * ys[i]; syy += ys[i] * ys[i]; }
    const den = n * sxx - sx * sx;
    const a = den ? (n * sxy - sx * sy) / den : 0;
    const b = (sy - a * sx) / n;
    const rden = Math.sqrt(den * (n * syy - sy * sy));
    const r = rden ? (n * sxy - sx * sy) / rden : 0;
    return { a, b, r2: r * r };
  }
  function zscore(arr) {
    if (arr.length < 8) return 0;
    const base = arr.slice(0, -1);
    const m = base.reduce((s, v) => s + v, 0) / base.length;
    const sd = Math.sqrt(base.reduce((s, v) => s + (v - m) ** 2, 0) / base.length) || 1e-6;
    return (arr[arr.length - 1] - m) / sd;
  }

  /* ---------- Болжамды қызмет көрсету: қақпа моторы ---------- */
  const CURRENT_LIMIT = 1.8; // А — осы токтан кейін мотор/серіппе қызмет көрсетуді қажет етеді
  function predictGate(st) {
    const log = st.gateLog.slice(-200);
    const reg = linreg(log.map((p) => p.c), log.map((p) => p.i));
    const now = st.gate.cycles;
    const cur = reg.a * now + reg.b;
    const left = reg.a > 1e-7 ? Math.max(0, (CURRENT_LIMIT - cur) / reg.a) : Infinity;
    const perDay = 6;
    return { slope: reg.a, intercept: reg.b, r2: reg.r2, current: cur, cyclesLeft: left, days: left / perDay, limit: CURRENT_LIMIT, n: log.length };
  }

  /* ---------- Жылытқыш ақауын модель арқылы анықтау ----------
   * Жылытқыш қосулы болса, модель бойынша температура өсуі керек.
   * Нақты өзгеріс күтілгеннен әлдеқайда төмен болса — ақау. */
  function heaterDiagnosis(st) {
    const h = st.hist.slice(-24); // соңғы ~2 минут (виртуалды)
    if (h.length < 12) return null;
    const on = h.filter((x) => x.heat).length / h.length;
    if (on < 0.9) return null;
    const dtSec = (h[h.length - 1].t - h[0].t) / 1000;
    if (dtSec <= 0) return null;
    const actual = (h[h.length - 1].temp - h[0].temp) / dtSec;
    const C = SG.CFG;
    // Модель: күтілетін dT/dt = жылытқыш − (қабырға + ашық қақпа) шығыны + қозғалтқыш жылуы
    const expected = h.reduce((acc, x) => acc + C.heaterGain - (C.heatLoss + (x.g || 0) * C.heatGate) * (x.temp - x.out) + (x.e ? C.engineHeat : 0), 0) / h.length;
    if (actual < expected - 0.006) return { actual, expected, conf: Math.min(0.99, 0.6 + (expected - actual) * 40) };
    return null;
  }

  /* ---------- Түсініктер (insights) ---------- */
  function insights(st) {
    const out = [];
    const s = st.s;
    const diag = heaterDiagnosis(st);
    if (diag) out.push({ sev: 'crit', icon: 'flame', title: 'Жылытқыш ақаулы болуы мүмкін',
      text: 'Жылытқыш қосулы, бірақ температура ' + (diag.actual * 60 >= 0 ? 'өспей' : 'төмендеп') + ' тұр: ' + f1(diag.actual * 60) + ' °C/мин (модель бойынша күтілгені ' + (diag.expected >= 0 ? '+' : '') + f1(diag.expected * 60) + '). Ықтималдық ' + Math.round(diag.conf * 100) + ' %.' });
    const cp = SG.chargePlan(st);
    if (st.car.state === 'parked' && cp.needKWh > 0.2 && st.charger.mode !== 'off') {
      out.push({ sev: 'info', icon: 'bolt', title: 'Ақылды зарядтау жоспары',
        text: (cp.chargeNow ? 'Қазір зарядталуда' : U.hhmm(cp.start) + '-да басталады') + ', ' + U.hhmm(cp.finish) + '-ға дейін ' + st.charger.target + ' %. Түнгі тарифпен ~' + f0(cp.costNight) + ' ₸ (күндіз ' + f0(cp.costDay) + ' ₸).' });
    }
    const pg = predictGate(st);
    if (isFinite(pg.days)) {
      const sev = pg.days < 30 ? 'warn' : 'info';
      out.push({ sev, icon: 'gear', title: 'Қақпа моторы: болжам',
        text: 'Ток ' + f2(pg.current) + ' А, шегі ' + f1(pg.limit) + ' А. Регрессия бойынша қызмет көрсетуге ~' + f0(pg.cyclesLeft) + ' цикл (≈' + f0(pg.days) + ' күн) қалды.' });
    }
    const pw = zscore(st.hist.slice(-40).map((x) => x.p));
    if (pw > 3) out.push({ sev: 'warn', icon: 'pulse', title: 'Қуат аномалиясы', text: 'Тұтыну әдеттегіден күрт өсті (z = ' + f1(pw) + '). Қай құрылғы қосылғанын тексеріңіз.' });
    if (s.hum > 70) out.push({ sev: 'warn', icon: 'drop', title: 'Коррозия қаупі', text: 'Ылғалдылық ' + Math.round(s.hum) + ' %. Көліктен еріген қар буланып жатыр — желдету ұсынылады.' });
    if (st.out.temp <= -20) out.push({ sev: 'info', icon: 'snow', title: 'Қатты аяз', text: 'Сыртта ' + f1(st.out.temp) + ' °C. Кетер алдында 30 мин бұрын жылытуды күшейтуді ұсынамын.' });
    const hr = new Date(st.clock).getHours();
    if (!st.armed && (hr >= 23 || hr < 6) && st.car.state !== 'arriving') out.push({ sev: 'info', icon: 'shield', title: 'Түн, күзет өшірулі', text: '«Күзетті қос» деп жазсаңыз, қосамын.' });
    if (st.gate.pos > 50 && st.out.temp < -5) out.push({ sev: 'info', icon: 'gate', title: 'Жылу шығыны', text: 'Қақпа ашық: сыртта ' + f1(st.out.temp) + ' °C. Әр минутта ~' + f1(SG.CFG.heatGate * (s.temp - st.out.temp) * 60) + ' °C жоғалады.' });
    const proj = energyForecast(st);
    out.push({ sev: 'info', icon: 'chart', title: 'Энергия болжамы', text: 'Бүгін: ' + f1(st.energy.kwh) + ' кВт·сағ (' + f0(st.energy.cost) + ' ₸). Тәулік соңына болжам ~' + f1(proj.kwh) + ' кВт·сағ.' });
    return out;
  }
  function energyForecast(st) {
    const d = new Date(st.clock);
    const hNow = d.getHours() + d.getMinutes() / 60;
    const base = 0.12 + (st.heater.on ? 1 : 0.6) * 0.8; // орташа фондық тұтыну
    const cp = SG.chargePlan(st);
    const kwh = st.energy.kwh + base * (24 - hNow) + (st.car.state === 'parked' ? cp.needKWh : 0);
    return { kwh };
  }

  function statusText(st) {
    const s = st.s;
    const g = st.gate.pos < 1 ? 'жабық' : st.gate.pos > 99 ? 'ашық' : Math.round(st.gate.pos) + ' % ашық';
    const al = SG.activeAlarms(st);
    const lines = [
      'Гаражда ' + f1(s.temp) + ' °C (сыртта ' + f1(st.out.temp) + ' °C), ылғалдылық ' + Math.round(s.hum) + ' %, CO ' + Math.round(s.co) + ' ppm.',
      'Қақпа ' + g + ', жарық ' + (st.light.on ? 'қосулы' : 'өшірулі') + ', жылытқыш ' + (st.heater.on ? 'қосулы' : 'өшірулі') + ', күзет ' + (st.armed ? 'қосулы' : 'өшірулі') + '.',
      st.car.state === 'parked' ? 'Көлік гаражда, заряд ' + Math.round(st.car.soc) + ' % (' + st.charger.reason.toLowerCase() + ').' : st.car.state === 'away' ? 'Көлік гаражда жоқ.' : 'Көлік қозғалыста.',
      'Қуат ' + f1(s.power) + ' кВт, бүгін ' + f1(st.energy.kwh) + ' кВт·сағ ≈ ' + f0(st.energy.cost) + ' ₸.',
      al.length ? 'Белсенді ескерту: ' + al.map((a) => a.title).join('; ') + '.' : 'Белсенді ескерту жоқ.',
    ];
    const crit = insights(st).filter((x) => x.sev === 'crit');
    if (crit.length) lines.push('⚠️ ИИ анықтады: ' + crit.map((x) => x.title + ' — ' + x.text).join(' '));
    return lines.join('\n');
  }

  function dailyReport(st) {
    const ev = st.events.filter((e) => e.ts > st.clock - 24 * 3600e3);
    const crit = ev.filter((e) => e.sev === 'crit').length, warn = ev.filter((e) => e.sev === 'warn').length;
    const bd = st.energy.byDevice;
    const top = Object.entries(bd).sort((a, b) => b[1] - a[1])[0];
    const names = { base: 'фондық жүктеме', light: 'жарық', fan: 'желдеткіш', heater: 'жылытқыш', gate: 'қақпа', charger: 'зарядтау' };
    const pg = predictGate(st);
    const hs = st.hist; const temps = hs.map((h) => h.temp);
    return [
      '📋 Күндізгі есеп (' + U.hhmm(st.clock) + ')',
      '• Энергия: ' + f1(st.energy.kwh) + ' кВт·сағ, ' + f0(st.energy.cost) + ' ₸. Ең көп тұтынған: ' + (top ? names[top[0]] + ' (' + f1(top[1]) + ' кВт·сағ)' : '—') + '.',
      '• Температура: ' + (temps.length ? f1(Math.min(...temps)) + '…' + f1(Math.max(...temps)) + ' °C' : '—') + ', CO ең жоғары: ' + (hs.length ? Math.round(Math.max(...hs.map((h) => h.co))) : 0) + ' ppm.',
      '• Оқиғалар: ' + ev.length + ' (апат ' + crit + ', ескерту ' + warn + '). Кіру: ' + st.access.length + ' рет.',
      '• Қақпа: ' + st.gate.cycles + ' цикл, мотор тогы ' + f2(pg.current) + ' А.',
      '• Кеңес: ' + (st.charger.mode === 'now' ? 'зарядтауды «ақылды» режимге ауыстырсаңыз, түнгі тарифпен үнемдейсіз.' : crit ? 'апаттық оқиғалар болды — журналды тексеріңіз.' : 'жүйе қалыпты жұмыс істеді.'),
    ].join('\n');
  }

  /* ---------- Табиғи тілді талдау (NLU) ---------- */
  function norm(t) {
    return ' ' + String(t || '').toLowerCase().replace(/ё/g, 'е').replace(/[.,!;:()«»"]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
  }
  const has = (t, arr) => arr.some((w) => t.includes(w));
  const W = {
    gate: ['қақпа', 'какпа', 'ворот', 'gate', 'гараж есі', 'есікті'],
    open: [' аш', 'ашып', 'ашшы', 'ашыңыз', 'ашу ', 'открой', 'открыть', 'open'],
    close: [' жап', 'жауып', 'жабыңыз', 'жабу ', 'закрой', 'закрыть', 'close'],
    stop: ['тоқтат', 'стоп', 'stop', 'останов'],
    light: ['жарық', 'шам', 'свет', 'light'],
    on: [' қос', 'қосып', 'қосшы', 'қосыңыз', 'қосу', 'включ', ' on ', 'жақ'],
    off: ['өшір', 'сөндір', 'өшіріп', 'выключ', ' off ', 'отключ'],
    fan: ['желдет', 'вентил', ' fan', 'сорғыш'],
    heater: ['жылыт', 'жылу', 'обогрев', 'отоплен', 'heater', 'термостат', 'градус'],
    charge: ['заряд', 'charge', 'батарея'],
    security: ['күзет', 'сигнализ', 'охран', 'alarm'],
    question: [' ма ', ' ме ', ' ба ', ' бе ', ' па ', ' пе ', '?', 'қандай', 'қалай', 'неше', 'қанша', 'қашан', 'ли ', 'какой', 'сколько', 'когда'],
    status: ['жағдай', 'статус', 'состоян', 'бәрі', 'не болып', 'хабарла', 'обзор', 'status'],
    co: [' co ', 'угар', 'улы газ', 'көміртегі', ' газ', 'со '],
    temp: ['температур', 'неше градус', 'суық', 'жылы ма', 'холодно', 'тепло'],
    hum: ['ылғал', 'влажн'],
    energy: ['энерг', 'электр', 'шығын', 'теңге', 'тенге', '₸', 'төле', 'расход', 'стоим', 'тариф', 'қуат'],
    report: ['есеп', 'отчет', 'report', 'қорытынды'],
    advice: ['кеңес', 'ұсыныс', 'совет', 'үнемде', 'оптимизац'],
    maint: ['жөндеу', 'техникалық', 'мотор', 'қызмет көрсет', 'тозу', 'ремонт', 'обслуж'],
    mode: ['режим', 'mode'],
    leaving: ['кеттім', 'кетіп бара', 'үйден шық', 'ухожу', 'уезжаю', 'кетемін'],
    arriving: ['келе жатыр', 'келемін', 'келдім', 'жақында кел', 'еду домой', 'приеду'],
    why: ['неге', 'почему', 'не болды', 'дабыл', 'ескерту', 'что случилось', 'себеп'],
    guest: ['қонақ', 'гость', 'guest'],
    help: ['көмек', 'не істей ала', 'help', 'помощ', 'мүмкіндік', 'қандай команда'],
    hello: ['сәлем', 'салем', 'привет', 'hello', 'сәлеметсіз', 'здравств', 'қайырлы'],
    thanks: ['рахмет', 'рақмет', 'спасибо', 'thanks', 'көп рахмет'],
    valve: ['клапан', 'кран', ' су ', 'вода'],
    siren: ['сирена', 'дыбыс', 'шу'],
    engine: ['қозғалтқыш', 'двигател', 'мотор өшір', 'engine'],
    plan: ['қашан толады', 'қашан бітеді', 'когда заряд', 'жоспар', 'план'],
  };

  // Бір сөйлемде бірнеше команда болуы мүмкін: «қақпаны жап және жарықты өшір»
  function splitClauses(text) {
    return String(text).split(/,|;| және | мен | и | then | сосын | содан кейін /i).map((x) => x.trim()).filter(Boolean);
  }

  function parse(text, ctx = {}) {
    const t = norm(text);
    const isQ = has(t, W.question);
    const num = (t.match(/(-?\d+(?:[.,]\d+)?)/) || [])[1];
    const n = num != null ? parseFloat(num.replace(',', '.')) : null;
    const plateM = text.toUpperCase().replace(/\s+/g, ' ').match(/(\d{3})\s?([A-ZА-Я]{2,3})\s?(\d{2})/);
    const pinM = t.match(/\b(\d{4})\b/);

    if (ctx.awaitPin) {
      if (pinM) return { intent: 'cmd', cmd: 'disarm', arg: pinM[1] };
      if (has(t, ['бас тарт', 'отмена', 'жоқ', 'cancel'])) return { intent: 'cancel' };
    }
    if (has(t, W.hello) && t.length < 30) return { intent: 'hello' };
    if (has(t, W.thanks) && t.length < 30) return { intent: 'thanks' };
    if (has(t, W.help)) return { intent: 'help' };
    if (has(t, W.leaving)) return { intent: 'scene_leave' };
    if (has(t, W.arriving)) return { intent: 'scene_arrive' };
    if (has(t, W.report)) return { intent: 'report' };
    if (has(t, W.guest) && plateM) {
      const hrs = (t.match(/(\d+(?:[.,]\d+)?)\s*(сағ|час|h|ч)/) || [])[1];
      return { intent: 'cmd', cmd: 'guest_add', arg: { plate: plateM[1] + plateM[2] + plateM[3], hours: hrs ? parseFloat(hrs.replace(',', '.')) : 2 } };
    }
    if (has(t, W.guest)) return { intent: 'guest_help' };
    if (has(t, W.mode)) {
      if (has(t, ['авто', 'auto'])) return { intent: 'cmd', cmd: 'mode', arg: 'auto' };
      if (has(t, ['қолмен', 'ручн', 'manual'])) return { intent: 'cmd', cmd: 'mode', arg: 'manual' };
      if (has(t, ['үнем', 'эко', 'eco'])) return { intent: 'cmd', cmd: 'mode', arg: 'eco' };
      if (has(t, ['кетіп', 'away', 'отъезд'])) return { intent: 'cmd', cmd: 'mode', arg: 'away' };
      return { intent: 'mode_info' };
    }
    if (has(t, W.why) && !has(t, W.security)) return { intent: 'why' };
    if (has(t, W.plan)) return { intent: 'charge_plan' };

    const verbOn = has(t, W.on), verbOff = has(t, W.off);
    if (has(t, W.gate)) {
      if (isQ && !has(t, ['ашып бер', 'жауып таста'])) return { intent: 'q_gate' };
      if (has(t, W.stop)) return { intent: 'cmd', cmd: 'gate_stop' };
      if (has(t, W.close)) return { intent: 'cmd', cmd: 'gate_close' };
      if (n != null && has(t, ['%', 'пайыз', 'процент'])) return { intent: 'cmd', cmd: 'gate_set', arg: n };
      if (has(t, W.open)) return { intent: 'cmd', cmd: 'gate_open' };
      return { intent: 'q_gate' };
    }
    if (has(t, W.security)) {
      if (verbOff) return { intent: 'need_pin', pin: pinM ? pinM[1] : null };
      if (verbOn) return { intent: 'cmd', cmd: 'arm' };
      return { intent: 'q_security' };
    }
    if (has(t, W.charge)) {
      if (isQ && !verbOn && !verbOff) return { intent: 'charge_plan' };
      if (has(t, ['ақылды', 'түнгі', 'smart', 'умн', 'ночн'])) return { intent: 'cmd', cmd: 'charge_smart' };
      if (n != null && has(t, ['%', 'пайыз', 'процент', 'дейін', 'до '])) return { intent: 'cmd', cmd: 'charge_target', arg: n };
      if (verbOff || has(t, W.stop)) return { intent: 'cmd', cmd: 'charge_off' };
      if (verbOn || has(t, ['баста', 'начн', 'дереу', 'қазір'])) return { intent: 'cmd', cmd: 'charge_now' };
      return { intent: 'charge_plan' };
    }
    if (has(t, W.light)) {
      if (verbOff) return { intent: 'cmd', cmd: 'light_off' };
      if (verbOn) return { intent: 'cmd', cmd: 'light_on' };
      return { intent: 'q_status' };
    }
    if (has(t, W.fan)) {
      if (verbOff) return { intent: 'cmd', cmd: 'fan_off' };
      if (n != null) return { intent: 'cmd', cmd: 'fan_set', arg: n };
      if (verbOn) return { intent: 'cmd', cmd: 'fan_on' };
      return { intent: 'q_air' };
    }
    if (has(t, W.engine) && verbOff) return { intent: 'cmd', cmd: 'engine_off' };
    if (has(t, W.heater)) {
      if (n != null && !isQ) return { intent: 'cmd', cmd: 'heater_set', arg: n };
      if (verbOff) return { intent: 'cmd', cmd: 'heater_off' };
      if (verbOn) return { intent: 'cmd', cmd: 'heater_on' };
      return { intent: 'q_temp' };
    }
    if (has(t, W.valve)) {
      if (has(t, W.close) || verbOff) return { intent: 'cmd', cmd: 'valve_close' };
      if (has(t, W.open) || verbOn) return { intent: 'cmd', cmd: 'valve_open' };
    }
    if (has(t, W.siren) && (verbOff || has(t, W.stop))) return { intent: 'cmd', cmd: 'siren_silence' };
    if (has(t, W.maint)) return { intent: 'maint' };
    if (has(t, W.co)) return { intent: 'q_air' };
    if (has(t, W.hum)) return { intent: 'q_air' };
    if (has(t, W.temp)) return { intent: 'q_temp' };
    if (has(t, W.energy)) return { intent: 'q_energy' };
    if (has(t, W.advice)) return { intent: 'advice' };
    if (has(t, W.status)) return { intent: 'q_status' };
    return { intent: 'unknown' };
  }

  const HELP = [
    'Мен гаражды басқарып, сұрақтарға жауап беремін. Мысалы:',
    '• «Қақпаны аш» / «қақпаны жап» / «қақпаны 30 %-ға аш»',
    '• «Жарықты қос», «желдеткішті 50 %», «жылытуды 15 градусқа қой»',
    '• «Зарядтауды баста», «зарядтауды 90 %-ға дейін», «қашан толады?»',
    '• «Күзетті қос», «күзетті өшір 1234»',
    '• «Қонақ 512 KZA 02 3 сағатқа» — уақытша рұқсат',
    '• «Жағдай қалай?», «неге дабыл?», «күндізгі есеп», «кеңес бер»',
    '• «Мен кеттім» / «үйге келе жатырмын» — сценарийлер',
  ].join('\n');

  /* Негізгі функция: мәтін → жауап (+ орындалған әрекеттер) */
  function reply(st, text, ctx = {}) {
    const clauses = splitClauses(text);
    const parts = []; const actions = []; let newCtx = {};
    for (const cl of (clauses.length ? clauses : [text])) {
      const p = parse(cl, ctx);
      const r = handle(st, p, cl);
      if (r.text) parts.push(r.text);
      if (r.actions) actions.push(...r.actions);
      if (r.ctx) newCtx = r.ctx;
    }
    return { text: parts.join('\n'), actions, ctx: newCtx };
  }

  function exec(st, cmd, arg) {
    const r = SG.command(st, cmd, arg, 'ai');
    return { text: (r.ok ? '✅ ' : '⛔ ') + r.msg + '.', actions: [{ cmd, arg, ok: r.ok }] };
  }

  function handle(st, p, raw) {
    const s = st.s;
    switch (p.intent) {
      case 'hello': return { text: 'Сәлеметсіз бе! Мен — Гараж-ИИ. ' + (SG.activeAlarms(st).length ? 'Назар аударыңыз: белсенді ескерту бар. «Неге дабыл?» деп сұраңыз.' : 'Гаражда бәрі қалыпты. Не істейін?') };
      case 'thanks': return { text: 'Әрқашан көмектесуге дайынмын!' };
      case 'help': return { text: HELP };
      case 'cmd': {
        if (p.cmd === 'gate_open' && st.out.temp < -10 && st.car.state === 'parked' && !SG.activeAlarms(st).length) {
          const r = exec(st, p.cmd, p.arg);
          r.text += ' Сыртта ' + f1(st.out.temp) + ' °C — ' + st.rules.find((x) => x.id === 'autoclose').on + ' секундтан кейін қақпа өзі жабылады.';
          return r;
        }
        return exec(st, p.cmd, p.arg);
      }
      case 'need_pin':
        if (p.pin) return exec(st, 'disarm', p.pin);
        return { text: '🔐 Күзетті өшіру үшін 4 таңбалы PIN-кодты жазыңыз (демо: 1234).', ctx: { awaitPin: true } };
      case 'cancel': return { text: 'Жарайды, бас тарттым.' };
      case 'scene_leave': {
        const out = [];
        if (st.car.state === 'parked') { SG.runScenario(st, 'leave'); out.push('🚗 Қақпаны аштым, жолыңыз болсын!'); }
        SG.command(st, 'light_off', null, 'ai');
        out.push('Көлік шыққан соң қақпа жабылады. Күзетті қосу үшін «кетіп қалдым режимі» деп жазыңыз.');
        return { text: out.join(' '), actions: [{ cmd: 'scene_leave', ok: true }] };
      }
      case 'scene_arrive':
        SG.command(st, 'heater_on', null, 'ai');
        return { text: '🏠 Жақсы! Гаражды жылыта бастадым (15 °C). Камера нөміріңізді танығанда қақпа өзі ашылады.', actions: [{ cmd: 'heater_on', ok: true }] };
      case 'report': return { text: dailyReport(st) };
      case 'q_status': return { text: statusText(st) };
      case 'q_gate': return { text: 'Қақпа ' + (st.gate.pos < 1 ? 'жабық' : st.gate.pos > 99 ? 'толық ашық' : Math.round(st.gate.pos) + ' % ашық') + (s.obstacle ? ', астында кедергі бар' : '') + '. Бүгінге дейін ' + st.gate.cycles + ' цикл.' };
      case 'q_security': return { text: 'Күзет ' + (st.armed ? 'қосулы 🛡️' : 'өшірулі') + '. Режим: ' + SG.MODES[st.mode].name + '.' };
      case 'q_temp': return { text: 'Гаражда ' + f1(s.temp) + ' °C, сыртта ' + f1(st.out.temp) + ' °C. Термостат ' + st.heater.setpoint + ' °C, жылытқыш ' + (st.heater.on ? 'қосулы' : 'өшірулі') + '.' + (s.temp < 5 ? ' ⚠️ Аяздан қорғау шегіне жақын.' : '') };
      case 'q_air': {
        const lvl = s.co < 35 ? 'қалыпты' : s.co < 100 ? 'жоғары' : 'ҚАУІПТІ';
        return { text: 'CO: ' + Math.round(s.co) + ' ppm (' + lvl + '), ылғалдылық ' + Math.round(s.hum) + ' %, түтін ' + Math.round(s.smoke) + ' %. Желдеткіш ' + st.fan.speed + ' %.' + (st.car.engine && st.car.state === 'parked' ? ' ⚠️ Қозғалтқыш іште жұмыс істеп тұр — «қозғалтқышты өшір» деп жазыңыз.' : '') };
      }
      case 'q_energy': {
        const bd = st.energy.byDevice;
        return { text: 'Қазір ' + f1(s.power) + ' кВт. Бүгін ' + f1(st.energy.kwh) + ' кВт·сағ ≈ ' + f0(st.energy.cost) + ' ₸. Үлесі: жылыту ' + f1(bd.heater) + ', зарядтау ' + f1(bd.charger) + ', басқа ' + f1(bd.base + bd.light + bd.fan + bd.gate) + ' кВт·сағ. Тариф қазір ' + U.tariff(st.clock) + ' ₸/кВт·сағ.' };
      }
      case 'charge_plan': {
        if (st.car.state !== 'parked') return { text: 'Көлік гаражда емес, зарядтау мүмкін емес.' };
        const cp = SG.chargePlan(st);
        if (cp.needKWh < 0.05) return { text: 'Батарея ' + Math.round(st.car.soc) + ' % — мақсатқа (' + st.charger.target + ' %) жетті.' };
        return { text: '🔋 Заряд ' + Math.round(st.car.soc) + ' % → ' + st.charger.target + ' %. Қажет ' + f1(cp.needKWh) + ' кВт·сағ, ~' + f1(cp.needH * 60) + ' мин. ' + (cp.chargeNow ? 'Қазір зарядталуда' : 'Басталуы ' + U.hhmm(cp.start)) + ', аяқталуы ~' + U.hhmm(cp.finish) + '. Құны ~' + f0(cp.chargeNow && !U.isNight(st.clock) ? cp.costDay : cp.costNight) + ' ₸. Кету уақыты: ' + st.charger.departure + '.' };
      }
      case 'why': {
        const al = SG.activeAlarms(st);
        const crit = insights(st).filter((x) => x.sev === 'crit');
        if (!al.length && crit.length) return { text: 'Ереже бойынша дабыл әлі жоқ, бірақ ИИ ерте белгі тапты:\n' + crit.map((x) => '• ' + x.title + ': ' + x.text).join('\n') + '\nҰсыныс: шебер шақырыңыз, әзірге қақпаны ашпаңыз.' };
        if (!al.length) return { text: 'Қазір белсенді ескерту жоқ. Соңғы оқиға: ' + (st.events[0] ? st.events[0].title : '—') + '.' };
        return { text: al.map((a) => '• ' + a.text + '.' + explainAlarm(st, a)).join('\n') };
      }
      case 'maint': {
        const pg = predictGate(st);
        return { text: '🔧 Қақпа моторы: ' + st.gate.cycles + ' цикл, орташа ток ' + f2(pg.current) + ' А (шегі ' + f1(pg.limit) + ' А). Соңғы ' + pg.n + ' цикл бойынша регрессия: әр 100 циклде +' + (pg.slope * 100).toFixed(3).replace('.', ',') + ' А. Қызмет көрсетуге ~' + f0(pg.cyclesLeft) + ' цикл (≈' + f0(pg.days) + ' күн) қалды. Сенімділік R² = ' + f2(pg.r2) + '.' };
      }
      case 'advice': {
        const ins = insights(st).slice(0, 3);
        return { text: '💡 ' + ins.map((x) => x.title + ': ' + x.text).join('\n💡 ') };
      }
      case 'mode_info': return { text: 'Режимдер: Авто (барлық ереже), Қолмен (тек қауіпсіздік ережелері), Үнемдеу (термостат 5 °C), Кетіп қалдым (күзет + үнемдеу). Қазір: ' + SG.MODES[st.mode].name + '.' };
      case 'guest_help': return { text: 'Қонаққа рұқсат беру үшін нөмір мен уақытты жазыңыз: «қонақ 512 KZA 02 3 сағатқа».' };
      default:
        return { text: 'Түсінбедім 🤔 «Көмек» деп жазсаңыз, не істей алатынымды көрсетемін. Бұлттық ИИ қосылса (Баптаулар), еркін сұрақтарға да жауап беремін.' };
    }
  }

  function explainAlarm(st, a) {
    const s = st.s;
    if (a.ruleId === 'co_vent' || a.ruleId === 'co_crit') return st.car.engine ? ' Себебі: қозғалтқыш жабық гаражда жұмыс істеп тұр.' : ' Желдету CO-ны азайтып жатыр.';
    if (a.ruleId === 'frost') return heaterDiagnosis(st) ? ' Себебі: жылытқыш ақаулы (қосулы, бірақ жылытпайды). Шебер шақыру керек.' : ' Сыртта ' + f1(st.out.temp) + ' °C.';
    if (a.ruleId === 'smoke') return ' Зарядтау мен жылыту ажыратылды, қақпа ашық.';
    if (a.ruleId === 'water') return ' Клапан жабылды, су тоқтады.';
    if (a.ruleId === 'intrusion') return ' Күзетті өшіру үшін PIN керек.';
    if (a.ruleId === 'humid') return ' Ылғалдылық ' + Math.round(s.hum) + ' %.';
    return '';
  }

  /* ---------- Бұлттық ИИ: Claude API (міндетті емес) ----------
   * Кілт тек осы браузерде сақталады. Модель команданы `garage_command`
   * құралы арқылы сұрайды, ал орындау — сол core.command() валидаторы арқылы. */
  const CLOUD_TOOL = {
    name: 'garage_command',
    description: 'Smart Garage құрылғысына команда жіберу. Нәтижесінде команданың орындалғаны не қауіпсіздік себебімен қабылданбағаны қайтады.',
    strict: true,
    input_schema: {
      type: 'object', additionalProperties: false,
      properties: {
        command: { type: 'string', enum: ['gate_open', 'gate_close', 'gate_stop', 'light_on', 'light_off', 'fan_on', 'fan_off', 'heater_on', 'heater_off', 'heater_set', 'charge_now', 'charge_smart', 'charge_off', 'charge_target', 'arm', 'disarm', 'mode_auto', 'mode_manual', 'mode_eco', 'mode_away', 'valve_open', 'valve_close', 'siren_silence', 'engine_off', 'allow_visitor', 'deny_visitor'] },
        value: { type: 'string', description: 'Қажет болса: температура, пайыз немесе PIN-код. Болмаса бос жол.' },
      },
      required: ['command', 'value'],
    },
  };
  function cloudSnapshot(st) {
    const s = st.s;
    return {
      time: U.hhmm(st.clock), mode: st.mode, armed: st.armed,
      inside_temp_c: +s.temp.toFixed(1), outside_temp_c: st.out.temp, co_ppm: Math.round(s.co), humidity: Math.round(s.hum), smoke_pct: Math.round(s.smoke), water_mm: +s.water.toFixed(1),
      gate_pct: Math.round(st.gate.pos), obstacle: s.obstacle, light: st.light.on, fan_pct: st.fan.speed, heater_on: st.heater.on, setpoint_c: st.heater.setpoint,
      car: st.car.state, engine: st.car.engine, soc_pct: Math.round(st.car.soc), charger: { mode: st.charger.mode, kw: +st.charger.power.toFixed(1), target: st.charger.target, departure: st.charger.departure, status: st.charger.reason },
      power_kw: +s.power.toFixed(2), energy_today_kwh: +st.energy.kwh.toFixed(2), cost_today_kzt: Math.round(st.energy.cost),
      alarms: SG.activeAlarms(st).map((a) => a.title + ': ' + a.text),
      insights: insights(st).map((x) => x.title + ': ' + x.text),
    };
  }
  const CLOUD_SYSTEM = 'Сен — Smart Garage жүйесінің «Гараж-ИИ» көмекшісісің. Пайдаланушыға қазақ тілінде қысқа (1–4 сөйлем), нақты жауап бер; ол орысша жазса, орысша жауап бер. ' +
    'Гараж күйі әр хабарламада JSON түрінде беріледі — тек соған сүйен, сандарды ойдан шығарма. Құрылғыны басқару керек болса, garage_command құралын қолдан. ' +
    'Күзетті өшіру үшін пайдаланушы PIN-кодты өзі жазуы керек: PIN-ді болжама. Команда қабылданбаса, себебін түсіндір. Қауіп болса (CO, түтін, су), алдымен қауіпсіздік туралы айт.';

  async function cloudReply(st, history, text, opts) {
    const key = opts.apiKey;
    if (!key) throw new Error('API кілті жоқ');
    const msgs = history.slice(-10).map((m) => ({ role: m.role, content: m.content }));
    msgs.push({ role: 'user', content: 'Гараж күйі: ' + JSON.stringify(cloudSnapshot(st)) + '\n\nПайдаланушы: ' + text });
    const actions = [];
    for (let i = 0; i < 4; i++) {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': key,
          'anthropic-version': '2026-10-21',
          'anthropic-beta': 'server-side-fallback-2026-07-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: opts.model || 'claude-opus-5-5',
          max_tokens: 4000,
          output_config: { effort: 'low' },
          fallbacks: 'default',
          system: CLOUD_SYSTEM,
          tools: [CLOUD_TOOL],
          messages: msgs,
        }),
      });
      if (!res.ok) {
        let m = 'HTTP ' + res.status;
        try { const j = await res.json(); if (j.error && j.error.message) m += ': ' + j.error.message; } catch (e) { /* бос */ }
        throw new Error(m);
      }
      const data = await res.json();
      if (data.stop_reason === 'refusal') return { text: 'Бұлттық модель бұл сұраққа жауап бермеді. Жергілікті ИИ-ге ауысамын.', actions, refused: true };
      msgs.push({ role: 'assistant', content: data.content });
      const uses = (data.content || []).filter((b) => b.type === 'tool_use');
      if (data.stop_reason !== 'tool_use' || !uses.length) {
        const out = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
        return { text: out || '…', actions };
      }
      const results = uses.map((u) => {
        let cmd = u.input && u.input.command, arg = u.input && u.input.value;
        if (/^mode_/.test(cmd)) { arg = cmd.slice(5); cmd = 'mode'; }
        if (cmd === 'charge_target' || cmd === 'heater_set') arg = parseFloat(String(arg).replace(',', '.'));
        const r = SG.command(st, cmd, arg, 'ai');
        actions.push({ cmd, arg, ok: r.ok });
        return { type: 'tool_result', tool_use_id: u.id, content: (r.ok ? 'OK: ' : 'REJECTED: ') + r.msg, is_error: !r.ok };
      });
      msgs.push({ role: 'user', content: results });
    }
    return { text: 'Командалар орындалды.', actions };
  }

  return { parse, reply, insights, predictGate, heaterDiagnosis, dailyReport, statusText, linreg, zscore, energyForecast, cloudReply, cloudSnapshot, HELP };
});
