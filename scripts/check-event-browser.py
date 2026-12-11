#!/usr/bin/env python3
"""Synthetic-only local browser checks. Never reads or writes the ignored snapshot.
Requires the available Python Playwright and Chromium. Stops its local Vite server.
Screenshots/PDFs are written below .event-verification (not for Git history).
"""
import copy
import datetime as dt
import json
import pathlib
import re
import subprocess
import time
import urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / '.event-verification'
BASE = 'http://127.0.0.1:4178/smem-board/'
LABELS = ['Days with Exercise Done', 'First Attempted', 'All Attempted']
ARCHIVE = 'main > details:has(> summary :text-is("Awards archive"))'

def hkt(value):
    return int(dt.datetime.fromisoformat(value + '+08:00').timestamp() * 1000)

def entry(rank, index):
    return dict(rank=rank, **{'class': f'{index % 6 + 1}A'}, eName=f'Synthetic Student {index}', cName=f'測試學生{index}', daysWithExerciseDone=12, firstAttempted=123, allAttempted=12345)

def event(**extra):
    value = dict(key='synthetic-winter', title='Synthetic Winter Word Challenge', startMs=hkt('2026-12-20T00:00:00'), endMs=hkt('2027-01-02T23:59:59'), prize='$50 book coupon', winningPlaces=3, criteria=['daysWithExerciseDone','firstAttempted','allAttempted'], updatedAt=hkt('2026-12-23T20:00:00'), schoolYear='2026-27', entries=[entry(i+1 if i<2 or i>3 else 3, i+1) for i in range(14)])
    value.update(extra)
    return value

def period(key, start, end, year='2026-27', kind='monthly', published=True):
    return dict(periodKey=key, type=kind, label=key, schoolYear=year, startMs=hkt(start+'T00:00:00'), endMs=hkt(end+'T23:59:59'), annualStartMs=None, minDays=10, minFirstAttempted=50, prizeText='$50 book coupon', published=published, showS6=False, hasGeneratedResults=True, latestGeneratedAt=None)

def snapshot(**extra):
    value = dict(version=1, generatedAt=0, leaderboard=dict(meta=dict(availableBoards=['monthly-1','monthly-2','monthly-3','monthly-4','monthly-5','annual','wordsmith'], s6Visible=False, lastUpdated=None), boards=[]), awards=dict(periods=[], winnersByPeriod={}))
    value.update(extra)
    return value

def overflow(page):
    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), 'Page-level horizontal overflow'

def screenshot(page, name):
    page.evaluate('window.scrollTo({top:0,behavior:"instant"})')
    page.screenshot(path=str(OUT / name), full_page=True)

def metric_labels(page):
    assert page.locator('.event-table th').all_text_contents()[2:] == LABELS, 'Metric labels changed'
    assert page.locator('.event-table th span').count() == 0, 'Metric header suffix added'

def ranking_disclosure(page):
    disclosure = page.locator('.event-ranking-priority')
    summary = disclosure.locator('summary')
    assert disclosure.get_attribute('open') is None, 'Ranking priority must start collapsed'
    assert summary.inner_text() == 'Ranking priority', 'Ranking priority heading changed'
    assert 'highest first' not in disclosure.inner_text()
    assert not disclosure.locator('ol').is_visible()
    assert summary.bounding_box()['height'] >= 44, 'Disclosure touch target is too small'
    page.keyboard.press('Tab')
    summary.focus()
    assert summary.evaluate('e=>e===document.activeElement')
    assert summary.evaluate('e=>getComputedStyle(e).outlineStyle') != 'none', 'Missing keyboard focus outline'
    page.keyboard.press('Enter')
    assert disclosure.get_attribute('open') is not None
    assert disclosure.locator('ol').is_visible()
    assert disclosure.locator('ol li').all_text_contents() == LABELS
    assert disclosure.locator('ol').evaluate('e=>getComputedStyle(e).listStyleType') == 'decimal'
    page.keyboard.press('Space')
    assert disclosure.get_attribute('open') is None, 'Space must collapse native disclosure'
    page.keyboard.press('Tab')
    assert not summary.evaluate('e=>e===document.activeElement'), 'Keyboard must leave the disclosure'

