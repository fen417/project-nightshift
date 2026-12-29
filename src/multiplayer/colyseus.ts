import { LatestSend } from '../../shared/freshWire'
import { mergeDirectSamples, splitDrive } from '../../shared/inputsWire'
import { unpackFrame } from '../../shared/raceWire'
import { networkVersion, readyIntent, type ReadyIntent, type Command } from '../../shared/network'
import { Client, ErrorCode, MatchMakeError } from '@colyseus/sdk'
import { dedicatedEndpoint, endpoints } from './endpoints'
import { validListing, type Report } from './listing'
import { serverPattern } from './roomCode'
import type { Lobby, Snapshot, Result } from '../../shared/network'
import type { Open } from './transport'

// Browse without reserving a seat or opening a PeerJS connection.
export function findRooms(report: Report) {
  const url = new URL(dedicatedEndpoint(endpoints.server))
  url.protocol = url.protocol === 'wss:' ? 'https:' : 'http:'
  url.pathname = url.pathname.replace(/\/$/, '') + '/rooms'
  let stopped = false
  let pending: AbortController
  let timer: ReturnType<typeof setTimeout>
  async function refresh() {
    pending = new AbortController()
    const timeout = setTimeout(() => pending.abort(), 6500)
    try {
      const response = await fetch(url, {
        signal: pending.signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
      })
      if (!response.ok) throw Error()
      const rows: unknown = await response.json()
      if (!Array.isArray(rows) || !rows.every(r => validListing(r, serverPattern))) throw Error()
      if (!stopped) report(rows, rows.length ? 'online' : 'empty')
    } catch {
      if (!stopped) report([], 'retry')
    } finally {
      clearTimeout(timeout)
      if (!stopped) timer = setTimeout(refresh, 4500)
    }
  }
  void refresh()
  return () => {
    stopped = true
    pending.abort()
    clearTimeout(timer)
  }
}

export const open: Open = async ({ server, code, model, build, garage, plate, name, event, listed, signal }, receiver) => {
  if (code && !serverPattern.test(code)) throw Error('Проверь код комнаты WSS.')
  const client = new Client(dedicatedEndpoint(server), {
    fetchFn: (url, init) => fetch(url, { ...init, credentials: 'omit', referrerPolicy: 'no-referrer', signal }),
  })
  const driver = { model, build, garage, plate, name, physicsVersion: networkVersion, compact: true }
  const reservation = code ? client.joinById(code, driver) : client.create('street', { ...driver, event, listed })
  const room = await reservation.catch(error => {
    if (error instanceof MatchMakeError && error.code === 503)
      throw Error('Сервер WSS занят. Попробуй позже или создай комнату WebRTC.')
    if (error instanceof MatchMakeError && error.code === ErrorCode.MATCHMAKE_INVALID_ROOM_ID)
      throw Error('Комната не найдена или уже закрыта. Проверь код или обнови список.')
    if (error instanceof Error && error.message.includes('Разные версии физики')) throw error
    throw Error('Не удалось подключиться к серверу WSS. Попробуй ещё раз или выбери WebRTC.')
  })
  if (signal?.aborted || !serverPattern.test(room.roomId)) {
    void room.leave()
    throw Error('Не удалось войти в комнату WSS.')
  }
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
  let written: Command | undefined
  // WebSocket is ordered. Only trim history after coalescing, against the
  // last command actually written, so a tap in a replaced packet survives.
  const write = (d: Command) => {
    if (!room.connection.isOpen || room.reconnection.isReconnecting) return
    if (d.samples) {
      const tail: number[] = []
      mergeDirectSamples(tail, d, written?.leg === d.leg ? written : undefined)
      const { samples, ...axes } = d
      room.send('drive', tail.length ? { ...axes, samples: tail } : axes)
    } else room.send('drive', d)
    written = d
  }
  const queue = new LatestSend<Command>(() => sock()?.bufferedAmount ?? 0, write)
  let wasNeutral = true
  room.onDrop(() => {
    queue.clear()
    written = undefined
    wasNeutral = true
    if (room.reconnection.enabled) receiver.recovering()
  })
  const deliver = (notice: Parameters<typeof receiver.receive>[2]) =>
    receiver.receive(room.roomId, room.sessionId, notice)
  let readyCommand: ReadyIntent | undefined
  let race: number | undefined
  let roster: string[] = []
  let podium = false
  room.onMessage('grid', (body: Lobby) => {
    if (podium) { podium=false; room.reconnection.enabled=false; queue.clear(); wasNeutral=true }
    readyCommand = readyIntent(body, room.sessionId)
    deliver({ type: 'grid', body })
  })
  room.onMessage('start', (body: Lobby) => {
    room.reconnection.enabled = true
    race = body.race
    roster = body.racers.map((r) => r.id)
    written = undefined
    queue.clear(); wasNeutral=true
    readyCommand = undefined
    deliver({ type: 'start', body })
  })
  room.onMessage('frame', (data: Snapshot | ArrayBuffer | ArrayBufferView) => {
    // SDK byte messages are subarrays of a larger Colyseus envelope.
    const payload = ArrayBuffer.isView(data)
      ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength).slice().buffer
      : data
    const body = payload instanceof ArrayBuffer ? unpackFrame(payload, roster) : payload
    if (body) deliver({ type: 'frame', body })
  })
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
            write(axes)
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
