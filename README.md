# Brisbane Badminton

Website for Brisbane Badminton, Queensland's first dedicated badminton venue in Crestmead.

Built with **Next.js 16 (App Router)**, **React 19**, **Tailwind CSS 4** and **lucide-react** icons. Every page is statically generated, so it can be hosted on Vercel or any static host.

## Getting started

Requires **Node.js 20.9 or newer** (`node -v` to check). With nvm, run `nvm use` to pick up `.nvmrc`.

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build
npm run typecheck
```

## Editing content

Almost all copy lives in **`src/content/site.ts`**: contact details, opening hours, navigation, rates, academy programs, FAQs and booking links. Search that file for `TODO` to find placeholders that need real values before launch:

- `links.bookCourt`, `links.academyEnrol`, `links.clubJoin`: point these at the real booking and registration forms.
- Court-hire peak rates, program times and prices, and social session times.

In development (`npm run dev`), pages show amber **TODO** notes where details are missing. They are hidden in production builds.

## Photos

Photos live in `public/images/` (academy, club, coaches, events, gallery, home, socials). They were taken from the current site's image bucket, with duplicates removed, resized to at most 2400px and compressed. Next.js serves smaller versions automatically.

Any image area without a photo shows a branded court-line graphic. To add or swap a photo:

1. Put it in `public/images/` (e.g. `public/images/little-smashers.jpg`).
2. Set `image: "/images/little-smashers.jpg"` on the matching program in `src/content/site.ts`, or pass `image` to `<Media>` / `<FeatureSplit>` on a page.

Remote images must have their host listed in `next.config.ts` under `images.remotePatterns`.

### Home page video

The home page hero can play a muted, looping background video. Put the files in `public/videos/` and set them in `site.heroMedia` in `src/content/site.ts`:

- `videoDesktop`: landscape 1920 × 1080 MP4 (H.264), 10–20 seconds, no sound, under about 8 MB.
- `videoMobile` (optional): portrait 1080 × 1920 MP4, under about 5 MB. Phones held upright get this one.
- `poster`: a still from the video. It shows while the video loads and for visitors who turn off motion.

While both video paths are empty, the hero shows the poster photo. The current video is `public/videos/home-hero.mp4` (1024 × 576, 9 seconds, 1 MB); replace that file (same name) to change it.

### Academy programs (admin)

The program cards on `/academy` are managed in the portal under **Admin → Programs**: add a program, upload a photo (JPG, PNG, WebP or AVIF, up to 5 MB), set the button link and display order, hide or delete. Changes show on the website as soon as they are saved. Photos are stored in the public Supabase bucket `program-images`. This needs `supabase/migrations/0013_academy_programs.sql`, which also copies in the six programs from `site.ts`. Until it is run, the website shows the programs in `site.ts`.

**Bookable programs.** Tick **Bookable in the portal** on a program (e.g. Adult Badminton Coaching, Little Smashers) to give it its own plans (Admin → Plans) and classes (Admin → Terms & classes, grouped by program). Terms are shared: dates, early bird, sibling discounts and cancellation notice apply to every program. Parents see each bookable program's plans, under its name, when they book. Junior Academy Training is bookable already; Advanced Squad stays invite only. A program with plans or classes can't be deleted (untick it instead). Needs `supabase/migrations/0017_bookable_programs.sql`.

**Deleting a booking.** On Admin → Bookings → a booking, **Delete booking** needs a note for the parent. The booking, its classes, make-ups and class credits are removed, freed places go to the waiting list, the parent is emailed the note, and the audit log keeps what was deleted and why. Needs `supabase/migrations/0019_admin_delete_bookings.sql`.

**Coaches.** **Admin → Coaches** adds, edits, hides and deletes the coaches in "Meet our coaching team" on `/academy`: name, role, an optional profile (qualifications, experience, specialisations), photo and display order. Needs `supabase/migrations/0020_academy_coaches.sql`, which copies in the current coaches; until it is run the page shows the coaches in `site.ts`.

**Court hire rates.** **Admin → Court hire** edits the rates on `/court-hire` (name, price per court per hour, when it applies; up to 8, e.g. add weekend rates). The cheapest is used for "from $X an hour" on the home and About pages, and the chat assistant quotes them. It only changes the website: change the booking system's prices too. Needs `supabase/migrations/0021_court_rates.sql`, which copies in the current rates.

**Plans for several programs.** In **Admin → Plans** each plan has a checkbox per program; a plan can be for several (e.g. Junior Academy Training and Adults), and parents can then pick classes from any of them. Needs `supabase/migrations/0022_plan_multiple_programs.sql`, which also updates the booking checks in the database; until it is run a plan can have one program.

**Program ages and adults.** Admin → Programs can set a minimum and maximum age per program; parents only see a program's plans and classes for players of that age, and the server checks it too. Players aged 18 or over are shown as "Adult" and are left out of the sibling order, so they don't get or shift sibling discounts. Needs `supabase/migrations/0023_program_ages_adults.sql`.

**Managing accounts.** Admin → Families → **Manage account** edits an account's name and mobile, merges a duplicate account into another (its players, bookings and enrolment forms move across, then the old account and its login are deleted), or deletes an account with no bookings. Admin accounts can't be merged or deleted. "Show all accounts" lists accounts with no players too. Every change is in the audit log. Needs `supabase/migrations/0024_admin_manage_accounts.sql`.

**Pro Shop.** Admin → Pro shop manages the shop: categories up to three levels deep (e.g. Racquets → Yonex → Astrox) with an optional picture, and products with up to four photos, brand, description, price, optional sale price, in stock, featured and show-on-website. /pro-shop shows a search box, category picture tiles, a category menu, brand filter, featured picks, sorting and an On sale filter; each product has its own page (/pro-shop/<slug>) with a photo gallery and Reserve on WhatsApp / call buttons. There is no online checkout. Until products are added, the old "What we stock" layout shows. Needs `supabase/migrations/0025_pro_shop.sql` (adds starter categories).

**Events & Tournaments.** Admin → Events adds posters (title, event or tournament, dates, location, description, optional registration link and button text). /events shows upcoming ones soonest first; each hides itself the day after it ends, and with none the page says "No upcoming events or tournaments for now. Stay tuned…". The corporate events, school programs and birthday parties cards moved there from Services. The Services page was then removed: restringing is now a section of the Pro Shop page and /services redirects to /pro-shop#restringing. Needs `supabase/migrations/0026_events.sql`.

**Search (SEO).** Every public page has its own keyword title (e.g. "Badminton Court Hire Brisbane", "Badminton Coaching Brisbane"), description, canonical URL and a keyword h1 (PageHero `heading`). Structured data (`src/lib/seo.ts`, `<JsonLd>`): the venue as a SportsActivityLocation with address, hours and areas served; court hire rates as Offers; academy programs; FAQ rich results on Court hire, Academy and Contact; breadcrumbs; and Product data on shop pages. `/sitemap.xml` lists programs and products and is rebuilt hourly; `/robots.txt` keeps the portal out of search. Rankings also depend on things outside the code: verify the domain in Google Search Console and submit the sitemap, complete the Google Business Profile, and collect Google reviews.

### Website photos (admin)

**Admin → Site images** lists every background and page photo on the website (31 slots, grouped by page; the list is in `src/content/site-images.ts`). Upload a photo (JPG, PNG, WebP or AVIF, up to 10 MB) and click Save; the website updates straight away. Remove the photo and save to go back to the original in `public/images`. Photos are stored in the public Supabase bucket `site-images`. Needs `supabase/migrations/0018_site_images.sql`; until it is run the website uses the original photos. Program card photos are changed in Admin → Programs.

## Structure

```
src/
  app/             one folder per page (about, academy, club, contact, court-hire, pro-shop, services, socials)
  components/      Header, Footer, ContactForm and shared UI blocks (ui.tsx)
  content/site.ts  all site content
