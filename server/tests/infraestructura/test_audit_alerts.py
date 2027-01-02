"""Exercise the independent 4101 relay using a private local datagram receiver."""
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import socket
import sqlite3
import subprocess
import sys
import tempfile
import unittest


SCRIPT = Path(__file__).resolve().parents[3] / 'scripts' / 'audit-alerts.py'
TRACE = '0HNIM65B5RTPQ:00000001'
PRIVATE = 'never-copy-private-material'


class AuditAlerts(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory(dir='/tmp')))
        self.receiver = str(self.root / 'receiver')
        self.db = self.root / 'alerts.sqlite3'
        self.event = dict(Category='Notes.Api.Auth.PostgresAuthenticationAuditStore',
                          EventId=4101, LogLevel='Warning', Message=PRIVATE,
                          Timestamp=datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z'),
                          State={'TraceId': TRACE, 'Category': 'PostgresException', 'Other': PRIVATE})

    def listen(self):
        listener = self.enterContext(socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM))
        listener.bind(self.receiver)
        listener.settimeout(0.25)
        return listener

    def run_batch(self, *records, days=7, passed=True):
        result = subprocess.run([sys.executable, SCRIPT, self.root, '--socket', self.receiver,
                                 '--retention-days', str(days)],
                                input=''.join(json.dumps(item) + '\n' for item in records),
                                text=True, capture_output=True, timeout=8)
        self.assertNotIn(PRIVATE, result.stdout + result.stderr)
        self.assertEqual(result.returncode, 0 if passed else 1, result.stderr)
        if self.db.exists():
            self.assertNotIn(PRIVATE.encode(), self.db.read_bytes())

    def test_only_the_correlated_warning_is_forwarded_once_even_with_overlapping_windows(self):
        receiver = self.listen()
        self.run_batch({**self.event, 'EventId': 4102}, {**self.event, 'Category': 'Other'},
                       self.event, self.event)
        self.assertEqual(receiver.recv(1024).decode(),
                         f"<82>mineapp-audit: event=4101 utc={self.event['Timestamp']} trace={TRACE}")
        self.run_batch(self.event)
        with self.assertRaises(socket.timeout):
            receiver.recv(1024)
        self.assertEqual(self.db.stat().st_mode & 0o777, 0o600)

    def test_receiver_outage_is_signalled_and_pending_alert_survives_process_restart(self):
        self.run_batch(self.event, passed=False)
        receiver = self.listen()
        self.run_batch()
        self.assertIn(TRACE.encode(), receiver.recv(1024))

    def test_native_stderr_mixed_with_json_is_not_an_alert_but_plaintext_mode_fails(self):
        receiver = self.listen()
        command = [sys.executable, SCRIPT, self.root, '--socket', self.receiver, '--retention-days', '1']
        native = 'Native library diagnostic ' + PRIVATE + '\n'
        for text, code in [(native, 1), (native + json.dumps(self.event) + '\n', 0),
                           ('warn: Notes.Api.Auth.PostgresAuthenticationAuditStore[4101]\n'
                            + json.dumps({'EventId': 1, 'Category': 'Other'}), 1)]:
            result = subprocess.run(command, input=text, text=True, capture_output=True, timeout=8)
            self.assertEqual(result.returncode, code, result.stderr)
            self.assertNotIn(PRIVATE, result.stdout + result.stderr)
        self.assertIn(TRACE.encode(), receiver.recv(1024))

    def test_retention_is_explicit_and_old_logs_cannot_recreate_expired_receipts(self):
        listener = self.listen()
        old = (datetime.now(timezone.utc) - timedelta(days=2)).strftime('%Y-%m-%dT%H:%M:%S.000Z')
        previous = {**self.event, 'Timestamp': old}
        self.run_batch(previous, days=7)
        self.assertIn(old.encode(), listener.recv(1024))
        self.run_batch(previous, self.event, days=1)
        self.assertIn(self.event['Timestamp'].encode(), listener.recv(1024))
        connection = sqlite3.connect(self.db)
        self.addCleanup(connection.close)
        self.assertEqual(connection.execute('SELECT occurred, trace FROM alerts').fetchall(),
                         [(self.event['Timestamp'], TRACE)])

    def test_invalid_metadata_cannot_be_forwarded_or_hide_a_valid_alert(self):
        listener = self.listen()
        self.run_batch({**self.event, 'State': {'TraceId': TRACE + '\n' + PRIVATE}},
                       {**self.event, 'Timestamp': PRIVATE}, self.event, passed=False)
        self.assertIn(TRACE.encode(), listener.recv(1024))
        with self.assertRaises(socket.timeout):
            listener.recv(1024)

    def test_shared_or_redirected_storage_is_rejected(self):
        self.root.chmod(0o755)
        self.run_batch(self.event, passed=False)
        self.assertFalse(self.db.exists())
        self.root.chmod(0o700)
        other = self.root / 'other'
        self.db.symlink_to(other)
        self.run_batch(self.event, passed=False)
        self.assertFalse(other.exists())
