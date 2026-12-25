# JobTrack 2.0 authentication

Phases 3.3 and 3.4 add login, Google OAuth, logout and password recovery to the
existing registration and session infrastructure. The public demo keeps its own
in-memory records. The dashboard is a private workspace with a saved display name and weekly goal.

## Routes and enforcement

| Route | Access |
| --- | --- |
| `/` | Public landing page with account-aware navigation. |
| `/demo` and subroutes | Public sample workspace. No session lookup. |
| `/login`, `/register` | Public entry points. Verified signed-in users go to the intended destination. |
| `/forgot-password` | Public recovery request, including for signed-in users. |
| `/auth/confirm`, `/verify-email` | Public link review. Only an explicit POST verifies a token. |
| `/auth/callback` | Google PKCE callback. Requires a pending flow and valid code. |
| `/reset-password` | Requires both a verified session and valid recovery proof. |
| `/dashboard` | Requires a verified account. No sample or database application records. |
| `/dashboard/settings` | Verified personal profile and weekly goal. |
| `/auth/account` | Same-origin POST for setup retry and individual preference changes. |

[Proxy](../src/proxy.ts) matches dashboard, reset, login, registration and the landing
page. It skips public requests without an Auth cookie. [Session refresh](../src/lib/supabase/proxy.ts)
uses `getClaims()` and copies cookie changes to the request and response, including
redirects. Login and registration redirects also check a confirmed user. Anonymous
dashboard requests go to `/login?next=%2Fdashboard`. Reset access without authorization
goes to `/forgot-password`. Email review and OAuth callbacks stay outside these guards.

Only `/dashboard` and `/demo` are valid return paths. External URLs, auth pages and
unrecognized paths fall back to the dashboard. The [dashboard](../src/app/dashboard/page.tsx)
independently checks the session inside Suspense. Only a loading shell can be prerendered.
User labels are rendered as text. They never determine authorization. Every private
query or mutation must check identity independently and rely on database RLS.

## Session lifecycle

The [SSR factory](../src/lib/supabase/session.ts) uses the generated database types.
Each request gets a fresh client. `getClaims()` validates the token and checks the
authenticated role, subject and session ID. `getUser()` confirms the account, email
confirmation and matching ID. The [server guard](../src/server/auth.ts) deduplicates
checks within a React request. No private identity is cached across requests.

The [browser client](../src/lib/supabase/client.ts) remains a singleton for future
browser use. These flows use server endpoints and the SSR cookie adapter. The browser
does not start a second refresh loop. Cookies persist across reloads, use SameSite=Lax,
and are Secure in production. Supabase's browser-compatible session cookies are
readable by JavaScript. Keep scripts trusted. No custom access or refresh token storage
is used. The SDK handles refresh when needed. Private responses use no-store, and the
proxy preserves the SDK's cache headers.

[Login](../src/app/auth/login/route.ts) uses `signInWithPassword()`. The server checks
credentials and stages SDK cookie writes until the verified account matches the response.
Invalid credentials and unconfirmed email share a message. Passwords travel only in POST
bodies. All auth mutations require an exact trusted origin and matching Origin header.
Only the hosted V2 and localhost origins are accepted. Rate limits depend on Supabase.
Email requests also have a one-minute browser cooldown.

[Logout](../src/app/auth/logout/route.ts) calls `signOut({ scope: "local" })` and clears
session, PKCE and recovery cookies. If revocation fails, the browser still clears local
state and shows a warning. The account menu uses a BroadcastChannel to refresh other
open account views and hides personal content on page exit. A restored back/forward
cache page reloads before showing private content. Normal logout targets the current
session, including tabs sharing it. Existing access tokens can remain valid until expiry.

## Configuration

Use the existing public Supabase URL and publishable key. For recovery, set
`AUTH_RECOVERY_SECRET` to 32 random bytes encoded as 64 hexadecimal characters.
Use separate values for local and deployed environments. A local value was generated
in the ignored `.env.local`. Set a separate value in Vercel's server environment
before testing deployed recovery. Keep it out of Git, browser variables and logs.
Restart the development server after changes. Missing configuration disables recovery.

