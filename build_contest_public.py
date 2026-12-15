"""Build IKUN Pages from reviewed historical data and public presentations."""
import argparse
import hashlib
import json
import math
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
    study = read_script(files['forecast-samples.js'])
    if (set(study) != {'history', 'ports', 'platforms', 'score', 'digest', 'cues'} or len(study['ports']) != 10
            or study['cues'] != [26,24,20,9,3,2]):
        raise ValueError('Unexpected forecast fields')
    if [r['start'] for r in study['history']] != [
            f'2026-{month:02d}-{day:02d}' for month in range(7,11) for day in (1,15)]:
        raise ValueError('Only the eight pre-competition backtests are public')
    for panel in study['history']:
        if set(panel) != {'start','values'} or len(panel['values']) != 300:
            raise ValueError('Incomplete historical data')
        for row in panel['values']:
            if (len(row) != 4 or not all(type(x) in (float,int) and math.isfinite(x) and x>=0 for x in row)
                    or not row[0] <= row[1] <= row[2]):
                raise ValueError('Invalid historical interval')
    if [sum(p[j] for p in study['platforms']) for j in range(1,5)] != [846,503,237,216]:
        raise ValueError('Unexpected input counts')
    # Weekly denominators only, one per historical series and origin.
    scales = read_script(files['weekly-scale.js'])
    if len(scales) != 8 or any(len(row) != 20 or any(
            type(v) not in (float,int) or not math.isfinite(v) or v <= 0 for v in row)
            for row in scales):
        raise ValueError('Expected a positive historical scale per series')
    total_winkler = 0.0
    inside = 0
    for idx, window in enumerate(study['history']):
        for cell, (lo,point,hi,y) in enumerate(window['values']):
            if cell % 15 == 0:
                continue
            inside += int(lo <= y <= hi)
            total_winkler += (hi-lo+2/.30*max(lo-y,y-hi,0))/scales[idx][cell//15]
    if inside != 1528 or abs(total_winkler/2240 - 2.598109970672855) > 1e-6:
        raise ValueError('Interval score does not match the reviewed historical run')
    # Rows follow the eight public windows. Pairs are MASE7 and MAE, days 2–15.
    runs = read_script(files['forecast-runs.js'])
    if (len(runs) != 8 or any(len(row) != 3 for row in runs)
            or any(len(pair) != 2 or not all(type(x) in (float, int) and math.isfinite(x) and x > 0
                   for x in pair) for row in runs for pair in row)):
        raise ValueError('Invalid backtest scores')
    for i, panel in enumerate(study['history']):
        mae = sum(abs(v[1]-v[3]) for j,v in enumerate(panel['values']) if j%15) / 280
        if abs(mae-runs[i][0][1]) >= 0.001:
            raise ValueError('Backtest windows out of order')
        mase = sum(abs(v[1]-v[3])/scales[i][j//15] for j,v in enumerate(panel['values']) if j%15)/280
        if abs(mase-runs[i][0][0]) >= 1e-6:
            raise ValueError('Point score does not match the reviewed historical run')
    for i, model in enumerate(study['score'][:3]):
        for j in (0,1):
            if not math.isclose(sum(r[i][j] for r in runs)/8, model[j+1], abs_tol=1e-7):
                raise ValueError('Inconsistent mean scores')
    if 'window.IKUN_LOCAL_BOOK=' in files['index.html'].read_text(encoding='utf8'):
        raise ValueError('The local copy must stay outside the public tree')
    origins = read_script(files['research-data/study.js'])['origins']
    if any(day > '2026-10-19' or f'research-data/{day}.js' not in files for day in origins):
        raise ValueError('Unexpected evaluation origin')
    for key in ('index.html','methods.html','research.html','rehearsals.html','coverage.html'):
        html = files[key].read_text(encoding='utf8')
        layout = LayoutCheck(key)
        layout.feed(html)
        layout.close()
        if 'class="language-toggle"' not in html or 'href="coverage.html"' not in html:
            raise ValueError(key)
    # Only period totals for eight platforms plus their union, city and ten checkpoints.
    groups = read_script(files['coverage-months.js'])
    if set(groups) != {'1', '7', '28'}:
        raise ValueError('Unexpected coverage windows')
    for periods in groups.values():
        for item in periods:
            if (set(item) != {'first', 'last', 'n', 'recent', 'counts'} or
                not all(re.fullmatch(r'\d{4}-\d{2}-\d{2}', item[k]) for k in ('first', 'last')) or
                type(item['recent']) is not bool or not 1 <= item['n'] <= 31 or
                len(item['counts']) != 9 or any(len(areas) != 11 for areas in item['counts'])):
                raise ValueError('Unexpected coverage breakdown')
            for areas in item['counts']:
                for values in areas:
                    if (len(values) != 5 or not all(type(x) is int and x >= 0 for x in values)
                            or max(values[:3]) > item['n'] or values[3] > min(values[:3])):
                        raise ValueError('Invalid coverage totals')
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
