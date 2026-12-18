/* global System */
System.register(["@grafana/data", "@grafana/runtime", "react"], (exports) => {
  var PanelPlugin, runtime, React;
  return {
    setters: [
      (module) => {
        PanelPlugin = module.PanelPlugin;
      },
      (module) => {
        runtime = module;
      },
      (module) => {
        React = module.default
          ? Object.assign({}, module, module.default)
          : module;
      },
    ],
    execute: () => {
      var h = React.createElement;
      var assetUrl =
        "/public/plugins/sdnsense-siterm-topology-panel/viewer.html";
      var proxyUrl = "/api/datasources/proxy/uid/siterm-topology/";
      var payloadMarker =
        /(<script type="application\/octet-stream" id="topology-data">)[A-Za-z0-9+/=]*<\/script>/;
      var mapClick =
        "<script>document.addEventListener('click',function(e){" +
        "var a=e.target.closest('a.site,a.graph-link');if(!a)return;e.preventDefault();" +
        "var title=a.querySelector('title');var site=title?title.textContent.split(' · ')[0]:'';" +
        "window.parent.postMessage({sitermWorld:site},'*');});</script>";

      function encodedGraph(graph) {
        var binary = "";
        for (var byte of new TextEncoder().encode(JSON.stringify(graph)))
          binary += String.fromCharCode(byte);
        return btoa(binary);
      }

      function frameDocument(template, graph) {
        if (!payloadMarker.test(template))
          throw new Error("Mismatched SiteRM viewer assets");
        return template.replace(
          payloadMarker,
          `$1${encodedGraph(graph)}</script>`,
        );
      }

      function link(label, onClick) {
        return h(
          "a",
          {
            href: "#",
            style: { color: "#9db9ed", marginRight: "12px" },
            key: label,
            onClick: (event) => {
              event.preventDefault();
              onClick();
            },
          },
          label,
        );
      }

      function TopologyPanel(props) {
        var expansion = React.useState([]);
        var expanded = expansion[0],
          setExpanded = expansion[1];
        var choice = React.useState(null);
        var worldChoice = choice[0],
          setWorldChoice = choice[1];
        var state = React.useState({ body: "", error: "", warning: "" });
        var view = state[0],
          setView = state[1];
        var lastPayload = React.useRef("");
        var graphData = React.useRef(null);
        var frameRef = React.useRef(null);
        var replace = props.replaceVariables;
        var world = props.options.world === true;
        var map = world && worldChoice === null;
        var combined = props.options.combined === true || worldChoice === "";
        var site = world ? worldChoice : replace(props.options.site || "");
        var mode = replace(props.options.view || "sites");

        React.useEffect(() => {
          function message(event) {
            if (
              !frameRef.current ||
              event.source !== frameRef.current.contentWindow
            )
              return;
            var siteName = event.data?.sitermWorld;
            if (siteName === "") setWorldChoice("");
            else if (
              typeof siteName === "string" &&
              /^[A-Za-z0-9_.-]{1,128}$/.test(siteName)
            )
              setWorldChoice(siteName);
          }
          window.addEventListener("message", message);
          return () => {
            window.removeEventListener("message", message);
          };
        }, []);

        React.useEffect(() => {
          var cancelled = false;
          if (!map && !combined && !site) {
            setView({
              body: "",
              error: "Set a SiteRM site name for this panel",
              warning: "",
            });
            return () => {};
          }
          var retry = 0;
          function load() {
            var query = new URLSearchParams({ format: "json" });
            var url;
            if (map) {
              url = `${proxyUrl}world-map?${query}`;
            } else if (combined) {
              query.set("view", mode);
              if (expanded.length) query.set("expand", expanded.join(","));
              url = `${proxyUrl}global-topology?${query}`;
            } else {
              query.set("path", replace(props.options.path || ""));
              url = `${proxyUrl}topology/${encodeURIComponent(site)}?${query}`;
            }
            var asset = map
              ? Promise.resolve("")
              : fetch(assetUrl, { credentials: "same-origin" }).then(
                  (response) => {
                    if (!response.ok)
                      throw new Error(
                        "The packaged React viewer is unavailable",
                      );
                    return response.text();
                  },
                );
            Promise.all([runtime.getBackendSrv().get(url), asset])
              .then((results) => {
                if (cancelled) return;
                var payload = results[0];
                if (map && (!payload || typeof payload.html !== "string"))
                  throw new Error("Invalid map data");
                if (!map && (!payload || !Array.isArray(payload.nodes)))
                  throw new Error("Invalid graph data");
                var signature = JSON.stringify(payload);
                var body = view.body;
                if (signature !== lastPayload.current) {
                  lastPayload.current = signature;
                  graphData.current = map ? null : payload;
                  body = map
                    ? payload.html.replace("</body>", `${mapClick}</body>`)
                    : frameDocument(results[1], payload);
                }
                var failures = map ? [] : Object.keys(payload.failures || {});
                setView({
                  body: body,
                  error: "",
                  warning: failures.length
                    ? `${payload.total - failures.length} of ${payload.total} sites shown; ${failures.join(", ")} unavailable`
                    : "",
                });
              })
              .catch(() => {
                if (!cancelled) {
                  setView({
                    body: "",
                    error: "SiteRM topology could not be loaded",
                    warning: "",
                  });
                  retry = setTimeout(load, 5000);
                }
              });
          }
          load();
          var timer = setInterval(load, 300000);
          return () => {
            cancelled = true;
            clearInterval(timer);
            clearTimeout(retry);
          };
        }, [site, combined, mode, expanded, replace, map, world]);

        if (view.error)
          return h(
            "div",
            { role: "alert", style: { padding: "16px", color: "#ff9090" } },
            view.error,
          );
        if (!view.body)
          return h("div", { style: { padding: "16px" } }, "Loading topology…");
        var available = [],
          collapse = [];
        var controls = null;
        if (combined && mode !== "full" && graphData.current?.sites) {
          available = graphData.current.sites
            .filter((name) => expanded.indexOf(name) === -1)
            .map((name) =>
              link(name, () => {
                setExpanded(expanded.concat(name).sort());
              }),
            );
          collapse = expanded.map((name) =>
            link(`Collapse ${name}`, () => {
              setExpanded(expanded.filter((item) => item !== name));
            }),
          );
          collapse.push(
            link("Collapse all", () => {
              setExpanded([]);
            }),
          );
          controls = h(
            "details",
            {
              className: "site-controls",
              style: {
                color: "#c8ced8",
                padding: "4px 8px",
                fontSize: "12px",
                maxHeight: Math.min(240, props.height / 2),
                overflow: "auto",
                whiteSpace: "normal",
                flex: "0 0 auto",
              },
            },
            [
              h("summary", { key: "summary" }, "Expand or collapse a site"),
              available.length
                ? h(
                    "div",
                    {
                      key: "available",
                      style: {
                        padding: "6px 0",
                        display: "flex",
                        flexWrap: "wrap",
                        lineHeight: 1.8,
                      },
                    },
                    available,
                  )
                : null,
              expanded.length
                ? h("div", { key: "current" }, ["Expanded: "].concat(collapse))
                : null,
            ],
          );
        }
        return h(
          "div",
          {
            style: {
              width: props.width,
              height: props.height,
              display: "flex",
              flexDirection: "column",
            },
          },
          [
            view.warning
              ? h(
                  "div",
                  {
                    role: "alert",
                    key: "warning",
                    style: {
                      padding: "6px",
                      color: "#ffb86b",
                      fontWeight: "bold",
                    },
                  },
                  view.warning,
                )
              : null,
            controls,
            h("iframe", {
              key: "viewer",
              title: world
                ? map
                  ? "SiteRM global network map"
                  : "SiteRM topology"
                : combined
                  ? "All SiteRM sites topology"
                  : `${site} topology`,
              "data-topology-panel": world ? "world" : "graph",
              ref: frameRef,
              sandbox: "allow-scripts allow-downloads",
              srcDoc: view.body,
              style: {
                display: "block",
                width: "100%",
                flex: "1",
                minHeight: "0",
                border: "0",
              },
            }),
          ],
        );
      }

      var plugin = new PanelPlugin(TopologyPanel).setPanelOptions((builder) => {
        builder.addBooleanSwitch({
          path: "combined",
          name: "Combined topology",
          defaultValue: false,
        });
        builder.addBooleanSwitch({
          path: "world",
          name: "World map",
          defaultValue: false,
        });
        builder.addTextInput({
          path: "site",
          name: "Site name (or variable)",
          defaultValue: "$sitename",
        });
        builder.addTextInput({
          path: "view",
          name: "Combined view (sites or full)",
          defaultValue: "sites",
        });
        builder.addTextInput({
          path: "path",
          name: "Optional active connection id",
          defaultValue: "",
        });
      });
      exports("plugin", plugin);
    },
  };
});
