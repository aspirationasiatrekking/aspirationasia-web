from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    String,
    Text,
    Uuid,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Role(Base):
    __tablename__ = "roles"

    __table_args__ = (
        CheckConstraint(
            "code ~ '^[a-z][a-z0-9_]*$'",
            name="valid_code",
        ),
        CheckConstraint(
            "char_length(btrim(name)) > 0",
            name="name_not_empty",
        ),
    )

    id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        server_default=func.gen_random_uuid(),
    )

    code: Mapped[str] = mapped_column(
        String(80),
        nullable=False,
        unique=True,
    )

    name: Mapped[str] = mapped_column(
        String(120),
        nullable=False,
    )

    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )

    is_system: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default=text("false"),
    )

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default=text("true"),
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )


class Permission(Base):
    __tablename__ = "permissions"

    __table_args__ = (
        CheckConstraint(
            r"code ~ '^[a-z][a-z0-9_]*"
            r"(\.[a-z][a-z0-9_]*)+$'",
            name="valid_code",
        ),
        CheckConstraint(
            "char_length(btrim(name)) > 0",
            name="name_not_empty",
        ),
    )

    code: Mapped[str] = mapped_column(
        String(120),
        primary_key=True,
    )

    name: Mapped[str] = mapped_column(
        String(120),
        nullable=False,
    )

    description: Mapped[str | None] = mapped_column(
        Text,
        nullable=True,
    )


class StaffRole(Base):
    __tablename__ = "staff_roles"

    staff_account_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "app.staff_accounts.id",
            ondelete="RESTRICT",
        ),
        primary_key=True,
    )

    role_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "app.roles.id",
            ondelete="RESTRICT",
        ),
        primary_key=True,
        index=True,
    )

    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )


class RolePermission(Base):
    __tablename__ = "role_permissions"

    role_id: Mapped[UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey(
            "app.roles.id",
            ondelete="RESTRICT",
        ),
        primary_key=True,
    )

    permission_code: Mapped[str] = mapped_column(
        String(120),
        ForeignKey(
            "app.permissions.code",
            ondelete="RESTRICT",
        ),
        primary_key=True,
        index=True,
    )

    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
