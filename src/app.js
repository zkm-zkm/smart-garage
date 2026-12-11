/* =====================================================================
 * app.js — интерфейс: беттер, анимациялы гараж сызбасы, басқару,
 * ИИ чат, графиктер және деректерді сақтау.
 * Басты цикл: әр 250 мс сайын модель (core.js) жылдамдыққа сай есептеліп,
 * экран жаңарады. Әр 10 секунд сайын күй localStorage-қа сақталады.
 * ===================================================================== */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const U = SG.util;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const f1 = (v) => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',');
  const f0 = (v) => Math.round(v).toLocaleString('ru-RU').replace(/ /g, ' ');
  const STORE = 'smartGarage.v1', SETTINGS = 'smartGarage.settings', CHAT = 'smartGarage.chat';

  /* ---------- Белгішелер ---------- */
  const P = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    scan: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
    plug: '<path d="M9 2v6M15 2v6M6 8h12v3a6 6 0 0 1-12 0zM12 17v5"/>',
    bell: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 6-6"/>',
    spark: '<path d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.8z"/><path d="M19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    gate: '<path d="M3 21V9l9-6 9 6v12"/><path d="M7 21v-8h10v8M7 16h10M7 19h10"/>',
    bulb: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/>',
    fan: '<circle cx="12" cy="12" r="2"/><path d="M12 10c0-4 1-7 4-7s3 4 0 6M14 12c4 0 7 1 7 4s-4 3-6 0M12 14c0 4-1 7-4 7s-3-4 0-6M10 12c-4 0-7-1-7-4s4-3 6 0"/>',
    flame: '<path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-5 5-4 8-2-1-3-3-3-3-1 2-2 4-2 7 0 4 3 7 7 7z"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    drop: '<path d="M12 2.7S5 10 5 15a7 7 0 0 0 14 0c0-5-7-12.3-7-12.3z"/>',
    snow: '<path d="M12 2v20M4.9 4.9l14.2 14.2M2 12h20M4.9 19.1 19.1 4.9"/>',
    thermo: '<path d="M14 14.8V4a2 2 0 1 0-4 0v10.8a4 4 0 1 0 4 0z"/>',
    cloud: '<path d="M17.5 19H8a5 5 0 1 1 1-9.9A6 6 0 0 1 20.5 11 4 4 0 0 1 17.5 19z"/>',
    pulse: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    play: '<path d="M6 4l14 8-14 8z"/>',
    send: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    car: '<path d="M5 17h14M3 17v-4l2-5h14l2 5v4"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3M17 6l3 3M14 9l2 2"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
    upload: '<path d="M12 21V9M7 14l5-5 5 5M5 3h14"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    valve: '<path d="M4 12h16M12 12V6M8 6h8M6 9v6M18 9v6"/>',
    siren: '<path d="M7 18v-6a5 5 0 0 1 10 0v6M4 21h16M12 2v2M4.2 5.2l1.4 1.4M19.8 5.2l-1.4 1.4"/>',
    volume: '<path d="M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
    db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    battery: '<rect x="2" y="7" width="18" height="10" rx="2"/><path d="M22 11v2M6 10v4M10 10v4"/>',
  };
  const ic = (n, cls) => '<svg class="i ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true">' + (P[n] || '') + '</svg>';

  /* ---------- Күй және баптаулар ---------- */
  const params = new URLSearchParams(location.search);
  const settings = Object.assign({ theme: null, engine: 'local', apiKey: '', model: 'claude-opus-5-5', tts: false }, readJSON(SETTINGS) || {});
  function readJSON(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function saveSettings() { try { localStorage.setItem(SETTINGS, JSON.stringify(settings)); } catch (e) { /* толды */ } }

  let clock0 = Date.now();
  if (params.get('t')) { const [h, m] = params.get('t').split(':').map(Number); const d = new Date(); d.setHours(h, m || 0, 0, 0); clock0 = d.getTime(); }
  const st = SG.createState({ clock: clock0 });
  const fresh = params.has('fresh') || params.has('t');
  if (!fresh) { let saved = null; try { saved = localStorage.getItem(STORE); } catch (e) { /* жад жабық */ } if (saved) { try { SG.restore(st, saved); } catch (e) { /* бүлінген күй — таза бастау */ } if (st.clock < Date.now() - 864e5 * 3) st.clock = Date.now(); } }
  if (params.get('speed')) st.speed = +params.get('speed') || 1;
  let chat = (!fresh && readJSON(CHAT)) || [];
  let chatCtx = {};
  if (!chat.length) chat.push({ role: 'ai', text: 'Сәлеметсіз бе! Мен — Гараж-ИИ 🤖\nГаражды басқарып, сұрақтарыңызға жауап беремін. Мысалы: «жағдай қалай?», «қақпаны аш», «зарядтау қашан толады?».', ts: st.clock });

  function applyTheme() {
    const t = params.get('theme') || settings.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = t;
    $('#themeBtn').innerHTML = ic(t === 'dark' ? 'sun' : 'moon');
  }

  /* ---------- Беттер ---------- */
  const VIEWS = [
    { id: 'dash', name: 'Басты панель', short: 'Панель', icon: 'grid', sub: 'Ақылды гаражды басқару жүйесі' },
    { id: 'devices', name: 'Құрылғылар', short: 'Құрылғы', icon: 'sliders', sub: 'Қақпа, жарық, желдету, жылыту, зарядтау, датчиктер' },
    { id: 'rules', name: 'Автоматтандыру', short: 'Ереже', icon: 'zap', sub: 'Ережелер, шектер, режимдер және қауіпсіздік блоктауы' },
    { id: 'access', name: 'Кіру бақылауы', short: 'Кіру', icon: 'scan', sub: 'Камера, нөмір тану (ANPR), ақ тізім және қонақтар' },
    { id: 'energy', name: 'Энергия', short: 'Энергия', icon: 'plug', sub: 'Тұтыну, тариф және ақылды зарядтау' },
    { id: 'alarms', name: 'Ескертулер', short: 'Дабыл', icon: 'bell', sub: 'Белсенді ескертулер және оқиғалар журналы' },
    { id: 'history', name: 'Тарих', short: 'Тарих', icon: 'chart', sub: 'Датчиктер мен тұтыну графиктері' },
    { id: 'ai', name: 'ИИ көмекші', short: 'ИИ', icon: 'spark', sub: 'Гараж-ИИ: басқару, талдау, болжам' },
    { id: 'settings', name: 'Деректер қоры', short: 'Баптау', icon: 'db', sub: 'Сақтау, экспорт, бұлттық ИИ, баптаулар' },
  ];
  let view = (location.hash || '').slice(1) || params.get('view') || 'dash';
  if (!VIEWS.find((v) => v.id === view)) view = 'dash';

  function buildNav() {
    $('#navItems').innerHTML = VIEWS.map((v) => '<a class="nav-item" href="#' + v.id + '" data-nav="' + v.id + '">' + ic(v.icon) +
      '<span class="lbl-long">' + v.name + '</span><span class="lbl-short">' + v.short + '</span>' +
      (v.id === 'alarms' ? '<span class="cnt" id="navCnt" hidden>0</span>' : '') + (v.id === 'ai' ? '<span class="ai-dot">AI</span>' : '') + '</a>').join('');
    $('#bellBtn').innerHTML = ic('bell') + '<span class="badge" id="bellCnt" hidden>0</span>';
    $('#fab').innerHTML = ic('spark') + '<span>Гараж-ИИ</span>';
  }

  /* ---------- Гараж сызбасы (SVG) ---------- */
  const X0 = 430, SC = 490; // қақпа жазықтығы және масштаб
  const carX = (x) => X0 + x * SC;
  function carSVG(id, body, plate) {
    return '<g id="' + id + '">' +
      '<path d="M8 286 L8 256 Q10 246 30 244 L70 242 L104 210 Q110 204 122 204 L196 204 Q206 204 214 212 L238 240 L258 244 Q270 248 270 262 L270 286 Z" fill="' + body + '" stroke="rgba(0,0,0,.25)"/>' +
      '<path d="M112 212 L196 212 Q202 212 207 218 L226 240 L88 240 Z" fill="#b9d6ea" opacity=".9"/><path d="M150 212 L150 240" stroke="' + body + '" stroke-width="5"/>' +
      '<path class="snowcap" d="M108 206 Q112 199 122 199 L196 199 Q206 199 212 208 Z" fill="#fff" opacity="0"/>' +
      '<rect x="262" y="252" width="8" height="8" rx="2" fill="#ffe9a6" class="headl"/><rect x="8" y="254" width="6" height="8" rx="2" fill="#e14b4b"/>' +
      '<g class="exhaust" opacity="0"><circle cx="-6" cy="280" r="5" fill="#9aa5ae"/><circle cx="-18" cy="274" r="7" fill="#9aa5ae" opacity=".7"/><circle cx="-34" cy="268" r="9" fill="#9aa5ae" opacity=".45"/></g>' +
      '<circle cx="62" cy="284" r="17" fill="#1d252c"/><circle cx="62" cy="284" r="7" fill="#9aa5ae"/>' +
      '<circle cx="216" cy="284" r="17" fill="#1d252c"/><circle cx="216" cy="284" r="7" fill="#9aa5ae"/>' +
      '<circle class="port" cx="30" cy="252" r="3" fill="#2cc2b4" opacity="0"/>' +
      '<text x="140" y="270" text-anchor="middle" style="font-size:10px;fill:rgba(255,255,255,.85)">' + plate + '</text>' +
      '</g>';
  }
  function sceneSVG() {
    let flakes = '';
    const r = U.rng(11);
    for (let i = 0; i < 46; i++) flakes += '<circle class="flake" cx="' + Math.round(r() * 460) + '" cy="' + Math.round(r() * 40) + '" r="' + (1 + r() * 1.8).toFixed(1) + '" style="animation-duration:' + (5 + r() * 6).toFixed(1) + 's;animation-delay:-' + (r() * 10).toFixed(1) + 's"/>';
    return '<svg class="scene" id="scene" viewBox="0 0 960 350" role="img" aria-label="Гараж сызбасы: қақпа, көлік, датчиктер мен құрылғылар">' +
      '<defs><clipPath id="room"><rect x="440" y="100" width="480" height="200"/></clipPath>' +
      '<linearGradient id="lampG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3b0" stop-opacity=".75"/><stop offset="1" stop-color="#fff3b0" stop-opacity="0"/></linearGradient>' +
      '<radialGradient id="heatG"><stop offset="0" stop-color="#ff7a45" stop-opacity=".55"/><stop offset="1" stop-color="#ff7a45" stop-opacity="0"/></radialGradient></defs>' +
      '<g class="snow">' + flakes + '</g>' +
      '<rect x="0" y="300" width="960" height="50" fill="var(--scene-ground)"/>' +
      '<rect x="0" y="298" width="430" height="5" fill="#fff" opacity=".7"/>' +
      '<text x="16" y="30" class="lbl" id="sOut">Сыртта −14 °C</text>' +
      '<polygon points="405,86 680,38 955,86" fill="var(--scene-wall-2)" stroke="var(--scene-line)" stroke-width="1.5"/>' +
      '<rect x="420" y="84" width="520" height="216" fill="var(--scene-wall)" stroke="var(--scene-line)" stroke-width="1.5"/>' +
      '<rect x="440" y="100" width="480" height="200" fill="var(--scene-wall-2)"/>' +
      '<rect x="440" y="296" width="480" height="6" fill="var(--scene-floor)"/>' +
      // ішкі қабат
      '<g clip-path="url(#room)">' +
      '<polygon class="glow" id="lampGlow" points="690,106 610,298 790,298 710,106" fill="url(#lampG)" opacity="0"/>' +
      '<ellipse class="glow" id="heatGlow" cx="898" cy="258" rx="60" ry="50" fill="url(#heatG)" opacity="0"/>' +
      '<rect id="coHaze" x="440" y="100" width="480" height="200" fill="#8a949b" opacity="0"/>' +
      '<rect id="smokeHaze" x="440" y="100" width="480" height="200" fill="#3a3f44" opacity="0"/>' +
      '<ellipse id="puddle" cx="760" cy="300" rx="0" ry="4" fill="#4aa3df" opacity=".75"/>' +
      '</g>' +
      // қақпа рельсі және панель
      '<line x1="440" y1="104" x2="650" y2="104" stroke="var(--scene-line)" stroke-width="2"/>' +
      '<rect id="gateTop" x="440" y="100" width="0" height="8" fill="#7d8f9c"/>' +
      '<g id="gateV"><rect id="gatePanelR" x="424" y="110" width="12" height="190" fill="#8ea1ae" stroke="#5f717d"/></g>' +
      '<text x="392" y="80" class="lbl" id="sGate" text-anchor="end">0 %</text>' +
      // камера
      '<g id="cam"><rect x="398" y="92" width="22" height="12" rx="3" fill="#33424d"/><circle cx="401" cy="98" r="3" fill="#7fd6ff"/>' +
      '<polygon id="camCone" points="398,98 150,190 150,300 398,108" fill="#2cc2b4" opacity="0"/></g>' +
      '<g id="beacon" opacity="0"><circle cx="452" cy="74" r="7" fill="#ff3b3b" class="beacon"/></g>' +
      // шам
      '<rect x="680" y="100" width="40" height="7" rx="2" fill="#5f717d"/>' +
      // желдеткіш
      '<g transform="translate(884 148)" id="fanG"><circle r="25" fill="var(--scene-wall)" stroke="var(--scene-line)" stroke-width="2"/>' +
      '<g class="blade"><path d="M0 0 C 4 -8 4 -18 0 -21 C -4 -18 -4 -8 0 0Z M0 0 C 8 4 18 4 21 0 C 18 -4 8 -4 0 0Z M0 0 C -4 8 -4 18 0 21 C 4 18 4 8 0 0Z M0 0 C -8 -4 -18 -4 -21 0 C -18 4 -8 4 0 0Z" fill="#7d8f9c"/></g><circle r="3.5" fill="#33424d"/></g>' +
      '<text x="884" y="190" text-anchor="middle" id="sFan">0 %</text>' +
      // жылытқыш
      '<g id="heaterG"><rect x="878" y="232" width="38" height="52" rx="4" fill="#cfd8de" stroke="#8a9aa6"/>' +
      '<path d="M886 238v40M894 238v40M902 238v40M910 238v40" stroke="#8a9aa6" stroke-width="2"/><circle id="heatLed" cx="912" cy="236" r="2.5" fill="#8a9aa6"/></g>' +
      // зарядтау станциясы
      '<g id="wallbox"><rect x="820" y="176" width="28" height="44" rx="5" fill="#33424d"/><rect x="826" y="184" width="16" height="4" rx="2" id="wbLed" fill="#8a9aa6"/>' +
      '<text x="834" y="208" text-anchor="middle" style="font-size:9px;fill:#cfe">EV</text></g>' +
      '<path id="cable" d="M834 220 C 834 260, 760 262, 700 254" fill="none" stroke="#33424d" stroke-width="4" stroke-linecap="round" opacity="0"/>' +
      '<path id="cableFlow" d="M834 220 C 834 260, 760 262, 700 254" fill="none" stroke="#2cc2b4" stroke-width="2" stroke-dasharray="4 8" opacity="0"><animate attributeName="stroke-dashoffset" from="24" to="0" dur=".8s" repeatCount="indefinite"/></path>' +
      // датчиктер
      '<g><circle cx="790" cy="124" r="9" fill="var(--scene-wall)" stroke="var(--scene-line)"/><text x="790" y="128" text-anchor="middle" style="font-size:8px">CO</text></g>' +
      '<text x="790" y="148" text-anchor="middle" id="sCO">0 ppm</text>' +
      '<g><rect x="584" y="100" width="24" height="7" rx="3" fill="var(--scene-wall)" stroke="var(--scene-line)"/><circle id="smokeLed" cx="596" cy="109" r="2.2" fill="#8a9aa6"/></g>' +
      '<g><path d="M916 104 l0 14 l-12 0 z" fill="var(--scene-wall)" stroke="var(--scene-line)"/><circle id="pirLed" cx="912" cy="114" r="2" fill="#8a9aa6"/></g>' +
      '<rect x="917" y="248" width="6" height="14" rx="2" fill="#33424d"/>' +
      '<line id="beam" x1="917" y1="255" x2="905" y2="255" stroke="#2cc2b4" stroke-width="1.5" stroke-dasharray="3 3" opacity="0"/>' +
      '<g><rect x="756" y="294" width="10" height="5" rx="1" fill="#33424d"/><circle id="waterLed" cx="761" cy="293" r="2" fill="#8a9aa6"/></g>' +
      '<g id="parkLight"><rect x="897" y="196" width="14" height="22" rx="4" fill="#33424d"/><circle id="parkLed" cx="904" cy="207" r="4.5" fill="#556"/></g>' +
      '<text x="456" y="124" class="lbl" id="sIn">Іште 9 °C</text>' +
      '<text x="456" y="140" id="sHum">54 %</text>' +
      // көліктер
      '<g id="visG" transform="translate(-400 0)">' + carSVG('visCar', '#8b6a4f', '913 XYZ 05') + '</g>' +
      '<g id="carG" transform="translate(' + (carX(SG.CFG.parkX) - 270) + ' 0)">' + carSVG('ownCar', '#2f6aa0', '777 AAA 02') + '</g>' +
      '<rect x="420" y="108" width="4" height="192" fill="var(--scene-line)"/>' +
      '</svg>';
  }

  function renderScene() {
    const svg = $('#scene'); if (!svg) return;
    const s = st.s, g = st.gate, car = st.car;
    const p = g.pos / 100;
    $('#gatePanelR').setAttribute('height', Math.max(0, 190 * (1 - p)).toFixed(1));
    $('#gateTop').setAttribute('width', (190 * p * 1.05).toFixed(1));
    $('#sGate').textContent = 'Қақпа ' + (g.pos < 0.5 ? 'жабық' : Math.round(g.pos) + ' %');
    $('#sOut').textContent = 'Сыртта ' + f1(st.out.temp) + ' °C';
    $('#sIn').textContent = 'Іште ' + f1(s.temp) + ' °C';
    $('#sHum').textContent = 'ылғ. ' + Math.round(s.hum) + ' %';
    $('#sCO').textContent = Math.round(s.co) + ' ppm';
    $('#sCO').style.fill = s.co >= 100 ? 'var(--crit)' : s.co >= 35 ? 'var(--warn-ink)' : '';
    $('#lampGlow').setAttribute('opacity', st.light.on ? 1 : 0);
    $('#heatGlow').setAttribute('opacity', st.heater.on && !st.faults.heater ? 1 : 0);
    $('#heatLed').setAttribute('fill', st.heater.on ? (st.faults.heater ? '#f2a516' : '#ff5a36') : '#8a9aa6');
    $('#fanG').classList.toggle('spin', st.fan.speed > 0 && !st.faults.fan);
    $('#fanG .blade').style.animationDuration = (st.fan.speed > 0 ? (1.6 - st.fan.speed / 100 * 1.25) : 1).toFixed(2) + 's';
    $('#sFan').textContent = st.faults.fan ? 'ақау' : st.fan.speed + ' %';
    $('#coHaze').setAttribute('opacity', Math.min(0.5, s.co / 260).toFixed(3));
    $('#smokeHaze').setAttribute('opacity', Math.min(0.72, s.smoke / 110).toFixed(3));
    $('#puddle').setAttribute('rx', Math.min(150, s.water * 12).toFixed(1));
    $('#smokeLed').setAttribute('fill', s.smoke >= 8 ? '#ff3b3b' : '#8a9aa6');
    $('#pirLed').setAttribute('fill', s.motion ? '#ff3b3b' : '#8a9aa6');
    $('#waterLed').setAttribute('fill', s.water >= 1 ? '#4aa3df' : '#8a9aa6');
    $('#beacon').setAttribute('opacity', st.siren.on ? 1 : 0);
    const inside = car.state !== 'away' && car.x > 0.05;
    $('#beam').setAttribute('opacity', inside ? 1 : 0);
    $('#parkLed').setAttribute('fill', !inside ? '#556' : s.dist < 50 ? '#ff3b3b' : s.dist < 120 ? '#f2a516' : '#16c55a');
    // көлік
    const cg = $('#carG');
    cg.style.display = car.state === 'away' ? 'none' : '';
    cg.setAttribute('transform', 'translate(' + (carX(car.x) - 270).toFixed(1) + ' 0)');
    cg.querySelector('.snowcap').setAttribute('opacity', Math.min(1, car.snow * 1.2).toFixed(2));
    cg.querySelector('.exhaust').setAttribute('opacity', car.engine ? 1 : 0);
    const charging = st.charger.power > 0;
    $('#cable').setAttribute('opacity', car.state === 'parked' ? 1 : 0);
    $('#cableFlow').setAttribute('opacity', charging ? 1 : 0);
    $('#wbLed').setAttribute('fill', charging ? '#2cc2b4' : car.state === 'parked' ? '#f2a516' : '#8a9aa6');
    const vz = st.visitor, vg = $('#visG');
    vg.style.display = vz ? '' : 'none';
    if (vz) vg.setAttribute('transform', 'translate(' + (carX(vz.x) - 270).toFixed(1) + ' 0)');
    if (vz) vg.querySelector('.exhaust').setAttribute('opacity', 1);
    // камера жарқылы
    if (st.lastScan && st.lastScan.ts !== renderScene._scan) {
      renderScene._scan = st.lastScan.ts;
      const cone = $('#camCone'); cone.classList.remove('scan'); void cone.getBBox(); cone.classList.add('scan');
    }
  }

  /* ---------- Бет құрылымдары ---------- */
  function kpi(id, icon, label) {
    return '<div class="kpi" id="k-' + id + '"><div class="k-l">' + ic(icon) + label + '</div><div class="k-v num" id="kv-' + id + '">—</div><div class="k-s" id="ks-' + id + '">&nbsp;</div></div>';
  }
  function qb(id, icon, label, alert) {
    return '<button class="qb' + (alert ? ' alert' : '') + '" id="qb-' + id + '" data-act="q-' + id + '">' + ic(icon) + '<b>' + label + '</b><small id="qs-' + id + '">—</small></button>';
  }
  const SC_ORDER = ['arrive', 'leave', 'visitor', 'co_auto', 'co_manual', 'fire', 'leak', 'frost', 'obstacle', 'intrusion', 'peak'];

  const TPL = {
    dash: () =>
      '<div class="kpis">' + kpi('temp', 'thermo', 'Ішкі температура') + kpi('co', 'cloud', 'CO (улы газ)') + kpi('hum', 'drop', 'Ылғалдылық') +
      kpi('power', 'zap', 'Жалпы қуат') + kpi('energy', 'plug', 'Энергия бүгін') + kpi('soc', 'battery', 'Көлік заряды') + '</div>' +
      '<div class="grid dash"><div class="col">' +
      '<section class="card"><div class="card-h"><h2>' + ic('gate') + 'Гараж</h2><div class="tabs" id="dashChips"></div></div>' +
      '<div class="scene-wrap">' + sceneSVG() + '</div>' +
      '<div class="park" style="margin-top:12px"><span class="muted" style="font-size:12px;white-space:nowrap">Тұрақ көмекшісі</span><div class="bar"><i id="parkPtr" style="left:100%"></i></div><b class="num" id="parkTxt" style="min-width:110px;text-align:right">—</b></div>' +
      '<div class="quick">' + qb('gate', 'gate', 'Қақпа') + qb('light', 'bulb', 'Жарық') + qb('fan', 'fan', 'Желдеткіш') + qb('heater', 'flame', 'Жылыту') + qb('charge', 'plug', 'Зарядтау') + qb('arm', 'shield', 'Күзет', true) + '</div>' +
      '</section>' +
      '<div class="grid g2"><section class="card"><div class="card-h"><h2>' + ic('cloud') + 'Ауа сапасы</h2><span class="muted">CO, ppm · соңғы 15 мин</span></div><canvas class="ch" id="chDashCo"></canvas></section>' +
      '<section class="card"><div class="card-h"><h2>' + ic('zap') + 'Қуат</h2><span class="muted">кВт · шегі 9 кВт</span></div><canvas class="ch" id="chDashP"></canvas></section></div>' +
      '<section class="card"><div class="card-h"><h2>' + ic('play') + 'Сынақ сценарийлері</h2></div><div class="scen scen-grid">' +
      SC_ORDER.map((id) => '<button data-scn="' + id + '"><b>' + SG.SCENARIOS[id].name + '</b><small>' + SG.SCENARIOS[id].desc + '</small></button>').join('') +
      '<button data-scn="reset" class="reset"><b>' + SG.SCENARIOS.reset.name + '</b><small>' + SG.SCENARIOS.reset.desc + '</small></button></div></section>' +
            '</div><div class="col">' +
      '<section class="card"><div class="card-h"><h2>' + ic('bell') + 'Белсенді ескертулер</h2><button class="btn sm" data-cmd="ack_all">Қабылдау</button></div><div class="list" id="dashAlarms"></div></section>' +
      '<section class="card"><div class="card-h"><h2>' + ic('spark') + 'ИИ талдауы</h2><button class="btn sm" data-nav="ai">Сұрау</button></div><div id="dashIns"></div></section>' +
'</div></div>',

    devices: () =>
      '<div class="devs">' +
      '<section class="card dev"><div class="card-h"><h2>' + ic('gate') + 'Секциялық қақпа</h2><span class="chip" id="dGateChip">—</span></div>' +
      '<div class="big num" id="dGatePos">0<small> %</small></div><div class="meter"><i id="dGateBar" style="width:0"></i></div>' +
      '<div class="ctl"><button class="btn sm primary" data-cmd="gate_open">Ашу</button><button class="btn sm" data-cmd="gate_stop">Тоқтату</button><button class="btn sm" data-cmd="gate_close">Жабу</button><button class="btn sm" data-cmd="gate_set" data-arg="30">30 %</button></div>' +
      '<div style="margin-top:10px"><div class="row"><span>Фотодатчик (кедергі)</span><b id="dGateOb">—</b></div><div class="row"><span>Цикл саны</span><b class="num" id="dGateCyc">—</b></div><div class="row"><span>Мотор тогы</span><b class="num" id="dGateCur">—</b></div></div></section>' +
      '<section class="card dev"><div class="card-h"><h2>' + ic('bulb') + 'Жарық</h2><span class="chip" id="dLightChip">—</span></div>' +
      '<div class="row"><span>Қолмен қосу</span><button class="switch" role="switch" id="swLight" data-act="sw-light" aria-label="Жарық"></button></div>' +
      '<div class="row"><span>Қозғалыс датчигі</span><b id="dMotion">—</b></div><div class="row"><span>Автоматты өшу</span><b id="dLightDelay">—</b></div>' +
      '<p class="note" style="margin-top:10px">Қозғалыс болса жарық өзі жанады, қозғалыс тоқтаған соң өшеді. Күзет, өрт және CO дабылында мәжбүрлі қосылады.</p></section>' +
      '<section class="card dev"><div class="card-h"><h2>' + ic('fan') + 'Желдеткіш</h2><span class="chip" id="dFanChip">—</span></div>' +
      '<div class="big num" id="dFanSp">0<small> %</small></div>' +
      '<div class="field" style="margin-top:8px"><label for="fanRange">Қолмен мәні: <b id="fanRangeV">0 %</b></label><input type="range" id="fanRange" min="0" max="100" step="10" value="0"></div>' +
      '<p class="note" style="margin-top:10px" id="dFanWhy">—</p></section>' +
      '<section class="card dev"><div class="card-h"><h2>' + ic('flame') + 'Жылыту (термостат)</h2><span class="chip" id="dHeatChip">—</span></div>' +
      '<div class="big num" id="dHeatT">—</div>' +
      '<div class="row"><span>Мақсатты температура</span><span style="display:flex;gap:6px;align-items:center"><button class="btn sm icon" data-act="sp-">−</button><b class="num" id="dHeatSp">10 °C</b><button class="btn sm icon" data-act="sp+">+</button></span></div>' +
      '<div class="row"><span>Күшейту (15 °C) / қолмен</span><button class="switch" role="switch" id="swHeat" data-act="sw-heat" aria-label="Жылытқыш"></button></div>' +
      '<div class="row"><span>Сыртқы температура</span><b class="num" id="dOutT">—</b></div></section>' +
      '<section class="card dev"><div class="card-h"><h2>' + ic('plug') + 'Зарядтау станциясы</h2><span class="chip" id="dChChip">—</span></div>' +
      '<div class="big num" id="dChP">0<small> кВт</small></div>' +
      '<div class="seg" style="margin-top:8px" id="chModeSeg"><button data-cmd="charge_smart">Ақылды</button><button data-cmd="charge_now">Дереу</button><button data-cmd="charge_off">Өшір</button></div>' +
      '<div class="row" style="margin-top:8px"><span>Заряд</span><b class="num" id="dChSoc">—</b></div><div class="row"><span>Күйі</span><b id="dChWhy">—</b></div></section>' +
      '<section class="card dev"><div class="card-h"><h2>' + ic('valve') + 'Су клапаны және сирена</h2></div>' +
      '<div class="row"><span>Су клапаны</span><span style="display:flex;gap:6px;align-items:center"><b id="dValve">—</b><button class="btn sm" data-act="valve">Ауыстыру</button></span></div>' +
      '<div class="row"><span>Сирена</span><span style="display:flex;gap:6px;align-items:center"><b id="dSiren">—</b><button class="btn sm" data-cmd="siren_silence">Өшіру</button></span></div>' +
      '<div class="row"><span>Күзет</span><span style="display:flex;gap:6px;align-items:center"><b id="dArm">—</b><button class="btn sm" data-act="q-arm">Ауыстыру</button></span></div>' +
      '<div class="row"><span>Көлік қозғалтқышы</span><span style="display:flex;gap:6px;align-items:center"><b id="dEngine">—</b><button class="btn sm" data-cmd="engine_off">Өшіру</button></span></div></section>' +
      '</div>' +
      '<div class="grid g2"><section class="card"><div class="card-h"><h2>' + ic('pulse') + 'Датчиктер</h2><span class="muted">Мәнді қолмен беріп, жүйенің реакциясын тексеруге болады</span></div>' +
      '<div class="tbl-wrap"><table class="tbl sensors-t"><thead><tr><th>Датчик</th><th>Мәні</th><th>Күйі</th><th>Қолмен беру</th></tr></thead><tbody>' +
      [['temp', 'Температура', '°C'], ['co', 'CO (көміртегі тотығы)', 'ppm'], ['hum', 'Ылғалдылық', '%'], ['smoke', 'Түтін', '%'], ['water', 'Су деңгейі (еден)', 'мм'], ['dist', 'Ультрадыбыстық арақашықтық', 'см']].map(([k, n, u]) =>
        '<tr><td>' + n + '</td><td class="mono" id="sv-' + k + '">—</td><td id="ss-' + k + '">—</td><td>' + (k === 'dist' ? '<span class="muted">тек оқу</span>' : '<span style="display:flex;gap:6px"><input class="inp sm" type="number" step="any" id="si-' + k + '" aria-label="' + n + '"><button class="btn sm" data-act="setsens" data-arg="' + k + '">Орнату</button></span>') + '</td></tr>').join('') +
      '<tr><td>Қозғалыс (PIR)</td><td class="mono" id="sv-motion">—</td><td></td><td></td></tr><tr><td>Фотодатчик (қақпа)</td><td class="mono" id="sv-ob">—</td><td></td><td></td></tr>' +
      '</tbody></table></div></section>' +
      '<section class="card"><div class="card-h"><h2>' + ic('x') + 'Ақау имитациясы</h2><span class="muted">Жүйені тексеру үшін</span></div>' +
      [['heater', 'Жылытқыш ақауы (қосылады, бірақ жылытпайды)'], ['fan', 'Желдеткіш ақауы'], ['leak', 'Су құбыры жарылды'], ['fire', 'Түтін / өрт'], ['intruder', 'Бөгде адам (қозғалыс)'], ['obstacle', 'Қақпа астында кедергі'], ['gateWear', 'Қақпа моторының тозуы (+0,35 А)']].map(([k, n]) =>
        '<div class="row dev" style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-top:1px solid var(--line-2)"><span>' + n + '</span><button class="switch" role="switch" data-act="fault" data-arg="' + k + '" id="fl-' + k + '" aria-label="' + n + '"></button></div>').join('') +
      '<div class="row" style="display:flex;justify-content:space-between;align-items:center;padding:9px 0;border-top:1px solid var(--line-2)"><span>Сыртқы температура</span><span style="display:flex;gap:6px"><input class="inp sm" type="number" id="outT" aria-label="Сыртқы температура"><button class="btn sm" data-act="setout">Орнату</button></span></div>' +
      '</section></div>',

    rules: () =>
      '<section class="card"><div class="card-h"><h2>' + ic('zap') + 'Автоматтандыру ережелері</h2><span class="muted">Шекті өзгертіп, ережені қосуға не өшіруге болады</span></div>' +
      '<div class="tbl-wrap"><table class="tbl" id="rulesT"><thead><tr><th>Ереже</th><th>Шек</th><th>Қалыпқа келу</th><th>Әрекет</th><th>Түрі</th><th>Күйі</th><th>Қосулы</th></tr></thead><tbody>' +
      st.rules.map((r) => '<tr data-rule="' + r.id + '"><td><b>' + esc(r.name) + '</b><div class="muted" style="font-size:12px">' + esc(r.desc) + '</div></td>' +
        '<td>' + (r.op === 'event' && r.id !== 'autolight' ? '<span class="muted">оқиға</span>' : '<span style="display:flex;align-items:center;gap:4px">' + (r.op === '<=' ? '≤' : r.op === 'event' ? '' : '≥') + '<input class="inp sm" type="number" step="any" data-rf="on" value="' + r.on + '" aria-label="Шек"> <span class="muted">' + r.unit + '</span></span>') + '</td>' +
        '<td>' + (r.op === 'event' || r.id === 'autoclose' ? '<span class="muted">—</span>' : '<input class="inp sm" type="number" step="any" data-rf="off" value="' + r.off + '" aria-label="Қалыпқа келу шегі">') + '</td>' +
        '<td>' + esc(r.action) + '</td><td>' + (r.safety ? '<span class="chip crit nodot">Қауіпсіздік</span>' : '<span class="chip acc nodot">Жайлылық</span>') + '</td>' +
        '<td data-rs></td><td><button class="switch" role="switch" data-act="rule-toggle" aria-label="Ережені қосу"></button></td></tr>').join('') +
      '</tbody></table></div></section>' +
      '<div class="grid g3">' +
      '<section class="card"><div class="card-h"><h2>' + ic('pulse') + 'Гистерезис</h2></div><p>Ереже бір шекте қосылып, басқа, қауіпсіз шекте өшеді. Мысалы, CO 35 ppm-де желдеткіш қосылады, ал тек 25 ppm-нен төмен түскенде ғана өшеді. Осылайша құрылғы қайта-қайта қосылып-өшпейді.</p></section>' +
      '<section class="card"><div class="card-h"><h2>' + ic('shield') + 'Қауіпсіздік блоктауы</h2></div><p>«Қауіпсіздік» ережелері (CO, өрт, су, аяз, кедергі, қуат шегі) <b>Қолмен</b> режимде де жұмыс істейді. Пайдаланушы мен ИИ-дің қауіпті командалары (мысалы, CO жоғары кезде қақпаны жабу) қабылданбайды.</p></section>' +
      '<section class="card"><div class="card-h"><h2>' + ic('sliders') + 'Төрт режим</h2></div><dl class="kv"><dt>Авто</dt><dd>барлық ереже</dd><dt>Қолмен</dt><dd>тек қауіпсіздік ережелері</dd><dt>Үнемдеу</dt><dd>термостат 5 °C, жарық тез сөнеді</dd><dt>Кетіп қалдым</dt><dd>күзет + үнемдеу, қақпа жабық</dd></dl></section>' +
      '</div>',

    access: () =>
      '<div class="grid g2"><section class="card"><div class="card-h"><h2>' + ic('scan') + 'Камера және нөмір тану (ANPR)</h2><span class="chip acc nodot" id="camChip">Күту</span></div>' +
      '<div class="cam"><svg id="camSvg" viewBox="0 0 640 360"></svg><div class="osd" id="camOsd">CAM-01 · Қақпа алды</div><div class="rec">● REC</div></div>' +
      '<div class="pipeline" id="pipeline"></div></section>' +
      '<div class="col"><section class="card" id="pendingCard"><div class="card-h"><h2>' + ic('car') + 'Қақпа алдында</h2></div><div id="pendingBox"></div></section>' +
      '<section class="card"><div class="card-h"><h2>' + ic('key') + 'Ақ тізім</h2></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Нөмір</th><th>Иесі</th><th></th></tr></thead><tbody id="wlBody"></tbody></table></div>' +
      '<div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap"><input class="inp" id="wlPlate" placeholder="123 ABC 02" style="width:130px" aria-label="Нөмір"><input class="inp" id="wlOwner" placeholder="Иесі" style="flex:1;min-width:120px" aria-label="Иесі"><button class="btn sm primary" data-act="wl-add">' + ic('plus') + 'Қосу</button></div></section>' +
      '<section class="card"><div class="card-h"><h2>' + ic('key') + 'Қонақ рұқсаты (уақытша)</h2></div><div class="list" id="guestList"></div>' +
      '<div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap"><input class="inp" id="gPlate" placeholder="512 KZA 02" style="width:130px" aria-label="Қонақ нөмірі"><select class="inp" id="gHours" aria-label="Мерзімі"><option value="2">2 сағат</option><option value="6">6 сағат</option><option value="24">1 тәулік</option></select><button class="btn sm primary" data-act="g-add">Беру</button></div></section></div></div>' +
      '<section class="card"><div class="card-h"><h2>' + ic('chart') + 'Кіру журналы</h2></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Уақыт</th><th>Нөмір</th><th>Кім</th><th>Шешім</th><th>Кім шешті</th></tr></thead><tbody id="accBody"></tbody></table></div></section>',

    energy: () =>
      '<div class="kpis">' + kpi('ep', 'zap', 'Қазіргі қуат') + kpi('ek', 'plug', 'Бүгін') + kpi('ec', 'chart', 'Құны бүгін') + kpi('et', 'pulse', 'Қазіргі тариф') + kpi('ef', 'spark', 'Тәулік болжамы') + kpi('es', 'battery', 'Заряд') + '</div>' +
      '<div class="grid g2"><section class="card"><div class="card-h"><h2>' + ic('zap') + 'Қуат үлесі (қазір)</h2></div><div style="display:grid;grid-template-columns:200px 1fr;gap:16px;align-items:center"><canvas id="chDonut" style="width:200px;height:200px"></canvas><div class="list" id="donutLeg"></div></div></section>' +
      '<section class="card"><div class="card-h"><h2>' + ic('battery') + 'Ақылды зарядтау жоспарлаушысы</h2><span class="chip" id="evChip">—</span></div>' +
      '<div class="socbar"><i id="evBar" style="width:0"></i><u id="evTarget" style="left:80%"></u></div>' +
      '<div style="display:flex;justify-content:space-between;margin-top:4px" class="muted"><span id="evSoc">—</span><span id="evTgtTxt">мақсат 80 %</span></div>' +
      '<div class="grid g2" style="margin-top:12px;gap:12px"><div class="field"><label for="evTgt">Мақсатты заряд: <b id="evTgtV">80 %</b></label><input type="range" id="evTgt" min="20" max="100" step="5"></div>' +
      '<div class="field"><label for="evDep">Кету уақыты</label><input class="inp" type="time" id="evDep"></div></div>' +
      '<div class="note acc" style="margin-top:12px" id="evPlan">—</div></section></div>' +
      '<div class="grid g2"><section class="card"><div class="card-h"><h2>' + ic('chart') + 'Сағат бойынша тұтыну</h2><span class="muted">кВт·сағ, бүгін · түнгі тариф 23:00–07:00</span></div><canvas class="ch" id="chHours"></canvas></section>' +
      '<section class="card"><div class="card-h"><h2>' + ic('plug') + 'Құрылғылар бойынша (бүгін)</h2></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Құрылғы</th><th>Қазір, кВт</th><th>Бүгін, кВт·сағ</th><th>Үлесі</th></tr></thead><tbody id="devEnergy"></tbody></table></div>' +
      '<p class="note" style="margin-top:10px">Тариф мәндері мысал ретінде алынған: күндіз ' + SG.CFG.tariffDay + ' ₸, түнде ' + SG.CFG.tariffNight + ' ₸ / кВт·сағ. Қуат шегі — ' + st.rules.find((r) => r.id === 'power').on + ' кВт (кіріс автоматы).</p></section></div>',

    alarms: () =>
      '<section class="card"><div class="card-h"><h2>' + ic('bell') + 'Белсенді ескертулер</h2><div class="tabs"><button class="btn sm" data-cmd="siren_silence">' + ic('siren') + 'Сиренаны өшіру</button><button class="btn sm" data-cmd="ack_all">Барлығын қабылдау</button></div></div><div class="list" id="alList"></div></section>' +
      '<section class="card"><div class="card-h"><h2>' + ic('chart') + 'Оқиғалар журналы</h2><div class="tabs"><div class="seg" id="evFilter"><button data-flt="all" aria-pressed="true">Барлығы</button><button data-flt="crit">Апат</button><button data-flt="warn">Ескерту</button><button data-flt="info">Ақпарат</button></div><button class="btn sm" data-act="exp-events">' + ic('download') + 'CSV</button></div></div>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Уақыт</th><th>Деңгей</th><th>Оқиға</th><th>Толығырақ</th></tr></thead><tbody id="evBody"></tbody></table></div></section>',

    history: () =>
      '<div class="card-h" style="margin:0"><div class="seg" id="rangeSeg"><button data-rng="900" aria-pressed="true">15 мин</button><button data-rng="3600">1 сағ</button><button data-rng="21600">6 сағ</button><button data-rng="0">Барлығы</button></div><span class="muted">Виртуалды уақыт · әр 5 секунд сайын жазылады</span></div>' +
      '<div class="grid g2">' +
      '<section class="card"><div class="card-h"><h2>' + ic('thermo') + 'Температура, °C</h2></div><canvas class="ch tall" id="chT"></canvas><div class="legend"><span><i style="background:var(--m2)"></i>Іште</span><span><i style="background:var(--m3)"></i>Сыртта</span><span><i style="background:var(--warn)"></i>Аяздан қорғау шегі</span></div></section>' +
      '<section class="card"><div class="card-h"><h2>' + ic('cloud') + 'CO, ppm</h2></div><canvas class="ch tall" id="chCO"></canvas><div class="legend"><span><i style="background:var(--m7)"></i>CO</span><span><i style="background:var(--warn)"></i>Желдету 35</span><span><i style="background:var(--crit)"></i>Қауіпті 100</span></div></section>' +
      '<section class="card"><div class="card-h"><h2>' + ic('drop') + 'Ылғалдылық, %</h2></div><canvas class="ch tall" id="chH"></canvas></section>' +
      '<section class="card"><div class="card-h"><h2>' + ic('zap') + 'Қуат, кВт және заряд, %</h2></div><canvas class="ch tall" id="chP"></canvas><div class="legend"><span><i style="background:var(--m1)"></i>Қуат</span><span><i style="background:var(--m4)"></i>Заряд ÷ 10</span><span><i style="background:var(--crit)"></i>Шегі</span></div></section>' +
      '</div>',

    ai: () =>
      '<div class="grid ai-grid"><section class="card chat" style="min-height:620px"><div class="card-h"><h2>' + ic('spark') + 'Гараж-ИИ</h2><div class="ai-engine"><span class="chip acc" id="engChip">Жергілікті ИИ</span><button class="btn sm" data-act="chat-clear">Тазалау</button></div></div>' +
      chatBody('main') + '</section>' +
      '<div class="col"><section class="card"><div class="card-h"><h2>' + ic('pulse') + 'ИИ талдауы (нақты уақытта)</h2></div><div id="aiIns"></div></section>' +
      '<section class="card"><div class="card-h"><h2>' + ic('gear') + 'Болжамды қызмет көрсету</h2></div><canvas class="ch" id="chGate"></canvas><p class="muted" style="font-size:12px;margin-top:6px" id="gateTxt">—</p></section>' +
      '<section class="card"><div class="card-h"><h2>' + ic('chart') + 'Есеп</h2></div><button class="btn primary" data-act="report" style="width:100%">Күндізгі есепті құру</button><p class="muted" style="font-size:12px;margin-top:8px">ИИ күндізгі энергияны, оқиғаларды және кеңестерді қорытындылайды.</p></section></div></div>',

    settings: () =>
      '<div class="grid g2"><section class="card"><div class="card-h"><h2>' + ic('db') + 'Деректер қоры</h2><span class="chip ok">localStorage · жергілікті</span></div>' +
      '<dl class="kv" id="dbStats"></dl>' +
      '<div class="tabs" style="margin-top:12px"><button class="btn sm" data-act="exp-json">' + ic('download') + 'JSON экспорт</button><button class="btn sm" data-act="imp-json">' + ic('upload') + 'JSON импорт</button><button class="btn sm" data-act="exp-csv">' + ic('download') + 'Тарих CSV</button><button class="btn sm danger" data-act="reset-all">' + ic('trash') + 'Барлығын өшіру</button></div>' +
      '<p class="note" style="margin-top:12px">Күй әр 10 секунд сайын браузерге сақталады: ережелер, ақ тізім, қонақтар, оқиғалар, тарих, энергия. Бетті жаңартсаңыз, деректер жоғалмайды. Интернет қажет емес.</p></section>' +
      '<section class="card"><div class="card-h"><h2>' + ic('spark') + 'Бұлттық ИИ (міндетті емес)</h2><span class="chip" id="cloudChip">Өшірулі</span></div>' +
      '<div class="field"><label>ИИ қозғалтқышы</label><div class="seg" id="engSeg"><button data-eng="local">Жергілікті (интернетсіз)</button><button data-eng="cloud">Claude API</button></div></div>' +
      '<div class="field" style="margin-top:10px"><label for="apiKey">Anthropic API кілті (тек осы браузерде сақталады)</label><input class="inp" type="password" id="apiKey" placeholder="sk-ant-…" autocomplete="off"></div>' +
      '<div class="field" style="margin-top:10px"><label for="apiModel">Модель</label><input class="inp" id="apiModel"></div>' +
      '<p class="note" style="margin-top:12px">Бұлттық режимде модель гараж күйін JSON түрінде алады және тек <span class="mono">garage_command</span> құралы арқылы басқарады. Әр команда сол қауіпсіздік валидаторынан өтеді. Байланыс болмаса, жергілікті ИИ-ге автоматты түрде ауысады.</p></section></div>' +
      '<div class="grid g3"><section class="card"><div class="card-h"><h2>' + ic('key') + 'Қауіпсіздік</h2></div><div class="field"><label for="pinNew">Күзет PIN-коды (4 сан)</label><div style="display:flex;gap:6px"><input class="inp" id="pinNew" inputmode="numeric" maxlength="4" placeholder="••••" style="width:100px"><button class="btn sm" data-act="pin">Өзгерту</button></div></div><p class="muted" style="font-size:12px;margin-top:8px">Демо PIN: 1234. Күзетті өшіру — PIN арқылы ғана, ИИ PIN-ді болжай алмайды.</p></section>' +
      '<section class="card"><div class="card-h"><h2>' + ic('volume') + 'Интерфейс</h2></div><div class="row" style="display:flex;justify-content:space-between;align-items:center;padding:6px 0"><span>ИИ жауабын дауыстап оқу</span><button class="switch" role="switch" id="swTts" data-act="tts" aria-label="Дауыс"></button></div><div class="row" style="display:flex;justify-content:space-between;align-items:center;padding:6px 0"><span>Қараңғы тақырып</span><button class="switch" role="switch" id="swDark" data-act="theme" aria-label="Қараңғы тақырып"></button></div></section>' +
      '<section class="card"><div class="card-h"><h2>' + ic('gate') + 'Жоба туралы</h2></div><dl class="kv"><dt>Жоба</dt><dd>Smart Garage</dd><dt>Технология</dt><dd>HTML, CSS, JavaScript (кітапханасыз)</dd><dt>Модульдер</dt><dd>core · ai · charts · app</dd><dt>Сақтау</dt><dd>localStorage, JSON/CSV</dd></dl></section></div>',
  };

  function chatBody(where) {
    return '<div class="msgs" id="msgs-' + where + '" aria-live="polite"></div>' +
      '<div class="chips">' + ['Жағдай қалай?', 'Қақпаны аш', 'Зарядтау қашан толады?', 'Неге дабыл?', 'Кеңес бер', 'Мотор қашан жөндеу керек?', 'Көмек'].map((q) => '<button data-q="' + q + '">' + q + '</button>').join('') + '</div>' +
      '<form class="composer" data-chat="' + where + '"><button type="button" class="btn icon mic" data-act="mic" title="Дауыспен айту" aria-label="Микрофон">' + ic('mic') + '</button><input name="q" autocomplete="off" placeholder="Мысалы: жарықты қос және қақпаны жап" aria-label="Хабарлама"><button class="btn primary" type="submit" aria-label="Жіберу">' + ic('send') + '</button></form>';
  }

  function buildViews() {
    $('#views').innerHTML = VIEWS.map((v) => '<section class="view" id="v-' + v.id + '" hidden>' + TPL[v.id]() + '</section>').join('');
    $('#drawer').innerHTML = '<div class="card-h"><h2>' + ic('spark') + 'Гараж-ИИ</h2><button class="btn sm icon" data-act="drawer" aria-label="Жабу">' + ic('x') + '</button></div><div class="chat" style="flex:1;min-height:0;display:flex;flex-direction:column">' + chatBody('drawer') + '</div>';
    renderChat();
  }

  function show(id) {
    view = id;
    VIEWS.forEach((v) => { $('#v-' + v.id).hidden = v.id !== id; });
    $$('.nav-item').forEach((a) => a.setAttribute('aria-current', a.dataset.nav === id ? 'page' : 'false'));
    const v = VIEWS.find((x) => x.id === id);
    $('#vTitle').textContent = v.name; $('#vSub').textContent = v.sub;
    $('#fab').hidden = id === 'ai';
    if (id === 'ai') $('#drawer').hidden = true;
    sig = {};
    render(true);
    if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id + location.search.replace(/^\?/, '?').replace(/^\?$/, ''));
  }

  /* ---------- Жаңарту ---------- */
  let sig = {};
  const changed = (k, v) => { const s = JSON.stringify(v); if (sig[k] === s) return false; sig[k] = s; return true; };
  const setT = (id, t) => { const e = document.getElementById(id); if (e && e.textContent !== String(t)) e.textContent = t; };
  const setH = (id, h) => { const e = document.getElementById(id); if (e && e.innerHTML !== h) e.innerHTML = h; };
  const setV = (el, v) => { if (el && document.activeElement !== el && String(el.value) !== String(v)) el.value = v; };
  const chip = (id, cls, text) => { const e = document.getElementById(id); if (!e) return; e.className = 'chip ' + cls; e.textContent = text; };
  const sw = (el, on) => { if (el) el.setAttribute('aria-checked', on ? 'true' : 'false'); };

  function renderTop() {
    setT('clock', U.hhmmss(st.clock));
    $('#pauseBtn').innerHTML = ic(st.paused ? 'play' : 'pause');
    setV($('#speedSel'), st.speed);
    $$('#modeSeg button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.arg === st.mode ? 'true' : 'false'));
    const n = SG.activeAlarms(st).filter((a) => !a.acked).length;
    ['bellCnt', 'navCnt'].forEach((id) => { const e = document.getElementById(id); if (e) { e.hidden = !n; e.textContent = n; } });
    setH('navFoot', 'Режим: <b>' + SG.MODES[st.mode].name + '</b><br>Күзет: <b>' + (st.armed ? 'қосулы' : 'өшірулі') + '</b> · ×' + st.speed);
  }

  function stat(v, warn, crit, lower) {
    if (lower) return v <= crit ? 'crit' : v <= warn ? 'warn' : 'ok';
    return v >= crit ? 'crit' : v >= warn ? 'warn' : 'ok';
  }
  function setKpi(id, val, unit, sub, st_) {
    setH('kv-' + id, val + (unit ? '<small>' + unit + '</small>' : ''));
    setT('ks-' + id, sub);
    const k = document.getElementById('k-' + id); if (k) k.dataset.st = st_ || 'ok';
  }

  function alarmHTML(a, full) {
    let acts = '';
    if (a.ruleId === 'visitor' && a.active && st.pending) acts = '<div class="acts"><button class="btn sm primary" data-cmd="allow_visitor">Рұқсат беру</button><button class="btn sm" data-cmd="deny_visitor">Бас тарту</button></div>';
    else if (a.ruleId === 'intrusion' && a.active) acts = '<div class="acts"><button class="btn sm" data-act="disarm-prompt">Күзетті өшіру (PIN)</button></div>';
    else if ((a.ruleId === 'co_vent' || a.ruleId === 'co_crit') && a.active && st.car.engine) acts = '<div class="acts"><button class="btn sm" data-cmd="engine_off">Қозғалтқышты қашықтан өшіру</button></div>';
    return '<div class="alarm" data-sev="' + a.sev + '" data-acked="' + (a.acked || !a.active) + '"><span class="dot"></span><div><b>' + esc(a.title) + '</b><p>' + esc(a.text) + '</p>' + acts + '</div><time>' + U.hhmm(a.ts) + (full && !a.active ? '<br>жабылды' : '') + '</time></div>';
  }
  const emptyBox = (t, s) => '<div class="empty"><b>' + t + '</b><span>' + s + '</span></div>';
  const ICON_OF = { flame: 'flame', bolt: 'zap', gear: 'gear', pulse: 'pulse', drop: 'drop', snow: 'snow', shield: 'shield', gate: 'gate', chart: 'chart' };
  function insightsHTML(list) { return list.map((x) => '<div class="insight" data-sev="' + x.sev + '"><span class="ic">' + ic(ICON_OF[x.icon] || 'spark') + '</span><div><b>' + esc(x.title) + '</b><p>' + esc(x.text) + '</p></div></div>').join(''); }

  const R = {
    dash(force) {
      const s = st.s;
      setKpi('temp', f1(s.temp), ' °C', 'Сыртта ' + f1(st.out.temp) + ' °C · термостат ' + st.heater.setpoint + ' °C', st.flags.frost ? 'warn' : 'ok');
      setKpi('co', Math.round(s.co), ' ppm', s.co >= 100 ? 'ҚАУІПТІ · қақпа ашылды' : s.co >= 35 ? 'Жоғары · желдету қосулы' : 'Қалыпты (шек 35)', stat(s.co, 35, 100));
      setKpi('hum', Math.round(s.hum), ' %', st.car.snow > 0.05 && st.car.state === 'parked' ? 'Қар еріп жатыр' : 'Түтін ' + Math.round(s.smoke) + ' % · су ' + f1(s.water) + ' мм', s.smoke >= 8 || s.water >= 1 ? 'crit' : stat(s.hum, 75, 101));
      setKpi('power', f1(s.power), ' кВт', 'Шегі ' + st.rules.find((r) => r.id === 'power').on + ' кВт' + (st.charger.limited ? ' · теңгерім' : ''), s.power >= 8.8 ? 'warn' : 'ok');
      setKpi('energy', f1(st.energy.kwh), ' кВт·сағ', '≈ ' + f0(st.energy.cost) + ' ₸ · тариф ' + U.tariff(st.clock) + ' ₸', 'ok');
      setKpi('soc', st.car.state === 'away' ? '—' : Math.round(st.car.soc), st.car.state === 'away' ? '' : ' %', st.car.state === 'away' ? 'Көлік гаражда жоқ' : (st.charger.power > 0 ? '⚡ ' + f1(st.charger.power) + ' кВт · ' : '') + st.charger.reason, 'ok');
      renderScene();
      const carTxt = { parked: 'Көлік гаражда', away: 'Көлік жоқ', arriving: 'Көлік кіруде', leaving: 'Көлік шығуда' }[st.car.state];
      setH('dashChips', '<span class="chip ' + (st.mode === 'manual' ? 'warn' : 'acc') + '">' + SG.MODES[st.mode].name + '</span><span class="chip ' + (st.armed ? 'info' : '') + '">' + (st.armed ? 'Күзет қосулы' : 'Күзет өшірулі') + '</span><span class="chip ' + (st.car.state === 'parked' ? 'ok' : 'warn') + '">' + carTxt + '</span>');
      const inside = st.car.state !== 'away' && st.car.x > 0.05;
      const d = s.dist;
      $('#parkPtr').style.left = (inside ? Math.min(100, d / 250 * 100) : 100) + '%';
      setT('parkTxt', inside ? (d < 50 ? 'СТОП · ' : d < 120 ? 'Баяу · ' : '') + d + ' см' : '—');
      // жылдам батырмалар
      const qs = (id, on, txt) => { const b = document.getElementById('qb-' + id); if (b) b.setAttribute('aria-pressed', on ? 'true' : 'false'); setT('qs-' + id, txt); };
      qs('gate', st.gate.pos > 0.5, st.gate.pos < 0.5 ? 'Жабық · ашу' : st.gate.pos > 99.5 ? 'Ашық · жабу' : Math.round(st.gate.pos) + ' %');
      qs('light', st.light.on, st.light.on ? (st.light.user ? 'Қосулы' : 'Авто қосулы') : 'Өшірулі');
      qs('fan', st.fan.speed > 0, st.fan.speed > 0 ? st.fan.speed + ' %' + (st.fan.user < st.fan.speed ? ' · авто' : '') : 'Өшірулі');
      qs('heater', st.heater.on, (st.heater.on ? 'Қосулы' : 'Өшірулі') + ' · ' + st.heater.setpoint + ' °C');
      qs('charge', st.charger.power > 0, { smart: 'Ақылды', now: 'Дереу', off: 'Өшірулі' }[st.charger.mode] + (st.charger.power > 0 ? ' · ' + f1(st.charger.power) + ' кВт' : ''));
      qs('arm', st.armed, st.armed ? 'Қосулы' : 'Өшірулі');
      const al = SG.activeAlarms(st);
      if (changed('dashAl', al.map((a) => [a.id, a.acked, !!st.pending]))) setH('dashAlarms', al.length ? al.slice(0, 5).map((a) => alarmHTML(a)).join('') : emptyBox('Белсенді ескерту жоқ', 'Барлық көрсеткіш қалыпты шекте'));
      if (force || tickN % 8 === 0) setH('dashIns', insightsHTML(SGAI.insights(st).slice(0, 4)));
      if (force || tickN % 4 === 0) {
        const h = st.hist.filter((x) => x.t > st.clock - 900e3);
        Charts.line($('#chDashCo'), [{ name: 'CO', color: cssv('--m7'), data: h.map((x) => ({ x: x.t, y: x.co })), fill: true }], { min: 0, lines: [{ y: 35, label: '35', color: cssv('--warn') }, { y: 100, label: '100', color: cssv('--crit') }] });
        Charts.line($('#chDashP'), [{ name: 'P', color: cssv('--m1'), data: h.map((x) => ({ x: x.t, y: x.p })), fill: true, step: true }], { min: 0, lines: [{ y: 9, label: 'шегі', color: cssv('--crit') }] });
      }
    },
    devices() {
      const s = st.s, g = st.gate;
      setH('dGatePos', Math.round(g.pos) + '<small> %</small>'); $('#dGateBar').style.width = g.pos + '%';
      const moving = g.pos !== g.target;
      chip('dGateChip', moving ? 'warn' : g.pos > 0.5 ? 'info' : 'ok', moving ? (g.target > g.pos ? 'Ашылуда' : 'Жабылуда') : g.pos > 0.5 ? 'Ашық' : 'Жабық');
      setH('dGateOb', s.obstacle ? '<span class="chip warn">Кедергі бар</span>' : '<span class="chip ok">Бос</span>');
      setT('dGateCyc', f0(g.cycles)); setT('dGateCur', g.current ? g.current.toFixed(2).replace('.', ',') + ' А' : '0 А (тоқтап тұр)');
      chip('dLightChip', st.light.on ? 'ok' : '', st.light.on ? 'Қосулы' : 'Өшірулі'); sw($('#swLight'), st.light.user);
      setH('dMotion', s.motion ? '<span class="chip warn">Қозғалыс бар</span>' : '<span class="chip">Жоқ</span>');
      setT('dLightDelay', Math.round(st.rules.find((r) => r.id === 'autolight').on * SG.MODES[st.mode].lightDelay) + ' с');
      chip('dFanChip', st.faults.fan ? 'crit' : st.fan.speed ? 'ok' : '', st.faults.fan ? 'Ақау' : st.fan.speed ? 'Жұмыс' : 'Өшірулі');
      setH('dFanSp', st.fan.speed + '<small> %</small>'); setV($('#fanRange'), st.fan.user); setT('fanRangeV', st.fan.user + ' %');
      const why = []; if (st.flags.co_vent || st.flags.co_crit) why.push('CO ережесі: 100 %'); if (st.flags.humid) why.push('ылғалдылық ережесі: 40 %'); if (st.flags.smoke) why.push('өрт: желдеткіш бұғатталған');
      setT('dFanWhy', why.length ? 'Автоматика: ' + why.join(', ') : 'Автоматика талап етпейді. Мәні = қолмен берілген мән.');
      chip('dHeatChip', st.faults.heater ? 'crit' : st.heater.on ? 'ok' : '', st.faults.heater ? 'Ақау' : st.heater.on ? 'Қыздыруда' : 'Күту');
      setH('dHeatT', f1(s.temp) + '<small> °C</small>'); setT('dHeatSp', st.heater.setpoint + ' °C'); sw($('#swHeat'), st.heater.user); setT('dOutT', f1(st.out.temp) + ' °C');
      chip('dChChip', st.charger.power > 0 ? 'ok' : st.car.state === 'parked' ? 'info' : '', st.charger.power > 0 ? 'Зарядталуда' : st.car.state === 'parked' ? 'Қосылған' : 'Көлік жоқ');
      setH('dChP', f1(st.charger.power) + '<small> кВт</small>'); setT('dChSoc', Math.round(st.car.soc) + ' % / ' + st.charger.target + ' %'); setT('dChWhy', st.charger.reason);
      $$('#chModeSeg button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.cmd === 'charge_' + st.charger.mode ? 'true' : 'false'));
      setH('dValve', st.valve.open ? '<span class="chip ok">Ашық</span>' : '<span class="chip crit">Жабық</span>');
      setH('dSiren', st.siren.on ? '<span class="chip crit">Дабыл</span>' : '<span class="chip">Тыныш</span>');
      setH('dArm', st.armed ? '<span class="chip info">Қосулы</span>' : '<span class="chip">Өшірулі</span>');
      setH('dEngine', st.car.engine ? '<span class="chip warn">Жұмыс істеп тұр</span>' : '<span class="chip">Өшірулі</span>');
      const sv = { temp: [s.temp, '°C', st.flags.frost ? 'warn' : 'ok'], co: [s.co, 'ppm', stat(s.co, 35, 100)], hum: [s.hum, '%', stat(s.hum, 75, 101)], smoke: [s.smoke, '%', stat(s.smoke, 3, 8)], water: [s.water, 'мм', stat(s.water, 0.3, 1)], dist: [s.dist, 'см', s.dist < 50 ? 'warn' : 'ok'] };
      Object.entries(sv).forEach(([k, [v, u, c]]) => { setT('sv-' + k, f1(v) + ' ' + u); setH('ss-' + k, '<span class="chip ' + c + '">' + { ok: 'Қалыпты', warn: 'Ескерту', crit: 'Апат' }[c] + '</span>'); });
      setT('sv-motion', s.motion ? 'иә' : 'жоқ'); setT('sv-ob', s.obstacle ? 'кедергі' : 'бос');
      Object.keys(st.faults).forEach((k) => sw($('#fl-' + k), !!st.faults[k]));
      setV($('#outT'), st.out.temp);
    },
    rules() {
      $$('#rulesT tr[data-rule]').forEach((tr) => {
        const r = st.rules.find((x) => x.id === tr.dataset.rule);
        const on = SG.ruleOn(st, r.id), act = !!st.flags[r.id];
        sw(tr.querySelector('.switch'), r.enabled);
        tr.dataset.active = act; tr.dataset.sev = r.sev;
        const html = !r.enabled ? '<span class="chip">Өшірулі</span>' : !on ? '<span class="chip warn nodot">Режимде өшік</span>' : act ? '<span class="chip ' + (r.sev === 'crit' ? 'crit' : 'warn') + '">Белсенді</span>' : '<span class="chip ok">Қалыпты</span>';
        const td = tr.querySelector('[data-rs]'); if (td.innerHTML !== html) td.innerHTML = html;
        $$('input[data-rf]', tr).forEach((inp) => setV(inp, r[inp.dataset.rf]));
      });
    },
    access() {
      const sc = st.lastScan;
      if (changed('scan', sc && sc.ts)) {
        $('#camSvg').innerHTML = camSVG(sc);
        setH('pipeline', sc ? sc.steps.map((x, i) => '<div class="pipe"><i>' + (i + 1) + '</i><span>' + x.name + '</span><span class="mono muted">' + x.ms + ' мс</span></div>').join('') +
          '<div class="pipe"><i>✓</i><span><span class="plate">' + esc(sc.plate) + '</span> · сенімділік <b>' + Math.round(sc.conf * 100) + ' %</b></span><span>' + (sc.match ? '<span class="chip ok">' + esc(sc.match.name) + '</span>' : '<span class="chip warn">Белгісіз</span>') + '</span></div>' :
          '<p class="muted">Әзірге көлік танылмады. Басты панельдегі «Иесі үйге келді» немесе «Бөгде көлік» сценарийін іске қосыңыз.</p>');
        chip('camChip', sc ? (sc.match ? 'ok' : 'warn') : 'acc', sc ? (sc.match ? 'Танылды' : 'Белгісіз нөмір') : 'Күту');
      }
      setT('camOsd', 'CAM-01 · Қақпа алды · ' + U.hhmmss(st.clock));
      if (changed('pending', [st.pending, st.visitor && st.visitor.state, st.car.state])) {
        setH('pendingBox', st.pending ? '<div class="alarm" data-sev="warn"><span class="dot"></span><div><b>Бөгде көлік: <span class="plate">' + esc(st.pending.plate) + '</span></b><p>Ақ тізімде жоқ. Кіргізу керек пе?</p><div class="acts"><button class="btn sm primary" data-cmd="allow_visitor">Рұқсат беру</button><button class="btn sm" data-cmd="deny_visitor">Бас тарту</button></div></div><time>' + U.hhmm(st.pending.ts) + '</time></div>' :
          emptyBox('Қақпа алдында ешкім жоқ', st.car.state === 'parked' ? 'Иесінің көлігі гаражда' : 'Күту режимі'));
      }
      if (changed('wl', st.whitelist)) setH('wlBody', st.whitelist.map((w) => '<tr><td><span class="plate">' + esc(w.plate) + '</span></td><td>' + esc(w.owner) + '</td><td style="text-align:right">' + (w.role === 'owner' ? '' : '<button class="btn sm icon" data-act="wl-del" data-arg="' + esc(w.plate) + '" aria-label="Өшіру">' + ic('trash') + '</button>') + '</td></tr>').join(''));
      const gs = st.guests.map((g) => [g.plate, g.until > st.clock, Math.ceil((g.until - st.clock) / 60000)]);
      if (changed('guests', gs.map((x) => [x[0], x[1], Math.floor(x[2] / 10)]))) setH('guestList', st.guests.length ? st.guests.map((g) => '<div class="alarm" data-sev="info"><span class="dot"></span><div><b><span class="plate">' + esc(U.fmtPlate(g.plate)) + '</span></b><p>' + (g.until > st.clock ? 'Белсенді: ' + U.hhmm(g.until) + '-ге дейін' : 'Мерзімі өтті') + '</p></div><time>' + esc(g.name) + '</time></div>').join('') : emptyBox('Қонақ рұқсаты жоқ', 'ИИ-ге «қонақ 512 KZA 02 3 сағатқа» деп жазуға болады'));
      if (changed('acc', st.access.length)) setH('accBody', st.access.length ? st.access.slice(0, 30).map((a) => '<tr><td class="mono">' + U.hhmmss(a.ts) + '</td><td><span class="plate">' + esc(a.plate) + '</span></td><td>' + esc(a.who) + '</td><td>' + (a.ok ? '<span class="chip ok">Рұқсат</span>' : '<span class="chip crit">Тыйым</span>') + '</td><td>' + esc(a.by) + '</td></tr>').join('') : '<tr><td colspan="5" class="muted">Жазба жоқ</td></tr>');
    },
    energy(force) {
      const L = st.loads, bd = st.energy.byDevice;
      const cp = SG.chargePlan(st);
      setKpi('ep', f1(st.s.power), ' кВт', 'Шегі 9 кВт', st.s.power >= 8.8 ? 'warn' : 'ok');
      setKpi('ek', f1(st.energy.kwh), ' кВт·сағ', 'Бүгінгі тұтыну', 'ok');
      setKpi('ec', f0(st.energy.cost), ' ₸', 'Тарифке сай есептелді', 'ok');
      setKpi('et', U.tariff(st.clock), ' ₸', U.isNight(st.clock) ? 'Түнгі тариф (07:00-ге дейін)' : 'Күндізгі (23:00-ден түнгі)', 'ok');
      setKpi('ef', f1(SGAI.energyForecast(st).kwh), ' кВт·сағ', 'ИИ болжамы, тәулік соңына', 'ok');
      setKpi('es', st.car.state === 'away' ? '—' : Math.round(st.car.soc), st.car.state === 'away' ? '' : ' %', st.charger.reason, 'ok');
      const parts = [['base', 'Фондық', '--m7'], ['light', 'Жарық', '--m4'], ['fan', 'Желдеткіш', '--m3'], ['heater', 'Жылытқыш', '--m2'], ['gate', 'Қақпа', '--m6'], ['charger', 'Зарядтау', '--m1']];
      if (force || tickN % 2 === 0) {
        Charts.donut($('#chDonut'), parts.map(([k, , c]) => ({ v: L[k], color: cssv(c) })), { center: f1(st.s.power), sub: 'кВт' });
        const total = parts.reduce((s, [k]) => s + bd[k], 0) || 1;
        setH('donutLeg', parts.map(([k, n, c]) => '<div style="display:flex;justify-content:space-between;gap:10px;font-size:13px"><span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:var(' + c + ');margin-right:6px"></i>' + n + '</span><b class="num">' + f1(L[k]) + ' кВт</b></div>').join(''));
        setH('devEnergy', parts.map(([k, n]) => '<tr><td>' + n + '</td><td class="mono">' + f1(L[k]) + '</td><td class="mono">' + bd[k].toFixed(2).replace('.', ',') + '</td><td>' + Math.round(bd[k] / total * 100) + ' %</td></tr>').join(''));
      }
      if (force || tickN % 8 === 0) {
        const hrs = Array.from({ length: 24 }, (_, i) => i);
        Charts.bars($('#chHours'), hrs.map((h) => String(h).padStart(2, '0')), hrs.map((h) => st.energy.byHour[h] || 0), { colorFn: (i) => (i >= 23 || i < 7) ? cssv('--m3') : cssv('--m1'), every: 3 });
      }
      const soc = st.car.soc;
      $('#evBar').style.width = (st.car.state === 'away' ? 0 : soc) + '%'; $('#evTarget').style.left = st.charger.target + '%';
      setT('evSoc', st.car.state === 'away' ? 'Көлік жоқ' : Math.round(soc) + ' % · ' + f1(soc / 100 * SG.CFG.batteryKWh) + ' / ' + SG.CFG.batteryKWh + ' кВт·сағ');
      setT('evTgtTxt', 'мақсат ' + st.charger.target + ' %'); setT('evTgtV', st.charger.target + ' %');
      setV($('#evTgt'), st.charger.target); setV($('#evDep'), st.charger.departure);
      chip('evChip', st.charger.power > 0 ? 'ok' : 'info', st.charger.power > 0 ? 'Зарядталуда ' + f1(st.charger.power) + ' кВт' : { smart: 'Ақылды режим', now: 'Дереу', off: 'Өшірулі' }[st.charger.mode]);
      setH('evPlan', st.car.state !== 'parked' ? 'Көлік гаражда емес.' : cp.needKWh < 0.05 ? '✅ Мақсатқа жетті: ' + Math.round(soc) + ' %.' :
        '<b>ИИ жоспары:</b> қажет ' + f1(cp.needKWh) + ' кВт·сағ (~' + Math.round(cp.needH * 60) + ' мин). ' + (cp.chargeNow ? 'Қазір зарядталуда (' + cp.why.toLowerCase() + ')' : 'Басталуы ' + U.hhmm(cp.start)) + ', аяқталуы ~' + U.hhmm(cp.finish) + '.<br>Түнгі тарифпен ' + f0(cp.costNight) + ' ₸, күндізгі тарифпен ' + f0(cp.costDay) + ' ₸ — үнем <b>' + f0(cp.saving) + ' ₸</b> (' + Math.round(cp.saving / Math.max(1, cp.costDay) * 100) + ' %). Кету уақыты ' + st.charger.departure + ' — үлгереді.');
    },
    alarms() {
      const al = SG.activeAlarms(st);
      if (changed('alList', al.map((a) => [a.id, a.acked, !!st.pending]))) setH('alList', al.length ? al.map((a) => alarmHTML(a, true)).join('') : emptyBox('Белсенді ескерту жоқ', 'Сценарийлерді басты панельден іске қосуға болады'));
      const flt = ($('#evFilter [aria-pressed="true"]') || {}).dataset; const f = flt ? flt.flt : 'all';
      const evs = st.events.filter((e) => f === 'all' || e.sev === f).slice(0, 120);
      if (changed('ev', [f, st.events.length, st.events[0] && st.events[0].id])) setH('evBody', evs.map((e) => '<tr><td class="mono">' + U.hhmmss(e.ts) + '</td><td><span class="chip ' + e.sev + '">' + SG.SEV_NAME[e.sev] + '</span></td><td>' + esc(e.title) + '</td><td class="muted">' + esc(e.text) + '</td></tr>').join('') || '<tr><td colspan="4" class="muted">Жазба жоқ</td></tr>');
    },
    history(force) {
      if (!force && tickN % 4 !== 0) return;
      const rng = +(($('#rangeSeg [aria-pressed="true"]') || {}).dataset || { rng: 900 }).rng;
      const h = rng ? st.hist.filter((x) => x.t > st.clock - rng * 1000) : st.hist;
      const pts = (k) => h.map((x) => ({ x: x.t, y: x[k] }));
      Charts.line($('#chT'), [{ color: cssv('--m2'), data: pts('temp') }, { color: cssv('--m3'), data: pts('out'), dash: [4, 3] }], { lines: [{ y: st.rules.find((r) => r.id === 'frost').on, label: 'аяздан қорғау', color: cssv('--warn') }] });
      Charts.line($('#chCO'), [{ color: cssv('--m7'), data: pts('co'), fill: true }], { min: 0, lines: [{ y: 35, label: '35', color: cssv('--warn') }, { y: 100, label: '100', color: cssv('--crit') }] });
      Charts.line($('#chH'), [{ color: cssv('--m3'), data: pts('hum'), fill: true }], { lines: [{ y: 75, label: '75 %', color: cssv('--warn') }] });
      Charts.line($('#chP'), [{ color: cssv('--m1'), data: pts('p'), fill: true, step: true }, { color: cssv('--m4'), data: h.map((x) => ({ x: x.t, y: x.soc / 10 })), dash: [5, 3] }], { min: 0, lines: [{ y: 9, label: 'шегі 9 кВт', color: cssv('--crit') }] });
    },
    ai(force) {
      if (force || tickN % 8 === 0) setH('aiIns', insightsHTML(SGAI.insights(st)));
      if (force || tickN % 20 === 0) {
        const pg = SGAI.predictGate(st);
        const log = st.gateLog.slice(-200);
        const x0 = log[0].c, x1 = st.gate.cycles + Math.min(pg.cyclesLeft, 6000);
        Charts.line($('#chGate'), [{ color: cssv('--m1'), data: [{ x: x0, y: pg.slope * x0 + pg.intercept }, { x: x1, y: pg.slope * x1 + pg.intercept }], dash: [6, 4], width: 1.6 }],
          { xTime: false, lines: [{ y: pg.limit, label: 'шегі ' + String(pg.limit).replace('.', ',') + ' А', color: cssv('--crit') }], points: { color: cssv('--m2'), data: log.map((p) => ({ x: p.c, y: p.i })) } });
        setT('gateTxt', 'Нүктелер — әр циклдегі мотор тогы, сызық — сызықтық регрессия. Қызмет көрсетуге ~' + f0(pg.cyclesLeft) + ' цикл (≈' + f0(pg.days) + ' күн). R² = ' + pg.r2.toFixed(2).replace('.', ','));
      }
      chip('engChip', settings.engine === 'cloud' && settings.apiKey ? 'info' : 'acc', settings.engine === 'cloud' && settings.apiKey ? 'Claude API' : 'Жергілікті ИИ');
    },
    settings() {
      if (tickN % 8 !== 0 && sig.set) return; sig.set = 1;
      let bytes = 0; try { bytes = (localStorage.getItem(STORE) || '').length * 2; } catch (e) { /* бос */ }
      setH('dbStats', '<dt>Оқиғалар</dt><dd>' + st.events.length + '</dd><dt>Тарих нүктелері</dt><dd>' + st.hist.length + '</dd><dt>Кіру журналы</dt><dd>' + st.access.length + '</dd><dt>Ережелер</dt><dd>' + st.rules.length + '</dd><dt>Ақ тізім</dt><dd>' + st.whitelist.length + '</dd><dt>Көлемі</dt><dd>' + f1(bytes / 1024) + ' КБ</dd><dt>Соңғы сақтау</dt><dd>' + (lastSave ? new Date(lastSave).toLocaleTimeString('ru-RU') : '—') + '</dd>');
      $$('#engSeg button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.eng === settings.engine ? 'true' : 'false'));
      setV($('#apiKey'), settings.apiKey); setV($('#apiModel'), settings.model);
      chip('cloudChip', settings.engine === 'cloud' ? (settings.apiKey ? 'ok' : 'warn') : '', settings.engine === 'cloud' ? (settings.apiKey ? 'Қосулы' : 'Кілт керек') : 'Өшірулі');
      sw($('#swTts'), settings.tts); sw($('#swDark'), document.documentElement.dataset.theme === 'dark');
    },
  };

  function camSVG(sc) {
    if (!sc) return '<rect width="640" height="360" fill="#0d151c"/><text x="320" y="185" text-anchor="middle" fill="#5d7280" font-family="monospace" font-size="16">Көлік күтілуде…</text>';
    const own = sc.match && sc.match.kind === 'owner';
    const body = own ? '#2f6aa0' : sc.match ? '#5f7f4f' : '#8b6a4f';
    return '<defs><linearGradient id="road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2833"/><stop offset="1" stop-color="#0b1117"/></linearGradient></defs>' +
      '<rect width="640" height="360" fill="url(#road)"/><path d="M0 250 L640 250" stroke="#2a3a47"/>' +
      '<path d="M170 300 L180 170 Q186 130 230 124 L410 124 Q454 130 460 170 L470 300 Z" fill="' + body + '"/>' +
      '<path d="M200 168 L216 132 L424 132 L440 168 Z" fill="#9fc3db" opacity=".8"/>' +
      '<rect x="168" y="196" width="54" height="22" rx="8" fill="#ffe9a6"/><rect x="418" y="196" width="54" height="22" rx="8" fill="#ffe9a6"/>' +
      '<rect x="230" y="200" width="180" height="30" rx="4" fill="#1a232b" opacity=".6"/>' +
      '<rect x="160" y="296" width="44" height="38" rx="6" fill="#111"/><rect x="436" y="296" width="44" height="38" rx="6" fill="#111"/>' +
      '<rect x="232" y="244" width="176" height="34" rx="4" fill="#fff" stroke="#111" stroke-width="2"/><rect x="234" y="246" width="18" height="30" fill="#00a3e0"/><text x="243" y="266" text-anchor="middle" fill="#fff" font-size="9" font-family="monospace">KZ</text>' +
      '<text x="331" y="269" text-anchor="middle" fill="#111" font-size="19" font-weight="700" font-family="monospace">' + esc(sc.plate) + '</text>' +
      '<rect x="226" y="238" width="188" height="46" fill="none" stroke="' + (sc.match ? '#2cff9a' : '#ffb020') + '" stroke-width="2.5"/>' +
      '<rect x="226" y="214" width="188" height="22" fill="' + (sc.match ? '#2cff9a' : '#ffb020') + '"/><text x="232" y="230" fill="#062" font-size="13" font-weight="700" font-family="monospace" style="fill:#08130e">' + esc(sc.plate) + ' · ' + Math.round(sc.conf * 100) + '%</text>' +
      '<rect x="150" y="110" width="340" height="236" fill="none" stroke="#7fd6ff" stroke-width="1.5" stroke-dasharray="6 4"/><text x="152" y="104" fill="#7fd6ff" font-size="12" font-family="monospace">vehicle 0.98</text>';
  }

  function cssv(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }

  let tickN = 0, lastSave = 0, lastAlarmSeen = 0;
  function render(force) {
    renderTop();
    if (R[view]) R[view](force);
    // жаңа ескерту → тост
    const top = st.alarms[0];
    if (top && top.id > lastAlarmSeen) {
      st.alarms.filter((a) => a.id > lastAlarmSeen && a.active).reverse().forEach((a) => toast((a.sev === 'crit' ? '🚨 ' : '⚠️ ') + a.title, a.sev));
      lastAlarmSeen = top.id;
    }
  }

  function toast(text, cls) {
    const t = document.createElement('div'); t.className = 'toast ' + (cls || ''); t.textContent = text;
    $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), 4200);
    while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
  }

  /* ---------- Басқару ---------- */
  function cmd(c, a) {
    const r = SG.command(st, c, a, 'user');
    if (!r.ok) toast('⛔ ' + r.msg, 'warn');
    sig = {}; render(true); save();
    return r;
  }
  function askPin() {
    const pin = prompt('Күзетті өшіру үшін PIN-код (демо: 1234):');
    if (pin != null) cmd('disarm', pin.trim());
  }
  function act(a, el) {
    const arg = el.dataset.arg;
    switch (a) {
      case 'pause': cmd(st.paused ? 'resume' : 'pause'); break;
      case 'theme': settings.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; params.delete('theme'); saveSettings(); applyTheme(); sig = {}; render(true); break;
      case 'drawer': { const d = $('#drawer'); d.hidden = !d.hidden; if (!d.hidden) { renderChat(); setTimeout(() => $('#drawer input').focus(), 30); } break; }
      case 'q-gate': cmd(st.gate.pos > 0.5 && st.gate.target > 0 ? 'gate_close' : 'gate_open'); break;
      case 'q-light': cmd(st.light.on ? 'light_off' : 'light_on'); break;
      case 'q-fan': cmd(st.fan.speed > 0 ? 'fan_off' : 'fan_on'); break;
      case 'q-heater': cmd(st.heater.user ? 'heater_off' : 'heater_on'); break;
      case 'q-charge': cmd(st.charger.power > 0 ? 'charge_off' : 'charge_now'); break;
      case 'q-arm': if (st.armed) askPin(); else cmd('arm'); break;
      case 'disarm-prompt': askPin(); break;
      case 'sw-light': cmd(st.light.user ? 'light_off' : 'light_on'); break;
      case 'sw-heat': cmd(st.heater.user ? 'heater_off' : 'heater_on'); break;
      case 'sp-': cmd('heater_set', st.heater.setpoint - 1); break;
      case 'sp+': cmd('heater_set', st.heater.setpoint + 1); break;
      case 'valve': cmd(st.valve.open ? 'valve_close' : 'valve_open'); break;
      case 'fault': {
        if (arg === 'gateWear') st.faults.gateWear = st.faults.gateWear ? 0 : 0.35; else st.faults[arg] = !st.faults[arg];
        sig = {}; render(true); break;
      }
      case 'setsens': {
        const v = parseFloat(String($('#si-' + arg).value).replace(',', '.'));
        if (!isFinite(v)) { toast('Сан енгізіңіз', 'warn'); break; }
        st.s[arg] = arg === 'hum' ? U.clamp(v, 0, 100) : Math.max(arg === 'temp' ? -50 : 0, v);
        toast('Датчик мәні орнатылды: ' + f1(st.s[arg])); $('#si-' + arg).value = ''; sig = {}; render(true); break;
      }
      case 'setout': { const v = parseFloat($('#outT').value); if (isFinite(v)) { st.out.temp = U.clamp(v, -45, 40); toast('Сыртқы температура: ' + v + ' °C'); } break; }
      case 'rule-toggle': {
        const r = st.rules.find((x) => x.id === el.closest('tr').dataset.rule);
        r.enabled = !r.enabled; toast((r.enabled ? 'Ереже қосылды: ' : 'Ереже өшірілді: ') + r.name); render(true); save(); break;
      }
      case 'wl-add': { const r = cmd('whitelist_add', { plate: $('#wlPlate').value, owner: $('#wlOwner').value || 'Жаңа көлік' }); if (r.ok) { $('#wlPlate').value = ''; $('#wlOwner').value = ''; toast('✅ ' + r.msg); } break; }
      case 'wl-del': cmd('whitelist_remove', arg); break;
      case 'g-add': { const r = cmd('guest_add', { plate: $('#gPlate').value, hours: +$('#gHours').value }); if (r.ok) { $('#gPlate').value = ''; toast('✅ ' + r.msg); } break; }
      case 'exp-json': download('smart-garage-' + stamp() + '.json', JSON.stringify(JSON.parse(SG.serialize(st)), null, 2), 'application/json'); break;
      case 'imp-json': $('#importFile').click(); break;
      case 'exp-csv': download('smart-garage-history-' + stamp() + '.csv', '﻿' + SG.historyCSV(st), 'text/csv'); break;
      case 'exp-events': download('smart-garage-events-' + stamp() + '.csv', '﻿' + ['уақыт;деңгей;оқиға;толығырақ'].concat(st.events.map((e) => [new Date(e.ts).toISOString(), e.sev, e.title, e.text].map((x) => '"' + String(x).replace(/"/g, '""') + '"').join(';'))).join('\n'), 'text/csv'); break;
      case 'reset-all': if (confirm('Барлық деректерді өшіріп, жүйені бастапқы күйге келтіру керек пе?')) { try { localStorage.removeItem(STORE); localStorage.removeItem(CHAT); } catch (e) { /* жад жабық */ } location.reload(); } break;
      case 'pin': { const v = $('#pinNew').value.trim(); if (/^\d{4}$/.test(v)) { st.pin = v; $('#pinNew').value = ''; toast('PIN өзгертілді'); save(); } else toast('PIN — 4 сан', 'warn'); break; }
      case 'tts': settings.tts = !settings.tts; saveSettings(); sig = {}; render(true); break;
      case 'report': view !== 'ai' && show('ai'); sendChat('Күндізгі есеп', 'main'); break;
      case 'chat-clear': chat = [chat[0]]; renderChat(); saveChat(); break;
      case 'mic': startMic(el); break;
      default: break;
    }
  }
  const stamp = () => U.hhmm(st.clock).replace(':', '') + '-' + new Date(st.clock).toISOString().slice(0, 10);
  function download(name, text, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ---------- Чат ---------- */
  function renderChat() {
    ['main', 'drawer'].forEach((w) => {
      const box = document.getElementById('msgs-' + w); if (!box) return;
      box.innerHTML = chat.map((m) => '<div class="msg ' + (m.role === 'me' ? 'me' : 'ai') + (m.typing ? ' typing' : '') + '">' + esc(m.text) +
        (m.acts && m.acts.length ? '<div class="acts">' + m.acts.map((x) => '<span class="chip ' + (x.ok ? 'ok' : 'crit') + '">' + esc(x.cmd) + '</span>').join('') + '</div>' : '') +
        '<span class="meta">' + U.hhmm(m.ts) + (m.engine ? ' · ' + m.engine : '') + '</span></div>').join('');
      box.scrollTop = box.scrollHeight;
    });
  }
  function saveChat() { try { localStorage.setItem(CHAT, JSON.stringify(chat.filter((m) => !m.typing).slice(-60))); } catch (e) { /* бос */ } }
  let busy = false;
  async function sendChat(text, where) {
    text = String(text || '').trim(); if (!text || busy) return;
    chat.push({ role: 'me', text, ts: st.clock });
    const useCloud = settings.engine === 'cloud' && settings.apiKey;
    let res;
    if (useCloud) {
      busy = true;
      const typing = { role: 'ai', text: 'Ойланып жатырмын…', ts: st.clock, typing: true }; chat.push(typing); renderChat();
      try {
        const hist = chat.filter((m) => !m.typing && m !== chat[chat.length - 2]).slice(-8).map((m) => ({ role: m.role === 'me' ? 'user' : 'assistant', content: m.text }));
        while (hist.length && hist[0].role !== 'user') hist.shift();
        res = await SGAI.cloudReply(st, hist, text, { apiKey: settings.apiKey, model: settings.model });
        res.engine = 'Claude';
        if (res.refused) { const loc = SGAI.reply(st, text, chatCtx); res = { text: loc.text, actions: loc.actions, engine: 'жергілікті' }; }
      } catch (e) {
        const loc = SGAI.reply(st, text, chatCtx); chatCtx = loc.ctx;
        res = { text: loc.text + '\n(Бұлттық ИИ қолжетімсіз: ' + e.message + ' — жергілікті ИИ жауап берді)', actions: loc.actions, engine: 'жергілікті' };
      }
      chat.splice(chat.indexOf(typing), 1);
      busy = false;
    } else {
      const r = SGAI.reply(st, text, chatCtx); chatCtx = r.ctx; res = { text: r.text, actions: r.actions, engine: 'жергілікті' };
    }
    chat.push({ role: 'ai', text: res.text, ts: st.clock, acts: (res.actions || []).filter((x) => x.cmd), engine: res.engine });
    renderChat(); saveChat(); sig = {}; render(true); save();
    if (settings.tts && 'speechSynthesis' in window) { const u = new SpeechSynthesisUtterance(res.text.replace(/[•✅⛔🔋🔧💡📋🔐🏠🚗🤖]/gu, '')); u.lang = 'kk-KZ'; speechSynthesis.cancel(); speechSynthesis.speak(u); }
  }
  let rec = null;
  function startMic(btn) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast('Бұл браузер дауысты тануды қолдамайды (Chrome-да жұмыс істейді)', 'warn'); return; }
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = 'kk-KZ'; rec.interimResults = false;
    btn.setAttribute('aria-pressed', 'true');
    const form = btn.closest('form');
    rec.onresult = (e) => { const t = e.results[0][0].transcript; form.q.value = t; sendChat(t, form.dataset.chat); form.q.value = ''; };
    rec.onerror = (e) => toast('Дауыс: ' + e.error, 'warn');
    rec.onend = () => { btn.setAttribute('aria-pressed', 'false'); rec = null; };
    rec.start();
  }

  /* ---------- Оқиғалар ---------- */
  function bind() {
    document.addEventListener('click', (e) => {
      const nav = e.target.closest('[data-nav]'); if (nav) { e.preventDefault(); show(nav.dataset.nav); return; }
      const c = e.target.closest('[data-cmd]'); if (c) { cmd(c.dataset.cmd, c.dataset.arg); return; }
      const scn = e.target.closest('[data-scn]'); if (scn) { SG.runScenario(st, scn.dataset.scn); toast('▶ ' + SG.SCENARIOS[scn.dataset.scn].name); sig = {}; render(true); return; }
      const q = e.target.closest('[data-q]'); if (q) { sendChat(q.dataset.q, q.closest('.chat') && q.closest('#drawer') ? 'drawer' : 'main'); return; }
      const fl = e.target.closest('[data-flt]'); if (fl) { $$('#evFilter button').forEach((b) => b.setAttribute('aria-pressed', b === fl ? 'true' : 'false')); sig.ev = null; render(true); return; }
      const rg = e.target.closest('[data-rng]'); if (rg) { $$('#rangeSeg button').forEach((b) => b.setAttribute('aria-pressed', b === rg ? 'true' : 'false')); render(true); return; }
      const en = e.target.closest('[data-eng]'); if (en) { settings.engine = en.dataset.eng; saveSettings(); sig = {}; render(true); return; }
      const a = e.target.closest('[data-act]'); if (a) { act(a.dataset.act, a); }
    });
    document.addEventListener('submit', (e) => {
      const f = e.target.closest('form[data-chat]'); if (!f) return;
      e.preventDefault(); const t = f.q.value; f.q.value = ''; sendChat(t, f.dataset.chat);
    });
    document.addEventListener('change', (e) => {
      const t = e.target;
      if (t.id === 'speedSel') cmd('set_speed', t.value);
      else if (t.id === 'fanRange') cmd('fan_set', t.value);
      else if (t.id === 'evTgt') cmd('charge_target', t.value);
      else if (t.id === 'evDep') cmd('charge_departure', t.value);
      else if (t.dataset.rf) {
        const r = st.rules.find((x) => x.id === t.closest('tr').dataset.rule);
        const v = parseFloat(String(t.value).replace(',', '.'));
        if (isFinite(v)) { r[t.dataset.rf] = v; toast('Шек өзгертілді: ' + r.name + ' = ' + v + ' ' + r.unit); save(); }
      } else if (t.id === 'apiKey') { settings.apiKey = t.value.trim(); saveSettings(); sig = {}; render(true); }
      else if (t.id === 'apiModel') { settings.model = t.value.trim() || 'claude-opus-5-5'; saveSettings(); }
      else if (t.id === 'importFile' && t.files[0]) {
        t.files[0].text().then((txt) => { if (SG.restore(st, txt)) { toast('✅ Деректер импортталды'); buildViews(); show(view); save(); } else toast('Файл дұрыс емес', 'warn'); t.value = ''; });
      }
    });
    $('#fanRange') && $('#fanRange').addEventListener('input', (e) => setT('fanRangeV', e.target.value + ' %'));
    $('#evTgt') && $('#evTgt').addEventListener('input', (e) => setT('evTgtV', e.target.value + ' %'));
    window.addEventListener('hashchange', () => { const id = location.hash.slice(1); if (VIEWS.find((v) => v.id === id) && id !== view) show(id); });
    window.addEventListener('resize', () => render(true));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('#drawer').hidden = true; });
  }

  function save() {
    try { localStorage.setItem(STORE, SG.serialize(st)); lastSave = Date.now(); } catch (e) { /* толы */ }
  }

  /* ---------- Іске қосу ---------- */
  applyTheme(); buildNav(); buildViews(); bind(); show(view);
  lastAlarmSeen = st.alarms[0] ? st.alarms[0].id : 0;
  let last = performance.now();
  setInterval(() => {
    const now = performance.now(); const dt = Math.min(1, (now - last) / 1000); last = now;
    SG.step(st, dt * st.speed);
    tickN++;
    render(false);
    if (tickN % 40 === 0) save();
  }, 250);
  window.addEventListener('beforeunload', save);
  window.__SG = { st, cmd, show, sendChat, settings };
})();
