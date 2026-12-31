# Departure manager and customer portal

## Install

1. Stop the development servers. Back up the database and review the migration SQL.
2. Apply the patch; in backend run Ruff, pytest, and Alembic offline SQL for
   d4c8f0e1a2b3:f51a28bc902d before running upgrade head.
3. In Supabase SQL Editor as postgres, execute the entire
   backend/sql/setup_customer_portal_guard.sql file. This is separate because
   the migration role must not have access to Supabase's auth tables.
4. Run python -m scripts.verify_operations_security and python -m alembic check.
5. Run frontend lint, build and TypeScript checks; restart both servers.

## Customer authentication

Use the existing Supabase project and publishable key. No service-role key is
needed. In Authentication settings, enable email/password signup and **require
email confirmation**. Set the Site URL and explicitly allow the confirmation
redirect http://localhost:3000/account/callback for local development, plus the
exact production HTTPS origin and /account/callback when deployed. Configure
custom SMTP and test email delivery before making customer signup public.
Set the existing ADMIN_APP_ORIGIN to the exact website origin (without trailing
slash); the application currently uses the same origin for staff and public pages.

The customer browser and server use a distinct auth cookie from staff. The API
validates the signed JWT, current session, confirmed email, ban state and
non-staff identity. The customer portal shows only the authenticated, verified
email's request/booking summaries, up to 100 of each, without internal notes or
other CRM contact data. Staff must verify contact details when accepting requests
or creating manual reservations. Existing bookings are matched by email, not
name or phone; incorrect CRM email assignments could show booking summaries to
the address owner. Correct these before launching. Saved profile details belong
to the customer's Auth UUID; changing the verified email after saving a profile
requires support. No staff privilege is granted by registration.

## Reservation abuse protection

A draft and selected date/group are stored in sessionStorage for up to 24 hours
in the current tab. After success contact details are removed and a per-trip
receipt (reference, date, group) is retained in localStorage for 24 hours.
Reloading or selecting another date does not permit another submission in that
browser while the receipt is active. Guests can use WhatsApp to request changes.
Server-side guards independently disallow a duplicate pending request for that
package by normalized email or phone, including if the date changes. Existing
global and email rate limits are retained; phone is also limited. Browser
storage is not a security boundary.

For production configure Cloudflare Turnstile:
- frontend .env.local: NEXT_PUBLIC_TURNSTILE_SITE_KEY (public key).
- Backend process environment: TURNSTILE_SECRET_KEY (secret, never expose to
  browser), TURNSTILE_EXPECTED_HOSTNAME (exact hostname without scheme or port),
  TURNSTILE_REQUIRED=true. Set these in the deployment environment, not the
  existing strict backend .env file. Restart after changing settings.
- Configure the Turnstile widget for the exact hostname. Action is reservation.
- Configure per-IP rate limiting at the trusted reverse proxy/edge as well.
- Local development can leave Turnstile unset; APP_ENV=production fails closed without the secret; this is not sufficient for
  internet-facing production. Turnstile is bot mitigation, not identity proof.

## Departures

Bookings & reservations > Departures is now the operational dashboard. Select
a published package, add a date, total seats, status, optional public note.
Open = fixed date accepting enquiries. Guaranteed = operator commits to the
trip running regardless of ordinary minimum group size; optional. Closed/sold
out and cancelled reject new requests. Seat capacity and status save atomically
without returning a published package to draft. A date is sold out on the
website when confirmed seats reach the configured capacity. Only confirmed,
in-progress, and completed fixed bookings consume seats. Pending requests are
not a seat reservation. Calendar refreshes on focus and every 30 seconds.
Existing unconfigured dates remain visible, but cannot confirm fixed bookings
until capacity is set. Editing a date changes capacity/status, not its identity.
Historical dates remain visible; only today/future dates may be edited. The
existing maximum of 100 dates per package remains. The DB prevents removing a
capacity-managed date via the draft editor. Cancel bookings before cancelling a
departure with occupied seats. No payment gateway or automatic payment status
is added by this patch.

## Manual verification

- Create a future departure in the central screen with four seats. Keep package published.
- Verify four seats in public calendar. Confirm three travellers; then attempt a
  second group of two (should reject), cancel first booking, verify seats return.
- Try to reduce capacity below confirmed seats and cancel a departure with
  confirmed seats; both should reject. Test date creation by a read-only employee.
- Fill public form, refresh, change date; draft should remain. Verify contact
  and nationality are mandatory. Submit one request, refresh and change date;
  only the receipt, WhatsApp and account links should remain.
- Sign up with your own test email, confirm using email, sign in. Request history
  should be visible only for that verified address. Save contact details and
  open a different trip's reservation form; saved details should prefill.
- Sign out from the customer portal and check that admin login is independent.
- With another confirmed customer account, verify the first customer's
  request/booking history is not visible.
