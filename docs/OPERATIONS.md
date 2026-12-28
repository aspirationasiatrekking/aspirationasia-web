# Employee, customer and reservation operations

This patch is based on source snapshot 8f6a91653191aa95869465b19aaca7fa159b4e03.
It preserves the existing package editor, homepage CMS, website and MFA flow.

## Install and verify (development/staging first)

From the repository root, stop the running servers, check git status and commit
or back up any unrelated work. Back up the database before migrating. From backend:

    .\.venv\Scripts\Activate.ps1
    python -m ruff check app tests scripts migrations --fix
    python -m ruff format app tests scripts migrations
    python -m ruff check app tests scripts migrations
    python -m alembic current
    python -m alembic upgrade 9b7f32e61c04:d4c8f0e1a2b3 --sql

Review SQL. The new revision must follow 9b7f32e61c04. Then:

    python -m alembic upgrade head
    python -m alembic current
    python -m alembic check

Open **Supabase SQL Editor** as the database owner (postgres). Paste and run
the entire file `backend/sql/setup_staff_operations_guard.sql`. It adds an
identity check and upgrades the existing staff-session function to honor access
cutoffs when employees are linked, disabled, re-enabled or change roles.
Do not skip it. No new environment secret or service-role key is needed.
Then, still in backend:

    python -m scripts.verify_operations_security
    python -m pytest -q
    python -m pip check

From frontend (stop dev server before production build):

    Remove-Item -Recurse -Force .next -ErrorAction SilentlyContinue
    npm run lint
    npm run build
    npx tsc --noEmit

Use the existing env variables (including ADMIN_APP_ORIGIN equal to the browser
origin, API_BASE_URL ending /api/v1 and ADMIN_API_BASE_URL without /api/v1).
Start backend with python -m uvicorn app.main:app --reload and frontend with
npm run dev in separate terminals. Sign out and back in to refresh permissions.

## Employees

Super admin can list employees, link verified Supabase Auth users, assign a
single role, disable and re-enable access. Existing super admins and the current
account cannot be modified in this editor. Current sessions of modified employees
are rejected on subsequent API requests, even if the account is re-enabled.
New login and MFA verification are required. Already-running requests cannot be
retroactively cancelled.

Roles:
- Employee: existing restricted role.
- Operations Manager / Sales Agent: packages read; customers and bookings read/write.
- Content Editor: package drafts, navigation and homepage drafts; no package publication or booking/PII access.
- Accountant: customers/bookings read only; no mutation or staff management.
- Super Admin: protected, full existing rights plus new permissions.

To onboard with no privileged Auth key in the app:

1. In Supabase Authentication > URL Configuration, set Site URL to the real
   application origin (localhost:3000 in development). Configure allowed URLs
   appropriately.
2. In Authentication > Email Templates > Invite user, ensure the invitation
   link points to the activation page, using the token hash. For example:
   `<a href="{{ .SiteURL }}/admin/activate?token_hash={{ .TokenHash }}">Activate account</a>`
   This changes the project's invite email template. If the project shares
   invites with other applications, coordinate first.
3. Invite a test employee in Authentication > Users. The employee should open
   the email in their own private browser, set a unique password of at least
   12 characters, and finish account activation.
4. Copy the confirmed user's UUID from the Users screen. In Admin > Employees,
   Link employee, enter the exact verified email, UUID, display name and role.
5. Have them sign in and complete existing MFA enrollment. Test each role.
   Test disabling while signed in, and re-enabling followed by fresh login.

Email delivery, password reset and Auth account deletion remain in Supabase.
This editor manages application access, not Supabase Auth account deletion.

## Separate Super Admin assignment and password recovery

The ordinary employee form and `RoleCode` deliberately remain limited to
non-Super-Admin roles. A separate Super Admin assignment action is shown only
when the backend confirms that the signed-in, active Super Admin has
`staff.read`, `staff.manage` and `roles.manage`. The endpoint also requires the
existing verified `aal2` JWT and active, non-revoked session. It accepts only an
Auth user ID, confirmed email and display name; it never accepts a role value.

The database operation validates the target against `auth.users` in the same
Supabase database/project as the active staff session, serializes assignments
with employee linking, rejects duplicate Auth IDs or emails, and atomically
creates the staff account, assigns exactly `super_admin`, and writes an audit
record. It does not update existing Super Admin accounts. The ordinary
`app.manage_employee` function remains unchanged and cannot assign that role.
Role changes/removal of Super Admin are not provided; preserve at least one
Super Admin before considering future role-management operations. The existing
account owner remains Super Admin for this change; the possible later IT Admin
demotion is intentionally not implemented.

