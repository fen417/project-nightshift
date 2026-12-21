import { Client } from '@colyseus/sdk'
import type { Lobby, Snapshot, Result } from '../../shared/network'
import type { Open } from './transport'

export const open: Open = async ({ server, code, model, event }, receiver) => {
  const url = new URL(server)
  if (!['ws:', 'wss:'].includes(url.protocol) || url.username || url.password) throw Error('Invalid address')
  const client = new Client(server)
  const room = code ? await client.joinById(code, { model }) : await client.create('street', { model, event })
  const deliver = (notice: Parameters<typeof receiver.receive>[2]) =>
    receiver.receive(room.roomId, room.sessionId, notice)
  room.onMessage('grid', (body: Lobby) => deliver({ type: 'grid', body }))
  room.onMessage('start', (body: Lobby) => deliver({ type: 'start', body }))
  room.onMessage('frame', (body: Snapshot) => deliver({ type: 'frame', body }))
  room.onMessage('end', (body: Result[]) => deliver({ type: 'end', body }))
  room.onLeave(() => receiver.disconnected())
  room.send('list')
  return {
    ready: () => room.send('ready'),
    drive: (d) => room.send('drive', d),
    close: () => {
      void room.leave()
    },
  }
}
