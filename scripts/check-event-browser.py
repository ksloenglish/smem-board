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
import sys
import shutil
import tempfile
import time
import urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / '.event-verification'
BASE = 'http://127.0.0.1:4178/smem-board/'
LABELS = ['Days with Exercise Done', 'First Attempted', 'All Attempted']
PRIORITY_LABELS = ['Days with Exercise Done', 'First Attempted Words', 'All Attempted Words']
NORMAL_PROVISIONAL_REMARK = 'Leading 10 students, or all available if fewer. Highlighted positions are provisional.'
EXTRA_TIES_CAPTION = 'All provisional winning ties are shown (more than 10 students).'
PUBLISHED_CAPTION = 'Official published winners — full names and all winning ties.'
DETAILS_ONLY = '--details-only' in sys.argv
STANDINGS_ONLY = '--standings-only' in sys.argv
BANNER_ONLY = '--banner-only' in sys.argv
assert sum([DETAILS_ONLY, STANDINGS_ONLY, BANNER_ONLY]) <= 1, 'Choose only one focused verification mode'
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

def banner_geometry(page, state, compare_offset=False):
    """Measure real transformed centres; mobile horizontal orbit cropping is intentional."""
    assert state in ['live', 'upcoming'], 'Closed keeps its original decorative positioning'
    measured = page.locator('.event-hero').evaluate('''(hero, compare)=>{
      const orbit=hero.querySelector('.event-orbit'),svg=orbit.querySelector('svg');
      const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom,centerY:r.y+r.height/2};};
      const styles=()=>{const c=getComputedStyle(orbit),s=getComputedStyle(svg);return {
        position:c.position,width:parseFloat(c.width),height:parseFloat(c.height),right:parseFloat(c.right),
        opacity:c.opacity,zIndex:c.zIndex,background:c.backgroundImage,border:c.border,
        svgWidth:parseFloat(s.width),svgHeight:parseFloat(s.height)};};
      const initial={hero:rect(hero),orbit:rect(orbit),svg:rect(svg),styles:styles()};
      const title=hero.querySelector('#event-title');
      const range=document.createRange();range.selectNodeContents(title);
      const titleLines=[...range.getClientRects()].filter(r=>r.width&&r.height).map(r=>({x:r.x,y:r.y,right:r.right,bottom:r.bottom}));
      const fragments=[];
      const walker=document.createTreeWalker(hero.querySelector('.event-hero-copy'),NodeFilter.SHOW_TEXT);
      while(walker.nextNode()){
        if(!walker.currentNode.textContent.trim())continue;
        range.selectNodeContents(walker.currentNode);
        for(const r of range.getClientRects())if(r.width&&r.height)fragments.push({x:r.x,y:r.y,right:r.right,bottom:r.bottom});
      }
      let oldOffset=null,restored=null;
      if(compare){
        const original=orbit.getAttribute('style');
        try{
          // Local DOM control only: reconstruct the legacy base top/rotation without changing source.
          orbit.style.setProperty('top',innerWidth<640?'-.4rem':'1.5rem','important');
          orbit.style.setProperty('transform','rotate(-12deg)','important');
          oldOffset={hero:rect(hero),orbit:rect(orbit),svg:rect(svg),styles:styles()};
        }finally{
          if(original===null)orbit.removeAttribute('style');else orbit.setAttribute('style',original);
          restored={hero:rect(hero),orbit:rect(orbit),svg:rect(svg),styles:styles()};
        }
      }
      const c=getComputedStyle(hero),copy=hero.querySelector('.event-hero-copy');
      return {...initial,oldOffset,restored,titleLines,fragments,overflow:c.overflow,
        copy:rect(copy),copyOverflow:getComputedStyle(copy).overflow,
        copyDimensions:{scrollWidth:copy.scrollWidth,clientWidth:copy.clientWidth,scrollHeight:copy.scrollHeight,clientHeight:copy.clientHeight},
        rootSize:parseFloat(getComputedStyle(document.documentElement).fontSize)};
    }''', compare_offset)
    hero = measured['hero']
    for decoration in ['orbit', 'svg']:
        delta = measured[decoration]['centerY'] - hero['centerY']
        assert abs(delta) <= .5, f'{state}/{page.viewport_size["width"]}px {decoration} centre offset {delta:.3f}px'
    trophy = measured['svg']
    assert trophy['y'] >= hero['y'] - .5 and trophy['bottom'] <= hero['bottom'] + .5, 'Trophy SVG is vertically clipped'
    assert measured['overflow'] == 'hidden' and measured['copyOverflow'] == 'visible', 'Banner lost decorative clipping or copy gained clipping/scrollbars'
    # Font ink may extend beyond its line box, but must stay inside the actual padded banner.
    copy_box, extent = measured['copy'], measured['copyDimensions']
    assert copy_box['x'] >= hero['x'] - .5 and copy_box['y'] >= hero['y'] - .5 and copy_box['x'] + extent['scrollWidth'] <= hero['right'] + .5 and copy_box['y'] + extent['scrollHeight'] <= hero['bottom'] + .5, f'Banner copy scroll extent overflows: {state}/{page.viewport_size["width"]}px {extent}'
    for fragment in measured['fragments']:
        assert fragment['x'] >= hero['x'] - .5 and fragment['right'] <= hero['right'] + .5 and fragment['y'] >= hero['y'] - .5 and fragment['bottom'] <= hero['bottom'] + .5, 'Banner title/status/kicker text is clipped or overflowing'
    width, rem = page.viewport_size['width'], measured['rootSize']
    mobile = width < 640
    size = (8 if mobile else 9) if state == 'upcoming' else (10 if mobile else 15)
    right = (-3 if mobile else -1) if state == 'upcoming' else (-4 if mobile else -2)
    svg_size = 3 if mobile or state == 'upcoming' else 5
    styles = measured['styles']
    assert styles['position'] == 'absolute', 'Decoration must not participate in banner height'
    for field, expected in [('width', size * rem), ('height', size * rem), ('right', right * rem), ('svgWidth', svg_size * rem), ('svgHeight', svg_size * rem)]:
        assert abs(styles[field] - expected) <= .05, f'{state} retained {field} changed: {styles[field]} vs {expected}'
    assert styles['opacity'] == ('0.26' if mobile else '1') and styles['zIndex'] == ('-1' if mobile else 'auto'), 'Decorative opacity/layer changed'
    assert 'radial-gradient' in styles['background'], 'Orbit background removed'
    if compare_offset:
        for control in ['oldOffset', 'restored']:
            assert measured[control]['styles'] == styles, 'Centre adjustment changed size/right/opacity/background/border styles'
            for field in ['x', 'y', 'width', 'height']:
                assert abs(measured[control]['hero'][field] - hero[field]) <= .05, 'Absolute centring changed banner geometry/height'
        for decoration in ['orbit', 'svg']:
            assert abs(measured['restored'][decoration]['centerY'] - hero['centerY']) <= .5, 'Temporary old-offset control leaked'
    overflow(page)
    return measured

def banner_print_hidden(page):
    page.emulate_media(media='print')
    try:
        orbit = page.locator('.event-hero .event-orbit')
        assert orbit.evaluate('e=>getComputedStyle(e).display') == 'none' and not orbit.is_visible(), 'Decorative orbit printed'
        assert not orbit.locator('svg').is_visible(), 'Decorative trophy printed'
        assert page.locator('.event-hero').evaluate('e=>getComputedStyle(e,"::before").display') == 'none', 'Decorative banner pattern printed'
    finally:
        page.emulate_media(media='screen')

def event_banner(page, title, state='live', compare_offset=False):
    hero = page.locator('.event-hero')
    assert page.locator('.event-view').get_attribute('data-event-state') == state
    assert hero.locator('#event-title').inner_text() == title, 'Actual Event title changed'
    assert hero.locator('.event-status-dot, .event-schoolwide').count() == 2, 'Status or eligibility removed'
    label = {'live': 'Live event', 'upcoming': 'Coming soon', 'closed': 'Event closed'}[state]
    assert hero.locator('.event-status').evaluate('e=>[...e.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE).map(n=>n.textContent).join("").trim()') == label, 'Event status changed'
    assert hero.get_attribute('aria-labelledby') == 'event-title'
    orbit = hero.locator('.event-orbit')
    assert orbit.count() == 1 and orbit.get_attribute('aria-hidden') == 'true', 'Orbit must remain decorative'
    assert orbit.locator('svg.lucide-trophy').count() == 1, 'Decorative trophy missing or duplicated'
    assert orbit.locator('svg').evaluate('e=>!!e.closest("[aria-hidden=true]")&&!e.hasAttribute("tabindex")&&!e.querySelector("title,desc")'), 'Trophy became focusable or announced'
    if state == 'closed':
        assert hero.locator('.event-kicker').text_content() == 'The challenge has finished'
        assert hero.locator('h3').inner_text() == 'Great effort. The next chapter is Awards.'
        assert hero.locator('.event-intro').inner_text() == 'The event period is over. Thank you for taking part.'
    else:
        assert hero.locator('h3, .event-intro').count() == 0, 'Removed hero copy left empty nodes'
        if state == 'live':
            assert hero.locator('.event-kicker').text_content() == 'Every practice day counts', 'Live kicker removed'
        else:
            assert hero.locator('.event-kicker').count() == 0, 'Upcoming copy changed'
            assert page.get_by_text('The starting line is almost here', exact=True).count() == 1
            assert page.get_by_text('No event rankings are shown before the competition starts.', exact=True).count() == 1
            assert page.locator('.event-results, .event-table, .event-winning-label').count() == 0, 'Upcoming rankings leaked'
    for removed in ['Bring your best. Rise together.', 'The challenge is on. Build your streak, grow your vocabulary and aim for a winning position.']:
        assert removed not in page.locator('main').inner_text(), 'Removed live promotional copy reappeared'
    no_schedule(page)
    if state in ['live', 'upcoming']:
        return banner_geometry(page, state, compare_offset=compare_offset)

