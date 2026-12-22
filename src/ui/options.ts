import { settings, names, type Key } from '../settings'
import { weatherNames } from '../../shared/weather'
import { keyText } from '../input'
export function options() {
  const slider = (k: keyof typeof settings, title: string, min = 0, max = 1, step = 0.05) =>
    `<label class="line">${title}<input type="range" data-opt="${k}" min="${min}" max="${max}" step="${step}" value="${settings[k]}"><output>${settings[k]}</output></label>`
  const select = (k: keyof typeof settings, title: string, labels: string[]) =>
    `<label class="line">${title}<select data-opt="${k}">${labels.map((s, i) => `<option value="${k === 'mode' ? s : i}" ${[i, s].includes(settings[k] as number | string) ? 'selected' : ''}>${s}</option>`).join('')}</select></label>`
  const toggle = (
    k:
      | 'stats'
      | 'adaptive'
      | 'guide'
      | 'windscreen'
      | 'districtMusic'
      | 'radioText'
      | 'contactShade'
      | 'wetReflection'
      | 'carShadows',
    name: string,
  ) =>
    `<label class="line">${name}<input type="checkbox" data-opt="${k}" ${settings[k] ? 'checked' : ''}></label>`
  return `<div class="title"><h2>Настройки</h2></div><div class="options">
 <section><h3>Графика</h3>${select('quality', 'Качество', ['Low', 'Medium', 'High', 'Ultra'])}${select('weather', 'Погода', weatherNames)}
 ${toggle('adaptive', 'Авторазрешение')}${toggle('windscreen', 'Капли и дворники')}${toggle('stats', 'Счётчик FPS')}${toggle('guide', 'Подсказки трассы')}
 <details class="camera-settings"><summary>Эффекты изображения</summary>
${toggle('contactShade', 'Контактные тени · High / Ultra')}${toggle('wetReflection', 'Экранные отражения мокрых дорог · Ultra')}${toggle('carShadows', 'Тени кузовов возле игрока · High / Ultra')}
</details>
<details class="camera-settings"><summary>Камеры</summary>
 ${slider('fov', 'Погоня · угол', 48, 85, 1)}${slider('offset', 'Дистанция', -1, 2, 0.1)}
 ${slider('chaseHeight', 'Высота', -0.45, 0.8, 0.05)}${slider('follow', 'Слежение', 5, 16, 0.2)}
 ${slider('cabinFov', 'Салон · угол', 55, 88, 1)}${slider('seatDepth', 'Сиденье', -0.075, 0.1, 0.005)}${slider('seatHeight', 'Высота глаз', -0.045, 0.05, 0.005)}
 ${slider('hoodFov', 'Капот · угол', 48, 88, 1)}${slider('hoodHeight', 'Высота', -0.07, 0.16, 0.01)}
 ${slider('bumperFov', 'Бампер · угол', 48, 90, 1)}${slider('bumperHeight', 'Высота', -0.16, 0.34, 0.01)}
 </details>
 </section>
 <section><h3>Звук</h3>${slider('music', 'Музыка')}${toggle('districtMusic', 'Темы районов вместо треков')}${slider('engine', 'Машины')}${slider('world', 'Окружение')}${slider('police', 'Рация полиции')}${toggle('radioText', 'Субтитры рации')}${slider('ui', 'Интерфейс')}<small>Голоса рации · ElevenLabs</small>
 <h3>Управление</h3>${select('mode', 'Физика', ['Arcade', 'Balanced', 'Simulation'])}
 ${slider('sensitivity', 'Руль', 0.3, 1.4)}${slider('dead', 'Мёртвая зона', 0, 0.4, 0.01)}
 </section>
 <section><h3>Клавиши</h3>${(Object.keys(names) as Key[]).map((k) => `<button class="line" data-act="bind.${k}">${names[k]} <kbd>${keyText(k)}</kbd></button>`).join('')}
 <button class="ghost wide-btn" data-act="defaults">Сброс настроек</button></section></div>
 <p>Геймпад　LS — руль　RT / LT — газ и тормоз　A — ручник　X — оглянуться　Y — камера　B — возврат　Start — пауза　View — карта　RB — действие в городе</p><p>Драг　LS — смена полосы　RB / LB — передача вверх и вниз</p>
 <p>В меню　Крестовина или левый стик — выбор　A — открыть　B — назад</p>`
}
