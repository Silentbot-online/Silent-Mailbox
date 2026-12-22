from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote
import json
import re
import xml.etree.ElementTree as ET

ROOT=Path(__file__).resolve().parents[1]/'public_html'
ORIGIN='https://mail.silentbot.online'
PAGES=['/','/about/','/help/','/agents/','/privacy/']

class Document(HTMLParser):
    def __init__(self):
        super().__init__(); self.refs=[]; self.ids=set(); self.h1=0; self.canonical=[]; self.descriptions=[]; self.ld=[]; self.in_ld=False; self.forms=[]; self.text=[]; self.scripts=[]; self.stylesheets=[]; self.controls=[]; self.current_form=None; self.active_select=None; self.labels=set()
    def handle_starttag(self, tag, attrs):
        a=dict(attrs)
        if 'id' in a:
            assert a['id'] not in self.ids, 'Duplicate HTML ID: '+a['id']
            self.ids.add(a['id'])
        if tag=='h1': self.h1+=1
        if tag=='form':
            assert self.current_form is None, 'Nested forms are invalid'
            self.current_form={'attrs':a,'controls':[],'outputs':[]}
            self.forms.append(self.current_form)
            self.refs.append(('form',a.get('action','')))
        if tag=='label': self.labels.add(a.get('for'))
        if tag in ('input','select','textarea','button'):
            control={'tag':tag,'attrs':a,'options':[]}
            self.controls.append(control)
            if self.current_form is not None: self.current_form['controls'].append(control)
            if tag=='select': self.active_select=control
        if tag=='option' and self.active_select is not None:
            self.active_select['options'].append(a.get('value'))
        if tag=='output' and self.current_form is not None: self.current_form['outputs'].append(a)
        if tag=='a' and 'href' in a: self.refs.append(('link',a['href']))
        if tag in ('script','img') and 'src' in a: self.refs.append(('asset',a['src']))
        if tag=='link' and a.get('rel')=='stylesheet':
            self.refs.append(('asset',a.get('href','')))
            self.stylesheets.append(a.get('href',''))
        if tag=='link' and a.get('rel')=='canonical': self.canonical.append(a.get('href'))
        if tag=='meta' and a.get('name')=='description': self.descriptions.append(a.get('content',''))
        if tag=='script':
            self.scripts.append(a)
            if a.get('type')=='application/ld+json': self.in_ld=True; self.ld.append('')
    def handle_endtag(self, tag):
        if tag=='script': self.in_ld=False
        if tag=='form': self.current_form=None
        if tag=='select': self.active_select=None
    def handle_data(self, text):
        self.text.append(text)
        if self.in_ld: self.ld[-1]+=text

def target(path):
    file=ROOT/unquote(path).lstrip('/')
    if file.is_file(): return file
    if path.rstrip('/')=='/mcp/server-card' and (ROOT/'mcp/server-card.php').is_file():
        rules=(ROOT/'.htaccess').read_text(encoding='utf-8') if (ROOT/'.htaccess').is_file() else ''
        if 'RewriteRule ^mcp/server-card/?$ mcp/server-card.php [L]' in rules: return ROOT/'mcp/server-card.php'
    if file.is_dir():
        for name in ('index.html','index.php'):
            if (file/name).is_file(): return file/name
    return None

parsed={}
for page in PAGES:
    file=target(page)
    assert file and file.suffix=='.html', 'Missing public page '+page
    doc=Document(); doc.feed(file.read_text(encoding='utf-8'))
    assert doc.h1==1, page+' needs exactly one primary heading'
    if page=='/':
        assert len(doc.forms)==1, 'Homepage needs exactly one public provider-help form'
        form=doc.forms[0]; attrs=form['attrs']
        assert attrs.get('id')=='public-connection-help'
        assert attrs.get('method','').lower()=='get', 'Public guide form must remain read-only GET navigation'
        assert attrs.get('action')=='/help/provider.php', 'Public guide action must stay on the fixed local route'
        assert attrs.get('toolname')=='show_connection_guide'
        assert attrs.get('tooldescription') and 'toolautosubmit' in attrs
        assert 'hidden' not in attrs and attrs.get('aria-hidden')!='true', 'Provider guide must be visible'
        assert len(form['controls'])==len(doc.controls)==2, 'No additional inputs may be submitted'
        assert [item['tag'] for item in form['controls']]==['select','button'], 'Only a provider selector and submit button are allowed'
        select,button=form['controls']; field=select['attrs']; submit=button['attrs']
        assert field.get('id')=='public-provider' and field.get('name')=='provider'
        assert 'required' in field and field['id'] in doc.labels, 'Provider selection needs an accessible label and required value'
        assert select['options']==['overview','gmail','microsoft','yahoo','imap'], 'Provider choices must stay finite and ordered with overview default'
        assert submit.get('type')=='submit' and 'name' not in submit
        assert 'formaction' not in submit and 'formmethod' not in submit, 'Submit control must not override the fixed GET action'
        for control in (attrs,field,submit):
            assert 'hidden' not in control and 'disabled' not in control
            assert not any(name.startswith('on') for name in control), 'The normal form must not depend on inline JavaScript'
        assert len(form['outputs'])==1
        output=form['outputs'][0]
        assert output.get('id')=='public-connection-result' and output.get('role')=='status'
        assert output.get('aria-live')=='polite' and output.get('for')=='public-provider'
    elif page=='/agents/':
        assert not doc.forms, 'Agent demo must not submit user information'
        assert [(item['tag'],item['attrs'].get('id')) for item in doc.controls]==[('button','demo-site'),('button','demo-pages'),('select','demo-provider'),('button','demo-guide')]
        assert doc.controls[2]['options']==['overview','gmail','microsoft','yahoo','imap']
        assert 'demo-provider' in doc.labels
        for item in doc.controls:
            attrs=item['attrs']
            assert 'name' not in attrs and not any(k.startswith('on') for k in attrs)
            if item['tag']=='button': assert attrs.get('type')=='button' and 'disabled' in attrs
    else:
        assert not doc.forms and not doc.controls, page+' must not contain credential, mail, or additional submission forms'
    assert doc.canonical==[ORIGIN+page], page+' has incorrect canonical'
    assert len(doc.descriptions)==1 and doc.descriptions[0], page+' needs one description'
    assert 'The mail application is not publicly available' in ''.join(doc.text), page+' misses availability status'
    assert any(s.get('src')=='/assets/agent-tools.js?v=20261213-2' and 'defer' in s for s in doc.scripts), page+' misses versioned deferred tool hook'
    expected_styles=['/assets/site.css?v=20261213-2']
    if page=='/agents/':
        expected_styles.append('/assets/agent-demo.css?v=20261222-1')
        assert any(x.get('src')=='/assets/agent-demo.js?v=20261222-1' and 'defer' in x for x in doc.scripts)
    assert doc.stylesheets==expected_styles, page+' must use the current stylesheet cache version'
    assert len(doc.ld)==1, page+' needs one JSON-LD graph'
    data=json.loads(doc.ld[0]); graph=data['@graph']
    assert {x['@type'] for x in graph}=={'Organization','WebSite','WebPage'}
    assert next(x for x in graph if x['@type']=='WebPage')['url']==ORIGIN+page
    assert not re.search(r'"(?:telephone|email|address|sameAs|potentialAction)"',doc.ld[0]), 'Unverified identity/action schema'
    parsed[page]=doc
