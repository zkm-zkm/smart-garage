// Интерфейстік тесттер: нақты браузерде (Playwright + Chromium)
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { chromium } = require('playwright');

const URL = 'file://' + path.join(__dirname, '..', 'dist', 'Smart_Garage.html');
let browser;
test.before(async () => { browser = await chromium.launch(); });
test.after(async () => { await browser.close(); });

async function open(q = '?t=18:30', vp = { width: 1440, height: 1000 }) {
  const ctx = await browser.newContext({ viewport: vp });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL + q);
  await page.waitForSelector('#scene');
  page.errors = errors;
  page.st = () => page.evaluate(() => JSON.parse(JSON.stringify({ gate: window.__SG.st.gate, mode: window.__SG.st.mode, armed: window.__SG.st.armed, flags: window.__SG.st.flags, car: window.__SG.st.car, light: window.__SG.st.light, speed: window.__SG.st.speed, alarms: window.__SG.st.alarms, pending: window.__SG.st.pending, rules: window.__SG.st.rules, events: window.__SG.st.events.length })));
  page.fast = (sec) => page.evaluate((s) => { for (let i = 0; i < s; i++) window.SG.step(window.__SG.st, 1); }, sec);
  return page;
}

test('1. Бет қатесіз ашылады, 9 бет навигацияда', async () => {
  const p = await open();
  assert.equal(await p.locator('.nav-item').count(), 9);
  assert.equal(await p.locator('#vTitle').textContent(), 'Басты панель');
  await p.waitForTimeout(600);
  assert.deepEqual(p.errors, []);
});

test('2. Барлық беттер ауысады және тек біреуі көрінеді', async () => {
  const p = await open();
  for (const id of ['devices', 'rules', 'access', 'energy', 'alarms', 'history', 'ai', 'settings', 'dash']) {
    await p.click('.nav-item[data-nav="' + id + '"]');
    assert.equal(await p.locator('.view:not([hidden])').count(), 1);
    assert.equal(await p.locator('#v-' + id).isVisible(), true);
  }
  assert.deepEqual(p.errors, []);
});

test('3. Жылдам батырма: қақпа ашылады', async () => {
  const p = await open();
  await p.click('#qb-gate');
  await p.fast(13);
  assert.equal((await p.st()).gate.pos, 100);
});

test('4. Режимді ауыстыру: Қолмен', async () => {
  const p = await open();
  await p.click('#modeSeg [data-arg="manual"]');
  assert.equal((await p.st()).mode, 'manual');
  assert.equal(await p.locator('#modeSeg [data-arg="manual"]').getAttribute('aria-pressed'), 'true');
});

test('5. Сценарий «Иесі үйге келді»: нөмір танылады, көлік тұраққа қойылады', async () => {
  const p = await open();
  await p.click('[data-scn="arrive"]');
  await p.fast(45);
  const s = await p.st();
  assert.equal(s.car.state, 'parked');
  await p.click('.nav-item[data-nav="access"]');
  await p.waitForTimeout(400);
  assert.match(await p.locator('#pipeline').textContent(), /777 AAA 02/);
});

test('6. Бөгде көлік: «Рұқсат беру» батырмасы қақпаны ашады', async () => {
  const p = await open();
  await p.click('[data-scn="visitor"]');
  await p.fast(15);
  await p.waitForTimeout(400);
  await p.click('#dashAlarms [data-cmd="allow_visitor"]');
  const s = await p.st();
  assert.equal(s.pending, null);
  assert.equal(s.gate.target, 100);
});

test('7. CO сценарийі (Қолмен): апаттық ескерту мен тост пайда болады', async () => {
  const p = await open();
  await p.click('[data-scn="co_manual"]');
  await p.fast(200);
  await p.waitForTimeout(500);
  assert.ok((await p.st()).flags.co_crit);
  assert.ok(await p.locator('#dashAlarms .alarm[data-sev="crit"]').count() >= 1);
  assert.notEqual(await p.locator('#k-co').getAttribute('data-st'), 'ok');
});

test('8. Ескертулерді қабылдау: санауыш нөлге түседі', async () => {
  const p = await open();
  await p.click('[data-scn="fire"]');
  await p.fast(15); await p.waitForTimeout(400);
  assert.equal(await p.locator('#bellCnt').isVisible(), true);
  await p.click('#dashAlarms').catch(() => {});
  await p.click('.card-h [data-cmd="ack_all"]');
  await p.waitForTimeout(300);
  assert.equal(await p.locator('#bellCnt').isVisible(), false);
});

test('9. Ережені өшіру және шекті өзгерту', async () => {
  const p = await open();
  await p.click('.nav-item[data-nav="rules"]');
  const row = p.locator('tr[data-rule="co_vent"]');
  await row.locator('.switch').click();
  await row.locator('input[data-rf="on"]').fill('40');
  await row.locator('input[data-rf="on"]').dispatchEvent('change');
  const r = (await p.st()).rules.find((x) => x.id === 'co_vent');
  assert.equal(r.enabled, false);
  assert.equal(r.on, 40);
});

