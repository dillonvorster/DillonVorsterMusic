# Dillon Vorster official website

A bilingual Next.js and TypeScript artist site with a private content dashboard. The initial collection uses the artist's supplied photographs and documented releases. The website opens at `/en` or `/af`. The dashboard opens at `/admin`.

## Review on this computer

Use Node 24 and pnpm 11. In the project directory run:

```powershell
pnpm install --frozen-lockfile
pnpm build
$env:SITE_URL = 'http://127.0.0.1:3211'
pnpm start -p 3211
```

Visit the admin page once to generate the local access key in `.preview/admin-key.txt`. Copy it into the sign-in form. The preview accepts connections on loopback. Its SQLite database, uploaded files, access key and expiring sessions live under the ignored `.preview` directory. Back up that directory privately to preserve local edits. Hosted storage runs separately. To transfer approved edits into an empty dedicated hosted database, run the schema first, set the hosted environment variables locally and run `node scripts/promote-preview.mjs`. Review its destination, then repeat with `--apply` before opening the hosted site. The importer copies content and uploads. Enquiries, orders and sessions stay in their original database.

### Editing the site

Open **Content**, select an existing entry or choose its type from the new-entry menu. Supply both language versions and save. Clear **Published** to withdraw an entry. **Settings** controls the wordmark, hero photo, homepage role line, SEO descriptions, verification token, analytics IDs, contact details and page visibility. Publish the settings record to apply it.

For press and sermons, paste a YouTube link in the YouTube field. An OFM episode URL also enables a click-to-load player. Add press-kit PDF overrides as documents with category `epk-en` or `epk-af`. Use `proposal` for a sponsorship proposal. The shipped PDFs use the initial approved text and need replacing when facts change.

Product prices and delivery fees are integer cents. Enter 15000 for R150.00. Set stock to the available unit count. Size/colour choices share the product stock pool. Use separate product entries where sizes have independent inventory. Enter gallery image URLs separated by spaces. Upload a digital fulfilment PDF to mark a downloadable item. Delivery is the highest applicable product delivery fee in the basket. Discounts apply to merchandise before shipping. With no published products the shop is hidden. Sponsor showcases appear after the first sponsor is published.

**Enquiries** shows submitted details, status and internal notes. **Orders** supports fulfilment updates after verified payment. Use **Check payment with Paystack** to reconcile a pending payment. **Email** shows outstanding messages and supports retry after configuring the sender.

## Dedicated hosted preview

1. Create a private GitHub repository for this project. Push the main branch. The included lockfile pins dependencies. Keep the preview database and credentials outside source control.
2. In a dedicated Supabase project, run `supabase/schema.sql` followed by `supabase/commerce.sql`. The application service role is the only Data API role with access to records and transactional RPCs. The public image and press-document buckets serve deliberately published assets. The digital bucket is private.
3. Create the owner's Supabase Auth account using a confirmed address and a strong password. Set `ADMIN_USER_ID` to its UUID. The application checks that identity with the Auth service on privileged requests. Disable public signup for this single-owner installation. Use the Supabase dashboard to recover or rotate the account.
4. Import the private repository into the dedicated Vercel team project. Select Next.js, Node 24, and the repository build script. Enable Vercel Authentication on preview deployments and verify signed-out access is blocked before sharing. Keep `PUBLIC_INDEXING=false`. Indexing directives do not provide access control.
5. Configure the names in `.env.example` in Vercel's private environment settings. `SITE_URL` must match the exact HTTPS preview origin with no trailing slash. Use the Supabase URL, server secret and publishable key from this dedicated project.
6. Configure a verified Resend sender and private notification inbox. Add a Paystack **test** secret and register `/api/paystack` as the test webhook. The adapter accepts only test-mode keys and verifies the reference, currency, amount and provider domain. A live launch requires an explicit code and provider configuration change.
7. Complete a Paystack test purchase, confirm receipt of a real test-mode webhook, email delivery and an expiring digital download. Check authentication and file access on the protected deployment. Provider callbacks require a reachable webhook endpoint. If preview protection blocks Paystack, use a separately scoped webhook ingress or controlled test environment while keeping the dashboard and preview private.
8. Approve the facts in CONTENT-REVIEW.md, catalogue, delivery fees, public contact, returns terms, data retention and privacy wording before launch. Configure GA4/Meta only after approving tracking consent. The supplied integration sends browser events after opt-in. Server-side Meta Conversions API is unconfigured.

### Storage and payment behaviour

The first request seeds the catalogue into the selected database without replacing existing records. The local preview and hosted database are independent. Booking confirmation means a record was saved. Mail delivery is tracked separately. External payment initialization follows an atomic stock reservation. Duplicate order references cannot reserve twice. Verified failed or abandoned payments release reserved stock after reconciliation. Ambiguous network failures retain the reservation for review. A verified paid order provides short-lived signed links to the purchased PDF. Customers can reopen the order from their confirmation email.

### Verification

```powershell
pnpm build
node tests/database.mjs
node tests/preview.mjs
node tests/commerce-contract.mjs
```

The database suite runs the schema and transaction functions in embedded PostgreSQL. The browser suite uses installed Microsoft Edge, an isolated temporary SQLite database, three viewport sizes and automated WCAG checks. The contract suite runs the built Next.js application against local Supabase, Paystack and email fixtures with actual PostgreSQL routines. No provider account or real payment is involved. Review screenshots are under `review/`. Support for real provider services needs testing using the deployment steps above.