assert len({d.descriptions[0] for d in parsed.values()})==len(PAGES), 'Descriptions must be page specific'

missing=[]
for page,doc in parsed.items():
    for kind,ref in doc.refs:
        url=urlsplit(ref)
        if url.scheme or url.netloc:
            assert ref.startswith(ORIGIN+'/'), 'Unexpected external dependency/link: '+ref
        path=url.path or page
        if not path.startswith('/'): path=page+path
        file=target(path)
        if file is None:
            missing.append(path); continue
        if url.fragment:
            target_doc=parsed.get(path)
            if target_doc is None:
                target_doc=Document(); target_doc.feed(file.read_text(encoding='utf-8'))
            assert unquote(url.fragment) in target_doc.ids, 'Missing fragment '+ref+' from '+page

namespace={'s':'http://www.sitemaps.org/schemas/sitemap/0.9'}
xml=ET.parse(ROOT/'sitemap.xml')
urls=[node.text for node in xml.findall('s:url/s:loc',namespace)]
assert set(urls)=={ORIGIN+p for p in PAGES}, 'Sitemap and public page inventory differ'
assert len(urls)==len(set(urls)), 'Duplicate sitemap URLs'
for entry in xml.findall('s:url',namespace):
    dates=entry.findall('s:lastmod',namespace)
    assert len(dates)==1 and dates[0].text=='2026-12-13', 'Every public page needs its verified creation/modification date'
robots=(ROOT/'robots.txt').read_text(encoding='utf-8')
assert 'Content-Signal: search=yes, ai-train=no' in robots
assert 'Sitemap: '+ORIGIN+'/sitemap.xml' in robots
for path in ['/api/','/auth/','/public/','/backend/','/database/']:
    assert 'Disallow: '+path in robots
llms=(ROOT/'llms.txt').read_text(encoding='utf-8')
for page in PAGES:
    assert ORIGIN+page in llms, 'Public page absent from llms.txt: '+page
assert 'not publicly available' in llms
for link in re.findall(r'\]\((https://[^)]+)\)',llms):
    assert link.startswith(ORIGIN+'/'), 'Non-canonical llms link: '+link
    if target(urlsplit(link).path) is None: missing.append(urlsplit(link).path)
catalog_file=ROOT/'mcp/public-catalog.json'
if catalog_file.is_file():
    catalog=json.loads(catalog_file.read_text(encoding='utf-8'))
    assert catalog['origin']==ORIGIN, 'MCP catalog origin differs from canonical origin'
    assert {item['url'] for item in catalog['pages']}==set(urls), 'MCP catalog and sitemap differ'
    assert catalog['siteInfo']['mailboxAccess'] is False, 'Public catalog must not advertise mailbox access'
    for guide in catalog['connectionGuides'].values():
        ref=urlsplit(guide['url'])
        assert ref.scheme+'://'+ref.netloc==ORIGIN, 'Off-site connection guide'
        assert ref.path in parsed and ref.fragment in parsed[ref.path].ids, 'Connection guide points to missing help section'
    agent_text=''.join(parsed['/agents/'].text)
    for tool in catalog['tools']:
        assert tool['name'] in agent_text, 'Public tool absent from agent documentation'
if missing:
    print('Public content checks passed; waiting for other-agent endpoint/assets:')
    print('\n'.join('  '+path for path in sorted(set(missing))))
    raise SystemExit(2)
print('PASS: five public pages; factual metadata; all links/assets/anchors resolve; one visible finite GET provider-help form; no credential/mail forms; versioned assets; verified sitemap dates; catalog/llms/robots consistent.')
