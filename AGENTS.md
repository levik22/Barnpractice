# Городская практика

Для точечной правки выбери строку и открой только нужный исходник или его карточку в docs/graph/files. Если задача затрагивает несколько частей, начни с docs/graph/Барнаул.md. В карточках есть номера строк, импорты и обратные связи. Проверяй их по коду.

- Оболочка, профиль, сохранение → src/main.tsx, server.mjs, tests/api.test.mjs
- Задания, этапы, проверка ответа → src/model.ts, src/Practice.tsx, tests/model.test.mjs
- Панели, поиск, метки → src/Map.tsx, src/styles.css
- Камера, жесты, загрузка участков → src/city.ts
- Окружение и материалы → src/scenery.ts. Свет и вода → src/light.ts
- Здания и ТЦ → src/places.ts, src/architecture.ts, tests/architecture.test.mjs
- Памятники → src/monuments.ts, src/statuary.ts, monumentView в src/places.ts, tests/monuments.test.mjs
- Машины → src/traffic.ts, парковки и фонари → scripts/streetlife.mjs, src/furniture.ts, tests/traffic.test.mjs
- Геоданные → scripts/prepare.mjs, tests/map.test.mjs. Порядок подготовки в README.md.

Не загружай public/city целиком в контекст. Для одной точки читай нужные поля через Node. Размер участка 1458 м, имя файла определяется как floor(x/1458)_floor(z/1458).json. В dist лежит сборка.
После изменения структуры кода обнови карточки командой node scripts/graph.mjs. Проверка проекта — npm test и npm run build. Git локальный, без отправки.
