import { randomBytes } from 'node:crypto'
import Core from './core.js'

const GET_INFO = Buffer.from('\xff\xff\xff\xffgie3', 'binary')
const INFO = Buffer.from('\xff\xff\xff\xffinf3', 'binary')
const INFO_EXTENDED = Buffer.from('\xff\xff\xff\xffiext', 'binary')
const INFO_EXTENDED_MORE = Buffer.from('\xff\xff\xff\xffiex+', 'binary')
const TOKEN_MESSAGE = 5
const TOKEN_REQUEST_PADDING = 508
const FLAG_CONTROL = 0x04
const HEADER_SIZE_06 = 6
const HEADER_SIZE_07 = 9
const FULL_REPLY_DELAY = 300

export default class teeworlds extends Core {
  constructor () {
    super()
    this.encoding = 'utf8'
  }

  registerRtt (param) {
    if (!this.shortestRTT) super.registerRtt(param)
  }

  readPackedInt (reader) {
    let byte = reader.uint(1)
    const negative = byte & 0x40
    let value = byte & 0x3f
    for (let shift = 6; byte & 0x80 && shift <= 27; shift += 7) {
      byte = reader.uint(1)
      value |= (byte & 0x7f) << shift
    }
    return negative ? ~value : value
  }

  infoReader (buffer, headerSize, type) {
    if (!buffer.subarray(headerSize, headerSize + type.length).equals(type)) return
    const reader = this.reader(buffer)
    reader.skip(headerSize + type.length)
    return reader
  }

  readInfo (reader, protocol) {
    const is07 = protocol === '0.7'
    const isExtended = protocol === 'ddnet'
    const readInt = is07 ? () => this.readPackedInt(reader) : () => parseInt(reader.string()) || 0

    readInt()
    const info = { protocol, version: reader.string(), name: reader.string() }
    if (is07) info.hostname = reader.string()
    info.map = reader.string()
    if (isExtended) {
      info.mapcrc = readInt()
      info.mapsize = readInt()
    }
    info.gametype = reader.string()
    info.flags = readInt()
    if (is07) info.skill = readInt()
    info.numplayers = readInt()
    info.maxplayers = readInt()
    info.numclients = readInt()
    info.maxclients = readInt()
    if (isExtended) reader.string()
    info.clients = this.readClients(reader, readInt, protocol)
    return info
  }

  readClients (reader, readInt, protocol) {
    const is07 = protocol === '0.7'
    const clients = []
    while (!reader.done()) {
      const client = { name: reader.string(), clan: reader.string(), country: readInt(), score: readInt() }
      const type = readInt()
      client.spectator = is07 ? (type & 1) === 1 : type === 0
      client.bot = is07 && (type & 2) === 2
      if (protocol === 'ddnet') reader.string()
      clients.push(client)
    }
    return clients
  }

  async query06 () {
    const request = Buffer.concat([Buffer.alloc(HEADER_SIZE_06, 0xff), GET_INFO, randomBytes(1)])
    const info = await this.udpSend(request, buffer => {
      const reader = this.infoReader(buffer, HEADER_SIZE_06, INFO)
      if (reader) return this.readInfo(reader, '0.6')
    })
    await new Promise(resolve => setTimeout(resolve, FULL_REPLY_DELAY))
    return info
  }

  async queryExtended () {
    const token = randomBytes(3)
    const header = Buffer.concat([Buffer.from('xe'), token.subarray(0, 2), Buffer.alloc(2)])
    let info
    const clients = []
    return await this.udpSend(Buffer.concat([header, GET_INFO, token.subarray(2)]), buffer => {
      const reader = this.infoReader(buffer, HEADER_SIZE_06, INFO_EXTENDED)
      const moreReader = this.infoReader(buffer, HEADER_SIZE_06, INFO_EXTENDED_MORE)
      if (reader) {
        info = this.readInfo(reader, 'ddnet')
        clients.push(...info.clients)
      } else if (moreReader) {
        for (let i = 0; i < 3; i++) moreReader.string()
        clients.push(...this.readClients(moreReader, () => parseInt(moreReader.string()) || 0, 'ddnet'))
      }
      if (info && clients.length >= info.numclients) return { ...info, clients }
    })
  }

  async query07 () {
    const token = randomBytes(4)
    const tokenRequest = Buffer.concat([
      Buffer.from([FLAG_CONTROL, 0, 0, 0xff, 0xff, 0xff, 0xff, TOKEN_MESSAGE]),
      token,
      Buffer.alloc(TOKEN_REQUEST_PADDING)
    ])
    const serverToken = await this.udpSend(tokenRequest, buffer => {
      if (buffer.length >= 12 && buffer[0] !== 0xff && buffer[0] & FLAG_CONTROL && buffer[7] === TOKEN_MESSAGE) {
        return buffer.subarray(8, 12)
      }
    })

    const infoRequest = Buffer.concat([Buffer.from([0x21]), serverToken, token, GET_INFO, Buffer.from([1])])
    return await this.udpSend(infoRequest, buffer => {
      const reader = this.infoReader(buffer, HEADER_SIZE_07, INFO)
      if (reader) return this.readInfo(reader, '0.7')
    })
  }

  async run (state) {
    let info
    try {
      info = await Promise.any([this.query07(), this.queryExtended(), this.query06()])
    } catch (e) {
      throw e.errors?.[0] ?? e
    }

    const { version, name, map, flags, clients, ...raw } = info
    state.name = name
    state.map = map
    state.password = (flags & 1) === 1
    state.version = version
    state.maxplayers = info.maxclients
    state.raw = { ...raw, flags }

    for (const { name, bot, ...raw } of clients) {
      (bot ? state.bots : state.players).push({ name, ...raw })
    }
    state.numplayers = Math.max(info.numclients - state.bots.length, state.players.length)
  }
}
