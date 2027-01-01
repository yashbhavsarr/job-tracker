# JobTrack browser tests

Run commands from `web/` with Node 22. Install dependencies with `npm ci` and
`npm run test:e2e:install`. Chromium is installed under ignored node_modules.

1. Start Docker and run `npx supabase start` for the disposable local stack.
   Use the project migrations on a fresh local stack. The API must be
   `http://127.0.0.1:54321`. Never point this suite at hosted Supabase.
2. In local Studio at `http://127.0.0.1:54323`, create two distinct confirmed
   email/password users under Authentication → Users. Reserve both accounts
   for tests and start with no existing defaults.
3. Copy `.env.e2e.example` to `.env.e2e.local`. Fill in the local publishable
   key (starting with `sb_publishable_`) and both accounts. Avoid secret or
   service-role keys. The test runner ignores the application's `.env.local`
   for credentials and overrides the Next server's Supabase configuration.
4. Stop any existing Next development server for this project. Run
   `npm run test:e2e:phase7` or `npm run test:e2e:phase8` for tasks and reminders, `npm run test:e2e:phase9` for analytics and productivity, or `npm run test:e2e -- phase16.spec.ts` for submission tracking, `npm run test:e2e -- phase17.spec.ts` for job alerts, or `npm run test:e2e`. Playwright starts a fresh
   development server at `http://localhost:3100` and never reuses one for writes.

With no E2E variables configured, authenticated tests skip. Incomplete or
nonlocal configuration fails closed. For read-only checks against an existing
localhost:3000 development server, set `E2E_REUSE_PUBLIC=1` and run
`npm run test:e2e:smoke` without test credentials.

Sessions stay in worker memory. Traces are retained only on failures under
ignored `test-results/`. Keep them private because they can contain session
data and signed URLs. Each fixture uses a random name and tracks its own
upload paths. Cleanup runs in teardown and uses only the test user's session.
If interrupted, review the specific fixture before removing any leftovers.

## Automated release gate

On pull requests and main pushes, GitHub Actions starts a fresh local Supabase
stack, installs Chromium, provisions two random confirmed synthetic accounts
through the local Auth API, runs all browser tests, and tears down the stack.
No hosted credentials are required. The CI runner refuses a non-loopback
target or an existing .env.e2e.local and fails if any test is skipped or flaky.
The disposable stack is intentionally destroyed; never use its stop command
with --no-backup on a developer's retained local stack.

The regular local workflow above is unchanged. No trace, report, or screenshot
is uploaded to public CI artifacts; diagnostic output should not contain secrets.
