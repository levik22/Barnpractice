// Rebuild only the generated notes. The overview and Canvas are hand-editable.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const folder = 'docs/graph/files'
fs.mkdirSync(folder, { recursive: true })
const descriptions = {
  'main.tsx':
    'Оболочка React, разделы, вход, импорт и выгрузка. Гость хранит состояние в localStorage под ключом city-practice-v1.',
  'Practice.tsx':
    'Прохождение обращения. Управляет вопросами и ответами, выбором служб и отправкой результата. Правила проверки вынесены в model.ts.',
  'model.ts':
    'Данные пяти дел, этапы, структура сохранения, проверка, оценка и отчёт. При изменении структуры проверь старые сохранения.',
  'Map.tsx':
    'Панели карты, результаты поиска, фильтры, список обращений и переходы по местам. Передаёт команды в renderCity.',
  'styles.css':
    'Общие стили, адаптивность, тёмная тема. Для поиска используй селекторы .mapdock, .find, .tourbar, .inbox, .sculpture-pin и .night.',
  'city.ts':
    'Цикл отрисовки, движение камеры, видимые участки и управление ресурсами. При зависании после перехода проверь load, drop и updateTiles.',
  'scenery.ts':
    'Геометрия рядовой застройки, материалы, деревья и отрисовка машин. Собирает объекты участка в detail.',
  'architecture.ts':
    'Модели особых зданий, ТЦ, моста и вывесок. replaced исключает повторную отрисовку типовых контуров.',
  'places.ts':
    'Каталог и привязка объектов к tile.block. Минус перед ключом исключает дублирующий контур. При замене исходных тайлов проверь привязки.',
  'monuments.ts':
    'Таблица памятников. Строка задаёт название, тип, x, z, участок, высоту, угол, слова для поиска и идентификатор OSM.',
  'statuary.ts':
    'Геометрия статуй, техники и мемориалов. Найди ветку по типу из monuments.ts. Детали добавляются в общую геометрию участка.',
  'light.ts': 'Карта теней, отражения и шейдер реки. Параметры камеры приходят из city.ts.',
  'crossing.ts':
    'Геометрия настила Нового моста и высота движения машин. Согласуй изменения с пролётами и траекторией теплохода.',
  'ferry.ts': 'Траектория, модель теплохода и след на воде.',
  'furniture.ts': 'Повторяющиеся модели фонарей, лавок, светофоров, разметки и парковочных площадок.',
  'pavement.ts': 'Сборка поверхности дорог и шейдер асфальта из сегментов road.',
  'traffic.ts':
    'Направленные маршруты, фазы светофора и проверка зазоров между повёрнутыми кузовами. Grid используется и при расстановке машин.',
  'server.mjs':
    'HTTP, SQLite, сессии, сохранение с контролем версии и опциональный чат. Маршруты /api/me, /api/login, /api/signup, /api/logout, /api/save, /api/chat. В production отдаёт dist.',
  'extent.mjs': 'Граница города → перечень тайлов и requests.txt.',
  'tiles.mjs': 'Чтение локальных PBF и перевод в координаты карты.',
  'prepare.mjs': 'Векторные слои → временный features.json и public/city/index.json.',
  'ground.mjs':
    'Растровое основание, обзорная карта, деревья и исходные JSON участков. Повторный запуск требует заново добавить дороги и уличные объекты.',
  'pavement.mjs': 'Добавляет дорожные сегменты road в JSON участков.',
  'facades.mjs': 'Вычитает перекрытия полигонов зданий и записывает corrections в индекс города.',
  'streetlife.mjs':
    'Генерирует street из геоданных и scripts/fixtures.json. Включает парковки, светофоры, лавки, фонари и маршруты.',
  'graph.mjs':
    'Обновляет карточки и связи статических импортов без запуска приложения. Имена функций и тестов извлекаются из исходников.',
  'index.html': 'Точка входа браузера. Загружает src/main.tsx.',
  'package.json':
    'Команды запуска, сборки и тестов. Версии зависимостей зафиксированы в package-lock.json.',
  'tsconfig.json': 'Настройки проверки TypeScript для src.',
}
const files = [
  'index.html',
  'package.json',
  'tsconfig.json',
  'server.mjs',
  ...['src', 'scripts', 'tests'].flatMap((dir) =>
    fs
      .readdirSync(dir)
      .filter((n) => /\.(tsx?|mjs|css)$/.test(n))
      .map((n) => dir + '/' + n),
  ),
]
const notes = new Map(
  files.map((f) => [f, { name: 'БН · ' + f.replace('/', ' · '), deps: new Set(), symbols: [] }]),
)
const link = (f) => '[[' + notes.get(f).name + '|' + f + ']]'
for (const [f, item] of notes) {
  if (!/\.(tsx?|mjs)$/.test(f)) continue
  const s = ts.createSourceFile(f, fs.readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true)
  function walk(n) {
    const call = ts.isCallExpression(n)
    const mod =
      ts.isImportDeclaration(n) || ts.isExportDeclaration(n)
        ? n.moduleSpecifier
        : call && n.expression.kind === ts.SyntaxKind.ImportKeyword
          ? n.arguments[0]
          : null
    if (mod && ts.isStringLiteral(mod) && mod.text.startsWith('.')) {
      const base = path.join(path.dirname(f), mod.text)
      const target = ['', '.ts', '.tsx', '.mjs'].map((x) => base + x).find((x) => notes.has(x))
      if (!target) throw Error(f + ' → ' + base)
      item.deps.add(target)
    }
    let label
    if (
      ts.isFunctionDeclaration(n) ||
      ts.isClassDeclaration(n) ||
      ts.isMethodDeclaration(n) ||
      ts.isTypeAliasDeclaration(n)
    )
      label = n.name?.getText(s)
    if (ts.isVariableDeclaration(n) && n.parent.parent.parent === s) label = n.name.getText(s)
    if (call && n.expression.getText(s) === 'test' && n.arguments[0]) label = n.arguments[0].text
    if (label)
      item.symbols.push(
        '- ' + (s.getLineAndCharacterOfPosition(n.getStart(s)).line + 1) + ' · ' + label,
      )
    ts.forEachChild(n, walk)
  }
  walk(s)
}
const extra = [
  ['index.html', 'src/main.tsx'],
  ['src/main.tsx', 'server.mjs'],
  ['tests/api.test.mjs', 'server.mjs'],
  ['scripts/prepare.mjs', 'src/city.ts'],
  ['scripts/ground.mjs', 'src/scenery.ts'],
  ['scripts/streetlife.mjs', 'src/furniture.ts'],
  ['scripts/pavement.mjs', 'src/pavement.ts'],
  ['scripts/facades.mjs', 'src/scenery.ts'],
]
const outputs = new Map()
const list = (a) => a.map(link).join(' · ')
for (const [f, { name, deps, symbols }] of notes) {
  const callers = files.filter((other) => notes.get(other).deps.has(f))
  const related = extra
    .filter((pair) => pair.includes(f))
    .flat()
    .filter((x) => x !== f && !deps.has(x) && !callers.includes(x))
  const summary =
    descriptions[path.basename(f)] ||
    'Автоматические проверки. Запуск из корня проекта через `node --test ' + f + '`.'
  const lines = [
    '<!-- barnaul-generated -->',
    '# ' + f,
    '[[Барнаул|Карта проекта]]',
    summary,
    '[Открыть исходник](../../../' + f + ')',
  ]
  for (const [title, entries] of [
    ['Импортирует', [...deps]],
    ['Используется в', callers],
    ['Связь через данные или запуск', related],
  ])
    if (entries.length) lines.push('## ' + title, list(entries))
  if (symbols.length) lines.push('## Навигация по строкам', symbols.join('\n'))
  outputs.set(name + '.md', lines.join('\n\n') + '\n')
}
for (const [file, body] of outputs) {
  const target = folder + '/' + file
  if (
    fs.existsSync(target) &&
    !fs.readFileSync(target, 'utf8').startsWith('<!-- barnaul-generated -->')
  )
    throw Error('Ручная заметка ' + target)
  fs.writeFileSync(target, body)
}
for (const f of fs.readdirSync(folder))
  if (
    f.startsWith('БН · ') &&
    f.endsWith('.md') &&
    !outputs.has(f) &&
    fs.readFileSync(folder + '/' + f, 'utf8').startsWith('<!-- barnaul-generated -->')
  )
    fs.unlinkSync(folder + '/' + f)
console.log(
  notes.size,
  'карточек,',
  [...notes.values()].reduce((n, i) => n + i.deps.size, 0),
  'связей импорта',
)
