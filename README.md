# NIGHTSHIFT · Afterlane Games

Ночные уличные гонки в открытом городе Лиора. TypeScript, Babylon.js (WebGL 2), Rapier; карьера, свободная езда, сетевая игра, тюнинг и полиция.

[Играть](https://fen417.github.io/project-nightshift/) · **0.35.0** · [Изменения](docs/UPDATES.md)

## Запуск и сборка

Node.js 24, npm. Из корня проекта:

```sh
npm ci
npm run dev
npm run check
npm run build
npm run preview
```

- `npm run server` — выделенный сервер Colyseus; клиенты и сервер должны использовать совместимый протокол (19 в 0.35.0).
- `npm run build:yandex` — отдельный режим сборки с SDK; `npm run check:yandex-dist` — проверка структуры готового dist и лимита 100 МБ.
- `npm run qa:release` — короткая проверка браузером production-сборки. Установите Chrome, либо задайте CHANNEL=msedge; для публичного сайта добавьте `-- --public`. Скрипт использует локальный dist.
- `npm run deploy` — сборка и публикация dist в gh-pages; исходники публикуются отдельным обычным коммитом. Не запускать публикацию без разрешения.
- `npm run verify:pages` — сверка версии и основных файлов публичной сборки.
- `npm run models` — пересборка моделей из Blender; для игры Blender не требуется. [Инструкция](tools/vehicles/README.md).

## Управление

WASD/стрелки — движение, пробел — ручник, Shift — нитро, C — камера, Q — оглядка, R — сброс, M — карта, T — телефон, E — взаимодействие, Esc — пауза. Поддерживаются геймпад и сенсорные элементы. Профили и тюнинг сохраняются локально, карьеру можно экспортировать в JSON.

## Где искать код

- `src/` — клиент, UI, рендеринг, звук.
- `shared/` — физика, дороги, транспорт, правила, сетевые структуры.
- `server/` — выделенный сервер.
- `assets/`, `public/` — обязательные игровые ресурсы.
- `scripts/`, `tools/vehicles/` — сборка, экспорт контента, проверка релиза.

[Архитектура](ARCHITECTURE.md) · [Геймдизайн](GAME_DESIGN.md) · [Арт-направление](ART_DIRECTION.md) · [Технические решения](TECHNICAL_DECISIONS.md) · [План](ROADMAP.md) · [Текущее состояние](HANDOFF.md) · [Яндекс Игры](docs/yandex-draft-checklist.md)

## Архив разработки

Старые тесты, скриншоты, референсы, отчёты и разовые диагностические скрипты убраны из актуального дерева. Весь набор сохранён в [снимке 0.35.0 до очистки](https://github.com/fen417/project-nightshift/tree/47b4dbdf2c00340aa65731e51e97849fa6342d6c). Для исторических деталей: [полная документация](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/README.md), [история версий](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/HISTORY.md), [приёмка 0.35.0](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_0350.md), [воспроизведение замеров](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_GRAPHICS_035_HARNESS.md).

Чтобы запустить прежние тесты, откройте отдельное рабочее дерево этого коммита:
```sh
git worktree add --detach ../nightshift-qa 47b4dbdf2c00340aa65731e51e97849fa6342d6c
cd ../nightshift-qa
npm ci
npm test
```
Это проверяет архивную версию, а не текущие будущие изменения. Для новой правки восстановите только нужные сценарии в отдельном рабочем дереве либо создайте целевую проверку. Не складывайте скриншоты, журналы и временные отчёты в main.