def details_lines(page, expected):
    assert page.locator('.event-summary > p').all_text_contents() == expected
    assert page.locator('.event-summary').locator('details, ol, button').count() == 0
    assert page.locator('.event-summary').get_attribute('aria-label') == 'Event competition details'
    for phrase in ['Provisional', 'provisional', 'Official', 'All forms', 'School-wide', 'Ranking priority', 'cumulative', 'HKT', '00:00', '23:59']:
        assert phrase not in page.locator('.event-summary').inner_text(), 'Extra note in metadata card'
    card = page.locator('.event-summary').bounding_box()
    assert card['height'] <= (200 if page.viewport_size['width'] < 640 else 160), 'Metadata card is not compact'
    for line in page.locator('.event-summary > p').all():
        bounds = line.bounding_box()
        assert bounds['x'] >= card['x'] and bounds['x'] + bounds['width'] <= card['x'] + card['width'] + 1

def print_check(page, name, expected, rows=None, name_prefix='Synthetic Student', one_page=True):
    page.emulate_media(media='print')
    assert page.locator('nav').evaluate('(e)=>getComputedStyle(e).display') == 'none'
    for selector in ['#recent-award-periods', ARCHIVE, '.event-ranking-priority']:
        if page.locator(selector).count():
            assert not page.locator(selector).is_visible()
    pdf = OUT / f'{name}.pdf'
    page.pdf(path=str(pdf), format='A4', prefer_css_page_size=True, print_background=True)
    info = subprocess.check_output(['pdfinfo', str(pdf)], text=True)
    pages = re.search(r'Pages:\s+(\d+)', info)
    assert pages and int(pages[1]) >= 1 and (not one_page or int(pages[1]) == 1), f'{name}: unexpected A4 page count'
    dimensions = re.search(r'Page size:\s+([\d.]+) x ([\d.]+)', info)
    assert dimensions and 594 <= float(dimensions[1]) <= 596 and 841 <= float(dimensions[2]) <= 843, f'{name}: not portrait A4'
    text = subprocess.check_output(['pdftotext', '-layout', str(pdf), '-'], text=True)
    for phrase in expected:
        assert phrase in text, f'{name}: missing required printed text'
    if rows is not None:
        assert text.count(name_prefix) == rows, f'{name}: printed rows incomplete'
    subprocess.run(['pdftoppm','-scale-to','1200','-png','-singlefile',str(pdf),str(OUT / f'{name}-a4')], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    page.emulate_media(media='screen')

OUT.mkdir(exist_ok=True)
server = subprocess.Popen(['pnpm','exec','vite','--host','127.0.0.1','--port','4178','--strictPort'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
try:
    for _ in range(100):
        if server.poll() is not None:
            raise RuntimeError('Local Vite server did not start')
        try:
            urllib.request.urlopen(BASE, timeout=.5).close()
            break
        except Exception:
            time.sleep(.1)
    else:
        raise RuntimeError('Local Vite server timed out')
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        context = browser.new_context(viewport={'width':1366,'height':900}, timezone_id='America/Los_Angeles', reduced_motion='reduce')
        context.add_init_script(f'const RealDate = Date; Date = class extends RealDate {{ constructor(...args) {{ super(...(args.length ? args : [{hkt("2026-12-23T20:15:00")} ])); }} static now() {{ return {hkt("2026-12-23T20:15:00")}; }} }};')
        fixture = snapshot(event=event())
        intercepted = [0]
        def synthetic(route):
            intercepted[0] += 1
            route.fulfill(status=200, content_type='application/javascript', body='export default '+json.dumps(fixture)+';')
        context.route('**/src/generated/public-data.json*', synthetic)
        # No external data, fonts or APIs may enter these verification screenshots.
        context.route(re.compile(r'^https?://(?!127\.0\.0\.1:4178/)'), lambda route: route.abort())
        page = context.new_page()
        failures = []
        page.on('pageerror', lambda _: failures.append('pageerror'))
        def load(path='event/'):
            before = intercepted[0]
            page.goto(BASE + path, wait_until='networkidle')
            assert intercepted[0] > before, 'Synthetic snapshot interception did not run'
            assert not failures, 'Browser runtime error'
        for width in [1366, 768, 390, 320]:
            page.set_viewport_size({'width':width,'height':900})
            fixture = snapshot(event=event())
            load()
            assert page.locator('.event-view').get_attribute('data-event-state') == 'live'
            assert page.locator('.event-table tbody tr').count() == 10
            assert page.locator('.event-winning-label').count() == 4
            metric_labels(page)
            details_lines(page, ['Competition period: 20 December 2026 – 2 January 2027', 'Awards: $50 book coupon (3 Winners)', 'Eligibility: S1 - S6'])
            ranking_disclosure(page)
            assert '23 Dec 2026, 20:00 HKT' in page.locator('.event-results').inner_text()
            assert page.locator('.event-menu-link').get_attribute('href') == '/smem-board/event/'
            assert page.locator('.event-menu-link').evaluate("e=>e===e.parentElement.firstElementChild && e.nextElementSibling.getAttribute('data-event-separator')==='true' && e.nextElementSibling.nextElementSibling.textContent==='Monthly'")
            overflow(page)
            if width in [1366,390]:
                screenshot(page, f'event-live-{width}.png')
            page.get_by_role('button', name='Top 20', exact=True).click()
            assert page.url.endswith('/smem-board/')
            page.go_back(wait_until='networkidle')
            assert page.url.endswith('/event/')
            page.locator('.event-menu-link').focus()
            assert page.locator('.event-menu-link').evaluate('e=>e===document.activeElement')
        print('PASS desktop/tablet/mobile/320px live legacy scope, exact date-only lines/metric labels, native keyboard disclosure, HKT updates, ties, navigation/history, overflow', flush=True)
        christmas = event(title='Christmas Word Challenge', startMs=hkt('2026-12-18T00:00:00'), endMs=hkt('2026-12-31T23:59:59'), prize='KODAK SlideTag', winningPlaces=5, eligibleForms=[1,2,3,4,5,6])
        for width in [1366,768,390,320]:
            page.set_viewport_size({'width':width,'height':900})
            fixture = snapshot(event=christmas)
            load()
            details_lines(page, ['Competition period: 18 December 2026 – 31 December 2026', 'Awards: KODAK SlideTag (5 Winners)', 'Eligibility: S1 - S6'])
            assert page.locator('.event-schoolwide').text_content() == 'School-wide'
            ranking_disclosure(page)
            overflow(page)
            screenshot(page, f'compact-christmas-{width}.png')
            page.locator('.event-summary').screenshot(path=str(OUT / f'compact-christmas-card-{width}.png'))
        subset = event(eligibleForms=[5,3,1,2], prize='Certificate', winningPlaces=1, entries=[entry(1,1),entry(1,2)])
        for state, extra in [('live',{}),('upcoming',dict(startMs=hkt('2026-12-24T00:00:00'))),('closed',dict(endMs=hkt('2026-12-22T23:59:59')))]:
            fixture = snapshot(event={**subset,**extra})
            load()
            assert page.locator('.event-view').get_attribute('data-event-state') == state
            assert 'Awards: Certificate (1 Winner)' in page.locator('.event-summary').inner_text()
            assert 'Eligibility: S1 - S3, S5' in page.locator('.event-summary').inner_text()
            assert page.locator('.event-schoolwide').text_content() == 'S1 - S3, S5'
            assert 'School-wide' not in page.locator('main').inner_text() and 'All forms' not in page.locator('main').inner_text()
            if state == 'upcoming':
                assert page.locator('.event-table').count() == 0 and 'Synthetic Student' not in page.locator('main').inner_text()
            ranking_disclosure(page)
            overflow(page)
        fixture = snapshot(event=event(eligibleForms=[1,3,5], prize='A deliberately long synthetic prize name for safe narrow-screen wrapping', winningPlaces=1, entries=[entry(1,6),entry(2,2),entry(3,4)]))
        load()
        assert 'Eligibility: S1, S3, S5' in page.locator('.event-summary').inner_text()
        overflow(page)
        screenshot(page, 'compact-subset-long-prize-320.png')
        print('PASS current Christmas copy at four widths, future eligibleForms snapshot rendering, gapped/subset scope in all hero states, singular award selection, narrow long-prize wrapping', flush=True)
        page.set_viewport_size({'width':390,'height':900})
        many = event(winningPlaces=10, entries=[entry(i+1,i+1) for i in range(9)] + [entry(10,i) for i in range(10,14)] + [entry(14,99)])
        fixture = snapshot(event=many)
        load()
        assert page.locator('.event-table tbody tr').count() == 13
        assert page.locator('.event-winning-label').count() == 13
        assert 'Synthetic Student 99' not in page.locator('main').inner_text()
        overflow(page)
        screenshot(page, 'event-winning-ties-mobile.png')
        future = event(startMs=hkt('2026-12-24T00:00:00'))
        fixture = snapshot(event=future)
        load()
        assert page.locator('.event-view').get_attribute('data-event-state') == 'upcoming'
        assert page.locator('.event-table').count() == 0
        assert 'Synthetic Student' not in page.locator('main').inner_text()
        assert 'Last updated:' in page.locator('main').inner_text()
        screenshot(page, 'event-upcoming-mobile.png')
        closed = event(endMs=hkt('2026-12-22T23:59:59'))
        fixture = snapshot(event=closed)
        load()
        assert page.locator('.event-view').get_attribute('data-event-state') == 'closed'
        assert 'Provisional winner' in page.locator('main').inner_text()
        assert page.locator('.event-awards-link').get_attribute('href') == '/smem-board/awards/'
        screenshot(page, 'event-closed-mobile.png')
        for fixture in [snapshot(), snapshot(event=None,eventAwards=[])]:
            load()
            assert page.locator('.event-menu-link').count() == 0
            assert 'No event is currently enabled' in page.locator('main').inner_text()
            overflow(page)
        print('PASS >10 winning ties, before-start privacy, closed provisional and no-enabled/legacy event', flush=True)
        publication = copy.deepcopy(many)
        publication['entries'] = [row for row in publication['entries'] if row['rank'] <= publication['winningPlaces']]
        publication['endMs'] = hkt('2026-12-22T23:59:59')
        fixture = snapshot(event={**many,'endMs':publication['endMs']},eventAwards=[publication])
        load()
        assert page.url.endswith('/awards/?event=synthetic-winter'), 'Closed matching publication must redirect to selected Awards'
        assert page.locator('.event-table tbody tr').count() == 13
        assert 'Provisional winner' not in page.locator('main').inner_text()
        assert page.locator('nav .event-menu-link').get_attribute('href') == '/smem-board/event/'
        metric_labels(page)
        assert page.locator(ARCHIVE).count() == 0
        assert 'Official published winners' in page.locator('.event-results').inner_text()
        ranking_disclosure(page)
        page.set_viewport_size({'width':1366,'height':900})
        screenshot(page, 'event-awards-desktop.png')
        print_check(page, 'event-awards', ['Synthetic Winter Word Challenge','20 December 2026','22 December 2026','Synthetic Student 13'],13)
        large = event(winningPlaces=10,entries=[entry(i+1,i+1) for i in range(9)]+[entry(10,i) for i in range(10,51)])
        large['entries'][0]['eName'] = 'Synthetic Student 1 Extraordinarily Long Synthetic Family Name For Wrapping'
        fixture = snapshot(eventAwards=[large])
        load('awards/')
        assert page.locator('.event-table tbody tr').count() == 50
        print_check(page,'event-awards-many',['Synthetic Student 50','Extraordinarily Long Synthetic','Family Name For Wrapping'],50,one_page=False)
        print('PASS closed-to-published Awards route, full winning ties and single portrait A4 event awards', flush=True)
        old = event(key='synthetic-summer', title='Synthetic Summer Word Challenge', startMs=hkt('2026-07-01T00:00:00'), endMs=hkt('2026-08-31T23:59:59'), schoolYear='2025-26', eligibleForms=[1,3,5], entries=[entry(1,6),entry(3,2),entry(3,4)])
        recent = [period('December full period','2026-12-01','2026-12-31'),period('November full period','2026-11-01','2026-11-30'),period('October full period','2026-10-01','2026-10-31')]
        draft = period('UNPUBLISHED_SYNTHETIC_DRAFT','2027-01-01','2027-01-31',published=False)
        regular = [period('July to August 2026','2026-07-01','2026-08-31','2025-26'),period('Annual Awards 2025-26','2025-09-01','2026-08-31','2025-26','annual')]
        winner = dict(entry(1,1), form='1', group='A',classNo='1',exerciseDone=12,prize='Certificate + $300 book coupon')
        monthly_lists = [dict(awardType='vocab',formScope=str(form),winners=[{**winner,'rank':rank if rank<6 else 5,'eName':f'Synthetic Student {form}-{rank}'} for rank in range(1,7)],status='success',message=None,generatedAt=hkt('2026-12-23T08:00:00')) for form in range(1,6)]
        annual_lists = [dict(awardType=kind,formScope='all',winners=[{**winner,'rank':rank,'eName':f'Test {kind[0].upper()}{rank}'} for rank in range(1,4)],status='success',message=None,generatedAt=hkt('2026-12-23T08:00:00')) for kind in ['annual','wordsmith']]
        awards = dict(periods=recent+[draft]+regular,winnersByPeriod={**{r['periodKey']:monthly_lists for r in recent+[regular[0]]},regular[1]['periodKey']:annual_lists})
        fixture = snapshot(eventAwards=[old], awards=awards)
        for width in [1366,768,390,320]:
            page.set_viewport_size({'width':width,'height':900})
            load('awards/')
            assert page.locator('#recent-award-periods').locator('..').get_by_role('button').all_text_contents() == ['Dec 26','Nov 26','Oct 26']
            assert 'UNPUBLISHED_SYNTHETIC_DRAFT' not in page.locator('main').inner_text()
            archive = page.locator(ARCHIVE)
            archive.locator('summary').focus()
            page.keyboard.press('Enter')
            assert archive.get_attribute('open') is not None
            archive.get_by_role('button',name=old['title'],exact=True).focus()
            page.keyboard.press('Enter')
            assert page.get_by_role('region',name='Results: '+old['title']).evaluate('e=>e===document.activeElement')
            assert 'Selected: '+old['title'] in archive.locator('summary').inner_text()
            assert page.locator('.event-table tbody tr').count() == 3
            assert page.locator('.event-award-view h3').inner_text() == old['title']
            assert 'Eligibility: S1, S3, S5' in page.locator('.event-summary').inner_text()
            assert 'School-wide' not in page.locator('.event-award-view').inner_text()
            assert 'Official published winners' in page.locator('.event-results').inner_text()
            assert page.locator('.event-winning-label').count() == 3
            assert 'Provisional' not in page.locator('.event-award-view').inner_text()
            ranking_disclosure(page)
            assert page.locator('main').evaluate("e=>e.lastElementChild.tagName") == 'DETAILS'
            assert page.get_by_role('region',name='Results: '+old['title']).bounding_box()['y'] < archive.bounding_box()['y']
            overflow(page)
            screenshot(page, f'event-archive-{width}.png')
        print_check(page,'event-archive',['Synthetic Summer Word Challenge','1 July 2026','31 August 2026','Eligibility: S1, S3, S5','Official published winners'],3)
        archive.get_by_role('button',name='1 Jul - 31 Aug 26',exact=True).click()
        assert page.locator('.award-table tbody tr').count() == 30
        print_check(page,'regular-summer',['1 July 2026','31 August 2026'],30)
        archive.get_by_role('button',name='Annual Awards 25-26',exact=True).click()
        assert page.locator('.award-table tbody tr').count() == 6
        print_check(page,'regular-annual',['1 September 2025','31 August 2026'],6,name_prefix='Test ')
        page.get_by_role('button',name='Nov 26',exact=True).click()
        assert page.locator('.award-table tbody tr').count() == 30
        print_check(page,'regular-monthly',['1 November 2026','30 November 2026'],30)
        print('PASS >3 awards, recorded-year archive, full event title/date selection, keyboard/focus, regular summer/annual/monthly single A4',flush=True)
        browser.close()
    (OUT/'summary.txt').write_text('Synthetic-only Chromium verification passed: desktop 1366px/tablet 768px/mobile 390px/320px, US browser timezone, exact three-line date-only Christmas metadata, native Ranking priority collapsed/Enter/Space/focus/touch target, explicit all-six/subset/gapped and legacy eligibility, singular/plural awards, live/upcoming/closed/disabled states, before-start privacy, normal and >10 winning ties, navigation/history, published redirect, <=3/>3 awards, archive-only selectors, keyboard archive/focus, historical subset official status, full dates/names, no page overflow, event and regular monthly/summer/annual portrait A4. No live checks, private snapshot reads, commits or deployment.\n')
finally:
    import os
    import signal
    if server.poll() is None:
        os.killpg(server.pid,signal.SIGTERM)
        server.wait(timeout=15)
