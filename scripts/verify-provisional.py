"""Readiness check for the loopback port published by Compose. Never log response bodies."""
import argparse
import http.client
import json
import re
import sys
import time


def check(port, path, deadline):
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        return False
    connection = http.client.HTTPConnection('127.0.0.1', port, timeout=min(3, remaining))
    try:
        connection.request('GET', path)
        response = connection.getresponse()
        if response.status != 200:
            return False
        if path.endswith('.js'):
            return (response.headers.get_content_type() in ('text/javascript', 'application/javascript')
                    and bool(response.read(1)))
        body = response.read(262144)
        if path == '/api/health':
            return json.loads(body) == {'status': 'ok'}
        if response.headers.get_content_type() != 'text/html' or b'<app-root' not in body:
            return False
        # Restrict the secondary request to Angular's local entry point on the same port.
        script = re.search(rb'<script\b[^>]*\ssrc=["\']/?(main(?:-[a-zA-Z0-9_]+)?\.js)["\']', body)
        return bool(script) and check(port, '/' + script[1].decode('ascii'), deadline)
    except (ValueError, OSError, http.client.HTTPException):
        return False
    finally:
        connection.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('address')
    parser.add_argument('--seconds', type=int, default=60)
    args = parser.parse_args()
    match = re.fullmatch(r'127\.0\.0\.1:([0-9]{1,5})', args.address)
    if not match or not 1 <= int(match[1]) <= 65535 or not 1 <= args.seconds <= 120:
        parser.error('Se necesita un puerto local publicado por Compose y un plazo de 1 a 120 s.')
    port = int(match[1])
    deadline = time.monotonic() + args.seconds
    while time.monotonic() < deadline:
        for path in ('/api/health', '/'):
            if not check(port, path, deadline):
                break
        else:
            print('API y SPA disponibles.')
            return 0
        time.sleep(min(2, max(0, deadline - time.monotonic())))
    print(f'No se confirmó disponibilidad en {path} dentro del plazo.', file=sys.stderr)
    return 1


if __name__ == '__main__':
    sys.exit(main())
