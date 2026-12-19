FROM postgres:18.7-bookworm@sha256:d61945156bb80d74caf2b77220d826eca2c1bc4e28fc8d9a4b3b7addd490ad3d
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY tls-postgres.sh /usr/local/bin/artboard-fixture-postgres
COPY init.sql /docker-entrypoint-initdb.d/01-artboard.sql
RUN sed -i 's/\r$//' /usr/local/bin/artboard-fixture-postgres && chmod 0755 /usr/local/bin/artboard-fixture-postgres
ENTRYPOINT ["/usr/local/bin/artboard-fixture-postgres"]