Set `GOOGLE_AUTH_ENABLED=true` only after completing provider setup. Leave it unset
or false otherwise. The Google buttons are disabled by default. Never put the
Google client secret in JobTrack's environment, public variables or source files.

## Registration and confirmation

The [registration form](../src/features/auth/registration-form.tsx) uses React Hook Form
and [Zod](../src/features/auth/validation.ts). The [registration endpoint](../src/app/auth/register/route.ts)
validates input again. It trims the name and email, requires a name of 1–120 characters
and a valid email, and checks matching passwords of 12–128 characters with uppercase,
lowercase and a number. The password goes to Supabase Auth only. The display name is
stored as user metadata and is never used for authorization.

The form blocks concurrent submissions. The server uses a one-minute HttpOnly cooldown
cookie for sign-up and resend, backed by Supabase's rate limits. The browser cooldown
is a convenience and can be bypassed by clearing cookies. The inbox state masks the
address and gives conditional instructions for accepted and duplicate requests.
Delivery is never assumed. The email is kept in component memory for resend only.
Reloading clears that state. A returned sign-up session is treated as a configuration
error. Registration itself never establishes a session.

The [confirmation endpoint](../src/app/auth/confirm/route.ts) redirects GET requests to
the [review page](../src/features/auth/confirm-email.tsx) without consuming a token.
The email template places the hash in the URL fragment so it stays out of HTTP request
URLs and access logs. The browser carries the fragment to the review page, which
removes it from the address bar and keeps it in memory. No analytics run on this page.
The review requires JavaScript and an explicit **Confirm email** click. A scanner
that only fetches the link cannot spend the token.

The POST accepts only `email` for signup or `recovery` for reset. The server validates
the hash format, operation and destination, then calls `verifyOtp()`. Invalid, expired
and reused links return a generic error. The handler stages session cookies until it
verifies the account. A different signed-in identity prevents the new session from
replacing the current one. The link may already have been consumed, so sign out and
request a fresh link. Confirmation uses private no-store and no-referrer headers.

## Password recovery

[Recovery requests](../src/app/auth/recovery/route.ts) call `resetPasswordForEmail()`
with the trusted origin. A generic inbox message covers accepted and unknown addresses.
The form has a resend cooldown and shows rate-limit or service errors separately.
No password or recovery hash is saved to application storage.

After successful recovery verification, [recovery authorization](../src/server/recovery.ts)
sets a ten-minute HttpOnly cookie. Its HMAC covers the verified user ID, session ID,
account update timestamp, purpose and expiry. The proof carries no session token.
The reset page and [reset endpoint](../src/app/auth/reset/route.ts) independently
check it. A normal session, a signup confirmation, a URL parameter or a client flag
cannot authorize a reset. The password policy is shared with registration.

`updateUser()` changes the password. The app then requests global sign-out, removes
local session and recovery cookies and returns to login. If revocation fails, the
message distinguishes that failure from the successful password change. Supabase
sign-out revokes refresh capability for the selected sessions. Already issued access
tokens may remain usable until expiration. The proof is also bound to the user update
timestamp. Cookie deletion is not a server-side single-use ledger. Concurrent requests
and copied credentials cannot be guaranteed to disappear instantly. The application
guard does not change the capabilities of Supabase's own authenticated API.

## Manual Supabase configuration

These steps require project-owner approval. No hosted settings were changed.

1. In **jobtrack-v2 → Authentication → Providers → Email**, keep email signup and
   **Confirm email** enabled. The public settings check reported email enabled and
   automatic confirmation disabled.
2. In **Authentication → URL Configuration**, set **Site URL** to
   `https://jobtrack-v2-one.vercel.app`. Add these exact redirect URLs without wildcards.

   - `http://localhost:3000`
   - `https://jobtrack-v2-one.vercel.app`
   - `http://localhost:3000/auth/callback`
   - `https://jobtrack-v2-one.vercel.app/auth/callback`

