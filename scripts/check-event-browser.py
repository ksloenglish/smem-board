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

def timestamp_text(value):
    if value is None:
        return 'Last updated: Not updated yet'
    instant = dt.datetime.fromtimestamp(value / 1000, dt.timezone(dt.timedelta(hours=8)))
    return 'Last updated: ' + instant.strftime('%d %b %Y, %H:%M') + ' HKT'

def no_schedule(page):
    text = page.locator('main').inner_text()
    assert not re.search(r'08:00\s*(?:&|and|or)\s*20:00|refresh|schedule|twice daily', text, re.I), 'Removed event refresh schedule reappeared'
    assert page.locator('.event-hero-foot, .event-refresh').count() == 0, 'Empty hero footer remains'

def ranking_timestamp(page, value, published=False):
    results = page.locator('.event-results')
    expected = timestamp_text(value)
    if published and value is None:
        expected = 'Last updated: — HKT'  # Preserve the existing published footer.
    assert page.locator('main').inner_text().count('Last updated:') == 1, 'Timestamp duplicated'
    assert results.inner_text().count(expected) == 1, 'Wrong event-derived HKT date/time'
    table = results.locator('.event-table')
    if published:
        assert results.locator('#event-ranking-updated').count() == 0
        updated = results.locator('.print-lastupdated')
        assert updated.count() == 1 and updated.inner_text() == expected
        assert updated.locator('time').count() == 0, 'Published timestamp markup changed'
        if table.count():
            assert table.get_attribute('aria-describedby') == 'event-award-caption'
            assert updated.evaluate('e=>!!(document.querySelector(".event-table").compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING)'), 'Published timestamp DOM order changed'
            assert updated.bounding_box()['y'] >= table.bounding_box()['y'] + table.bounding_box()['height'] - 1, 'Published timestamp moved above table'
    else:
        updated = results.locator('p#event-ranking-updated')
        assert updated.count() == 1 and updated.inner_text() == expected
        assert results.locator('.print-lastupdated').count() == 0, 'Provisional bottom timestamp remains'
        assert updated.is_visible(), 'Timestamp must not require expanding a disclosure'
        if value is None:
            assert updated.locator('time').count() == 0, 'Null timestamp fabricated a time'
            assert 'HKT' not in updated.inner_text()
        else:
            instant = dt.datetime.fromtimestamp(value / 1000, dt.timezone.utc)
            iso = instant.isoformat(timespec='milliseconds').replace('+00:00', 'Z')
            assert updated.locator('time').count() == 1
            assert updated.locator('time').get_attribute('datetime') == iso, 'Semantic timestamp is not the event ISO instant'
        if table.count():
            assert table.get_attribute('aria-describedby') == 'event-ranking-caption event-ranking-updated'
            assert updated.evaluate('e=>!!(e.compareDocumentPosition(document.querySelector(".event-table"))&Node.DOCUMENT_POSITION_FOLLOWING)'), 'Timestamp DOM order must precede table'
            bounds = updated.bounding_box()
            assert bounds['y'] + bounds['height'] <= table.bounding_box()['y'] + 1, 'Timestamp must sit above table'

def compact_upcoming_banner(page, width):
    hero = page.locator('.event-hero-upcoming')
    assert hero.count() == 1
    bounds = hero.bounding_box()
    limit = 170 if width < 640 else 125
    assert bounds['height'] <= limit, f'{width}px upcoming banner {bounds["height"]:.1f}px exceeds {limit}px'
    assert hero.locator('#event-title').inner_text() == 'Christmas Word Challenge'
    assert hero.locator('.event-kicker, h3, .event-intro, .event-hero-foot').count() == 0, 'Upcoming banner has unwanted copy or empty sections'
    title = hero.locator('#event-title').bounding_box()
    assert title['y'] >= bounds['y'] and title['y'] + title['height'] <= bounds['y'] + bounds['height'], 'Banner title is clipped'
    orbit = hero.locator('.event-orbit').evaluate('e=>({width:parseFloat(getComputedStyle(e).width),height:parseFloat(getComputedStyle(e).height)})')
    assert max(orbit['width'], orbit['height']) <= (128 if width < 640 else 144) + 1, 'Upcoming orbit is not compact'
    print(f'PASS upcoming Christmas banner {width}px: {bounds["height"]:.1f}px (limit {limit}px)', flush=True)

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

