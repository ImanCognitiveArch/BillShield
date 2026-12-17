const cms = 'https://www.medicaid.gov/medicaid/prescription-drugs/pharmacy-pricing';
const questions = [
  'Is there a generic for this drug?',
  'Could a different strength or a 90-day supply cost less, if my prescriber agrees?',
  'Do you offer a cash price lower than my copay?',
  'Is there a manufacturer coupon or patient assistance program?',
  'Can you check if a different pharmacy in your chain charges less?'
];
const formats = {EA:'each',GM:'gram',ML:'mL'};
const dollars = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const unitDollars = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:5});
const normalize = value => value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g,'');
function withinTwoEdits(left,right) {
  if (Math.abs(left.length - right.length) > 2) return false;
  let previous = Array.from({length:right.length+1},(_,index) => index);
  for (let i=0; i<left.length; i++) {
    const current = [i+1];
    for (let j=0; j<right.length; j++) {
      current.push(Math.min(current[j]+1,previous[j+1]+1,previous[j]+Number(left[i] !== right[j])));
    }
    previous = current;
  }
  return previous[right.length] <= (left.length < 8 ? 1 : 2);
}
function matches(query, name) {
  return name.includes(query) || (query.length >= 5 && withinTwoEdits(query,name));
}
function node(tag,text) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  return element;
}
function official(title,url) {
  const link = node('a',title);
  link.href = url;
  return link;
}
async function data(name) {
  if (globalThis.billStandaloneAssets?.data) return globalThis.billStandaloneAssets.data[name];
  const response = await fetch(new URL('./data/' + name + '.json',import.meta.url));
  if (!response.ok) throw new Error('Source snapshot unavailable');
  return response.json();
}
export function comparePrice(rate,quantity,paid) {
  const referenceCents = Math.round(Math.round(rate*100000)*quantity/1000);
  const paidCents = paid === '' ? null : Math.round(Number(paid)*100);
  const difference = paidCents === null ? null : paidCents-referenceCents;
  return {referenceCents,paidCents,difference,percent:difference === null || !referenceCents ? null : difference/referenceCents*100};
}
export function connectDrugPrices(onResult = () => {}) {
  const $ = id => document.getElementById(id);
  const form = $('drug-form'), search = $('drug-search'), choices = $('drug-match'), strength = $('drug-strength');
  const metadata = $('nadac-updated'), notice = $('drug-notice'), result = $('drug-result'), qty = $('drug-quantity');
  let catalog, groups = [];
  function refreshStrength() {
    const variants = groups[Number(choices.value)] || [];
    strength.replaceChildren(...variants.map((row,index) => {
      const formLabel = row.description.replace(/^.*?\b(?:MG|MCG)\s+/,'').toLowerCase();
      const ndc = row.ndcs.length ? ' · ' + row.ndcs.length + ' NDC(s), e.g. ' + row.ndcs[0] : '';
      return new Option(row.strength + ' · ' + formLabel + ndc,index);
    }));
    strength.disabled = !variants.length;
    qty.step = variants[0]?.unit === 'EA' ? '1' : '0.001';
    qty.min = qty.step;
    $('quantity-unit').textContent = variants[0] ? ' (' + formats[variants[0].unit] + ')' : '';
    result.hidden = true;
    result.replaceChildren();
  }
  function refreshMatches() {
    if (!catalog) return;
    const term = normalize(search.value);
    const selected = new Map();
    for (const entry of catalog) {
      if (!term || ![entry.generic,...entry.aliases].some(name => matches(term,normalize(name)))) continue;
      if (!selected.has(entry.generic)) selected.set(entry.generic,[]);
      selected.get(entry.generic).push(entry);
    }
    groups = [...selected.values()];
    choices.replaceChildren(...groups.map(([entry],index) => new Option(entry.generic,index)));
    choices.disabled = !groups.length;
    notice.textContent = term && !groups.length ? 'Not in local table — check CMS NADAC.' : '';
    refreshStrength();
  }
  search.addEventListener('input',refreshMatches);
  choices.addEventListener('change',refreshStrength);
  strength.addEventListener('change',() => {
    const row = groups[Number(choices.value)]?.[Number(strength.value)];
    if (!row) return;
    qty.step = row.unit === 'EA' ? '1' : '0.001';
    qty.min = qty.step;
    $('quantity-unit').textContent = ' (' + formats[row.unit] + ')';
    result.hidden = true;
    result.replaceChildren();
  });
  form.addEventListener('reset',() => queueMicrotask(refreshMatches));
  form.addEventListener('submit',event => {
    event.preventDefault();
    const row = groups[Number(choices.value)]?.[Number(strength.value)];
    if (!row) {
      notice.textContent = search.value.trim() ? 'Not in local table — check CMS NADAC.' : 'Enter a drug name to begin.';
      return;
    }
    const comparison = comparePrice(row.nadac_per_unit,Number(qty.value),$('drug-paid').value);
    const name = row.generic + ' · ' + row.strength;
    const rate = unitDollars.format(row.nadac_per_unit) + ' per ' + formats[row.unit];
    result.replaceChildren(node('h3',name),node('p','Brand name you may recognize: ' + row.brand +
      '. Displayed rate is for the generic formulation: ' + row.description + '.'),
      node('p','CMS NADAC: ' + rate + ' · Effective ' + row.nadac_date),
      node('p','Estimated acquisition cost for ' + qty.value + ' ' + formats[row.unit] + ': ' + dollars.format(comparison.referenceCents/100)));
    if (row.ndcs.length) result.append(node('p','Check that the 11-digit NDC on your package matches an NDC for this rate: ' + row.ndcs.join(', ') + '.'));
    if (comparison.paidCents !== null) {
      const difference = comparison.difference;
      result.append(node('p','Your price: ' + dollars.format(comparison.paidCents/100) +
        (difference === 0 ? ' · Equal to the reference.' :
          ' · You paid ' + dollars.format(Math.abs(difference)/100) + (difference > 0 ? ' more' : ' less') +
          ' than the reference acquisition cost' + (comparison.percent === null ? '.' : ' (' + Math.abs(comparison.percent).toFixed(1) + '%).'))));
    }
    result.append(node('p','NADAC is a national survey-based estimate of pharmacy acquisition cost. The reference excludes dispensing fees, insurance terms and pharmacy markup. Your price can vary by pharmacy, insurance, coupons and location.'));
    result.hidden = false;
    onResult();
  });
  const list = $('pharmacist-questions');
  questions.forEach(question => list.append(node('li',question)));
  $('copy-pharmacist').onclick = async () => {
    try { await navigator.clipboard.writeText(questions.join('\n')); $('copy-pharmacist-status').textContent = 'Copied.'; }
    catch { $('copy-pharmacist-status').textContent = 'Select and copy the questions above.'; }
  };
  $('drug-cms').append(official('Browse CMS NADAC',cms));
  void data('nadac').then(document => {
    if (!document?.updated || !Array.isArray(document.drugs)) throw new Error('Invalid snapshot');
    catalog = document.drugs;
    metadata.textContent = 'Last updated: ' + document.updated + ' • Source: CMS NADAC • Next auto-check: weekly';
    refreshMatches();
  }).catch(() => { metadata.textContent = 'Price snapshot unavailable. Check CMS NADAC directly.'; });
  void data('alerts').then(document => {
    if (!document?.items?.length) return;
    $('alerts-updated').textContent = 'Alerts updated: ' + document.updated + ' (newest item shown)';
    const container = $('official-alerts');
    container.replaceChildren();
    for (const entry of document.items.slice(0,10)) {
      const card = node('li');
      card.append(official(entry.title,entry.link),node('p',entry.source + ' · ' + entry.date));
      container.append(card);
    }
  }).catch(() => {});
}