3. Under **Authentication → Email Templates → Confirm signup**, preserve the link below.
   Under **Reset password**, use the second link. The app passes the origin as
   `RedirectTo`. Keep the fragment and disable link tracking.

   ```html
   <a href="{{ .RedirectTo }}/auth/confirm#token_hash={{ .TokenHash }}&amp;type=email">Confirm your JobTrack email</a>
   ```

   ```html
   <a href="{{ .RedirectTo }}/auth/confirm#token_hash={{ .TokenHash }}&amp;type=recovery">Reset your JobTrack password</a>
   ```

Supabase's default SMTP currently delivers only to organization team addresses and
allows two messages per hour per project, including resends. Delivery is best effort.
Keep testing to authorized addresses. No paid SMTP or domain is required for these tests.

## Google OAuth setup

The hosted public settings check reported Google **disabled**. The provider's actual
callback configuration could not be verified. The expected URI below follows the
confirmed project reference. Compare it with the callback shown in the Supabase Google
provider panel before saving any credentials.

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project
   for JobTrack 2.0. Open **Google Auth Platform → Get started**. Under **Branding**,
   enter the app name, a support email and developer contact. Use accurate app links.
2. Under **Audience**, choose **External** and keep the publishing status **Testing**
   for development. Add only your own authorized test accounts under **Test users**.
3. Under **Data Access**, select only `openid`, `userinfo.email` and
   `userinfo.profile`. No Gmail, Drive, Calendar or other scopes are needed.
4. Under **Clients → Create client**, choose **Web application**. Add JavaScript
   origins `http://localhost:3000` and `https://jobtrack-v2-one.vercel.app`.
   Use the following single **Authorized redirect URI** for the hosted Supabase
   project, even when the application runs locally.

   ```text
   https://txdcgvimjhlncgesrrxv.supabase.co/auth/v1/callback
   ```

5. In **Supabase → Authentication → Providers → Google**, compare the displayed
   callback URL, then enter the Google client ID and secret in the provider settings.
   Enable Google and save. The application callbacks belong in Supabase's redirect
   allowlist above. Only then enable `GOOGLE_AUTH_ENABLED` and restart or redeploy
   after approval.
6. For public release, review **Audience → Publish app** and Google's verification
   requirements. External branding can require verified domain ownership, a homepage
   and a privacy policy. Basic identity scopes avoid sensitive-scope review. If the
   current hosted domains cannot meet branding requirements, keep testing rather
   than buying a domain. Do not publish unverified claims about the provider.

[Google initiation](../src/app/auth/google/route.ts) uses Supabase SSR PKCE with
`signInWithOAuth()`. The SDK keeps the verifier in cookies. A short-lived HttpOnly
cookie carries the allowlisted intended destination. The [callback](../src/app/auth/callback/route.ts)
exchanges the code with `exchangeCodeForSession()` and verifies the account before
committing cookies. Cancellation, expired codes and missing pending flows return to
login with safe messages. The provider callback necessarily receives a one-time code
in its URL. Do not collect callback URLs in analytics or logs. Supabase manages
identity linking. The app does not create a second identity or merge users by email.

## Manual hosted testing

After approval, use a dedicated authorized test mailbox. Run `npm run dev` from
`web/` and use `http://localhost:3000`. Test production separately only after deployment.

1. Register once. Check that the email link reaches `/verify-email` without consuming
   the token before the button is clicked. Confirm, reload the dashboard and check
   the account label. Verify that `/demo` still shows sample data.
2. Log out. Check a second tab, browser Back and a fresh dashboard request. Log in
   again with the correct credentials, then exercise invalid and unconfirmed accounts.
   Verify that an external `next` cannot leave the site.
3. With Google enabled, test cancellation and successful consent from login and
   registration. Check the callback path, reload, and verify that repeat sign-in
   uses the same identity. Check invalid or reused codes and missing verifier cookies.
4. Request a reset from `/forgot-password`. Check the generic result and cooldown.
   Open the newest email and click **Continue to reset password**. Test mismatched
   passwords, then update the dedicated account. Verify login with the new password,
   rejection of the old link and direct reset access, and check other devices.
   Allow for the SMTP quota before further requests.
