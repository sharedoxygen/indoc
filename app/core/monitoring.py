"""
Monitoring and metrics collection for the application
"""

import logging
import time
from functools import wraps
from typing import Any, Callable

from fastapi import Response
from prometheus_client import Counter, Gauge, Histogram, generate_latest
from starlette.types import ASGIApp, Message, Receive, Scope, Send

logger = logging.getLogger(__name__)

# Define metrics
http_requests_total = Counter(
    "http_requests_total", "Total HTTP requests", ["method", "endpoint", "status"]
)

http_request_duration_seconds = Histogram(
    "http_request_duration_seconds",
    "HTTP request duration in seconds",
    ["method", "endpoint"],
)

active_connections = Gauge(
    "websocket_active_connections", "Number of active WebSocket connections"
)

document_uploads_total = Counter(
    "document_uploads_total", "Total document uploads", ["status", "file_type"]
)

search_queries_total = Counter(
    "search_queries_total", "Total search queries", ["search_type"]
)

llm_requests_total = Counter(
    "llm_requests_total", "Total LLM requests", ["model", "status"]
)

llm_tokens_used = Counter(
    "llm_tokens_used_total", "Total LLM tokens used", ["model", "type"]
)

database_queries_total = Counter(
    "database_queries_total", "Total database queries", ["operation", "table"]
)

database_query_duration_seconds = Histogram(
    "database_query_duration_seconds",
    "Database query duration in seconds",
    ["operation", "table"],
)

celery_tasks_total = Counter(
    "celery_tasks_total", "Total Celery tasks", ["task_name", "status"]
)

celery_task_duration_seconds = Histogram(
    "celery_task_duration_seconds", "Celery task duration in seconds", ["task_name"]
)

# System metrics
system_memory_usage = Gauge("system_memory_usage_bytes", "System memory usage in bytes")

system_memory_usage_percent = Gauge(
    "system_memory_usage_percent", "System memory usage percentage"
)

system_cpu_usage = Gauge("system_cpu_usage_percent", "System CPU usage percentage")

system_disk_usage = Gauge(
    "system_disk_usage_bytes", "System disk usage in bytes", ["path"]
)

system_disk_usage_percent = Gauge(
    "system_disk_usage_percent", "System disk usage percentage", ["path"]
)

process_resident_memory_bytes_gauge = Gauge(
    "indoc_process_resident_memory_bytes", "inDoc API process resident memory in bytes"
)

# Business Analytics Metrics
document_views_total = Counter(
    "document_views_total",
    "Total document views",
    ["file_type", "user_role", "classification"],
)

document_downloads_total = Counter(
    "document_downloads_total", "Total document downloads", ["file_type", "user_role"]
)

user_activity_total = Counter(
    "user_activity_total", "Total user activity events", ["user_role", "activity_type"]
)

documents_by_classification = Gauge(
    "documents_by_classification_count",
    "Document count by classification",
    ["classification"],
)

documents_by_type = Gauge(
    "documents_by_type_count", "Document count by file type", ["file_type"]
)

users_by_role = Gauge("users_by_role_count", "User count by role", ["role"])

storage_usage_by_type = Gauge(
    "storage_usage_by_type_bytes", "Storage usage by file type", ["file_type"]
)


class MonitoringMiddleware:
    """Observe response headers once, without consuming or timing streamed bodies."""

    def __init__(self, app: ASGIApp, metrics_path: str):
        self.app = app
        self.metrics_path = metrics_path

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "websocket":
            await self._websocket(scope, receive, send)
            return
        if scope["type"] != "http" or scope["path"].rstrip("/") == self.metrics_path:
            await self.app(scope, receive, send)
            return

        start = time.perf_counter()

        async def send_response(message: Message) -> None:
            if message["type"] == "http.response.start":
                duration = time.perf_counter() - start
                # Routing has completed by now. Never label a 404 or early rejection
                # with the raw path, which can contain IDs or credentials.
                endpoint = getattr(scope.get("route"), "path", "unmatched")
                method = scope["method"]
                http_requests_total.labels(method, endpoint, message["status"]).inc()
                http_request_duration_seconds.labels(method, endpoint).observe(duration)
            await send(message)

        await self.app(scope, receive, send_response)

    async def _websocket(self, scope: Scope, receive: Receive, send: Send) -> None:
        accepted = False

        async def send_message(message: Message) -> None:
            nonlocal accepted
            await send(message)
            if message["type"] == "websocket.accept":
                active_connections.inc()
                accepted = True

        try:
            await self.app(scope, receive, send_message)
        finally:
            if accepted:
                active_connections.dec()


