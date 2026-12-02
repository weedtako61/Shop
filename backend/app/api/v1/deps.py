from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.security import require_session, require_admin
from app.db.session import get_db

Db = Depends(get_db)
SessionId = Depends(require_session)
Admin = Depends(require_admin)
