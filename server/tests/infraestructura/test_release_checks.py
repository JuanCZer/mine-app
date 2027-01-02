"""Fail closed when local build, scanning or promotion evidence is missing."""
import importlib.util
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[3]
SPEC = importlib.util.spec_from_file_location('images', ROOT / 'scripts' / 'verify-images.py')
images = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(images)

LAYERS = ['sha256:' + 'b' * 64]
RUNTIMES = 'Microsoft.NETCore.App 10.0.16 [a]\nMicrosoft.AspNetCore.App 10.0.16 [b]'


class ReleaseChecks(unittest.TestCase):
    def setUp(self):
        # Do not confuse synthetic high-severity fixtures with real scanner output.
        self.enterContext(patch('builtins.print'))

    def test_both_runtime_families_must_match_the_image(self):
        images.check_runtime(RUNTIMES)
        for value in ('', RUNTIMES.splitlines()[0], RUNTIMES.replace('16', '10', 1),
                      RUNTIMES + '\nMicrosoft.AspNetCore.App 10.0.17 [b]'):
            with self.assertRaises(ValueError):
                images.check_runtime(value)

    def test_rejects_alerts_incomplete_reports_and_another_image(self):
        os = {'Class': 'os-pkgs', 'Vulnerabilities': [{'Severity': 'MEDIUM'}]}
        api = {'Type': 'dotnet-core', 'Target': 'app/MineApp.Api.deps.json'}
        report = {'SchemaVersion': 2, 'ArtifactType': 'container_image',
                  'Metadata': {'DiffIDs': LAYERS}, 'Results': [os, api]}
        images.check_report(report, LAYERS)
        for invalid in ({}, {'Results': []}, {**report, 'Results': [os]},
                        {**report, 'Metadata': {'DiffIDs': ['different']}},
                        {**report, 'Results': [os, api, {'Secrets': [{'Match': 'private-sentinel'}]}]}):
            with self.assertRaises(ValueError) as caught:
                images.check_report(invalid, LAYERS)
            self.assertNotIn('private-sentinel', str(caught.exception))
        for severity in ('HIGH', 'CRITICAL', None):
            os['Vulnerabilities'][0]['Severity'] = severity
            with self.assertRaises(ValueError):
                images.check_report(report, LAYERS)

    def test_scanner_failure_does_not_produce_a_clean_report(self):
        with patch.object(images, 'docker', return_value=''), \
                patch.object(subprocess, 'run', side_effect=subprocess.CalledProcessError(1, 'trivy')):
            with self.assertRaises(subprocess.CalledProcessError):
                images.scan('local', LAYERS)

    def test_rebuild_must_match_backend_and_frontend(self):
        images.compare(('graph', 'web'), ('graph', 'web'))
        for mismatch in [('graph', 'changed'), ('different', 'web')]:
            with self.assertRaises(ValueError):
                images.compare(('graph', 'web'), mismatch)
