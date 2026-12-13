# Plan My Day

Use the Next.js app for planning. The generated preview.html is a UI test fixture and needs a same-origin planning API for live results.
For the Next.js app use Node 24+, npm ci and npm run dev. Run npm test to regenerate
the preview and test the guest interface, planning rules and PostgreSQL migration.
Run npm run build for the production compilation check.

## Scope

The [brief](product-brief.pdf), [requirements](requirements.pdf) and
[architecture](plan-my-day.pdf) describe the target beta. The planner uses the OpenAI Responses API with web search. GPT-6 Luna is the
default. Only the server selects a model via OPENAI_PLANNER_MODEL. Allowed values
are gpt-6-luna, gpt-5.4-nano and gpt-6.3-astra. Astra requires OPENAI_ENABLE_ASTRA=true.
Client model preferences are ignored.
The separate licensed-video script uses Astra only when explicitly invoked.
Ordinary builds and tests never send paid requests. The optional live check costs
money. Model errors never trigger automatic retries or a more expensive fallback.
Set OPENAI_API_KEY only on the server. The Vercel project needs a fresh deployment
after environment changes. Run node --env-file=.env.local scripts/check-astra.mjs
for a paid one-day London search. npm test uses simulated responses instead.

Users can enter a town or neighbourhood or request GPS once. The browser rounds
coordinates to 0.02 degrees before sending them. The app saves a place name, time
zone, stops, sources and alternatives. It does not persist GPS coordinates. Age
bands remain local. Family search uses the group type only.

The API requests one search per day, three stops per day and up to twelve alternatives.
Each published link must match a returned search source or URL citation.
Sourced alternatives fill gaps before the planner offers a partial shortlist.
Shortlists stay local and can be retried. Only full trips can be saved or swapped. This checks provenance,
not the accuracy of the page or model interpretation. Coverage is incomplete.
Availability, travel times, price totals and age suitability are unverified.
Directions open Google Maps on request. Preferences are opt-in and scoped to a trip.
One-day requests allow 2,200 output tokens and two-day requests allow 3,200.
The server reserves up to 20 search calls per rolling hour per warm instance.
Provider-reported overages count against future capacity. This is a preview
guardrail, not a project-wide financial cap. Scaling and restarts can reset it.
Logs estimate standard USD rates from lib/models.ts and $0.01 per web search,
before discounts or taxes. Verify against https://developers.openai.com/api/docs/pricing. Add distributed
limits and a budget guard before public launch.

## Personal and group planning

The optional assistant sends a short user request and editable preferences to
GPT-6 Luna. It prepares a brief for review before a place search. Do not include
names or private information. Groups can enter up to five anonymous preference
lists. Approved social tags only affect local matching. A user
can revoke personalisation and clear the guest trip. Saved copies are independent.
A pinned stop is protected against swaps. Same-area revisions must preserve pins
that fit the trip length. Source links, times and costs still need manual checks.

### Social imports

The local importer accepts selected captions, Instagram posts JSON, Facebook
posts JSON, an X tweets.js archive or a text export up to 4 MB. It matches a
fixed list of leisure topics locally and asks for confirmation. A direct
connection uses a separate OAuth consent flow, independent of Supabase login.
It checks up to 20 recent captions on the server and discards raw content and
access tokens after processing. Social posts and inferred labels are not sent
to OpenAI or analytics. The planner excludes profile-derived labels from AI
requests; it uses approved labels in the browser to highlight matching results.
Revoking permission in the app clears guest preferences. The user can revoke
the external grant in the provider dashboard. The hosting platform processes
the one-time API request. Provider policies, review and retention also apply.

Register the exact HTTPS callback /api/social on each deployment origin.
For example, the production callback is https://tryplanmyday.com/api/social.
Store credentials as server-only variables. Do not use the login callback for
a post import. These integrations need platform access and review before launch.
Another profile can be imported from a text or JSON export; direct connections
require credentials and any provider review or API plan approval.

| Provider | Variables | Requested permission |
| --- | --- | --- |
| Instagram professional | INSTAGRAM_CLIENT_ID, INSTAGRAM_CLIENT_SECRET | instagram_business_basic |
| Facebook | FACEBOOK_CLIENT_ID, FACEBOOK_CLIENT_SECRET | user_posts |
| X | X_CLIENT_ID, X_CLIENT_SECRET | tweet.read users.read |

### Advance research and notifications

