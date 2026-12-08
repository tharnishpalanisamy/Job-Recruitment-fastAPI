"""ensure obsolete user active status is removed

Revision ID: 7f2c1a9d4e6b
Revises: d31f8a6b0c42
Create Date: 2026-12-07

"""

from collections.abc import Sequence

from alembic import op

revision: str = "7f2c1a9d4e6b"
down_revision: str | Sequence[str] | None = "d31f8a6b0c42"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Some existing databases still have this required column even though the
    # application model no longer uses it. Make signup work on those databases.
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS is_active")


def downgrade() -> None:
    # Restore the old column with the same default used by the original schema.
    op.execute(
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN "
        "NOT NULL DEFAULT TRUE"
    )
