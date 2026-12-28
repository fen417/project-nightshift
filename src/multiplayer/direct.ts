import { endpoints, peerUnavailable, rtcAvailable } from './endpoints'
import { shareSnapshotEncoding } from '../../shared/snapshotEncoder'
import { packFrame } from '../../shared/raceWire'
import { RacePipe } from './racePipe'
import { LobbyParts } from './lobbyParts'
import { validLobby } from './validation'
import type { Lobby } from '../../shared/network'
import { maxRaceEntrants, raceCapacity, networkVersion, compatiblePhysics, rematchSeconds, readyIntent, type ReadyIntent } from '../../shared/network'
import * as peerjs from 'peerjs'
import type { DataConnection } from 'peerjs'
import { advertise, browse, options, listing } from './directory'
import { roomCode } from './roomCode'
import { RaceHost, type Notice } from '../../shared/host'
import { models, type Build } from '../../shared/catalog'
import { buildObject, raceGarage, validRaceBuild } from '../../shared/buildCodec'
import type { Open, Receiver, Request, Transport } from './transport'

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function ticket() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (v) => alphabet[v % alphabet.length]).join('')
}
const label = 'nightshift-2'
const channel = (code: string) => label + '-' + code
export const findRooms = (report: Parameters<typeof browse>[1]) => browse(ticket, report)

export const open: Open = (request, receiver) => {
  if (!endpoints.peerEnabled) return Promise.reject(Error(peerUnavailable))
  if (!rtcAvailable()) return Promise.reject(Error('WebRTC недоступен в этом браузере. Одиночная игра доступна.'))
  return openDirect(request, receiver)
}

