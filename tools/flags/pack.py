"""Minify flag SVGs; drop the intricate coat-of-arms paths from the heavy ones."""
import os, re, sys, json, glob

D = os.path.dirname(os.path.abspath(__file__))
BUDGET = 1400          # bytes per flag after minification

def minify(s):
    s = re.sub(r'<\?xml.*?\?>', '', s, flags=re.S)
    s = re.sub(r'<!--.*?-->', '', s, flags=re.S)
    s = re.sub(r'<!DOCTYPE.*?>', '', s, flags=re.S)
    s = re.sub(r'<(title|desc|metadata)\b.*?</\1>', '', s, flags=re.S)
    s = re.sub(r'\s+', ' ', s)
    s = re.sub(r'>\s+<', '><', s)
    s = re.sub(r'\s+/>', '/>', s)
    return s.strip()

ELEM = re.compile(r'<(path|polygon|polyline|circle|ellipse|rect|g|use|line|text|image)\b[^>]*?(/>|>)', re.S)

def strip_detail(s, limit):
    """Remove the longest drawing elements until the file fits, keeping the field."""
    # never touch defs/clipPath - removing them breaks what remains
    head_m = re.search(r'<svg[^>]*>', s)
    if not head_m: return s
    head, body = s[:head_m.end()], s[head_m.end():]
    tail = '</svg>'
    body = body[:body.rfind('</svg>')] if '</svg>' in body else body

    # flatten: pull out top-level-ish drawing elements with their content
    parts = []
    i = 0
    while i < len(body):
        m = ELEM.search(body, i)
        if not m: parts.append(('raw', body[i:])); break
        if m.start() > i: parts.append(('raw', body[i:m.start()]))
        tag = m.group(1)
        if m.group(2) == '/>':
            parts.append((tag, m.group(0))); i = m.end()
        else:
            close = '</%s>' % tag
            depth, j = 1, m.end()
            while depth and j < len(body):
                nxt_o = body.find('<%s' % tag, j); nxt_c = body.find(close, j)
                if nxt_c < 0: break
                if 0 <= nxt_o < nxt_c: depth += 1; j = nxt_o + 1
                else: depth -= 1; j = nxt_c + len(close)
            parts.append((tag, body[m.start():j])); i = j

    # Drop only the intricate parts (a coat of arms is one huge path or group);
    # never strip so far that the field itself disappears.
    keep = [x for x in parts if x[0] == 'raw' or len(x[1]) <= 900]
    drawn = [x for x in keep if x[0] != 'raw']
    if not drawn:                              # everything was "intricate" - keep the smallest few
        rank = sorted((len(x[1]), n) for n, x in enumerate(parts) if x[0] != 'raw')
        idx = {n for _, n in rank[:3]}
        keep = [x for n, x in enumerate(parts) if x[0] == 'raw' or n in idx]
    out = head + ''.join(x[1] for x in keep) + tail
    if len(out) <= limit: return out
    # still heavy: shed the largest remaining pieces but always leave three behind
    while len(out) > limit:
        cands = sorted(((len(x[1]), n) for n, x in enumerate(keep) if x[0] != 'raw'), reverse=True)
        if len(cands) <= 3 or cands[0][0] < 150: break
        keep.pop(cands[0][1])
        out = head + ''.join(x[1] for x in keep) + tail
    return out

out, stats = {}, []
for f in sorted(glob.glob(os.path.join(D, '*.svg'))):
    code = os.path.basename(f)[:-4]
    s = minify(open(f, encoding='utf-8').read())
    before = len(s)
    if before > BUDGET:
        s = strip_detail(s, BUDGET)
    # a viewBox is required once the width/height attributes are dropped
    if 'viewBox' not in s:
        s = s.replace('<svg', '<svg viewBox="0 0 640 480"', 1)
    s = re.sub(r'\s(width|height)="[^"]*"', '', s, count=2)
    out[code] = s
    stats.append((before, len(s), code))

raw = json.dumps(out, separators=(',', ':'))
open(os.path.join(D, 'flags.json'), 'w', encoding='utf-8').write(raw)
import gzip
print('flags:', len(out))
print('raw json: %.0f KB  gzip: %.0f KB' % (len(raw.encode()) / 1024, len(gzip.compress(raw.encode(), 9)) / 1024))
stats.sort(reverse=True)
print('en büyük 8:', [(c, b, a) for b, a, c in stats[:8]])
print('sadeleşen:', sum(1 for b, a, c in stats if a < b))