```

## Logos

Brand logos live in `public/logos/`:

| File | Use on |
|---|---|
| `logo-full-white.png` | dark backgrounds (header, footer) |
| `logo-full-color.png` | light backgrounds |
| `logo-mono-white.png` | photos or brand-red backgrounds |
| `emblem-red.png`, `emblem-white.png` | emblem only |

Use `<Logo variant="dark" | "light" | "mono" />` from `src/components/Logo.tsx`. The browser-tab icon (`src/app/icon.png`), Apple touch icon and social share image (`src/app/opengraph-image.png`) are generated from these.

## Mobile app (installable web app)

The site can be installed on phones as an app (a Progressive Web App), with no app store needed. Visitors open **/app** ("Get the app" in the footer, the mobile menu and the portal) for an **Install** button on Android and desktop Chrome, or step-by-step instructions on iPhone (Safari → Share → Add to Home Screen).

- `src/app/manifest.ts`: app name, colours, icons and home-screen shortcuts (My classes, Enrol, Court hire).
- `public/icons/`: app icons generated from the logo emblem. `src/app/apple-icon.png` is the iPhone home-screen icon.
- `public/sw.js`: service worker. Pages always load from the network, so portal data is never stale; `public/offline.html` is shown when there's no connection. It only runs in production builds.
- "Get the app" links are hidden when the site is already running as the installed app.

Every website update is in the app straight away.

## Term class booking (`/portal/book`)

Term group training and the Advanced Squad are booked in the member portal, following the booking system specification (phase 1):

1. **Child**: pick one of the family's children (their level must be set).
2. **Plan**: plans for the open term, with the price after discounts. Advanced Squad only shows for invited players.
3. **Classes**: filter by day; only classes that suit the child's level and the plan are shown, with places left. The plan fixes how many classes a week (Starter and Foundation 1, Development 2, Performance 3, Elite up to 7). If any chosen class is full, the booking joins the waiting list instead and nothing is charged. When a place frees up (a booking is cancelled or expires, or staff raise the class limit), the longest-waiting booking whose classes all have room is placed automatically: the parent is emailed and it shows on Admin → Today as "Placed from waiting list".
4. **Review & pay**: card (Square, place held 30 minutes), bank transfer or PlayOn voucher (receipt upload).

The server (`create_booking` in `supabase/migrations/0006_booking_system.sql`) recalculates everything: class count, level, invite, duplicates, capacity, and the price snapshot. Sibling discount ($25 for the 2nd child, $50 for the 3rd+, by the order children were added to the family) and early bird ($25 up to the term's deadline) stack, never below $0.

**Staff** (Portal → admin):
- **Terms & classes**: term status (draft → open → closed → archived, only one open), term settings (early bird and sibling amounts), duplicate a term, classes with levels, capacity and invite-only.
- **Plans**: term pricing, classes a week, make-ups, discounts, offered or not, per term. **Term pricing** is either **price per class × number of classes in the term** (the term price updates when you change either, e.g. 9 × $42.50 = $382.50, and parents see the breakdown) or a **fixed term price**. The form shows how many weeks the term has. Existing bookings keep the price they were booked at.
- **Bookings**: open a booking (Review & approve), check the receipt, enter the **amount received** (the full amount approves and confirms the booking and emails the parent; less is saved as part paid), move a waitlisted booking into its classes, and see the full history (audit log).
- **Staff notes** are saved on the child's profile (staff only) from the booking page or the Families page, and shown on both.
- **Families**: each child's level, photo / video consent (parents can't change it once answered), Advanced Squad invites and staff notes.
- **Terms & classes**: the classes table shows who is coming this week (booked, minus children away, plus make-ups) and a **Max kids** box per class.

**Setup:** run `supabase/migrations/0006_booking_system.sql`, then `0007_fill_timetable.sql` and `0008_upgrades_and_credits.sql` , `0009_credit_activity_log.sql`, `0010_cancel_notice_setting.sql`, `0011_student_notes.sql`, `0012_waitlist_autoplace.sql`, `0013_academy_programs.sql`, `0014_late_join_credits.sql`, `0015_plan_price_per_class.sql`, `0016_trial_camp_prices.sql`, `0017_bookable_programs.sql`, `0018_site_images.sql`, `0019_admin_delete_bookings.sql`, `0020_academy_coaches.sql`, `0021_court_rates.sql` and `0022_plan_multiple_programs.sql`, in the Supabase SQL editor (after 0001–0005). It opens Term 1 2027 with the standard plans and nine classes; the Double Term plans are added but not offered.

**Managing a booking** (My bookings → Manage, `/portal/bookings/<id>`):
- **No cancellations or refunds.** Parents can't cancel a booking (only an unfinished card checkout); staff still can from the admin booking page.
- **Upgrade:** move to a bigger plan in the same term, keep the current classes, add the extra ones, and pay only the difference (card once the original payment is approved, otherwise bank transfer or PlayOn with a receipt). The early-bird discount and family position from the original booking are kept.
- **Class credits:** cancel a single class at least the term's **cancellation notice** before it starts (default 24 hours, set in Term settings under Terms & classes), up to the plan's make-up limit per term (2, or none on Starter, set per plan under Plans). Each cancellation gives a credit to book one make-up session in any suitable class with a free place in the same term; a make-up can be changed up to the same notice before it starts. Staff see credits on the booking page and "Upcoming changes" on each class roster.
- **Joining late:** a player booked after the term started gets a class credit for each session of their classes missed before joining (most recent first), up to the same per-term limit (2; none on Starter). They count towards that limit and are used to book make-ups the same way. They are added the first time the parent opens the booking.
- **Unfinished card payments:** a card booking that was not paid shows "Finish payment" on the dashboard. The booking page checks with Square whether the payment went through (and confirms it if so), and offers **Pay by card** (a fresh checkout that keeps the places held another 30 minutes) or **Cancel and book again**.
- **Admin accounts only see admin pages** (Today, Bookings, Plans, Families, Terms & classes, Account). Parent pages (My bookings, Book classes, Trials & camps, Family) send admins to Today, which is where admins land after signing in.
- **Admin → Today** (`/portal/admin/today`): things needing attention (receipts to review, waiting list, card balances owing), today's classes with who is expected, away or coming for a make-up, every booking and parent change made today, and a 7-day overview of absences and make-ups. Parent changes are also listed under Admin → Bookings → **Recent parent changes** and in each booking's history. Parents get a confirmation email for each change; the academy is not emailed about changes.

Not built yet (spec phases 3–5): attendance, reminders, automatic waitlist offers, holiday camp packages.

## Academy enrolment form (`/academy/enrol`)

Now an information page (timetable, plans, term dates, camps). All enrolment happens in the member portal: term classes at `/portal/book`, trial lessons and holiday camps at `/portal/camps` (the original form, moved into the portal). Every "Enrol now" button goes to `/portal/book`. (The text below describes the original form.)

Replaces the Google Form and Google Sheet for term group-training enrolments. Every "Enrol now" button on the site opens it.

**Members only.** Visitors who aren't signed in see "Sign in to enrol", with Sign in / Create an account buttons that bring them back to the form afterwards. Signed-in parents get four steps:

1. **Program**: dropdowns for Program (Kids Group Training / Advanced Squad / Trial Lesson) and Training plan, and preferred sessions (full classes can't be picked; the plan sets the minimum number of sessions a week).
2. **Players**: tick which of the family's saved children to enrol (any number, up to 6 at once), or **Add a child** on the spot. For each child: date of birth, gender, playing level, experience and medical notes. These are pre-filled from last time and saved again. Children who already have an enrolment this term are flagged.
3. **Parent / guardian**: name, mobile, emergency contact and suburb, pre-filled from the account and saved for next time. The email is the account email.
4. **Payment**: one total for the family (worked out on the server), payment method (card via Square / bank transfer / PlayOn / both), bank details with a reference covering all the children, PlayOn voucher number, receipt upload (photos or PDF, up to 5 files of 10 MB each, stored privately), and agreement to the important notes.

**Family discount** is applied automatically. Children already enrolled this term count first, so the next child gets the 2nd-child discount ($25 off) and further children the 3rd-child discount ($50 off), on plans that allow it.

Each child becomes their own enrolment record. Children enrolled together share a **family reference** (e.g. `BB-27T1-K7Q2M`), one card payment, one receipt upload and one confirmation email. The academy inbox gets a notification (`ACADEMY_NOTIFY_EMAIL`, default `admin@badmintonbrisbane.com.au`). Drafts are saved in the browser, so parents can come back to finish.

**Staff** see submissions under **Portal → Enrolments**: filter by status and term, search, view details and receipts, set the enrolment status (New / Confirmed / Waitlisted / Declined / Cancelled) and payment status, add staff notes, optionally email the parent, and **Export CSV** for Excel or Google Sheets.

**Terms and holiday camps** live in `terms` in `src/content/enrolment.ts`: each term has its dates, number of weeks, the holiday camp weeks that follow it, and `open`. Set `open: true` on a term to start taking enrolments for it (more than one can be open; parents then pick the term). Lesson counts in plan descriptions follow the term's weeks. Parents book **School Holiday Camps** on the same form by ticking the weeks; set `campPricePerWeekCents` to show and charge a price, or leave it `null` and staff confirm the price. Also edit the sessions (and whether each is open, limited or full), plans and prices, discounts, bank details and important notes there.

**Setup:** in the Supabase SQL editor, run `supabase/migrations/0002_enrolment_form.sql`, `0003_square_payments.sql`, `0004_members_only_enrolment.sql` and `0005_holiday_camps.sql`, in that order. Together they create the `enrolment_applications` table and the private `enrolment-uploads` storage bucket. They also restrict enrolment to signed-in members (for their own children only) and add the saved parent and child details.

### Card payments with Square

When Square is set up, the payment step offers **Pay by card now** (Visa, Mastercard, Apple Pay, Google Pay):

1. The parent submits the form. The site creates a Square-hosted checkout page for the exact total (calculated on the server) and saves the enrolment with its Square order ID.
2. The parent pays on Square's secure page. Card details never touch this website.
3. Square sends them back to `/academy/enrol/complete`. The server asks Square whether the order was actually paid, then marks the enrolment **Payment verified** and sends the confirmation emails (once).
4. The webhook `/api/square/webhook` does the same check, so payments are recorded even if the parent closes the tab before returning.

Bank transfer and PlayOn still work as before, with receipt upload. Trial lessons have no fixed price yet, so card payment isn't offered for them.

**Setup**

1. Run `supabase/migrations/0003_square_payments.sql` in the Supabase SQL editor.
2. In the [Square Developer Console](https://developer.squareup.com/apps), create an application. From **Credentials**, copy the **Access token** into `SQUARE_ACCESS_TOKEN`. From **Locations**, copy your location ID into `SQUARE_LOCATION_ID`. Start with the **Sandbox** credentials and `SQUARE_ENVIRONMENT=sandbox`, and test with Square's sandbox test cards.
3. Add your Supabase **secret key** (Project Settings → API Keys → Secret keys) as `SUPABASE_SECRET_KEY`. It's used only on the server, to record confirmed payments.
4. Webhook (recommended): in the Square app, open **Webhooks → Subscriptions → Add**. Set the URL to `https://<your domain>/api/square/webhook` and choose the events `payment.created` and `payment.updated`. Put the same URL in `SQUARE_WEBHOOK_URL` and the subscription's **Signature key** in `SQUARE_WEBHOOK_SIGNATURE_KEY`.
5. Add the same variables in Vercel (Settings → Environment Variables) and redeploy. To go live, switch to the **Production** access token and location, and set `SQUARE_ENVIRONMENT=production`.

