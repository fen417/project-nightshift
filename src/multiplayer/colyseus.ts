import { LatestSend } from '../../shared/freshWire'
import { splitDrive } from '../../shared/inputsWire'
import { networkVersion, readyIntent, type ReadyIntent, type Command } from '../../shared/network'
import { Client } from '@colyseus/sdk'
import { dedicatedEndpoint } from './endpoints'
import type { Lobby, Snapshot, Result } from '../../shared/network'
import type { Open } from './transport'

export const open: Open = async ({ server, code, model, build, garage, plate, name, event }, receiver) => {
  const client = new Client(dedicatedEndpoint(server))
  const room = code
    ? await client.joinById(code, { model, build, garage, plate, name, physicsVersion: networkVersion })
    : await client.create('street', { model, build, garage, plate, name, event, physicsVersion: networkVersion })
  // Lobby departures free a seat immediately. Once the race starts the
  // server reserves it for eight seconds. Never queue old steering inputs.
  Object.assign(room.reconnection, {
    enabled: false,
    minUptime: 0,
    maxRetries: 9,
    maxDelay: 1000,
    maxEnqueuedMessages: 0,
  })
  const sock = () => (room.connection.transport as { ws?: { bufferedAmount?: number } }).ws
  const queue = new LatestSend<Command>(
    () => sock()?.bufferedAmount ?? 0,
    (d) => {
      if (room.connection.isOpen && !room.reconnection.isReconnecting) room.send('drive', d)
    },
  )
  let wasNeutral = true
  room.onDrop(() => {
    queue.clear()
    wasNeutral = true
    if (room.reconnection.enabled) receiver.recovering()
  })
  const deliver = (notice: Parameters<typeof receiver.receive>[2]) =>
    receiver.receive(room.roomId, room.sessionId, notice)
  let readyCommand: ReadyIntent | undefined
  let race: number | undefined
  let podium = false
  room.onMessage('grid', (body: Lobby) => {
    if (podium) { podium=false; room.reconnection.enabled=false; queue.clear(); wasNeutral=true }
    readyCommand = readyIntent(body, room.sessionId)
    deliver({ type: 'grid', body })
  })
  room.onMessage('start', (body: Lobby) => {
    room.reconnection.enabled = true
    race = body.race
    queue.clear(); wasNeutral=true
    readyCommand = undefined
    deliver({ type: 'start', body })
  })
  room.onMessage('frame', (body: Snapshot) => deliver({ type: 'frame', body }))
  room.onMessage('cancel', (body: 'load-timeout' | 'not-enough-drivers') => deliver({ type: 'cancel', body }))
  room.onMessage('end', (body: {race:number;rows:Result[]}) => {
    if (body?.race !== race) return
    podium=true; queue.clear()
    deliver({ type: 'end', body:body.rows, race:body.race })
  })
  room.onLeave(() => {
    queue.clear()
    receiver.disconnected()
  })
  room.send('list')
  return {
    diagnostics: () => ({ lane: 'websocket', queueBytes: sock()?.bufferedAmount }),
    ready: () => { if (readyCommand) room.send('ready', readyCommand) },
    nextRace: () => { if (podium && race !== undefined) room.send('next-race',race) },
    changeModel: (model) => room.send('model', model),
      setEditing: (enabled) => room.send('editing', enabled),
    setBots: (count) => room.send('bots', count),
    setStockOnly: (enabled) => room.send('stock-only', enabled),
    setDry: (enabled) => room.send('dry', enabled),
    setPolice: (enabled) => room.send('police', enabled),
    setCommonCar: (enabled) => room.send('common-car', enabled),
    setEvent: (event) => room.send('event', event),
    setLaps: (laps) => room.send('laps', laps),
    loaded: () => {
      if (room.connection.isOpen && !room.reconnection.isReconnecting) room.send('loaded',race)
    },

    drive: (d) => {
      if (!room.connection.isOpen || room.reconnection.isReconnecting || podium || race === undefined ||
          (d.race !== undefined && d.race !== race)) return
      splitDrive(
        {...d,race},
        (axes) => {
          const neutral = !axes.gas && !axes.brake && !axes.steer && !axes.hand && !axes.nitro
          if (neutral && !wasNeutral) {
            queue.clear()
            room.send('drive', axes)
          } else queue.offer(axes)
          wasNeutral = neutral
        },
        (p) => room.send('pulse', p),
      )
    },
    close: () => {
      queue.clear()
      void room.leave()
    },
  }
}
