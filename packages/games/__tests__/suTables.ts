import type { RemoteTable } from '@randsum/games/salvageunion'

/**
 * A stand-in for the list salvageunion.io publishes: same shape, made-up rows.
 * RANDSUM ships no Salvage Union data; tests pass this where a caller passes the
 * real list.
 */
export const SU_TABLES: readonly RemoteTable[] = [
  {
    name: 'Core Mechanic',
    table: {
      '1': { label: 'Cascade Failure', value: 'Worst outcome.' },
      '2-5': { label: 'Failure', value: 'It fails.' },
      '6-10': { label: 'Tough Choice', value: 'It costs you.' },
      '11-19': { label: 'Success', value: 'It works.' },
      '20': { label: 'Nailed It', value: 'Best outcome.' }
    }
  },
  {
    name: 'NPC Action',
    table: {
      '1-10': { label: 'Hesitate', value: 'They wait.' },
      '11-20': { label: 'Act', value: 'They move.' }
    }
  },
  {
    name: 'Crawler Name',
    indexable: false,
    table: { '1-20': { value: 'Wanderer' } }
  },
  { name: 'Broken', table: 'not rows' }
]

export const ROLLABLE_NAMES: readonly string[] = ['Core Mechanic', 'NPC Action', 'Crawler Name']
