"""Compare clean builds and verify the deployment without logging image configuration."""
import argparse
import collections
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
PATCH = re.search(r'dotnet/aspnet:(10\.0\.\d+)@sha256:', (ROOT / 'Dockerfile').read_text())[1]
FAMILIES = ('Microsoft.NETCore.App', 'Microsoft.AspNetCore.App')


def docker(*args):
    return subprocess.run(['docker', *args], check=True, text=True, capture_output=True,
                          timeout=120).stdout.strip()


def check_runtime(output):
    versions = sorted(line.split()[:2] for line in output.splitlines() if line.strip())
    if versions != sorted([family, PATCH] for family in FAMILIES):
        raise ValueError('runtime')
    print(f'.NET y ASP.NET {PATCH} comprobados.')


def check_report(report, layers):
    results = report.get('Results')
    if (report.get('SchemaVersion') != 2 or report.get('ArtifactType') != 'container_image'
            or not layers or report.get('Metadata', {}).get('DiffIDs') != layers
            or not isinstance(results, list) or not results
            or not any(r.get('Class') == 'os-pkgs' for r in results)
            or not any(r.get('Type') == 'dotnet-core' and r.get('Target') == 'app/MineApp.Api.deps.json'
                       for r in results)):
        raise ValueError('incomplete report')
    counts = collections.Counter()
    for result in results:
        if result.get('Secrets'):
            raise ValueError('secret')
        if not isinstance(result.get('Vulnerabilities', []), list):
            raise ValueError('secret or invalid report')
        for alert in result.get('Vulnerabilities', []):
            severity = alert.get('Severity')
            if severity not in ('UNKNOWN', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'):
                raise ValueError('severity')
            counts[severity] += 1
    print('Trivy ·', {k: counts[k] for k in ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'UNKNOWN')})
    if counts['HIGH'] or counts['CRITICAL']:
        raise ValueError('blocking alert')


def scan(image, layers):
    # No registry upload, raw finding, image archive or credentials in the job summary.
    with tempfile.TemporaryDirectory() as tmp:
        archive = Path(tmp) / 'image.tar'
        report = Path(tmp) / 'findings.json'
        docker('image', 'save', '--output', archive, image)
        subprocess.run(['trivy', 'image', '--input', archive, '--scanners', 'vuln,secret',
                        '--offline-scan', '--ignorefile', '', '--format', 'json',
                        '--output', report, '--quiet'], check=True, capture_output=True, timeout=420)
        check_report(json.loads(report.read_text()), layers)


def inspect_image(tag):
    image = docker('image', 'inspect', '--format', '{{.Id}}', tag)
    if not re.fullmatch('sha256:[a-f0-9]{64}', image):
        raise ValueError('image ID')

    def run(*args):
        return docker('run', '--rm', '--network', 'none', '--read-only', '--cap-drop=ALL',
                      '--entrypoint', args[0], image, *args[1:])

    check_runtime(run('dotnet', '--list-runtimes'))
    config = json.loads(run('cat', 'MineApp.Api.runtimeconfig.json'))
    frameworks = config['runtimeOptions']['frameworks']
    if {f['name']: f['version'] for f in frameworks} != dict.fromkeys(FAMILIES, PATCH):
        raise ValueError('unpatched publication')
    # Public Mapbox configuration differs on the server. Compare SPA bytes only between CI builds.
    manifest = run('sh', '-ec', 'sha256sum frontend.sha256 MineApp.Api.deps.json MineApp.Api.runtimeconfig.json *.dll')
    frontend = run('sh', '-ec', 'test -s wwwroot/index.html; find wwwroot -type f -exec sha256sum {} +')
    graph, web = (hashlib.sha256('\n'.join(sorted(data.splitlines())).encode()).hexdigest()
                  for data in (manifest, frontend))
    print(f'Imagen {image} · API y dependencias {graph} · SPA {web}')
    return image, (graph, web)


def compare(first, second):
    if first != second:
        raise ValueError('build mismatch')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('image')
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument('--compare', metavar='SECOND_BUILD')
    group.add_argument('--expected', metavar='VERIFIED_GRAPH')
    group.add_argument('--running', metavar='CONTAINER')
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    if args.running:
        actual = docker('inspect', '--type', 'container', '--format', '{{.Image}}', args.running)
        if actual != args.image:
            raise ValueError('unexpected container image')
        check_runtime(docker('exec', args.running, 'dotnet', '--list-runtimes'))
        for family in FAMILIES:
            docker('exec', args.running, 'grep', '-Fq', f'/shared/{family}/{PATCH}/', '/proc/1/maps')
        print(f'Proceso activo confirmado en {actual}.')
        return

    image, manifest = inspect_image(args.image)
    if args.compare:
        second, other = inspect_image(args.compare)
        compare(manifest, other)
        for target in dict.fromkeys((image, second)):
            layers = json.loads(docker('image', 'inspect', '--format', '{{json .RootFS.Layers}}', target))
            scan(target, layers)
        value = 'graph=' + manifest[0]
    else:
        compare(args.expected, manifest[0])
        value = 'image=' + image
    if args.output:
        with args.output.open('a') as output:
            print(value, file=output)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, TypeError, AttributeError, OSError, subprocess.SubprocessError) as error:
        sys.exit(f'Comprobación de imagen fallida ({type(error).__name__}). Promoción bloqueada.')
