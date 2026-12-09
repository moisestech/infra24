export const OPS_BUILD = {
  version: '0.1.0-ops',
  schema: 'institutional-ops-0',
  commit: process.env.VERCEL_GIT_COMMIT_SHA || process.env.GIT_COMMIT || 'local',
  environment: process.env.VERCEL_ENV || 'local',
}
