"""Package the exact SiteRM React Flow document as a static Grafana plugin asset."""

import sys
from pathlib import Path


def main():
    """Generate the viewer asset using the source module supplied on the command line."""
    source, destination = map(Path, sys.argv[1:3])
    sys.path.insert(0, str(source.parent))
    import topoproxy  # pylint: disable=import-outside-toplevel

    graph = {"name": "SiteRM topology", "subtitle": "", "status": "OK", "nodes": [], "edges": []}
    page = topoproxy.renderViewer(graph)
    if page.count(b'id="topology-data">') != 1 or b"allow-same-origin" in page:
        raise ValueError("Unexpected SiteRM viewer template")
    destination.write_bytes(page)


if __name__ == "__main__":
    main()