Before enabling recovery in Supabase, allow the exact production application
URL ending in `/admin/recover` in Auth URL Configuration. Configure the
Password Recovery email template to link
`{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=recovery`; `RedirectTo` uses
the allow-listed URL supplied to Supabase's recovery request. The client
consumes that token once, removes it from browser history, sets a new password,
and requests global session revocation. Invalid, expired, or reused links
cannot set a password. Public responses do not disclose whether an email
belongs to an Auth user. Password recovery does not link a staff account or
assign a role; the existing `aal2` and active-session checks still gate all
staff endpoints.

For the CEO's already-existing confirmed Auth account:

1. Do not invite or create another Auth user. Use **Forgot your password?** on
   `/admin/login` and enter the existing Auth email to send a recovery email.
   The CEO must set a new private password directly through that one-time link;
   never share, copy, or store the password or recovery URL.
2. The CEO signs in with the new password and completes MFA enrollment or
   verification. This alone does not grant application staff access.
3. An eligible existing Super Admin opens Employees > Assign Super Admin,
   reviews the exact Auth email and UUID, and confirms the action. The database
   independently verifies the identity and does not alter the existing
   Super Admin account.

Deployments must apply migration `e6f4a1b29d07` and run the updated
`backend/sql/setup_staff_operations_guard.sql` as the database owner before
using this operation. This task did not run either against a database or
trigger a production recovery email.

## Customer and booking workflow

Website: open a published trip, select a departure and group size, click
Request reservation, enter contact information and send. A pending request is
saved in a private inbox with a reference. It does not reserve seats, create a
confirmed booking, take payment or automatically send email. Repeating an
identical submission ID is idempotent. Staff must contact and verify the sender,
then accept in Bookings > Website requests. Acceptance matches the normalized
email against existing customers (does not overwrite their information), or
creates a customer automatically. The same transaction creates a pending
booking and marks the request accepted.

WhatsApp/phone/email/walk-in/agency: create or select the customer, go to
Bookings > New booking, select the published package, start date, people, source
and notes. Existing package prices are used server-side; an unmatched tier
requires a quote. Custom quote changes require a reason. Package title, dates,
currency and per-person price are snapshotted for the booking. To change package,
dates or people, cancel the pending/confirmed booking and make a replacement.

Fixed departure: use Departure capacity to set total seats for the exact date
already listed in the package. Confirmation requires capacity; pending bookings
do not consume seats. Confirmed/in-progress/completed fixed bookings count
towards capacity. Cancellation releases seats for a confirmed booking.
Private trips do not require a fixed capacity entry. Past dates are rejected
using Nepal time. Public calendar is still indicative; confirmed availability
is enforced on the backend, not served as real-time inventory in the calendar.

Pending -> confirmed or cancelled; confirmed -> in progress or cancelled;
in progress -> completed. Confirm requires a price and non-past start;
starting and completing require the appropriate travel date. Completed and
cancelled records are retained. The dashboard displays live operational counts
and top packages by confirmed/in-progress/completed reservation count, not paid
revenue. Actual payment collection, refunds, invoicing and currency conversion
are future work.

## Manual acceptance checklist

- Verify existing super admin login and MFA; check content editor cannot access
  customer/booking/staff APIs; check accountant cannot mutate.
- Create two test customers with same email in different casing; second rejected.
- Pick a published package with a fixed departure and configure 3 seats.
  Create pending bookings of 2 and 2 travellers; confirm first, second must fail.
  Cancel first; confirm second. Capacity must never drop below confirmed seats.
- Test invalid/past dates and sold-out/cancelled departures.
- Test public website request; check no confirmation/payment is implied.
  Accept after verifying contact; customer and booking appear; second acceptance fails.
- Check existing customer matching does not overwrite contact details.
- Verify customer history and dashboard update. No personal data visible via public routes.
- Run concurrent confirmation testing in staging before real customers.
- Review consent/privacy notices, retention, staff access and audit requirements
  before production. Public intake has database throttling (3/email/hour and
  100/hour overall) but needs edge rate limiting/bot mitigation before public launch.
- Do not add real customer data until database, frontend and end-to-end verification pass.

## Rollback

Prefer a backup restore or a forward fix. Downgrade destroys operational
records and role assignments. If exclusively using test data and rollback is
approved, run `backend/sql/restore_staff_session_guard.sql` as postgres first,
then downgrade to `9b7f32e61c04`. Existing staff accounts linked during testing
remain; manually review/remove their access. Restore the invite template if changed.
