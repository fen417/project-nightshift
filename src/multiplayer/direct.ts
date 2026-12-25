import { endpoints, peerUnavailable, rtcAvailable } from './endpoints'
import { shareSnapshotEncoding } from '../../shared/snapshotEncoder'
import { packFrame } from '../../shared/raceWire'
import { RacePipe } from './racePipe'
import { maxRaceEntrants, raceCapacity, networkVersion, compatiblePhysics, readyIntent, type ReadyIntent } from '../../shared/network'
import * as peerjs from 'peerjs'
import type { DataConnection } from 'peerjs'
import { advertise, browse, options, roomPattern, listing } from './directory'
import { RaceHost, type Notice } from '../../shared/host'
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
  { model, build, plate, name, code, event, publish }: Request,
  receiver: Receiver,
  makePeer = (id: string) => new peerjs.Peer(id, options),
): Promise<Transport> {
  return new Promise<Transport>((resolve, reject) => {
    const owner = !code
    const room = owner ? ticket() : code.replace(/[\s-]/g, '').toUpperCase()
    if (!roomPattern.test(room)) return reject(Error('Нужны 8 символов из приглашения'))
    const self = owner ? channel(room) : 'driver-' + ticket()
    const peer = makePeer(self)
    const guests = new Map<string, DataConnection>()
    const encodeFrame = shareSnapshotEncoding(packFrame)
    const pipes = new Map<string, RacePipe>()
    let uplink: RacePipe | undefined, hostStepMs: number | undefined
    let up: DataConnection | undefined
    let readyCommand: ReadyIntent | undefined
    let entry: ReturnType<typeof advertise> | undefined
    let clock: ReturnType<typeof setInterval> | undefined,
      active = false,
      closing = false
    const timeout = setTimeout(
      () => fail('Нет ответа. Проверьте код комнаты или подключение к PeerServer.'),
      16000,
    )
    const close = () => {
      if (closing) return
      closing = true
      clearTimeout(timeout)
      clearInterval(clock)
      const finished = authority?.ended === true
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
      changeModel: (model) => {
        if (authority) authority.changeModel(self, model)
        else if (up?.open) void up.send({ type: 'model', body: model })
      },
      setBots: (count) => {
        if (authority) authority.setBots(self, count)
      },
      setCommonCar: (enabled) => {
        if (authority) authority.setCommonCar(self, enabled)
      },
      setPolice: (enabled) => {
        if (authority) authority.setPolice(self, enabled)
      },
      setEvent: (event) => {
        if (authority) authority.setEvent(self, event)
      },
      loaded: () => {
        if (authority) authority.loaded(self)
        else if (up?.open) void up.send({ type: 'loaded' })
      },
      drive: (body) => {
        if (authority) authority.drive(self, body)
        else uplink?.drive(body)
      },
      close,
    }
    function accept() {
      clearTimeout(timeout)
      active = true
      resolve(transport)
    }
    const authority = owner
      ? new RaceHost(event, (notice) => {
          for (const pipe of pipes.values()) pipe.send(notice)
          if (notice.type === 'grid' && publish) {
            const row = listing(room, notice.body)
            if (entry) entry.update(row)
            else entry = advertise(peer, row, publish)
          }
          if (notice.type === 'start') {
            entry?.close()
            entry = undefined
          }
          if (notice.type === 'grid') readyCommand = readyIntent(notice.body, self)
          else if (notice.type === 'start') readyCommand = undefined
          receiver.receive(room, self, notice)
          if (notice.type === 'start') {
            let last = performance.now()
            clock = setInterval(() => {
              const now = performance.now()
              authority?.advance((now - last) / 1000)
              hostStepMs = performance.now() - now
              last = now
            }, 40)
          }
        })
      : undefined
    peer.on('open', () => {
      if (closing) return
      if (authority) {
        accept()
        authority.join(self, model, plate, name, build)
        return
      }
      const conn = (up = peer.connect(channel(room), {
        label,
        reliable: true,
        serialization: 'json',
        metadata: { model, build, plate, name, fresh: networkVersion },
      }))
      const pipe = (uplink = new RacePipe(conn, false, (m) => {
        if (!closing && active && m.type === 'frame') receiver.receive(room, self, m)
      }))
      conn.on('data', (raw) => {
        if (closing || !raw || typeof raw !== 'object' || !('type' in raw)) return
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
        else if (raw.type === 'start') readyCommand = undefined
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
        conn.serialization !== 'json' ||
        authority.game ||
        authority.lobby.racers.length >= raceCapacity(authority.lobby.event) ||
        guests.has(conn.peer) ||
        !/^driver-[A-Z2-9]{8}$/.test(conn.peer)
      ) {
        conn.close()
        return
      }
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
            authority.drive(conn.peer, m.body)
        },
        rate,
        encodeFrame,
      )
      conn.on('open', () => {
        if (guests.has(conn.peer) || authority.lobby.racers.length >= raceCapacity(authority.lobby.event) || authority.game) {
          conn.close()
          return
        }
        guests.set(conn.peer, conn)
        pipes.set(conn.peer, pipe)
        if (!authority.join(conn.peer, conn.metadata?.model, conn.metadata?.plate, conn.metadata?.name, conn.metadata?.build)) {
          guests.delete(conn.peer)
          pipes.delete(conn.peer)
          pipe.close()
          conn.close()
        } else if (conn.metadata?.fresh === networkVersion) {
          pipe.offer()
        }
      })
      const drop = () => {
        if (guests.get(conn.peer) !== conn) return
        guests.delete(conn.peer)
        pipes.delete(conn.peer)
        pipe.close()
        if (!closing) authority.leave(conn.peer)
      }
      conn.on('close', drop)
      conn.on('error', drop)
      conn.on('data', (raw) => {
        if (closing || guests.get(conn.peer) !== conn || typeof raw !== 'object' || !raw || !('type' in raw))
          return
        const now = performance.now()
        if (!rate() || pipe.handshake(raw)) return
        if (raw.type === 'pulse' && 'body' in raw) authority.pulse(conn.peer, raw.body)
        if (raw.type === 'ready' && 'body' in raw &&
            (authority.lobby.revision !== lastReadyRevision || now - lastReady > 350)) {
          if (authority.setReady(conn.peer, raw.body)) {
            lastReady = now
            lastReadyRevision = authority.lobby.revision ?? -1
          }
        }
        if (raw.type === 'common-car' && 'body' in raw) authority.setCommonCar(conn.peer, raw.body)
        if (raw.type === 'model' && 'body' in raw) authority.changeModel(conn.peer, raw.body)
        if (raw.type === 'loaded') authority.loaded(conn.peer)
        if (raw.type === 'drive' && 'body' in raw) authority.drive(conn.peer, raw.body)
      })
    })
    peer.on('error', (err) => {
      if (!active || (!owner && !up?.open))
        fail(
          err.type === 'peer-unavailable'
            ? 'Комната не найдена. Проверьте код.'
            : endpoints.serverEnabled
              ? 'Не удалось подключиться к PeerServer. Повторите попытку или выберите сервер Colyseus.'
              : 'Не удалось подключиться к PeerServer. Повторите попытку или играйте в одиночку.',
        )
      else if (owner && !authority?.game && peer.disconnected) fail('Сервис приглашений недоступен')
    })
    peer.on('disconnected', () => {
      if (!active || (owner && !authority?.game)) fail('Связь с PeerServer прервалась')
    })
  })
}
