"""Build IKUN Pages from reviewed historical data and public presentations."""
import argparse
import hashlib
import json
import re
import shutil
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ASSETS = ('ikun-avatar.png', 'ikun-court.webp', 'victoria-harbour.webp',
          'hong-kong-polytechnic.webp', 'zhejiang-university-lockup.webp',
          'university-of-surrey-lockup.webp', 'geist.woff2', 'geist-OFL.txt',
          'bricolage-grotesque.woff2', 'bricolage-OFL.txt')


def read_script(path):
    return json.loads(path.read_text(encoding='utf8').partition('=')[2].strip().rstrip(';'))


class LayoutCheck(HTMLParser):
    """Catch broken nesting before a section can spill into a sidebar grid."""
    containers = {'main', 'nav', 'section', 'article', 'div', 'aside', 'header', 'footer'}

    def __init__(self, path):
        super().__init__()
        self.path = path
        self.stack = []

    def handle_starttag(self, tag, attrs):
        if tag in self.containers:
            self.stack.append(tag)

    def handle_endtag(self, tag):
        if tag in self.containers:
            if not self.stack or self.stack.pop() != tag:
                raise ValueError(f'{self.path}:{self.getpos()[0]} unexpected </{tag}>')

    def close(self):
        super().close()
        if self.stack:
            raise ValueError(f'{self.path} unclosed {self.stack}')


def build(out):
    public = ROOT / 'public'
    approved = (ROOT/'public-files.txt').read_text(encoding='utf8').splitlines()
    files = {key: public/key for key in approved}
    if len(approved) != len(files):
        raise ValueError('Duplicate publication entry')
    for name, path in files.items():
        if not path.resolve().is_relative_to(public.resolve()) or path.is_symlink():
            raise ValueError(name)
        if path.suffix not in {'.html', '.css', '.js', '.png', '.webp', '.mp4', '.csv', '.xlsx'}:
            raise ValueError(name)
        if path.suffix == '.xlsx' and not re.fullmatch(r'exports/rehearsal-round-[1-5]\.xlsx', name):
            raise ValueError(name)
    rounds = read_script(files['rehearsal.js'])['rounds']
    if len(rounds) != 5 or any(len(r['data']) != 300 or max(d[0] for d in r['data']) > '2026-04-30' for r in rounds):
        raise ValueError('Historical rounds only')
    origins = read_script(files['research-data/study.js'])['origins']
    if any(day > '2026-10-19' or f'research-data/{day}.js' not in files for day in origins):
        raise ValueError('Unexpected evaluation origin')
    for key in ('index.html','methods.html','research.html','rehearsals.html'):
        html = files[key].read_text(encoding='utf8')
        layout = LayoutCheck(key)
        layout.feed(html)
        layout.close()
        if 'class="language-toggle"' not in html:
            raise ValueError(key)
    for name in ASSETS:
        files['assets/'+name] = ROOT/'site/assets'/name
    local = ROOT/'local/sources.js'
    files['sources.js'] = local if local.exists() else ROOT/'site/sources.js'
    status = read_script(files['sources.js'])
    if not set(status) <= {'checkedAt','database','templateRounds','organizerError','passengers'}:
        raise ValueError('Unexpected fields in source status')
    if not out.resolve().is_relative_to((ROOT/'local').resolve()):
        raise ValueError('Publish to an isolated local build')
    out.mkdir(parents=True, exist_ok=True)
    stale = [p.name for p in out.rglob('*') if p.is_symlink() or
             (p.is_file() and p.relative_to(out).as_posix() not in set(files) | {'PUBLICATION.json'})]
    if stale:
        raise ValueError(stale)
    manifest = dict(publication_mode='historical_explorer_and_model', method_pages_published=True,
                    model_architecture_published=True, historical_forecasts_published=True,
                    competition_forecast_values_published=False, forecasting_code_published=False,
                    historical_origins=len(origins), files=[])
    for name, source in sorted(files.items()):
        dst = out/name
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source,dst)
        manifest['files'].append(dict(file=name,sha256=hashlib.sha256(dst.read_bytes()).hexdigest()))
    (out/'PUBLICATION.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf8')
    return manifest


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out',type=Path,default=ROOT/'local/public-contest-current')
    print(json.dumps(build(parser.parse_args().out)))