5. Never share credentials, callback codes, full email links or session cookies.

## Phase 3.3 and 3.4 verification

Local Chrome tests used mocked Auth responses and synthetic sessions. They covered
public landing and demo access, login validation, duplicate submissions, unconfirmed
users, reloads, expired and malformed sessions, two-tab logout, browser Back, Google
PKCE initiation and callback, cancellation and replay. Recovery tests covered generic
responses, cooldown, rate limits, wrong accounts, expired links, explicit verification,
password mismatch, reset and replay. Automated accessibility and overflow checks ran
at 360 and 1440 pixels in both themes for login, dashboard, forgot password and reset.

Run `node --test docs/tests/auth-authorization.mjs` for repeatable isolated tests of
recovery proof tampering, expiration, account and session binding, missing configuration,
foreign origins, ordinary session denial and callback failure. These use simulated
identity data. The production build encountered Turbopack's localhost EACCES error.
Hosted credentials, Google consent, email delivery, real password changes and remote
session revocation remain unverified. No hosted changes were made.

## Phase 3.5 account setup

The [account service](../src/server/account.ts) runs after verified email login,
email confirmation or Google callback. Recovery alone does not provision an account.
It uses the authenticated client and verified UUID. A normalized, trimmed metadata
name must satisfy the 120-character limit and exclude control characters. Missing or
invalid names default to JobTrack user. The display name is presentation data only.

The service uses conflict-ignoring inserts on `profiles.id` and `user_settings.user_id`.
The database supplies the default goal of 10. Unique constraints arbitrate concurrent
initialization. Existing names and goals remain intact. The writes are separate.
If the second fails, a retry preserves the first. Only a newly inserted profile
triggers the welcome message on dashboard arrival. No onboarding column is needed.

Rendering reads both rows with a request-scoped client. The [account endpoint](../src/app/auth/account/route.ts)
rechecks identity, rejects recovery-only sessions and requires a matching origin.
Its strict payload accepts only an initialization request, a name or an integer goal
from 1 to 999. It rejects supplied owner IDs and filters each update by the verified
owner. RLS and column grants enforce the same boundary. Email is read-only. Provider
information comes from Auth app metadata. Theme and demo goals remain browser-local.

## Phase 3.6 verification and release checklist

- The local environment matched the V2 URL, publishable key format and 64-character
  hex recovery secret format. Google remains disabled. The local secret was retained.
  Its format alone cannot establish entropy. Hosted environment values remain unverified.
- Six isolated tests passed with simulated Auth and database responses, including
  concurrent initialization, a partial failure and retry, preservation, invalid goals,
  forged ownership, anonymous calls and recovery proof checks.
- Local Chrome with mocked Auth and data passed keyboard menu access, cancel, save,
  reload, logout and public demo access. Automated accessibility and page overflow
  checks covered registration, login, forgot password, email review, reset, dashboard
  and settings at 360, 768, 1024 and 1440 pixels in both themes.
- Previous hosted RLS isolation testing covered database access. It did not verify
  the new application endpoints or real authentication. The local tests do not
  establish hosted concurrency, email delivery, OAuth or session revocation.
- The production build failed twice when the Tailwind worker attempted to connect
  to Turbopack with `connect EACCES 127.0.0.1:58411`. From `web/` on a machine
  allowing local worker connections, run `npm run build` followed by `npm start`.
  Check protected routes in a signed-out browser and repeat the hosted checklist
  below before considering deployment. Keep the existing Next.js configuration.

### Vercel environment

In the V2 project open **Settings → Environment Variables**. Confirm the project
root is `web/`. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
from the V2 project's Connect and API Keys screens. Set a separate server-only
`AUTH_RECOVERY_SECRET` for each environment using a cryptographically random 32-byte
hex value. Never reuse the local value or prefix it with NEXT_PUBLIC. Keep
`GOOGLE_AUTH_ENABLED` false until the provider configuration above is verified.
Use the approved origins only. Rebuild after environment changes. Check the
project link, template destinations and published callback URLs before release.

### Hosted end-to-end checklist

