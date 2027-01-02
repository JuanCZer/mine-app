"""Filter a bounded batch of .NET JSON logs and forward 4101 to local syslog."""
import argparse
from contextlib import closing
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import re
import socket
import sqlite3
import stat
import sys


SOURCE = 'Notes.Api.Auth.PostgresAuthenticationAuditStore'
UTC_FORMAT = '%Y-%m-%dT%H:%M:%S.%fZ'


def alert(line):
    record = json.loads(line)
    if (not isinstance(record, dict) or not isinstance(record.get('Category'), str)
            or type(record.get('EventId')) is not int):
        raise ValueError()
    if record.get('Category') != SOURCE or record.get('EventId') != 4101:
        return None
    occurred = record['Timestamp']
    trace = record['State']['TraceId']
    # Kestrel generates the request ID. Never relay arbitrary state, messages or exceptions.
    if (record.get('LogLevel') != 'Warning'
            or not re.fullmatch(r'[0-9A-V]{13}:[0-9A-F]{8}', trace)
            or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z', occurred)):
        raise ValueError()
    datetime.strptime(occurred, UTC_FORMAT)
    return occurred, trace


def private_store(directory):
    info = directory.lstat()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
        raise ValueError()
    path = directory / 'alerts.sqlite3'
    with os.fdopen(os.open(path, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600), 'r+b') as handle:
        info = os.fstat(handle.fileno())
        if (not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid()
                or info.st_nlink != 1 or info.st_mode & 0o077):
            raise ValueError()
    return sqlite3.connect(path)


def relay(args):
    cutoff = (datetime.now(timezone.utc) - timedelta(days=args.retention_days)).isoformat(
        timespec='milliseconds').replace('+00:00', 'Z')
    invalid = 0
    structured = False
    diagnostics = False
    with closing(private_store(args.directory)) as db:
        db.execute('PRAGMA secure_delete = ON')
        db.execute('''CREATE TABLE IF NOT EXISTS alerts (
            occurred TEXT NOT NULL, trace TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (occurred, trace))''')
        with db:
            # Overlapping windows may replay records. Never remove an undelivered alert.
            db.execute('DELETE FROM alerts WHERE sent = 1 AND occurred < ?', (cutoff,))
            for line in sys.stdin.buffer:
                # Compose can merge native library diagnostics with .NET stdout.
                # Do not silently accept a logger switched to plain text or a damaged alert.
                if not line.strip():
                    continue
                if not line.lstrip().startswith(b'{') and b'4101' not in line and b'AuthenticationAudit' not in line:
                    diagnostics = True
                    continue
                try:
                    item = alert(line)
                    structured = True
                except (ValueError, KeyError, TypeError, RecursionError):
                    invalid += 1
                    continue
                if item and item[0] >= cutoff:
                    db.execute('INSERT OR IGNORE INTO alerts (occurred, trace) VALUES (?, ?)', item)

        # Commit the queue before delivery. A missing socket must leave a retryable batch.
        with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as client, db:
            client.settimeout(2)
            db.execute('BEGIN IMMEDIATE')
            for occurred, trace in db.execute('SELECT occurred, trace FROM alerts WHERE sent = 0 ORDER BY occurred'):
                # authpriv.crit. Local socket acceptance is not acknowledgement by an operator.
                message = f'<82>mineapp-audit: event=4101 utc={occurred} trace={trace}'
                client.sendto(message.encode('ascii'), args.socket)
                db.execute('UPDATE alerts SET sent = 1 WHERE occurred = ? AND trace = ?', (occurred, trace))
    if diagnostics and not structured:
        sys.exit('El lote tiene texto sin registros JSON de .NET.')
    if invalid:
        sys.exit(f'Se rechazaron {invalid} entradas. Revise el formato JSON de la consola.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('directory', type=Path)
    parser.add_argument('--retention-days', type=int, required=True)
    parser.add_argument('--socket', default='/dev/log')
    options = parser.parse_args()
    if options.retention_days < 1 or not os.path.isabs(options.socket):
        parser.error('Se requiere retención positiva y ruta absoluta al socket local.')
    try:
        relay(options)
    except (ValueError, OSError, OverflowError, sqlite3.Error):
        sys.exit('No se completó la entrega de alertas. Revise permisos, estado privado y receptor local.')
