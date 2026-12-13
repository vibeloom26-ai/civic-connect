FROM pgvector/pgvector:0.8.1-pg17-bookworm@sha256:3e8b3adfd27b5707128f60956f62a793c3c9326ea8cfaf0eab7adccb5d700b21
RUN apt-get update \
 && apt-get install -y --no-install-recommends postgresql-17=17.12-1.pgdg12+1 postgresql-17-postgis-3=3.7.0+dfsg-3.pgdg12+1 \
 && rm -rf /var/lib/apt/lists/*
COPY init-app.sh /docker-entrypoint-initdb.d/01-app.sh
