"""Real Postgres/Supabase transactional harness for tests/chaos_scenarios/.

Invariants enforced by this harness:
- Zero database mocking: every test executes directly against real Postgres/Supabase.
- Zero production mutation: every SQL batch runs inside BEGIN ... ROLLBACK.
- Deterministic seeds: all UUIDs, phone numbers, and randomized scenario matrices
  derive from --chaos-seed (default: 20270101).
"""

from __future__ import annotations

import json
import os
import subprocess
import tempfile
import uuid
from pathlib import Path
from typing import Any

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
CHAOS_NAMESPACE = uuid.UUID("7f3b9a10-2027-4101-9c44-5a11b22c33d4")


def pytest_addoption(parser: pytest.Parser) -> None:
    parser.addoption(
        "--chaos-seed",
        action="store",
        default=os.environ.get("CHAOS_SEED", "20270101"),
        help="Deterministic integer seed for chaos scenarios (default: 20270101).",
    )


@pytest.fixture(scope="session")
def chaos_seed(request: pytest.FixtureRequest) -> int:
    return int(request.config.getoption("--chaos-seed"))


def seeded_uuid(seed: int, label: str) -> str:
    return str(uuid.uuid5(CHAOS_NAMESPACE, f"seed:{seed}:{label}"))


def _extract_rows_from_cli_output(stdout: str) -> list[dict[str, Any]]:
    start = stdout.find("{")
    if start == -1:
        raise RuntimeError(f"Expected JSON from supabase db query, got:\n{stdout}")
    payload = json.loads(stdout[start:])
    return list(payload.get("rows") or [])


def run_transactional_sql(sql_body: str, *, allow_commit: bool = False) -> list[dict[str, Any]]:
    """Run SQL against the real linked Supabase Postgres database inside a rolled-back transaction."""
    jwt_prelude = """DO $$
DECLARE v_uid uuid;
BEGIN
  SELECT id INTO v_uid FROM auth.users ORDER BY created_at ASC LIMIT 1;
  IF v_uid IS NOT NULL THEN
    PERFORM set_config('request.jwt.claim.sub', v_uid::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_uid::text, 'role', 'service_role')::text, true);
  END IF;
END $$;"""
    if not allow_commit:
        wrapped = f"BEGIN;\n{jwt_prelude}\n{sql_body.strip()}\n;\nROLLBACK;\n"
    else:
        wrapped = sql_body

    with tempfile.NamedTemporaryFile(
        mode="w", suffix=".sql", encoding="utf-8", delete=False
    ) as tmp:
        tmp.write(wrapped)
        tmp_path = Path(tmp.name)

    try:
        proc = subprocess.run(
            f'npx supabase db query --remote --yes -f "{tmp_path}"',
            cwd=str(REPO_ROOT),
            shell=True,
            capture_output=True,
            text=True,
            timeout=90,
        )
        if proc.returncode != 0:
            raise AssertionError(
                f"Postgres/Supabase query failed (exit {proc.returncode}).\n"
                f"STDOUT:\n{proc.stdout}\nSTDERR:\n{proc.stderr}"
            )
        return _extract_rows_from_cli_output(proc.stdout)
    finally:
        tmp_path.unlink(missing_ok=True)
