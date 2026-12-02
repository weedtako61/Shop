from fastapi import HTTPException

class AppError(HTTPException):
    def __init__(self, status_code: int, code: str, detail: str, *, items=None, headers=None):
        super().__init__(status_code=status_code, detail=detail, headers=headers)
        self.code = code
        self.items = items
