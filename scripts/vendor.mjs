import {copyFileSync, mkdirSync} from 'node:fs';
const vendor = new URL('../docs/vendor/', import.meta.url);
mkdirSync(vendor, {recursive:true});
const files = {
  'pdfjs-dist/legacy/build':['pdf.mjs','pdf.worker.mjs'],
  'tesseract.js/dist':['tesseract.min.js','worker.min.js','worker.min.js.LICENSE.txt','tesseract.min.js.LICENSE.txt'],
  'tesseract.js-core':['tesseract-core-lstm.wasm.js','tesseract-core-lstm.wasm'],
  '@tesseract.js-data/eng/4.0.0_best_int':['eng.traineddata.gz']
};
for (const [dir,names] of Object.entries(files)) {
  for (const name of names) copyFileSync(new URL('../node_modules/' + dir + '/' + name, import.meta.url), new URL(name,vendor));
}
for (const name of ['pdfjs-dist','tesseract.js','tesseract.js-core']) {
  copyFileSync(new URL('../node_modules/' + name + (name === 'tesseract.js' ? '/LICENSE.md' : '/LICENSE'), import.meta.url), new URL(name + '.LICENSE',vendor));
}
copyFileSync(new URL('tesseract.js-core.LICENSE',vendor), new URL('eng.traineddata.LICENSE',vendor));
