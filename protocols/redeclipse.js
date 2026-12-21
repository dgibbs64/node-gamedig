import cube2, { MASTERMODE_PASSWORD } from './cube2.js'

export default class redeclipse extends cube2 {
  async run (state) {
    const { reader, attributes } = await this.readInfo(state)
    if (attributes.length < 11) throw new Error('Unexpected number of server attributes: ' + attributes.length)

    const [protocol, gamemode, mutators, timeremaining, maxplayers, mastermode, gamevars, gamemods, major, minor, patch] = attributes
    state.maxplayers = maxplayers
    state.password = mastermode === MASTERMODE_PASSWORD
    state.version = [major, minor, patch].join('.')
    state.raw = { protocol, gamemode, mutators, timeremaining, mastermode, gamevars, gamemods, branch: this.readString(reader) }

    for (let i = 0; i < state.numplayers && !reader.done(); i++) {
      state.players.push({ name: this.readString(reader) })
    }
  }
}
