"""Private PostgreSQL fixture for integration tests. No TCP or external DSN."""
from contextlib import contextmanager
from pathlib import Path
import os
import subprocess
import tempfile

from objective4_postgres_runner import ROOT, _base_environment


class NativePostgres:
    port = 56312

    def __init__(self, directory: Path):
        self.folder = directory
        self.env = dict(_base_environment(os.environ), PGHOST=str(directory), PGPORT=str(self.port),
                        PGUSER='postgres', PGDATABASE='postgres', PGOPTIONS='-c client_min_messages=warning')
        self.ctl = ['pg_ctl', '-D', directory/'data', '-w']

    def run(self, *command, **kwargs):
        return subprocess.run(command, cwd=ROOT, env=self.env, text=True, capture_output=True,
                              check=True, timeout=90, **kwargs).stdout.strip()

    def restart(self):
        self.run(*self.ctl, '-m', 'fast', '-l', self.folder/'pg.log', 'restart')

    def query(self, database, sql, *, role='postgres', timeout=180):
        return subprocess.run(['psql', '-XqAtw', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=terse',
                               '-U', role, '-d', database], env=self.env, input=sql, text=True,
                              capture_output=True, timeout=timeout)


@contextmanager
def private_postgres(*, count_statements=False):
    # Short, owner-only directory for Unix sockets. Never log credentials from identity scenarios.
    with tempfile.TemporaryDirectory(prefix='mine-pg-', dir='/tmp') as folder:
        pg = NativePostgres(Path(folder))
        pg.run('initdb', '-D', pg.folder/'data', '-U', 'postgres', '--no-locale', '-E', 'UTF8',
               '--auth-host=reject', '--auth-local=trust')
        options = f"-c listen_addresses='' -k {folder} -p {pg.port} -c log_min_error_statement=panic"
        if count_statements:
            options += ' -c log_statement=all'
        pg.run(*pg.ctl, '-l', pg.folder/'pg.log', '-o', options, 'start')
        try:
            yield pg
        finally:
            pg.run(*pg.ctl, '-m', 'fast', 'stop')