Today uses independent web sources with YouTube domains blocked. Future trips
use Next.js after() to run research in a Vercel function with a 240-second
limit. This is background work with a recoverable result, not a durable retry
queue. The browser polls while open and can resume on the same origin.
A stalled run times out after five minutes. Server results are AES-GCM encrypted
with a random browser ticket and removed on retrieval or cancellation. Unclaimed
results expire at 23 hours with cleanup every 15 minutes. Only opaque ticket
hashes and ciphertext enter the private research table. The browser also keeps
pending trip settings locally for resume. Push is optional, uses a payload-free
Web Push request and falls back to an in-app completion notice. Browser support
and permission are required. No notifications are sent by email.

Set GEMINI_API_KEY on the server to enable public YouTube analysis. A separate
Luna search finds a public video URL. Google's video API inspects at most one
guide. Its observations are untrusted leads for separate web searches. The app
does not download footage. This is separate from the licensed-file worker below.
Without a usable video the result says it used web sources only. Review Google
API terms, media rights, quotas and provider charges before public use.

Preview uses PLANNER_JOB_SECRET with its SHA-256 digest registered in
planner_private.worker_access and PLANNER_PUSH_KEY (base64url encoded private
P-256 JWK). Provision separate production secrets. Run scripts/check-research.mjs
with Node 24+ in a configured server environment to test an encrypted write,
read and delete without calling a paid model.

## Licensed video analysis

The astra_media migration adds a private, deny-by-default approval and review process.
An authorised content lead must verify the signed grant and record the SHA-256
digest of the approved local MP4 in verified_sha256 with verified_at after registering
the licence. Changes to the grant clear approval. Never ingest YouTube material.
Run the worker from a trusted environment with psql and standard PG connection
settings for an authorised database role, plus OPENAI_API_KEY. Keep media outside
the project directory. Use a TLS-verified connection to the intended database.

    node scripts/astra-video.mjs ASSET_UUID GB /path/to/licensed.mp4

The worker checks approval before upload and analysis, saves observations with
timestamps for internal review and requests remote file deletion in a finally block.
Check provider storage after interruption or failed deletion. Only current_reviews
joins reviews against current rights. No video observation is served to the browser.
Signed documents require human verification. This is a manual worker without
a scheduler, automated publication or retry queue.

Guest mode keeps one plan in local storage, including selected age bands. It
checks expiry on opening, returning to the tab and while open, including during edits.
Cancel edits restores the saved itinerary. Withdrawing guardian permission deletes
the saved family trip. Open tabs on the same origin follow storage changes. A closed browser
cannot actively erase storage at the deadline. Replace this with server-enforced
expiry before beta. The standalone HTML fixture is guest-only.

## Cloud handoff

