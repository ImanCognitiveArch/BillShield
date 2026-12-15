"""Build the offline single-file edition from the same source as GitHub Pages."""
import base64
import hashlib
import json
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
docs = root / "docs"
html = (docs / "index.html").read_text()
css = (docs / "style.css").read_text()
modules = ["core.mjs", "medicare.mjs", "bill-lines.mjs", "state-programs.mjs", "extract.mjs", "drug-prices.mjs", "app.mjs"]
sources = {name: (docs / name).read_text() for name in modules}
sources["app.mjs"] = sources["app.mjs"].replace("import {connectDiscussion} from './discussion.mjs';", "").replace("connectDiscussion();", "")
names = ["pdf.mjs", "pdf.worker.mjs", "tesseract.min.js", "worker.min.js", "tesseract-core-lstm.wasm.js", "eng.traineddata.gz"]
assets = {name: base64.b64encode((docs / "vendor" / name).read_bytes()).decode() for name in names}
licenses = "\n\n".join(p.name + "\n" + p.read_text() for p in sorted((docs / "vendor").glob("*LICENSE*")))
licenses = licenses.replace("--", "—")
boot = """const sources = __SOURCES__;
const assets = __ASSETS__;
const urls = Object.create(null);
function bytes(name) {
  return Uint8Array.from(atob(assets[name]),char=>char.charCodeAt(0));
}
function js(source) { return URL.createObjectURL(new Blob([source],{type:'text/javascript'})); }
function workerAsset(name) { return urls[name] ||= js(bytes(name)); }
globalThis.billStandaloneAssets = {
  data: __DATA__,
  async pdf() {
    const handler = await import(workerAsset('pdf.worker.mjs'));
    globalThis.pdfjsWorker = handler;
    return import(workerAsset('pdf.mjs'));
  },
  async ocr() {
    await import(workerAsset('tesseract.min.js'));
    if (!urls.ocrWorker) {
      const core = workerAsset('tesseract-core-lstm.wasm.js');
      const lang = URL.createObjectURL(new Blob([bytes('eng.traineddata.gz')]));
      const prefix = "const fetchAsset=fetch.bind(self); self.fetch=(url,options)=>String(url).endsWith('/eng.traineddata.gz')?fetchAsset("+
        JSON.stringify(lang)+", options):fetchAsset(url,options); const importAsset=importScripts.bind(self); self.importScripts=(...urls)=>importAsset(...urls.map(url=>url.endsWith('/offline-core.js')?"+
        JSON.stringify(core)+":url));";
      urls.ocrWorker = URL.createObjectURL(new Blob([prefix,bytes('worker.min.js')],{type:'text/javascript'}));
    }
    return {workerPath:urls.ocrWorker,langPath:'https://offline.invalid',corePath:'https://offline.invalid/offline-core.js'};
  }
};
for (const [name,source] of Object.entries(sources)) {
  const rewritten = source.replace(/(['"])\\.\\/(core|medicare|bill-lines|state-programs|extract|drug-prices)\\.mjs\\1/g,
    (match,quote,base) => quote+urls[base+'.mjs']+quote);
  urls[name] = js(rewritten);
}
await import(urls['app.mjs']);"""
boot = boot.replace("__SOURCES__", json.dumps(sources).replace("<", "\\u003c")).replace("__ASSETS__", json.dumps(assets))
snapshots = {name: json.loads((docs / "data" / (name + ".json")).read_text()) for name in ["nadac", "alerts"]}
boot = boot.replace("__DATA__",json.dumps(snapshots).replace("<","\\u003c"))
logo = "data:image/png;base64," + base64.b64encode((docs / "logo.png").read_bytes()).decode()
html = html.replace('href="logo.png"', 'href="'+logo+'"').replace('src="logo.png"', 'src="'+logo+'"')
digest = base64.b64encode(hashlib.sha256(boot.encode()).digest()).decode()
style_digest = base64.b64encode(hashlib.sha256(css.encode()).digest()).decode()
policy = f"default-src 'none'; script-src 'sha256-{digest}' blob: 'wasm-unsafe-eval'; style-src 'sha256-{style_digest}'; connect-src blob:; img-src data: blob:; worker-src blob:; object-src 'none'; base-uri 'none'; form-action 'none'"
html = re.sub(r'(<meta http-equiv="Content-Security-Policy" content=")[^"]+', lambda m:m[1]+policy, html)
html = html.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>')
html = html.replace('<script type="module" src="app.mjs"></script>','<script type="module">'+boot+'</script>')
start = html.index('<section id="discussion"')
end = html.index('</main>',start)
html = html[:start] + '''<section class="workspace"><h2>Community and suggestions</h2><p>This offline copy has no network connection to the discussion or suggestion inbox.</p><a href="https://imancognitivearch.github.io/BillShield/#discussion">Open the live Community Lounge</a></section>\n''' + html[end:]
html = html.replace("</body>", "<!-- Third-party notices\n"+licenses+"\n-->\n</body>")
output = Path(sys.argv[1])
output.parent.mkdir(parents=True,exist_ok=True)
output.write_text(html)
