"""Isolated monitoring checks: python3 -IB tests/test_monitoring.py"""

import json
import math
import sys
import unittest
from functools import partial
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

import httpx
import prometheus_client as prom
from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.responses import JSONResponse


def load_module(path):
    spec = spec_from_file_location(
        "isolated_monitoring", Path(__file__).resolve().parents[1] / path
    )
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class CollectionTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.registry = prom.CollectorRegistry()
        with patch.multiple(
            prom,
            Counter=partial(prom.Counter, registry=self.registry),
            Histogram=partial(prom.Histogram, registry=self.registry),
            Gauge=partial(prom.Gauge, registry=self.registry),
            generate_latest=partial(prom.generate_latest, self.registry),
        ):
            self.metrics = load_module("app/core/monitoring.py")

    async def test_direct_and_included_routes_status_templates_and_scrape(self):
        app = FastAPI()
        router = APIRouter()

        @router.get("/items/{item_id}")
        async def item(item_id: int):
            if item_id == 3:
                raise HTTPException(403)
            if item_id == 4:
                raise RuntimeError("unhandled")
            return item_id

        @app.exception_handler(Exception)
        async def unhandled(request, exc):
            return JSONResponse({}, status_code=503)

        @app.post("/metrics/update", status_code=201)
        async def direct():
            return {}

        app.include_router(router, prefix="/v1")
        app.get("/v1/metrics")(self.metrics.metrics_endpoint)
        self.metrics.sample_host_gauges = lambda: {}
        transport = httpx.ASGITransport(
            app=self.metrics.MonitoringMiddleware(app, "/v1/metrics"),
            raise_app_exceptions=False,
        )
        async with httpx.AsyncClient(
            transport=transport, base_url="http://test"
        ) as client:
            for key, status in [
                (1, 200),
                (2, 200),
                (3, 403),
                (4, 503),
                ("private", 422),
            ]:
                response = await client.get(f"/v1/items/{key}?token=private")
                self.assertEqual(response.status_code, status)
            self.assertEqual((await client.post("/v1/items/5")).status_code, 405)
            self.assertEqual((await client.post("/metrics/update")).status_code, 201)
            self.assertEqual((await client.get("/missing/private")).status_code, 404)
            await client.get("/v1/metrics")
            scrape = await client.get("/v1/metrics")

        self.assertEqual(scrape.status_code, 200)
        self.assertNotIn("private", scrape.text)
        self.assertNotIn("/v1/metrics", scrape.text)
        samples = [s for metric in self.registry.collect() for s in metric.samples]
        counts = {
            (s.labels["method"], s.labels["endpoint"], s.labels["status"]): s.value
            for s in samples
            if s.name == "http_requests_total"
        }
        template = "/v1/items/{item_id}"
        self.assertEqual(
            counts,
            {
                ("GET", template, "200"): 2,
                ("GET", template, "403"): 1,
                ("GET", template, "503"): 1,
                ("GET", template, "422"): 1,
                ("POST", template, "405"): 1,
                ("POST", "/metrics/update", "201"): 1,
                ("GET", "unmatched", "404"): 1,
            },
        )
        durations = {
            (s.labels["method"], s.labels["endpoint"]): s.value
            for s in samples
            if s.name == "http_request_duration_seconds_count"
        }
        self.assertEqual(
            durations,
            {
                ("GET", template): 5,
                ("POST", template): 1,
                ("POST", "/metrics/update"): 1,
                ("GET", "unmatched"): 1,
            },
        )

    async def test_stream_is_forwarded_immediately_and_late_error_does_not_recount(
        self,
    ):
        self.metrics.time = SimpleNamespace(perf_counter=Mock(side_effect=[10, 10.125]))
        output = AsyncMock()
        chunk = {"type": "http.response.body", "body": b"first", "more_body": True}
        labels = {"method": "GET", "endpoint": "/stream"}

        async def stream(scope, receive, send):
            scope["route"] = SimpleNamespace(path="/stream")
            await send({"type": "http.response.start", "status": 200})
            self.assertEqual(
                self.registry.get_sample_value(
                    "http_request_duration_seconds_sum", labels
                ),
                0.125,
            )
            await send(chunk)
            output.assert_awaited_with(chunk)
            raise RuntimeError("stream stopped")

        wrapped = self.metrics.MonitoringMiddleware(stream, "/metrics")
        with self.assertRaisesRegex(RuntimeError, "stream stopped"):
            await wrapped(
                {"type": "http", "method": "GET", "path": "/stream"},
                AsyncMock(),
                output,
            )
        self.assertEqual(
            self.registry.get_sample_value(
                "http_request_duration_seconds_count", labels
            ),
            1,
        )
        self.assertEqual(
            self.registry.get_sample_value(
                "http_requests_total", dict(labels, status="200")
            ),
            1,
        )

    async def test_websocket_gauge_tracks_only_accepted_connections(self):
        def active():
            return self.registry.get_sample_value("websocket_active_connections")

        async def socket(scope, receive, send):
            self.assertEqual(active(), 0)
            await send({"type": "websocket.accept"})
            self.assertEqual(active(), 1)
            raise RuntimeError("disconnected")

        with self.assertRaisesRegex(RuntimeError, "disconnected"):
            await self.metrics.MonitoringMiddleware(socket, "/metrics")(
                {"type": "websocket"}, AsyncMock(), AsyncMock()
            )
        self.assertEqual(active(), 0)
        self.assertFalse(self.metrics.http_requests_total.collect()[0].samples)

    async def test_cpu_needs_a_baseline_and_failed_samples_do_not_go_stale(self):
        psutil = Mock(Error=OSError)
        psutil.virtual_memory.return_value = SimpleNamespace(
            used=20, total=100, percent=20
        )
        psutil.disk_usage.side_effect = [
            SimpleNamespace(used=10, total=100, percent=10),
            OSError(),
        ]
        psutil.Process.return_value.memory_info.return_value.rss = 10
        psutil.Process.return_value.cpu_percent.side_effect = [0, 12]
        psutil.cpu_percent.side_effect = [0, 0]
        with patch.dict(sys.modules, psutil=psutil):
            first = self.metrics.sample_host_gauges()
            self.assertNotIn("cpu_pct", first)
            self.assertNotIn("process_cpu_pct", first)
            self.assertEqual(first["disk_pct"], 10)
            second = self.metrics.sample_host_gauges()
            self.assertEqual(second["cpu_pct"], 0)
            self.assertEqual(second["process_cpu_pct"], 12)
            psutil.Process.assert_called_once()
        self.metrics.sample_host_gauges = Mock(side_effect=[first, second])
        await self.metrics.collect_system_metrics()
        await self.metrics.collect_system_metrics()
        self.assertTrue(
            math.isnan(
                self.registry.get_sample_value(
                    "system_disk_usage_percent", {"path": "/"}
                )
            )
        )


class SnapshotTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        settings = SimpleNamespace(
            API_PREFIX="/v1", PROMETHEUS_URL="http://prom", GRAFANA_URL="http://grafana"
        )
        with patch.dict(
            sys.modules,
            {
                "app.core.config": SimpleNamespace(settings=settings),
                "app.core.monitoring": SimpleNamespace(sample_host_gauges=lambda: {}),
                "app.core.security": SimpleNamespace(
                    require_admin=lambda: None, display_service_url=str
                ),
            },
        ):
            self.api = load_module("app/api/v1/endpoints/monitoring.py")
        self.api._dependency_health = AsyncMock(return_value={"overall": "healthy"})
        self.queries = []

    async def snapshot(self, values, ready=200, points=None):
        def respond(request):
            if request.url.path == "/-/ready":
                return httpx.Response(ready)
            params = request.url.params
            expr = params["query"]
            self.queries.append(params)
            if request.url.path == "/api/v1/query_range":
                rows = [{"values": points or []}]
            else:
                value = next((v for key, v in values.items() if key in expr), None)
                rows = [] if value is None else [{"value": [100, value]}]
            return httpx.Response(
                200, json={"status": "success", "data": {"result": rows}}
            )

        self.api.httpx = SimpleNamespace(
            AsyncClient=partial(
                httpx.AsyncClient, transport=httpx.MockTransport(respond)
            )
        )
        result = await self.api.monitoring_snapshot()
        json.dumps(result, allow_nan=False)
        return result

    async def test_unavailable_is_not_idle_or_up_and_local_values_survive(self):
        result = await self.snapshot({}, ready=503)
        self.assertTrue(result["warnings"])
        self.assertTrue(all(value is None for value in result["gauges"].values()))
        self.assertEqual(result["overall"], "healthy")
        self.assertEqual(
            result["series"],
            {"request_rate": [], "error_rate": [], "latency_s": [], "cpu": []},
        )
        self.api._local_host_gauges = lambda: {
            "cpu_pct": 0,
            "memory_pct": 23,
            "disk_pct": math.inf,
        }
        empty = await self.snapshot({})
        gauges = empty["gauges"]
        self.assertIsNone(gauges["request_rate_rps"])
        self.assertIsNone(gauges["error_rate_rps"])
        self.assertIsNone(gauges["backend_up"])
        self.assertEqual(gauges["cpu_pct"], 0)
        self.assertEqual(gauges["memory_pct"], 23)
        self.assertIsNone(gauges["disk_pct"])

    async def test_idle_preserves_measured_zeros_but_has_no_success_or_latency(self):
        result = await self.snapshot(
            {
                "http_requests_total": "0",
                "up{": "0",
                "flower_worker": "0",
                "websocket_active_connections": "0",
                "duration_seconds": "0",
            }
        )
        gauges = result["gauges"]
        self.assertIs(gauges["backend_up"], False)
        self.assertEqual(result["overall"], "down")
        for key in (
            "request_rate_rps",
            "error_rate_rps",
            "websockets",
            "celery_workers_online",
            "celery_tasks_running",
        ):
            self.assertEqual(gauges[key], 0)
        for key in ("success_rate_pct", "latency_avg_ms", "latency_p95_ms"):
            self.assertIsNone(gauges[key])

    async def test_busy_window_uses_measured_rates_and_scoped_sources(self):
        result = await self.snapshot(
            {
                'status=~"5.."': "1",
                "sum(rate(http_requests_total": "4",
                "up{": "1",
                "duration_seconds_sum": "0.125",
                "histogram_quantile": "0.3",
                "system_cpu": "0",
            }
        )
        gauges = result["gauges"]
        self.assertIs(gauges["backend_up"], True)
        self.assertEqual(gauges["success_rate_pct"], 75)
        self.assertEqual(gauges["latency_avg_ms"], 125)
        self.assertEqual(gauges["latency_p95_ms"], 300)
        self.assertEqual(result["overall"], "degraded")
        self.assertEqual(len({p.get("time") or p.get("end") for p in self.queries}), 1)
        for params in self.queries:
            expr = params["query"]
            self.assertIn(
                'job="celery"' if "flower_" in expr else 'job="indoc-backend"', expr
            )
            if "http_request" in expr:
                self.assertIn('endpoint!="/v1/metrics"', expr)
                self.assertNotIn("clamp_min", expr)

    async def test_success_requires_a_measured_error_rate_even_with_traffic(self):
        for errors, success in [(None, None), ("0", 100)]:
            with self.subTest(errors=errors):
                result = await self.snapshot(
                    {
                        'status=~"5.."': errors,
                        "sum(rate(http_requests_total": "3",
                    }
                )
                self.assertEqual(result["gauges"]["success_rate_pct"], success)
                self.assertIsNone(result["gauges"]["latency_avg_ms"])
                self.assertIsNone(result["gauges"]["latency_p95_ms"])

    async def test_nonfinite_scalars_ranges_and_tables_are_json_safe(self):
        result = await self.snapshot(
            {
                'status=~"5.."': "NaN",
                "sum(rate(http_requests_total": "2",
                "up{": "+Inf",
                "duration_seconds_sum": "-Inf",
                "histogram_quantile": "NaN",
                "increase(": "Inf",
            },
            points=[
                [10, "0"],
                [11, "NaN"],
                [12, "+Inf"],
                [13, "-Inf"],
                ["Inf", "1"],
                [1e100, "1"],
                [14, "3"],
            ],
        )
        for key in (
            "error_rate_rps",
            "success_rate_pct",
            "latency_avg_ms",
            "latency_p95_ms",
            "backend_up",
        ):
            self.assertIsNone(result["gauges"][key])
        self.assertEqual(result["top_endpoints"], [])
        self.assertEqual(result["status_codes"], [])
        for series in result["series"].values():
            self.assertEqual(
                [(point["t"], point["v"]) for point in series], [(10, 0), (14, 3)]
            )
        self.assertIsNone(
            self.api._scalar({"data": {"resultType": "scalar", "result": [0, "NaN"]}})
        )


if __name__ == "__main__":
    unittest.main()
