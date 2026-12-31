"""Versioned website navigation and featured packages."""

import json
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "8e1d7a9f203b"
down_revision: str | Sequence[str] | None = "67ca30f18b92"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "site_navigation",
        sa.Column("id", sa.Integer(), autoincrement=False, nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_site_navigation")),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("config", postgresql.JSONB(), nullable=False),
        sa.CheckConstraint("id = 1", name=op.f("ck_site_navigation_singleton")),
        sa.CheckConstraint("version >= 1", name=op.f("ck_site_navigation_version")),
        sa.CheckConstraint(
            "jsonb_typeof(config) = 'object'", name=op.f("ck_site_navigation_object")
        ),
        sa.CheckConstraint(
            "octet_length(config::text) <= 262144", name=op.f("ck_site_navigation_size")
        ),
        schema="app",
    )
    groups = [
        {"id": key, "label": label, "enabled": True, "package_ids": [], "subgroups": []}
        for key, label in [
            ("nepal-trekking", "Nepal Trekking"),
            ("nepal-tours", "Nepal Tours"),
            ("mt-kailash", "Mt. Kailash"),
            ("bhutan", "Bhutan"),
            ("tibet", "Tibet"),
        ]
    ]
    for index, labels in enumerate(
        [
            ["Everest Region", "Annapurna Region", "Langtang Region", "Manaslu Region"],
            ["Cultural Tours", "Adventure Tours", "Wildlife Tours"],
        ]
    ):
        groups[index]["subgroups"] = [
            {
                "id": f"00000000-0000-4000-8000-{index * 100 + i + 1:012d}",
                "label": label,
                "package_ids": [],
            }
            for i, label in enumerate(labels)
        ]
    config = json.dumps({"groups": groups, "featured_ids": []})
    op.execute(
        "INSERT INTO app.site_navigation (id, version, config) VALUES (1, 1, '"
        + config
        + "'::jsonb)"
    )
    op.execute("ALTER TABLE app.site_navigation ENABLE ROW LEVEL SECURITY")
    op.execute(
        "REVOKE ALL ON app.site_navigation FROM PUBLIC, anon, authenticated, service_role, aspiration_app, aspiration_staff"
    )
    op.execute(
        "GRANT SELECT, UPDATE (version, config) ON app.site_navigation TO aspiration_staff"
    )
    op.execute(
        "CREATE POLICY navigation_staff_read ON app.site_navigation FOR SELECT TO aspiration_staff USING (true)"
    )
    op.execute(
        "CREATE POLICY navigation_staff_update ON app.site_navigation FOR UPDATE TO aspiration_staff USING (id = 1) WITH CHECK (id = 1)"
    )

    # Public callers never get the raw configuration or hidden/draft assignments.
    # Explicit status checks are required because this function runs as its owner.
    op.execute("""
        CREATE FUNCTION app.public_navigation() RETURNS jsonb
        LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
        AS $$
        SELECT jsonb_build_object(
            'groups', COALESCE((
                SELECT jsonb_agg(jsonb_build_object(
                    'id', g.value->'id', 'label', g.value->'label',
                    'enabled', true,
                    'package_ids', COALESCE((
                        SELECT jsonb_agg(a.value ORDER BY a.ord)
                        FROM jsonb_array_elements_text(g.value->'package_ids') WITH ORDINALITY a(value, ord)
                        JOIN app.packages p ON p.id::text = a.value AND p.status = 'published'
                    ), '[]'::jsonb),
                    'subgroups', COALESCE((
                        SELECT jsonb_agg(jsonb_build_object(
                            'id', s.value->'id', 'label', s.value->'label',
                            'package_ids', COALESCE((
                                SELECT jsonb_agg(a.value ORDER BY a.ord)
                                FROM jsonb_array_elements_text(s.value->'package_ids') WITH ORDINALITY a(value, ord)
                                JOIN app.packages p ON p.id::text = a.value AND p.status = 'published'
                            ), '[]'::jsonb)
                        ) ORDER BY s.ord)
                        FROM jsonb_array_elements(g.value->'subgroups') WITH ORDINALITY s(value, ord)
                    ), '[]'::jsonb)
                ) ORDER BY g.ord)
                FROM jsonb_array_elements(n.config->'groups') WITH ORDINALITY g(value, ord)
                WHERE g.value->'enabled' = 'true'::jsonb
            ), '[]'::jsonb),
            'featured_ids', COALESCE((
                SELECT jsonb_agg(a.value ORDER BY a.ord)
                FROM jsonb_array_elements_text(n.config->'featured_ids') WITH ORDINALITY a(value, ord)
                JOIN app.packages p ON p.id::text = a.value AND p.status = 'published'
            ), '[]'::jsonb)
        )
        FROM app.site_navigation n WHERE n.id = 1
        $$
    """)
    op.execute(
        "REVOKE ALL ON FUNCTION app.public_navigation() FROM PUBLIC, anon, authenticated, service_role, aspiration_app, aspiration_staff"
    )
    op.execute("GRANT EXECUTE ON FUNCTION app.public_navigation() TO aspiration_app")
    op.execute("""
        INSERT INTO app.permissions (code, name, description) VALUES
        ('navigation.read', 'View navigation', 'Read website navigation configuration.'),
        ('navigation.manage', 'Manage navigation', 'Change website navigation and featured packages.')
    """)
    op.execute("""
        INSERT INTO app.role_permissions (role_id, permission_code)
        SELECT r.id, p.code FROM app.roles r CROSS JOIN app.permissions p
        WHERE r.code = 'super_admin' AND p.code IN ('navigation.read', 'navigation.manage')
    """)


def downgrade() -> None:
    op.execute(
        "DELETE FROM app.role_permissions WHERE permission_code IN ('navigation.read', 'navigation.manage')"
    )
    op.execute(
        "DELETE FROM app.permissions WHERE code IN ('navigation.read', 'navigation.manage')"
    )
    op.execute("DROP FUNCTION app.public_navigation()")
    op.drop_table("site_navigation", schema="app")