def monitor_function(func_name: str = None):
    """Decorator to monitor function execution"""

    def decorator(func: Callable) -> Callable:
        name = func_name or f"{func.__module__}.{func.__name__}"

        @wraps(func)
        async def async_wrapper(*args, **kwargs) -> Any:
            start_time = time.time()
            try:
                result = await func(*args, **kwargs)
                status = "success"
            except Exception as e:
                status = "error"
                logger.error(f"Error in {name}: {str(e)}")
                raise
            finally:
                duration = time.time() - start_time
                logger.info(
                    f"{name} completed in {duration:.2f}s with status: {status}"
                )

            return result

        @wraps(func)
        def sync_wrapper(*args, **kwargs) -> Any:
            start_time = time.time()
            try:
                result = func(*args, **kwargs)
                status = "success"
            except Exception as e:
                status = "error"
                logger.error(f"Error in {name}: {str(e)}")
                raise
            finally:
                duration = time.time() - start_time
                logger.info(
                    f"{name} completed in {duration:.2f}s with status: {status}"
                )

            return result

        # Return appropriate wrapper based on function type
        import asyncio

        if asyncio.iscoroutinefunction(func):
            return async_wrapper
        else:
            return sync_wrapper

    return decorator


def monitor_database_query(operation: str, table: str):
    """Context manager for monitoring database queries"""

    class DatabaseMonitor:
        def __enter__(self):
            self.start_time = time.time()
            return self

        def __exit__(self, exc_type, exc_val, exc_tb):
            duration = time.time() - self.start_time

            database_queries_total.labels(operation=operation, table=table).inc()

            database_query_duration_seconds.labels(
                operation=operation, table=table
            ).observe(duration)

            if exc_type:
                logger.error(
                    f"Database query error ({operation} on {table}): {exc_val}"
                )

    return DatabaseMonitor()


def monitor_celery_task(task_name: str):
    """Decorator for monitoring Celery tasks"""

    def decorator(func: Callable) -> Callable:
        @wraps(func)
        def wrapper(*args, **kwargs) -> Any:
            start_time = time.time()
            try:
                result = func(*args, **kwargs)
                status = "success"
            except Exception as e:
                status = "error"
                logger.error(f"Celery task {task_name} error: {str(e)}")
                raise
            finally:
                duration = time.time() - start_time

                celery_tasks_total.labels(task_name=task_name, status=status).inc()

                celery_task_duration_seconds.labels(task_name=task_name).observe(
                    duration
                )

            return result

        return wrapper

    return decorator


_process = None


def sample_host_gauges() -> dict[str, float]:
    """Share non-blocking samples between the scrape and the local fallback."""
    global _process
    try:
        import psutil
    except ImportError:
        return {}

    values = {}
    try:
        memory = psutil.virtual_memory()
        values.update(
            memory_pct=memory.percent,
            memory_used_bytes=memory.used,
            memory_total_bytes=memory.total,
        )
    except (OSError, psutil.Error):
        pass
    try:
        root = psutil.disk_usage("/")
        values.update(
            disk_pct=root.percent,
            disk_used_bytes=root.used,
            disk_total_bytes=root.total,
        )
    except (OSError, psutil.Error):
        pass
    try:
        # The first non-blocking CPU readings only establish a baseline. A new
        # Process on every poll would always report the initial zero.
        proc = _process or psutil.Process()
        cpu = psutil.cpu_percent(interval=None)
        process_cpu = proc.cpu_percent(interval=None)
        if _process is not None:
            values.update(cpu_pct=cpu, process_cpu_pct=process_cpu)
        _process = proc
        values["process_rss_bytes"] = proc.memory_info().rss
    except (OSError, psutil.Error):
        pass
    return values


async def collect_system_metrics():
    values = sample_host_gauges()
    # Don't export a stale or default-zero reading if a sample failed.
    missing = float("nan")
    system_memory_usage.set(values.get("memory_used_bytes", missing))
    system_memory_usage_percent.set(values.get("memory_pct", missing))
    system_cpu_usage.set(values.get("cpu_pct", missing))
    process_resident_memory_bytes_gauge.set(values.get("process_rss_bytes", missing))
    system_disk_usage.labels(path="/").set(values.get("disk_used_bytes", missing))
    system_disk_usage_percent.labels(path="/").set(values.get("disk_pct", missing))


async def metrics_endpoint() -> Response:
    """Endpoint to expose Prometheus metrics"""
    # Collect system metrics before generating response
    await collect_system_metrics()

    metrics = generate_latest()
    return Response(content=metrics, media_type="text/plain")


# Alert rules configuration
ALERT_RULES = {}


class AlertManager:
    """Manage and send alerts"""

    def __init__(self):
        self.alerts_sent = {}

    async def check_alerts(self):
        """Check all alert conditions and send notifications"""
        for alert_name, alert_config in ALERT_RULES.items():
            try:
                if alert_config["condition"]():
                    await self.send_alert(
                        alert_name, alert_config["message"], alert_config["severity"]
                    )
            except Exception as e:
                logger.error(f"Error checking alert {alert_name}: {str(e)}")

    async def send_alert(self, alert_name: str, message: str, severity: str):
        """Send alert notification"""
        # Implement rate limiting to avoid alert spam
        import time

        current_time = time.time()

        if alert_name in self.alerts_sent:
            last_sent = self.alerts_sent[alert_name]
            if current_time - last_sent < 300:  # 5 minutes cooldown
                return

        self.alerts_sent[alert_name] = current_time

        # Log the alert
        logger.warning(f"ALERT [{severity}] {alert_name}: {message}")

        # Send to external services (implement as needed)
        # await self.send_to_slack(message, severity)
        # await self.send_to_email(message, severity)
        # await self.send_to_pagerduty(message, severity)
