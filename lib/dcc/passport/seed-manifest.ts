import type { InterestId } from '@/lib/dcc/community/atlas'

export type CohortIdentityStatus = 'editorial-preview' | 'named-unverified' | 'unresolved'

export type CohortSeed = {
  id: string
  displayName: string
  identityStatus: CohortIdentityStatus
  role: 'internal-reviewer' | 'prospective-tester' | 'founder-tester'
  /** Research-derived staging facets only. Never treat as member-declared. */
  researchDerivedInterests: InterestId[]
  /** Empty until the person declares interests in Passport after consent. */
  memberDeclaredInterests: InterestId[]
  resourceIds: [string, string, string]
  notes: string
}

/** Private staging manifest. Not an import, account list, or consent record. */
export const PA05_COHORT: CohortSeed[] = [
  { id: 'fabiola-larios', displayName: 'Fabiola Larios', identityStatus: 'editorial-preview', role: 'internal-reviewer', researchDerivedInterests: ['image-sound', 'code-ai', 'culture'], memberDeclaredInterests: [], resourceIds: ['touchdesigner-learn', 'huggingface-learn', 'rhizome-artbase'], notes: 'Named editorial Atlas preview. Founder-confirmed identity. First internal reviewer after consent. No invitation.' },
  { id: 'angelo-caruso', displayName: 'Angelo Caruso', identityStatus: 'editorial-preview', role: 'internal-reviewer', researchDerivedInterests: ['making', 'interactive'], memberDeclaredInterests: [], resourceIds: ['blender-manual-intro', 'arduino-learn', 'itp-physcomp'], notes: 'Named editorial Atlas preview. Founder-confirmed identity. First internal reviewer after consent. No invitation.' },
  { id: 'dimitry-chamy', displayName: 'Dimitry Chamy', identityStatus: 'named-unverified', role: 'prospective-tester', researchDerivedInterests: ['culture', 'exploring'], memberDeclaredInterests: [], resourceIds: ['media-art-net', 'are-na', 'dcc-workshops'], notes: 'Founder-confirmed identity. Interests remain research-derived until the person confirms them.' },
  { id: 'adriennerose-gionta', displayName: 'AdrienneRose Gionta', identityStatus: 'named-unverified', role: 'prospective-tester', researchDerivedInterests: ['interactive', 'culture'], memberDeclaredInterests: [], resourceIds: ['godot-getting-started', 'eai-collection', 'zkm-collection'], notes: 'Founder-confirmed identity. CRM name recorded as AdrienneRose Gionta. Research-derived practice: avatars, games, new-media art. Not member-declared.' },
  { id: 'valentina-echeverry', displayName: 'Valentina Echeverry', identityStatus: 'named-unverified', role: 'prospective-tester', researchDerivedInterests: ['making', 'interactive'], memberDeclaredInterests: [], resourceIds: ['blender-manual-intro', 'godot-getting-started', 'aframe-intro'], notes: 'Founder-confirmed identity. Alias Batship. Research-derived specialties: 3D modeling, animation, games, XR, workshops. Not member-declared.' },
  { id: 'katie-burge', displayName: 'Katie Burge', identityStatus: 'named-unverified', role: 'prospective-tester', researchDerivedInterests: ['exploring'], memberDeclaredInterests: [], resourceIds: ['ableton-learning-music', 'are-na', 'dcc-workshops'], notes: 'Founder-confirmed identity. No research-derived practice assignment. Member-declared interests remain empty.' },
  { id: 'josh-eisenberg', displayName: 'Josh Eisenberg / MyFi', identityStatus: 'named-unverified', role: 'prospective-tester', researchDerivedInterests: ['image-sound', 'interactive'], memberDeclaredInterests: [], resourceIds: ['ableton-learning-music', 'supercollider-tutorials', 'touchdesigner-learn'], notes: 'Founder-confirmed identity. Research-derived practice: electronic music and video instrument development. Not member-declared.' },
  { id: 'alian-rives', displayName: 'Alián Rives', identityStatus: 'named-unverified', role: 'prospective-tester', researchDerivedInterests: ['culture', 'code-ai'], memberDeclaredInterests: [], resourceIds: ['sfpc', 'rhizome-artbase', 'eai-collection'], notes: 'Founder-confirmed identity. Research-derived recommendations emphasize data visualization, critical media, computational archives and institutional critique. Not member-declared.' },
  { id: 'augusto-esquivel', displayName: 'Augusto Esquivel', identityStatus: 'named-unverified', role: 'prospective-tester', researchDerivedInterests: ['making', 'exploring'], memberDeclaredInterests: [], resourceIds: ['prusa-first-print', 'fabacademy-docs', 'dcc-workshops'], notes: 'Founder-confirmed identity. Research-derived practice: fabrication, Moonlighter workshops and jewelry prototype work. Not member-declared.' },
  { id: 'elise-lopez', displayName: 'Elise Lopez', identityStatus: 'named-unverified', role: 'prospective-tester', researchDerivedInterests: ['culture', 'image-sound'], memberDeclaredInterests: [], resourceIds: ['rhizome-artbase', 'zkm-collection', 'ableton-learning-music'], notes: 'Founder-confirmed identity. Prospect-only candidate. Do not create a duplicate Person. Interests provisional.' },
]

export const PA05_FOUNDER_TESTER = {
  id: 'moises-sanabria',
  displayName: 'Moises Sanabria',
  role: 'founder-tester' as const,
  notes: 'Founder testing account outside the ten-person cohort.',
}
