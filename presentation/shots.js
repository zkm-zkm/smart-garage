// Презентацияға скриншоттар түсіру (Playwright)
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.join(__dirname, '..', 'dist', 'Smart_Garage.html');
const OUT = path.join(__dirname, 'img');
(async () => {
  const b = await chromium.launch();
  const page = async (q, vp = { width: 1440, height: 900 }, dsf = 2) => {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: dsf });
    const p = await ctx.newPage(); await p.goto(URL + q); await p.waitForSelector('#scene');
    p.sim = (sec) => p.evaluate((s) => { for (let i = 0; i < s; i++) window.SG.step(window.__SG.st, 1); }, sec);
    p.scn = (id) => p.evaluate((id) => window.SG.runScenario(window.__SG.st, id), id);
    p.go = async (v) => { await p.evaluate((v) => window.__SG.show(v), v); await p.waitForTimeout(700); };
    p.pause = () => p.evaluate(() => { window.__SG.st.paused = true; document.getElementById('fab').style.display = 'none'; document.getElementById('toasts').style.display = 'none'; });
    return p;
  };
  const shot = (p, name, opts = {}) => p.screenshot({ path: path.join(OUT, name), ...opts });

  // 1. Басты панель: иесі келе жатыр (қақпа ашық, жарық, камера)
  let p = await page('?t=18:20&theme=light');
  await p.sim(1500);                       // тарих жиналсын
  await p.scn('arrive'); await p.sim(26);
  await p.pause(); await p.go('dash'); await p.waitForTimeout(900);
  await shot(p, 'dash.png');
  await shot(p, 'scene_light.png', { clip: await p.locator('#scene').boundingBox() });

  // 2. Қараңғы сызба (титул үшін)
  p = await page('?t=18:20&theme=dark');
  await p.scn('arrive'); await p.sim(24); await p.pause(); await p.waitForTimeout(800);
  await shot(p, 'scene_dark.png', { clip: await p.locator('#scene').boundingBox() });
  await shot(p, 'dash_dark.png');

  // 3. Құрылғылар, ережелер (CO сценарийі белсенді)
  p = await page('?t=19:05&theme=light');
  await p.sim(600); await p.scn('co_auto'); await p.sim(40); await p.pause();
  await p.go('devices'); await shot(p, 'devices.png');
  await p.go('rules'); await shot(p, 'rules.png');

  // 4. Кіру бақылауы: бөгде көлік
  p = await page('?t=18:40&theme=light');
  await p.scn('arrive'); await p.sim(90);
  await p.evaluate(() => window.__SG.cmd('guest_add', { plate: '512 KZA 02', hours: 3 }));
  await p.scn('visitor'); await p.sim(14); await p.pause();
  await p.go('access'); await shot(p, 'access.png');

  // 5. Энергия: 17:00-ден 23:25-ке дейін, түнгі зарядтау жүріп жатыр
  p = await page('?t=17:00&theme=light');
  await p.sim(3600); await p.scn('arrive'); await p.sim(120); await p.sim(19000);
  await p.pause(); await p.go('energy'); await shot(p, 'energy.png');
  await p.go('history');
  await p.evaluate(() => document.querySelector('#rangeSeg [data-rng="21600"]').click()); await p.waitForTimeout(600);
  await shot(p, 'history.png');

  // 6. ИИ көмекші: аяз + жылытқыш ақауы, чатта диалог
  p = await page('?t=21:10&theme=light');
  await p.sim(400); await p.scn('frost'); await p.sim(560); await p.pause();
  await p.go('ai');
  for (const q of ['Жағдай қалай?', 'Неге дабыл?', 'қақпаны жап және жарықты өшір', 'Зарядтау қашан толады?']) {
    await p.evaluate((q) => window.__SG.sendChat(q, 'main'), q); await p.waitForTimeout(150);
  }
  await p.waitForTimeout(600);
  await shot(p, 'ai.png');
  await shot(p, 'gate_pred.png', { clip: await p.locator('#chGate').evaluate((c) => { const r = c.closest('.card').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }) });
  await shot(p, 'insights.png', { clip: await p.locator('#aiIns').evaluate((c) => { const r = c.closest('.card').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }) });

  // 7. Ескертулер: бірнеше сценарийден кейін
  p = await page('?t=20:00&theme=light');
  await p.scn('co_manual'); await p.sim(200); await p.scn('reset'); await p.sim(30);
  await p.scn('leak'); await p.sim(20); await p.scn('obstacle'); await p.sim(6);
  await p.scn('intrusion'); await p.sim(3); await p.pause();
  await p.go('alarms'); await shot(p, 'alarms.png');

  // 8. Телефон
  p = await page('?t=18:20&theme=light', { width: 390, height: 844 }, 3);
  await p.scn('arrive'); await p.sim(26); await p.pause(); await p.waitForTimeout(800);
  await shot(p, 'mobile.png');
  await b.close();
  console.log('ok');
})();
