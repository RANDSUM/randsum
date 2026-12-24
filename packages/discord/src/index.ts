// @randsum/discord: the parts of a RANDSUM dice bot every bot rebuilds, for
// Discord's HTTP interactions on Cloudflare Workers (or any fetch runtime).
export type { BotEnv, BotWorker, WorkerContext, WorkerOptions } from './worker'
export { createWorker } from './worker'
export type {
  Awaitable,
  Choice,
  Command,
  DispatchOptions,
  RollView,
  SyncCommand,
  ViewItem
} from './dispatch'
export {
  commandMap,
  defaultErrorMessage,
  DISCORD_API,
  dispatchInteraction,
  ERROR_ACCENT,
  errorResponse,
  fallbackErrorResponse,
  viewComponents
} from './dispatch'
export type { VerifyInput } from './verify'
export {
  SIGNATURE_HEADER,
  TIMESTAMP_HEADER,
  TIMESTAMP_WINDOW_SECONDS,
  verifyDiscordRequest
} from './verify'
export type { CommandContext, CommandOptions, CommandUser, FocusedOption } from './options'
export {
  commandContext,
  contextFromInteraction,
  optionsFromPayload,
  readCommandOptions
} from './options'
export type { RerollTarget } from './reroll'
export {
  CUSTOM_ID_LIMIT,
  decodeReroll,
  encodeReroll,
  isRerollId,
  optionsFromParams
} from './reroll'
export type { RollContainerOptions, TraceableRollRecord, ViewFact } from './view'
export {
  clampContent,
  DEFAULT_FOOTER,
  formatAsMath,
  measureContainer,
  renderFacts,
  renderTrace,
  rollContainer,
  TEXT_DISPLAY_LIMIT
} from './view'
export { lanesOr, renderLanes, renderWorkings } from './lanes'
export { specRange, withSpecChoices, withSpecRange } from './spec'
export type {
  GameCommand,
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
