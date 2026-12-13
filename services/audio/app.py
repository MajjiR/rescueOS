"""HTTP wrapper around the cleaner. Run: uvicorn app:app --port 8001

POST /clean   multipart field "file" -> cleaned WAV. The cleaning report is in
              the X-Clean-Report header as JSON.
GET  /health  {"ok": true}
"""
from __future__ import annotations

import json

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import Response

from cleaner import clean

app = FastAPI(title="RescueOS audio cleaner")
MAX_BYTES = 16_000_000


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/clean")
async def clean_audio(file: UploadFile = File(...)):
    data = await file.read()
    if not data:
        raise HTTPException(400, "empty file")
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "audio too large")
    try:
        wav, report = clean(data)
    except ValueError as e:
        raise HTTPException(422, str(e))
    return Response(
        content=wav,
        media_type="audio/wav",
        headers={"X-Clean-Report": json.dumps(report.as_dict()), "Access-Control-Expose-Headers": "X-Clean-Report"},
    )
