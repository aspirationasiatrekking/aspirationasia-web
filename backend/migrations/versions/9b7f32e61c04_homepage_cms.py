"""Versioned homepage CMS and private media library."""

import json
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "9b7f32e61c04"
down_revision: str | Sequence[str] | None = "8e1d7a9f203b"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Frozen migration seed. No unverified demo statistics or ratings.
INITIAL = json.loads(r"""{
  "sections": [
    {
      "key": "hero",
      "title": "Hero",
      "enabled": true,
      "limit": 6
    },
    {
      "key": "featured",
      "title": "Featured trips",
      "enabled": true,
      "limit": 6
    },
    {
      "key": "promotion",
      "title": "Special offers",
      "enabled": false,
      "limit": 6
    },
    {
      "key": "trust",
      "title": "Why travel with us",
      "enabled": true,
      "limit": 6
    },
    {
      "key": "destinations",
      "title": "Explore destinations",
      "enabled": true,
      "limit": 6
    },
    {
      "key": "groups",
      "title": "Browse by destination",
      "enabled": true,
      "limit": 6
    },
    {
      "key": "latest",
      "title": "Latest trips",
      "enabled": true,
      "limit": 6
    },
    {
      "key": "arrangement",
      "title": "Travel arrangements",
      "enabled": true,
      "limit": 6
    },
    {
      "key": "moments",
      "title": "Traveller moments",
      "enabled": false,
      "limit": 6
    },
    {
      "key": "inspiration",
      "title": "Travel inspiration",
      "enabled": false,
      "limit": 6
    },
    {
      "key": "faq",
      "title": "Frequently asked questions",
      "enabled": true,
      "limit": 6
    },
    {
      "key": "affiliations",
      "title": "Our affiliations & memberships",
      "enabled": false,
      "limit": 6
    }
  ],
  "hero": {
    "headline": "Travel {weekday} is here",
    "description": "Discover top Asia tours and treks. Explore our latest travel deals.",
    "image": "/images/hero/homepage-hero.jpg"
  },
  "promotion": {
    "title": "Special travel offers",
    "description": "",
    "image": "",
    "button_label": "Explore trips",
    "href": "/trips",
    "ends_at": null
  },
  "trust": [
    {
      "title": "Local expertise",
      "description": "Explore with a local travel team.",
      "image": "",
      "href": ""
    },
    {
      "title": "Tailored itineraries",
      "description": "Plan a trip around your interests.",
      "image": "",
      "href": ""
    },
    {
      "title": "Travel assistance",
      "description": "Contact our team for trip information.",
      "image": "",
      "href": ""
    }
  ],
  "destinations": [
    {
      "group_id": "nepal-trekking",
      "title": "Nepal Trekking",
      "image": "/images/destinations/nepal.jfif"
    },
    {
      "group_id": "nepal-tours",
      "title": "Nepal Tours",
      "image": "/images/destinations/nepal.jfif"
    },
    {
      "group_id": "mt-kailash",
      "title": "Mt. Kailash",
      "image": "/images/destinations/kailas.jfif"
    },
    {
      "group_id": "bhutan",
      "title": "Bhutan",
      "image": "/images/destinations/bhutan.jfif"
    },
    {
      "group_id": "tibet",
      "title": "Tibet",
      "image": "/images/destinations/tibet.jfif"
    }
  ],
  "arrangement": {
    "title": "Get Best Travel Arrangement",
    "description": "Experience seamless adventures with our expert local team.",
    "benefits": [
      "Customized Travel Plans",
      "Experienced Local Guides",
      "Safe & Comfortable Travel",
      "Travel Support"
    ],
    "trust_title": "Your travel partner",
    "trust_description": "Discover the Himalayas with Aspiration Asia.",
    "image": "/images/about/trekking-team.jpg"
  },
  "moments": [],
  "inspiration": [],
  "affiliations": [],
  "faqs": [
    {
      "question": "What is the best time to trek in Nepal?",
      "answer": "Spring (March to May) and autumn (September to November) are generally the most popular trekking seasons. The ideal season depends on your destination and itinerary."
    },
    {
      "question": "Do I need previous trekking experience?",
      "answer": "Requirements depend on the difficulty, altitude and duration of your chosen adventure."
    },
    {
      "question": "How do I book a trip?",
      "answer": "Contact our reservations team to discuss your preferred package, available dates and booking requirements."
    },
    {
      "question": "Do I need travel insurance?",
      "answer": "We recommend suitable travel insurance that covers your planned activities, medical emergencies and high-altitude evacuation where applicable."
    },
    {
      "question": "Can I customize my trekking itinerary?",
      "answer": "Contact our travel team to discuss your preferred destinations, travel dates and group size."
    },
    {
      "question": "What should I pack for my trek?",
      "answer": "Packing requirements depend on your destination, season and trek difficulty. Ask our team for the appropriate packing list."
    }
  ]
}""")


