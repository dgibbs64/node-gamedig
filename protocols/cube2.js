import Core from './core.js'

const CUBE_CHARS =
  '\0ÀÁÂÃÄÅÆÇ\t\n\v\f\rÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛ' +
  ' !"#$%&\'()*+,-./0123456789:;<=>?' +
  '@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_' +
  '`abcdefghijklmnopqrstuvwxyz{|}~Ü' +
  'ÝßàáâãäåæçèéêëìíîïñòóôõöøùúûüýÿĄ' +
  'ąĆćČčĎďĘęĚěĞğİıŁłŃńŇňŐőŒœŘřŚśŞşŠ' +
  'šŤťŮůŰűŸŹźŻżŽžЄБГДЖЗИЙЛПУФЦЧШЩЪЫ' +
  'ЬЭЮЯбвгджзийклмнптфцчшщъыьэюяєҐґ'

export const MASTERMODE_PASSWORD = 4

export default class cube2 extends Core {
  constructor () {
    super()
    this.encoding = 'binary'
    this.requestPrefix = []
  }

  readInt (reader) {
    const value = reader.int(1)
    if (value === -128) return reader.int(2)
    if (value === -127) return reader.int(4)
    return value
  }

  readString (reader) {
    return Array.from(reader.string(), char => CUBE_CHARS[char.charCodeAt(0)])
      .join('')
      .replace(/\f(\[[^\]]*\]|\([^)]*\)|.)?/g, '')
      .trim()
  }

  readAttributes (reader) {
    return Array.from({ length: reader.uint(1) }, () => this.readInt(reader))
  }

  async ping (...request) {
    return await this.udpSend(Buffer.from([...this.requestPrefix, ...request]), buffer => {
      if (!buffer.subarray(0, request.length).equals(Buffer.from(request))) return
      const reader = this.reader(buffer)
      reader.skip(request.length)
      return reader
    })
  }

  async readInfo (state) {
    const reader = await this.ping(1)
    state.numplayers = this.readInt(reader)
    const attributes = this.readAttributes(reader)
    state.map = this.readString(reader)
    state.name = this.readString(reader)
    return { reader, attributes }
  }

  async run (state) {
    const { attributes } = await this.readInfo(state)
    if (attributes.length < 5) throw new Error('Unexpected number of server attributes: ' + attributes.length)

    const [protocol, gamemode, timeleft, maxplayers, mastermode, paused, gamespeed] = attributes
    state.maxplayers = maxplayers
    state.password = mastermode === MASTERMODE_PASSWORD
    state.raw = { protocol, gamemode, timeleft, mastermode, paused: paused === 1, gamespeed: gamespeed ?? 100 }
  }
}
