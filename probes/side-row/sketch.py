#!/usr/bin/env python3
"""Draws the side tree's conversation row at true size, as ruled on
`conversation-metadata` on 2026-12-05, with the built stylesheet and fonts.

    make                                   # builds ui/dist
    python3 probes/side-row/sketch.py /tmp/mega-row

Writes row-light.png and row-dark.png into the directory given, which it
makes. It reads ui/dist and the pinned Material icons, starts no mega, and
drives the headless Chromium that `make checks-browser` installs. The rules
under "the row's own rules" are the sketch's, not the page's: the page's are
whatever ui/src/index.css holds once the row is built.
"""
import glob, html, os, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ICONS = os.path.join(ROOT, 'ui/node_modules/@material-design-icons/svg/filled')
GLYPHS = {'design': 'lightbulb', 'planning': 'format_list_bulleted', 'implementation': 'build'}
WIDTHS = (200, 280, 400)

def icon(name):
    with open(os.path.join(ICONS, name + '.svg')) as f:
        return '<span class="icon">%s</span>' % f.read()

def mark(kind):
    return '<span class="mark mark-%s"></span>' % {
        'idle': 'idle', 'live': 'idle mark-live', 'working': 'running mark-stale', 'unread': 'unread'}[kind]

# name, types, working contexts, mark, what follows the name
ROWS = [
    ('mega design', ['design', 'planning'], ['conversation-metadata', 'archive-a-conversation'], 'live',
     '<span class="last-instructed">%s</span>' % icon('west')),
    ('archive-a-conversation', ['implementation'], ['archive-a-conversation'], 'working', '<span class="elapsed">4m</span>'),
    ('types-and-working-contexts', ['implementation'], ['types-and-working-contexts'], 'unread', ''),
    ('what would search index?', ['design'], ['search'], 'idle', ''),
    ('all three, and one of his own', ['design', 'planning', 'implementation', 'review'], [], 'idle', ''),
    ('fix the flaky gate test', [], [], 'idle', ''),
]

def types(names):
    if not names:
        return ''
    parts = [icon(GLYPHS[n]) if n in GLYPHS else html.escape(n[0]) for n in names]
    return '<span class="row-types" title="%s">%s</span>' % (html.escape(', '.join(names)), ''.join(parts))

def row(name, kinds, contexts, attention, after):
    rest = [c for c in contexts if c != name]
    second = ''
    if rest:
        more = '<span class="row-more">+%d</span>' % (len(rest) - 1) if len(rest) > 1 else ''
        second = '<span class="row-contexts"><span class="row-context">%s</span>%s</span>' % (html.escape(rest[0]), more)
    return ('<li><button class="tree-item row"><span class="row-top">%s<span class="tree-label">%s</span>%s%s</span>%s</button></li>'
            % (mark(attention), html.escape(name), after, types(kinds), second))

def panel(width):
    return ('<div class="cell"><div class="cap">%dpx</div><div class="side" style="width:%dpx"><nav class="sidebar">'
            '<section class="projects"><div class="project-scroll"><ul class="project-group"><li>'
            '<div class="project-row"><span style="width:20px"></span><button class="tree-item project-item">%s'
            '<span class="tree-label">mega</span></button></div><ul class="tree-children">%s</ul></li></ul></div></section></nav></div></div>'
            % (width, width, mark('unread'), ''.join(row(*r) for r in ROWS)))

PAGE = '''<!doctype html><html data-palette="%s"><head><meta charset="utf-8"><link rel="stylesheet" href="mega.css"><style>
/* the sheet: panels side by side, at their own height. */
html, body { height: auto } body { padding: 16px }
.sheet { align-items: flex-start; display: flex; gap: 18px }
.cap { color: var(--muted); font: 12px var(--mono); margin-bottom: 4px }
.side, .sidebar, .projects, .project-scroll { display: block !important; flex: none !important; height: auto !important; overflow: visible !important }
ul { list-style: none; margin: 0; padding: 0 }
/* the row's own rules. */
.tree-children .tree-item.row { align-items: stretch; flex-direction: column; gap: 0 }
.row-top { align-items: center; display: flex; gap: 6px; min-width: 0 }
.row-types { align-items: center; color: var(--muted); display: inline-flex; flex: none; font: calc(12px * var(--fs)) var(--mono); gap: 2px; margin-left: auto }
.row-types .icon svg { height: 14px; width: 14px }
.row-contexts { color: var(--muted); display: flex; font: calc(12px * var(--fs))/1.35 var(--mono); gap: 6px; min-width: 0; padding-left: 17px }
.row-context { overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.row-more { flex: none }
</style></head><body><div class="sheet">%s</div></body></html>'''

def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    out = sys.argv[1]
    sheets = glob.glob(os.path.join(ROOT, 'ui/dist/assets/index-*.css'))
    shells = sorted(glob.glob(os.path.expanduser('~/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')))
    if not sheets or not os.path.isdir(ICONS):
        sys.exit('ui/dist or ui/node_modules is missing: run make first')
    if not shells:
        sys.exit('no headless Chromium: run make checks-browser first')
    os.makedirs(os.path.join(out, 'assets'), exist_ok=True)
    shutil.copytree(os.path.join(ROOT, 'ui/dist/fonts'), os.path.join(out, 'fonts'), dirs_exist_ok=True)
    for font in glob.glob(os.path.join(ROOT, 'ui/dist/assets/*.woff2')):
        shutil.copy(font, os.path.join(out, 'assets'))
    with open(sheets[0]) as f:
        css = f.read().replace('url(/assets/', 'url(assets/').replace('url(/fonts/', 'url(fonts/')
    with open(os.path.join(out, 'mega.css'), 'w') as f:
        f.write(css)
    for palette in ('light', 'dark'):
        page = os.path.join(out, 'row-%s.html' % palette)
        with open(page, 'w') as f:
            f.write(PAGE % (palette, ''.join(panel(w) for w in WIDTHS)))
        shot = os.path.join(out, 'row-%s.png' % palette)
        subprocess.run([shells[-1], '--headless', '--no-sandbox', '--hide-scrollbars', '--force-device-scale-factor=2',
                        '--window-size=1000,330', '--screenshot=' + shot, 'file://' + os.path.abspath(page)],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        print(shot)

if __name__ == '__main__':
    main()