def upgrade() -> None:
    op.create_table(
        "homepage",
        sa.Column("id", sa.Integer(), nullable=False, autoincrement=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("published_version", sa.Integer(), nullable=False),
        sa.Column("draft", postgresql.JSONB(), nullable=False),
        sa.Column("published", postgresql.JSONB(), nullable=False),
        sa.Column(
            "published_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_homepage")),
        sa.CheckConstraint("id = 1", name=op.f("ck_homepage_singleton")),
        sa.CheckConstraint(
            "version >= 1 AND published_version BETWEEN 1 AND version",
            name=op.f("ck_homepage_version"),
        ),
        sa.CheckConstraint(
            "jsonb_typeof(draft) = 'object' AND jsonb_typeof(published) = 'object'",
            name=op.f("ck_homepage_objects"),
        ),
        sa.CheckConstraint(
            "octet_length(draft::text) <= 262144 AND octet_length(published::text) <= 262144",
            name=op.f("ck_homepage_size"),
        ),
        schema="app",
    )
    encoded = json.dumps(INITIAL).replace("'", "''")
    op.execute(
        "INSERT INTO app.homepage (id, version, published_version, draft, published) VALUES (1, 1, 1, '"
        + encoded
        + "'::jsonb, '"
        + encoded
        + "'::jsonb)"
    )
    op.create_table(
        "homepage_media",
        sa.Column(
            "id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False
        ),
        sa.Column("width", sa.Integer(), nullable=False),
        sa.Column("height", sa.Integer(), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_homepage_media")),
        sa.CheckConstraint(
            "width > 0 AND height > 0", name=op.f("ck_homepage_media_dimensions")
        ),
        sa.CheckConstraint(
            "size_bytes BETWEEN 1 AND 4194304", name=op.f("ck_homepage_media_size")
        ),
        schema="app",
    )
    for table in ("homepage", "homepage_media"):
        op.execute(f"ALTER TABLE app.{table} ENABLE ROW LEVEL SECURITY")
        op.execute(
            f"REVOKE ALL ON app.{table} FROM PUBLIC, anon, authenticated, service_role, aspiration_app, aspiration_staff"
        )
        op.execute(f"GRANT SELECT ON app.{table} TO aspiration_staff")
        op.execute(
            f"CREATE POLICY {table}_staff_read ON app.{table} FOR SELECT TO aspiration_staff USING (true)"
        )
    op.execute(
        "GRANT SELECT (id, published, published_version, published_at) ON app.homepage TO aspiration_app"
    )
    op.execute(
        "CREATE POLICY homepage_public_read ON app.homepage FOR SELECT TO aspiration_app USING (id = 1)"
    )
    op.execute(
        "GRANT UPDATE (draft, version, published, published_version, published_at) ON app.homepage TO aspiration_staff"
    )
    op.execute(
        "CREATE POLICY homepage_staff_update ON app.homepage FOR UPDATE TO aspiration_staff USING (id = 1) WITH CHECK (id = 1)"
    )
    op.execute(
        "GRANT INSERT (id, width, height, size_bytes), DELETE ON app.homepage_media TO aspiration_staff"
    )
    op.execute(
        "CREATE POLICY homepage_media_staff_insert ON app.homepage_media FOR INSERT TO aspiration_staff WITH CHECK (true)"
    )
    op.execute("""
        CREATE POLICY homepage_media_staff_delete ON app.homepage_media
        FOR DELETE TO aspiration_staff USING (
            NOT EXISTS (SELECT 1 FROM app.homepage h WHERE h.id = 1
                AND (jsonb_path_exists(h.published, '$.**.image ? (@ == $ref)',
                    jsonb_build_object('ref', homepage_media.id::text))
                OR jsonb_path_exists(h.draft, '$.**.image ? (@ == $ref)',
                    jsonb_build_object('ref', homepage_media.id::text))))
        )
    """)
    op.execute("GRANT SELECT ON app.homepage_media TO aspiration_app")
    op.execute("""
        CREATE POLICY homepage_media_public_read ON app.homepage_media
        FOR SELECT TO aspiration_app USING (
            EXISTS (SELECT 1 FROM app.homepage h WHERE h.id = 1
                AND jsonb_path_exists(h.published, '$.**.image ? (@ == $ref)',
                    jsonb_build_object('ref', homepage_media.id::text)))
        )
    """)
    op.execute("""
        INSERT INTO app.permissions (code, name, description) VALUES
        ('homepage.read', 'View homepage CMS', 'Read homepage draft and media.'),
        ('homepage.manage', 'Edit homepage CMS', 'Save homepage drafts and media.'),
        ('homepage.publish', 'Publish homepage', 'Publish a saved homepage draft.')
    """)
    op.execute("""
        INSERT INTO app.role_permissions (role_id, permission_code)
        SELECT r.id, p.code FROM app.roles r CROSS JOIN app.permissions p
        WHERE r.code = 'super_admin' AND p.code IN ('homepage.read', 'homepage.manage', 'homepage.publish')
    """)


def downgrade() -> None:
    op.execute(
        "DELETE FROM app.role_permissions WHERE permission_code IN ('homepage.read', 'homepage.manage', 'homepage.publish')"
    )
    op.execute(
        "DELETE FROM app.permissions WHERE code IN ('homepage.read', 'homepage.manage', 'homepage.publish')"
    )
    op.drop_table("homepage_media", schema="app")
    op.drop_table("homepage", schema="app")
