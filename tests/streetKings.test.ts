import { messages } from '../src/world/sms'
import test from 'node:test'
import assert from 'node:assert/strict'
import { hasCrewReward, districtQualification, qualifiesForDuel } from '../src/careerKings'
import { kings, crownEvents, signatureCar, MountainMatch } from '../shared/streetKings'
import { registerDriver } from '../src/profiles/start'
import { events, finale, districts, rivalCount, Run } from '../shared/race'
import { decodeProfile, exportSave, parseSave } from '../src/profiles/codec'
import { Career } from '../src/career'
import { crowned, qualifiedIds, normalIds } from './crownFixture'
import { styles } from '../shared/challenges'
test('district heats do not mutate the online event list; each distinct boss kit is an actual build', () => {
  assert.equal(events.filter(e => !e.lumen).length, 32)
  assert.ok(events.every((e) => !e.crown))
  assert.equal(crownEvents.length, 4)
  assert.ok(crownEvents.every((e, i) => e.crown && e.kind === 'duel' && e.area === i && !events.includes(e)))
  assert.equal(crownEvents[3].length, events[finale].length)
  assert.equal(crownEvents[3].laps, 2)
  assert.equal(new Set(kings.map((_, i) => signatureCar(i).plate)).size, 4)
  assert.equal(new Set(kings.map((_, i) => signatureCar(i).id)).size, 4)
  for (const [i, k] of kings.entries()) {
    const b = signatureCar(i)
    assert.equal(b.id, districts[i].car)
    assert.equal(b.paint, k.color)
    assert.ok(b.vinyl)
    assert.ok(styles[i].style)
  }
})
test('new career: six distinct victories with two actual grids only qualify; no reward for loss, replay or invalid event', () => {
  let c = new Career(registerDriver('Короли', 0, 9)!)
  for (const area of [0,1,2,3]) {
    const ids = qualifiedIds(area)
    assert.throws(() => crowned(c, area))
    c.p.wins.push(...ids.slice(0,5))
    assert.ok(!c.challengeOpen(area))
    c.p.wins.push(ids[5])
    assert.ok(c.challengeOpen(area))
    assert.ok(!c.controls(area))
    const before = c.p.credits
    assert.equal(crowned(c, area, false).captured, false)
    const prize = crowned(c, area)
    assert.ok(prize.captured && prize.win)
    const again = crowned(c, area)
    if (area < 3) assert.equal(again.credits, 0)
    assert.ok(!again.captured && !again.first)
    assert.ok(c.p.credits >= before + prize.credits)
    assert.equal(c.p.crowns.length, area + 1)
    assert.ok(hasCrewReward(c.p, kings[area].id))
    const fake = new Run({ ...crownEvents[area] })
    fake.done = true
    fake.time = 60
    assert.throws(() => c.complete(fake))
    c = new Career(parseSave(exportSave(c.p))!)
    assert.equal(c.p.crowns.length, area + 1)
  }
})
test('0.23 imported: only actually captured districts inherited, money/records/partial wins unchanged', () => {
  const raw = {
    ...registerDriver('Старый', 1, 7)!,
    wins: [0, 1, 3],
    records: { 0: 52, 1: 51, 3: 65 },
    credits: 300,
    crowns: undefined,
  }
  let c = new Career(decodeProfile(raw)!)
  assert.deepEqual(c.p.records, raw.records)
  assert.ok(c.controls(0))
  assert.ok(!c.controls(1))
  assert.equal(c.p.credits, 300)
  assert.ok(hasCrewReward(c.p, 'crew-mika'))
  assert.ok(!hasCrewReward(c.p, 'crew-yan'))
  c.p.wins.push(4)
  c = new Career(parseSave(exportSave(c.p))!)
  assert.ok(!c.needsRival(1))
  assert.equal(c.p.crowns.length, 1)
  assert.ok(!c.open(6))
  assert.ok(!hasCrewReward(c.p, 'not-a-reward'))
})
test('mountain scoring is distance based: no idle/reverse farming, sustained breaks only', () => {
  const m = new MountainMatch()
  m.update(25, 13, 1000, 0.01, false)
  const score = m.earned
  for (let n = 0; n < 100; n++) m.update(25, 13, 1000, 0.01, false)
  m.update(18, 10, 1000, 0.01, false)
  m.update(25, 13, 1000, 0.01, false)
  assert.equal(m.earned, score)
  assert.equal(m.update(200, 10, 1000, 2, false), undefined)
  m.update(200, 190, 1000, 0.01, false)
  assert.equal(m.update(200, 10, 1000, 3.99, false), undefined)
  assert.equal(m.update(200, 10, 1000, 0.02, false), 'lost')
  m.swap(30)
  assert.equal(m.phase, 2)
  assert.ok(m.bank > 0)
  assert.equal(m.earned, 0)
})

