FROM python:3.11-slim AS sources

# SiteRM's graph builder and prebuilt React Flow viewer share one immutable revision.
ARG SITERM_REF=aa489704b106b322b2cd734e9077e18917ea495e
# hadolint ignore=DL3008
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
RUN git init -q /tmp/siterm && \
    git -C /tmp/siterm fetch -q --depth 1 https://github.com/groundsada/siterm "$SITERM_REF" && \
    git -C /tmp/siterm checkout -q FETCH_HEAD && \
    mkdir -p /opt/lib/SiteRMLibs /opt/topology-viewer && touch /opt/lib/SiteRMLibs/__init__.py && \
    cp /tmp/siterm/src/python/SiteRMLibs/TopologyGraph.py /tmp/siterm/src/python/SiteRMLibs/DefaultParams.py /opt/lib/SiteRMLibs/ && \
    cp /tmp/siterm/src/html/topology/embed.js /tmp/siterm/src/html/topology/embed.css /opt/topology-viewer/

FROM python:3.11-slim

RUN pip3 install --no-cache-dir pyyaml==6.0.3

COPY --from=sources /opt/lib /opt/lib
COPY --from=sources /opt/topology-viewer /opt/topology-viewer

ENV PYTHONPATH=/opt/lib \
    TOPO_VIEWER_DIR=/opt/topology-viewer \
    WORLD_MAP_SVG=/opt/world-map.svg

COPY topoproxy.py /opt/topoproxy.py
COPY world-map.svg /opt/world-map.svg
COPY grafana-panel/plugin.json grafana-panel/module.js grafana-panel/build_plugin.py /opt/grafana-panel/
RUN PYTHONPATH=/opt/lib python3 /opt/grafana-panel/build_plugin.py /opt/topoproxy.py /opt/grafana-panel/viewer.html

# Reads the token files and prometheus.yml (both mode 0644) as an unprivileged user.
USER 65534
EXPOSE 9098
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 CMD ["python3", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:9098/healthz', timeout=3).read()"]

CMD ["python3", "/opt/topoproxy.py"]
