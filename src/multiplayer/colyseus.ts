import { Client } from '@colyseus/sdk'
import type { Lobby, Snapshot, Result } from '../../shared/network'
import type { Open } from './transport'

export const open: Open = async ({ server, code, model, plate, event }, receiver) => {
  const url = new URL(server)
  if (!['ws:', 'wss:'].includes(url.protocol) || url.username || url.password) throw Error('Invalid address')
  const client = new Client(server)
  const room = code
    ? await client.joinById(code, { model, plate })
    : await client.create('street', { model, plate, event })
  // Lobby departures free a seat immediately. Once the race starts the
  // server reserves it for eight seconds. Never queue old steering inputs.
  Object.assign(room.reconnection, {
    enabled: false,
    minUptime: 0,
    maxRetries: 9,
    maxDelay: 1000,
    maxEnqueuedMessages: 0,
  })
  room.onDrop(() => {
    if (room.reconnection.enabled) receiver.recovering()
  })
  const deliver = (notice: Parameters<typeof receiver.receive>[2]) =>
    receiver.receive(room.roomId, room.sessionId, notice)
  room.onMessage('grid', (body: Lobby) => deliver({ type: 'grid', body }))
  room.onMessage('start', (body: Lobby) => {
    room.reconnection.enabled = true
    deliver({ type: 'start', body })
  })
  room.onMessage('frame', (body: Snapshot) => deliver({ type: 'frame', body }))
  room.onMessage('cancel', (body: 'load-timeout' | 'not-enough-drivers') => deliver({ type: 'cancel', body }))
  room.onMessage('end', (body: Result[]) => deliver({ type: 'end', body }))
  room.onLeave(() => receiver.disconnected())
  room.send('list')
  return {
    ready: () => room.send('ready'),
    changeModel: (model) => room.send('model', model),
    setBots: (count) => room.send('bots', count),
    setEvent: (event) => room.send('event', event),
    loaded: () => {
      if (room.connection.isOpen && !room.reconnection.isReconnecting) room.send('loaded')
    },

    drive: (d) => {
      if (room.connection.isOpen && !room.reconnection.isReconnecting) room.send('drive', d)
    },
    close: () => {
      void room.leave()
    },
  }
}
