import Core from './core.js'
import { XMLParser } from 'fast-xml-parser'

export default class warband extends Core {
  constructor () {
    super()
    this.encoding = 'utf8'
  }

  async run (state) {
    const { host, address, port } = this.options
    const request = `GET / HTTP/1.1\r\nHost: ${host || address}:${port}\r\nConnection: close\r\n\r\n`

    const xml = await this.withTcp(socket =>
      this.tcpSend(socket, request, received => {
        const text = received.toString(this.encoding)
        const end = text.indexOf('</ServerStats>')
        if (end !== -1) return text.slice(text.indexOf('<ServerStats>'), end + '</ServerStats>'.length)
      })
    )

    const stats = new XMLParser({ parseTagValue: false }).parse(xml).ServerStats
    if (!stats?.Name) throw new Error('Invalid server stats')

    state.name = stats.Name
    state.map = stats.MapName
    state.password = stats.HasPassword === 'Yes'
    state.numplayers = parseInt(stats.NumberOfActivePlayers) || 0
    state.maxplayers = parseInt(stats.MaxNumberOfPlayers) || 0
    state.version = stats.MultiplayerVersionNo
    state.raw = stats
  }
}
