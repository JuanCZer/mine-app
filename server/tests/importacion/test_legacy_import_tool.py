from __future__ import annotations

import os
from pathlib import Path
import subprocess
import unittest


ROOT = next(path for path in Path(__file__).resolve().parents if (path / "server" / "MineApp.Api.csproj").is_file())
PROJECT = ROOT / "backend-import" / "LegacyImport.Tool.csproj"


class LegacyImportToolTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.configuration = os.environ.get("GDS_TEST_IMPORT_CONFIGURATION", "Debug")
        if cls.configuration not in ("Debug", "Release"):
            raise ValueError("GDS_TEST_IMPORT_CONFIGURATION debe ser Debug o Release.")
        cls.environment = {
            key: value
            for key, value in os.environ.items()
            if key.lower() != "postgres_deploy_url" and not key.lower().startswith("connectionstrings__")
        }
        build = subprocess.run(
            ["dotnet", "build", str(PROJECT), "--configuration", cls.configuration, "--nologo"],
            cwd=ROOT, env=cls.environment, capture_output=True, text=True, timeout=180,
        )
        if build.returncode:
            raise RuntimeError(build.stdout + build.stderr)

    def run_tool(self, *arguments: str, connection: str | None = None) -> subprocess.CompletedProcess[str]:
        environment = self.environment.copy()
        if connection is not None:
            environment["POSTGRES_DEPLOY_URL"] = connection
        return subprocess.run(
            ["dotnet", "run", "--no-build", "--configuration", self.configuration,
             "--project", str(PROJECT), "--", *arguments],
            cwd=ROOT,
            env=environment,
            text=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            timeout=30,
        )

    def test_requires_deployment_connection(self) -> None:
        completed = self.run_tool("analyze")
        self.assertEqual(completed.returncode, 1, completed.stdout)
        self.assertIn("POSTGRES_DEPLOY_URL", completed.stdout)

    def test_rejects_non_verifying_tls_without_leaking_connection(self) -> None:
        secret = "do-not-log-this-password"
        completed = self.run_tool(
            "analyze",
            connection=f"postgresql://operator:{secret}@127.0.0.1:5432/mine_app?sslmode=require",
        )
        self.assertEqual(completed.returncode, 1, completed.stdout)
        self.assertNotIn(secret, completed.stdout)
        self.assertIn("No se pudo ejecutar la importación", completed.stdout)


if __name__ == "__main__":
    unittest.main(verbosity=2)
