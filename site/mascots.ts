import type { MascotActivitySprites } from '../src/mascot'

export const MASCOTS = [
  // Animals
  'bear',
  'bunny',
  'cat',
  'deer',
  'dino',
  'fox',
  'frog',
  'hamster',
  'hedgehog',
  'koala',
  'mouse',
  'otter',
  'owl',
  'panda',
  'penguin',
  'pug',
  'raccoon',
  'redpanda',
  'sheep',
  'sloth',
  'tiger',

  // People
  'afro',
  'astronaut',
  'bald',
  'ballerina',
  'beard',
  'builder',
  'cap',
  'chef',
  'glasses',
  'grandpa',
  'granny',
  'hijabi',
  'kamran',
  'nurse',
  'pirate',
  'scientist',
  'sikh',
  'skater',
  'wizard',

  // Robots
  'clockwork',
  'crt',
  'cube',
  'drone',
  'gearbot',
  'knight',
  'lantern',
  'postbot',
  'radio',
  'rocket',
  'scout',
  'toaster',
  'tv',
] as const

export type MascotName = (typeof MASCOTS)[number]

export const MASCOT: MascotName = 'fox'

export const STYLES = [
  { name: 'colour', character: 'fox', note: 'the default' },
  { name: 'ink', character: 'fox-ink', note: 'black line' },
  { name: 'sketch', character: 'fox-sketch', note: 'pencil' },
  { name: 'riso', character: 'fox-riso', note: 'two-tone print' },
  { name: 'paper', character: 'fox-paper', note: 'cut paper' },
  { name: 'pixel', character: 'fox-pixel', note: '32 across' },
]

export function sheets(character: string): {
  directions: string
  reactions: string
  activitySprites?: MascotActivitySprites
} {
  const base = {
    directions: `${import.meta.env.BASE_URL}mascots/${character}-directions.webp`,
    reactions: `${import.meta.env.BASE_URL}mascots/${character}-reactions.webp`,
  }
  if (character !== 'fox') {
    return base
  }
  const activitiesSrc = `${import.meta.env.BASE_URL}mascots/fox-activities.webp`
  return {
    ...base,
    activitySprites: {
      talking: {
        src: activitiesSrc,
        grid: [3, 3],
        frames: { 'mouth-closed': 0, 'mouth-open': 1, 'mouth-wide': 2 },
      },
      thinking: {
        src: activitiesSrc,
        grid: [3, 3],
        frames: { 'thinking-1': 3, 'thinking-2': 4 },
      },
      listening: {
        src: activitiesSrc,
        grid: [3, 3],
        frames: { 'listening-1': 5, 'listening-2': 6 },
      },
      sleeping: {
        src: activitiesSrc,
        grid: [3, 3],
        frames: { 'sleeping-1': 7, 'sleeping-2': 8 },
      },
    },
  }
}
