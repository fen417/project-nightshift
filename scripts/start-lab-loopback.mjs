// Run in the browser before any application scripts. QA must never contact a
// public PeerServer or an external game endpoint, including on test failures.
export function loopbackSocketsOnly() {
  const Native = window.WebSocket
  window.WebSocket = class extends Native {
    constructor(url, ...args) {
      const target = new URL(String(url), location.href)
      if (target.hostname !== '127.0.0.1') throw Error('External WebSocket blocked in local start QA')
      super(url, ...args)
    }
  }
}

// Match only blocked requests: routing every local JS/GLB fetch through
// Playwright artificially lengthens a four-seat cold start on a shared CPU.
export async function restrictLabRequests(page) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1(?::|\/))/i, (r) => r.abort())
  await page.route(/\.(?:mp3|ogg|opus|wav)(?:\?|$)/i, (r) => {
    // A Vite asset import is a tiny JavaScript URL module, not playback.
    // Blocking that module stops the application before the menu can mount.
    const req=r.request(), imported=req.resourceType()==='script'&&new URL(req.url()).searchParams.has('import')
    return imported?r.continue():r.abort()
  })
}
