# 🚗 Smart Garage — Smart Garage Management System with an AI Assistant

[English](#english) · [Русский](#русский) · [Қазақша](#қазақша)

🌐 **Live demo:** https://zkm-zkm.github.io/smart-garage/

**Stack:** Vanilla JavaScript (ES2020) · HTML5 / CSS3 · Canvas charts · Node.js build & tests (`node:test`) · optional Claude API

<p align="center">
  <img src="presentation/img/dash.png" width="420">
  <img src="presentation/img/ai.png" width="420">
</p>

---

## English

A web-based control panel for a smart garage that simulates virtual sensors with a physical model and includes an AI assistant. It works completely **offline** as a single HTML file.

### Features
- **Dashboard** — gate, temperature, CO level, humidity, lighting, power consumption in real time
- **Devices** — gate, ventilation fan, heater, lights, EV charger, alarm
- **Physical simulation** — CO concentration, heat loss and heating, gate movement, car arrival / departure
- **Access control** — licence-plate recognition (ANPR), whitelist, access log
- **Automation rules** — "if CO > threshold → open gate and turn on the fan", schedules, scenes (day / night)
- **Alarms & history** — event log, notifications, charts
- **Energy** — consumption by device, power limit, smart charging advice
- **AI assistant "Garage-AI"**
  - local NLP (no internet): understands commands and questions in **Kazakh and Russian**
  - analytics: motor wear prediction (**linear regression**), anomaly detection (**z-score**), heater fault detection, energy forecast, daily report
  - optional cloud mode via the Claude API using the same command layer
- **Safety validator** — every command (from UI, rules or AI) passes one central validator
- Light / dark theme, mobile layout

### Architecture
`src/core.js` — simulation core, devices, rules, command layer and validator (runs in both browser and Node.js)
`src/ai.js` — assistant and analytics modules · `src/charts.js` — charts · `src/app.js` — UI
`build.js` bundles everything into one file `dist/Smart_Garage.html`.

### Run
```bash
# just open src/index.html in a browser, or build a single file:
node build.js          # → dist/Smart_Garage.html
npm run test:unit      # 25 unit tests for core and AI logic
```

---

## Русский

Веб-панель управления «умным гаражом»: виртуальные датчики с физической моделью и встроенный ИИ-помощник. Работает **без интернета** как один HTML-файл.

### Возможности
- Панель мониторинга: ворота, температура, CO, влажность, свет, энергопотребление в реальном времени
- Управление устройствами: ворота, вентилятор, обогреватель, освещение, зарядка электромобиля, сигнализация
- Физическая симуляция: концентрация CO, теплопотери, движение ворот, приезд и отъезд машины
- Контроль доступа: распознавание номеров (ANPR), белый список, журнал
- Правила автоматизации и сценарии (день / ночь)
- **ИИ-помощник**: понимает команды на казахском и русском без интернета; прогноз износа мотора (линейная регрессия), поиск аномалий (z-оценка), прогноз энергии; опционально Claude API
- Единый валидатор безопасности для всех команд
- 25 unit-тестов (`npm run test:unit`)

**Запуск:** откройте `src/index.html` в браузере или выполните `node build.js`.

---

## Қазақша

Ақылды гаражды басқаруға арналған веб-жүйе: физикалық моделі бар виртуалды датчиктер және кірістірілген ИИ көмекшісі. Бір HTML файл түрінде **интернетсіз** жұмыс істейді.

### Мүмкіндіктері
- Басты панель: қақпа, температура, CO, ылғалдылық, жарық, энергия тұтыну — нақты уақытта
- Құрылғыларды басқару: қақпа, желдеткіш, жылытқыш, жарықтандыру, электромобиль зарядтау, дабыл
- Физикалық симуляция: CO концентрациясы, жылу шығыны, қақпа қозғалысы, көліктің келуі мен кетуі
- Кіру бақылауы: көлік нөмірін тану (ANPR), рұқсат тізімі, журнал
- Автоматтандыру ережелері мен сценарийлер (күндіз / түнде)
- **ИИ көмекші**: қазақ және орыс тіліндегі командаларды интернетсіз түсінеді; мотор тозуын болжау (сызықтық регрессия), аномалияны анықтау (z-баға), энергия болжамы; қалауынша Claude API
- Барлық командаға ортақ қауіпсіздік валидаторы
- 25 unit-тест (`npm run test:unit`)

**Іске қосу:** `src/index.html` файлын браузерде ашыңыз немесе `node build.js` орындаңыз.
