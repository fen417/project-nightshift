import type { FameResult } from '../fame'
import { fameReceipt } from './fameDossier'
import type { HotRun } from '../../shared/police/hotRun'
import { clock, money } from './icons'

export function hotResult(hot: HotRun, bonus: number, fame?: FameResult) {
  const escaped = hot.phase === 'safe'
  const finish = hot.finish
  return `<div class="results"><h3>КОНТРАКТ АДРЕНАЛИНА · ${hot.contract.title}</h3>
  <div class="finish-title"><h2>${escaped ? 'Ушёл от погони' : 'Задержан'}</h2></div>
  <p>${finish ? 'На финише: ' + finish.position + ' место · ' + clock(finish.time) : 'Не доехал до финиша'}</p>
  <p>${escaped ? (bonus ? 'Награда за первый успешный отрыв: +' + money(bonus) : 'Награда за этот контракт уже получена.') : 'Награда за риск не выплачена.'}</p>
  ${fameReceipt(fame)}
  <small>Отдельный контракт. Рекорды и победы обычной гонки не меняются.</small>
  <div class="actions"><button class="primary" data-act="cruise">Продолжить в городе</button><button data-act="retry">Повторить контракт</button><button data-act="home">Главное меню</button></div></div>`
}
