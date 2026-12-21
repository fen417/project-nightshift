import './style.css'
import type {Game} from './game'
import type {Session} from '../shared/session'
import {stock,models} from '../shared/catalog'
import {events,type Event} from '../shared/race'
import {settings,write} from './settings'
import {icon,clock,money} from './ui/icons'
const ui=document.querySelector<HTMLElement>('#ui')!,canvas=document.querySelector<HTMLCanvasElement>('#game')!,back=document.querySelector<HTMLElement>('#back')!
const alert=document.querySelector<HTMLElement>('#alert')!
let game:Game|undefined,muted=false,alarm=0,page='',lastEvent:Event|undefined
function toast(s:string){
 alert.textContent=s;clearTimeout(alarm);alarm=window.setTimeout(()=>alert.textContent='',2050)
}
const build=stock()
const status=()=>`<div class="bar"><span class="wide">${icon('car')} ${models[build.id].name.toUpperCase()}</span><span><b class="tag">CR</b> 6 500</span><span><b class="tag rp">RP</b> 0</span></div>`
const btn=(act:string,text:string,primary=false)=>`<button class="${primary?'primary':'ghost'}" data-act="${act}">${text}</button>`
function screen(content:string,overlay=false){
 ui.innerHTML=`<div class="screen">${overlay?'':`<header><button class="icon" data-act="home">${icon('back')} Главное меню</button>${status()}</header>`}${content}</div>`
}
function home(){
 game?.stop()
 page='home'
 canvas.hidden=true;back.hidden=false
 const menu=[['career','flag','Карьера'],['free','map','Свободная езда'],['garage','car','Гараж'],['config','cfg','Настройки']] as const
 ui.innerHTML=`<header><div class="bar"><span class="cityname"><i class="streak"></i> ЛИОРА</span><span class="wide">${icon('rain')} 00:42</span></div>${status()}</header>
 <div class="hero"><h1 aria-label="NIGHTSHIFT">NIGHT<span>SHIFT</span></h1>
 <nav class="menu">${menu.map(([k,i,n],j)=>`<button class="${j===0?'sel':''}" data-act="${k}">${icon(i)} ${n} ${icon('go')}</button>`).join('')}</nav></div>
 <footer><div class="keys"><kbd>↑</kbd><kbd>↓</kbd><span>Выбор</span><kbd>Enter</kbd><span>Открыть</span></div>
 <div class="tools"><button data-act="sound" title="Звук" aria-label="Звук">${icon(muted?'mute':'sound')}</button><button data-act="full" title="Во весь экран" aria-label="Во весь экран">${icon('full')}</button></div></footer>`
 ui.querySelectorAll<HTMLButtonElement>('.menu button').forEach(b=>{b.onpointerenter=()=>select(b as HTMLButtonElement)})
}
function select(el:HTMLButtonElement){ui.querySelector('.sel')?.classList.remove('sel');el.classList.add('sel')}
function finish(s:Session){
 page='result'
 const r=s.run!
 const win=!r.failed&&r.position===1
 screen(`<div class="panel center"><h3>${r.event.title}　/　${clock(s.time)}</h3><h2>${win?'Победа':r.failed?'Попробуй ещё':r.position+' место'}</h2><p>${win?money(r.event.reward):'Обойди соперников на следующем старте.'}</p>
 <div class="actions">${btn('retry','Повторить',true)} ${btn('home','Главное меню')}</div></div>`,true)
}
function pause(){
 if(page!=='drive')return
 game!.suspend();page='pause'
 screen(`<div class="panel center"><h3>${lastEvent?.title??'Свободная езда'}</h3><h2>Пауза</h2>
 <div class="actions">${btn('resume','Продолжить',true)}${btn('retry','Сначала')}${btn('home','В меню')}</div>
 <p>WASD / стрелки — управление, пробел — ручник, C — камера, Q — оглянуться, R — возврат на трассу</p></div>`,true)
}
async function play(event?:Event,garage=false){
 if(page==='loading')return
 lastEvent=event
 page='loading'
 ui.innerHTML='<div class="loading">ЗАГРУЗКА　//　ЛИОРА</div>'
 try{
 if(!game){
 const {Game}=await import('./game')
 await Game.init();game=new Game(ui,canvas,finish,pause,toast)
 }
 if(import.meta.env.DEV&&location.search==='?qa')Object.assign(window,{nightTest:game})
 game.muted=muted
 game.start(build,event,garage)
 back.hidden=true
 page=garage?'garage':'drive'
 if(garage)screen(btn('home','Назад'),true)
 }catch(error){
 console.error(error);home();toast('Не удалось запустить 3D. Проверьте поддержку WebGL 2 и перезагрузите страницу.')
 }
}
function action(act:string){
 switch(act){
 case 'home':home();break
 case 'career':void play(events[0]);break
 case 'free':void play();break
 case 'garage':void play(undefined,true);break
 case 'config':write('settings',settings);break
 case 'pause':pause();break
 case 'resume':game?.resume();page='drive';break
 case 'retry':void play(lastEvent);break
 case 'sound':muted=!muted;ui.querySelector('[data-act=sound]')!.innerHTML=icon(muted?'mute':'sound');break
 case 'full':(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>toast('Полный экран недоступен'));break
 }
}
ui.onclick=e=>{
 const act=(e.target as Element).closest<HTMLElement>('[data-act]')?.dataset.act
 if(act)action(act)
}
ui.onpointerdown=e=>{
 const el=e.target as HTMLElement,key=el.dataset.key
 if(!key||!game)return
 el.setPointerCapture(e.pointerId)
 if(key==='camera')game.camera()
 else if(key==='reset')game.reset()
 else game.controls.touch.add(key)
}
ui.onpointercancel=ui.onpointerup=e=>{const key=(e.target as HTMLElement).dataset.key;if(key)game?.controls.touch.delete(key)}
window.onkeydown=e=>{
 const k=e.code
 if(page==='drive'&&game){
 if(k==='Escape')pause()
 else if(!e.repeat&&k===settings.keys.camera)game.camera()
 else if(!e.repeat&&k===settings.keys.reset)game.reset()
 else game.controls.keys.add(k)
 if(!e.ctrlKey&&!e.altKey)e.preventDefault()
 return
 }
 if(e.repeat||page==='loading')return
 if(k==='Escape'){action(page==='pause'?'resume':'home');return}
 if(page==='home'&&['ArrowUp','ArrowDown','Enter'].includes(k)){
 const menu=[...ui.querySelectorAll<HTMLButtonElement>('.menu button')]
 const index=menu.findIndex(b=>b.classList.contains('sel'))
 if(k==='Enter')menu[index].click();else select(menu[(index+menu.length+(k==='ArrowUp'?-1:1))%menu.length])
 e.preventDefault()
 }
}
window.onkeyup=e=>game?.controls.keys.delete(e.code)
window.onblur=()=>{game?.controls.clear();pause()}
window.onpagehide=e=>{if(!e.persisted)game?.dispose()}
home()