def ranking_timestamp(page, value, published=False):
    results = page.locator('.event-results')
    expected = timestamp_text(value)
    if published and value is None:
        expected = 'Last updated: — HKT'  # Preserve the existing published footer.
    assert page.locator('main').inner_text().count('Last updated:') == 1, 'Timestamp duplicated'
    assert results.inner_text().count(expected) == 1, 'Wrong event-derived HKT date/time'
    table = results.locator('.event-table')
    assert NORMAL_PROVISIONAL_REMARK not in results.inner_text(), 'Removed normal provisional remark reappeared'
    caption = results.locator('#event-award-caption' if published else '#event-ranking-caption')
    expected_caption = PUBLISHED_CAPTION if published else EXTRA_TIES_CAPTION if table.locator('tbody tr').count() > 10 else None
    assert caption.count() == int(expected_caption is not None), 'Wrong conditional caption presence'
    if expected_caption:
        assert caption.inner_text() == expected_caption, 'Preserved caption text changed'
    if table.count():
        references = table.get_attribute('aria-describedby').split()
        assert len(references) == len(set(references)), 'Duplicate description references'
        for identifier in references:
            assert page.locator('[id="' + identifier + '"]').count() == 1, 'Dangling or ambiguous table description reference: ' + identifier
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
            expected_ids = ('event-ranking-caption ' if expected_caption else '') + 'event-ranking-updated'
            assert table.get_attribute('aria-describedby') == expected_ids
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

def menu_screenshot(page, name):
    """Capture navigation only, never a student results region."""
    page.evaluate('window.scrollTo({top:0,behavior:"instant"})')
    page.locator('.public-menu-items').evaluate('e=>e.scrollLeft=0')
    page.wait_for_timeout(250)  # settle the existing 200ms colour/focus transitions
    page.locator('nav').screenshot(path=str(OUT / name))

def menu_snapshot(forms=(1,2,3,4,5,6), **extra):
    keys = [f'monthly-{form}' for form in forms] + ['annual','wordsmith']
    boards = [dict(boardKey=key, kind='monthly' if key.startswith('monthly') else key,
                   form=key.split('-')[1] if key.startswith('monthly') else None,
                   title=f'Monthly S{key.split("-")[1]} Leaderboard' if key.startswith('monthly') else 'K S Lo Top 20 Leaderboard' if key == 'annual' else 'Wordsmith',
                   period='Synthetic competition period', reportTime=None, fetchedAt=None, entries=[]) for key in keys]
    return snapshot(leaderboard=dict(meta=dict(availableBoards=keys,s6Visible=6 in forms,lastUpdated=None),boards=boards), **extra)

def compact_menu(page, width, forms=None, enabled=False, event_active=False, awards=False):
    nav = page.get_by_role('navigation', name='Awards menu' if awards else 'Leaderboard menu', include_hidden=True)
    assert nav.count() == 1 and 'no-print' in nav.get_attribute('class').split()
    row = nav.locator('.public-menu-items')
    row.evaluate('e=>e.scrollLeft=0')
    geometry = row.evaluate('''row=>{
      const rect=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height,right:b.right};};
      const visible=[...row.children].filter(e=>getComputedStyle(e).display!=='none');
      const css=getComputedStyle(row);
      const controls=[...row.querySelectorAll('.public-menu-button')].map(e=>{
        const c=getComputedStyle(e),b=rect(e),range=document.createRange();range.selectNodeContents(e);
        const text=range.getBoundingClientRect();
        return {label:e.textContent.trim(),tag:e.tagName,circle:e.classList.contains('public-menu-circle'),...b,
          padding:[parseFloat(c.paddingLeft),parseFloat(c.paddingRight)],minWidth:parseFloat(c.minWidth),
          radii:[c.borderTopLeftRadius,c.borderTopRightRadius,c.borderBottomLeftRadius,c.borderBottomRightRadius].map(parseFloat),
          textCenter:[text.x+text.width/2,text.y+text.height/2],pressed:e.getAttribute('aria-pressed'),current:e.getAttribute('aria-current'),href:e.getAttribute('href')};
      });
      const separators=[...row.querySelectorAll('[role="separator"]')].map(e=>{
        const b=rect(e),i=visible.indexOf(e),left=rect(visible[i-1]),right=rect(visible[i+1]);
        return {leftGap:b.x-left.right,rightGap:right.x-b.right,width:b.width,orientation:e.getAttribute('aria-orientation'),event:e.dataset.eventSeparator==='true'};
      });
      const extent=()=>{const children=[...row.children].filter(e=>getComputedStyle(e).display!=='none');return children.at(-1).getBoundingClientRect().right-children[0].getBoundingClientRect().left;};
      const compactWidth=extent();
      // Reconstruct only the tracked pre-change geometry on this synthetic DOM.
      // No old bundle, ignored snapshot or external page is read.
      const old=row.cloneNode(true);old.style.cssText='position:fixed;left:-10000px;top:0;width:max-content;max-width:none;overflow:visible;gap:8px;';
      row.parentElement.appendChild(old);
      try {
        old.querySelectorAll('.public-menu-button').forEach(e=>{
          e.style.width='auto';e.style.minWidth='0';e.style.height='auto';e.style.padding='6px 14px';
          if(e.textContent.trim()==='Awards' && e.tagName==='A')e.style.gap='6px';
        });
        old.querySelectorAll('[role="separator"]').forEach(e=>e.style.marginInline='8px');
        [...old.children].filter(e=>e.textContent.trim()==='Monthly').forEach(e=>e.style.marginRight='4px');
        const children=[...old.children].filter(e=>getComputedStyle(e).display!=='none');
        const legacyWidth=children.at(-1).getBoundingClientRect().right-children[0].getBoundingClientRect().left;
        return {controls,separators,rowGap:parseFloat(css.rowGap),columnGap:parseFloat(css.columnGap),
          overflowX:css.overflowX,monthlyVisible:visible.some(e=>e.textContent.trim()==='Monthly'),compactWidth,legacyWidth};
      } finally {old.remove();}
    }''')
    expected = (['Event'] if enabled else []) + (['Leaderboards','Awards'] if awards else [f'S{form}' for form in forms]+['Top 20','Wordsmith','Awards'])
    assert [c['label'] for c in geometry['controls']] == expected, f'{width}px unexpected menu controls'
    assert geometry['rowGap'] == geometry['columnGap'] == 4, f'{width}px menu gap is not 4px'
    assert geometry['overflowX'] == 'auto', 'Menu must allow independent horizontal scrolling'
    assert geometry['compactWidth'] < geometry['legacyWidth'], f'{width}px menu did not become narrower'
    for c in geometry['controls']:
        assert abs(c['height']-36) <= .1 and c['minWidth'] == 36, f'{width}px {c["label"]}: not 36px high/min-width'
        monthly = bool(re.fullmatch(r'S[1-6]',c['label']))
        assert c['circle'] == monthly, f'{c["label"]}: circular styling leaked or is missing'
        assert c['padding'] == ([0,0] if monthly else [10,10]), f'{width}px {c["label"]}: wrong horizontal padding'
        assert all(radius >= 18 for radius in c['radii']), f'{width}px {c["label"]}: not fully rounded'
        if monthly:
            assert abs(c['width']-36) <= .1, f'{width}px {c["label"]}: not a 36x36 circle'
            assert abs(c['textCenter'][0]-(c['x']+18)) <= .5 and abs(c['textCenter'][1]-(c['y']+18)) <= 1, f'{width}px {c["label"]}: label off-centre'
    if awards:
        assert not geometry['separators']
        assert [(c['tag'],c['label']) for c in geometry['controls'] if c['current']=='page'] == [('SPAN','Awards')]
        assert nav.get_by_role('link',name='Leaderboards',exact=True).get_attribute('href') == '/smem-board/'
    else:
        assert len(geometry['separators']) == (3 if enabled else 2)
        assert sum(s['event'] for s in geometry['separators']) == int(enabled)
        assert geometry['monthlyVisible'] == (width >= 640), 'Monthly heading breakpoint changed'
        for s in geometry['separators']:
            assert s['orientation'] == 'vertical' and s['width'] == 1
            assert 0 <= s['leftGap'] <= 7 and 0 <= s['rightGap'] <= 7, f'{width}px separator has excessive actual visible-neighbour gaps: {s}'
        assert nav.get_by_role('link',name='Awards',exact=True).get_attribute('href') == '/smem-board/awards/'
        assert [c['label'] for c in geometry['controls'] if c['current']=='page'] == (['Event'] if event_active and enabled else [])
        assert [c['label'] for c in geometry['controls'] if c['pressed']=='true'] == ([] if event_active else [f'S{forms[0]}'] if forms else [])
    if enabled:
        assert nav.get_by_role('link',name='Event',exact=True).get_attribute('href') == '/smem-board/event/'
    overflow(page)
    page.emulate_media(media='print')
    assert not nav.is_visible() and nav.evaluate('e=>getComputedStyle(e).display') == 'none', 'Public menu remains visible in print'
    page.emulate_media(media='screen')
    return geometry

def reachable_menu(page):
    row = page.locator('.public-menu-items')
    row.evaluate('e=>e.scrollLeft=0')
    dimensions = row.evaluate('e=>({width:e.clientWidth,total:e.scrollWidth})')
    if dimensions['total'] > dimensions['width']:
        bounds = row.bounding_box()
        page.mouse.move(bounds['x']+bounds['width']/2,bounds['y']+bounds['height']/2)
        page.mouse.wheel(dimensions['total'],0)
        page.wait_for_function('document.querySelector(".public-menu-items").scrollLeft>0')
        assert row.evaluate('e=>e.scrollLeft+e.clientWidth>=e.scrollWidth-1'), 'Horizontal wheel/swipe-equivalent scrolling cannot reach the last control'
        page.mouse.wheel(-dimensions['total'],0)
        page.wait_for_function('document.querySelector(".public-menu-items").scrollLeft<=1')
    for control in row.locator('.public-menu-button').all():
        control.scroll_into_view_if_needed()
        assert control.evaluate('e=>{const b=e.getBoundingClientRect(),r=e.closest(".public-menu-items").getBoundingClientRect();return b.left>=r.left-1&&b.right<=r.right+1;}'), 'A menu control cannot be scrolled fully into view'
    overflow(page)
    row.evaluate('e=>e.scrollLeft=0')