The Vercel project is [plan-my-day](https://vercel.com/skenthottils-projects/plan-my-day). Check the live domain assignment in Vercel before release.
The [Supabase project](https://supabase.com/dashboard/project/ruvnvwggmrfimsuracgl)
is in London. The beta migration was applied as 20261213132425. The local
migration filename matches the remote history. Guest plans stay in browser storage.
The Next.js app supports email, Google and Facebook through Supabase Auth.
Sessions use browser storage. Signing in never copies an itinerary. Open Saved trips
and choose Save a copy to store city, dates and ordered stop names in saved_trips.
Only the authenticated owner can read, change or delete a copy. Deleting a guest
trip does not delete saved copies. The library does not store age bands or budget.

## Authentication setup

Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in
.env.local and Vercel Preview. Never expose provider secrets or service role keys.
When either setting is absent the app runs in guest mode.

1. Register web apps in Google Cloud and Meta for Developers. Set the callback
   for both to https://ruvnvwggmrfimsuracgl.supabase.co/auth/v1/callback.
2. Store each app ID and secret under the corresponding provider in
   [Supabase Auth](https://supabase.com/dashboard/project/ruvnvwggmrfimsuracgl/auth/providers).
   Enable email sign-in and configure email delivery and confirmation.
3. Add the exact preview origin with trailing slash in
   [Redirect URLs](https://supabase.com/dashboard/project/ruvnvwggmrfimsuracgl/auth/url-configuration).
   Add http://localhost:3000/ for local testing. Update the allowlist for each
   new preview. Use the approved canonical HTTPS URL as Site URL before launch.
4. Test sign-in, cancellation, refresh, recovery and sign-out in the same browser.
   Verify a second account cannot see the first account's saved trips. The local
   UI tests simulate Auth and PostgREST. Database tests use PGlite with two users.

## Release status

Keep the preview private until live venue data, routing, age checks, provider
sign-in and recovery, consent, retention, account deletion, media rights and
market approvals are verified. Run the independent itinerary, browser accessibility
and performance checks in requirements.pdf with live providers. Configure the
production environment separately once approved.

Vercel can use the standard Next.js build at the project root. Exclude the offline
preview, tests and design documents from deployment. Use a preview environment
first. The benchmark, rights, privacy and market gates in requirements.pdf remain
open. Local tests do not establish launch readiness.


## Provisioning social connections

1. Publish a privacy notice and data deletion instructions reachable without sign-in. Use https://tryplanmyday.com as the website and register https://tryplanmyday.com/api/social exactly as the OAuth return URL for each provider. Keep the existing Supabase sign-in callback.
2. In [Meta apps](https://developers.facebook.com/apps/), configure Instagram API with Instagram Login. Add an Instagram professional tester and accept the invitation. Use the Instagram app ID and secret and request instagram_business_basic for the account's own media captions. Use the local import for personal accounts.
3. In the Facebook Login app add the return URL under valid OAuth redirect URIs. Request user_posts for the account's own posts. Use the Facebook app ID and app secret. Test with app roles. For both Meta products submit the relevant permissions for external use with reviewer steps, a recording of consent through withdrawal, and verification if required. Check use case eligibility before enabling public connections.
4. In [X Developer Console](https://console.x.com/) enable OAuth 2.0 user authentication for a confidential web app, read only. Use the OAuth 2.0 client ID and secret, with tweet.read and users.read. Check API billing and limits. No background refresh or messaging scope is needed.
5. Set the six server variables in the Social imports table in Vercel Production. Confirm the production Supabase URL, publishable key, worker and push secrets are in place. Deploy production and confirm domain assignment. Authorize each tester, decline once, then approve and remove a suggestion. Revoke platform grants in the provider settings.

## Travel and account storage

See [planner prompt](PLANNER.md). Signed-in users can explicitly save, load and delete defaults while editing a trip. The private user_preferences row is keyed by auth.uid(). The my_preferences RPC accepts only the caller's preferences. The optional home town, budget amount, group, chosen interests and travel overrides are separate from saved trips. Automatic travel suggestions are recalculated locally. No raw posts, tokens, age bands or social tags are stored in this row. A security-invoker view preserves the existing saved_trips API with owner RLS. Account deletion cascades to both tables.

Weekly reminders are optional. Holiday checks apply to requested dates only.


## Welcome email

New Supabase accounts enter planner_private.welcome_mail. After email confirmation the planner-welcome cron job submits one message per minute at most via pg_net to Resend. Verify tryplanmyday.com in Resend and put a sending-only key in Supabase Vault under RESEND_API_KEY. No email credentials belong in the browser. The worker uses a per-account idempotency key and up to five attempts within seven days of registration. accepted_at indicates provider acceptance, not inbox delivery. Deleting the account removes its queue row.

## Regional planning

The prompt uses the current date and upcoming weekends in the selected time zone, with GOV.UK for GB and Nager.Date for other supported countries. The network estimate comes from Vercel. Users can correct it and save a town, country, subdivision and time zone in planner_private.home_settings. No GPS coordinates are saved. The greeting uses up to two manually approved account interests.

Holiday emails require a separate opt-in. Supabase Cron starts checking at 08:00 local time for holidays seven calendar days ahead. The worker requests up to two checks per minute. It uses a short-lived per-job ticket and requests live planning only on matching dates. Resend receives only the delivery address and completed message. Incomplete searches are retried up to three attempts. Delivery is limited to one submission per minute plus bounded retries. Stopping prevents future work, but cannot recall messages submitted to Resend. Calendar coverage varies by region. Weekly reminders are a separate opt-in.

## Weekly reminders and chat

Email settings lets signed-in users enable or disable Thursday reminders. The scheduler runs from 09:00 in the browser time zone captured at opt-in. It uses the verified account address, Resend and a weekly idempotency key. Disabling removes the private subscription. Holiday emails are independent. The chat history lasts for the current editing session. Only the current brief, new message, calendar context and previous assistant response go to the brief endpoint.

## Visual itineraries

New searches include a suggested local hour, town and country per stop. The signed scenes endpoint requests Open-Meteo town forecasts and Wikimedia Commons thumbnails. Missing data uses a labelled graphic or unavailable status. The free weather endpoint is intended for evaluation. Set up commercial weather service before commercial use. An explicit reel request calls gpt-6.3-astra for captions, pacing and motion. The browser draws the canvas and records it with MediaRecorder where supported. This separate paid request does not change the planner model. Encrypted directions are cached through the research job store.

Google and Facebook sign-in require the exact provider redirect https://ruvnvwggmrfimsuracgl.supabase.co/auth/v1/callback and a Supabase Site URL and allowlisted redirect of https://tryplanmyday.com/. Social post imports use a separate callback as described above.
