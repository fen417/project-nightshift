import assert from 'node:assert/strict'
import test from 'node:test'
import { stock } from '../shared/catalog'
import type { Outcome } from '../shared/police/pursuit'
import { Career } from '../src/career'
import { fresh, decodeProfile, exportSave, parseSave } from '../src/profiles/codec'
import { recordPursuit, policeRecord } from '../src/policeCareer'
import { awardPoliceMilestones, policeMilestones, readPoliceMilestones, claimedPoliceMilestones } from '../src/policeMilestones'
import { policeDossier, policeCompact, policeHUDLabel, wantedTier } from '../src/ui/policeDossier'
import { fameDossier } from '../src/ui/fameDossier'
import { Garage } from '../src/ui/garage'

const outcome = (level: number, disabled = 1, seconds = 60, busted = false): Outcome =>
  ({ level, disabled, seconds, busted, credits: busted ? -200 : 200 })
const settle = (p: ReturnType<typeof fresh>, car: number, o: Outcome) => {
  assert.ok(recordPursuit(p, car, o))
  return awardPoliceMilestones(p, car, o)
}
test('milestone rewards follow completed outcomes, not heat encountered during a bust or repeated payment', () => {
  const p = fresh()
  p.cars.push(stock(3))
  const s = outcome(2)
  assert.equal(settle(p, 0, s).credits, 350)
  assert.equal(awardPoliceMilestones(p, 0, s).credits, 0)
  assert.equal(settle(p, 0, outcome(4,0,60,true)).credits, 0)
  assert.equal(policeRecord(p,0).highest,4)
  assert.equal(policeRecord(p,0).streak,0)
  assert.equal(settle(p, 0, outcome(1,0,30)).credits, 0, 'surviving tier 1 does not prove a previous tier 4 escape')
  assert.equal(settle(p, 0, outcome(4,3,120)).credits, 650)
  const last = outcome(3,3,150)
  assert.equal(settle(p, 0, last).credits, 1500)
  assert.equal(policeRecord(p,0).bounty,5130)
  assert.equal(policeRecord(p,0).streak,3)
  assert.equal(claimedPoliceMilestones(p).size, 4)
  assert.equal(p.credits,9000)
  assert.equal(p.rep,150)
  for (let i=0; i<4; i++) assert.equal(settle(p,3,outcome(5,5,150)).credits,0)
  assert.equal(policeRecord(p,3).milestones.length,0)
  assert.equal(p.credits,9000)
  assert.equal(p.rep,150)
  assert.deepEqual(p.wins,[])
  assert.deepEqual(p.crowns,[])
  assert.equal(p.fame,undefined)
  const c=new Career(p)
  assert.equal(c.territory,0)
  assert.equal(c.challengeOpen(0),false)
  assert.equal(c.open(11),false)
  assert.equal(awardPoliceMilestones(p,9,outcome(5)).credits,0)
  assert.equal(awardPoliceMilestones(p,0,{ ...outcome(5), credits: -2 }).credits,0)
})
test('profile round trip, partial ledgers and unknown stamp values cannot cause duplicate payouts', () => {
  const p = fresh()
  p.cars.push(stock(3))
  settle(p,0,outcome(4))
  const initialCredits = p.credits
  const reloaded = parseSave(exportSave(p))!
  assert.deepEqual(reloaded.police,p.police)
  assert.deepEqual(reloaded.policeMilestones,p.policeMilestones)
  delete reloaded.policeMilestones
  const clean = decodeProfile({ ...reloaded, policeMilestones: ['unknown', {}, 'heat2','heat2',undefined] })!
  assert.deepEqual(new Set(clean.policeMilestones), new Set(['heat2','heat4']))
  assert.deepEqual(readPoliceMilestones(['heat2','heat2',null,'bad']), ['heat2'])
  assert.equal(settle(clean,3,outcome(4)).credits,0)
  assert.equal(clean.credits,initialCredits)
  const cap = fresh()
  cap.credits=1e9-5
  cap.rep=1e8-1
  assert.deepEqual(settle(cap,0,outcome(2)),{credits:5,rep:1,calls:['Мика · Частота под угрозой']})
  assert.equal(cap.credits,1e9)
  assert.equal(cap.rep,1e8)
  assert.equal(policeMilestones.reduce((s,m)=>s+m.credits,0),2500)
  assert.equal(policeMilestones.reduce((s,m)=>s+m.rep,0),150)
})

test('actual dossier and garage templates keep per-vehicle exposure and global claim distinct', () => {
  const p = fresh()
  p.cars.push(stock(3))
  settle(p,0,outcome(4,3,120))
  const active=policeRecord(p,0)
  active.heat=365
  const main=fameDossier(p,0,0)
  const other=fameDossier(p,3,0)
  assert.match(main,/Список известности/)
  assert.match(main,/Личный розыск/)
  assert.match(main,/Розыск машины 4 из 5/)
  assert.match(main,/Получено на этой машине/)
  assert.match(main,/очки, не деньги/)
  assert.match(other,/Розыск машины 0 из 5/)
  assert.match(other,/Получено на профиле/)
  assert.doesNotMatch(other,/Получено на этой машине/)
  assert.match(policeDossier(p,0),/value="1" max="3"/)
  assert.match(policeCompact(p,0,true),/В гараже есть машина с меньшим розыском/)
  assert.match(new Garage(new Career(p)).panel(),/Розыск машины 4 из 5/)
  assert.equal(wantedTier(0),0)
  assert.equal(wantedTier(0.05),1)
  assert.equal(wantedTier(499),5)
  assert.match(policeHUDLabel(active),/Розыск авто 4\/5/)
  assert.equal(p.car,0,'dossier browsing does not equip another car')
})

test('garage does not offer switching to evade an unresolved chase', () => {
  const p=fresh()
  p.cars.push(stock(3))
  p.wanted=210
  p.wantedCar=0
  const g=new Garage(new Career(p))
  g.draft=stock(3)
  assert.match(g.panel(), /data-act="buy" disabled/)
  assert.match(g.panel(), /Сначала завершите активную погоню на Sora R/)
  p.wanted=0
  delete p.wantedCar
  p.rep=10000
  assert.doesNotMatch(g.panel(), /data-act="buy" disabled/)
})
