const masterAssets = 'assets/masters/';

function bookingMasterValue(code, key, values) {
  if (key === 'amount') return documentFieldValue(code, key, 'idr', values);
  if (key === 'booking_fee' && values[key]) return money(Number(values[key]));
  return values[key] || '';
}

function masterPaper(template, values, images) {
  const code = template[3] || template[0];
  const master = driveMasters[code];
  return `<div class="master-pages" aria-label="Drive master preview">
    ${!master.slots.length ? '<p class="muted master-format-note">Source layout shown below. Download the PDF to see your completed agreement.</p>' : ''}
    ${master.pages.map((page, index) => `<figure class="master-page" style="aspect-ratio:${page.width}/${page.height}">
      <img class="master-background" src="${masterAssets + page.image}" alt="${esc(template[2])}, master page ${index + 1}" loading="lazy" width="${Math.round(page.width)}" height="${Math.round(page.height)}">
      ${master.slots.filter(slot => slot.page === index).map(slot => {
        const position = `left:${100*slot.x/page.width}%;top:${100*slot.top/page.height}%;width:${100*slot.width/page.width}%;height:${100*slot.height/page.height}%;`;
        if (slot.image) return images[slot.key] ? `<img class="master-upload" src="${images[slot.key].url}" alt="${esc(slot.key === 'map' ? 'Property map' : '3D design')}" style="${position}">` : '';
        const text = bookingMasterValue(code,slot.key,values);
        const size = masterTextSize(text, slot.width);
        return `<span class="master-entry" style="${position}font-size:${100*size/page.width}cqw">${esc(text)}</span>`;
      }).join('')}
    </figure>`).join('')}
  </div>`;
}

function masterTextSize(text, width) {
  return Math.min(10, width / Math.max(String(text).length * 0.58, 1));
}

async function filledBookingMaster(code, values, images) {
  const response = await fetch(`${masterAssets}${code}.pdf`);
  if (!response.ok) throw new Error('Master PDF is unavailable.');
  const pdf = await PDFLib.PDFDocument.load(await response.arrayBuffer());
  const font = await pdf.embedFont(PDFLib.StandardFonts.Helvetica);
  for (const slot of driveMasters[code].slots) {
    const page = pdf.getPage(slot.page);
    if (slot.image) {
      const asset = images[slot.key];
      if (!asset) continue;
      const image = asset.url.startsWith('data:image/jpeg') ? await pdf.embedJpg(asset.url) : await pdf.embedPng(asset.url);
      const scale = Math.min(slot.width/image.width, slot.height/image.height);
      const width = image.width*scale, height = image.height*scale;
      page.drawImage(image, {x:slot.x+(slot.width-width)/2, y:page.getHeight()-slot.top-height, width, height});
      continue;
    }
    const text = bookingMasterValue(code,slot.key,values).replace(/\s+/g,' ').trim();
    if (!text) continue;
    const size = Math.min(10, slot.width / Math.max(font.widthOfTextAtSize(text, 1),1));
    if (size < 7) throw new Error(`Shorten ${slot.key.replaceAll('_',' ')} to fit the master.`);
    page.drawText(text,{x:slot.x,y:page.getHeight()-slot.top-size,size,font,color:PDFLib.rgb(0,0,0)});
  }
  return new Blob([await pdf.save()],{type:'application/pdf'});
}

function masterParagraph(xml, anchor) {
  const children = (node, name) => Array.from(node.children).filter(el => el.localName === name);
  const body = xml.getElementsByTagNameNS('*','body')[0];
  const table = anchor.match(/^table\[(\d+)\]\/row\[(\d+)\]\/cell\[(\d+)\]\/p\[(\d+)\]/);
  if (table) {
    const [, t,r,c,p] = table.map(Number);
    return children(children(children(children(body,'tbl')[t],'tr')[r],'tc')[c],'p')[p];
  }
  const paragraph = anchor.match(/^body\/p\[(\d+)\]/);
  return paragraph ? children(body,'p')[Number(paragraph[1])] : null;
}

