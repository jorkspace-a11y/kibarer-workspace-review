const pdfReader = () => import('./vendor/pdfjs/pdf.min.mjs').then(reader => {
  reader.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
  return reader;
});

let livePreview;

class BuilderPreview {
  constructor(form) {
    this.form = form;
    this.panel = document.getElementById('paper-preview');
    this.status = this.panel.querySelector('[data-preview-status]');
    this.surface = this.panel.querySelector('[data-preview-page]');
    this.pageNumber = 1;
    this.paintId = 0;
    this.panel.addEventListener('click', event => {
      const button = event.target.closest('[data-preview-step]');
      if (button && this.document) {
        this.pageNumber += Number(button.dataset.previewStep);
        void this.paint();
      }
      if (event.target.closest('[data-preview-retry]')) void this.show(this.snapshot);
    });
    this.update();
  }

  update() {
    const values = builderValues(this.form);
    const images = { ...builderImages(this.form) };
    const signature = JSON.stringify(values);
    const previous = this.snapshot;
    const keys = Object.keys(images);
    if (previous?.signature === signature && keys.length === Object.keys(previous.images).length &&
        keys.every(key => images[key] === previous.images[key])) return;
    this.snapshot = { signature, values, images };
    this.panel.setAttribute('aria-busy', 'true');
    this.status.textContent = 'Updating preview…';
    this.panel.querySelector('[data-preview-retry]').hidden = true;
    const link = this.form.querySelector('#builder-file');
    if (!link.hidden) {
      URL.revokeObjectURL(link.href);
      link.removeAttribute('href');
      link.hidden = true;
    }
    clearTimeout(this.timer);
    const snapshot = this.snapshot;
    this.timer = setTimeout(() => this.show(snapshot), previous ? 450 : 0);
  }

  current(snapshot) {
    return this.form.isConnected && this.snapshot === snapshot;
  }

  async pdf(snapshot) {
    if (snapshot.blob) return snapshot.blob;
    // Let the active conversion finish, then skip superseded keystrokes.
    if (this.converting) await this.converting.catch(() => {});
    if (!this.current(snapshot)) throw new Error('The form changed. Download the updated PDF.');
    if (snapshot.blob) return snapshot.blob;
    if (this.converting) return this.pdf(snapshot);
    this.converting = this.build(snapshot).then(blob => (snapshot.blob = blob));
    try { return await this.converting; }
    finally { this.converting = null; }
  }

  async build({ values, images }) {
    const code = this.form.dataset.source;
    if (!Object.values(values).some(Boolean) && !Object.keys(images).length) {
      const response = await fetch(masterAssets + code + '.pdf');
      if (!response.ok) throw new Error('Could not load the master PDF.');
      return response.blob();
    }
    return driveMasters[code].fields ? filledAgreementPdf(code, values, this.status)
      : filledBookingMaster(code, values, images);
  }

  async show(snapshot) {
    if (!this.current(snapshot)) return;
    let loading;
    try {
      const [reader, blob] = await Promise.all([pdfReader(), this.pdf(snapshot)]);
      if (!this.current(snapshot)) return;
      loading = reader.getDocument({ data: await blob.arrayBuffer(), isEvalSupported: false });
      const pdf = await loading.promise;
      if (!this.current(snapshot)) { await loading.destroy(); return; }
      const old = this.document;
      this.document = pdf;
      this.displayed = snapshot;
      this.pageNumber = Math.min(this.pageNumber, pdf.numPages);
      await this.paint();
      if (old) await old.destroy();
    } catch (error) {
      if (this.current(snapshot)) this.failed(error);
    }
  }

  failed(error) {
    this.panel.setAttribute('aria-busy', 'false');
    this.status.textContent = 'Preview unavailable. ' + error.message;
    this.panel.querySelector('[data-preview-retry]').hidden = false;
  }

  async paint() {
    const id = ++this.paintId;
    const pdf = this.document;
    const number = this.pageNumber = Math.max(1, Math.min(this.pageNumber, pdf.numPages));
    try {
      const page = await pdf.getPage(number);
      const canvas = document.createElement('canvas');
      const viewport = page.getViewport({ scale: 1.75 });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext('2d', { alpha: false });
      await page.render({ canvasContext: context, viewport }).promise;
      const text = await page.getTextContent();
      if (id !== this.paintId || !this.current(this.displayed)) return;
      const accessibleText = document.createElement('span');
      accessibleText.className = 'sr-only';
      accessibleText.textContent = text.items.map(item => item.str).join(' ');
      canvas.setAttribute('aria-hidden','true');
      this.surface.replaceChildren(canvas, accessibleText);
      this.panel.querySelector('[data-preview-counter]').textContent = 'Page ' + number + ' of ' + pdf.numPages;
      this.panel.querySelector('[data-preview-step="-1"]').disabled = number === 1;
      this.panel.querySelector('[data-preview-step="1"]').disabled = number === pdf.numPages;
      this.panel.setAttribute('aria-busy', 'false');
      this.status.textContent = '';
      this.panel.querySelector('[data-preview-retry]').hidden = true;
    } catch (error) {
      if (id === this.paintId && this.form.isConnected) this.failed(error);
    }
  }

  close() {
    clearTimeout(this.timer);
    ++this.paintId;
    this.snapshot = null;
    if (this.document) void this.document.destroy();
    const link = this.form.querySelector('#builder-file');
    if (link?.href.startsWith('blob:')) URL.revokeObjectURL(link.href);
  }
}
