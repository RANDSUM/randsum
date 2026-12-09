// @randsum/discord: the parts of a RANDSUM dice bot every bot rebuilds, for
// Discord's HTTP interactions on Cloudflare Workers (or any fetch runtime).
export type { BotEnv, BotWorker, WorkerOptions } from './worker'
export { createWorker } from './worker'
export type { Command, DispatchOptions, RollView } from './dispatch'
export {
  commandMap,
  defaultErrorMessage,
  dispatchInteraction,
  ERROR_ACCENT,
  errorResponse,
  fallbackErrorResponse
} from './dispatch'
export type { VerifyInput } from './verify'
export { verifyDiscordRequest } from './verify'
export type { CommandContext, CommandOptions } from './options'
export { optionsFromPayload } from './options'
export type { RerollTarget } from './reroll'
export {
  CUSTOM_ID_LIMIT,
  decodeReroll,
  encodeReroll,
  isRerollId,
  optionsFromParams
} from './reroll'
export type { RollContainerOptions, ViewFact } from './view'
export {
  clampContent,
  DEFAULT_FOOTER,
  measureContainer,
  renderFacts,
  renderTrace,
  rollContainer,
  TEXT_DISPLAY_LIMIT
} from './view'
export { lanesOr, renderLanes } from './lanes'
export { specRange, withSpecChoices, withSpecRange } from './spec'
export type {
  GameCommandOptions,
  GameInput,
  GameInputSpec,
  GameInputs,
  GameReplyOptions,
  GameRoll
} from './game'
export { GAME_ACCENTS, gameCommand, gameContainer, optionName } from './game'
export type { RegisterOptions } from './register'
export { DiscordApiError, registerCommands } from './register'
