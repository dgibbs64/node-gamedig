import cube2 from './cube2.js'

const EXTPING_NAMELIST = 1

export default class assaultcube extends cube2 {
  readString (reader) {
    return reader.string().replace(/\f./g, '').trim()
  }

  async run (state) {
    const reader = await this.ping(1, EXTPING_NAMELIST)
    const protocol = this.readInt(reader)
    const gamemode = this.readInt(reader)
    state.numplayers = this.readInt(reader)
    const minutesleft = this.readInt(reader)
    state.map = this.readString(reader)
    state.name = this.readString(reader)
    state.maxplayers = this.readInt(reader)
    const flags = this.readInt(reader)
    state.password = (flags & 1) === 1
    state.raw = { protocol, gamemode, minutesleft, mastermode: (flags >> 6) & 3 }

    if (this.readInt(reader) !== EXTPING_NAMELIST) return
    while (!reader.done()) {
      const name = this.readString(reader)
      if (name) state.players.push({ name })
    }
  }
}