def circle_keyboard(page, forms):
    nav = page.get_by_role('navigation',name='Leaderboard menu')
    for index, form in enumerate(forms):
        button = nav.get_by_role('button',name=f'S{form}',exact=True)
        page.keyboard.press('Tab')  # establish keyboard, rather than pointer, modality
        button.focus()
        # transition-all animates outline-offset from 0 to 2px; test the settled
        # accessible focus state, not the first frame of the existing transition.
        page.wait_for_function('e=>parseFloat(getComputedStyle(e).outlineOffset)>=2',arg=button.element_handle(),timeout=2000)
        style = button.evaluate('e=>{const c=getComputedStyle(e);return {active:e===document.activeElement,visible:e.matches(":focus-visible"),style:c.outlineStyle,width:parseFloat(c.outlineWidth),offset:parseFloat(c.outlineOffset),color:c.outlineColor};}')
        assert style['active'] and style['visible'], f'S{form}: no visible keyboard focus'
        assert style['style']=='solid' and style['width']==3 and style['offset']>=2 and style['color']!='rgba(0, 0, 0, 0)', f'S{form}: missing 3px focus-visible outline: {style}'
        page.keyboard.press('Enter' if index % 2 == 0 else 'Space')
        assert button.get_attribute('aria-pressed') == 'true', f'S{form}: keyboard activation did not select the circle'
        assert nav.locator('button[aria-pressed="true"]').all_text_contents() == [f'S{form}']
        assert page.locator('main h2').inner_text() == f'Monthly S{form} Leaderboard'
    first = nav.get_by_role('button',name=f'S{forms[0]}',exact=True)
    first.focus()
    page.keyboard.press('Tab')
    if len(forms)>1:
        assert nav.get_by_role('button',name=f'S{forms[1]}',exact=True).evaluate('e=>e===document.activeElement'), 'Tab order skipped the next circle'
    first.focus()
    page.keyboard.press('Enter')
    overflow(page)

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
    assert disclosure.locator('ol li').all_text_contents() == PRIORITY_LABELS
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

def synthetic_workspace(destination):
    """Mirror source only: never read the private snapshot, existing dist or ignored files."""
    # Fixed source/asset allowlist avoids Git operations and any private config read.
    paths = [ROOT / name for name in ['package.json', 'pnpm-lock.yaml', 'tsconfig.json', 'vite.config.ts', 'index.html']]
    extensions = {'.ts', '.tsx', '.js', '.mjs', '.css', '.html', '.png', '.svg', '.ico', '.webp', '.jpg', '.jpeg', '.woff', '.woff2'}
    for directory in ['src', 'public', 'awards', 'event']:
        paths.extend(path for path in (ROOT / directory).rglob('*') if path.suffix in extensions and 'generated' not in path.relative_to(ROOT).parts)
    for source in paths:
        if source.is_symlink():
            continue
        if source.is_file():
            target = destination / source.relative_to(ROOT)
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
    (destination / 'node_modules').symlink_to(ROOT / 'node_modules', target_is_directory=True)
    generated = destination / 'src/generated/public-data.json'
    generated.parent.mkdir(parents=True, exist_ok=True)
    generated.write_text(json.dumps(snapshot()) + '\n')

def equal_detail_text_gaps(page):
    measured = page.locator('.event-summary').evaluate('''card=>{
      const text=[...card.querySelectorAll(':scope > p > span')].map(e=>e.getBoundingClientRect());
      return {gaps:text.slice(1).map((r,i)=>r.top-text[i].bottom),rowGap:parseFloat(getComputedStyle(card).rowGap)};
    }''')
    assert len(measured['gaps']) == 2
    assert abs(measured['gaps'][0] - measured['gaps'][1]) <= .25, f'Unequal detail text gaps: {measured}'
    assert all(abs(gap - measured['rowGap']) <= .25 for gap in measured['gaps']), f'Detail text gap is offset by alignment: {measured}'
    return measured['gaps']

def details_geometry(page, width, kind='all-forms', text_scale=1, require_side_by_side=False, allow_existing_header_overflow=False):
    """Check genuine wrapping layout and every rendered text line, not a visual overlay."""
    card = page.locator('.event-summary')
    button = card.get_by_role('link', name='More Details', exact=True)
    eligibility = card.locator('.event-detail-eligibility')
    rect = button.bounding_box()
    bounds = card.bounding_box()
    last = eligibility.bounding_box()
    css = card.evaluate('''e=>{const c=getComputedStyle(e);return {
      right:parseFloat(c.paddingRight)+parseFloat(c.borderRightWidth),
      bottom:parseFloat(c.paddingBottom)+parseFloat(c.borderBottomWidth),
      display:c.display,wrap:c.flexWrap,gap:parseFloat(c.columnGap)};}''')
    assert css['display'] == 'flex' and css['wrap'] == 'wrap', 'Details require a genuine wrapping flex layout'
    assert button.evaluate('e=>{const c=getComputedStyle(e);return !["absolute","fixed"].includes(c.position)&&c.transform==="none"&&parseFloat(c.marginTop)>=0;}'), 'Details link uses an overlay instead of layout'
    side_by_side = rect['x'] >= last['x'] + last['width'] + css['gap'] - 1 and min(rect['y'] + rect['height'], last['y'] + last['height']) > max(rect['y'], last['y'])
    fallback = rect['y'] >= last['y'] + last['height'] + css['gap'] - 1
    assert side_by_side or fallback, 'Eligibility and More Details overlap'
    if require_side_by_side:
        assert side_by_side, f'{width}px all-form Eligibility and More Details must share a row'
        assert abs(rect['y'] - last['y']) <= 1, 'Details link is not top-aligned with Eligibility'
        assert abs(rect['height'] - 32) <= .1, 'More Details must be visually 32px high at default text size'
    else:
        assert rect['height'] >= 32 * text_scale - .1, 'Enlarged link was clipped to its default height'
    right_gap = bounds['x'] + bounds['width'] - rect['x'] - rect['width']
    bottom_gap = bounds['y'] + bounds['height'] - rect['y'] - rect['height']
    assert abs(right_gap - css['right']) <= 1, 'More Details is not right aligned within card padding'
    assert rect['x'] >= bounds['x'] and rect['width'] < bounds['width'], 'More Details is clipped or full-width'
    lines = card.locator(':scope > p').all()
    assert len(lines) == 3 and lines[0].bounding_box()['y'] < lines[1].bounding_box()['y'] < last['y'], 'Detail order changed'
    awards = lines[1].bounding_box()
    assert rect['y'] >= awards['y'] + awards['height'], 'More Details intrudes into Awards text'
    text_gaps = equal_detail_text_gaps(page)
    # Check all individual line fragments, including wrapping strong labels and long words.
    assert card.evaluate('''card=>{
      const outer=card.getBoundingClientRect();
      if(card.scrollWidth>card.clientWidth+1||card.scrollHeight>card.clientHeight+1)return false;
      return [...card.querySelectorAll('p, p > span, p > svg, a, a > svg')].every(e=>{
        const b=e.getBoundingClientRect();
        if(b.left<outer.left-1||b.right>outer.right+1||b.top<outer.top-1||b.bottom>outer.bottom+1)return false;
        if(e.matches('p > span')){
          const range=document.createRange();range.selectNodeContents(e);
          return [...range.getClientRects()].every(r=>r.left>=b.left-1&&r.right<=b.right+1&&r.top>=b.top-1&&r.bottom<=b.bottom+1);
        }
        return true;
      });
    }'''), 'Details content is clipped, overflowing or has an internal scrollbar'
    existing_header_overflow = None
    if page.evaluate('document.documentElement.scrollWidth > window.innerWidth'):
        card.screenshot(path=str(OUT / f'event-details-overflow-{width}-{text_scale}.png'), style='nav { visibility: hidden !important; }')
        offenders = page.evaluate('''()=>[...document.querySelectorAll('body > *, main, .event-view > *, header *')]
          .map(e=>{const b=e.getBoundingClientRect();return {tag:e.tagName,class:e.className,x:b.x,right:b.right,header:!!e.closest('header')};})
          .filter(b=>b.x<0||b.right>innerWidth+1)''')
        # Header is outside this Event-only change. Confirm it overflows even with the card removed.
        independent = card.evaluate('''e=>{const original=e.style.display,before=document.documentElement.scrollWidth;
          e.style.display='none';const withoutCard=document.documentElement.scrollWidth;e.style.display=original;
          return before===withoutCard;}''')
        if not (allow_existing_header_overflow and width == 320 and text_scale == 2 and independent
                and offenders and all(o['header'] and o['tag'] == 'SPAN' and o['class'] == 'text-white/95' for o in offenders)):
            raise AssertionError(f'{width}px/{text_scale}x page-level overflow outside checked card bounds: {offenders}')
        existing_header_overflow = offenders
        print(f'LIMITATION 320px/200% root text: existing school-name header span overflows to {offenders[0]["right"]:.2f}px even without Event card; Event content is contained', flush=True)
    else:
        overflow(page)
    return dict(width=width, kind=kind, textScale=text_scale, button=rect, card=bounds,
                eligibility=last, rightGap=right_gap, bottomGap=bottom_gap,
                visualHeight=rect['height'], sideBySide=side_by_side, fallback=fallback,
                textGaps=text_gaps, existingHeaderOverflow=existing_header_overflow)

