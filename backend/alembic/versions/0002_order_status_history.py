from alembic import op
import sqlalchemy as sa

revision = "0002_order_status_history"
down_revision = "0001_initial"
branch_labels = None
depends_on = None

TABLE_NAME = "order_status_history"
INDEX_NAME = "ix_order_status_history_order_id"

def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if TABLE_NAME not in tables:
        op.create_table(
            TABLE_NAME,
            sa.Column("id", sa.Integer(), nullable=False),
            sa.Column("order_id", sa.Integer(), nullable=False),
            sa.Column("from_status", sa.String(length=20), nullable=True),
            sa.Column("to_status", sa.String(length=20), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(
                ["order_id"], ["orders.id"], ondelete="CASCADE",
                name="fk_order_status_history_order_id_orders",
            ),
            sa.PrimaryKeyConstraint("id", name="pk_order_status_history"),
        )
        op.create_index(INDEX_NAME, TABLE_NAME, ["order_id"], unique=False)
    else:
        indexes = {index["name"] for index in inspector.get_indexes(TABLE_NAME)}
        if INDEX_NAME not in indexes:
            op.create_index(INDEX_NAME, TABLE_NAME, ["order_id"], unique=False)

    bind.execute(sa.text(
        "INSERT INTO order_status_history (order_id, from_status, to_status, created_at) "
        "SELECT orders.id, NULL, orders.status, orders.created_at FROM orders "
        "WHERE NOT EXISTS ("
        "SELECT 1 FROM order_status_history history WHERE history.order_id = orders.id"
        ")"
    ))

def downgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if TABLE_NAME in inspector.get_table_names():
        indexes = {index["name"] for index in inspector.get_indexes(TABLE_NAME)}
        if INDEX_NAME in indexes:
            op.drop_index(INDEX_NAME, table_name=TABLE_NAME)
        op.drop_table(TABLE_NAME)
