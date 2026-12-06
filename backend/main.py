"""The FastAPI app: every area's routes under /api, and errors as `{ "errors": { field: message } }`."""

from __future__ import annotations

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from backend import db
from backend.crm import router as crm_router
from backend.crm.validation import NotFound, ValidationFailed, errors_from


@asynccontextmanager
async def lifespan(_app: FastAPI):
    db.init_db(seed_if_new=os.environ.get("ACCOUNTABLE_SEED_ON_START", "1") != "0")
    yield


app = FastAPI(title="Accountable", version="0.1.0", lifespan=lifespan)


@app.exception_handler(RequestValidationError)
async def request_validation_error(
    _request: Request, exc: RequestValidationError
) -> JSONResponse:
    return JSONResponse(status_code=422, content={"errors": errors_from(exc)})


@app.exception_handler(ValidationFailed)
async def validation_failed(_request: Request, exc: ValidationFailed) -> JSONResponse:
    return JSONResponse(status_code=422, content={"errors": exc.errors})


@app.exception_handler(NotFound)
async def not_found(_request: Request, _exc: NotFound) -> JSONResponse:
    return JSONResponse(status_code=404, content={"detail": "Not found"})


@app.get("/api/health", tags=["health"])
def health() -> dict[str, str]:
    return {"status": "ok"}


app.include_router(crm_router, prefix="/api")
