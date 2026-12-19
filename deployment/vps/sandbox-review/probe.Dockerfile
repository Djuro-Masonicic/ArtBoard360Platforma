# Review-only compile/export target; never starts a probe or applies a profile.
FROM node:22.24.0-bookworm-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070 AS compiler
RUN apt-get update && apt-get install -y --no-install-recommends gcc libc6-dev && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY ns-probe.c ./
RUN mkdir /out && gcc -std=c11 -O2 -Wall -Wextra -Werror -static ns-probe.c -o /out/ns-probe
FROM scratch AS export
COPY --from=compiler /out/ns-probe /ns-probe
