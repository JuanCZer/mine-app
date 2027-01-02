"""Runs the catalog validation snapshot contract against the public backend types."""
from pathlib import Path
import subprocess
import unittest


ROOT = next(path for path in Path(__file__).resolve().parents if (path / "server" / "MineApp.Api.csproj").is_file())
PROJECT = ROOT / "server/tests/harness" / "CatalogSnapshotHarness" / "CatalogSnapshotHarness.csproj"


class CatalogSnapshotTests(unittest.TestCase):
    def test_validation_freezes_catalog_codes_labels_and_versions(self) -> None:
        result = subprocess.run(
            ["dotnet", "run", "--project", str(PROJECT)],
            cwd=ROOT,
            text=True,
            capture_output=True,
            timeout=120,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_postgresql_save_uses_the_incident_transaction_and_locks_catalog_rows(self) -> None:
        source = (ROOT / "server" / "Data" / "PostgresNoteRepository.cs").read_text(
            encoding="utf-8"
        )
        self.assertGreaterEqual(source.count("FindCatalogInTransactionAsync"), 3)
        self.assertIn("FROM app.lock_catalog_option(@catalog_key, @code, @stage)", source)
        self.assertIn('command.Parameters.AddWithValue("catalog_key", key)', source)
        self.assertNotIn(
            "await catalogs.ValidateSelectionsAsync(request.Data, stage, current.Data, cancellationToken)",
            source,
        )

    def test_catalog_lock_is_identical_for_installs_and_upgrades(self) -> None:
        install = (ROOT / "server/Database/apply.sql").read_text(encoding="utf-8")
        upgrade = (ROOT / "docs/runbooks/catalog-option-lock-fix.sql").read_text(encoding="utf-8")
        self.assertEqual(upgrade.count("BEGIN;"), 1)
        self.assertTrue(upgrade.strip().endswith("COMMIT;"))
        change = upgrade.split("BEGIN;", 1)[1].rsplit("COMMIT;", 1)[0].strip()
        self.assertIn(change, install)
        self.assertIn("LANGUAGE sql VOLATILE SECURITY DEFINER", change)
        self.assertIn("SET search_path = pg_catalog, pg_temp", change)
        self.assertIn("FROM app.catalog_options AS c", change)
        self.assertIn("FOR SHARE", change)
        self.assertIn("REVOKE ALL ON FUNCTION app.lock_catalog_option(text, text, text) FROM PUBLIC", change)
        self.assertIn("GRANT EXECUTE ON FUNCTION app.lock_catalog_option(text, text, text) TO gds_app_runtime", change)


if __name__ == "__main__":
    unittest.main(verbosity=2)
