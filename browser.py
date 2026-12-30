import json,threading,os
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
os.chdir('dist')
class Handler(SimpleHTTPRequestHandler):
 def end_headers(self):
  for l in open('_headers').read().splitlines()[1:]:
   k,v=l.strip().split(': ',1)
   self.send_header(k,v)
  super().end_headers()
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
def respond(route):
 req=route.request.post_data_json
 results=['0x2105','0x123'] if len(req)==2 else ['0x'+format(n,'064x') for n in [int('833589fcd6edb6e08f4c7c32d4f71b54bda02913',16),int('9b5e262cf9bb04869ab40b19af91d2dc85761722',16),6,16,123456789012345678901,1240000000000000000]]
 route.fulfill(json=[dict(jsonrpc='2.0',id=i,result=r) for i,r in enumerate(results)])
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.getenv('CHROME'))
 for width in [320,390,768,1440]:
  page=b.new_page(viewport={'width':width,'height':860})
  errors=[]
  page.on('pageerror',lambda err:errors.append(str(err)))
  page.route('https://mainnet.base.org/**',respond)
  page.clock.install()
  page.goto('http://127.0.0.1:'+str(server.server_port))
  page.set_default_timeout(3000)
  for mode in range(2):
   page.fill('#amount','100')
   page.click('#refresh')
   page.wait_for_selector('#trade')
   assert page.inner_text('#block')=='291'
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   page.select_option('#slip','100')
   page.click('#guide')
   page.click('#close')
   page.click('#flip')
   assert not page.is_visible('#trade')
   page.click('#mode')
  page.fill('#amount','1e4')
  page.click('#refresh')
  assert 'positive' in page.inner_text('#status')
  page.fill('#amount','10')
  page.click('#refresh')
  page.wait_for_selector('#trade')
  page.clock.fast_forward(31000)
  assert not page.is_visible('#trade')
  assert not errors,errors
  print('PASS',width)
  page.close()
 b.close()