test('10. Датчик мәнін қолмен беру ережені іске қосады', async () => {
  const p = await open();
  await p.click('.nav-item[data-nav="devices"]');
  await p.fill('#si-co', '60');
  await p.click('[data-act="setsens"][data-arg="co"]');
  await p.fast(1);
  assert.ok((await p.st()).flags.co_vent);
});

test('11. ИИ чат: «қақпаны аш» командасы орындалады', async () => {
  const p = await open();
  await p.click('.nav-item[data-nav="ai"]');
  await p.fill('form[data-chat="main"] input', 'қақпаны аш');
  await p.press('form[data-chat="main"] input', 'Enter');
  await p.waitForTimeout(300);
  assert.match(await p.locator('#msgs-main .msg.ai').last().textContent(), /Қақпа ашылуда/);
  assert.equal((await p.st()).gate.target, 100);
});

test('12. ИИ чат: жағдай туралы сұраққа нақты мәндермен жауап береді', async () => {
  const p = await open();
  await p.click('#fab');
  await p.click('#drawer [data-q="Жағдай қалай?"]');
  await p.waitForTimeout(300);
  assert.match(await p.locator('#msgs-drawer .msg.ai').last().textContent(), /Гаражда .* °C/);
});

test('13. Күзет: PIN-сыз өшпейді (ИИ арқылы)', async () => {
  const p = await open();
  await p.click('#qb-arm');
  assert.equal((await p.st()).armed, true);
  await p.click('.nav-item[data-nav="ai"]');
  await p.fill('form[data-chat="main"] input', 'күзетті өшір');
  await p.press('form[data-chat="main"] input', 'Enter');
  await p.waitForTimeout(200);
  assert.equal((await p.st()).armed, true);
  await p.fill('form[data-chat="main"] input', '1234');
  await p.press('form[data-chat="main"] input', 'Enter');
  await p.waitForTimeout(200);
  assert.equal((await p.st()).armed, false);
});

test('14. Ақ тізімге нөмір қосу', async () => {
  const p = await open();
  await p.click('.nav-item[data-nav="access"]');
  await p.fill('#wlPlate', '321 KZX 02');
  await p.fill('#wlOwner', 'Көрші');
  await p.click('[data-act="wl-add"]');
  await p.waitForTimeout(300);
  assert.match(await p.locator('#wlBody').textContent(), /321 KZX 02/);
});

test('15. Уақытты жеделдету ×60', async () => {
  const p = await open();
  await p.selectOption('#speedSel', '60');
  assert.equal((await p.st()).speed, 60);
  const t0 = await p.evaluate(() => window.__SG.st.clock);
  await p.waitForTimeout(1100);
  const t1 = await p.evaluate(() => window.__SG.st.clock);
  assert.ok(t1 - t0 > 40000, 'виртуалды уақыт ' + (t1 - t0) + ' мс');
});

test('16. Деректер бетті қайта жүктегенде сақталады', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  await p.goto(URL);
  await p.waitForSelector('#scene');
  await p.evaluate(() => { window.__SG.st.rules.find((r) => r.id === 'humid').on = 80; window.__SG.cmd('whitelist_add', { plate: '999 TST 01', owner: 'Тест' }); });
  await p.reload(); await p.waitForSelector('#scene');
  const r = await p.evaluate(() => [window.__SG.st.rules.find((x) => x.id === 'humid').on, window.__SG.st.whitelist.length]);
  assert.deepEqual(r, [80, 3]);
  await ctx.close();
});

test('17. Қараңғы тақырып ауысады', async () => {
  const p = await open();
  const before = await p.evaluate(() => document.documentElement.dataset.theme);
  await p.click('#themeBtn');
  const after = await p.evaluate(() => document.documentElement.dataset.theme);
  assert.notEqual(before, after);
});

test('18. Графиктер сызылады (тарих беті)', async () => {
  const p = await open();
  await p.fast(300);
  await p.click('.nav-item[data-nav="history"]');
  await p.waitForTimeout(300);
  const painted = await p.evaluate(() => { const c = document.getElementById('chT'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
  assert.ok(painted > 1000);
});

test('19. Телефон өлшемі: төменгі навигация, көлденең айналым жоқ', async () => {
  const p = await open('?t=18:30', { width: 390, height: 844 });
  const nav = await p.locator('.nav').boundingBox();
  assert.ok(nav.y > 700, 'навигация төменде');
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 1, 'overflow ' + overflow);
});

test('20. JSON экспорт файлы жүктеледі', async () => {
  const p = await open();
  await p.click('.nav-item[data-nav="settings"]');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="exp-json"]')]);
  assert.match(dl.suggestedFilename(), /smart-garage-.*\.json/);
});
