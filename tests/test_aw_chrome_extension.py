"""AW Chrome extension: framing.js unit tests (node) + download routes."""
from __future__ import annotations

import io
import os
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from proxy_app import routes  # noqa: E402
from tests.test_cookie_store import FakeCtx  # noqa: E402
from proxy_app.cookie_store import CookieStore  # noqa: E402


def test_framing_js_node_suite():
    node = shutil.which("node")
    if node is None:
        # Fail (not skip) under CI so the suite cannot silently stop running.
        if os.environ.get("CI"):
            pytest.fail("node is required to run tests/js/framing.test.mjs in CI")
        pytest.skip("node not installed (local run)")
    proc = subprocess.run([node, "--test", str(ROOT / "tests" / "js" / "framing.test.mjs")],
                          capture_output=True, text=True, timeout=120)
    assert proc.returncode == 0, proc.stdout + proc.stderr


@pytest.fixture
def client():
    ctx = FakeCtx()
    return TestClient(routes.build_app(ctx, CookieStore(ctx)))


def _names(resp):
    return set(zipfile.ZipFile(io.BytesIO(resp.content)).namelist())


def test_aw_chrome_zip(client, monkeypatch):
    monkeypatch.setenv("AW_WORKSPACE", "acme")
    resp = client.get("/extensions/aw-chrome.zip")
    assert resp.status_code == 200
    assert "aw-chrome-extension.zip" in resp.headers["content-disposition"]
    names = _names(resp)
    assert {"manifest.json", "popup.js", "popup.html", "framing.js", "background.js"} <= names
    popup = zipfile.ZipFile(io.BytesIO(resp.content)).read("popup.js").decode()
    assert 'const DEFAULT_HOST = "api.acme.workspace.aw.tekflox.com";' in popup


def test_aw_sync_zip_unchanged(client):
    resp = client.get("/extensions/chrome.zip")
    assert resp.status_code == 200
    assert "aw-sync-chrome-extension.zip" in resp.headers["content-disposition"]
    assert _names(resp) == {"manifest.json", "popup.html", "popup.js", "icon16.png", "icon48.png"}
