/* =====================================================================
 * core.js — Smart Garage жүйесінің ядросы.
 * Мұнда: виртуалды датчиктердің физикалық моделі, құрылғылар, көлік
 * қозғалысы, нөмір тану (ANPR), автоматтандыру ережелері, бірыңғай
 * командалық қабат және қауіпсіздік валидаторы.
 * Файл браузерде де (window.SG), Node.js-те де (тесттер) жұмыс істейді.
 * ===================================================================== */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SG = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- Физикалық тұрақтылар (модель параметрлері) ---------- */
  const CFG = {
    gateSpeed: 8.5,      // %/с — қақпа ≈12 секундта толық ашылады
    coGen: 2.2,          // ppm/с — іште қозғалтқыш жұмыс істегендегі CO көзі
    coBase: 0.003,       // 1/с — табиғи желдету
    coFan: 0.035,        // 1/с — желдеткіш 100 % кезінде
    coGate: 0.025,       // 1/с — қақпа толық ашық кезде
    heatLoss: 0.0004,    // 1/с — қабырға арқылы жылу шығыны
    heatGate: 0.002,     // 1/с — ашық қақпа арқылы қосымша шығын
    heaterGain: 0.01,    // °C/с — жылытқыш 2 кВт
    engineHeat: 0.006,   // °C/с — жұмыс істеп тұрған қозғалтқыш
    fireHeat: 0.12,      // °C/с — өрт ошағы
    batteryKWh: 18,      // кВт·сағ — плагин-гибрид батареясы
    chargerMax: 7.4,     // кВт — зарядтау станциясы (32 А, 1 фаза)
    chargeEff: 0.92,
    tariffDay: 25,       // ₸/кВт·сағ (мысал мәні)
    tariffNight: 14,     // ₸/кВт·сағ, 23:00–07:00
    kw: { base: 0.12, light: 0.06, fan: 0.22, heater: 2.0, gate: 0.45, siren: 0.02 },
    carLen: 0.55,        // көлік ұзындығы (сызба бірлігі)
    parkX: 0.97,         // тұрақтағы көлік алдының координатасы
    camX: -0.6,          // камера нөмірді оқитын нүкте
    waitX: -0.22,        // қақпа алдында күту нүктесі
  };

  const DEFAULT_RULES = [
    // safety: true — барлық режимде, соның ішінде «Қолмен» режимде де жұмыс істейді
    { id: 'co_vent', name: 'CO: желдетуді қосу', sensor: 'co', op: '>=', on: 35, off: 25, unit: 'ppm', sev: 'warn', safety: false, enabled: true,
      action: 'Желдеткіш 100 %', desc: 'Улы газ жиналса, желдеткіш автоматты түрде қосылады' },
    { id: 'co_crit', name: 'CO: қауіпті деңгей', sensor: 'co', op: '>=', on: 100, off: 50, unit: 'ppm', sev: 'crit', safety: true, enabled: true,
      action: 'Қақпа 30 %, желдеткіш, сирена, хабарлама', desc: 'Адам өміріне қауіп: ауа кіргізу және дабыл' },
    { id: 'smoke', name: 'Түтін / өрт', sensor: 'smoke', op: '>=', on: 8, off: 3, unit: '%', sev: 'crit', safety: true, enabled: true,
      action: 'Зарядтау мен жылытуды өшіру, қақпаны ашу, сирена, 101', desc: 'Электромобиль мен жабдықты тоқтан ажыратып, эвакуация жолын ашады' },
    { id: 'water', name: 'Су ағуы', sensor: 'water', op: '>=', on: 1, off: 0.3, unit: 'мм', sev: 'crit', safety: true, enabled: true,
      action: 'Су клапанын жабу, хабарлама', desc: 'Құбыр жарылса, суды бірден тоқтатады' },
    { id: 'frost', name: 'Аяздан қорғау', sensor: 'temp', op: '<=', on: 3, off: 6, unit: '°C', sev: 'warn', safety: true, enabled: true,
      action: 'Жылытқышты мәжбүрлі қосу', desc: 'Құбыр мен аккумулятор қатып қалмауы үшін' },
    { id: 'humid', name: 'Ылғалдылық', sensor: 'hum', op: '>=', on: 75, off: 62, unit: '%', sev: 'info', safety: false, enabled: true,
      action: 'Желдеткіш 40 %', desc: 'Көліктен еріген қар конденсат пен коррозия тудырады' },
    { id: 'power', name: 'Қуат шегі (жүктеме теңгерімі)', sensor: 'power', op: '>=', on: 9, off: 8.5, unit: 'кВт', sev: 'info', safety: true, enabled: true,
      action: 'Зарядтау қуатын азайту', desc: 'Кіріс автоматы өшіп қалмауы үшін зарядтау қуаты бос қуатқа бейімделеді' },
    { id: 'obstacle', name: 'Қақпа астында кедергі', sensor: 'obstacle', op: 'event', on: 1, off: 0, unit: '', sev: 'warn', safety: true, enabled: true,
      action: 'Қақпаны кері ашу', desc: 'Фотодатчик: жабылып жатқан қақпа адамды не көлікті қыспайды' },
    { id: 'intrusion', name: 'Күзет: бөгде қозғалыс', sensor: 'motion', op: 'event', on: 1, off: 0, unit: '', sev: 'crit', safety: false, enabled: true,
      action: 'Сирена, жарық, камера суреті, хабарлама', desc: 'Күзет қосулы кезде кез келген қозғалыс — дабыл' },
    { id: 'anpr', name: 'Нөмір бойынша кіру', sensor: 'plate', op: 'event', on: 1, off: 0, unit: '', sev: 'info', safety: false, enabled: true,
      action: 'Қақпаны ашу, жарық, күзетті өшіру', desc: 'Ақ тізімдегі көлік танылса, қақпа өзі ашылады' },
    { id: 'autoclose', name: 'Қақпаны автоматты жабу', sensor: 'gateOpen', op: '>=', on: 25, off: 0, unit: 'с', sev: 'info', safety: false, enabled: true,
      action: 'Қақпаны жабу', desc: 'Қақпа арқылы ешкім өтпесе, берілген уақыттан кейін жабылады' },
    { id: 'autolight', name: 'Қозғалыс бойынша жарық', sensor: 'motion', op: 'event', on: 60, off: 0, unit: 'с', sev: 'info', safety: false, enabled: true,
      action: 'Жарықты қосу, N секундтан кейін өшіру', desc: 'Қозғалыс тоқтаған соң жарық өзі сөнеді' },
  ];

  const WHITELIST = [
    { plate: '777 AAA 02', owner: 'Иесі (RAV4 гибрид, PHEV)', role: 'owner' },
    { plate: '045 KZB 02', owner: 'Отбасы мүшесі', role: 'family' },
  ];

  const MODES = {
    auto: { name: 'Авто', setpoint: 10, lightDelay: 1 },
    manual: { name: 'Қолмен', setpoint: 10, lightDelay: 1 },
    eco: { name: 'Үнемдеу', setpoint: 5, lightDelay: 0.5 },
    away: { name: 'Кетіп қалдым', setpoint: 5, lightDelay: 0.5 },
  };

  const SEV_NAME = { info: 'Ақпарат', warn: 'Ескерту', crit: 'Апат' };

  /* ---------- Көмекші функциялар ---------- */
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  const pad = (n) => String(n).padStart(2, '0');
  function hhmm(ms) { const d = new Date(ms); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function hhmmss(ms) { const d = new Date(ms); return hhmm(ms) + ':' + pad(d.getSeconds()); }
  function hourOf(ms) { const d = new Date(ms); return d.getHours() + d.getMinutes() / 60; }
  function isNight(ms) { const h = hourOf(ms); return h >= 23 || h < 7; }
  function tariff(ms) { return isNight(ms) ? CFG.tariffNight : CFG.tariffDay; }
  function normPlate(p) {
    return String(p || '').toUpperCase().replace(/[^0-9A-ZА-Я]/g, '')
      .replace(/А/g, 'A').replace(/В/g, 'B').replace(/Е/g, 'E').replace(/К/g, 'K').replace(/М/g, 'M')
      .replace(/Н/g, 'H').replace(/О/g, 'O').replace(/Р/g, 'P').replace(/С/g, 'C').replace(/Т/g, 'T').replace(/Х/g, 'X');
  }
  function fmtPlate(p) {
    const n = normPlate(p); const m = n.match(/^(\d{3})([A-Z]{2,3})(\d{2})$/);
    return m ? m[1] + ' ' + m[2] + ' ' + m[3] : String(p || '').toUpperCase();
  }

  /* ---------- Күйді құру ---------- */
  function createState(opts = {}) {
    const clock = opts.clock != null ? opts.clock : Date.now();
    const r = rng(opts.seed || 7);
    // Қақпа моторының тарихы: тозуды болжау үшін өткен циклдердегі ток мәндері
    const gateLog = [];
    for (let c = 1500; c <= 1840; c++) gateLog.push({ c, i: +(motorCurrent(c, 0) + (r() - 0.5) * 0.012).toFixed(3) });
    const st = {
      v: 1, clock, simT: 0, speed: 1, paused: false, mode: 'auto', armed: false, seed: opts.seed || 7,
      out: { temp: -14, hum: 82 },
      s: { temp: 9, hum: 54, co: 4, smoke: 0, water: 0, motion: false, dist: 400, obstacle: false, power: 0 },
      gate: { pos: 0, target: 0, cycles: 1840, current: 0, lastCross: -1e9, openedAt: null, curSum: 0, curN: 0, wasOpen: false },
      light: { on: false, user: false, lastMotion: -1e9 },
      fan: { user: 0, speed: 0 },
      heater: { user: false, on: false, setpoint: 10 },
      valve: { open: true },
      siren: { on: false, silenced: false },
      charger: { mode: 'smart', power: 0, target: 80, departure: '08:00', limited: false, reason: 'Күту' },
      car: { state: 'parked', x: CFG.parkX, plate: '777 AAA 02', engine: false, soc: 46, snow: 0, recognized: true, wait: 0, occupant: 0 },
      visitor: null,
      pending: null,
      lastScan: null,
      faults: { heater: false, fan: false, leak: false, fire: false, intruder: false, obstacle: false, gateWear: 0 },
      energy: { kwh: 0, cost: 0, byHour: {}, day: new Date(clock).getDate(), byDevice: { base: 0, light: 0, fan: 0, heater: 0, gate: 0, charger: 0 } },
      loads: { base: 0, light: 0, fan: 0, heater: 0, gate: 0, charger: 0 },
      flags: {}, ruleSince: {},
      alarms: [], events: [], hist: [], access: [],
      gateLog,
      rules: DEFAULT_RULES.map((x) => ({ ...x })),
      whitelist: WHITELIST.map((x) => ({ ...x })),
      guests: [],
      pin: '1234',
      seq: 1,
      _histAcc: 0,
    };
    st.car.soc = 46;
    logEvent(st, 'info', 'Жүйе іске қосылды', 'Режим: Авто. Көлік гаражда, зарядтау түнгі тарифті күтеді.');
    return st;
  }

  function motorCurrent(cycles, wear) { return 1.1 + 0.6 * (cycles / 6000) + wear; }

  /* ---------- Журнал және ескертулер ---------- */
  function logEvent(st, sev, title, text, src) {
    const e = { id: st.seq++, ts: st.clock, sev, title, text: text || '', src: src || 'system' };
    st.events.unshift(e);
    if (st.events.length > 400) st.events.length = 400;
    return e;
  }
  function raiseAlarm(st, ruleId, sev, title, text) {
    let a = st.alarms.find((x) => x.ruleId === ruleId && x.active);
    if (a) return a;
    a = { id: st.seq++, ruleId, sev, title, text, ts: st.clock, active: true, acked: false };
    st.alarms.unshift(a);
    if (st.alarms.length > 200) st.alarms.length = 200;
    logEvent(st, sev, title, text, 'rule');
    if (sev === 'crit') st.siren.silenced = false;
    return a;
  }
  function clearAlarm(st, ruleId, text) {
    const a = st.alarms.find((x) => x.ruleId === ruleId && x.active);
    if (!a) return;
    a.active = false; a.clearedAt = st.clock;
    logEvent(st, 'info', a.title + ': қалыпқа келді', text || '', 'rule');
  }
  const activeAlarms = (st) => st.alarms.filter((a) => a.active);
  const rule = (st, id) => st.rules.find((r) => r.id === id);
  const ruleOn = (st, id) => {
    const r = rule(st, id);
    if (!r || !r.enabled) return false;
    if (r.safety) return true;
    return st.mode !== 'manual';
  };

  /* ---------- Бірыңғай командалық қабат + қауіпсіздік валидаторы ----------
   * Барлық басқару (батырма, ИИ көмекші, ереже) осы функция арқылы өтеді. */
  const COMMANDS = ['gate_open', 'gate_close', 'gate_stop', 'gate_set', 'light_on', 'light_off', 'fan_set', 'fan_on', 'fan_off',
    'heater_on', 'heater_off', 'heater_set', 'charge_now', 'charge_smart', 'charge_off', 'charge_target', 'charge_departure',
    'arm', 'disarm', 'mode', 'valve_open', 'valve_close', 'siren_silence', 'allow_visitor', 'deny_visitor',
    'engine_off', 'guest_add', 'whitelist_add', 'whitelist_remove', 'ack_all', 'set_speed', 'pause', 'resume'];

  function command(st, cmd, arg, src) {
    src = src || 'user';
    const who = { user: 'Пайдаланушы', ai: 'ИИ көмекші', auto: 'Автоматика', rule: 'Ереже' }[src] || src;
    const ok = (msg, quiet) => { if (!quiet) logEvent(st, 'info', msg, who, src); return { ok: true, msg }; };
    const no = (msg) => { logEvent(st, 'warn', 'Команда қабылданбады', msg + ' (' + who + ')', src); return { ok: false, msg }; };
    const critActive = (id) => st.flags[id];
    switch (cmd) {
      case 'gate_open': return gateTo(st, 100, src) || ok('Қақпа ашылуда');
      case 'gate_close':
        if (critActive('co_crit')) return no('CO деңгейі қауіпті — қақпаны жабуға болмайды');
        if (critActive('smoke')) return no('Өрт дабылы — эвакуация жолы ашық тұруы керек');
        if (st.s.obstacle) return no('Қақпа астында кедергі бар — алдымен кедергіні алыңыз');
        return gateTo(st, 0, src) || ok('Қақпа жабылуда');
      case 'gate_stop': st.gate.target = st.gate.pos; return ok('Қақпа тоқтатылды');
      case 'gate_set': {
        const v = clamp(+arg || 0, 0, 100);
        if (v < st.gate.pos && (critActive('co_crit') || critActive('smoke'))) return no('Қауіпсіздік: қақпаны жабуға тыйым салынған');
        st.gate.target = v; return ok('Қақпа ' + Math.round(v) + ' %-ға орнатылды');
      }
      case 'light_on': st.light.user = true; return ok('Жарық қосылды');
      case 'light_off': st.light.user = false; st.light.lastMotion = -1e9; return ok('Жарық өшірілді');
      case 'fan_on': st.fan.user = 100; return ok('Желдеткіш қосылды');
      case 'fan_off': st.fan.user = 0; return ok('Желдеткіш өшірілді (автоматика қажет болса қайта қосады)');
      case 'fan_set': st.fan.user = clamp(+arg || 0, 0, 100); return ok('Желдеткіш: ' + st.fan.user + ' %');
      case 'heater_on':
        if (critActive('smoke')) return no('Өрт кезінде жылытқышты қосуға болмайды');
        st.heater.user = true; return ok('Жылытқыш қосылды');
      case 'heater_off': st.heater.user = false; return ok('Жылытқыш өшірілді' + (st.mode !== 'manual' ? ' (термостат режимі сақталады)' : ''));
      case 'heater_set': {
        const v = clamp(Math.round(+arg), 3, 25);
        if (!isFinite(v)) return no('Температура мәні дұрыс емес');
        st.heater.setpoint = v; return ok('Термостат: ' + v + ' °C');
      }
      case 'charge_now':
        if (critActive('smoke')) return no('Өрт дабылы — зарядтау бұғатталған');
        st.charger.mode = 'now'; return ok('Зарядтау дереу басталды');
      case 'charge_smart': st.charger.mode = 'smart'; return ok('Ақылды зарядтау: түнгі тариф пен кету уақыты бойынша');
      case 'charge_off': st.charger.mode = 'off'; return ok('Зарядтау тоқтатылды');
      case 'charge_target': st.charger.target = clamp(Math.round(+arg || 80), 20, 100); return ok('Зарядтау мақсаты: ' + st.charger.target + ' %');
      case 'charge_departure':
        if (!/^\d{1,2}:\d{2}$/.test(String(arg))) return no('Уақыт пішімі СС:ММ болуы керек');
        st.charger.departure = String(arg).padStart(5, '0'); return ok('Кету уақыты: ' + st.charger.departure);
      case 'arm':
        st.armed = true; st.flags.intrusion = false; return ok('Күзет қосылды');
      case 'disarm':
        if (src !== 'auto' && String(arg) !== String(st.pin)) return no('PIN-код қате — күзет өшірілмеді');
        st.armed = false; st.siren.on = false; clearAlarm(st, 'intrusion', 'Күзет өшірілді'); st.flags.intrusion = false;
        return ok('Күзет өшірілді');
      case 'mode': {
        if (!MODES[arg]) return no('Белгісіз режим');
        st.mode = arg;
        if (arg === 'away') { st.armed = true; st.light.user = false; st.heater.user = false; st.fan.user = 0; if (!critActive('co_crit') && !critActive('smoke') && !st.s.obstacle) st.gate.target = 0; }
        st.heater.setpoint = MODES[arg].setpoint;
        return ok('Режим: ' + MODES[arg].name);
      }
      case 'valve_open':
        if (st.faults.leak) return no('Су ағуы жойылмаған — клапанды ашу қауіпті');
        st.valve.open = true; return ok('Су клапаны ашылды');
      case 'valve_close': st.valve.open = false; return ok('Су клапаны жабылды');
      case 'siren_silence': st.siren.silenced = true; st.siren.on = false; return ok('Сирена өшірілді');
      case 'ack_all': st.alarms.forEach((a) => { a.acked = true; }); st.siren.silenced = true; st.siren.on = false; return ok('Барлық ескерту қабылданды');
      case 'allow_visitor': {
        if (!st.pending) return no('Күтіп тұрған көлік жоқ');
        st.access.unshift({ ts: st.clock, plate: st.pending.plate, who: 'Бөгде көлік', ok: true, by: who });
        logEvent(st, 'info', 'Кіруге рұқсат берілді', fmtPlate(st.pending.plate) + ' · ' + who, src);
        st.pending = null; clearAlarm(st, 'visitor', 'Шешім қабылданды');
        if (st.visitor) { st.visitor.state = 'allowed'; st.visitor.wait = 0; }
        gateTo(st, 100, 'auto');
        return { ok: true, msg: 'Рұқсат берілді, қақпа ашылуда' };
      }
      case 'deny_visitor': {
        if (!st.pending) return no('Күтіп тұрған көлік жоқ');
        st.access.unshift({ ts: st.clock, plate: st.pending.plate, who: 'Бөгде көлік', ok: false, by: who });
        logEvent(st, 'info', 'Кіруге рұқсат берілмеді', fmtPlate(st.pending.plate), src);
        st.pending = null; clearAlarm(st, 'visitor', 'Шешім қабылданды');
        if (st.visitor) st.visitor.state = 'leaving';
        return { ok: true, msg: 'Рұқсат берілмеді' };
      }
      case 'engine_off': st.car.engine = false; return ok('Қозғалтқыш өшірілді (қашықтан)');
      case 'guest_add': {
        const plate = normPlate(arg && arg.plate);
        const hours = clamp(+(arg && arg.hours) || 2, 0.5, 72);
        if (!/^\d{3}[A-Z]{2,3}\d{2}$/.test(plate)) return no('Нөмір пішімі: 123 ABC 02');
        st.guests.unshift({ plate, until: st.clock + hours * 3600e3, name: (arg && arg.name) || 'Қонақ' });
        return ok('Қонақ рұқсаты: ' + fmtPlate(plate) + ', ' + hours + ' сағатқа');
      }
      case 'whitelist_add': {
        const plate = normPlate(arg && arg.plate);
        if (!/^\d{3}[A-Z]{2,3}\d{2}$/.test(plate)) return no('Нөмір пішімі: 123 ABC 02');
        if (st.whitelist.some((w) => normPlate(w.plate) === plate)) return no('Бұл нөмір тізімде бар');
        st.whitelist.push({ plate: fmtPlate(plate), owner: (arg && arg.owner) || 'Жаңа көлік', role: 'family' });
        return ok('Ақ тізімге қосылды: ' + fmtPlate(plate));
      }
      case 'whitelist_remove': {
        const plate = normPlate(arg);
        const n = st.whitelist.length;
        st.whitelist = st.whitelist.filter((w) => normPlate(w.plate) !== plate);
        return n === st.whitelist.length ? no('Нөмір табылмады') : ok('Ақ тізімнен өшірілді: ' + fmtPlate(plate));
      }
      case 'set_speed': { const v = [1, 5, 20, 60].includes(+arg) ? +arg : 1; st.speed = v; return ok('Уақыт жылдамдығы ×' + v, true); }
      case 'pause': st.paused = true; return ok('Үзіліс', true);
      case 'resume': st.paused = false; return ok('Жалғасты', true);
      default: return { ok: false, msg: 'Белгісіз команда: ' + cmd };
    }
  }
  function gateTo(st, v, src) {
    st.gate.target = v;
    return null;
  }

  /* ---------- Нөмір тану (ANPR) ---------- */
  function lookupPlate(st, plate) {
    const n = normPlate(plate);
    const w = st.whitelist.find((x) => normPlate(x.plate) === n);
    if (w) return { kind: w.role, name: w.owner };
    const g = st.guests.find((x) => normPlate(x.plate) === n && x.until > st.clock);
    if (g) return { kind: 'guest', name: g.name };
    return null;
  }
  function scanPlate(st, plate) {
    const r = rng(Math.floor(st.simT * 13) + plate.length * 31 + st.seed);
    const conf = 0.93 + r() * 0.06;
    const match = lookupPlate(st, plate);
    st.lastScan = {
      ts: st.clock, plate: fmtPlate(plate), conf: +conf.toFixed(3), match,
      steps: [
        { name: 'Көлікті анықтау', ms: Math.round(18 + r() * 8) },
        { name: 'Нөмір аймағын табу', ms: Math.round(9 + r() * 5) },
        { name: 'Таңбаларды бөлу', ms: Math.round(4 + r() * 3) },
        { name: 'OCR тану', ms: Math.round(12 + r() * 6) },
        { name: 'Тізіммен салыстыру', ms: 1 },
      ],
    };
    return st.lastScan;
  }

  /* ---------- Негізгі қадам: dt виртуалды секунд ---------- */
  function step(st, dt) {
    if (st.paused || dt <= 0) return;
    let left = dt;
    while (left > 1e-9) {
      const h = Math.min(1, left);
      substep(st, h);
      left -= h;
    }
  }

  function substep(st, dt) {
    const prevDay = new Date(st.clock).getDate();
    st.simT += dt; st.clock += dt * 1000;
    if (new Date(st.clock).getDate() !== prevDay) {
      st.energy.kwh = 0; st.energy.cost = 0; st.energy.byHour = {};
      Object.keys(st.energy.byDevice).forEach((k) => { st.energy.byDevice[k] = 0; });
    }
    const s = st.s, f = st.faults, car = st.car;

    moveCar(st, dt);
    moveVisitor(st, dt);

    /* --- Датчиктер --- */
    const carInside = car.state !== 'away' && car.x > 0.05;
    const crossing = (car.state !== 'away' && car.x > 0 && car.x - CFG.carLen < 0.03) ||
      (st.visitor && st.visitor.x > -0.05);
    s.obstacle = !!(f.obstacle || crossing);
    if (crossing) st.gate.lastCross = st.simT;
    s.dist = carInside ? clamp(Math.round((1.08 - car.x) * 300), 20, 400) : 400;
    const carMoving = car.state === 'arriving' || car.state === 'leaving';
    if (car.occupant > 0) car.occupant = Math.max(0, car.occupant - dt);
    s.motion = !!(f.intruder || (carMoving && car.x > -0.1) || car.occupant > 0 || (st.gate.pos !== st.gate.target && st.gate.pos > 5));
    if (s.motion) st.light.lastMotion = st.simT;

    const gateFrac = st.gate.pos / 100;
    const fanEff = f.fan ? 0 : st.fan.speed / 100;
    // CO
    const gen = (carInside && car.engine) ? CFG.coGen : 0;
    s.co = Math.max(0, s.co + (gen - (CFG.coBase + fanEff * CFG.coFan + gateFrac * CFG.coGate) * (s.co - 1)) * dt);
    // Температура
    let dT = -(CFG.heatLoss + gateFrac * CFG.heatGate) * (s.temp - st.out.temp);
    if (st.heater.on && !f.heater) dT += CFG.heaterGain;
    if (carInside && car.engine) dT += CFG.engineHeat;
    if (f.fire) dT += CFG.fireHeat;
    s.temp += dT * dt;
    // Ылғалдылық: еріген қар + желдету
    if (carInside && car.snow > 0) car.snow = Math.max(0, car.snow - dt * 0.0004 * Math.max(0.5, s.temp));
    const melt = carInside ? car.snow * (s.temp > 0 ? 1 : 0.25) : 0;
    s.hum = clamp(s.hum + (melt * 0.15 - (0.0008 + fanEff * 0.012 + gateFrac * 0.006) * (s.hum - 42)) * dt, 15, 99);
    // Түтін
    if (f.fire) s.smoke = Math.min(100, s.smoke + 0.9 * dt);
    else s.smoke = Math.max(0, s.smoke - (0.02 + fanEff * 0.25 + gateFrac * 0.2) * dt);
    // Су
    if (f.leak && st.valve.open) s.water = Math.min(40, s.water + 0.35 * dt);
    else s.water = Math.max(0, s.water - 0.04 * dt);

    /* --- Ережелер --- */
    evaluateRules(st, dt);

    /* --- Құрылғылар --- */
    applyDevices(st, dt);

    /* --- Энергия --- */
    const L = st.loads;
    const total = L.base + L.light + L.fan + L.heater + L.gate + L.charger;
    s.power = total;
    const kwh = total * dt / 3600;
    st.energy.kwh += kwh; st.energy.cost += kwh * tariff(st.clock);
    Object.keys(L).forEach((k) => { st.energy.byDevice[k] += L[k] * dt / 3600; });
    const hk = new Date(st.clock).getHours();
    st.energy.byHour[hk] = (st.energy.byHour[hk] || 0) + kwh;

    /* --- Тарих (әр 5 виртуалды секунд сайын) --- */
    st._histAcc += dt;
    if (st._histAcc >= 5) {
      st._histAcc = 0;
      st.hist.push({ t: st.clock, temp: +s.temp.toFixed(2), out: st.out.temp, co: +s.co.toFixed(1), hum: +s.hum.toFixed(1), p: +total.toFixed(2), soc: +car.soc.toFixed(1), heat: st.heater.on ? 1 : 0, g: +(st.gate.pos / 100).toFixed(2), e: (car.engine && car.state !== 'away' && car.x > 0.05) ? 1 : 0 });
      if (st.hist.length > 1440) st.hist.shift();
    }
  }

  function moveCar(st, dt) {
    const car = st.car, g = st.gate;
    const v = 0.085;
    if (car.state === 'arriving') {
      if (!car.recognized && car.x >= CFG.camX) {
        car.recognized = true;
        const scan = scanPlate(st, car.plate);
        if (scan.match && ruleOn(st, 'anpr')) {
          st.access.unshift({ ts: st.clock, plate: scan.plate, who: scan.match.name, ok: true, by: 'ANPR' });
          logEvent(st, 'info', 'Нөмір танылды: ' + scan.plate, scan.match.name + ' · сенімділік ' + Math.round(scan.conf * 100) + ' %', 'auto');
          g.target = 100;
          st.light.lastMotion = st.simT;
          if (st.armed) command(st, 'disarm', null, 'auto');
          if (st.mode === 'away') st.mode = 'auto', st.heater.setpoint = MODES.auto.setpoint;
        } else if (scan.match) {
          logEvent(st, 'info', 'Нөмір танылды: ' + scan.plate, 'Қолмен режим: қақпаны өзіңіз ашыңыз', 'auto');
        } else {
          st.pending = { plate: scan.plate, ts: st.clock };
          raiseAlarm(st, 'visitor', 'warn', 'Бөгде көлік: ' + scan.plate, 'Ақ тізімде жоқ. Рұқсат беру керек пе?');
        }
      }
      // қақпа алдында күту
      const canEnter = g.pos >= 85;
      const limit = canEnter ? CFG.parkX : CFG.waitX;
      if (car.x < limit) {
        const sp = v * clamp((limit - car.x) * 4 + 0.15, 0.15, 1);
        car.x = Math.min(limit, car.x + sp * dt);
      }
      if (car.x >= CFG.parkX - 1e-6) {
        car.state = 'parked'; car.x = CFG.parkX; car.wait = 0; car.occupant = 35;
        logEvent(st, 'info', 'Көлік тұраққа қойылды', 'Арақашықтық ' + Math.round((1.08 - car.x) * 300) + ' см', 'auto');
      }
    } else if (car.state === 'parked') {
      car.wait += dt;
      if (car.wait > 5 && car.engine && !car.keepEngine) car.engine = false;
    } else if (car.state === 'leaving') {
      const canExit = g.pos >= 85;
      if (canExit) car.x -= v * dt;
      if (car.x < -1.35) { car.state = 'away'; car.engine = false; logEvent(st, 'info', 'Көлік гараждан шықты', car.plate, 'auto'); }
    }
  }

  function moveVisitor(st, dt) {
    const vz = st.visitor; if (!vz) return;
    if (vz.state === 'arriving') {
      if (!vz.scanned && vz.x >= CFG.camX) {
        vz.scanned = true;
        const scan = scanPlate(st, vz.plate);
        if (scan.match && ruleOn(st, 'anpr')) {
          st.access.unshift({ ts: st.clock, plate: scan.plate, who: scan.match.name, ok: true, by: 'ANPR' });
          logEvent(st, 'info', 'Қонақ танылды: ' + scan.plate, scan.match.name, 'auto');
          vz.state = 'allowed'; vz.wait = 0; st.gate.target = 100;
        } else {
          st.pending = { plate: scan.plate, ts: st.clock };
          raiseAlarm(st, 'visitor', 'warn', 'Бөгде көлік: ' + scan.plate, 'Ақ тізімде жоқ. Рұқсат беру керек пе?');
          vz.state = 'waiting';
        }
      }
      if (vz.x < -0.35) vz.x = Math.min(-0.35, vz.x + 0.09 * dt);
    } else if (vz.state === 'allowed') {
      vz.wait += dt;
      if (vz.wait > 18) vz.state = 'leaving';
    } else if (vz.state === 'leaving') {
      vz.x -= 0.1 * dt;
      if (vz.x < -1.6) st.visitor = null;
    }
  }

  function setFlag(st, id, on, sev, title, text, offText) {
    if (on && !st.flags[id]) { st.flags[id] = true; st.ruleSince[id] = st.simT; if (sev) raiseAlarm(st, id, sev, title, text); return 'on'; }
    if (!on && st.flags[id]) { st.flags[id] = false; clearAlarm(st, id, offText); return 'off'; }
    return null;
  }

  function evaluateRules(st, dt) {
    const s = st.s;
    const thr = (r, val) => {
      // Гистерезис: қосылу шегі және төменгі қалыпқа келу шегі
      const active = !!st.flags[r.id];
      if (r.op === '>=') return active ? val > r.off : val >= r.on;
      return active ? val < r.off : val <= r.on;
    };
    for (const r of st.rules) {
      const enabled = ruleOn(st, r.id);
      if (r.op === 'event') continue;
      if (r.id === 'autoclose') continue;
      const val = r.sensor === 'power' ? s.power : s[r.sensor];
      const want = enabled && thr(r, val);
      const unitTxt = (v) => (Math.round(v * 10) / 10) + ' ' + r.unit;
      const res = setFlag(st, r.id, want, r.sev === 'info' && r.id !== 'humid' ? null : r.sev, r.name,
        r.name + ': ' + unitTxt(val) + ' (шек ' + r.on + ' ' + r.unit + ') → ' + r.action, unitTxt(val));
      if (res === 'on') onRule(st, r);
      if (res === 'on' && (r.sev === 'info' && r.id !== 'humid')) logEvent(st, 'info', r.name, r.action, 'rule');
    }
    // Кедергі — жабылып жатқан қақпаны кері ашу (блоктау)
    const ob = rule(st, 'obstacle');
    if (ob.enabled && s.obstacle && st.gate.target < st.gate.pos && st.gate.pos > 0.5) {
      st.gate.target = 100;
      raiseAlarm(st, 'obstacle', 'warn', 'Қақпа астында кедергі', 'Фотодатчик кедергіні анықтады — қақпа кері ашылды');
      st.flags.obstacle = true;
    }
    if (st.flags.obstacle && !s.obstacle) { st.flags.obstacle = false; clearAlarm(st, 'obstacle', 'Кедергі жойылды'); }
    // Күзет
    if (st.armed && ruleOn(st, 'intrusion') && s.motion && !st.flags.intrusion) {
      st.flags.intrusion = true;
      raiseAlarm(st, 'intrusion', 'crit', 'Күзет: бөгде қозғалыс', 'Гаражда қозғалыс анықталды. Камера суреті сақталды, иесіне хабарлама жіберілді');
      st.light.lastMotion = st.simT;
    }
    // Қақпаны автоматты жабу
    const ac = rule(st, 'autoclose');
    const g = st.gate;
    if (g.pos >= 99.5 && g.target >= 99.5) {
      if (g.openedAt == null) g.openedAt = st.simT;
      const since = st.simT - Math.max(g.openedAt, g.lastCross);
      const busy = st.car.state === 'arriving' || st.car.state === 'leaving' || (st.visitor && st.visitor.state !== 'leaving' && st.visitor.state !== 'allowed') || st.pending;
      if (ruleOn(st, 'autoclose') && since >= ac.on && !busy && !st.flags.co_crit && !st.flags.smoke && !s.obstacle && !st.flags.co_vent) {
        g.target = 0; g.openedAt = null;
        logEvent(st, 'info', 'Қақпа автоматты жабылды', 'Ешкім өтпеді: ' + ac.on + ' с', 'rule');
      }
    } else if (g.pos < 99.5) g.openedAt = null;
  }

  function onRule(st, r) {
    if (r.id === 'co_crit') {
      if (st.gate.target < 30) st.gate.target = Math.max(30, st.gate.pos);
      logEvent(st, 'crit', 'Иесіне SMS/Push жіберілді', 'CO қауіпті деңгейде. Қақпа 30 %-ға ашылды', 'rule');
    }
    if (r.id === 'smoke') {
      st.gate.target = 100;
      logEvent(st, 'crit', '101 қызметіне хабарлама дайындалды', 'Мекенжай мен камера суреті жіберілді', 'rule');
    }
    if (r.id === 'water') { st.valve.open = false; logEvent(st, 'warn', 'Су клапаны жабылды', 'Автоматты түрде', 'rule'); }
  }

  function applyDevices(st, dt) {
    const s = st.s, f = st.faults, L = st.loads, m = st.mode;
    const fl = st.flags;
    /* Желдеткіш: пайдаланушы мәні мен ережелер талабының ең үлкені. Өрт кезінде — өшірулі (оттегі бермеу үшін). */
    let fan = st.fan.user;
    if (fl.co_vent) fan = Math.max(fan, 100);
    if (fl.co_crit) fan = Math.max(fan, 100);
    if (fl.humid) fan = Math.max(fan, 40);
    if (fl.smoke) fan = 0;
    st.fan.speed = fan;
    L.fan = (f.fan ? 0 : fan / 100) * CFG.kw.fan;

    /* Жылытқыш: термостат (гистерезис ±1 °C) немесе қолмен; аяздан қорғау барлық режимде. */
    const h = st.heater;
    let on;
    if (m === 'manual') on = h.user;
    else {
      const sp = h.user ? Math.max(h.setpoint, 15) : h.setpoint;
      on = h.on ? s.temp < sp + 1 : s.temp < sp - 1;
    }
    if (fl.frost) on = true;
    if (fl.smoke) on = false;
    h.on = on;
    L.heater = on ? CFG.kw.heater : 0;

    /* Жарық */
    const delay = (rule(st, 'autolight').on || 60) * (MODES[m].lightDelay || 1);
    const autoL = ruleOn(st, 'autolight') && st.simT - st.light.lastMotion < delay;
    st.light.on = !!(st.light.user || autoL || fl.intrusion || fl.smoke || fl.co_crit);
    L.light = st.light.on ? CFG.kw.light : 0;

    /* Сирена */
    const critNow = activeAlarms(st).some((a) => a.sev === 'crit');
    st.siren.on = critNow && !st.siren.silenced;
    if (!critNow) st.siren.silenced = false;

    /* Қақпа */
    const g = st.gate;
    const dir = Math.sign(g.target - g.pos);
    if (dir !== 0) {
      const np = g.pos + dir * CFG.gateSpeed * dt;
      g.pos = dir > 0 ? Math.min(np, g.target) : Math.max(np, g.target);
      const r = rng(Math.floor(st.simT * 7) + 3);
      g.current = motorCurrent(g.cycles, f.gateWear) + (r() - 0.5) * 0.05;
      g.curSum += g.current; g.curN++;
      L.gate = CFG.kw.gate;
    } else { g.current = 0; L.gate = 0; }
    if (g.pos >= 50) g.wasOpen = true;
    // Толық цикл (ашылу → жабылу) аяқталса, мотор тогын тозуды болжау журналына жазамыз
    if (g.pos <= 0.01 && g.wasOpen) {
      g.wasOpen = false; g.cycles++;
      if (g.curN > 0) { st.gateLog.push({ c: g.cycles, i: +(g.curSum / g.curN).toFixed(3) }); if (st.gateLog.length > 400) st.gateLog.shift(); }
      g.curSum = 0; g.curN = 0;
    }

    L.base = CFG.kw.base + (st.siren.on ? CFG.kw.siren : 0);

    /* Зарядтау + жүктеме теңгерімі */
    const c = st.charger, car = st.car;
    const connected = car.state === 'parked';
    let want = 0, reason = '';
    if (!connected) reason = 'Көлік жоқ';
    else if (fl.smoke) reason = 'Өрт: бұғатталған';
    else if (car.soc >= c.target - 0.05) reason = 'Мақсатқа жетті';
    else if (c.mode === 'off') reason = 'Өшірулі';
    else if (c.mode === 'now') { want = CFG.chargerMax; reason = 'Дереу зарядтау'; }
    else {
      const plan = chargePlan(st);
      if (plan.chargeNow) { want = CFG.chargerMax; reason = plan.why; } else reason = plan.why;
    }
    const others = L.base + L.light + L.fan + L.heater + L.gate;
    const pr = rule(st, 'power');
    let p = want;
    c.limited = false;
    if (pr.enabled && want > 0) {
      const avail = pr.on - 0.2 - others;
      if (avail < want) { p = clamp(avail, 0, want); c.limited = true; reason = 'Жүктеме теңгерімі: ' + p.toFixed(1) + ' кВт'; }
    }
    if (p > 0 && p < 1.4) { p = 0; if (c.limited) reason = 'Бос қуат жетіспейді'; }
    const was = c.power;
    c.power = p; c.reason = reason;
    if (was === 0 && p > 0) logEvent(st, 'info', 'Зарядтау басталды', reason + ' · ' + p.toFixed(1) + ' кВт', 'auto');
    if (was > 0 && p === 0) logEvent(st, 'info', 'Зарядтау тоқтады', reason + ' · заряд ' + Math.round(car.soc) + ' %', 'auto');
    if (c.limited && !st._limLogged) { st._limLogged = true; logEvent(st, 'info', 'Жүктеме теңгерімі', 'Жалпы қуат шекке жақын — зарядтау ' + p.toFixed(1) + ' кВт-қа азайтылды', 'rule'); }
    if (!c.limited) st._limLogged = false;
    L.charger = p;
    if (p > 0) car.soc = Math.min(100, car.soc + p * CFG.chargeEff * dt / 3600 / CFG.batteryKWh * 100);
  }

  /* ---------- Ақылды зарядтау жоспары ---------- */
  function minutesUntil(st, hhmmStr) {
    const [hh, mm] = hhmmStr.split(':').map(Number);
    const d = new Date(st.clock); const t = new Date(st.clock);
    t.setHours(hh, mm, 0, 0);
    if (t <= d) t.setDate(t.getDate() + 1);
    return (t - d) / 60000;
  }
  function chargePlan(st) {
    const c = st.charger, car = st.car;
    const needKWh = Math.max(0, (c.target - car.soc) / 100 * CFG.batteryKWh) / CFG.chargeEff;
    const needH = needKWh / CFG.chargerMax;
    const toDep = minutesUntil(st, c.departure) / 60;
    const night = isNight(st.clock);
    const toNight = night ? 0 : minutesUntil(st, '23:00') / 60;
    let chargeNow = false, why = '';
    if (needKWh <= 0.01) why = 'Мақсатқа жетті';
    else if (night) { chargeNow = true; why = 'Түнгі тариф'; }
    else if (toDep - needH < 0.25) { chargeNow = true; why = 'Кету уақытына үлгеру'; }
    else why = 'Түнгі тарифті күту (' + hhmm(st.clock + toNight * 3600e3) + ')';
    const costNight = needKWh * CFG.tariffNight, costDay = needKWh * CFG.tariffDay;
    const start = chargeNow ? st.clock : st.clock + toNight * 3600e3;
    return { needKWh, needH, toDep, chargeNow, why, costNight, costDay, saving: costDay - costNight, start, finish: start + needH * 3600e3 };
  }

  /* ---------- Сценарийлер (қорғауда көрсету үшін) ---------- */
  function clearFaults(st) {
    Object.assign(st.faults, { heater: false, fan: false, leak: false, fire: false, intruder: false, obstacle: false, gateWear: 0 });
    st.car.engine = false; st.car.keepEngine = false; st.s.co = Math.min(st.s.co, 6); st.s.smoke = 0; st.s.water = 0;
    st.out.temp = -14; st.siren.on = false;
    if (st.mode === 'manual') st.mode = 'auto';
    st.valve.open = true;
    st.alarms.forEach((a) => { if (a.active) { a.active = false; a.clearedAt = st.clock; } });
    Object.keys(st.flags).forEach((k) => { st.flags[k] = false; });
    st.pending = null;
    st.armed = false;
    if (st.s.temp < 6) st.s.temp = 8;
    logEvent(st, 'info', 'Ақаулар тазаланды', 'Жүйе қалыпты күйге оралды');
  }
  function parkCarNow(st) {
    Object.assign(st.car, { state: 'parked', x: CFG.parkX, recognized: true, wait: 10 });
  }
  const SCENARIOS = {
    arrive: { name: 'Иесі үйге келді', desc: 'Камера нөмірді таниды → қақпа ашылады → тұрақ көмекшісі', run(st) {
      if (st.car.state !== 'away') Object.assign(st.car, { state: 'away' });
      Object.assign(st.car, { state: 'arriving', x: -1.35, recognized: false, engine: true, keepEngine: false, snow: 1, wait: 0, plate: '777 AAA 02' });
      if (st.gate.target > 0 && !st.flags.co_crit) st.gate.target = 0;
      st.gate.pos = Math.min(st.gate.pos, 0);
      logEvent(st, 'info', 'Сценарий: иесі келді', '777 AAA 02 гаражға жақындап келеді');
    } },
    leave: { name: 'Иесі кетіп барады', desc: 'Қақпа ашылады → көлік шығады → қақпа өзі жабылады', run(st) {
      if (st.car.state === 'away') parkCarNow(st);
      st.car.state = 'leaving'; st.car.engine = true; st.car.occupant = 0; st.gate.target = 100;
      logEvent(st, 'info', 'Сценарий: иесі кетті', 'Қақпа ашылуда');
    } },
    visitor: { name: 'Бөгде көлік', desc: 'Ақ тізімде жоқ нөмір → иесінен рұқсат сұралады', run(st) {
      st.visitor = { x: -1.6, plate: '913 XYZ 05', state: 'arriving', scanned: false, wait: 0 };
      logEvent(st, 'info', 'Сценарий: бөгде көлік', '913 XYZ 05 қақпаға жақындады');
    } },
    co_auto: { name: 'Қозғалтқыш іште (Авто)', desc: 'CO өседі → 35 ppm-де желдеткіш қосылады', run(st) {
      if (st.car.state !== 'parked') parkCarNow(st);
      st.mode = 'auto'; st.car.engine = true; st.car.keepEngine = true; st.fan.user = 0; st.gate.target = 0;
      logEvent(st, 'warn', 'Сценарий: қозғалтқыш іште', 'Авто режим. Қақпа жабық, қозғалтқыш жұмыс істеп тұр');
    } },
    co_manual: { name: 'Қозғалтқыш іште (Қолмен)', desc: 'Желдету жоқ → 100 ppm-де қауіпсіздік блоктауы', run(st) {
      if (st.car.state !== 'parked') parkCarNow(st);
      st.mode = 'manual'; st.car.engine = true; st.car.keepEngine = true; st.fan.user = 0; st.gate.target = 0;
      logEvent(st, 'warn', 'Сценарий: қозғалтқыш іште (қолмен)', 'Автоматты желдету жұмыс істемейді');
    } },
    fire: { name: 'Өрт / түтін', desc: 'Зарядтау ажыратылады, қақпа ашылады, 101', run(st) {
      st.faults.fire = true; logEvent(st, 'crit', 'Сценарий: өрт', 'Зарядтау станциясы маңында түтін');
    } },
    leak: { name: 'Су құбыры жарылды', desc: 'Су датчигі → клапан жабылады', run(st) {
      st.faults.leak = true; logEvent(st, 'warn', 'Сценарий: су ағуы', 'Құбыр жарылды');
    } },
    frost: { name: 'Аяз + жылытқыш ақауы', desc: 'Сыртта −28 °C → ИИ ақауды анықтайды', run(st) {
      st.faults.heater = true; st.out.temp = -28; logEvent(st, 'warn', 'Сценарий: аяз', 'Сыртта −28 °C, жылытқыш ақаулы');
    } },
    obstacle: { name: 'Қақпа астында кедергі', desc: 'Жабылып жатқан қақпа кері ашылады', run(st) {
      st.gate.pos = Math.max(st.gate.pos, 70); st.gate.target = 0; st.faults.obstacle = false;
      st._obstacleAt = st.simT + 2;
      logEvent(st, 'info', 'Сценарий: кедергі', 'Қақпа жабылып жатқанда астына велосипед қалды');
    } },
    intrusion: { name: 'Күзет: бөгде адам', desc: 'Күзет қосулы → қозғалыс → дабыл', run(st) {
      st.armed = true; st.faults.intruder = true; logEvent(st, 'info', 'Сценарий: бөгде адам', 'Күзет қосылды, гаражда қозғалыс');
    } },
    peak: { name: 'Қуат шыңы', desc: 'Дереу зарядтау + жылыту → жүктеме теңгерімі', run(st) {
      if (st.car.state !== 'parked') parkCarNow(st);
      if (st.car.soc > 70) st.car.soc = 40;
      st.charger.mode = 'now'; st.heater.user = true; st.fan.user = 100; st.light.user = true;
      logEvent(st, 'info', 'Сценарий: қуат шыңы', 'Барлық жүктеме бір мезгілде');
    } },
    reset: { name: 'Ақауларды тазалау', desc: 'Барлық ақау жойылады', run(st) {
      clearFaults(st); st.charger.mode = 'smart'; st.heater.user = false; st.fan.user = 0; st.light.user = false; st._obstacleAt = null;
      if (st.visitor) st.visitor.state = 'leaving';
    } },
  };
  function runScenario(st, id) {
    const sc = SCENARIOS[id]; if (!sc) return false;
    sc.run(st); return true;
  }
  // Кедергі сценарийін уақытпен басқару
  function scenarioTick(st) {
    if (st._obstacleAt != null && st.simT >= st._obstacleAt && !st.faults.obstacle) { st.faults.obstacle = true; st._obstacleOff = st.simT + 8; st._obstacleAt = null; }
    if (st._obstacleOff != null && st.simT >= st._obstacleOff) { st.faults.obstacle = false; st._obstacleOff = null; }
  }
  const _step = step;
  function stepAll(st, dt) { scenarioTick(st); _step(st, dt); }

  /* ---------- Сақтау (localStorage) ---------- */
  const KEEP = ['clock', 'mode', 'armed', 'speed', 'out', 'gate', 'heater', 'charger', 'energy', 'rules', 'whitelist', 'guests', 'access', 'alarms', 'events', 'hist', 'gateLog', 'pin', 'seq'];
  function serialize(st) {
    const o = {}; KEEP.forEach((k) => { o[k] = st[k]; });
    o.car = { soc: st.car.soc }; o.s = { temp: st.s.temp, hum: st.s.hum };
    return JSON.stringify(o);
  }
  function restore(st, json) {
    let o; try { o = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { return false; }
    if (!o || typeof o !== 'object') return false;
    KEEP.forEach((k) => { if (o[k] !== undefined) st[k] = o[k]; });
    // ереже тізімінде жаңа ереже пайда болса — қосамыз
    DEFAULT_RULES.forEach((d) => { if (!st.rules.find((r) => r.id === d.id)) st.rules.push({ ...d }); });
    if (o.car && o.car.soc != null) st.car.soc = o.car.soc;
    if (o.s) { if (o.s.temp != null) st.s.temp = o.s.temp; if (o.s.hum != null) st.s.hum = o.s.hum; }
    st.gate.target = st.gate.pos = 0;
    st.alarms.forEach((a) => { a.active = false; });
    st.flags = {};
    return true;
  }
  function historyCSV(st) {
    const rows = ['уақыт;ішкі_темп_C;сыртқы_темп_C;CO_ppm;ылғалдылық_%;қуат_кВт;заряд_%'];
    st.hist.forEach((h) => rows.push([new Date(h.t).toISOString(), h.temp, h.out, h.co, h.hum, h.p, h.soc].join(';')));
    return rows.join('\n');
  }

  return {
    CFG, MODES, SEV_NAME, COMMANDS, SCENARIOS, DEFAULT_RULES,
    createState, step: stepAll, command, runScenario, chargePlan, activeAlarms, ruleOn, lookupPlate, scanPlate,
    serialize, restore, historyCSV, motorCurrent,
    util: { clamp, rng, hhmm, hhmmss, isNight, tariff, normPlate, fmtPlate, minutesUntil },
  };
});
