"""Identity behavior with a disk-backed SQLite test harness; no PostgreSQL claim.

Mutation targets: lost persistence, missing active/lockout checks, distinct public
failure results, seeded credentials, and password/role bypass in provisioning.
"""
from pathlib import Path
import os
import re
import subprocess
import tempfile
import unittest

ROOT = next(path for path in Path(__file__).resolve().parents if (path / "server" / "MineApp.Api.csproj").is_file())
PROJECT = ROOT / 'server/tests/harness/IdentityHarness/IdentityHarness.csproj'


class IdentityTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        result = subprocess.run(['dotnet', 'build', str(PROJECT), '--nologo'], capture_output=True, text=True)
        if result.returncode:
            raise RuntimeError(result.stdout + result.stderr)

    def scenario(self, name):
        with tempfile.TemporaryDirectory(prefix='gds-identity-') as directory:
            env = {k: v for k, v in os.environ.items() if k != 'GDS_PROVISION_PASSWORD'}
            result = subprocess.run(['dotnet', 'run', '--no-build', '--project', str(PROJECT), '--', name, str(Path(directory)/'identity.db')], env=env, capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_bootstrap_and_runtime_share_only_identity_policy(self): self.scenario('identity-policy')
    def test_cancel_initial_lookup(self): self.scenario('cancel-read')
    def test_user_survives_recreated_provider(self): self.scenario('persistence')
    def test_inactive_account_rejected(self): self.scenario('inactive')
    def test_unknown_and_wrong_password_share_public_result(self): self.scenario('uniform')
    def test_lockout_persists_and_blocks_correct_password(self): self.scenario('lockout')
    def test_administrative_provisioning_uses_identity_and_explicit_role(self): self.scenario('provision')

    def test_provision_rejects_14_characters(self): self.scenario('password-short')
    def test_provision_accepts_phrase_without_composition(self): self.scenario('password-phrase')
    def test_provision_preserves_spaces_and_unicode(self): self.scenario('password-unicode')
    def test_provision_uses_the_shared_128_unicode_scalar_maximum(self): self.scenario('provision-password-maximum')
    def test_runtime_updates_only_authentication_columns(self): self.scenario('runtime-boundary')
    def test_ineligible_accounts_pay_password_verification_cost(self): self.scenario('credential-cost')
    def test_password_length_is_bounded_before_hashing(self): self.scenario('password-maximum')
    def test_concurrent_failure_snapshots_cannot_bypass_lockout(self): self.scenario('concurrent-lockout')
    def test_session_rejects_zero_multiple_or_noncanonical_roles(self): self.scenario('session-role-cardinality')
    def test_change_password_policy_preserves_unicode_scalar_values(self): self.scenario('change-password-policy-runes')
    def test_bootstrap_factory_requires_deploy_url_with_verify_full_tls(self): self.scenario('bootstrap-config')

    def bootstrap_cli(self, role, deploy_url):
        env = dict(os.environ, GDS_PROVISION_PASSWORD='unrelated-secret-marker')
        env.update(POSTGRES_DEPLOY_URL=deploy_url, DOTNET_ENVIRONMENT='Production',
                   ASPNETCORE_ENVIRONMENT='Production')
        return subprocess.run(
            ['dotnet', str(ROOT / 'server/bin/Debug/net10.0/MineApp.Api.dll'),
             'provision-user', '--bootstrap', '--username', 'initial.admin',
             '--display-name', 'Initial Admin', '--role', role],
            env=env, stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=15,
        )

    def test_bootstrap_cli_rejects_other_roles_before_requesting_a_password(self):
        for role in ('operador', 'validador'):
            with self.subTest(role=role):
                result = self.bootstrap_cli(role, 'Host=127.0.0.1;Port=1;Database=unused;Ssl Mode=VerifyFull')
                self.assertEqual(result.returncode, 1)
                self.assertIn('rol administrador', result.stdout)

    def test_bootstrap_cli_requires_stdin_even_with_a_provision_password_in_the_environment(self):
        result = self.bootstrap_cli('administrador', 'Host=127.0.0.1;Port=1;Database=unused;Ssl Mode=VerifyFull')
        self.assertEqual(result.returncode, 1)
        self.assertIn('entrada estándar', result.stdout)
        self.assertNotIn('unrelated-secret-marker', result.stdout + result.stderr)

    def test_bootstrap_cli_rejects_insecure_deployment_connection_without_disclosure(self):
        result = self.bootstrap_cli('administrador', 'Host=127.0.0.1;Password=private-marker;Ssl Mode=Disable')
        self.assertEqual(result.returncode, 1)
        self.assertIn('No se pudo aprovisionar', result.stderr)
        self.assertNotIn('private-marker', result.stdout + result.stderr)
        self.assertNotIn('Exception', result.stderr)

    def test_runtime_grants_remove_table_update_before_limited_column_grant(self):
        sql = (ROOT/'server/Database/apply.sql').read_text()
        revoke = re.search(r'REVOKE UPDATE ON public\."AspNetUsers" FROM gds_app_runtime;', sql)
        self.assertIsNotNone(revoke, 'upgrades must revoke existing table-wide UPDATE')
        self.assertNotRegex(sql, r'GRANT UPDATE ON public\."AspNetUsers" TO gds_app_runtime;')
        grant = re.search(r'GRANT UPDATE\s*\(([^)]+)\) ON public\."AspNetUsers" TO gds_app_runtime;', sql)
        self.assertIsNotNone(grant, 'runtime requires an explicit column grant')
        self.assertLess(revoke.start(), grant.start())
        self.assertEqual(set(re.findall(r'"([^"]+)"', grant.group(1))), {
            'PasswordHash', 'SecurityStamp', 'ConcurrencyStamp', 'AccessFailedCount', 'LockoutEnd', 'UpdatedAt'})

    def test_no_demo_account_or_fixed_password_in_runtime_code_or_sql(self):
        # Explicit security regression guard required by the task brief.
        for path in (ROOT/'server').rglob('*'):
            if path.suffix not in ('.cs', '.sql') or {'bin', 'obj', 'tests'} & set(path.parts):
                continue
            text = path.read_text()
            self.assertNotIn('demo-user', text, str(path))
            self.assertNotIn('Demo123!', text, str(path))
            self.assertNotRegex(text, r'(?i)PasswordHash\s*=\s*"[^\"]+"', str(path))


if __name__ == '__main__': unittest.main()
