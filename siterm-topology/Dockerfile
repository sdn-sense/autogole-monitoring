FROM python:3.13-slim AS sources

# The combined all-sites page reuses SiteRM's diagram builder and the Archify renderer the SiteRM Frontend image pins.
ARG SITERM_REF=a0bbd50ae51d63d4a44dd530a0b3d34199f2b514
ARG ARCHIFY_REF=f325d86230553e1dd15d3464324f1fcd01f02352
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
RUN git init -q /tmp/siterm && \
    git -C /tmp/siterm fetch -q --depth 1 https://github.com/sdn-sense/siterm "$SITERM_REF" && \
    git -C /tmp/siterm checkout -q FETCH_HEAD && \
    mkdir -p /opt/lib/SiteRMLibs && touch /opt/lib/SiteRMLibs/__init__.py && \
    cp /tmp/siterm/src/python/SiteRMLibs/ArchifyTopology.py /tmp/siterm/src/python/SiteRMLibs/ArchifyLayout.py \
       /tmp/siterm/src/python/SiteRMLibs/DefaultParams.py /opt/lib/SiteRMLibs/ && \
    { grep -q '"site": "frontend"' /opt/lib/SiteRMLibs/ArchifyTopology.py || \
      { echo "SITERM_REF $SITERM_REF has no site node type (needed for collapsed sites)" >&2; exit 1; }; }
RUN git init -q /tmp/archify && \
    git -C /tmp/archify fetch -q --depth 1 https://github.com/tt-a1i/archify "$ARCHIFY_REF" && \
    git -C /tmp/archify checkout -q FETCH_HEAD && \
    mkdir -p /opt/archify && mv /tmp/archify/archify /opt/archify/archify

FROM python:3.13-slim

# Archify needs Node.js >= 18 and no npm packages, so only the node binary is copied from the official image.
# Debian's nodejs package brought libnode and node-undici, which carried most of this image's unfixed CVEs.
COPY --from=node:24-trixie-slim /usr/local/bin/node /usr/local/bin/node
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/* && \
    pip3 install --no-cache-dir --upgrade pip && pip3 install --no-cache-dir pyyaml

COPY --from=sources /opt/lib /opt/lib
COPY --from=sources /opt/archify /opt/archify
COPY topoproxy.py /opt/topoproxy.py
COPY world-map.svg /opt/world-map.svg

ENV PYTHONPATH=/opt/lib \
    SITERM_ARCHIFY_CLI=/opt/archify/archify/bin/archify.mjs \
    WORLD_MAP_SVG=/opt/world-map.svg

# Reads the token files and prometheus.yml (both mode 0644) as an unprivileged user.
USER 65534
EXPOSE 9098

CMD ["python3", "/opt/topoproxy.py"]