def event_details_checks(page, context, load_fixture, runtime_root):
    url = 'https://example.org/event-details'
    context.route(url, lambda route: route.fulfill(status=200, content_type='text/html', body='<title>Synthetic details target</title>'))
    geometry = []
    for width in [1366, 768, 390, 320]:
        page.set_viewport_size({'width': width, 'height': 900})
        value = event(detailsUrl='  ' + url + '  ')
        load_fixture(snapshot(event=value))
        card = page.locator('.event-summary')
        button = card.get_by_role('link', name='More Details', exact=True, include_hidden=True)
        assert page.get_by_role('link', name='More Details', exact=True).count() == 1
        assert button.get_attribute('href') == url and button.get_attribute('target') == '_blank'
        assert set(button.get_attribute('rel').split()) == {'noopener', 'noreferrer'}
        assert button.evaluate('e=>e.parentElement.classList.contains("event-summary")&&e===e.parentElement.lastElementChild&&e.previousElementSibling.matches("p.event-detail")'), 'More Details is not last inside the details box'
        assert card.locator(':scope > p').all_text_contents() == ['Competition period: 20 Dec 2026-2 Jan 2027', 'Awards: $50 book coupon (3 Winners)', 'Eligibility: S1 - S6']
        assert card.locator('p').count() == 3
        measured = details_geometry(page, width, require_side_by_side=True)
        assert button.evaluate('e=>{const c=getComputedStyle(e);return parseFloat(c.paddingLeft)===8&&parseFloat(c.paddingRight)===8;}'), 'More Details horizontal padding is not compact'
        # Shift+Tab reaches the anchor from the following native disclosure.
        page.keyboard.press('Tab')
        page.locator('.event-ranking-priority > summary').focus()
        page.keyboard.press('Shift+Tab')
        focus = button.evaluate('e=>{const c=getComputedStyle(e);return {active:e===document.activeElement,visible:e.matches(":focus-visible"),style:c.outlineStyle,width:parseFloat(c.outlineWidth),offset:parseFloat(c.outlineOffset)};}')
        assert focus == {'active': True, 'visible': True, 'style': 'solid', 'width': 3, 'offset': 3}, 'More Details has no visible keyboard focus'
        with context.expect_page() as popup_info:
            page.keyboard.press('Enter')
        popup = popup_info.value
        popup.wait_for_load_state()
        assert popup.url == url, 'More Details opens the wrong URL'
        assert popup.evaluate('window.opener===null'), 'External tab retains an opener'
        popup.close()
        metric_labels(page)
        ranking_disclosure(page)
        page.locator('.event-summary').screenshot(path=str(OUT / f'event-details-card-{width}.png'), style='nav { visibility: hidden !important; }')
        screenshot(page, f'event-details-{width}.png')
        geometry.append(measured)
        page.emulate_media(media='print')
        assert 'no-print' in button.get_attribute('class').split()
        assert not button.is_visible() and button.evaluate('e=>getComputedStyle(e).display') == 'none'
        page.emulate_media(media='screen')
        for missing in [{}, {'detailsUrl': None}]:
            load_fixture(snapshot(event=event(**missing)))
            assert page.locator('.event-summary > p').count() == 3
            assert page.get_by_role('link', name='More Details', exact=True).count() == 0
            equal_detail_text_gaps(page)
            overflow(page)
        publication = event(detailsUrl=url, entries=[entry(1, 1), entry(2, 2)])
        load_fixture(snapshot(event=event(detailsUrl=url), eventAwards=[publication]), 'awards/')
        assert page.locator('.event-award-view').count() == 1
        assert page.get_by_role('link', name='More Details', exact=True).count() == 0, 'Details button leaked into published Awards'
        load_fixture(menu_snapshot(event=event(detailsUrl=url)), '')
        assert page.get_by_role('link', name='More Details', exact=True).count() == 0, 'Details button leaked into monthly leaderboards'
        print(f'PASS More Details {width}px: {measured["button"]["width"]:.2f}x{measured["visualHeight"]:.2f}px beside Eligibility, card {measured["card"]["height"]:.2f}px, right gap {measured["rightGap"]:.2f}px; no overflow, keyboard focus/Enter/new tab/no opener, print hidden, absent missing/null, Event-only', flush=True)
    long_prize = 'A deliberately long synthetic prize name for safe narrow-screen wrapping '
    scopes = [([1, 3, 5], 'S1, S3, S5'), ([1, 2, 4, 6], 'S1 - S2, S4, S6'), ([1, 3, 4, 6], 'S1, S3 - S4, S6')]
    for width in [1366, 768, 390, 320]:
        page.set_viewport_size({'width': width, 'height': 900})
        for forms, label in scopes:
            value = event(detailsUrl=url, eligibleForms=forms, prize=long_prize * 2 + 'SyntheticUnbrokenPrize' * 8, entries=[])
            load_fixture(snapshot(event=value))
            assert page.locator('.event-detail-eligibility').inner_text() == 'Eligibility: ' + label
            assert page.locator('.event-summary > p').count() == 3
            geometry.append(details_geometry(page, width, kind='non-consecutive-' + '-'.join(map(str, forms))))
        # Future longer/localised eligibility must also stay safe; this is synthetic DOM text only.
        page.locator('.event-detail-eligibility > span').evaluate('e=>e.append(" — synthetic extended eligibility conditions for safe wrapping " + "SyntheticUnbrokenEligibility".repeat(5))')
        geometry.append(details_geometry(page, width, kind='extended-eligibility'))
        if width in [1366, 320]:
            page.locator('.event-summary').screenshot(path=str(OUT / f'event-details-long-card-{width}.png'), style='nav { visibility: hidden !important; }')
        for scale in [1.5, 2]:
            for forms, label in [(None, 'S1 - S6'), scopes[1]]:
                extra = {} if forms is None else {'eligibleForms': forms, 'prize': long_prize * 2}
                load_fixture(snapshot(event=event(detailsUrl=url, entries=[], **extra)))
                page.evaluate('(size)=>document.documentElement.style.fontSize=size+"px"', 16 * scale)
                assert page.locator('.event-detail-eligibility').inner_text() == 'Eligibility: ' + label
                measured = details_geometry(page, width, kind='enlarged-' + ('all-forms' if forms is None else 'non-consecutive'), text_scale=scale, allow_existing_header_overflow=True)
                geometry.append(measured)
                if width == 320 and scale == 2:
                    assert measured['fallback'], '200% text at 320px must safely wrap the link onto its own row'
                    page.locator('.event-summary').screenshot(path=str(OUT / f'event-details-text-200-{"all" if forms is None else "subset"}-320.png'), style='nav { visibility: hidden !important; }')
        print(f'PASS {width}px: three non-consecutive scopes, long/unbroken Awards and extended Eligibility; 150%/200% root-text enlargement for all/subset forms, safe side-by-side or natural fallback, no clipping/overlap/scrollbars', flush=True)
    # Browser zoom reflows a desktop to a smaller CSS viewport; DPR alone is not zoom.
    for desktop_width, zoom in [(1366, 2), (1280, 4)]:
        width = int(desktop_width / zoom)
        page.set_viewport_size({'width': width, 'height': 900})
        load_fixture(snapshot(event=event(detailsUrl=url)))
        measured = details_geometry(page, width, kind=f'zoom-reflow-{zoom}x', require_side_by_side=True)
        geometry.append(measured)
        print(f'PASS {zoom * 100}% desktop zoom equivalent: {desktop_width}px reflowed to {width} CSS px, compact side-by-side/no overflow', flush=True)
    invalid = ['javascript:alert(1)', 'data:text/html,unsafe', '/event-details', '//example.org/event-details', 'https://user:pass@example.org/event-details', 'https://@example.org/event-details', 'https://example.org/event-details\n', 'https://example.org/\x00details', 'https://example.org/\x7fdetails', 'https://example.org/' + 'a' * 2049]
    # Invalid snapshots are rejected by the contract. Separately mount the real
    # EventView with invalid props to verify its defence-in-depth hides only the link.
    for value in invalid:
        fixture = event(detailsUrl=value)
        result = page.evaluate('''async event=>{
          const contract=await import('/smem-board/src/lib/publicSnapshotContract.mjs');
          let rejected=false;
          try{contract.assertPublicEvent(event);}catch{rejected=true;}
          return {safe:contract.safeEventDetailsUrl(event.detailsUrl),rejected};
        }''', fixture)
        assert result == {'safe': None, 'rejected': True}
        body = "import React from 'react'; import {EventView} from './components/EventView'; import './styles.css'; import './event.css'; export default function App(){ return React.createElement(EventView,{event:" + json.dumps(fixture) + ",onAwards:()=>{},nowMs:" + str(hkt('2026-12-23T20:15:00')) + "});}"
        (runtime_root / 'src/EventDetailsHarness.tsx').write_text(body)
        def invalid_props(route):
            route.fulfill(status=200, content_type='application/javascript', body="export {default} from '/smem-board/src/EventDetailsHarness.tsx';")
        context.route('**/src/App.tsx*', invalid_props)
        try:
            page.goto(BASE + 'event/', wait_until='networkidle')
            assert page.locator('.event-summary > p').count() == 3
            assert page.get_by_role('link', name='More Details', exact=True).count() == 0
            overflow(page)
        finally:
            context.unroute('**/src/App.tsx*', invalid_props)
    print(f'PASS {len(invalid)} unsafe URL cases: strict browser contract rejection and real EventView prop defence with three lines preserved/no button', flush=True)
    page.set_viewport_size({'width': 1366, 'height': 900})
    value = event(detailsUrl=url, entries=[entry(i + 1, i + 1) for i in range(3)])
    load_fixture(snapshot(event=value))
    page.emulate_media(media='print')
    assert not page.get_by_role('link', name='More Details', exact=True, include_hidden=True).is_visible()
    page.emulate_media(media='screen')
    print_check(page, 'event-details', ['Synthetic Winter Word Challenge', '20 Dec 2026-2 Jan 2027', 'Eligibility: S1 - S6'], rows=3, event_update=value['updatedAt'], check_update=True)
    text = subprocess.check_output(['pdftotext', '-layout', str(OUT / 'event-details.pdf'), '-'], text=True)
    assert 'More Details' not in text and url not in text, 'Details link printed'
    (OUT / 'event-details-geometry.json').write_text(json.dumps(geometry, indent=2) + '\n')
    (OUT / 'event-details-summary.txt').write_text('PASS synthetic-only Event More Details: 1366/768/390/320px 32px-high compact right-aligned link beside Eligibility in genuine wrapping flex layout, three preserved details in DOM order with equal measured text gaps and a top-aligned Eligibility/button row; 8px horizontal padding; all S1-S6 fit side-by-side at 320px, non-consecutive/long/unbroken text safe, 150%/200% root-text enlargement uses natural fallback as needed, 200%/400% desktop zoom-equivalent CSS viewport reflow, no Event overlap/clipping/card scrollbars and no page overflow at default text or zoom-equivalent widths; href/target/rel, Shift+Tab/focus-visible/Enter/new tab/no opener; omitted/null absent; 10 unsafe URL cases contract-rejected and EventView defence hides only link; no link on published Awards/monthly boards; unchanged ranking and table headings; print hidden on one portrait A4 with all three rows/dates/eligibility/timestamp retained. LIMITATION: at 320px/200% root text the existing school-name header span causes page overflow even with the Event card removed; explicitly reported, not fixed in this Event-only task, Event card stays contained. Browser zoom is tested by equivalent CSS viewport reflow, not an interactive browser zoom control. No private snapshot or existing bundles read, no live access, credentials, Git mutations or deployment.\n')
    print('PASS print: one portrait A4, More Details and URL absent, original three lines/date/eligibility/ranking/timestamp retained', flush=True)

