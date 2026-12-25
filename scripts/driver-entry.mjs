// First access names a guest before any menu. Existing saves skip this step.
export async function confirmPilotName(page, name = 'Пилот QA') {
  await page.locator('#driver-name, .profile-trigger, #code').first().waitFor()
  const field = page.locator('#driver-name')
  if (await field.count()) {
    await field.fill(name)
    await page.locator('#driver-name-confirm').click()
  }
}

// QA for existing game flows can encounter either a clean slot or a legacy
// one. Use the visible standard starter instead of writing a fabricated save.
export async function confirmFirstCareer(page) {
  const start = page.locator('[data-act="setup.confirm"]')
  if (await start.count()) await start.click()
}

// Don't assume that a new profile's active car is catalog index zero.
export async function browseModel(page, id) {
  const pos = page.locator('.switch span')
  const [index, count] = (await pos.innerText()).split('/').map((s) => Number(s.trim()))
  const forward = (id - (index - 1) + count) % count
  const steps = forward <= count / 2 ? forward : forward - count
  for (let i = 0; i < Math.abs(steps); i++)
    await page.locator('[data-act="browse.' + Math.sign(steps) + '"]').click()
}
