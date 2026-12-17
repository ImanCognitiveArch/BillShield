import { states, cents, usd, review, medicalLetter, rules, deadline, depositLetter} from './core.mjs';
import {billLines} from './bill-lines.mjs';
import {statePrograms} from './state-programs.mjs';
import {connectDrugPrices} from './drug-prices.mjs';
import {connectDiscussion} from './discussion.mjs';

const $ = id => document.getElementById(id);
const themeToggle = $('theme-toggle');
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
let theme;
try { theme = localStorage.getItem('billclaritykit-theme'); } catch {}
function applyTheme() {
  const dark = theme === 'dark' || (theme !== 'light' && systemTheme.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  themeToggle.setAttribute('aria-pressed', String(dark));
}
applyTheme();
themeToggle.hidden = false;
systemTheme.addEventListener('change', applyTheme);
themeToggle.onclick = () => {
  theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('billclaritykit-theme', theme); } catch {}
  applyTheme();
};

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let celebration;
function celebrateResult() {
  if (reducedMotion.matches) return;
  celebration?.remove();
  const burst = element('div', null, 'result-confetti');
  burst.setAttribute('aria-hidden', 'true');
  for (let piece = 0; piece < 16; piece++) burst.append(element('i'));
  document.body.append(burst);
  celebration = burst;
  setTimeout(() => burst.remove(), 2200);
}
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) celebration?.remove();
});

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function link(text, href) {
  const node = element('a', text);
  node.href = href;
  return node;
}
function list(items) {
  const ul = element('ul');
  for (const text of items) ul.append(element('li', text));
  return ul;
}
function checklist(items) {
  const ul = element('ul',null,'action-checklist');
  for (const text of items) {
    const li = element('li'), label = element('label',null,'check'), box = element('input');
    box.type = 'checkbox';
    label.append(box,text);
    li.append(label);
    ul.append(li);
  }
  return ul;
}
function read(id) { return $(id).value.trim(); }
function range(low,high) { return low === high ? usd(low) : usd(low) + '–' + usd(high); }
function showLines(node,analysis) {
  if (!analysis.rows.length) return;
  const wrap = element('div',null,'table-wrap'), table = element('table',null,'line-table');
  const header = table.createTHead().insertRow();
  for (const title of ['Code','What it means','Charged','Medicare reference','Check']) {
    const cell = element('th',title);
    cell.scope = 'col';
    header.append(cell);
  }
  const body = table.createTBody();
  for (const line of analysis.rows) {
    const row = body.insertRow();
    const columns = [line.code,line.description,line.charged === null ? 'Check amount' : usd(line.charged),
      line.reference ? range(...line.reference) : 'See official lookup',line.flags.join(' · ') || '—'];
    for (const text of columns) row.insertCell().textContent = text;
  }
  wrap.append(table);
  node.append(element('h3','Itemized lines'),wrap);
  if (analysis.comparable) {
    node.append(element('p','Reference total for ' + analysis.comparable + ' comparable line(s): ' + range(analysis.low,analysis.high) +
      '. Listed charges on those lines: ' + usd(analysis.matchedCharges) + '. Difference, charge minus upper reference: ' +
      usd(analysis.matchedCharges - analysis.high) + '.'));
  }
  const p = element('p','Illustrative 2026 Medicare professional payment reference from October RVU26D, with national geographic factors and non-QP conversion. Setting, units, modifiers and plan terms may change the comparison. Labs and other uncovered codes are omitted from this total. ', 'source-note');
  p.append(link('CMS methodology and data','https://www.cms.gov/medicare/payment/fee-schedules/physician/pfs-relative-value-files/rvu26d'),'.');
  node.append(p);
}
function result(name, title) {
  const node = $(name + '-result');
  node.replaceChildren(element('h3', title));
  node.className = 'result';
  node.hidden = false;
  return node;
}
function button(text, action) {
  const node = element('button', text, 'secondary');
  node.type = 'button';
  node.onclick = action;
  return node;
}
async function copy(text, status) {
  try { await navigator.clipboard.writeText(text); status.textContent = 'Copied.'; }
  catch { status.textContent = 'Clipboard unavailable. Select and copy the text manually.'; }
}
function letter(container, text, name) {
  const field = element('textarea', null, 'letter');
  field.rows = 11;
  field.setAttribute('aria-label','Editable letter');
  field.value = text;
  const status = element('p',null,'status');
  status.setAttribute('role','status');
  const actions = element('div',null,'actions');
  actions.append(button('Copy letter', () => copy(field.value,status)), button('Download .txt', () => {
    const url = URL.createObjectURL(new Blob([field.value],{type:'text/plain;charset=utf-8'}));
    const download = link('',url);
    download.download = name + '.txt';
    download.click();
    setTimeout(() => URL.revokeObjectURL(url),1000);
  }), button('Print letter', () => {
    const printable = element('pre',field.value,'print-letter');
    container.append(printable);
    document.body.classList.add('printing');
    try { window.print(); }
    finally { printable.remove(); document.body.classList.remove('printing'); }
  }));
  container.append(element('h3','Your editable letter'),field,actions,status);
}
function activate() {
  const hash = location.hash.slice(1);
  const active = ['medical','money','deposit','drug','pipeline'].includes(hash) ? hash : 'medical';
  document.querySelectorAll('[data-panel]').forEach(panel => { panel.hidden = panel.id !== active; });
  document.querySelectorAll('[data-tool]').forEach(tab => {
    if (tab.dataset.tool === active) tab.setAttribute('aria-current','location');
    else tab.removeAttribute('aria-current');
  });
}
window.addEventListener('hashchange', activate);
activate();
window.addEventListener('hashchange', () => {
  const target = $(location.hash.slice(1));
  if (target?.matches('[data-panel]')) target.scrollIntoView();
});
let extraction;
let extractionTimer;
function resetExtraction() {
  extraction?.abort();
  clearTimeout(extractionTimer);
  extraction = undefined;
  $('file-status').textContent = '';
}
$('medical-form').onsubmit = event => {
  event.preventDefault();
  const balance = cents($('balance').value), responsibility = cents($('responsibility').value);
  const text = $('bill').value.trim();
  if (!text && (balance === null || responsibility === null)) {
    result('medical','Add bill text or enter both amounts.');
    return;
  }
  const findings = review(text,balance,responsibility,$('established').checked);
  const analysis = billLines(text);
  if (analysis.repeated && !findings.questions.some(question => question.includes('duplicate entry'))) findings.questions.push('This code appears more than once. Was it performed or billed more than once?');
  if (analysis.facility) findings.questions.push('What does the facility fee cover, and why is it separate?');
  if (analysis.rows.some(row => row.flags.some(flag => flag.startsWith('Above twice')))) findings.questions.push('Could you explain how the highlighted line amounts were priced?');
  if (!analysis.rows.length) findings.questions.push('Could you send a fully itemized bill, including procedure codes and units?');
  const node = result('medical','What to check');
  if (findings.difference !== null) {
    const difference = findings.difference;
    node.append(element('p', difference === 0 ? 'The entered totals match.' : 'Provider balance is ' + usd(Math.abs(difference)) + (difference > 0 ? ' above' : ' below') + ' the EOB amount entered.'));
  }
  showLines(node,analysis);
  for (const [id,label] of [['billed','Total billed'],['insurance','Insurance paid']]) {
    const value = cents(read(id));
    if (value !== null) node.append(element('p',label + ': ' + usd(value)));
  }
  if (findings.codes.length && !analysis.rows.length) {
    node.append(element('h3','Possible procedure codes'),list(findings.codes.map(([code, description]) => code + ' · ' + description)));
    node.append(element('p','For Medicare benchmarks, look up the code, service year, locality and setting. Medicare rates can differ from your plan’s allowed amount or the balance due.'));
  }
  node.append(findings.questions.length ? list(findings.questions) : element('p','These checks found no specific mismatch. You can still request an itemized statement.'));
  node.append(element('p','Use these prompts to ask for clarification. Repeated lines and separate charges may be valid.'));
  const requests = [...findings.questions,'Could you tell me whether I qualify for financial assistance and whether you can pause collections while we review this?'];
  node.append(element('h3','Questions to ask'),checklist(requests),button('Copy billing questions',() => copy(requests.join('\n'),$('questions-status'))));
  const status = element('p',null,'status');
  status.id = 'questions-status';
  status.setAttribute('role','status');
  node.append(status);
  let draft = medicalLetter(requests);
  const details = {'Dear Billing Office,':read('provider') ? 'Dear ' + read('provider') + ',' : '',
    '[account number]':read('account'),'[service date]':read('service'),'[Your name]':read('bill-name')};
  for (const [placeholder,value] of Object.entries(details)) if (value) draft = draft.replace(placeholder,() => value);
  const billed = cents(read('billed'));
  if (billed !== null) draft += '\n\nTotal billed on my statement: ' + usd(billed) + '.';
  letter(node,draft,'billclaritykit-billing-review');
  celebrateResult();
};
$('demo').onclick = () => {
  if (location.hash !== '#medical') location.hash = 'medical';
  activate();
  $('medical-form').reset();
  $('bill').value = '99213 Office visit $350\n80053 Metabolic panel $180\n99213 Office visit $350';
  $('balance').value = '180.00';
  $('responsibility').value = '120.00';
  $('established').checked = true;
  $('medical-form').requestSubmit();
  $('workspace').scrollIntoView();
};
$('file').onchange = async () => {
  resetExtraction();
  const file = $('file').files[0];
  if (!file) return;
  const attempt = new AbortController();
  extraction = attempt;
  extractionTimer = setTimeout(() => {
    attempt.abort();
    if (extraction === attempt) $('file-status').textContent = 'Reading took too long. Try a smaller file or paste the text.';
  },120000);
  $('file-status').textContent = 'Preparing local file reader…';
  try {
    const {extract} = await import('./extract.mjs');
    const {text,limited} = await extract(file, message => {
      if (extraction === attempt && !attempt.signal.aborted) $('file-status').textContent = message;
    },attempt.signal);
    if (extraction !== attempt || attempt.signal.aborted) return;
    if (!text.trim()) throw new Error('No readable text was found.');
    $('bill').value = text.slice(0,80000);
    $('medical-result').hidden = true;
    $('file-status').textContent = 'Text extracted. Check it against your file.' + (limited ? ' First 10 pages only.' : '') + (text.length > 80000 ? ' Text was shortened.' : '');
  } catch (error) {
    if (extraction === attempt && !attempt.signal.aborted) $('file-status').textContent = 'Could not extract text. ' + (error.name === 'PasswordException' ? 'Unlock the PDF first or paste the text.' : 'Try a clearer file or paste the text.');
  } finally {
    if (extraction === attempt) clearTimeout(extractionTimer);
  }
};
$('deposit-state').append(new Option('Select a state',''));
for (const state of states) {
  $('deposit-state').append(new Option(state,state));
  const label = element('label',null,'check');
  const checkbox = element('input');
  checkbox.type = 'checkbox';
  checkbox.value = state;
  label.append(checkbox,state);
  $('states').append(label);
}
$('money-form').onsubmit = event => {
  event.preventDefault();
  const selected = [...$('states').querySelectorAll(':checked')].map(input => input.value);
  const node = result('money', selected.length ? 'Your search plan' : 'Choose at least one state.');
  if (!selected.length) return;
  const directory = 'https://unclaimed.org/search/', national = 'https://www.missingmoney.com/';
  for (const state of selected) {
    const card = element('article',null,'tool-card');
    card.append(element('h4',state),link(state + ' official program',statePrograms[state]),' · ',
      link('NAUPA directory',directory),' · ',link('MissingMoney.com',national));
    node.append(card);
  }
  if (read('other-names')) node.append(element('p','Also search these names: ' + read('other-names')));
  if (read('old-cities')) node.append(element('p','Use these past cities to verify a match: ' + read('old-cities')));
  node.append(checklist([
    'Search every state using current and previous names. Check old addresses and family listings.',
    'Look for old bank accounts, uncashed paychecks, security or utility deposits, and insurance refunds.',
    'Use official programs to search and claim for free. Ignore unsolicited calls or texts asking for fees.'
  ]),element('h4','Federal searches'));
  const federal = element('p');
  federal.append(link('USA.gov federal unclaimed money directory','https://www.usa.gov/unclaimed-money'),
    ' · ',link('IRS refund status','https://www.irs.gov/wheres-my-refund'),
    ' · ',link('FHA mortgage insurance refunds','https://entp.hud.gov/dsrs/refunds/'));
  node.append(federal);
  celebrateResult();
};
for (const [id,checked] of [['all-states',true],['none-states',false]]) {
  $(id).onclick = () => $('states').querySelectorAll('input').forEach(input => { input.checked = checked; });
}
$('deposit-form').onsubmit = event => {
  event.preventDefault();
  const state = $('deposit-state').value, date = $('vacated').value, rule = rules[state];
  const node = result('deposit','Your deposit follow-up');
  const target = rule ? deadline(date,rule.days) : null;
  if (target) {
    node.append(element('p','Estimated ' + rule.days + '-day date: ' + target + '. ' + rule.note),
      element('p','Move-out: ' + date + ' · Suggested follow-up: ' + deadline(target,1)));
    if (rule.source) node.append(link('Official timing rule',rule.source));
  } else {
    const p = element('p','Deadline not in the local table. Verify timing with ');
    p.append(link('your state’s tenant resources','https://www.usa.gov/tenant-rights'),'.');
    node.append(p);
  }
  node.append(checklist(['Keep the lease and deposit receipt.','Save dated move-in and move-out photos of each room.','Keep proof of key return and send your forwarding address in writing.','Save all replies, deduction lists, receipts and photos.']),
    element('p','Ask for an itemized list if your landlord keeps part of the deposit. Ordinary wear is different from damage. Keep communications in writing.'));
  let draft = depositLetter(state,date,cents(read('paid')));
  for (const [placeholder,value] of Object.entries({'[landlord or property manager]':read('landlord'),'[address]':read('forwarding'),'[Your name]':read('tenant-name')})) {
    if (value) draft = draft.replace(placeholder,() => value);
  }
  if ($('forwarding-written').checked) draft = draft.replace('My forwarding address is','I previously provided my forwarding address in writing. My forwarding address is');
  const followUp = (target ? 'My estimated deadline is ' + target + '. Please confirm the applicable timing. ' : '') +
    'If collection activity is pending, please pause it while we review this matter.';
  draft = draft.replace('Thank you,',followUp + '\n\nThank you,');
  letter(node,draft,'billclaritykit-deposit-request');
  celebrateResult();
};
for (const name of ['medical','money','deposit']) {
  $(name + '-form').addEventListener('reset', () => {
    const output = $(name + '-result');
    output.hidden = true;
    output.replaceChildren();
    if (name === 'medical') resetExtraction();
  });
}
$('share').onclick = () => copy(new URL('./',location.href).href,$('share-status'));
connectDiscussion();
connectDrugPrices(celebrateResult);