def event_banner_checks(page, load_fixture):
    """Focused synthetic live/upcoming matrix, including same-node resize and enlarged text."""
    geometry = []
    titles = [('short', 'Christmas Word Challenge'), ('wrapped-long', 'Synthetic Christmas Word Challenge — practise vocabulary together, build a daily learning habit and celebrate every student’s progress throughout the winter competition')]
    widths = [1366, 1280, 1024, 768, 390, 320, 768, 1024, 1366]
    captures = []
    for state in ['live', 'upcoming']:
        for kind, title in titles:
            page.set_viewport_size({'width': 1366, 'height': 900})
            value = event(title=title, entries=[], **({'startMs': hkt('2026-12-24T00:00:00')} if state == 'upcoming' else {}))
            load_fixture(snapshot(event=value))
            hero_handle = page.locator('.event-hero').element_handle()
            for index, width in enumerate(widths):
                page.set_viewport_size({'width': width, 'height': 900})
                page.evaluate('async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));}')
                assert hero_handle.evaluate('e=>e.isConnected&&e===document.querySelector(".event-hero")'), 'Responsive check remounted the banner'
                measured = event_banner(page, title, state, compare_offset=True)
                assert page.locator('.event-schoolwide').text_content() == 'School-wide'
                if kind == 'wrapped-long':
                    assert len({round(line['y'], 1) for line in measured['titleLines']}) > 1, 'Long title fixture did not genuinely wrap'
                elif state == 'upcoming':
                    compact_upcoming_banner(page, width)
                banner_print_hidden(page)
                geometry.append(dict(state=state, titleKind=kind, width=width, textScale=1, resizeIndex=index, **measured))
                if kind == 'short' and width in [1366, 320] and index in [0, 5]:
                    name = f'event-banner-{state}-{width}.png'
                    page.locator('.event-hero').screenshot(path=str(OUT / name))
                    captures.append(name)
                if width in [390, 320]:
                    page.locator('html').evaluate('e=>e.style.fontSize="24px"')
                    try:
                        enlarged = event_banner(page, title, state, compare_offset=True)
                        assert hero_handle.evaluate('e=>e===document.querySelector(".event-hero")'), 'Text enlargement remounted the banner'
                        banner_print_hidden(page)
                        geometry.append(dict(state=state, titleKind=kind, width=width, textScale=1.5, resizeIndex=index, **enlarged))
                    finally:
                        page.locator('html').evaluate('e=>e.style.fontSize=""')
                    event_banner(page, title, state)
            print(f'PASS {state}/{kind}: same mounted banner 1366/1280/1024/768/390/320 -> 768/1024/1366; normal and mobile 150% text, actual orbit/SVG centres <=0.5px, trophy vertically contained, no text/page overflow, unchanged height/size/right/opacity versus local old-offset control; decorative ARIA and print hiding', flush=True)
    assert len(geometry) == 44 and len(captures) == 4, 'Focused banner matrix/captures incomplete'
    (OUT / 'event-banner-geometry.json').write_text(json.dumps(geometry, indent=2) + '\n')
    max_orbit = max(abs(row['orbit']['centerY'] - row['hero']['centerY']) for row in geometry)
    max_svg = max(abs(row['svg']['centerY'] - row['hero']['centerY']) for row in geometry)
    summary = f'PASS 44 synthetic banner geometry/print cases: live/upcoming, short/wrapped-long titles, six widths 1366/1280/1024/768/390/320 plus same-page reverse resize (36 normal), selected mobile 150% root text (8). Maximum absolute centre offsets: orbit {max_orbit:.4f}px, trophy SVG {max_svg:.4f}px. SVG vertically contained; all title/status/kicker text and page contained; decorative horizontal orbit cropping intentionally retained. Exact title/status, live kicker, removed live subheading/paragraph nodes/copy absent; upcoming compact centring/no rankings and original announcement retained. Local temporary legacy top/rotation control proves unchanged banner height and size/right/opacity/background/border, is removed before further checks. aria-hidden decorative trophy/orbit and print-hidden trophy/orbit/background pattern in all 44 cases. Four synthetic banner-only captures: ' + ', '.join(captures) + '. Closed CSS/design untouched and not subjected to live/upcoming centre assertions. Source-only allowlist/temp workspace/server lifecycle reused; no private snapshot, credentials, settings/data writes, Git, external calls or deployment.\n'
    (OUT / 'event-banner-summary.txt').write_text(summary)
    print(summary.strip(), flush=True)

