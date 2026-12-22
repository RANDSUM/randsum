// The Worker Discord calls. Point your application's Interactions Endpoint URL here.
import { createWorker } from '@randsum/discord'
import { RandsumError } from '@randsum/roller/errors'
import { commands, FOOTER } from './bot'

export default createWorker({
  commands,
  footer: FOOTER,
  // Bad notation is the user's to fix, and they are told. Log everything else.
  onError: error => {
    if (!(error instanceof RandsumError)) console.error(error)
  }
})
