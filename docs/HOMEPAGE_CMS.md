# Homepage CMS

Migration: 8e1d7a9f203b → 9b7f32e61c04.

Use /admin/homepage with the existing staff sign-in and MFA flow.
Super admins receive homepage.read, homepage.manage and homepage.publish.
Only published configurations are served by the public homepage API; drafts are
private. Visibility toggles hide already-published content from the UI, but are
not a confidentiality feature: do not put confidential material in a published
configuration, even inside a disabled section.

The editor supports 12 sections, with the hero fixed first. Other sections can
be reordered and hidden. Save draft, preview, then publish; a stale revision is
rejected rather than overwriting another staff member's saved changes. Discard
restores the last published configuration. Revision numbers are for concurrency,
not a full revision history.

Featured trips and group membership remain in Navigation & groups. The CMS sets
their headings, display limits, visibility, and order. Only published packages
come from the public navigation API. Destination links are tied to group IDs.
Traveller moments and inspiration support photos and optional HTTPS or local
links. Full video upload, blog authoring, and automated Instagram feeds are not
part of this module.

Images can use bundled assets or uploaded media. Uploads use existing image
processing: JPG, PNG or WebP, up to 15 MiB input, 2400 px output, 4 MiB maximum.
Objects are stored in the existing private bucket at homepage/<uuid>.webp.
Public reads are restricted by RLS to image IDs referenced in the published
configuration. The admin media library is capped at 200 images. Remove image
references from the saved draft and published page before deleting an asset.
If a storage deletion fails or a database commit has uncertain outcome, an
unreferenced object may remain in storage; it is not publicly served. Review
storage warnings and reconcile orphan objects before deleting them manually.
Database downgrade removes metadata, not external objects.

Initial content retains the hero, existing group-derived package listings,
destination images, travel arrangement and FAQ structure. Unverified demo
statistics, ratings, affiliations, article headlines and video thumbnails
are not seeded as published company facts. Add verified material via the CMS.
Promotion expiry uses a timezone-aware timestamp; editor displays Nepal time.

## Verification

From backend with virtual environment active:

    python -m ruff check app tests scripts migrations --fix
    python -m ruff format app tests scripts migrations
    python -m ruff check app tests scripts migrations
    python -m alembic upgrade 8e1d7a9f203b:9b7f32e61c04 --sql
    python -m alembic upgrade head
    python -m alembic current
    python -m alembic check
    python -m scripts.verify_homepage_security
    python -m pytest -q

From frontend with dev server stopped:

    npm run lint
    npm run build
    npx tsc --noEmit

Manual checks: edit headline and save; public headline must remain unchanged
until publishing. Preview unsaved content, publish after saving, reload public
homepage, reorder sections, upload an image and ensure the public image URL is
404 until publication, confirm deleting a published image is denied, replace
and publish then delete old unreferenced image, enable a promotion and check
expiry. Check the existing package navigation and mobile layout. No new
dependencies or environment variables are required; the existing storage
credentials must allow the new homepage/ prefix in the private bucket.

## Homepage visual refresh

Ratings & trust now includes an independent ratings strip directly below the hero.
Enter verified traveller totals, Google, Facebook and Tripadvisor scores and review
counts, plus HTTPS profile links. Missing figures are omitted; no competitor or
demo ratings are shown. The strip can be hidden independently of trust benefits.
The optional review summary is stored in the existing JSONB configuration, so no
new database migration is required. Existing draft/published configurations
continue to work. Save and publish to make the new values public.
Package cards still use live published prices, actual gallery images and durations.
Package-level review scores are not generated or inferred from platform ratings.