test('5→6 threshold, repeated ID, loss, empty grid and the port finale cannot stand in for an ordinary win', () => {
  const c = new Career()
  for(const [i,ids] of districts.map((_,i)=>normalIds(i)).entries()){
    assert.equal(ids.length,i===3 ? 7 : 8)
    assert.ok(ids.filter(id=>rivalCount(events[id])>0).length>=2)
    assert.equal(new Set(ids).size,ids.length)
    assert.ok(!ids.includes(finale))
  }
  c.p.wins.push(0,1,2,12,16)
  const wrong = new Run(events[17])
  wrong.time=45; wrong.done=true
  assert.throws(()=>c.complete(wrong),/Missing career opponents/)
  assert.equal(c.p.wins.length,5)
  wrong.careerRivals=3; wrong.position=2
  assert.ok(!c.complete(wrong).win)
  const again = new Run(events[0]); again.careerRivals=3; again.done=true; again.time=43
  assert.ok(!c.complete(again).first)
  assert.deepEqual(c.qualifying(0),{wins:5,rivals:3,ready:false})
  const sixth = new Run(events[18]); sixth.done=true; sixth.time=70
  assert.ok(c.complete(sixth).win && c.needsRival(0))
  assert.equal(c.qualifying(0).wins,6)
  assert.ok(!c.controls(0) && !c.areaOpen(1))
  assert.deepEqual(districtQualification([9,10,15,25,26,26,finale],3),{wins:5,rivals:3,ready:false})
  assert.equal(qualifiesForDuel(6,0),false)
})
test('6 different North Line victories with just one real opponent event: route to an unplayed grid, not to the boss', () => {
  const c = new Career(decodeProfile({...new Career().p, wins:[0,1,3,5,13,19,29,4],crowns:[{area:0,after:2,best:48}],credits:1234,records:{0:58,1:60}})!)
  assert.ok(c.controls(0) && !c.controls(1))
  assert.match(messages(c).at(-1)!.text,/Победы 6\/6 · с соперниками 1\/2/)
  assert.deepEqual(c.qualifying(1),{wins:6,rivals:1,ready:false})
  assert.ok(!c.streetChallenge(kings[1].anchor) && !c.challengeOpen(1))
  assert.throws(()=>crowned(c,1))
  const id=c.next
  assert.equal(events[id].area,1)
  assert.ok(rivalCount(events[id])>0 && !c.p.wins.includes(id))
  const seventh=new Run(events[id]);seventh.careerRivals=3;seventh.done=true;seventh.time=81
  seventh.splits=seventh.gates.map((_,i)=>(i+1)*81/seventh.gates.length)
  c.complete(seventh)
  assert.ok(c.needsRival(1) && !c.controls(1))
  assert.equal(c.next,kings[1].anchor)
  assert.match(messages(c).at(-1)!.text,/победи лидера/)
  assert.deepEqual(parseSave(exportSave(c.p))!,c.p)
})
