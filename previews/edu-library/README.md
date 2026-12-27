# Local EDU library preview

Synthetic learner library for founder review. No accounts, tracking, partner curriculum, or production hosting.

This output is not a classroom launch, not a Moonlighter portal, and not approved for `moonlighter.dcc.miami`.

## Build and serve

```bash
npm run edu-library:build
npm run edu-library:serve
```

Equivalent commands:

```bash
npx tsx scripts/edu-library/generate.ts
node scripts/edu-library/serve.mjs
```

Open `http://127.0.0.1:4179/`.

Presenter pages are local instructor views and are not linked from learner pages:

- `http://127.0.0.1:4179/harbor-lab/presenter/open-circuit/`
- `http://127.0.0.1:4179/cedar-annex/presenter/field-notes/`

`previews/edu-library/dist/` is generated output and is gitignored.

## Release checks

```bash
npx jest __tests__/lib/edu-library.test.ts --runInBand
npm run type-check
```

Deploy only the audited synthetic `dist/` from a separate static target. Do not deploy this repository, private review packs, or the DCC Next.js app for this preview.
