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
  await page.locator('[data-act="tab.shop"]').click()
  await page.locator('[data-act="model.' + id + '"]').click()
}
