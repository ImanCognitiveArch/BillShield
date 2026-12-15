export async function extract(file, onStatus, signal) {
  if (file.size > 20 * 1024 * 1024) throw new Error('Choose a file under 20 MB.');
  const isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
  if (!isPdf && !/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Choose a PDF, PNG, JPEG, or WebP file.');
  let worker;
  let loadingTask;
  function stopWorker() { void worker?.terminate(); }
  signal.addEventListener('abort', stopWorker, {once:true});
  async function recognize(input) {
    signal.throwIfAborted();
    if (!worker) {
      const standalone = globalThis.billStandaloneAssets;
      const assetOptions = standalone ? await standalone.ocr() : {};
      if (!standalone) await import('./vendor/tesseract.min.js');
      worker = await globalThis.Tesseract.createWorker('eng', 1, {
        workerPath:'./vendor/worker.min.js',
        workerBlobURL:false,
        langPath:'./vendor',
        corePath:'./vendor/tesseract-core-lstm.wasm.js',
        ...assetOptions,
        cacheMethod:'none',
        logger: data => {
          if (data.status === 'recognizing text') onStatus('Reading text… ' + Math.round(data.progress * 100) + '%');
        }
      });
    }
    signal.throwIfAborted();
    return (await worker.recognize(input)).data.text;
  }
  try {
    if (!isPdf) {
      const image = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      try {
        const scale = Math.min(1, 2600 / Math.max(image.width, image.height));
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        return {text:await recognize(canvas), limited:false};
      } finally { image.close(); }
    }
    const standalone = globalThis.billStandaloneAssets;
    const engine = standalone ? await standalone.pdf() : await import('./vendor/pdf.mjs');
    if (!standalone) engine.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.mjs', import.meta.url).href;
    loadingTask = engine.getDocument({data:new Uint8Array(await file.arrayBuffer()), isEvalSupported:false, useWasm:false});
    const pdf = await loadingTask.promise;
    const pages = [];
    for (let i=1; i<=Math.min(10,pdf.numPages); i++) {
      signal.throwIfAborted();
      onStatus('Reading PDF page ' + i + '…');
      const page = await pdf.getPage(i);
      const contents = await page.getTextContent();
      let previousY;
      const text = contents.items.map(item => {
        if (!('str' in item)) return '';
        const y = item.transform[5], delimiter = previousY !== undefined && Math.abs(y - previousY) > 3 ? '\n' : ' ';
        previousY = y;
        return delimiter + item.str + (item.hasEOL ? '\n' : '');
      }).join('');
      if (text.trim()) {
        pages.push(text.trim());
        continue;
      }
      const base = page.getViewport({scale:1});
      const viewport = page.getViewport({scale:Math.min(2, 2600 / Math.max(base.width, base.height))});
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({canvas, viewport}).promise;
      pages.push(await recognize(canvas));
    }
    return {text:pages.join('\n\n'),limited:pdf.numPages > 10};
  } finally {
    signal.removeEventListener('abort', stopWorker);
    await worker?.terminate();
    await loadingTask?.destroy();
  }
}