// The signaling constructor is the only seam in the in-process transport test;
// production always uses PeerJS and its normal WebRTC data channel.
export function openDirect(
  { model, build, garage, plate, name, code, event, publish, signal }: Request,
  receiver: Receiver,
  makePeer = (id: string) => new peerjs.Peer(id, options),
): Promise<Transport> {
  return new Promise<Transport>((resolve, reject) => {
    if (signal?.aborted) return reject(Error('Подключение отменено'))
    const owner = !code
    const room = owner ? ticket() : roomCode(code)
    if (!room) return reject(Error('Нужны 8 символов из приглашения'))
    const self = owner ? channel(room) : 'driver-' + ticket()
    const peer = makePeer(self)
    const guests = new Map<string, DataConnection>()
    // Unadmitted peers have no seat and never receive lobby/player data.
    const pending = new Map<string, { conn: DataConnection; timer: ReturnType<typeof setTimeout> }>()
    const forget = (conn: DataConnection) => {
      const seat = pending.get(conn.peer)
      if (seat?.conn !== conn) return
      clearTimeout(seat.timer)
      pending.delete(conn.peer)
    }
    const encodeFrame = shareSnapshotEncoding(packFrame)
    const pipes = new Map<string, RacePipe>()
    let uplink: RacePipe | undefined, hostStepMs: number | undefined
    let up: DataConnection | undefined
    const lobbyParts = new LobbyParts(() => fail('Не удалось получить состав лобби.'))
    let readyCommand: ReadyIntent | undefined
    let race: number | undefined
    let rematch: ReturnType<typeof setTimeout> | undefined
    let entry: ReturnType<typeof advertise> | undefined
    let clock: ReturnType<typeof setInterval> | undefined,
      active = false,
      closing = false
    const timeout = setTimeout(
      () => fail('Нет ответа. Проверьте подключение к сети и код комнаты.'),
      16000,
    )
    const abort = () => fail('Подключение отменено')
    const close = () => {
      if (closing) return
      closing = true
      signal?.removeEventListener('abort', abort)
      clearTimeout(timeout)
      clearInterval(clock)
      clearTimeout(rematch)
      lobbyParts.close()
      const finished = authority?.ended === true
      for (const q of pending.values()) { clearTimeout(q.timer); q.conn.close() }
      pending.clear()
      for (const pipe of pipes.values()) pipe.close()
      uplink?.close()
      entry?.close()
      authority?.dispose()
      // Allow the ordered data channel to flush the final standings before destroying the host.
      if (finished) setTimeout(() => peer.destroy(), 900)
      else peer.destroy()
    }
    function fail(why: string) {
      if (closing) return
      close()
      if (!active) reject(Error(why))
      else receiver.disconnected(why)
    }
    signal?.addEventListener('abort', abort, { once: true })
    const transport: Transport = {
      diagnostics: () => {
        const all = owner ? [...pipes.values()] : uplink ? [uplink] : []
        return {
          queueBytes: all.reduce((n, p) => n + p.bytes, 0),
          hostStepMs,
          lane: all.length ? (all.every((p) => p.fast) ? 'rtc-fresh' : 'rtc-ordered') : undefined,
        }
      },
      ready: () => {
        if (!readyCommand) return
        if (authority) authority.setReady(self, readyCommand)
        else if (up?.open) void up.send({ type: 'ready', body: readyCommand })
      },
      nextRace: () => { if (authority && race !== undefined) authority.nextRace(self,race) },
      changeModel: (model) => {
        if (authority) authority.changeModel(self, model)
        else if (up?.open) void up.send({ type: 'model', body: model })
      },
      setEditing: (enabled) => {
        if (authority) authority.setEditing(self, enabled)
        else if (up?.open) void up.send({ type: 'editing', body: enabled })
      },
      setBots: (count) => {
        if (authority) authority.setBots(self, count)
      },
      setCommonCar: (enabled) => {
        if (authority) authority.setCommonCar(self, enabled)
      },
      setStockOnly: (enabled) => {
        if (authority) authority.setStockOnly(self, enabled)
      },
      setDry: (enabled) => {
        if (authority) authority.setDry(self, enabled)
      },
      setPolice: (enabled) => {
        if (authority) authority.setPolice(self, enabled)
      },
      setLaps: (laps) => {
        if (authority) authority.setLaps(self, laps)
      },
      setEvent: (event) => {
        if (authority) authority.setEvent(self, event)
      },
      loaded: () => {
        if (authority && race !== undefined) authority.loaded(self,race)
        else if (up?.open && race !== undefined) void up.send({ type: 'loaded', body:race })
      },
      drive: (body) => {
        if (race === undefined || (body.race !== undefined && body.race !== race)) return
        const data = {...body,race}
        if (authority) authority.drive(self, data)
        else uplink?.drive(data)
      },
      close,
    }
    function accept() {
      clearTimeout(timeout)
      signal?.removeEventListener('abort', abort)
      active = true
      resolve(transport)
    }
    const authority = owner
      ? new RaceHost(event, (notice) => {
          for (const pipe of pipes.values()) pipe.send(notice)
          if (notice.type === 'grid' && publish && !authority?.game) {
            const row = listing(room, notice.body)
            if (entry) entry.update(row)
            else entry = advertise(peer, row, publish)
          }
          if (notice.type === 'start') {
            entry?.close()
            entry = undefined
          }
          if (notice.type === 'grid') {
            readyCommand = readyIntent(notice.body, self)
            if (!authority?.game) { clearTimeout(rematch); rematch = undefined }
          } else if (notice.type === 'start') {
            readyCommand = undefined; race = notice.body.race
          } else if (notice.type === 'end' || notice.type === 'cancel') {
            clearInterval(clock); clock = undefined
            if (notice.type === 'end')
              rematch = setTimeout(()=>authority?.nextRace(authority.lobby.owner,notice.race),rematchSeconds*1000)
          }
          receiver.receive(room, self, notice)
          if (notice.type === 'start') {
            let last = performance.now()
            let slowUntil = 0
            clock = setInterval(() => {
              const now = performance.now()
              if (!authority || (authority.loading && now - last < 40)) return
              // Keep simulation independent of encoder work and browser paints.
              // Prefer 50 Hz for small rooms. Relieve uplink pressure on large
              // grids or when the ordered fallback is carrying race packets.
              for (const p of pipes.values())
                if (!p.fast || p.bytes > 2048) slowUntil = now + 750
              const ticks = now < slowUntil || pipes.size > 4 ? 4 : pipes.size > 2 ? 3 : 2
              authority.advance((now - last) / 1000, ticks)
              hostStepMs = performance.now() - now
              last = now
            }, 10)
          }
        }, undefined, true)
      : undefined
    peer.on('open', () => {
      if (closing) return
      if (authority) {
        if (!authority.join(self, model, plate, name, build, garage)) return fail('Некорректная сборка машины.')
        accept()
        return
      }
      const conn = (up = peer.connect(channel(room), {
        label,
        reliable: true,
        serialization: 'json',
        // PeerServer should not receive anyone's workshop. Its metadata is
        // only sent for protocol negotiation; admission uses encrypted RTC.
        metadata: { fresh: networkVersion, join: 1 },
      }))
      const pipe = (uplink = new RacePipe(conn, false, (m) => {
        if (!closing && active && m.type === 'frame') receiver.receive(room, self, m)
      }))
      conn.on('open', () => {
        if (closing) return
        // PeerJS JSON rejects a single packet >= 16,300 bytes. A maximum
        // workshop can be over 50 KB with UTF-8 captions. Send a car per packet.
        const saved = raceGarage(garage)
        if (!saved || (build !== undefined && !validRaceBuild(build, model))) return fail('Некорректная сборка машины.')
        void conn.send({ type: 'join', body: { model, build, plate, name, count: saved.size } })
        for (const b of saved.values()) void conn.send({ type: 'join-build', body: b })
      })
      conn.on('data', (packet) => {
        if (closing) return
        let raw: unknown
        try { raw = lobbyParts.consume(packet) }
        catch { return fail('Некорректный состав лобби.') }
        if (!raw || typeof raw !== 'object' || !('type' in raw)) return
        if ((raw.type === 'grid' || raw.type === 'start') &&
            !validLobby(('body' in raw ? raw.body : undefined) as Lobby, self)) return fail('Некорректный состав лобби.')
        if (pipe.handshake(raw)) return
        if (
          raw.type === 'start' &&
          'body' in raw &&
          Array.isArray((raw.body as { racers?: unknown[] } | undefined)?.racers)
        ) {
          const racers = (raw.body as { racers: { id?: unknown }[] }).racers
          if (racers.length <= maxRaceEntrants && racers.every((d) => d && typeof d.id === 'string'))
            pipe.start(racers.map((d) => d.id as string))
        }
        if (raw.type === 'grid' && 'body' in raw && Array.isArray((raw.body as { racers?: unknown[] } | undefined)?.racers))
          readyCommand = readyIntent(raw.body as import('../../shared/network').Lobby, self)
        else if (raw.type === 'start') {
          readyCommand = undefined; race = ('body' in raw ? raw.body as Lobby : undefined)?.race
        } else if (raw.type === 'end' || raw.type === 'cancel') pipe.endRace()
        if (!active && raw.type === 'grid') accept()
        if (active) receiver.receive(room, self, raw as Notice)
      })
      conn.on('close', () => fail('Создатель покинул комнату или заезд уже начался'))
      conn.on('error', () => fail('Не удалось установить соединение с создателем'))
    })
    peer.on('connection', (conn) => {
      if (
        !authority ||
        closing ||
        conn.label !== label ||
        !compatiblePhysics(conn.metadata?.fresh) ||
        conn.metadata?.join !== 1 ||
        Object.keys(conn.metadata).some(k => k !== 'fresh' && k !== 'join') ||
        conn.serialization !== 'json' ||
        authority.game ||
        authority.lobby.racers.length >= raceCapacity(authority.lobby.event) ||
        guests.has(conn.peer) ||
        pending.has(conn.peer) ||
        pending.size >= maxRaceEntrants ||
        !/^driver-[A-Z2-9]{8}$/.test(conn.peer)
      ) {
        conn.close()
        return
      }
      pending.set(conn.peer, { conn, timer: setTimeout(() => rejectJoin(), 10000) })
      let header: { model: number; build?: unknown; plate?: unknown; name?: unknown; count: number } | undefined
      const directory = new Map<number, Build>()
      let counter = 0,
        windowAt = performance.now(),
        lastReady = -500,
        lastReadyRevision = -1
      const rate = () => {
        const now = performance.now()
        if (now - windowAt > 1000) {
          counter = 0
          windowAt = now
        }
        if (++counter <= 90) return true
        drop()
        conn.close()
        return false
      }
      const pipe = new RacePipe(
        conn,
        true,
        (m) => {
          if (!closing && guests.get(conn.peer) === conn && m.type === 'drive')
            if (authority.matchesRace(m.body.race)) authority.drive(conn.peer, m.body)
        },
        rate,
        encodeFrame,
      )
      function rejectJoin() {
        forget(conn)
        directory.clear()
        header = undefined
        pipe.close()
        conn.close()
      }
      function admit() {
        if (!header || directory.size !== header.count || !conn.open ||
            pending.get(conn.peer)?.conn !== conn || authority!.game ||
            authority!.lobby.racers.length >= raceCapacity(authority!.lobby.event) ||
            guests.has(conn.peer)) return rejectJoin()
        forget(conn)
        guests.set(conn.peer, conn)
        pipes.set(conn.peer, pipe)
        if (!authority!.join(conn.peer, header.model, header.plate, header.name, header.build, [...directory.values()])) {
          guests.delete(conn.peer)
          pipes.delete(conn.peer)
          rejectJoin()
        } else {
          // Unselected builds belong only to RaceHost, never a public lobby.
          directory.clear()
          header = undefined
          pipe.offer()
        }
      }
      const drop = () => {
        forget(conn)
        directory.clear()
        header = undefined
        pipe.close()
        if (guests.get(conn.peer) !== conn) return
        guests.delete(conn.peer)
        pipes.delete(conn.peer)
        if (!closing) authority.leave(conn.peer)
      }
      conn.on('close', drop)
      conn.on('error', drop)
      conn.on('data', (raw) => {
        if (closing || typeof raw !== 'object' || !raw || !('type' in raw)) return
        if (pending.get(conn.peer)?.conn === conn) {
          if (!conn.open || !rate() || !('body' in raw)) return rejectJoin()
          if (raw.type === 'join' && !header && buildObject(raw.body)) {
            const b = raw.body
            if (Object.keys(b).some(k => !['model','build','plate','name','count'].includes(k)) ||
                typeof b.model !== 'number' || !Number.isInteger(b.model) || !models[b.model] ||
                typeof b.count !== 'number' || !Number.isInteger(b.count) || b.count < 0 || b.count > models.length ||
                (b.name !== undefined && (typeof b.name !== 'string' || b.name.length > 64)) ||
                (b.plate !== undefined && (typeof b.plate !== 'string' || b.plate.length > 32)) ||
                (b.build !== undefined && !validRaceBuild(b.build, b.model))) return rejectJoin()
            header = {model:b.model, build:b.build, name:b.name, plate:b.plate, count:b.count}
            if (!header.count) admit()
            return
          }
          if (raw.type === 'join-build' && header && directory.size < header.count) {
            const decoded = raceGarage([raw.body])
            if (!decoded || decoded.size !== 1) return rejectJoin()
            const b = [...decoded.values()][0]
            if (directory.has(b.id)) return rejectJoin()
            directory.set(b.id, b)
            if (directory.size === header.count) admit()
            return
          }
          return rejectJoin()
        }
        if (guests.get(conn.peer) !== conn) return
        const now = performance.now()
        if (!rate() || pipe.handshake(raw)) return
        if (raw.type === 'pulse' && 'body' in raw && authority.matchesRace((raw.body as {race?:unknown})?.race)) authority.pulse(conn.peer, raw.body)
        if (raw.type === 'ready' && 'body' in raw &&
            (authority.lobby.revision !== lastReadyRevision || now - lastReady > 350)) {
          if (authority.setReady(conn.peer, raw.body)) {
            lastReady = now
            lastReadyRevision = authority.lobby.revision ?? -1
          }
        }
        if (raw.type === 'common-car' && 'body' in raw) authority.setCommonCar(conn.peer, raw.body)
        if (raw.type === 'model' && 'body' in raw) authority.changeModel(conn.peer, raw.body)
        if (raw.type === 'editing' && 'body' in raw) authority.setEditing(conn.peer, raw.body)
        if (raw.type === 'loaded' && 'body' in raw && authority.matchesRace(raw.body)) authority.loaded(conn.peer,raw.body)
        if (raw.type === 'drive' && 'body' in raw && authority.matchesRace((raw.body as {race?:unknown})?.race)) authority.drive(conn.peer, raw.body)
      })
    })
    peer.on('error', (err) => {
      if (!active || (!owner && !up?.open))
        fail(
          err.type === 'peer-unavailable'
            ? 'Комната не найдена. Проверьте код.'
            : 'Не удалось связаться со службой приглашений. Попробуйте ещё раз.',
        )
      else if (owner && !authority?.game && peer.disconnected) fail('Сервис приглашений недоступен')
    })
    peer.on('disconnected', () => {
      if (!active || (owner && !authority?.game)) fail('Связь со службой приглашений прервалась')
    })
  })
}
