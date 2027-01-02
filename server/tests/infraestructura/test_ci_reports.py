"""The artifact gate must tie all three results to the same run and image graph."""
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[3]
DATABASE = 'postgres:17.6-alpine@sha256:ef257d85f76e48da1c64832459b59fcaba1a4dac97bf5d7450c77753542eee94'


class ReportGate(unittest.TestCase):
    def setUp(self):
        folder = self.enterContext(tempfile.TemporaryDirectory())
        self.target = Path(folder) / 'mine-checks'
        self.target.mkdir()
        self.env = dict(RUNNER_TEMP=folder, GITHUB_SHA='a' * 40, GITHUB_RUN_ID='23',
                        GITHUB_RUN_ATTEMPT='2', GRAPH='b' * 64, PATH=os.environ['PATH'])
        self.reports = {}
        for check in ('objective4', 'user-administration', 'images'):
            details = {'graph': 'b' * 64} if check == 'images' else {'database': DATABASE}
            self.reports[check] = dict(check=check, sha='a' * 40, run=23, attempt=2,
                                       platform=sys.platform, architecture=os.uname().machine,
                                       start=datetime.now(timezone.utc).isoformat(), seconds=1.3,
                                       exitCode=0, **details)
            self.write(check)

    def write(self, name, **changes):
        (self.target / (name + '.json')).write_text(json.dumps({**self.reports[name], **changes}))

    def verify(self, *, passed=False, partial=False):
        result = subprocess.run([sys.executable, ROOT / 'scripts/record-check.py',
                                 '--partial' if partial else '--verify'],
                                env=self.env, cwd=ROOT, text=True, capture_output=True, timeout=10)
        self.assertNotIn('private-sentinel', result.stdout + result.stderr)
        self.assertEqual(result.returncode, 0 if passed else 1, result.stderr)

    def test_missing_report_or_failure_must_never_certify_the_release(self):
        self.verify(passed=True)
        (self.target / 'images.json').unlink()
        self.verify()
        self.write('user-administration', exitCode=7)
        self.verify(partial=True, passed=True)
        self.write('images')
        self.verify()

    def test_mixed_runs_wrong_database_and_unexpected_fields_are_rejected(self):
        self.verify(passed=True)
        for change in [{'run': 12}, {'attempt': 1}, {'sha': 'c' * 40}, {'database': 'postgres:latest'},
                       {'check': 'images'}, {'exitCode': False}, {'seconds': -1},
                       {'extra': 'private-sentinel'}, {'architecture': 'private-sentinel'}]:
            with self.subTest(change=change):
                self.write('objective4', **change)
                self.verify()
        self.write('objective4')
        self.write('images', graph='c' * 64)
        self.verify()

    def test_no_unchecked_files_or_links_even_in_a_failed_job(self):
        self.verify(passed=True)
        extra = self.target / 'private-sentinel.json'
        extra.write_text('{}')
        self.verify(partial=True)
        extra.unlink()
        file = self.target / 'objective4.json'
        moved = file.rename(self.target.parent / file.name)
        file.symlink_to(moved)
        self.verify(partial=True)
