import type { Event, Run } from './race'
import { clamp } from './roads'

export const duelLeadStart = 16
export const duelLostGap = 115
export const duelPassGap = 25
export const duelHoldSeconds = 4
export const duelStallSeconds = 12
export const duelRules = 'Два этапа по одному кругу. В первом один пилот ведёт, второй преследует; затем роли меняются. Чем ближе преследователь, тем больше очков. Отрыв свыше 115 м на 4 с заканчивает этап с набранным счётом; обгон на 25 м в течение 4 с даёт максимум. Если лидер не продвигается 12 с при близком сопернике, этап отдаётся преследователю. Побеждает больший счёт, при равенстве — ничья.'
export const duelReasons = ['—', 'Финиш лидера', 'Обгон', 'Потеря контакта', 'Лимит времени', 'Сход', 'Лидер остановился'] as const
export const duelFields = ['phase','leader','gap','lostFor','passedFor','stallFor','legTime','score0','score1','reason0','reason1','winner'] as const
export type DuelFrame = Record<(typeof duelFields)[number], number>
export const validDuel = (d: DuelFrame) => !!d && duelFields.every(k=>Number.isFinite(d[k])&&Math.abs(d[k])<1e6) &&
  [1,2].includes(d.phase) && [0,1].includes(d.leader) && [-2,-1,0,1].includes(d.winner) &&
  d.lostFor>=0 && d.lostFor <= duelHoldSeconds+0.02 && d.passedFor>=0 && d.passedFor <= duelHoldSeconds+0.02 &&
  d.stallFor>=0 && d.stallFor<=duelStallSeconds+0.02 && d.legTime>=0 && d.score0>=0 && d.score1>=0 &&
  [d.reason0,d.reason1].every(n=>Number.isInteger(n)&&n>=0&&n<duelReasons.length)
// Career routes and saved record IDs are immutable. Network uses one lap per heat.
const legs = new WeakMap<Event, Event>()
export function duelLeg(event: Event) {
  let leg = legs.get(event)
  if (!leg) { leg = {...event, length:event.length/(event.laps??2), laps:1}; legs.set(event,leg) }
  return leg
}
export function duelFirstLeader(race=1) { return (Math.max(1,race)-1)%2 }

// Both seats chase once. Only forward high-water progress on the verified route
// can award points. Every leg starts with the same car condition and weather.
export class DuelMatch {
  frame: DuelFrame
  private furthest = duelLeadStart
  private startTime = 0
  private stallMark = duelLeadStart
  constructor(readonly length: number, readonly firstLeader=0) {
    this.frame = {phase:1,leader:firstLeader,gap:duelLeadStart,lostFor:0,passedFor:0,stallFor:0,legTime:0,score0:0,score1:0,reason0:0,reason1:0,winner:-2}
  }
  get phase(){return this.frame.phase}
  get leader(){return this.frame.leader}
  get chaser(){return 1-this.leader}
  get finished(){return this.frame.winner!==-2}
  get maxScore(){return Math.max(0,this.length-duelLeadStart)}
  points(i:number){return i===0?this.frame.score0:this.frame.score1}
  reason(i:number){return i===0?this.frame.reason0:this.frame.reason1}
  private setPoints(i:number,score:number){this.frame[i===0?'score0':'score1']=clamp(score,0,this.maxScore)}
  private setReason(i:number,reason:number){this.frame[i===0?'reason0':'reason1']=reason}
  snapshot(){return {...this.frame}}
  receive(frame:DuelFrame){this.frame={...frame}}
  accepts(frame:DuelFrame) {
    return validDuel(frame) && frame.phase>=this.phase &&
      frame.leader===(frame.phase===1?this.firstLeader:1-this.firstLeader) &&
      frame.score0<=this.maxScore+1e-6 && frame.score1<=this.maxScore+1e-6
  }
  forfeit(failed: readonly boolean[]) {
    if(this.finished||!failed.some(Boolean))return false
    for(let i=0;i<2;i++)if(failed[i])this.setReason(i,5)
    this.frame.winner=failed[0]===failed[1]?-1:failed[0]?1:0
    return true
  }
  advance(runs: readonly Run[], now:number, dt:number): 'swap'|'finish'|undefined {
    if(this.finished)return
    if(this.forfeit(runs.map(r=>r.failed)))return 'finish'
    const f=this.frame, lead=runs[this.leader], chase=runs[this.chaser]
    f.legTime=Math.max(0,now-this.startTime)
    f.gap=lead.progress-chase.progress
    f.lostFor=f.gap>duelLostGap?Math.min(duelHoldSeconds,f.lostFor+dt):0
    f.passedFor=f.gap < -duelPassGap?Math.min(duelHoldSeconds,f.passedFor+dt):0
    // Prevent deliberate parking from turning both heats into a waiting game.
    // The leader must advance five new metres within a contact window.
    if(lead.progress>=this.stallMark+5){this.stallMark=lead.progress;f.stallFor=0}
    else f.stallFor=Math.abs(f.gap)<=35?Math.min(duelStallSeconds,f.stallFor+dt):0
    const travelled=Math.max(0,Math.min(this.length,lead.progress)-this.furthest)
    this.furthest=Math.max(this.furthest,Math.min(this.length,lead.progress))
    this.setPoints(this.chaser,this.points(this.chaser)+travelled*clamp(1-Math.max(0,f.gap)/duelLostGap))
    // An overtake held for four seconds (or crossing first) credits the
    // uncompleted distance in full, independent of previous contact score.
    const reason=f.passedFor>=duelHoldSeconds-1e-9||(chase.done&&(!lead.done||chase.finishFraction<lead.finishFraction))?2:f.lostFor>=duelHoldSeconds-1e-9?3:lead.done?1:f.stallFor>=duelStallSeconds-1e-9?6:
      f.legTime>=Math.max(210,this.length/15)?4:0
    if(!reason)return
    if(reason===2||reason===6)this.setPoints(this.chaser,this.maxScore)
    this.setReason(this.chaser,reason)
    if(this.phase===1){
      f.phase=2; f.leader=1-this.firstLeader; f.gap=duelLeadStart; f.lostFor=f.passedFor=f.stallFor=f.legTime=0
      this.furthest=this.stallMark=duelLeadStart; this.startTime=now
      return 'swap'
    }
    // The visible integer score is the ranking key; exact ties are a draw.
    const a=Math.round(f.score0),b=Math.round(f.score1)
    f.winner=a===b?-1:a>b?0:1
    return 'finish'
  }
}
