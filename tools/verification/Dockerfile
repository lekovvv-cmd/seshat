FROM prom/prometheus@sha256:2659f4c2ebb718e7695cb9b25ffa7d6be64db013daba13e05c875451cf51b0d3 AS prom
FROM python:3.12-slim
COPY --from=prom /bin/promtool /bin/prometheus /usr/local/bin/
WORKDIR /tmp
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER 65534:65534