def print_check(page, name, expected, rows=None, name_prefix='Synthetic Student', one_page=True, event_update=None, check_update=False, published=False):
    page.emulate_media(media='print')
    assert page.locator('nav').evaluate('(e)=>getComputedStyle(e).display') == 'none'
    for selector in ['#recent-award-periods', ARCHIVE, '.event-ranking-priority']:
        if page.locator(selector).count():
            assert not page.locator(selector).is_visible()
    no_schedule(page)
    if check_update:
        ranking_timestamp(page, event_update, published=published)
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
    assert not re.search(r'08:00\s*(?:&|and|or)\s*20:00|refresh schedule|twice daily', text, re.I), f'{name}: schedule printed'
    if check_update:
        assert text.count('Last updated:') == 1, f'{name}: printed timestamp duplicated'
        update_text = timestamp_text(event_update)
        if published and event_update is None:
            update_text = 'Last updated: — HKT'
        assert update_text in text, f'{name}: wrong printed timestamp'
        if rows:
            if published:
                assert text.index('Last updated:') > text.rindex(name_prefix), f'{name}: published timestamp not below results'
            else:
                assert text.index('Last updated:') < text.index(name_prefix), f'{name}: provisional timestamp not above results'
    subprocess.run(['pdftoppm','-scale-to','1200','-png','-singlefile',str(pdf),str(OUT / f'{name}-a4')], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    page.emulate_media(media='screen')

OUT.mkdir(exist_ok=True)
(OUT/'summary.txt').write_text('Synthetic-only Chromium verification is running; no completed result yet.\n')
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
        browser_now = hkt('2026-12-23T20:15:00')
        context.add_init_script(f'const RealDate = Date; Date = class extends RealDate {{ constructor(...args) {{ super(...(args.length ? args : [window.__syntheticNowMs__ ?? {browser_now}])); }} static now() {{ return window.__syntheticNowMs__ ?? {browser_now}; }} }};')
        fixture = snapshot(event=event())
        intercepted = [0]
        def synthetic(route):
            intercepted[0] += 1
            route.fulfill(status=200, content_type='application/javascript', body=f'window.__syntheticNowMs__ = {browser_now}; export default '+json.dumps(fixture)+';')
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
            no_schedule(page)
        for width in [1366, 768, 390, 320]:
            page.set_viewport_size({'width':width,'height':900})
            fixture = snapshot(event=event(), generatedAt=hkt('2026-12-25T08:11:00'))
            load()
            assert page.locator('.event-view').get_attribute('data-event-state') == 'live'
            assert page.locator('.event-table tbody tr').count() == 10
            assert page.locator('.event-winning-label').count() == 4
            metric_labels(page)
            details_lines(page, ['Competition period: 20 December 2026 – 2 January 2027', 'Awards: $50 book coupon (3 Winners)', 'Eligibility: S1 - S6'])
            ranking_disclosure(page)
            ranking_timestamp(page, fixture['event']['updatedAt'])
            assert '25 Dec 2026, 08:11 HKT' not in page.locator('.event-results').inner_text(), 'Used snapshot generatedAt'
            assert '23 Dec 2026, 20:15 HKT' not in page.locator('.event-results').inner_text(), 'Used browser clock'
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
        banner_failures = []
        for width in [1366,768,390,320]:
            page.set_viewport_size({'width':width,'height':900})
            for state, clock in [('upcoming','2026-12-17T20:15:00'),('live','2026-12-23T20:15:00'),('closed','2027-01-01T20:15:00')]:
                browser_now = hkt(clock)
                fixture = snapshot(event=christmas, generatedAt=hkt('2026-12-25T08:11:00'))
                load()
                assert page.locator('.event-view').get_attribute('data-event-state') == state
                details_lines(page, ['Competition period: 18 December 2026 – 31 December 2026', 'Awards: KODAK SlideTag (5 Winners)', 'Eligibility: S1 - S6'])
                assert page.locator('.event-schoolwide').text_content() == 'School-wide'
                ranking_disclosure(page)
                overflow(page)
                if state == 'upcoming':
                    assert page.locator('.event-results, .event-table, .event-winning-label').count() == 0, 'Before-start rankings leaked'
                    assert 'Synthetic Student' not in page.locator('main').inner_text(), 'Before-start names leaked'
                    assert page.locator('main').inner_text().count('Last updated:') == 1
                    screenshot(page, f'compact-christmas-upcoming-{width}.png')
                    page.locator('.event-hero').screenshot(path=str(OUT / f'compact-christmas-upcoming-banner-{width}.png'))
                    try:
                        compact_upcoming_banner(page, width)
                    except AssertionError as error:
                        banner_failures.append(str(error))
                        print('FAIL ' + str(error), flush=True)
                else:
                    ranking_timestamp(page, christmas['updatedAt'])
                    assert page.locator('.event-table tbody tr').count() == 10
                    assert page.locator('.event-winning-label').count() == 5
                    if state == 'live':
                        assert 'Bring your best. Rise together.' in page.locator('.event-hero').inner_text()
                        screenshot(page, f'compact-christmas-{width}.png')
                        page.locator('.event-summary').screenshot(path=str(OUT / f'compact-christmas-card-{width}.png'))
                    else:
                        assert 'Great effort. The next chapter is Awards.' in page.locator('.event-hero').inner_text()
                if width == 1366:
                    print_check(page, f'event-christmas-{state}', ['Christmas Word Challenge','18 December 2026','31 December 2026'], rows=0 if state == 'upcoming' else 10, one_page=False, event_update=christmas['updatedAt'], check_update=state != 'upcoming')
            browser_now = hkt('2026-12-23T20:15:00')
            # Event time crosses an HKT date boundary; generatedAt and browser time deliberately disagree.
            boundary = {**christmas, 'updatedAt':hkt('2026-12-24T00:07:00')}
            fixture = snapshot(event=boundary, generatedAt=hkt('2026-12-25T08:11:00'))
            load()
            ranking_timestamp(page, boundary['updatedAt'])
            assert page.locator('#event-ranking-updated').inner_text() == 'Last updated: 24 Dec 2026, 00:07 HKT'
            for rows in [[], christmas['entries']]:
                fixture = snapshot(event={**christmas,'updatedAt':None,'entries':rows}, generatedAt=hkt('2026-12-25T08:11:00'))
                load()
                ranking_timestamp(page, None)
                assert page.locator('.event-table tbody tr').count() == (10 if rows else 0)
                overflow(page)
                if width == 1366 and rows:
                    print_check(page,'event-null-update',['Last updated: Not updated yet'],10,one_page=False,check_update=True)
        browser_now = hkt('2026-12-23T20:15:00')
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
            else:
                ranking_timestamp(page, fixture['event']['updatedAt'])
            ranking_disclosure(page)
            overflow(page)
        fixture = snapshot(event=event(eligibleForms=[1,3,5], prize='A deliberately long synthetic prize name for safe narrow-screen wrapping', winningPlaces=1, entries=[entry(1,6),entry(2,2),entry(3,4)]))
        load()
        assert 'Eligibility: S1, S3, S5' in page.locator('.event-summary').inner_text()
        overflow(page)
        screenshot(page, 'compact-subset-long-prize-320.png')
        print('PASS current Christmas live/upcoming/closed at four widths, schedule/footer removal, exact event-derived timestamp above table and ARIA/ISO, honest null/empty timestamps, HKT boundary versus generation/browser clocks, privacy, print, subset scope and long-prize wrapping', flush=True)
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
        for width in [1366,768,390,320]:
            page.set_viewport_size({'width':width,'height':900})
            ranking_timestamp(page, publication['updatedAt'], published=True)
            overflow(page)
        page.set_viewport_size({'width':1366,'height':900})
        screenshot(page, 'event-awards-desktop.png')
        print_check(page, 'event-awards', ['Synthetic Winter Word Challenge','20 December 2026','22 December 2026','Synthetic Student 13'],13,event_update=publication['updatedAt'],check_update=True,published=True)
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
        assert not banner_failures, '; '.join(banner_failures)
    (OUT/'summary.txt').write_text('Synthetic-only Chromium verification passed: desktop 1366px/tablet 768px/mobile 390px/320px, US browser timezone, compact upcoming Christmas banner <=125px desktop/tablet and <=170px phones, no schedule/empty hero footer in any state, exact single event.updatedAt HKT/ISO timestamp above provisional tables with aria-describedby, deliberately different generatedAt/browser clocks and HKT date boundary, honest null timestamps with/without rows, published bottom timestamp unchanged across widths and portrait A4, exact three-line metadata, keyboard disclosure, eligibility, live/upcoming/closed/disabled privacy, ties, navigation/history, published redirect, <=3/>3 awards, archive/focus, no overflow and regular portrait A4. No live checks, private snapshot reads, commits or deployment.\n')
except Exception as error:
    (OUT/'summary.txt').write_text('Synthetic-only Chromium verification failed: ' + str(error) + '\nNo live checks, private snapshot reads, commits or deployment.\n')
    raise
finally:
    import os
    import signal
    if server.poll() is None:
        os.killpg(server.pid,signal.SIGTERM)
        server.wait(timeout=15)
