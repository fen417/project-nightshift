import { settings, names, type Key } from '../settings'
import { weatherNames } from '../../shared/weather'
import { keyText } from '../input'
export function options() {
  const slider = (k: keyof typeof settings, title: string, min = 0, max = 1, step = 0.05) =>
    `<label class="line">${title}<input type="range" data-opt="${k}" min="${min}" max="${max}" step="${step}" value="${settings[k]}"><output>${settings[k]}</output></label>`
  const select = (k: keyof typeof settings, title: string, labels: string[]) =>
    `<label class="line">${title}<select data-opt="${k}">${labels.map((s, i) => `<option value="${k === 'mode' ? s : i}" ${[i, s].includes(settings[k] as number | string) ? 'selected' : ''}>${s}</option>`).join('')}</select></label>`
  const toggle = (k: 'stats' | 'adaptive' | 'guide', name: string) =>
    `<label class="line">${name}<input type="checkbox" data-opt="${k}" ${settings[k] ? 'checked' : ''}></label>`
  return `<div class="title"><h2>Настройки</h2></div><div class="options">
 <section><h3>Графика</h3>${select('quality', 'Качество', ['Low', 'Medium', 'High', 'Ultra'])}${select('weather', 'Погода', weatherNames)}
 ${toggle('adaptive', 'Авторазрешение')}${toggle('stats', 'Счётчик FPS')}${toggle('guide', 'Подсказки трассы')}
 ${slider('fov', 'Угол обзора', 48, 85, 1)}${slider('offset', 'Дистанция', -1, 2, 0.1)}
 </section>
 <section><h3>Звук</h3>${slider('music', 'Музыка')}${slider('engine', 'Машины')}${slider('world', 'Окружение')}${slider('ui', 'Интерфейс')}
 <h3>Управление</h3>${select('mode', 'Физика', ['Arcade', 'Balanced', 'Simulation'])}
 ${slider('sensitivity', 'Руль', 0.3, 1.4)}${slider('dead', 'Мёртвая зона', 0, 0.4, 0.01)}
 </section>
 <section><h3>Клавиши</h3>${(Object.keys(names) as Key[]).map((k) => `<button class="line" data-act="bind.${k}">${names[k]} <kbd>${keyText(k)}</kbd></button>`).join('')}
 <button class="ghost wide-btn" data-act="defaults">Сброс настроек</button></section></div>
 <p>Геймпад　LS — руль　RT / LT — газ и тормоз　A — ручник　Y — камера　B — возврат　Start — пауза</p>`
}
