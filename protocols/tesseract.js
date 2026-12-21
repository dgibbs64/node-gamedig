import cube2, { MASTERMODE_PASSWORD } from './cube2.js'

export default class tesseract extends cube2 {
  constructor () {
    super()
    this.requestPrefix = [0xff, 0xff]
  }

  async run (state) {
    const reader = await this.ping(1)
    const protocol = this.readInt(reader)
    state.numplayers = this.readInt(reader)
    state.maxplayers = this.readInt(reader)
    const attributes = this.readAttributes(reader)
    if (attributes.length < 3) throw new Error('Unexpected number of server attributes: ' + attributes.length)

    const [gamemode, timeleft, mastermode, paused, gamespeed] = attributes
    state.map = this.readString(reader)
    state.name = this.readString(reader)
    state.password = mastermode === MASTERMODE_PASSWORD
    state.raw = { protocol, gamemode, timeleft, mastermode, paused: paused === 1, gamespeed: gamespeed ?? 100 }
  }
}
