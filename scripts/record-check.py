"""Run one predefined CI check and retain metadata only, even on a failed check."""
from datetime import datetime, timezone
import json
import math
import os
from pathlib import Path
import re
import subprocess
import sys
import time

CHECKS = {
    ('npm', 'run', 'test:postgres:objective4'): 'objective4',
    ('npm', 'run', 'test:postgres:user-administration'): 'user-administration',
    ('bash', 'scripts/verify-builds.sh'): 'images',
}


def metadata(check, sha):
    report = dict(check=check, sha=sha, platform=sys.platform, architecture=os.uname().machine,
                  run=int(os.environ['GITHUB_RUN_ID']), attempt=int(os.environ['GITHUB_RUN_ATTEMPT']))
    if check != 'images':
        sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'server/tests'))
        import objective4_postgres_runner as objective
        import user_administration_postgres_runner as admin
        image = (objective if check == 'objective4' else admin).POSTGRES_IMAGE
        if not re.fullmatch(r'postgres:[\d.]+-alpine@sha256:[a-f0-9]{64}', image):
            sys.exit('No se pudo identificar la imagen de prueba.')
        report['database'] = image
    return report


def unique_fields(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError()
    return result


def verify_reports(target, sha, *, partial):
    # The artifact step uploads a glob. Check every input, including on failed jobs.
    expected = {name + '.json' for name in CHECKS.values()}
    actual = {item.name for item in target.iterdir()}
    if target.is_symlink() or not actual or not actual <= expected or (not partial and actual != expected):
        raise ValueError()
    for name in actual:
        path = target / name
        if path.is_symlink() or not path.is_file() or path.stat().st_size > 4096:
            raise ValueError()
        report = json.loads(path.read_text(), object_pairs_hook=unique_fields)
        if not isinstance(report, dict):
            raise ValueError()
        status = report.pop('exitCode')
        duration = report.pop('seconds')
        stamp = report.pop('start')
        start = datetime.fromisoformat(stamp)
        if (type(status) is not int or (status and not partial)
                or type(duration) not in (int, float) or not math.isfinite(duration) or duration < 0
                or start.tzinfo != timezone.utc or start.isoformat() != stamp):
            raise ValueError()
        desired = metadata(path.stem, sha)
        if path.stem == 'images' and status == 0:
            graph = os.environ['GRAPH']
            if not re.fullmatch('[0-9a-f]{64}', graph):
                raise ValueError()
            desired['graph'] = graph
        if report != desired or type(report['run']) is not int or type(report['attempt']) is not int:
            raise ValueError()


def main():
    command = tuple(sys.argv[1:])
    sha = os.environ.get('GITHUB_SHA', '')
    if not re.fullmatch('[a-f0-9]{40}', sha):
        sys.exit('Se requiere el SHA de la ejecución.')
    target = Path(os.environ['RUNNER_TEMP']) / 'mine-checks'
    if command in (('--verify',), ('--partial',)):
        verify_reports(target, sha, partial=command == ('--partial',))
        return 0
    if command not in CHECKS:
        sys.exit('Se requiere una comprobación conocida.')
    if subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip() != sha:
        sys.exit('La revisión del checkout no coincide con la ejecución.')
    target.mkdir(mode=0o700, exist_ok=True)
    check = CHECKS[command]
    report = metadata(check, sha)
    report['start'] = datetime.now(timezone.utc).isoformat()
    start = time.monotonic()
    result = subprocess.run(command, check=False)
    report.update(seconds=round(time.monotonic() - start, 3), exitCode=result.returncode)
    if check == 'images' and result.returncode == 0:
        proof = Path(os.environ['GITHUB_OUTPUT']).read_text()
        match = re.fullmatch(r'graph=([a-f0-9]{64})\s*', proof)
        if not match:
            sys.exit('Falta la huella de las imágenes verificadas.')
        report['graph'] = match[1]
    with (target / (check + '.json')).open('x') as output:
        json.dump(report, output, indent=2)
    return result.returncode


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (KeyError, ValueError, TypeError, OSError, OverflowError, RecursionError):
        sys.exit('No se pudo comprobar el conjunto de informes. Se bloquea la publicación.')
