import json
import logging
from typing import Any

logger = logging.getLogger("audit")

def audit_event(
    *,
    action: str,
    entity: str,
    entity_id: int | str,
    request_id: str | None,
    ip: str | None,
    changes: dict[str, Any] | None = None,
) -> None:
    payload: dict[str, Any] = {
        "action": action,
        "entity": entity,
        "entity_id": str(entity_id),
        "request_id": request_id,
        "ip": ip,
    }
    if changes:
        payload["changes"] = changes
    logger.info(json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
