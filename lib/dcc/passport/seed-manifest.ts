import type { InterestId } from '@/lib/dcc/community/atlas'

export type CohortIdentityStatus = 'editorial-preview' | 'named-unverified' | 'unresolved'

export type CohortSeed = {
  id: string
  displayName: string
  identityStatus: CohortIdentityStatus
  role: 'internal-reviewer' | 'prospective-tester' | 'founder-tester'
  interests: InterestId[]
  resourceIds: [string, string, string]
  notes: string
}

/** Private staging manifest. Not an import, account list, or consent record. */
export const PA05_COHORT: CohortSeed[] = [
  { id: 'fabiola-larios', displayName: 'Fabiola Larios', identityStatus: 'editorial-preview', role: 'internal-reviewer', interests: ['image-sound', 'code-ai', 'culture'], resourceIds: ['touchdesigner-learn', 'huggingface-learn', 'rhizome-artbase'], notes: 'Named editorial Atlas preview. First internal reviewer after consent.' },
  { id: 'angelo-caruso', displayName: 'Angelo Caruso', identityStatus: 'editorial-preview', role: 'internal-reviewer', interests: ['making', 'interactive'], resourceIds: ['blender-manual-intro', 'arduino-learn', 'itp-physcomp'], notes: 'Named editorial Atlas preview. First internal reviewer after consent.' },
  { id: 'dimitry-chamy', displayName: 'Dimitry Chamy', identityStatus: 'named-unverified', role: 'prospective-tester', interests: ['culture', 'exploring'], resourceIds: ['media-art-net', 'are-na', 'dcc-workshops'], notes: 'Prospective tester. Interests are provisional until the person confirms them.' },
  { id: 'adrian-roche', displayName: 'Adrian Roche', identityStatus: 'named-unverified', role: 'prospective-tester', interests: ['making', 'exploring'], resourceIds: ['prusa-first-print', 'instructables-make', 'dcc-workshops'], notes: 'Prospective tester. Portfolio and interests unverified.' },
  { id: 'batche', displayName: 'Batche', identityStatus: 'unresolved', role: 'prospective-tester', interests: ['exploring'], resourceIds: ['mdn-learn', 'wikimedia-commons', 'dcc-workshops'], notes: 'Full identity unresolved. Do not assign personalized recommendations until verified.' },
  { id: 'katie', displayName: 'Katie', identityStatus: 'unresolved', role: 'prospective-tester', interests: ['exploring'], resourceIds: ['ableton-learning-music', 'are-na', 'dcc-workshops'], notes: 'Full identity unresolved. Do not assign personalized recommendations until verified.' },
  { id: 'josh-eisenberg', displayName: 'Josh Eisenberg / MyFi', identityStatus: 'named-unverified', role: 'prospective-tester', interests: ['code-ai', 'interactive'], resourceIds: ['p5js-tutorials', 'ml5-learn', 'threejs-manual'], notes: 'Name and alias recorded. Identity and practice unverified.' },
  { id: 'alian-rives', displayName: 'Alián Rives', identityStatus: 'named-unverified', role: 'prospective-tester', interests: ['image-sound', 'culture'], resourceIds: ['audacity-manual', 'eai-collection', 'pure-data-tutorials'], notes: 'Prospective tester. Interests provisional.' },
  { id: 'augusto', displayName: 'Augusto', identityStatus: 'unresolved', role: 'prospective-tester', interests: ['exploring'], resourceIds: ['mit-ocw', 'mdn-learn', 'dcc-workshops'], notes: 'Full identity unresolved. Do not assign personalized recommendations until verified.' },
  { id: 'elise-lopez', displayName: 'Elise Lopez', identityStatus: 'named-unverified', role: 'prospective-tester', interests: ['culture', 'image-sound'], resourceIds: ['rhizome-artbase', 'zkm-collection', 'ableton-learning-music'], notes: 'Prospective tester. Interests provisional.' },
]

export const PA05_FOUNDER_TESTER = {
  id: 'moises-sanabria',
  displayName: 'Moises Sanabria',
  role: 'founder-tester' as const,
  notes: 'Founder testing account outside the ten-person cohort.',
}
