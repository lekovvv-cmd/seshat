from fastapi import FastAPI

from app import __version__
from app.api.routes import router

app = FastAPI(title="Seshat FastAPI Lab", version=__version__)
app.include_router(router)
