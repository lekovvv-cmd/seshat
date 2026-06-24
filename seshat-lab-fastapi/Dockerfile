FROM python:3.12-slim

WORKDIR /app
COPY seshat-lab-fastapi/pyproject.toml ./pyproject.toml
COPY seshat-lab-fastapi/app ./app
RUN pip install --no-cache-dir .
EXPOSE 8090
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8090"]
