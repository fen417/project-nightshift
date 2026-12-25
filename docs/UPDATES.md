# История обновлений NIGHTSHIFT

> Исторические команды QA ниже относятся к [архивному снимку 0.35.0](https://github.com/fen417/project-nightshift/tree/47b4dbdf2c00340aa65731e51e97849fa6342d6c). В текущем дереве оставлены только команды сборки и release smoke (см. README).

В главном меню откройте **«История обновлений»**. Первая запись относится к текущей сборке. Чтобы перейти к другой, откройте «К версии» или прокрутите список. Нажатие на заголовок раскрывает и сворачивает изменения. Несколько записей можно держать открытыми одновременно.

С клавиатуры перемещайтесь между заголовками стрелками ↑ и ↓. Home и End переходят к первой и последней версии, Enter и пробел раскрывают запись. Esc возвращает фокус к пункту главного меню. На стандартном геймпаде крестовина ↑/↓ перемещает фокус по версиям, A раскрывает запись, B возвращает в меню. Над первой записью выберите «К версии»: ←/→ выбирают номер, A подтверждает.

## Откуда взялись записи

[Тексты для меню](../src/ui/patchNotes.ts) объединяют изменения из [архивного README](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/README.md), [архивного PROGRESS](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/PROGRESS.md), завершённых пунктов [ROADMAP](../ROADMAP.md), [раннего журнала](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/HISTORY.md), [материалов проверок](https://github.com/fen417/project-nightshift/tree/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/qa) и истории Git по `4d0f4ac` включительно. В 32 коммитах основной ветки встречается 21 номер версии в `package.json`. Каждый представлен один раз; к ним добавлены 0.20.0, 0.21.0, 0.22.0, 0.22.1, 0.22.2, 0.23.0, 0.23.1, 0.23.2, 0.23.4 0.24.0 и текущая 0.25.0. Изменения в рамках одной версии собраны вместе, в том числе добавление слотов профиля в `96a692e`. Планы, повторные публикации и отчёты об испытаниях не образуют отдельных версий. Даты коммитов не использованы как даты выхода.

| Версия | Основные коммиты | Что сверено |
| --- | --- | --- |
| 0.41.0 | Графический и архитектурный ремастер | Medium/High/Ultra: фотоматериал асфальта, ночное освещение, объёмные фасады, окна, портовые и прибрежные детали, 235 обновлённых пальм, объёмные деревья на High/Ultra, тротуары и материалы автомобилей. Детализация зависит от уровня качества; Low сохраняет облегчённый путь. Приёмка в [HANDOFF](../HANDOFF.md). |
| 0.40.0 | Заводские машины и городской трафик | Сток в лобби, плавность сетевой гонки, движение на зелёный, покрытие тротуаров и проездов, отражения неона. |
| 0.39.0 | Тротуары и границы города | Заезд через бордюр, замкнутые контуры улиц и проверка траектории при вылете за границу. |
| 0.38.1 | Сухая трасса | Хост выбирает гонку без дождя; сухая физика и отсутствие отражений на асфальте. |
| 0.38.0 | Плотная решётка | Компактная геометрия сетевых соперников, зачёт КТ задним ходом, видимая кнопка тюнинга. |
| 0.37.1 | Круги в лобби | Подключён выбор количества кругов к общей конфигурации комнаты. |
| 0.37.0 | Новая жизнь улиц | 532 детализированных участка города; 38 удлинённых сетевых трасс (+82–100%), от 1 до 8 кругов, бесплатный тюнинг в лобби, полиция на всех кольцах и сохранение готовности. |
| 0.36.0 | Дуэль: смена ролей | Два этапа, преследование, очки, протокол 20. |
| 0.35.0 | Плавность без компромиссов (опубликована) | [Приёмка](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_0350.md) · [Методика](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_GRAPHICS_035_HARNESS.md) |
| 0.34.0 | Контакт с дорогой | [Приёмка](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_0340.md) |
| 0.29.0 | Yandex Edition | [Подготовка к модерации](YANDEX_0290.md) |
| 0.28.2 | новая рация | [Частота преследования](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_0282.md) |
| 0.28.1 | полицейские модели | [Лица закона](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_0281.md) |
| 0.28.0 | графика, полиция, трафик | [Ночь под прицелом](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_0280.md) |
| 0.27.0 | `104b06d` | [Новые горизонты Лиоры](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_0270.md) |
| 0.26.1 | `03e0d38` | [Дуга и прямая](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_0261.md) |
| 0.26.0 | `d399476` | [Люмен](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_0260.md) |
| 0.25.0 | `00ba349` | [Ночная лига и производительность](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_0250.md) · [Городские повороты](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/qa/turns-independent-0250.md) |
| 0.24.0 | Короли улиц | [Карьера, гараж, ночь и постановка](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_0240.md) |
| 0.23.4 | `8aa90cb` | [Управляемость](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/qa/handling-0234.md) · [Сетевые соперники](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/qa/network-bots-0234.md) |
| 0.23.2 | `ba9337d` | [Проверки](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_0232.md) |
| 0.23.1 | `f7144cc` | [Проверки](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_0231.md) |
| 0.23.0 | `1137597` | [Проверки](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_023.md) |
| 0.22.2 | `9cea0cb` | [Проверки](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_0222.md) |
| 0.22.1 | `1840134` | [Проверки](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_0221.md) |
| 0.22.0 | `95804b9` | [Проверки](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_022.md) |
| 0.21.0 | `7205f14` | [Нитро](../shared/vehicle/nitro.ts), [контракты](../shared/police/hotRun.ts), [регистрация](../src/profiles/start.ts), [проверки](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_021.md) |
| 0.20.0 | `7986e44` | [ИИ соперников](../shared/rivals.ts), [движение](../shared/physics.ts), [поиск полиции](../shared/police/search.ts), [правила карьеры](../src/career.ts), [программа проверок](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/QA_020.md) |
| 0.19.0 | `4d0f4ac` | [Окружение](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/GRAPHICS_019_QA.md), финиш и розыск |
| 0.18.1 | `6ed0156` | [Настройки, автомобили и пауза](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/GRAPHICS_0181.md) |
| 0.18.0 | `3648f66` | [Районы, свет и покрытие](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/GRAPHICS_018.md), [ограничения графики](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/GRAPHICS_018_QA.md) |
| 0.17.0 | `f48ef73` | Внешнее кольцо, драг, связки дрифта и архив рекордов |
| 0.16.1 | `6f77304` | Noise Complaint |
| 0.16.0 | `7fbc454` | Цикл 20, SMS, погони, рация и музыка |
| 0.15.0 | `1e56fbd` | Цикл 19, территории, город, комнаты, номера и фотографии |
| 0.14.0 | `e964a9a` | Цикл 18, салоны, руки и остекление |
| 0.13.0 | `2bd03af` | Цикл 17, плейлист, дождь и торможение |
| 0.12.0 | `a9dffc0` | Цикл 16, [кузова и улицы](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/qa/0.12.0/README.md) |
| 0.11.0 | `3c2c7f2` | Цикл 15, [автопарк и мастерская](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/qa/0.11.0/README.md) |
| 0.10.0 | `1032326` | Цикл 14, [повторы, правила, звук и сеть](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/qa/0.10.0/README.md) |
| 0.9.0 | `a09bb8f` | Цикл 13, [осадки и сцепление](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/qa/0.9.0/README.md) |
| 0.8.0 | `e29242c` | Цикл 12, [город и свет](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/qa/0.8.0/README.md) |
| 0.7.0 | `8a81760` | Цикл 11, [навигация и доставки](https://github.com/fen417/project-nightshift/blob/47b4dbdf2c00340aa65731e51e97849fa6342d6c/docs/qa/0.7.0/README.md) |
| 0.6.0 | `8ab9637` | Цикл 10, шины и управление |
| 0.5.0 | `60bfc2c` | Цикл 9, эфир и личные результаты |
| 0.4.0 | `4379056`, `96a692e` | Циклы 7–8, мастерская и сохранения |
| 0.3.0 | `210266c` | Цикл 6, приглашения и серверные результаты |
| 0.2.0 | `18d5a46` | Цикл 5, маршруты и приборы |
| 0.1.0 | `0662f15`, `2adc4eb`, `cffa8dd` | Циклы 2–4, первый спринт, карьера и Colyseus |

## Обновление и проверка

При изменении версии добавьте в начало `patchNotes` одну запись о реализованных изменениях и обновите номер в `package.json` и `package-lock.json`. В меню записи выводятся без внешних запросов. В тексте используйте обычный текст без HTML.

- `node --import tsx --test tests/history.test.ts` проверяет номер текущей сборки, полноту архива, порядок версий и отсутствие дублей.
- `npm run qa:history` запускает локальный Vite и проверяет меню в Chromium через Playwright. Сценарий охватывает клавиатуру, виртуальный стандартный геймпад, эмуляцию касаний, раскрытие записей, переход к старым версиям и возврат в меню на шести размерах экрана. Переменная `CAPTURES` задаёт каталог для снимков. По умолчанию используется Chrome. Переменная `CHANNEL` задаёт другой канал Playwright, `CHROME_PATH` — путь к исполняемому файлу Chromium.

### Сохранение до обновления

В `tests/fixtures/career-019-solo.json` хранится синтетический JSON, созданный кодом экспорта версии **0.19.0** (коммит `4d0f4ac`), а не файл игрока. В нём четыре района, полученные за восемь одиночных побед, две машины, тюнинг, износ и отсечки. `node --import tsx --test tests/legacyProfile.test.ts` проверяет старые поля и сохранность доступа к финалу. `node scripts/qa-legacy-profile.mjs` проверяет импорт файла через меню профилей в чистом браузере, перезагрузку, просмотр архива и обратный экспорт.
