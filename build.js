// build.js — src/ ішіндегі файлдарды бір HTML файлға біріктіреді (интернетсіз жұмыс істеу үшін).
const fs = require('fs'), path = require('path');
const src = (f) => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
let html = src('index.html');
html = html.replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + src('style.css') + '\n</style>');
for (const f of ['core.js', 'ai.js', 'charts.js', 'app.js']) html = html.replace('<script src="' + f + '"></script>', () => '<script>\n' + src(f) + '\n</script>');
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist', 'Smart_Garage.html'), html);
console.log('dist/Smart_Garage.html', (html.length / 1024).toFixed(1) + ' KB');
