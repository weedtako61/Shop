import json
import logging

class JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        if record.name == "audit":
            try:
                payload = json.loads(record.getMessage())
                if isinstance(payload, dict):
                    return json.dumps({"level": record.levelname, "logger": record.name, **payload}, ensure_ascii=False)
            except (TypeError, ValueError):
                pass
        return json.dumps({"level": record.levelname, "logger": record.name, "message": record.getMessage()}, ensure_ascii=False)

def configure_logging(level: str = "INFO") -> None:
    handler = logging.StreamHandler()
    handler.setFormatter(JsonFormatter())
    root = logging.getLogger()
    root.handlers.clear()
    root.addHandler(handler)
    root.setLevel(level.upper())