Staff see "Paid by card" (with the Square payment ID) or "Card payment not completed" on each enrolment. Refunds are done in the Square Dashboard; then set the enrolment's payment status to **Refunded**.

## Academy portal (`/portal`)

Customers create an account, add students (a parent can add several children), browse the open term's classes and enrol, or join the waitlist when a class is full. They can see their enrolments and payment status, and withdraw. Staff with the **admin** role manage terms and classes, see each class roster with parent contact details, mark payments, and withdraw students. When a place frees up (someone withdraws, or capacity is raised), the first person on the waitlist is enrolled automatically and emailed.

There's no online payment: enrolments start as **Awaiting payment** and staff mark them **Paid** (or **No charge**) in the admin roster. Payment wording is `academy.paymentInstructions` in `src/content/site.ts`.

### One-time setup

1. **Create a Supabase project** at https://supabase.com (free tier is fine).
2. **Create the database tables.** In the Supabase dashboard open **SQL Editor**, paste in the contents of `supabase/migrations/0001_academy_portal.sql` and run it. Optionally run `supabase/seed.sql` too, for a sample term with six sample classes (edit or delete them afterwards in the admin page).
3. **Add the keys.** Copy `.env.example` to `.env.local` and fill in `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Supabase: **Connect** button, or **Project Settings → API Keys**). Restart `npm run dev`.
4. **Set the login links.** In Supabase **Authentication → URL Configuration**, set **Site URL** to your site (e.g. `http://localhost:3000` while testing) and add `http://localhost:3000/portal/auth/confirm` (plus your live domain's `/portal/auth/confirm`) under **Redirect URLs**.
5. **Recommended: make email links work in any browser.** In **Authentication → Emails**, edit the templates so the links point at the portal:
   - *Confirm signup*: `{{ .SiteURL }}/portal/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/portal`
   - *Reset password*: `{{ .SiteURL }}/portal/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/portal/reset-password`

   With the default templates, links only work when opened in the same browser the person signed up in.
