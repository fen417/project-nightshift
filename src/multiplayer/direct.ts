import { maxRaceEntrants } from '../../shared/network'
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

export const open: Open = (request, receiver) => openDirect(request, receiver)

// The signaling constructor is the only seam in the in-process transport test;
// production always uses PeerJS and its normal WebRTC data channel.
export function openDirect(
  { model, plate, code, event, publish }: Request,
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
    let up: DataConnection | undefined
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
      ready: () => {
        if (authority) authority.toggle(self)
        else if (up?.open) void up.send({ type: 'ready' })
      },
      changeModel: (model) => {
        if (authority) authority.changeModel(self, model)
        else if (up?.open) void up.send({ type: 'model', body: model })
      },
      setBots: (count) => {
        if (authority) authority.setBots(self, count)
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
        else if (up?.open) void up.send({ type: 'drive', body })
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
          for (const c of guests.values()) {
            if (c.open && (notice.type !== 'frame' || c.dataChannel.bufferedAmount < 65536))
              void c.send(notice)
          }
          if (notice.type === 'grid' && publish) {
            const row = listing(room, notice.body)
            if (entry) entry.update(row)
            else entry = advertise(peer, row, publish)
          }
          if (notice.type === 'start') {
            entry?.close()
            entry = undefined
          }
          receiver.receive(room, self, notice)
          if (notice.type === 'start') {
            let last = performance.now()
            clock = setInterval(() => {
              const now = performance.now()
              authority?.advance((now - last) / 1000)
              last = now
            }, 40)
          }
        })
      : undefined
    peer.on('open', () => {
      if (closing) return
      if (authority) {
        accept()
        authority.join(self, model, plate)
        return
      }
      const conn = (up = peer.connect(channel(room), {
        label,
        reliable: true,
        serialization: 'json',
        metadata: { model, plate },
      }))
      conn.on('data', (raw) => {
        if (closing || !raw || typeof raw !== 'object' || !('type' in raw)) return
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
        conn.serialization !== 'json' ||
        authority.game ||
        authority.lobby.racers.length >= maxRaceEntrants ||
        guests.has(conn.peer) ||
        !/^driver-[A-Z2-9]{8}$/.test(conn.peer)
      ) {
        conn.close()
        return
      }
      let counter = 0,
        windowAt = performance.now(),
        lastReady = -500
      conn.on('open', () => {
        if (guests.has(conn.peer) || authority.lobby.racers.length >= maxRaceEntrants || authority.game) {
          conn.close()
          return
        }
        guests.set(conn.peer, conn)
        if (!authority.join(conn.peer, conn.metadata?.model, conn.metadata?.plate)) {
          guests.delete(conn.peer)
          conn.close()
        }
      })
      const drop = () => {
        if (guests.get(conn.peer) !== conn) return
        guests.delete(conn.peer)
        if (!closing) authority.leave(conn.peer)
      }
      conn.on('close', drop)
      conn.on('error', drop)
      conn.on('data', (raw) => {
        if (closing || guests.get(conn.peer) !== conn || typeof raw !== 'object' || !raw || !('type' in raw))
          return
        const now = performance.now()
        if (now - windowAt > 1000) {
          counter = 0
          windowAt = now
        }
        if (++counter > 90) {
          drop()
          conn.close()
          return
        }
        if (raw.type === 'ready' && now - lastReady > 350) {
          authority.toggle(conn.peer)
          lastReady = now
        }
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
            : 'Не удалось подключиться к PeerServer. Доступен также сервер Colyseus.',
        )
      else if (owner && !authority?.game && peer.disconnected) fail('Сервис приглашений недоступен')
    })
    peer.on('disconnected', () => {
      if (!active || (owner && !authority?.game)) fail('Связь с PeerServer прервалась')
    })
  })
}
