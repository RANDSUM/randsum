// The Worker Discord calls. Point your application's Interactions Endpoint URL here.
import { createWorker } from '@randsum/discord'
import { commands, FOOTER } from './bot'

export default createWorker({ commands, footer: FOOTER })