def event_standings_checks(page, load_fixture):
    """Synthetic identity/paint/geometry regressions, without collecting live rows."""
    import io
    from PIL import Image
    value = event(detailsUrl='https://example.invalid/details')
    value['entries'][0]['group'] = '  2A-G1  '
    value['entries'][0]['eName'] = 'Synthetic Alexandra Montgomery'
    value['entries'][0]['cName'] = '測試學生甲'
    value['entries'][1]['group'] = ''
    value['entries'][4]['group'] = 'SyntheticUnbrokenGroup' * 6
    geometry = []

    def contained_identity():
        measured = page.locator('.event-table tbody td:nth-child(2)').evaluate_all('''cells=>cells.map(cell=>{
          const b=cell.getBoundingClientRect(),student=cell.querySelector('.event-student');
          const box=student.getBoundingClientRect(),fragments=[];
          const walker=document.createTreeWalker(student,NodeFilter.SHOW_TEXT);
          while(walker.nextNode()){
            const node=walker.currentNode;
            if(!node.textContent.trim()||node.parentElement.closest('.sr-only'))continue;
            const range=document.createRange();range.selectNodeContents(node);
            for(const r of range.getClientRects())if(r.width&&r.height)fragments.push({left:r.left,right:r.right,top:r.top,bottom:r.bottom});
          }
          return {cell:{left:b.left,right:b.right,top:b.top,bottom:b.bottom},
            student:{left:box.left,right:box.right,top:box.top,bottom:box.bottom},fragments,
            overflow:student.scrollWidth>student.clientWidth+1||student.scrollHeight>student.clientHeight+1};
        })''')
        for item in measured:
            assert not item['overflow'], 'Student identity has internal overflow'
            for part in [item['student'], *item['fragments']]:
                cell = item['cell']
                assert part['left'] >= cell['left'] - 1 and part['right'] <= cell['right'] + 1 and part['top'] >= cell['top'] - 1 and part['bottom'] <= cell['bottom'] + 1, 'Student text/badge is clipped outside its cell'
        frame = page.locator('.event-table-frame').evaluate('''e=>{const table=e.querySelector('table');return {viewport:innerWidth,scroll:e.scrollWidth,client:e.clientWidth,tableWidth:table.getBoundingClientRect().width,style:table.getAttribute('style'),layout:table.dataset.eventColumnLayout,overflowing:[...table.querySelectorAll('th,td')].filter(c=>c.scrollWidth>c.clientWidth+1).map(c=>({tag:c.tagName,column:c.cellIndex,text:c.textContent,scroll:c.scrollWidth,client:c.clientWidth}))};}''')
        if frame['scroll'] > frame['client']+1:
            (OUT/'event-standings-overflow.json').write_text(json.dumps(frame,indent=2)+'\n')
            page.locator('.event-results').screenshot(path=str(OUT/f'event-standings-overflow-{frame["viewport"]}.png'))
        assert frame['scroll'] <= frame['client']+1, f'Standings frame overflow: {frame}'
        overflow(page)

    def desktop_geometry(width, kind='desktop-regular-long-name', require_equal=False):
        page.evaluate('async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));}')
        page.wait_for_function('document.querySelector(".event-table")?.dataset.eventColumnLayout==="balanced"')
        measured = page.locator('.event-table').evaluate('''table=>{
          const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};};
          const headers=[...table.querySelectorAll('thead th')];
          const columns=headers.map((th,index)=>{
            const cells=[th,...table.querySelectorAll(`tbody td:nth-child(${index+1})`)];
            const content=cells.map(cell=>{
              const target=cell.querySelector('.event-metric-value,.event-rank')||cell;
              const range=document.createRange();range.selectNodeContents(target);
              const text=range.getBoundingClientRect(),b=cell.getBoundingClientRect(),c=getComputedStyle(cell);
              return {text:{left:text.left,right:text.right,top:text.top,bottom:text.bottom,width:text.width,height:text.height},
                cell:rect(cell),padding:parseFloat(c.paddingLeft)+parseFloat(c.paddingRight),
                intrinsic:index===0&&cell.tagName==='TD'?target.getBoundingClientRect().width:text.width,
                whiteSpace:c.whiteSpace,scroll:cell.scrollWidth>cell.clientWidth+1};
            });
            return {header:th.textContent,width:th.getBoundingClientRect().width,content};
          });
          const winners=[...table.querySelectorAll('.event-winning .event-student')].map(student=>{
            const children=[...student.children],badge=student.querySelector('.event-winning-label');
            const firstLines=children.filter(e=>e!==badge).map(e=>{
              const range=document.createRange();range.selectNodeContents(e);
              return [...range.getClientRects()].find(r=>r.width>1&&r.height>1);
            }).filter(Boolean).map(r=>({top:r.top,bottom:r.bottom}));
            const c=getComputedStyle(badge),s=getComputedStyle(student);
            return {badge:rect(badge),children:children.map(rect),firstLines,wrap:s.flexWrap,shrink:c.flexShrink,whiteSpace:c.whiteSpace};
          });
          const identities=[...table.querySelectorAll('tbody td:nth-child(2)')].map(cell=>{
            const clone=cell.querySelector('.event-student').cloneNode(true);
            Object.assign(clone.style,{position:'fixed',left:'-10000px',top:'0',visibility:'hidden',pointerEvents:'none',width:'max-content',minWidth:'max-content',maxWidth:'none',flexWrap:'nowrap'});
            for(const child of clone.children)Object.assign(child.style,{flex:'none',width:'auto',minWidth:'max-content',maxWidth:'none',whiteSpace:'nowrap'});
            cell.appendChild(clone);
            try{const c=getComputedStyle(cell);return clone.getBoundingClientRect().width+parseFloat(c.paddingLeft)+parseFloat(c.paddingRight)+2;}
            finally{clone.remove();}
          });
          const properties=['rank','student','days','first','all'].map(name=>table.style.getPropertyValue('--event-'+name+'-width'));
          return {table:rect(table),layout:getComputedStyle(table).tableLayout,balanced:table.dataset.eventColumnLayout,properties,identities,columns,winners,fontStatus:document.fonts.status};
        }''')
        assert measured['layout'] == 'fixed' and measured['balanced'] == 'balanced', f'{width}px desktop must use measured balanced fixed table layout'
        assert measured['fontStatus'] == 'loaded', 'Geometry measured before fonts settled'
        assert all(re.fullmatch(r'\d+(?:\.\d+)?px', value) for value in measured['properties']), 'Missing/invalid measured column variable'
        actual = [column['width'] for column in measured['columns']]
        assigned = [float(value[:-2]) for value in measured['properties']]
        table_width = measured['table']['width']
        import math
        minima = [math.ceil(max(part['intrinsic']+part['padding'] for part in measured['columns'][index]['content'])) for index in [0,2,3,4]]
        rank_min, *metric_minima = minima
        wanted = math.ceil(max(measured['identities']))
        expected_rank = min(table_width,rank_min)
        remaining = table_width-expected_rank
        expected_student = min(wanted,table_width*.5,max(0,remaining-sum(metric_minima)))
        assert abs(assigned[0]-expected_rank) <= .01, f'{width}px Rank measurement incorrect: {assigned[0]} vs {expected_rank}'
        assert abs(assigned[1]-expected_student) <= .01, f'{width}px Student has spare width or does not fit measured identities: {assigned[1]} vs {expected_student} (wanted={wanted})'
        assert actual[1] <= table_width*.5+1, f'{width}px Student exceeds the 50% cap'
        assert abs(sum(actual)-table_width) <= 1 and abs(sum(assigned)-table_width) <= .01, f'{width}px column budget not preserved'
        for index in range(5):
            assert abs(actual[index]-assigned[index]) <= 1, f'{width}px fixed column does not follow CSS variable: {actual} vs {assigned}'
        stat_budget = remaining-expected_student
        assert stat_budget >= sum(metric_minima)-.01, f'{width}px synthetic fixture unexpectedly cannot preserve full stat minima'
        low, high = 0,stat_budget
        for _ in range(60):
            level = (low+high)/2
            if sum(max(minimum,level) for minimum in metric_minima) > stat_budget:
                high = level
            else:
                low = level
        expected_metrics = [max(minimum,low) for minimum in metric_minima]
        for index, (observed, expected) in enumerate(zip(assigned[2:],expected_metrics)):
            assert abs(observed-expected) <= .01, f'{width}px stats not water-filled: {assigned[2:]} vs {expected_metrics}'
            assert actual[index+2] >= metric_minima[index]-1, f'{width}px full metric minimum not preserved'
        if require_equal:
            assert min(expected_metrics) >= max(metric_minima)-.01, f'{width}px short fixture cannot support equal stats'
            assert max(actual[2:])-min(actual[2:]) <= 1, f'{width}px short identities should give all three stats equal widths: {actual[2:]}'
        for index in [0, 2, 3, 4]:
            column = measured['columns'][index]
            for part in column['content']:
                cell, text = part['cell'], part['text']
                assert part['whiteSpace'] == 'nowrap' and not part['scroll'], f'{width}px metric/rank has wrapping or overflow'
                assert text['left'] >= cell['x'] - 1 and text['right'] <= cell['right'] + 1 and text['top'] >= cell['y'] - 1 and text['bottom'] <= cell['bottom'] + 1, f'{width}px {column["header"]} text clipped'
        for winner in measured['winners']:
            assert winner['wrap'] == 'nowrap' and winner['shrink'] == '0' and winner['whiteSpace'] == 'nowrap', f'{width}px winner badge can wrap/shrink'
            assert len(winner['firstLines']) == 3, 'English, Chinese and class/group must remain present'
            assert all(winner['badge']['y'] < line['bottom'] and winner['badge']['bottom'] > line['top'] for line in winner['firstLines']), f'{width}px winner badge dropped onto a separate flex line'
            assert all(right['x'] >= left['right'] - 1 for left, right in zip(winner['children'], winner['children'][1:])), f'{width}px identity items overlap or reordered'
        contained_identity()
        assert page.locator('.event-student[aria-hidden="true"]').count() == 0, 'Temporary intrinsic identity clones leaked'
        return dict(width=width,kind=kind,rankMinimum=rank_min,studentWanted=wanted,metricMinimums=metric_minima,expectedMetrics=expected_metrics,**measured)

    def mobile_geometry():
        rows = page.locator('.event-table tbody tr').evaluate_all('''rows=>rows.map(row=>{
          const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};};
          const cells=[...row.querySelectorAll('td[data-label]')];
          return {row:rect(row),cells:cells.map(cell=>({cell:rect(cell),label:rect(cell.querySelector('.event-metric-label')),value:rect(cell.querySelector('.event-metric-value'))}))};
        })''')
        for row in rows:
            assert len(row['cells']) == 3
            for field in ['y', 'height']:
                values = [cell['cell'][field] for cell in row['cells']]
                assert max(values)-min(values) <= .5, 'Unequal mobile metric card geometry'
            for part in ['label','value']:
                tops = [cell[part]['y'] for cell in row['cells']]
                assert max(tops)-min(tops) <= .5, f'Mobile {part} tops are not aligned'
            label_heights = [cell['label']['height'] for cell in row['cells']]
            assert max(label_heights)-min(label_heights) <= .5, 'Unequal flexible mobile label areas'
            for cell in row['cells']:
                assert cell['label']['bottom'] <= cell['value']['y'] + .5, 'Metric label overlaps its value'
                assert cell['value']['bottom'] <= cell['cell']['bottom'] + .5, 'Metric value clipped'
                assert cell['cell']['x'] >= row['row']['x'] and cell['cell']['right'] <= row['row']['right'] + .5
        assert page.locator('.event-table-frame').evaluate('e=>e.scrollWidth<=e.clientWidth'), 'Event card horizontal overflow'
        return rows

    def header_pixels():
        frame = page.locator('.event-table-frame')
        bounds = frame.bounding_box()
        header = page.locator('.event-table thead').bounding_box()
        image = Image.open(io.BytesIO(frame.screenshot())).convert('RGB')
        y = round(header['y']-bounds['y']+header['height']/2)
        return [image.getpixel((x,y)) for x in [1,2,3,4]]

    # Ordinary identities are separate from the legacy extreme non-winner group.
    # Resize this exact mounted table through every breakpoint, rather than reload.
    regular = copy.deepcopy(value)
    regular['entries'][4].pop('group')
    compact = copy.deepcopy(regular)
    for index, row in enumerate(compact['entries']):
        row.update(eName=f'Test A{index+1}',cName='測試甲')
        if row.get('group'):
            row['group'] = 'G1'
    for kind, ordinary, equal in [('ordinary-short',compact,True),('ordinary-regular-long',regular,False)]:
        page.set_viewport_size({'width':1366,'height':900})
        load_fixture(menu_snapshot(event=ordinary))
        event_banner(page,ordinary['title'])
        table_handle = page.locator('.event-table').element_handle()
        for width in [1366,1280,1024,768,390,320,1024,1280,1366]:
            page.set_viewport_size({'width':width,'height':900})
            page.evaluate('async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));}')
            assert table_handle.evaluate('e=>e===document.querySelector(".event-table")&&e.isConnected'), 'Resize test remounted the table instead of exercising observer cleanup/reapplication'
            event_banner(page,ordinary['title'])
            metric_labels(page)
            ranking_timestamp(page,ordinary['updatedAt'])
            contained_identity()
            if width >= 1024:
                item = desktop_geometry(width,kind=kind+'-same-page',require_equal=equal)
                before = item['properties']
                page.wait_for_timeout(150)
                after = desktop_geometry(width,kind=kind+'-font-stable',require_equal=equal)
                assert before == after['properties'], 'Font-loaded measured columns are unstable'
                geometry.append(item)
            else:
                page.wait_for_function('''()=>{const table=document.querySelector('.event-table');return !table.dataset.eventColumnLayout&&['rank','student','days','first','all'].every(name=>!table.style.getPropertyValue('--event-'+name+'-width'));}''')
                assert page.locator('.event-student').first.evaluate('e=>getComputedStyle(e).flexWrap') == 'wrap', 'Desktop nowrap leaked below 1024px'
                if width < 640:
                    geometry.append(dict(width=width,kind=kind+'-same-page-mobile',rows=mobile_geometry()))
                    page.locator('html').evaluate('e=>e.style.fontSize="24px"')
                    mobile_geometry()
                    contained_identity()
                    page.locator('html').evaluate('e=>e.style.fontSize=""')
                else:
                    tablet = page.locator('.event-table').evaluate('e=>({layout:getComputedStyle(e).tableLayout,width:e.getBoundingClientRect().width,student:e.querySelector("th:nth-child(2)").getBoundingClientRect().width})')
                    assert tablet['layout'] == 'fixed' and abs(tablet['student']-tablet['width']*.39) <= 1, '768px tablet column layout changed'
            overflow(page)
        # Exercise a genuine local font load, with external requests still blocked.
        before_font = page.locator('.event-table').get_attribute('style')
        before_font_columns = after['properties']
        loaded = page.evaluate('''async()=>{
          const font=new FontFace('SyntheticEventFont','local("DejaVu Sans")');
          document.fonts.add(font);
          document.querySelector('.event-table').style.fontFamily='SyntheticEventFont, sans-serif';
          await document.fonts.load('14px SyntheticEventFont');
          await document.fonts.ready;
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          return font.status;
        }''')
        assert loaded == 'loaded', 'Synthetic local font did not load'
        font_geometry = desktop_geometry(1366,kind=kind+'-local-font-loaded',require_equal=equal)
        assert font_geometry['properties'] != before_font_columns, 'Column measurements did not respond to the local font load'
        assert page.locator('.event-table').get_attribute('style') != before_font, 'Synthetic font was not applied'
        page.wait_for_timeout(150)
        assert font_geometry['properties'] == desktop_geometry(1366,kind=kind+'-local-font-stable',require_equal=equal)['properties'], 'Local font-loaded layout did not stabilise'
        geometry.append(font_geometry)
        print(f'PASS {kind}: same mounted table 1366/1280/1024 -> 768/390/320 -> 1024/1280/1366, fixed measured fit/cap and water-filled stats, full headers/numbers, inline badges, desktop cleanup/reapply, local font loading/stability, mobile 150% and no overflow',flush=True)

    for width in [1366,1280,1024,768,390,320]:
        page.set_viewport_size({'width':width,'height':900})
        load_fixture(menu_snapshot(event=value))
        event_banner(page,value['title'])
        assert page.locator('.event-table tbody tr').count() == 10
        assert page.locator('.event-winning-label').count() == 4
        assert page.locator('.event-group').count() == 2, 'Missing or blank groups invented'
        assert page.locator('.event-class').first.text_content() == '2A · Group: 2A-G1'
        assert page.locator('.event-class').nth(1).inner_text() == '3A'
        metric_labels(page)
        ranking_timestamp(page,value['updatedAt'])
        contained_identity()
        overflow(page)
        compact_menu(page,width,[1,2,3,4,5,6],enabled=True,event_active=True)
        gaps = equal_detail_text_gaps(page)
        assert abs(gaps[0]-gaps[1]) <= .25, 'Existing Event detail gaps regressed'
        if width >= 640:
            assert all(pixel == (188,74,24) for pixel in header_pixels()), 'Orange header has an unfilled left seam'
            assert page.locator('.event-table tbody td').first.evaluate('e=>getComputedStyle(e).borderLeftWidth') == '0px'
            assert not page.locator('.event-metric-label').first.is_visible(), 'Duplicate labels visible on desktop'
            if width >= 1024:
                geometry.append(desktop_geometry(width,kind='extreme-nonwinner-group'))
                page.locator('.event-results').screenshot(path=str(OUT/f'event-standings-desktop-{width}.png'))
            else:
                tablet = page.locator('.event-table').evaluate('e=>({layout:getComputedStyle(e).tableLayout,width:e.getBoundingClientRect().width,student:e.querySelector("th:nth-child(2)").getBoundingClientRect().width,wrap:getComputedStyle(e.querySelector(".event-student")).flexWrap})')
                assert tablet['layout'] == 'fixed' and tablet['wrap'] == 'wrap', '768px fixed/wrapping layout changed'
                assert abs(tablet['student']-tablet['width']*.39) <= 1, '768px Student column changed'
                geometry.append(dict(viewport=width,kind='tablet-unchanged',**tablet))
            if width == 1366:
                legacy = page.add_style_tag(content='.event-table thead {background:transparent!important}.event-table .event-winning td:first-child {border-left:3px solid #d97706!important;box-shadow:none!important}')
                assert any(pixel != (188,74,24) for pixel in header_pixels()), 'Legacy header seam was not reproduced'
                legacy.evaluate('e=>e.remove()')
                assert all(pixel == (188,74,24) for pixel in header_pixels())
                header = page.locator('.event-table thead').bounding_box()
                frame = page.locator('.event-table-frame').bounding_box()
                page.screenshot(path=str(OUT/'event-standings-header-1366.png'),clip={'x':frame['x'],'y':frame['y'],'width':frame['width'],'height':header['height']+2})
        else:
            rows = mobile_geometry()
            geometry.append(dict(width=width,textScale=1,rows=rows))
            page.evaluate('window.scrollTo({top:0,behavior:"instant"})')
            page.screenshot(path=str(OUT/f'event-standings-mobile-{width}.png'),full_page=True)
            page.locator('html').evaluate('e=>e.style.fontSize="24px"')
            geometry.append(dict(width=width,textScale=1.5,rows=mobile_geometry()))
            page.locator('html').evaluate('e=>e.style.fontSize=""')
        long_value = copy.deepcopy(value)
        long_value['entries'][0]['eName'] = 'SyntheticUnbrokenStudentName' * 8
        long_value['entries'][0]['group'] = 'SyntheticUnbrokenGroup' * 8
        load_fixture(menu_snapshot(event=long_value))
        contained_identity()
        if width >= 1024:
            geometry.append(desktop_geometry(width,kind='extreme-unbroken-winning-identity'))
        ranking_timestamp(page,long_value['updatedAt'])
        assert page.locator('.event-student strong').first.inner_text() == long_value['entries'][0]['eName'], 'Long name truncated'
        assert page.locator('.event-group').first.text_content() == 'Group: ' + long_value['entries'][0]['group'], 'Long group or its accessible label truncated'
        geometry.append(dict(width=width,kind='long-unbroken-contained'))
        print(f'PASS Event standings {width}px: groups/legacy, preserved ranks, header paint or aligned metrics, details/menu',flush=True)

    page.set_viewport_size({'width':1366,'height':900})
    for count, update in [(0,value['updatedAt']),(1,value['updatedAt']),(5,value['updatedAt']),(10,value['updatedAt']),(0,None),(2,None)]:
        short = event(entries=[entry(index+1,index+1) for index in range(count)],updatedAt=update)
        load_fixture(snapshot(event=short))
        ranking_timestamp(page,update)
        assert page.locator('.event-table tbody tr').count() == count
    boundary = event(updatedAt=hkt('2026-12-24T00:07:00'))
    load_fixture(snapshot(event=boundary,generatedAt=hkt('2026-12-25T08:11:00')))
    ranking_timestamp(page,boundary['updatedAt'])
    assert '25 Dec 2026, 08:11' not in page.locator('.event-results').inner_text(), 'Snapshot time substituted for event update'
    for width in [1366,390]:
        page.set_viewport_size({'width':width,'height':900})
        many = event(winningPlaces=10,entries=[entry(index+1,index+1) for index in range(9)]+[entry(10,index) for index in range(10,14)]+[entry(14,99)])
        load_fixture(snapshot(event=many))
        assert page.locator('.event-table tbody tr').count() == 13 and page.locator('.event-winning-label').count() == 13
        assert 'Synthetic Student 99' not in page.locator('.event-results').inner_text()
        ranking_timestamp(page,many['updatedAt'])
        overflow(page)
    print('PASS omitted normal remark/caption for empty/short/ten rows, preserved HKT/null/boundary update, extra-winning-ties notice and valid conditional ARIA references',flush=True)

    for state, extra in [('upcoming',dict(startMs=hkt('2026-12-24T00:00:00'))),('closed',dict(endMs=hkt('2026-12-22T23:59:59')))]:
        other_state = event(**extra)
        load_fixture(snapshot(event=other_state))
        event_banner(page,other_state['title'],state)
        if state == 'upcoming':
            assert page.locator('.event-results, .event-table, .event-winning-label').count() == 0, 'Upcoming rankings leaked'
        else:
            ranking_timestamp(page,other_state['updatedAt'])
            assert page.locator('.event-winning-label').first.inner_text() == 'Provisional winner'
        overflow(page)
    print('PASS live removed subheading/paragraph nodes and text absent; exact title/status/kicker and upcoming/closed copy retained',flush=True)

    page.set_viewport_size({'width':1366,'height':900})
    # Keep the complete print-row counter synthetic and stable after the screen-only name fixture.
    print_value = copy.deepcopy(value)
    print_value['entries'][0]['eName'] = 'Synthetic Student 1'
    winners = {**print_value,'entries':[row for row in print_value['entries'] if row['rank']<=print_value['winningPlaces']]}
    load_fixture(snapshot(event=print_value,eventAwards=[winners]),'awards/')
    assert page.locator('.event-group').count() == 1 and page.locator('.event-winning-label').count() == 4
    assert page.get_by_role('link',name='More Details',exact=True).count() == 0
    ranking_timestamp(page,value['updatedAt'],published=True)
    print_check(page,'event-standings-published',['Synthetic Winter Word Challenge','2A-G1'],rows=4,event_update=value['updatedAt'],check_update=True,published=True)
    load_fixture(snapshot(event=print_value))
    print_check(page,'event-standings-live',['Synthetic Winter Word Challenge','2A-G1'],rows=10,one_page=False,event_update=value['updatedAt'],check_update=True)
    (OUT/'event-standings-geometry.json').write_text(json.dumps(geometry,indent=2)+'\n')
    (OUT/'event-standings-summary.txt').write_text('PASS synthetic Event standings: 1366/1280/1024px fixed measured balanced columns; Student fits exact intrinsic identities without spare width and stays <=50%; rank and full metric minima preserved, remaining stats water-filled with equal widths for ordinary short identities and longer constrained minimum held while others equal; full headers/numbers unclipped; English/Chinese/class/group and non-shrinking Provisional winner on one flex line. Ordinary short and regular-long fixtures resize the same mounted table through desktop -> 768/390/320 -> desktop with variable/marker cleanup and reapplication; real local font loading recalculates columns and font-loaded geometry stabilises; extreme nonwinner group and long/unbroken winner identities safely contained. Unchanged 768px fixed/wrapping tablet and 390/320px mobile cards at normal/150% text; recorded/blank/omitted groups, ranks/tie highlights preserved; original collapsed-border seam reproduced, corrected orange header pixels verified. Removed live subheading/paragraph absent as nodes and text, exact title/status/kicker and upcoming/closed copy preserved. Omitted normal provisional caption/remark for empty/short/ten lists, preserved HKT/null/boundary update, >10 extra-winning-ties notice, published caption and conditional ARIA references; details/menu preserved. Published four-row one portrait-A4 with groups/caption/timestamp; complete provisional ten-row portrait-A4 print. No real student records, private snapshot, credentials, Git operations, live calls or deployment.\n')
    print('PASS published caption/update and one-page portrait A4; provisional portrait A4 includes all ten synthetic rows and update',flush=True)

