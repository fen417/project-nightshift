import './driverName.css'
import { icon } from './icons'

export function driverNameScreen() {
  return `<main class="driver-name-screen" aria-labelledby="driver-name-title">
    <div class="eyebrow">NIGHTSHIFT　/　ЛИОРА</div>
    <h2 id="driver-name-title">Как тебя называть?</h2>
    <p>Твой позывной увидят соперники в сетевом лобби и в гонке. Его можно позднее изменить в профилях.</p>
    <form id="driver-name-form">
      <label for="driver-name">Имя игрока</label>
      <input id="driver-name" type="text" maxlength="18" autocomplete="off" spellcheck="false" placeholder="Например, Nightfox" aria-describedby="driver-name-help driver-name-error" data-pad-down="driver-name-confirm">
      <p id="driver-name-help" class="driver-name-help">До 18 символов: буквы, цифры, пробелы, дефис и подчёркивание.</p>
      <p id="driver-name-error" class="driver-name-error" role="alert"></p>
      <button id="driver-name-confirm" class="primary" data-pad-up="driver-name" type="submit">Продолжить ${icon('go')}</button>
    </form>
  </main>`
}
