This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Setup (slice 1)

Two hosted Supabase projects: **erp-oms** (app/demo) and **erp-oms-test** (tests only).

1. Copy `.env.example` to `.env.local` (app project) and fill in the URL, anon key, service-role key and demo password. Create `.env.test.local` for the test project the same way, plus `APP_PROJECT_REF` (the app project's ref, so tests refuse to run against it).
2. Apply migrations to each project in turn:
   `npx supabase login`, then for each project `npx supabase link --project-ref <ref>` and `npx supabase db push`.
3. In each project's dashboard, turn off **Authentication → Sign In / Providers → Allow new users to sign up**.
4. `npm run seed` seeds the app project (demo user, locations, currency, sample products).
5. `npm run dev`; `npm test` runs integration tests against erp-oms-test.

The service-role key is server/CLI only and is never prefixed `NEXT_PUBLIC_`.

### Vercel

Set these env vars in the Vercel project (Production): `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from the **erp-oms** project. The service-role key and demo password are only needed locally for `npm run seed`, so don't add them to Vercel.

> **Migrations convention:** every new public table needs an explicit `grant ... to service_role` (new Supabase projects don't grant it) and `revoke all ... from anon, authenticated` followed by `grant select ... to authenticated`. Apply with `npx supabase db push --remote` (without `--remote` it targets a local stack).

> **Page convention (Next 16 `cacheComponents`):** every data page keeps its shell static and puts the data-fetching component inside `<Suspense>` with a skeleton fallback (see `src/app/(app)/products/`). All Supabase access goes through `createClient()` in `src/lib/supabase/server.ts`, which calls `await io()` first.
