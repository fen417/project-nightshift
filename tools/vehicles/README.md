# Кузова NIGHTSHIFT

Клиент получает готовые GLB из `assets/models`. Для изменения сетки установите Blender 5.3 и выполните `npm run models` после установки зависимостей. Исполняемый файл ищется по BLENDER_BIN, стандартному пути в Windows или имени blender в PATH. Для одной формы доступно, например, `npm run models -- coupe`. Скрипт запускает отдельный фоновый процесс с заводскими настройками и не изменяет открытые сцены.

- `profiles.py` читает сечения десяти кузовов из `shared/bodyProfiles.json`. Координаты по Z заданы до масштабирования базы. Радиус из `Profile.wheel` совпадает с `wheelRadius` в каталоге. Тот же JSON читают `windscreen.ts`, `cockpitTrim.ts` и `trafficShell.ts`.
- `optics.py` строит корпуса и фаски фонарей, чаши отражателей. В `city_series.py` заданы отдельные капоты, бамперы, стёкла фар и задние панели трёх городских машин. `pressings.py` добавляет рёбра и выштамповки. `hardware.py` добавляет объёмные шильдики, обогрев стекла, рейлинги, лючки бака и молдинги.
- `mesh.py` строит поверхности и детали, преобразует координаты (x, y, z) в (x, −z, y) Blender. В игре Y — вверх, Z — вдоль машины к переднему бамперу. Масштаб ширины и длины после импорта берётся из `shared/catalog.ts`.
- `surfaces.py` формирует проёмы колёс, двери, крышу, остекление, скругления и швы.
- `details.py` добавляет оптику, бамперы, воздухозаборники, насадки на выпуск и аэродинамику. Имена вида `wing1__carbon` кодируют вариант и материал для каталога.
- `export.py` собирает модель и вызывает [экспортёр glTF Blender](https://docs.blender.org/api/current/bpy.ops.export_scene.html) в отдельном процессе. Для редактирования в обычном Blender можно импортировать промежуточные несжатые GLB из временного каталога nightshift-models-… .
- `scripts/models.mjs` переводит позиции и нормали в 16 и 8 бит, отбрасывает треугольники с нулевой площадью после округления, переупорядочивает индексы и сжимает данные через [meshoptimizer](https://github.com/zeux/meshoptimizer/blob/master/js/README.md). Используются [EXT_meshopt_compression](https://github.com/KhronosGroup/glTF/blob/main/extensions/2.0/Vendor/EXT_meshopt_compression/README.md) и KHR_mesh_quantization. Компоновку проверяет `src/rendering/glb.ts`. Этот декодер предназначен только для данного формата экспорта.
- Салон, приборы, эффекты, поворот, вращение колёс, тормозные механизмы и упрощённые версии делаются во время игры. Облики и наклейки сопоставляются с атласом `src/rendering/livery.ts`.

После изменения формы выполните `npm test`, `npm run qa:fleet`, `npm run qa:garage` и `npm run qa:weather`. Тесты проверяют сжатую геометрию, зазоры у арок при статическом занижении на 54 мм, границы ветрового стекла, положение номера, длину свесов в упрощённых моделях и размеры городской серии. Осмотрите вид из салона при предельных настройках сиденья. При добавлении кузова нужны профиль в Blender, ключ в сборщике, характеристики и размеры, настройки посадки в cameraRig и правила совместимости в customization.

## Ориентиры городской серии

Для компоновки использованы открытые характеристики [Toyota Vitz SCP10](https://www.toyota-global.com/company/history_of_toyota/75years/vehicle_lineage/car/id60007881/index.html), [Golf Plus](https://www.volkswagen-newsroom.com/en/golf-plus-3604), [таблица размеров Golf Plus](https://autocatalogarchive.com/wp-content/uploads/2019/06/VW-Golf-Plus-2005-UK.pdf#page=24) и [британский каталог Corolla Verso](https://xr793.com/wp-content/uploads/2022/12/2005-Toyota-Corolla-Verso-UK.pdf#page=22). Названия, сетки, эмблемы, материалы, настройки движения и звуки сделаны для NIGHTSHIFT. Заводские модели, фотографии и логотипы в дистрибутив не входят.

Для сравнения пропорций, контура окон и светотехники использованы фотографии [Yaris первого поколения](https://www.carswp.com/toyota-yaris-5-door-uk-spec-1999-2003-wallpapers-419450), [Golf Plus](https://www.planetcarsz.com/carros/volkswagen-golf-plus-fsi-2005) и [Corolla Verso](https://www.autowereld.nl/toyota/corolla-verso/1-8-vvt-i-luna-7p-automaat-airco-nap-apk-trekhaak-41835471/foto.html).

Переменная окружения `CAPTURES` задаёт каталог для `npm run qa:fleet`. Для каждого кузова сохраняются передний и задний ракурсы на набережной, профиль в мастерской и вид на приборы. Отдельные профили браузера проверяют покупку, установку деталей и выезд трёх городских моделей.
