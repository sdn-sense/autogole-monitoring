"""Regression tests for the SiteRM React Flow topology proxy."""

import base64
import json
import unittest
from unittest import mock

import topoproxy


def graph(label="host1"):
    """Return a minimal graph for page-rendering tests."""
    return {
        "name": "Test topology",
        "status": "OK",
        "nodes": [
            {
                "id": "host1",
                "label": label,
                "site": "T1_TEST",
                "role": "server",
                "state": "OK",
            }
        ],
        "edges": [],
    }


class TopologyProxyTest(unittest.TestCase):
    """The proxy uses the graph API and keeps graph data out of executable markup."""

    def setUp(self):
        topoproxy._viewerAssets.cache_clear()  # pylint: disable=protected-access

    def test_single_site_uses_graph_api(self):
        """The site endpoint fetches graph JSON, including an optional path, instead of rendered HTML."""
        with mock.patch.object(
            topoproxy, "_fetch", return_value=json.dumps(graph()).encode()
        ) as fetch:
            page = topoproxy.fetchTopology(
                "https://fe.example", "T1_TEST", "/unused/token", "conn+1"
            )
        fetch.assert_called_once_with(
            "https://fe.example",
            "T1_TEST",
            "/unused/token",
            "topo/graph?path=conn%2B1",
            "application/json",
        )
        self.assertIn(b"topology-viewer", page)

    def test_graph_payload_is_base64_not_executable_markup(self):
        """A topology label cannot close the payload script element or inject markup."""
        label = '</script><script id="injected">alert(1)</script>'
        page = topoproxy.renderViewer(graph(label)).decode()
        self.assertNotIn('id="injected"', page)
        encoded = page.split('id="topology-data">', 1)[1].split("</script>", 1)[0]
        self.assertEqual(
            json.loads(base64.b64decode(encoded))["nodes"][0]["label"], label
        )
        self.assertIn('sandbox="allow-scripts allow-downloads"', page)
        self.assertNotIn("allow-same-origin", page)
        self.assertNotIn("allow-same-origin", topoproxy.GLOBAL_CSP)
        self.assertNotIn("allow-scripts", topoproxy.WORLD_CSP)

    def test_combined_view_keeps_site_expansion_links(self):
        """The combined renderer keeps expansion available without script-free SVG overlays."""
        data = {
            "merged": {
                "T1_TEST:sw1": {
                    "DeviceInfo": {"type": "switch", "name": "T1_TEST:sw1"},
                    "topo": {},
                }
            },
            "sites": ["T1_TEST"],
            "failures": {},
            "total": 1,
        }
        status, page = topoproxy.GlobalTopology._render(data, (), False)  # pylint: disable=protected-access
        self.assertEqual(status, 200)
        self.assertIn(b"Expand a site", page)
        self.assertIn(b'href="?expand=T1_TEST"', page)
        encoded = (
            page.decode().split('id="topology-data">', 1)[1].split("</script>", 1)[0]
        )
        self.assertEqual(
            {node["site"] for node in json.loads(base64.b64decode(encoded))["nodes"]},
            {"T1_TEST"},
        )

    def test_invalid_graph_is_rejected(self):
        """Malformed Frontend data returns a rendering error instead of a page with missing input."""
        with self.assertRaisesRegex(TypeError, "node and edge lists"):
            topoproxy.renderViewer({"nodes": {}})

    def test_html_and_json_share_one_cached_site_graph(self):
        """The plugin and legacy HTML endpoint share one Frontend fetch and retain their representations."""
        sites = {
            "T1_TEST": topoproxy.SiteTarget(
                "https://fe.invalid", "/unused", "", None, None
            )
        }
        cache = topoproxy.TopologyCache(sites)
        with (
            mock.patch.object(topoproxy, "fetchGraph", return_value=graph()) as fetch,
            mock.patch.object(topoproxy.os.path, "isfile", return_value=True),
        ):
            status, raw = cache.get("T1_TEST", "", raw=True)
            self.assertEqual((status, json.loads(raw)), (200, graph()))
            status, page = cache.get("T1_TEST", "")
            self.assertEqual(status, 200)
            self.assertIn(b'topology-viewer"', page)
        fetch.assert_called_once()

    def test_combined_json_keeps_sites_and_failures(self):
        """Grafana receives structured combined graph data and partial-failure information."""
        data = {
            "merged": {},
            "sites": ["T1_TEST"],
            "failures": {"T2_TEST": "Frontend unavailable"},
            "total": 2,
        }
        status, result = topoproxy.GlobalTopology._render(data, (), False, raw=True)  # pylint: disable=protected-access
        self.assertEqual(status, 200)
        self.assertEqual(result["sites"], ["T1_TEST"])
        self.assertEqual(result["failures"], {"T2_TEST": "Frontend unavailable"})
        self.assertEqual(result["total"], 2)

    def test_world_map_json_ignores_the_cached_html_page(self):
        """A JSON map request must not be answered with the cached HTML document."""
        live = topoproxy.GlobalTopology(None)
        live.data = {
            "expires": 2,
            "sites": ["T1_TEST"],
            "merged": {},
            "locations": {"T1_TEST": [0.0, 0.0]},
            "failures": {},
            "total": 1,
            "updated": 0,
        }
        with mock.patch.object(topoproxy.time, "time", return_value=1):
            live.getWorld()  # Populate the HTML cache before requesting JSON.
            status, payload = live.getWorld(raw=True)
        self.assertEqual(status, 200)
        self.assertIsInstance(payload, dict)
        self.assertIn("html", payload)
        self.assertIn('<svg class="world"', payload["html"])

    def test_world_map_json_is_html_for_the_panel_not_an_executable_response(self):
        """Map data can cross Grafana's JSON proxy, with no backend navigation script added."""
        live = topoproxy.GlobalTopology(None)
        live.data = {
            "expires": 2,
            "sites": ["T1_TEST"],
            "merged": {},
            "locations": {},
            "failures": {},
            "total": 1,
        }
        with (
            mock.patch.object(topoproxy.time, "time", return_value=1),
            mock.patch.object(
                topoproxy, "renderWorldMap", return_value=b'<svg role="img"></svg>'
            ),
        ):
            status, result = live.getWorld(raw=True)
        self.assertEqual(status, 200)
        self.assertEqual(result, {"html": '<svg role="img"></svg>'})

    def test_invalid_graph_is_rejected_for_json_panel(self):
        """Graph validation also protects the panel's JSON mode."""
        with (
            mock.patch.object(topoproxy, "_fetch", return_value=b'{"nodes":{}}'),
            self.assertRaisesRegex(ValueError, "node and edge lists"),
        ):
            topoproxy.fetchGraph("https://fe.invalid", "T1_TEST", "/unused", "")


if __name__ == "__main__":
    unittest.main()
