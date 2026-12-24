import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Career } from '../src/career'
import { Garage } from '../src/ui/garage'
import { neonPresets, options, prices } from '../shared/customization'
import { coatings, marks, MAX_VINYL_LAYERS } from '../shared/garageStudio'

test('categorized exterior direct choices preview, compare and install without changing saved build early', () => {
  const c = new Career(), g = new Garage(c)
  const cash = c.p.credits
  assert.equal(g.act('tab','style'),true)
  assert.equal(g.act('stylegroup','lights'),true)
  assert.equal((g.panel().match(/data-act="pick.neon:/g) ?? []).length,neonPresets.length)
  assert.equal(g.act('pick','neon:9999'),false)
  assert.equal(g.act('pick','unknown:1'),false)
  const neon = neonPresets.length - 1
  assert.equal(g.act('pick','neon:' + neon),true)
  assert.equal(c.build.neon,0)
  assert.equal(g.preview.neon,neon)
  assert.equal(g.price,prices.neon)
  assert.equal(g.act('compare',''),true)
  assert.equal(g.preview.neon,0)
  assert.equal(g.act('apply',''),false)
  assert.equal(g.act('compare',''),true)
  assert.equal(g.act('stylegroup','graphics'),true)
  assert.equal(g.act('stylesection','sticker'),true)
  assert.equal((g.panel().match(/data-act="pick.sticker:/g) ?? []).length,options.sticker.length-1)
  assert.equal(g.act('pick','sticker:' + (options.sticker.length-2)),true)
  assert.equal(g.act('apply',''),true)
  assert.equal(c.build.neon,neon)
  assert.equal(c.build.sticker,options.sticker.length-2)
  assert.equal(c.p.credits,cash - prices.neon-prices.sticker)
  assert.equal(g.changed,false)
})

test('layer motif and coating grids directly select all six editable layers; revert stays free', () => {
  const c = new Career(), g = new Garage(c)
  const cash = c.p.credits
  g.act('tab','style')
  g.act('stylegroup','graphics')
  g.act('stylesection','layers')
  for (let i=0;i<MAX_VINYL_LAYERS;i++) {
    assert.ok(g.act('addlayer',''))
    assert.ok(g.act('layermotif',String(marks.length-1-i)))
    assert.ok(g.act('layercolor',String(coatings.length-1-i)))
  }
  assert.equal(g.act('addlayer',''),false)
  assert.equal(g.act('layermotif','9999'),false)
  assert.equal(g.act('layercolor','9999'),false)
  assert.equal(g.draft.layers?.length,MAX_VINYL_LAYERS)
  assert.equal((g.panel().match(/data-act="layermotif\./g) ?? []).length,marks.length)
  assert.ok(g.panel().includes('vinyl-sample'))
  assert.equal(g.price,180*MAX_VINYL_LAYERS)
  assert.equal(g.act('revert',''),true)
  assert.deepEqual(g.draft,c.build)
  assert.equal(c.p.credits,cash)
  assert.equal(g.act('tab','parts'),true)
  assert.equal(g.act('partgroup','drive'),true)
  assert.ok(g.panel().includes('data-act="up.0"'))
  assert.equal(g.act('partgroup','chassis'),true)
  assert.ok(g.panel().includes('data-act="upgrade.brakes"'))
  assert.equal(g.act('partgroup','nonexistent'),false)
})
