import asyncio
import time
from collections import defaultdict, deque
from fastapi import Request
from app.core.errors import AppError

class SlidingWindowLimiter:
    def __init__(self):
        self.events: dict[str, deque[float]] = defaultdict(deque)
        self.lock = asyncio.Lock()

    async def check(self, key: str, limit: int, window: int = 60) -> None:
        now = time.monotonic()
        async with self.lock:
            events = self.events[key]
            while events and events[0] <= now - window:
                events.popleft()
            if len(events) >= limit:
                retry = max(1, int(window - (now - events[0])))
                raise AppError(429, "RATE_LIMITED", "Слишком много запросов. Повторите позже", headers={"Retry-After": str(retry)})
            events.append(now)

limiter = SlidingWindowLimiter()

async def limit_request(request: Request, bucket: str, limit: int):
    client = request.client.host if request.client else "unknown"
    await limiter.check(f"{bucket}:{client}", limit)