OUT.mkdir(exist_ok=True)
summary_path = OUT / ('event-banner-summary.txt' if BANNER_ONLY else 'event-standings-summary.txt' if STANDINGS_ONLY else 'event-details-summary.txt' if DETAILS_ONLY else 'summary.txt')
summary_path.write_text('Synthetic-only Chromium verification is running; no completed result yet.\n')
workspace = tempfile.TemporaryDirectory(prefix='smem-event-browser-', dir=OUT)
runtime_root = pathlib.Path(workspace.name)
synthetic_workspace(runtime_root)
server = subprocess.Popen(['pnpm','exec','vite','--host','127.0.0.1','--port','4178','--strictPort'], cwd=runtime_root, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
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
            if path:
                no_schedule(page)
        if BANNER_ONLY:
            def load_banner(value, path='event/'):
                global fixture
                fixture = value
                load(path)
            event_banner_checks(page, load_banner)
            assert not failures, 'Browser runtime error'
            browser.close()
            raise SystemExit(0)
        if STANDINGS_ONLY:
            def load_standings(value, path='event/'):
                global fixture
                fixture = value
                load(path)
            event_standings_checks(page, load_standings)
            assert not failures, 'Browser runtime error'
            browser.close()
            raise SystemExit(0)
        if DETAILS_ONLY:
            def load_details(value, path='event/'):
                global fixture
                fixture = value
                load(path)
            event_details_checks(page, context, load_details, runtime_root)
            assert not failures, 'Browser runtime error'
            browser.close()
            raise SystemExit(0)
        menu_geometry = []
        for width in [1366,768,390,320]:
            page.set_viewport_size({'width':width,'height':900})
            fixture = menu_snapshot(event=event())
            load('')
            menu_geometry.append(dict(width=width,view='leaderboards',**compact_menu(page,width,[1,2,3,4,5,6],enabled=True)))
            reachable_menu(page)
            circle_keyboard(page,[1,2,3,4,5,6])
            if width in [1366,320]:
                menu_screenshot(page,f'public-menu-levels-{width}.png')
            load('event/')
            compact_menu(page,width,[1,2,3,4,5,6],enabled=True,event_active=True)
            reachable_menu(page)
            assert page.locator('.event-view').count() == 1
            load('awards/')
            menu_geometry.append(dict(width=width,view='awards',**compact_menu(page,width,enabled=True,awards=True)))
            reachable_menu(page)
            if width in [1366,320]:
                menu_screenshot(page,f'public-menu-awards-{width}.png')
            for forms in [(1,2,3,4,5),(1,3,5),(6,)]:
                fixture = menu_snapshot(forms,event=event())
                load('')
                compact_menu(page,width,list(forms),enabled=True)
                assert page.get_by_role('navigation').get_by_role('button',name='S6',exact=True).count() == int(6 in forms), 'S6 visibility did not match synthetic availability'
                reachable_menu(page)
                circle_keyboard(page,list(forms))
            for extra in [{},{'event':None},{'event':None,'eventAwards':[event(entries=[])]}]:
                fixture = menu_snapshot((1,2,3,4,5),**extra)
                load('')
                compact_menu(page,width,[1,2,3,4,5])
                reachable_menu(page)
                load('event/')
                compact_menu(page,width,[1,2,3,4,5],event_active=True)
                assert page.locator('.event-menu-link').count() == 0
                assert 'No event is currently enabled' in page.locator('main').inner_text()
                load('awards/')
                compact_menu(page,width,awards=True)
                reachable_menu(page)
            fixture = menu_snapshot(event=event())
            load('')
            page.get_by_role('navigation').get_by_role('link',name='Event',exact=True).click()
            assert page.url == BASE+'event/'
            assert page.get_by_role('navigation').locator('[aria-current="page"]').inner_text() == 'Event'
            history_length = page.evaluate('history.length')
            page.get_by_role('navigation').get_by_role('link',name='Event',exact=True).click()
            assert page.evaluate('history.length') == history_length, 'Current Event added duplicate history'
            page.get_by_role('navigation').get_by_role('link',name='Awards',exact=True).click()
            assert page.url == BASE+'awards/'
            assert page.get_by_role('navigation').locator('[aria-current="page"]').inner_text() == 'Awards'
            page.get_by_role('navigation').get_by_role('link',name='Event',exact=True).click()
            assert page.url == BASE+'event/'
            page.get_by_role('navigation').get_by_role('button',name='S3',exact=True).focus()
            page.keyboard.press('Enter')
            assert page.url == BASE and page.locator('main h2').inner_text() == 'Monthly S3 Leaderboard'
            page.get_by_role('navigation').get_by_role('link',name='Awards',exact=True).click()
            page.get_by_role('navigation').get_by_role('link',name='Leaderboards',exact=True).click()
            assert page.url == BASE
            for expected in ['awards/','','event/','awards/','event/','']:
                page.go_back(wait_until='networkidle')
                assert page.url == BASE+expected, f'{width}px back routing did not return to {expected or "Leaderboards"}'
                assert page.get_by_role('navigation',name='Awards menu' if expected=='awards/' else 'Leaderboard menu').count() == 1
            overflow(page)
        (OUT/'public-menu-geometry.json').write_text(json.dumps(menu_geometry,indent=2)+'\n')
        print('PASS compact public menus at 1366/768/390/320px: 36x36 centred form circles, rounded corners, 10px pill padding, 4px row gap, <=7px separator gaps with mobile Monthly hidden, narrower than reconstructed legacy, no page overflow, independent scrolling/all controls reachable, Enter/Space/Tab and focus-visible, all/partial/S6-hidden/enabled/disabled/legacy states, Event/Awards/Leaderboards routing and back, print nav hidden',flush=True)
        date_cases = [('2026-12-18','2026-12-31','18-31 Dec 2026'),
                      ('2026-12-23','2026-12-23','23 Dec 2026'),
                      ('2026-07-01','2026-08-31','1 Jul-31 Aug 2026'),
                      ('2026-12-20','2027-01-02','20 Dec 2026-2 Jan 2027')]
        for width in [1366,320]:
            page.set_viewport_size({'width':width,'height':900})
            for index,(start,end,expected_date) in enumerate(date_cases):
                dated_event = event(startMs=hkt(start+'T00:00:00'),endMs=hkt(end+'T23:59:59'),entries=[])
                fixture = snapshot(event=dated_event)
                load()
                assert page.locator('.event-summary > p').first.inner_text() == 'Competition period: '+expected_date, 'Event competition date not compact/HKT'
                overflow(page)
                if width==1366:
                    print_check(page,f'compact-date-event-{index}',[expected_date],one_page=False)
                fixture = snapshot(eventAwards=[dated_event])
                load('awards/')
                assert page.locator('.event-summary > p').first.inner_text() == 'Competition period: '+expected_date, 'Published Event date not compact/HKT'
                overflow(page)
                if width==1366:
                    print_check(page,f'compact-date-published-{index}',[expected_date],one_page=False)
                dated_period = period('Synthetic full original period label',start,end)
                empty_list = dict(awardType='vocab',formScope='1',winners=[],status='success',message=None,generatedAt=None)
                fixture = snapshot(awards=dict(periods=[dated_period],winnersByPeriod={dated_period['periodKey']:[empty_list]}))
                load('awards/')
                criteria = page.locator('main button[aria-expanded]').first
                assert 'Competition Period:' in criteria.inner_text(), 'Regular Awards CriteriaCard label changed'
                assert criteria.locator('span.text-base').inner_text() == expected_date, 'Regular Awards CriteriaCard date not compact/HKT'
                assert page.locator('#recent-award-periods').locator('..').get_by_role('button').get_attribute('title') == 'Synthetic full original period label', 'Stored period label was shortened'
                overflow(page)
                if width==1366:
                    print_check(page,f'compact-date-regular-{index}',[expected_date],one_page=False)
        print('PASS desktop/320px compact competition dates on Event, regular Awards CriteriaCard and published Event: same-month, same-day, cross-month and cross-year HKT windows, preserved original period labels and matching portrait-A4 print text',flush=True)
        for width in [1366, 768, 390, 320]:
            page.set_viewport_size({'width':width,'height':900})
            fixture = snapshot(event=event(), generatedAt=hkt('2026-12-25T08:11:00'))
            load()
            assert page.locator('.event-view').get_attribute('data-event-state') == 'live'
            assert page.locator('.event-table tbody tr').count() == 10
            assert page.locator('.event-winning-label').count() == 4
            metric_labels(page)
            details_lines(page, ['Competition period: 20 Dec 2026-2 Jan 2027', 'Awards: $50 book coupon (3 Winners)', 'Eligibility: S1 - S6'])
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
                event_banner(page, christmas['title'], state)
                details_lines(page, ['Competition period: 18-31 Dec 2026', 'Awards: KODAK SlideTag (5 Winners)', 'Eligibility: S1 - S6'])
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
                        assert page.locator('.event-hero h3, .event-hero .event-intro').count() == 0
                        screenshot(page, f'compact-christmas-{width}.png')
                        page.locator('.event-summary').screenshot(path=str(OUT / f'compact-christmas-card-{width}.png'))
                    else:
                        assert 'Great effort. The next chapter is Awards.' in page.locator('.event-hero').inner_text()
                if width == 1366:
                    print_check(page, f'event-christmas-{state}', ['Christmas Word Challenge','18-31 Dec 2026'], rows=0 if state == 'upcoming' else 10, one_page=False, event_update=christmas['updatedAt'], check_update=state != 'upcoming')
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
        print_check(page, 'event-awards', ['Synthetic Winter Word Challenge','20-22 Dec 2026','Synthetic Student 13'],13,event_update=publication['updatedAt'],check_update=True,published=True)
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
        print_check(page,'event-archive',['Synthetic Summer Word Challenge','1 Jul-31 Aug 2026','Eligibility: S1, S3, S5','Official published winners'],3)
        archive.get_by_role('button',name='1 Jul - 31 Aug 26',exact=True).click()
        assert page.locator('.award-table tbody tr').count() == 30
        print_check(page,'regular-summer',['1 Jul-31 Aug 2026'],30)
        archive.get_by_role('button',name='Annual Awards 25-26',exact=True).click()
        assert page.locator('.award-table tbody tr').count() == 6
        print_check(page,'regular-annual',['1 Sep 2025-31 Aug 2026'],6,name_prefix='Test ')
        page.get_by_role('button',name='Nov 26',exact=True).click()
        assert page.locator('.award-table tbody tr').count() == 30
        print_check(page,'regular-monthly',['1-30 Nov 2026'],30)
        print('PASS >3 awards, recorded-year archive, full event title/date selection, keyboard/focus, regular summer/annual/monthly single A4',flush=True)
        browser.close()
        assert not banner_failures, '; '.join(banner_failures)
    (OUT/'summary.txt').write_text('Synthetic-only Chromium verification passed: desktop 1366px/tablet 768px/mobile 390px/320px, 36x36 centred monthly circles only, rounded pill controls with 10px horizontal padding, 4px row/column gap and <=7px actual separator gaps accounting for hidden mobile Monthly label, narrower menus than reconstructed legacy, all/partial/S6-hidden/enabled/disabled/legacy states, independent horizontal scrolling with every control reachable, Enter/Space/Tab selection and settled 3px focus-visible outline, Event/Awards/Leaderboards order/routes and browser back, no page overflow and print navigation hidden; desktop/320px compact same-month/same-day/cross-month/cross-year HKT competition dates across Event, regular Awards CriteriaCard and published Event with matching portrait-A4 text and preserved period selector labels. Prior checks preserved: US browser timezone, compact upcoming Christmas banner <=125px desktop/tablet and <=170px phones, no schedule/empty hero footer in any state, exact single event.updatedAt HKT/ISO timestamp above provisional tables with aria-describedby, deliberately different generatedAt/browser clocks and HKT date boundary, honest null timestamps with/without rows, published bottom timestamp unchanged across widths and portrait A4, exact three-line metadata, keyboard disclosure, eligibility, live/upcoming/closed/disabled privacy, ties, navigation/history, published redirect, <=3/>3 awards, archive/focus, no overflow and regular portrait A4. No live checks, private snapshot reads, commits or deployment.\n')
except Exception as error:
    summary_path.write_text('Synthetic-only Chromium verification failed: ' + str(error) + '\nNo live checks, private snapshot reads, commits or deployment.\n')
    raise
finally:
    import os
    import signal
    if server.poll() is None:
        os.killpg(server.pid,signal.SIGTERM)
        server.wait(timeout=15)
    workspace.cleanup()
