"""Build the competition-period site from an explicit publication allowlist."""
from __future__ import annotations
import argparse
import hashlib
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ASSETS = ('ikun-avatar.png', 'ikun-court.webp', 'victoria-harbour.webp',
          'hong-kong-polytechnic.webp', 'zhejiang-university-lockup.webp',
          'university-of-surrey-lockup.webp', 'geist.woff2', 'geist-OFL.txt',
          'bricolage-grotesque.woff2', 'bricolage-OFL.txt')


def build(out: Path) -> dict:
    """Publish only the status page, original public-source status and assets."""
    if out.resolve() == (ROOT/'site').resolve():
        raise ValueError('Build outside the original research website')
    out.mkdir(parents=True, exist_ok=True)
    # No recursive deletion: reject stale files beyond the known allowlist.
    expected = {'index.html', 'methods.html', 'research.html', 'rehearsals.html',
                'sources.js', 'en/index.html', 'en/methods.html', 'PUBLICATION.json'}
    expected.update('assets/'+name for name in ASSETS)
    stale = [str(p.relative_to(out)) for p in out.rglob('*') if p.is_file() and str(p.relative_to(out)).replace('\\','/') not in expected]
    if stale:
        raise ValueError(f'Unexpected files in public build: {stale}')
    html = (ROOT/'contest-status.html').read_text(encoding='utf8')
    for page in ('index.html', 'methods.html', 'research.html', 'rehearsals.html'):
        (out/page).write_text(html, encoding='utf8')
    (out/'en').mkdir(exist_ok=True)
    english = (ROOT/'contest-status-en.html').read_text(encoding='utf8')
    for page in ('index.html', 'methods.html'):
        (out/'en'/page).write_text(english.replace('<head>', '<head><base href="../">'), encoding='utf8')
    (out/'assets').mkdir(exist_ok=True)
    for name in ASSETS:
        shutil.copy2(ROOT/'site/assets'/name, out/'assets'/name)
    source = ROOT/'local/sources.js' if (ROOT/'local/sources.js').exists() else ROOT/'site/sources.js'
    shutil.copy2(source, out/'sources.js')
    files = [dict(file=p.relative_to(out).as_posix(), sha256=hashlib.sha256(p.read_bytes()).hexdigest())
             for p in sorted(out.rglob('*')) if p.is_file() and p.name != 'PUBLICATION.json']
    manifest = dict(publication_mode='competition_status_only', method_pages_published=False,
                    model_architecture_published=False, intermediate_results_published=False,
                    forecasts_published=False, files=files,
                    previous_repository_history_not_rewritten=True)
    (out/'PUBLICATION.json').write_text(json.dumps(manifest, indent=2)+'\n', encoding='utf8')
    return manifest


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, default=ROOT/'local/public-contest-current')
    args = parser.parse_args()
    print(json.dumps(build(args.out)))