Obtain approval before creating accounts, sending mail, changing passwords or
deleting records. Use two dedicated test identities and separate browser profiles.
Record the test account UUIDs privately for cleanup. Use the manual setup and
hosted testing steps above, plus these checks.

1. Register A with an authorized address and confirm via the newest link. Check
   that the review GET does not consume it. Verify a single profile and settings
   row, a first welcome and a goal of 10. Repeat login and check no duplicate rows.
2. Edit the name and goal, cancel a second edit, reload, sign out and log in again.
   Verify persistence and check that the public demo still has independent values.
   Keep a second tab open during logout and verify Back cannot restore private data.
3. Leave a session open past the configured token lifetime. Reload the dashboard
   and verify refresh or a safe login redirect. Do not copy or log tokens.
4. After Google setup, register B with a separate test identity. Repeat sign-in and
   check the same user ID. Exercise cancellation and expired callbacks.
5. With B signed in, try sending A's owner ID in a settings POST. Expect rejection.
   Check both accounts retain their original values. Inspect only the dedicated
   records using the dashboard. Confirm ordinary sessions cannot access reset.
6. Request recovery for A, verify the link, change the test password and confirm
   the old password fails and the new one works. Check replay and expired links.
   Respect the two-email hourly quota.
7. With separate cleanup approval, verify the exact test IDs and their owned rows.
   Remove only the dedicated test users in Authentication → Users. Auth deletion
   cascades to their profile and settings. Stop if unrelated records exist.
   Never use a broad delete, the test bootstrap or a database reset.

Production readiness requires a successful build and real hosted tests. No hosted
configuration, accounts or database policies were changed in this phase.

## Phase 3.2 verification

Local Chrome tests with mocked Supabase Auth covered empty fields, invalid email, weak
passwords, mismatches, visibility controls, duplicate submissions, delivery errors,
duplicate-account responses, masked email and resend cooldown. Browser checks at 360,
768 and 1440 pixels in both themes found no page overflow or automated accessibility
violations on the registration, inbox and review screens. The mock confirmed that
opening a link did not call verification. Invalid types, malformed hashes, external
destinations and expired links were rejected. A mocked successful POST set session
cookies and returned the dashboard path. Synthetic credentials and hashes were absent
from development logs. Separate checks covered missing configuration and foreign origins.

The final production build encountered the Turbopack localhost EACCES error. Hosted
signup, email delivery, actual confirmation and session persistence remain unverified.

## Phase 3.1 verification

A local production server returned HTTP 200 for the landing page, six demo routes and
all four account previews. Anonymous dashboard requests redirected to login without a
loop, even with external return URLs. The static dashboard HTML contained no protected
workspace content. The route matcher excluded public pages and assets.

Isolated checks used synthetic configuration and cookies. They covered missing or invalid
configuration, malformed sessions, redirect validation, mocked verified and rejected
claims, request and response cookie synchronization, cookie removal, cache headers on
redirects and server-side denial. No real authenticated browser session was exercised.
Live refresh, reload persistence and authenticated dashboard rendering remain unverified.

## References

- [Supabase Google configuration](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
- [Google brand verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification)
- [Supabase sign-out scopes](https://supabase.com/docs/reference/javascript/auth-signout)
- [Supabase sessions](https://supabase.com/docs/guides/auth/sessions)
- [Supabase password recovery](https://supabase.com/docs/reference/javascript/auth-resetpasswordforemail)

- [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates)
- [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
- [Supabase verifyOtp](https://supabase.com/docs/reference/javascript/auth-verifyotp)
- [Supabase resend](https://supabase.com/docs/reference/javascript/auth-resend)

- [Supabase SSR clients and verified claims](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs)
- [Supabase SSR cookies and cache controls](https://supabase.com/docs/guides/auth/server-side/advanced-guide)
- [Supabase email delivery limits](https://supabase.com/docs/guides/auth/auth-smtp)
- [Next.js Proxy](https://nextjs.org/docs/app/api-reference/file-conventions/proxy)
- [Next.js Cache Components](https://nextjs.org/docs/app/getting-started/caching)