6. **Make yourself an admin.** Register through `/portal/register`, then in the Supabase SQL editor run:
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```
   The **Admin** tab then appears in the portal.

### "Continue with Google" (optional)

The sign-in and sign-up pages show a **Continue with Google** button once `NEXT_PUBLIC_AUTH_GOOGLE=true` is set in `.env.local`. Turn it on only after this setup, or visitors will see an error page:

1. In [Google Cloud Console](https://console.cloud.google.com), create a project (or use an existing one).
2. **APIs & Services → OAuth consent screen**: set it up as **External**, with the app name "Brisbane Badminton", your support email and your logo.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**, type **Web application**. Under **Authorised redirect URIs** add your Supabase callback URL, shown in Supabase under **Authentication → Sign In / Providers → Google** (it looks like `https://<project-ref>.supabase.co/auth/v1/callback`).
4. Copy the **Client ID** and **Client secret** into Supabase **Authentication → Sign In / Providers → Google**, enable it and save.
5. Add `NEXT_PUBLIC_AUTH_GOOGLE=true` to `.env.local` and restart `npm run dev`.

A mobile number is required. Parents without one (for example, people who signed up with Google, which doesn't share it) see only an "Add your mobile number" form on the dashboard until they save one, and the other parent pages redirect there.

### Emails

- **Sign-up confirmation and password reset** emails are sent by Supabase. Its built-in sender is limited to a few emails per hour, so before going live set up custom SMTP under **Authentication → Emails → SMTP Settings** (use `smtp.gmail.com`, port 465, with the same Google account and app password, or Resend's SMTP).
- **Payment approved** emails go to the parent when an admin records the payment on a booking (full amount: "Payment approved", part payment: "Payment received"). After approving, the admin message says whether the email was sent, or why not.
- **Enrolment, waitlist and "a place opened up"** emails are sent by the site through **Google Workspace** or [Resend](https://resend.com):
  - **Google Workspace** (used when set): `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER` (the sending account, e.g. academy@badmintonbrisbane.com.au) and `SMTP_PASS` (an [app password](https://myaccount.google.com/apppasswords) for that account; it needs 2-Step Verification). `EMAIL_FROM` must be that account or one of its aliases. Sent emails appear in the account's Sent folder. Limit: about 2,000 a day.
  - **Resend**: `RESEND_API_KEY` and `EMAIL_FROM` (an address on a domain verified in Resend).
  - With neither, emails are printed in the server log instead.

### How it's built

- `supabase/migrations/0001_academy_portal.sql`: tables, row level security (customers only ever see their own students and enrolments) and the `enrol_student` / `withdraw_enrolment` / `promote_waitlist` functions, which lock the class so two people can't take the last place at once.
- `src/app/portal/`: pages; `actions.ts`, `auth-actions.ts` and `admin/actions.ts` are the server actions.
- `src/proxy.ts`: keeps the login session fresh on portal pages.
- `src/lib/email.ts`: email templates.

## Chat assistant ("Birdie")

A chat button in the bottom-right corner of every page opens **Birdie**, an AI assistant that answers visitor questions about the venue.

- **Answers come from the site content.** The assistant's instructions are built from `src/content/site.ts` (`src/lib/assistant.ts`), so updating the site content updates what Birdie knows. It is told not to guess prices, times or details that aren't listed, and to point people to WhatsApp or the phone number instead.
- **AI replies need an Anthropic API key.** Copy `.env.example` to `.env.local` and set `ANTHROPIC_API_KEY` (get one at https://console.anthropic.com), then restart `npm run dev`. On Vercel, add the same variable under Project → Settings → Environment Variables.
- **Without a key** the chat still works using simple built-in answers for common questions (hours, prices, location, academy, club, etc.).
- **Limits:** 20 questions per visitor per browser tab (shown as the counter), 800 characters per message, and a per-IP rate limit on `/api/chat`.
- **Model:** Claude Opus 5.5 at low effort, with prompt caching on the instructions and automatic fallback to another model if a reply is declined. Change these in `src/app/api/chat/route.ts`; the name, welcome message, quick replies and limits are in `src/lib/assistant-config.ts`.

## Contact form

The form on `/contact` currently opens the visitor's email app with the message pre-filled. To receive messages directly, swap it for a form service (Fillout, Formspree, etc.) or a Next.js route handler.
