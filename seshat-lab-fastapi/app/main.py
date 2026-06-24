from fastapi import FastAPI

from app.api.routes import router

app = FastAPI(title="Seshat FastAPI Lab", version="0.9.0")
app.include_router(router)