async function filledWordMaster(code, values) {
  const response = await fetch(`${masterAssets}${code}.docx`);
  if (!response.ok) throw new Error('Word master is unavailable.');
  const zip = await JSZip.loadAsync(await response.arrayBuffer());
  const xml = new DOMParser().parseFromString(await zip.file('word/document.xml').async('string'),'application/xml');
  const replacements = new Map();
  for (const field of driveMasters[code].fields) {
    const value = values[masterFieldKey(code, field.key)];
    if (!value) continue;
    for (const anchor of field.anchors) {
      const [path, blank] = anchor.split('#blank[');
      if (blank === undefined) continue;
      if (!replacements.has(path)) replacements.set(path, new Map());
      replacements.get(path).set(parseInt(blank,10),value);
    }
  }
  for (const [path, replacementsByIndex] of replacements) {
    const paragraph = masterParagraph(xml,path);
    if (!paragraph) throw new Error('The source field mapping has changed.');
    const nodes = Array.from(paragraph.getElementsByTagNameNS('*','t'));
    const text = nodes.map(node=>node.textContent).join('');
    const markers = path.startsWith('body/') ? [...text.matchAll(/_{3,}|\[•+(?:\/•+\/\d{4})?\]/g)] : [...text.matchAll(/_{3,}/g),...text.matchAll(/(?<![\p{L}\p{N}_])_{1,2}(?![\p{L}\p{N}_])/gu)];
    const edits = [...replacementsByIndex].map(([index,value]) => {
      if (!markers[index]) throw new Error('The source blank has changed.');
      return {start:markers[index].index,end:markers[index].index+markers[index][0].length,value};
    }).sort((a,b)=>b.start-a.start);
    const ranges=[];
    let offset=0;
    for(const node of nodes){ ranges.push({node,start:offset,end:offset+node.textContent.length}); offset+=node.textContent.length; }
    for(const edit of edits){
      let inserted=false;
      for(const range of ranges){
        if(range.end<=edit.start || range.start>=edit.end) continue;
        const start=Math.max(0,edit.start-range.start), end=Math.min(range.end-range.start,edit.end-range.start);
        range.node.textContent=range.node.textContent.slice(0,start)+(inserted?'':edit.value)+range.node.textContent.slice(end);
        range.node.setAttribute('xml:space','preserve'); inserted=true;
      }
    }
  }
  zip.file('word/document.xml',new XMLSerializer().serializeToString(xml));
  if (code === '007') {
    const settingsFile = zip.file('word/settings.xml');
    if (!settingsFile) throw new Error('The master document settings are unavailable.');
    const settings = new DOMParser().parseFromString(await settingsFile.async('string'), 'application/xml');
    const wordNamespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const compatibility = settings.getElementsByTagNameNS(wordNamespace, 'compat')[0];
    if (!compatibility) throw new Error('The master compatibility settings are unavailable.');
    if (!compatibility.getElementsByTagNameNS(wordNamespace, 'doNotExpandShiftReturn').length) {
      compatibility.appendChild(settings.createElementNS(wordNamespace, 'w:doNotExpandShiftReturn'));
    }
    zip.file('word/settings.xml', new XMLSerializer().serializeToString(settings));
  }
  return zip.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}

// These forms use the field register for the selected Drive export.
const masterFieldAliases = {
  '002A': {total_eur:'foreignAmount',total_idr:'amount',execution_date:'date',buyer_one_name:'party',plot_location:'property'},
  '002B': {total_idr:'amount',execution_date:'date'},
  '002C': {total_idr:'amount',execution_date:'date'},
  '003': {total_usd:'foreignAmount',total_idr:'amount',execution_date:'date'},
  '004': {execution_date:'date'},
  '005': {execution_date:'date'},
  '006': {execution_date:'date'},
  '007': {}
};
function masterFieldKey(code, key) { return masterFieldAliases[code]?.[key] || key; }
for (const [code, master] of Object.entries(driveMasters)) {
  if (!master.fields) continue;
  const sections = new Map();
  for (const field of master.fields) {
    if (!sections.has(field.section)) sections.set(field.section, []);
    const currency = field.currency || (/eur/.test(field.key) ? 'EUR' : /usd/.test(field.key) ? 'USD' : 'IDR');
    const kind = field.kind === 'currency' ? currency.toLowerCase() === 'idr' ? 'idr' : currency.toLowerCase() : field.kind;
    sections.get(field.section).push([masterFieldKey(code,field.key),field.label,kind,field.required]);
  }
  mappedReviewSections[code] = [...sections];
}


let agreementEngine;

async function filledAgreementPdf(code, values, status) {
  if (!window.crossOriginIsolated) {
    throw new Error("Reload the builder in a browser with service workers enabled to prepare your PDF.");
  }
  const master = await filledWordMaster(code, values);
  const { OfficeEngine } = await import('./vendor/office/office-engine.js');
  agreementEngine ??= new OfficeEngine();
  status.textContent = agreementEngine.state === 'ready'
    ? "Preparing your PDF…"
    : "Loading the PDF engine. The first download is about 30 MB.";
  const file = new File([master], code + ".docx", { type: master.type });
  const { blob } = await agreementEngine.convertFile(file, 'pdf');
  if (await blob.slice(0, 5).text() !== '%PDF-') {
    throw new Error("The PDF could not be created. Try again.");
  }
  return blob;
}
