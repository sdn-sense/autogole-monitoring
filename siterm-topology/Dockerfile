FROM python:3.11-slim AS sources

# SiteRM's graph builder and prebuilt React Flow viewer share one immutable revision.
ARG SITERM_REF=15f197c131a93531bcf5b34ab3b71e895c6e8b2a
# hadolint ignore=DL3008
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
RUN git init -q /tmp/siterm && \
    git -C /tmp/siterm fetch -q --depth 1 https://github.com/sdn-sense/siterm "$SITERM_REF" && \
    git -C /tmp/siterm checkout -q FETCH_HEAD && \
    mkdir -p /opt/lib/SiteRMLibs /opt/topology-viewer && touch /opt/lib/SiteRMLibs/__init__.py && \
    cp /tmp/siterm/src/python/SiteRMLibs/TopologyGraph.py /tmp/siterm/src/python/SiteRMLibs/DefaultParams.py /opt/lib/SiteRMLibs/ && \
    cp /tmp/siterm/src/html/topology/embed.js /tmp/siterm/src/html/topology/embed.css /opt/topology-viewer/

FROM python:3.11-slim

RUN pip3 install --no-cache-dir pyyaml==6.0.3

COPY --from=sources /opt/lib /opt/lib
COPY --from=sources /opt/topology-viewer /opt/topology-viewer
COPY topoproxy.py /opt/topoproxy.py
COPY world-map.svg /opt/world-map.svg

ENV PYTHONPATH=/opt/lib \
    TOPO_VIEWER_DIR=/opt/topology-viewer \
    WORLD_MAP_SVG=/opt/world-map.svg

# Reads the token files and prometheus.yml (both mode 0644) as an unprivileged user.
USER 65534
EXPOSE 9098
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 CMD ["python3", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:9098/healthz', timeout=3).read()"]

CMD ["python3", "/opt/topoproxy.py"]
