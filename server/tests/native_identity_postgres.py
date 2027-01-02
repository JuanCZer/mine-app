"""Run the repository's HTTP and administration scenarios on separate temporary databases."""
import sys
import unittest

import objective4_postgres_runner as objective
import user_administration_postgres_runner as admin
from native_postgres import private_postgres


class NativeObjective(objective.DisposablePostgres):
    def __init__(self, pg):
        super().__init__('')
        self.pg = pg
        pg.run('createdb', self.database)
        self._configure_connections(pg.port)

    def _connection_string(self, port, username, password):
        return f'Host={self.pg.folder};Port={port};Database={self.database};Username={username};SSL Mode=Disable'

    def psql(self, statement, role, *, expected_success=True, timeout=30, step='SQL'):
        result = self.pg.query(self.database, statement, role=role, timeout=timeout)
        if (result.returncode == 0) != expected_success:
            raise objective.RunnerError(f'Resultado inesperado en {step}.')
        return result.stdout.strip()

    def restart(self):
        self.pg.restart()


class NativeAdministration(admin.DisposablePostgres):
    def __init__(self, pg):
        super().__init__('')
        self.pg = pg
        self.host = str(pg.folder)
        self.host_port = pg.port
        self.container_id = self.run_id

    def psql_result(self, database, sql, *, step, timeout=180):
        return self.pg.query(database, sql, timeout=timeout)

    def psql(self, database, sql, *, expected_success=True, step='SQL', timeout=180):
        result = self.psql_result(database, sql, step=step, timeout=timeout)
        if (result.returncode == 0) != expected_success:
            raise admin.RunnerError(f'Resultado inesperado en {step}.')
        return result.stdout.strip()

    def interactive_command(self):
        return ['psql', '-w', '-h', self.host, '-p', str(self.host_port)]


class IdentityIntegration(unittest.TestCase):
    def test_administration(self):
        with private_postgres() as pg:
            admin.run_scenarios(NativeAdministration(pg))

    def test_objective4(self):
        with private_postgres() as pg:
            objective._integration_scenarios(NativeObjective(pg))


if __name__ == '__main__':
    objective.validate_cli_arguments(sys.argv)
    unittest.main(verbosity=2)
