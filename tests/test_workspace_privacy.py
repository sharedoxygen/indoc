"""Isolated workspace privacy checks: python3 -IB tests/test_workspace_privacy.py -v"""

import json
import sys
import unittest
from enum import Enum
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import ANY, AsyncMock, MagicMock, Mock, patch
from uuid import uuid4

import httpx
from fastapi import FastAPI, HTTPException, Response, WebSocket, WebSocketDisconnect
from fastapi.routing import APIRoute


class UserRole(str, Enum):
    ADMIN = "Admin"
    MANAGER = "Manager"
    ANALYST = "Analyst"
    VIEWER = "Viewer"
    REVIEWER = "Reviewer"
    UPLOADER = "Uploader"
    COMPLIANCE = "Compliance"


async def no_db():
    return None


def load_module(path, imports=None):
    spec = spec_from_file_location(
        f"isolated_{Path(path).stem}", Path(__file__).resolve().parents[1] / path
    )
    module = module_from_spec(spec)
    with patch.dict(sys.modules, imports or {}):
        spec.loader.exec_module(module)
    return module


def load_endpoint(name, imports):
    return load_module(
        f"app/api/v1/endpoints/{name}.py",
        {
            "app.api.deps": SimpleNamespace(
                get_db=no_db, get_current_active_user=lambda: None
            ),
            "app.models.user": SimpleNamespace(User=SimpleNamespace, UserRole=UserRole),
            "sqlalchemy.ext.asyncio": SimpleNamespace(AsyncSession=object),
            **imports,
        },
    )


class AdminAccessTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.settings = SimpleNamespace(API_PREFIX="/v1")
        self.sessions = MagicMock()
        self.imports = {
            "app.core.config": SimpleNamespace(settings=self.settings),
            "app.db.session": SimpleNamespace(
                get_db=no_db, AsyncSessionLocal=self.sessions
            ),
        }
        # security.py constructs FieldEncryption at import. Neither the key store nor
        # a real cipher should be reachable while loading the actual RBACChecker.
        self.security = load_module(
            "app/core/security.py",
            {
                **self.imports,
                "app.core.key_management": SimpleNamespace(
                    key_manager=SimpleNamespace(
                        get_or_create_field_encryption_key=lambda: ""
                    )
                ),
                "app.models.user": SimpleNamespace(User=SimpleNamespace),
                "sqlalchemy.ext.asyncio": SimpleNamespace(AsyncSession=object),
                "jose": SimpleNamespace(JWTError=ValueError, jwt=None),
                "passlib.context": SimpleNamespace(CryptContext=Mock()),
                "cryptography.fernet": SimpleNamespace(Fernet=lambda _: None),
                "cryptography.hazmat.primitives": SimpleNamespace(hashes=None),
                "cryptography.hazmat.primitives.kdf.pbkdf2": SimpleNamespace(
                    PBKDF2HMAC=None
                ),
            },
        )
        self.imports["app.core.security"] = self.security

    async def test_every_diagnostic_route_enforces_the_shared_admin_dependency(self):
        imports = {
            **self.imports,
            "app.core.monitoring": SimpleNamespace(sample_host_gauges=Mock()),
            "app.models.document": SimpleNamespace(Document=object),
            "app.services.search.elasticsearch_service": SimpleNamespace(
                get_elasticsearch_service=Mock()
            ),
            "app.services.search.qdrant_service": SimpleNamespace(
                get_qdrant_service=Mock()
            ),
            "sqlalchemy": SimpleNamespace(select=None, func=None),
            "sqlalchemy.orm": SimpleNamespace(joinedload=None),
        }
        app = FastAPI(openapi_url=None)
        for name in ("settings", "monitoring", "search_inspector", "logs"):
            app.include_router(
                load_endpoint(name, imports).router, prefix="/" + name.replace("_", "-")
            )

        http_routes = [route for route in app.routes if isinstance(route, APIRoute)]
        routes = {
            (method, route.path) for route in http_routes for method in route.methods
        }
        self.assertLessEqual(
            {
                ("GET", "/settings/"),
                ("GET", "/settings/admin"),
                ("PUT", "/settings/admin"),
                ("GET", "/settings/features"),
                ("GET", "/settings/health/dependencies"),
                ("GET", "/monitoring/snapshot"),
                ("GET", "/logs/available"),
                ("GET", "/logs/view/{log_name}"),
                ("GET", "/logs/download/{log_name}"),
                ("POST", "/logs/clear/{log_name}"),
                ("GET", "/search-inspector/stats"),
                ("GET", "/search-inspector/elasticsearch"),
                ("GET", "/search-inspector/qdrant"),
                ("GET", "/search-inspector/postgresql"),
            },
            routes,
        )
        for route in http_routes:
            with self.subTest(path=route.path, methods=route.methods):
                self.assertTrue(
                    any(
                        dep.call is self.security.require_admin
                        for dep in route.dependant.dependencies
                    )
                )
            # Keep FastAPI's dependency graph intact without ever running a probe or query.
            route.dependant.call = AsyncMock(return_value=Response(status_code=204))

        user = SimpleNamespace(is_active=True)
        app.dependency_overrides[self.security.get_current_user] = lambda: user
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            cases = [(role, True) for role in UserRole] + [(UserRole.ADMIN, False)]
            for role, active in cases:
                user.role, user.is_active = role, active
                for method, path in sorted(routes):
                    with self.subTest(
                        role=role, active=active, method=method, path=path
                    ):
                        response = await client.request(
                            method,
                            path.format(log_name="backend"),
                            json={} if method == "PUT" else None,
                        )
                        expected = 204 if active and role == UserRole.ADMIN else 403
                        self.assertEqual(response.status_code, expected)

    async def test_admin_connection_urls_strip_credentials_queries_and_fragments(self):
        vars(self.settings).update(
            POSTGRES_HOST="db",
            POSTGRES_PORT=5432,
            POSTGRES_DB="docs",
            POSTGRES_USER="app",
            ELASTICSEARCH_URL="https://operator:private@search:9200/index?key=private#private",
            ELASTICSEARCH_INDEX="docs",
            QDRANT_URL="https://operator:p%40private@[::1]:6333/v1?token=private#private",
            QDRANT_COLLECTION="vectors",
            REDIS_URL="redis://:private@cache:6379/2?password=private#private",
            OLLAMA_BASE_URL="https://operator:private@models:11434/api?auth=private#private",
            OLLAMA_MODEL="model",
            LLM_TIMEOUT_S=10,
            TEMP_REPO_PATH="tmp",
            STORAGE_PATH="storage",
        )
        result = await load_endpoint("settings", self.imports).get_admin_settings()
        self.assertEqual(result["elasticsearch"]["url"], "https://search:9200/index")
        self.assertEqual(result["qdrant"]["url"], "https://[::1]:6333/v1")
        self.assertEqual(result["redis"]["url"], "redis://cache:6379/2")
        self.assertEqual(result["ollama"]["base_url"], "https://models:11434/api")
        self.assertNotIn("operator", json.dumps(result))
        self.assertNotIn("private", json.dumps(result))

    async def test_monitoring_never_returns_embedded_service_credentials(self):
        self.settings.GRAFANA_URL = (
            "https://admin:private@graphs/ui/?token=private#private"
        )
        self.settings.PROMETHEUS_URL = "https://admin:private@metrics/"
        api = load_endpoint(
            "monitoring",
            {
                **self.imports,
                "app.core.monitoring": SimpleNamespace(sample_host_gauges=lambda: {}),
            },
        )
        api._dependency_health = AsyncMock(return_value={"overall": "healthy"})
        client = MagicMock()
        client.__aenter__.return_value.get = AsyncMock(
            side_effect=RuntimeError("private")
        )
        api.httpx = SimpleNamespace(AsyncClient=lambda **kwargs: client)
        result = await api.monitoring_snapshot()
        self.assertEqual(result["grafana_url"], "https://graphs/ui")
        self.assertEqual(result["prometheus_url"], "https://metrics")
        self.assertNotIn("private", json.dumps(result))

    def files_api(self):
        scope = AsyncMock()
        dlp = Mock()
        dlp.DLPPolicy.can_export.return_value = (True, None)
        dlp.DLPPolicy.requires_watermark.return_value = False
        dlp.export_limiter.check_export_limit.return_value = (True, None)
        return load_endpoint(
            "files",
            {
                **self.imports,
                "app.core.dlp": dlp,
                "app.core.document_scope": SimpleNamespace(
                    get_effective_document_ids=scope
                ),
                "app.models.audit": SimpleNamespace(AuditLog=Mock()),
                "app.models.document": SimpleNamespace(Document=Mock()),
                "app.schemas.document": load_module("app/schemas/document.py"),
                "app.services.document_processor": SimpleNamespace(
                    DocumentProcessor=Mock()
                ),
                "app.services.storage.base": SimpleNamespace(build_object_key=Mock()),
                "app.services.storage.factory": SimpleNamespace(
                    get_primary_storage=Mock(), get_secondary_storage=Mock()
                ),
                "app.services.virus_scanner": SimpleNamespace(VirusScanner=Mock()),
                "sqlalchemy": SimpleNamespace(select=Mock(), func=Mock()),
            },
        )

    async def test_bulk_delete_requires_admin_and_isolates_failures(self):
        api = self.files_api()
        app = FastAPI()
        app.include_router(api.router)
        user = SimpleNamespace(
            id=1,
            email="user@example.test",
            role=UserRole.MANAGER,
            tenant_id=uuid4(),
            is_active=True,
        )
        docs = [SimpleNamespace(id=i, uuid=uuid4()) for i in range(4)]
        ids = [str(doc.uuid) for doc in docs]
        rows = Mock()
        rows.scalars.return_value.all.return_value = docs
        db = Mock(execute=AsyncMock(return_value=rows), rollback=AsyncMock())
        app.dependency_overrides[self.security.get_current_user] = lambda: user
        app.dependency_overrides[no_db] = lambda: db
        api.get_effective_document_ids.return_value = {0, 1, 2}
        delete = AsyncMock(side_effect=[None, RuntimeError("private"), None])
        service = Mock(return_value=SimpleNamespace(delete_document_atomic=delete))
        endpoint = "/bulk-action?action=delete"
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test"
        ) as client:
            response = await client.post(endpoint, json=ids)
            self.assertEqual(response.status_code, 403)
            user.role = UserRole.ADMIN
            for invalid in ([], [ids[0], "bad-id"], [ids[0]] * 101):
                response = await client.post(endpoint, json=invalid)
                self.assertEqual(response.status_code, 400)
            db.execute.assert_not_awaited()
            with patch.dict(
                sys.modules,
                {
                    "app.services.atomic_deletion_service": SimpleNamespace(
                        AtomicDeletionService=service
                    )
                },
            ), self.assertLogs(api.logger, level="ERROR"):
                response = await client.post(endpoint, json=ids)

        self.assertEqual(response.status_code, 200)
        self.assertNotIn("private", response.text)
        result = response.json()
        self.assertEqual(result["deleted"], [ids[0], ids[2]])
        self.assertEqual((result["success"], result["errors"]), (2, 2))
        self.assertEqual(
            [call.kwargs["document_id"] for call in delete.await_args_list], ids[:3]
        )
        delete.assert_awaited_with(
            document_id=ids[2],
            tenant_id=user.tenant_id,
            user_id=user.id,
            user_email=user.email,
            user_role="Admin",
        )
        db.rollback.assert_awaited_once()
        db.delete.assert_not_called()
        self.assertEqual(api.AuditLog.call_args.kwargs["action"], "bulk_delete")

    async def test_library_links_previews_and_downloads_follow_document_scope(self):
        api = self.files_api()
        scope = api.get_effective_document_ids
        doc = SimpleNamespace(
            id=2,
            uuid="test-file",
            filename="Review.pdf",
            file_type="pdf",
            file_size=42,
            status="indexed",
            virus_scan_status="clean",
            uploaded_by=5,
            tenant_id="workspace",
            created_at="2026-01-20T12:00:00",
            updated_at="2026-01-20T12:00:00",
            storage_path="/private/storage",
            error_message="private",
            classification="INTERNAL",
        )
        api.Path = Mock(return_value=Mock(exists=Mock(return_value=True)))
        api.FileResponse = Mock()
        db = Mock(execute=AsyncMock(return_value=Mock(scalar_one_or_none=lambda: doc)))
        user = SimpleNamespace(
            id=1, email="user@example.test", tenant_id="workspace", is_active=True
        )
        for role in (UserRole.VIEWER, UserRole.MANAGER):
            user.role = role
            for allowed, tenant in ((set(), "workspace"), ({doc.id}, "different")):
                scope.return_value = allowed
                doc.tenant_id = tenant
                for endpoint in (
                    api.get_document,
                    api.preview_document,
                    api.download_document,
                ):
                    with self.subTest(
                        role=role, endpoint=endpoint.__name__, tenant=tenant
                    ):
                        with self.assertRaises(HTTPException) as denied:
                            await endpoint(doc.uuid, user, db)
                        self.assertEqual(denied.exception.status_code, 403)
            doc.tenant_id = "workspace"
            scope.return_value = {doc.id}
            result = await api.get_document(doc.uuid, user, db)
            self.assertFalse(result.can_edit)
            self.assertNotIn("private", result.model_dump_json())
            with self.assertRaises(HTTPException) as denied:
                await api.update_document(
                    doc.uuid, api.DocumentUpdate(title="Edit"), user, db
                )
            self.assertEqual(denied.exception.status_code, 403)
            await api.preview_document(doc.uuid, user, db)
            await api.download_document(doc.uuid, user, db)
            self.assertEqual(api.AuditLog.call_args.kwargs["action"], "download")
            self.assertEqual(api.AuditLog.call_args.kwargs["user_role"], role.value)
            scope.assert_awaited_with(
                db, user, selected_ids={doc.id}, enforce_classification=True
            )
        self.assertEqual(api.FileResponse.call_count, 4)
        doc.uploaded_by = user.id
        self.assertTrue((await api.get_document(doc.uuid, user, db)).can_edit)
        for route in api.router.routes:
            if route.path in ("/folder/delete", "/{document_id}") and route.methods & {
                "DELETE",
                "POST",
            }:
                self.assertTrue(
                    any(
                        dep.call is self.security.require_admin
                        for dep in route.dependant.dependencies
                    )
                )

    async def tail(self, token, auth_result):
        self.sessions.reset_mock()
        logs = load_endpoint("logs", self.imports)
        self.assertIs(logs.require_admin, self.security.require_admin)
        self.assertIs(logs.authenticate_token, self.security.get_current_user)
        logs.authenticate_token = AsyncMock(side_effect=[auth_result])
        logs._is_docker_container = Mock(return_value=False)
        logs._get_docker_logs = Mock()
        logs._get_log_file_path = Mock()
        logs.open = MagicMock()
        stream = logs.open.return_value.__enter__.return_value
        stream.readline.side_effect = ["INFO: test entry\n", WebSocketDisconnect()]
        socket = AsyncMock(spec=WebSocket)
        auth = {"type": "auth"}
        if token is not None:
            auth["token"] = f"Bearer {token}"
        socket.receive_text.return_value = json.dumps(auth)
        await logs.websocket_tail_logs(socket, "backend")
        if token:
            logs.authenticate_token.assert_awaited_once_with(
                token=token, db=self.sessions.return_value.__aenter__.return_value
            )
        else:
            logs.authenticate_token.assert_not_awaited()
            self.sessions.assert_not_called()
        return logs, socket

    async def test_log_tail_rejects_before_any_log_access(self):
        for token, auth_result in (
            (None, None),
            ("", None),
            ("invalid", HTTPException(401, "private authentication detail")),
            ("manager", SimpleNamespace(role=UserRole.MANAGER, is_active=True)),
            ("inactive", SimpleNamespace(role=UserRole.ADMIN, is_active=False)),
        ):
            with self.subTest(token=token):
                logs, socket = await self.tail(token, auth_result)
                logs._is_docker_container.assert_not_called()
                logs._get_docker_logs.assert_not_called()
                logs._get_log_file_path.assert_not_called()
                logs.open.assert_not_called()
                socket.send_json.assert_not_awaited()
                socket.close.assert_awaited_once_with(code=1008, reason=ANY)
                self.assertNotIn("private", socket.close.await_args.kwargs["reason"])

    async def test_active_admin_can_tail_a_log(self):
        admin = SimpleNamespace(role=UserRole.ADMIN, is_active=True)
        logs, socket = await self.tail("authorized", admin)
        self.sessions.return_value.__aexit__.assert_awaited_once()
        logs._get_log_file_path.assert_called_once_with("backend")
        connected, entry = [call.args[0] for call in socket.send_json.await_args_list]
        self.assertEqual(connected["type"], "connected")
        self.assertEqual(entry["type"], "log_entry")
        self.assertEqual(entry["entry"]["message"], "test entry")


class ResearchPrivacyTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.service = Mock()
        self.api = load_endpoint(
            "agent",
            {
                "app.schemas.agent": load_module("app/schemas/agent.py"),
                "app.services.agent.agent_service": SimpleNamespace(
                    AgentService=Mock(return_value=self.service)
                ),
            },
        )
        self.user = SimpleNamespace(id=1, role=UserRole.MANAGER)
        self.request = self.api.AgentRunRequest(goal="Check renewal terms")
        self.tool = dict(
            step=1,
            action="read_document",
            thought="private reasoning",
            action_input={"document_id": "private ID"},
        )
        self.step = dict(**self.tool, observation="private source")

    async def stream(self, *events):
        async def run_stream(**kwargs):
            for event in events:
                if isinstance(event, Exception):
                    raise event
                yield event

        self.service.run_stream = run_stream
        response = await self.api.stream_agent(
            self.request, db=None, current_user=self.user
        )
        self.assertEqual(response.media_type, "text/event-stream")
        frames = []
        async for chunk in response.body_iterator:
            self.assertTrue(chunk.startswith("data: ") and chunk.endswith("\n\n"))
            frames.append(json.loads(chunk.removeprefix("data: ")))
        return frames

    async def test_stream_preserves_activity_and_answer_but_only_admin_sees_trace(self):
        final = {
            "type": "final",
            "final_answer": "Renew in May",
            "iterations": 1,
            "stopped_reason": "completed",
        }
        trace = [
            {"type": "tool_start", **self.tool},
            {"type": "step", **self.step},
            final,
        ]
        public = [
            {"type": "tool_start", "step": 1, "action": "read_document"},
            {"type": "step", "step": 1, "action": "read_document"},
            final,
        ]
        for role in UserRole:
            with self.subTest(role=role):
                self.user.role = role
                frames = await self.stream(*trace)
                self.assertEqual(frames, trace if role == UserRole.ADMIN else public)

    async def test_stream_redacts_reported_errors_and_exceptions(self):
        for failure in (
            {"type": "error", "message": "private backend"},
            RuntimeError("private failure"),
        ):
            with self.subTest(failure=failure), patch.object(self.api, "logger"):
                frames = await self.stream(failure)
                self.assertEqual(
                    frames,
                    [{"type": "error", "message": "Research could not be completed."}],
                )

    def test_follow_up_and_history_keep_sources_without_stored_diagnostics(self):
        schema = load_module("app/schemas/conversation.py")
        public = {
            "scope": "selected",
            "sources": [{"id": "source"}],
            "document_ids": ["source"],
        }
        stored = SimpleNamespace(
            id="185a056a-73b4-4bd1-9a19-566670597f0c",
            conversation_id="d2c093a0-426e-476d-8fdd-e8a802840a00",
            role="assistant",
            content="Renew in May",
            created_at="2026-01-20T12:00:00",
            message_metadata={
                **public,
                "context_metadata": {"error": "private path"},
                "model_used": "private provider",
                "token_budget": 2000,
            },
        )
        response = schema.MessageResponse.from_orm(stored)
        self.assertEqual(response.metadata, public)
        self.assertNotIn("private", response.model_dump_json(by_alias=True))
        self.assertIn("model_used", stored.message_metadata)

    async def test_non_stream_failure_does_not_disclose_backend_details(self):
        self.service.run = AsyncMock(side_effect=RuntimeError("private failure"))
        with patch.object(self.api, "logger"), self.assertRaises(
            HTTPException
        ) as caught:
            await self.api.run_agent(self.request, db=None, current_user=self.user)
        self.assertEqual(caught.exception.status_code, 500)
        self.assertNotIn("private", caught.exception.detail)

    async def test_non_stream_preserves_answer_but_only_admin_sees_trace(self):
        self.service.run = AsyncMock(
            return_value=SimpleNamespace(
                goal=self.request.goal,
                final_answer="Renew in May",
                steps=[SimpleNamespace(**self.step)],
                iterations=1,
                stopped_reason="completed",
                tools_available=["read_document"],
            )
        )
        for role in UserRole:
            with self.subTest(role=role):
                self.user.role = role
                result = await self.api.run_agent(
                    self.request, db=None, current_user=self.user
                )
                self.assertEqual(result.final_answer, "Renew in May")
                expected = (
                    self.step
                    if role == UserRole.ADMIN
                    else {
                        "step": 1,
                        "action": "read_document",
                        "thought": "",
                        "action_input": {},
                        "observation": "",
                    }
                )
                self.assertEqual(
                    [step.model_dump() for step in result.steps], [expected]
                )
                if role != UserRole.ADMIN:
                    self.assertNotIn("private", result.model_dump_json())


if __name__ == "__main__":
    unittest.main()
