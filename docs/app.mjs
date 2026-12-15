import {sample, states, cents, usd, review, medicalLetter, rules, deadline, depositLetter} from './core.mjs';
import {statePrograms} from './state-programs.mjs';
import {connectDiscussion} from './discussion.mjs';

const $ = id => document.getElementById(id);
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
  const active = ['medical','money','deposit'].includes(hash) ? hash : 'medical';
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
  const node = result('medical','What to check');
  if (findings.difference !== null) {
    const difference = findings.difference;
    node.append(element('p', difference === 0 ? 'The entered totals match.' : 'Provider balance is ' + usd(Math.abs(difference)) + (difference > 0 ? ' above' : ' below') + ' the EOB amount entered.'));
  }
  if (findings.codes.length) {
    node.append(element('h3','Possible procedure codes'),list(findings.codes.map(([code, description]) => code + ' · ' + description)));
    node.append(element('p','For Medicare benchmarks, look up the code, service year, locality and setting. Medicare rates can differ from your plan’s allowed amount or the balance due.'));
  }
  node.append(findings.questions.length ? list(findings.questions) : element('p','These checks found no specific mismatch. You can still request an itemized statement.'));
  node.append(element('p','Use these prompts to ask for clarification. Repeated lines and separate charges may be valid.'));
  letter(node,medicalLetter(findings.questions),'billshield-billing-review');
};
$('demo').onclick = () => {
  if (location.hash !== '#medical') location.hash = 'medical';
  activate();
  $('medical-form').reset();
  $('bill').value = sample;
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
  const stateLinks = element('ul');
  for (const state of selected) {
    const row = element('li');
    row.append(link(state + ' unclaimed property program',statePrograms[state]));
    stateLinks.append(row);
  }
  node.append(stateLinks, list([
    'Search each official program under your current and former names. Try former addresses to distinguish people with similar names.',
    'Look for dormant accounts, uncashed checks, deposits or insurance proceeds. Find additional participating states on MissingMoney.',
    'Use official programs to search and claim for free. Submit identity documents only through the verified state program.'
  ]));
};
$('deposit-form').onsubmit = event => {
  event.preventDefault();
  const state = $('deposit-state').value, date = $('vacated').value, rule = rules[state];
  const node = result('deposit','Your deposit follow-up');
  if (rule) {
    const target = deadline(date,rule.days);
    if (target) node.append(element('p','Estimated ' + rule.days + '-day date: ' + target + '. ' + rule.note + ' Verify how weekends, holidays and your tenancy affect timing.'));
  } else {
    const p = element('p','Check the deadline for your rental with ');
    p.append(link('your state’s tenant resources','https://www.usa.gov/tenant-rights'),'.');
    node.append(p);
  }
  node.append(list(['Keep the lease, payment receipt and dated move-in and move-out photos.','Keep proof of key return and send your forwarding address in writing.','Save the landlord’s reply, deduction list and any supporting records.']));
  letter(node,depositLetter(state,date,cents($('paid').value)),'billshield-deposit-request');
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
