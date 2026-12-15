export const sample = '99213 Office visit $120.00\n99213 Office visit $120.00\n99203 New patient consult $80.00\n71046 Chest imaging $60.00';
export const states = 'Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|District of Columbia|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New Hampshire|New Jersey|New Mexico|New York|North Carolina|North Dakota|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming'.split('|');
const descriptions = {
  '99202':'Office visit, new patient', '99203':'Office visit, new patient', '99204':'Office visit, new patient', '99205':'Office visit, new patient',
  '99211':'Office visit, established patient', '99212':'Office visit, established patient', '99213':'Office visit, established patient', '99214':'Office visit, established patient', '99215':'Office visit, established patient',
  '71046':'Two-view chest X-ray', '80053':'Comprehensive metabolic panel', '85025':'Complete blood count with automated differential', '93000':'Electrocardiogram with interpretation'
};
export const usd = cents => new Intl.NumberFormat('en-US', {style:'currency',currency:'USD'}).format(cents / 100);
export function cents(value) {
  const text = String(value).trim();
  return /^\d{1,8}(?:\.\d{1,2})?$/.test(text) ? Math.round(Number(text) * 100) : null;
}
export function review(text, balance, responsibility, priorVisit) {
  const codes = new Set(), seen = new Set(), repeated = new Set();
  for (const raw of text.split('\n')) {
    const line = raw.trim().replace(/\s+/g, ' ');
    const matches = [...line.matchAll(/(?:^|[\s(|:])([A-Z][0-9]{4}|[0-9]{5})(?=$|[\s),|:-])/gi)];
    for (const match of matches) {
      if (line[match.index + match[0].length] !== '.') codes.add(match[1].toUpperCase());
    }
    if (matches.length && /\$\s*[\d,]+\.\d{2}\b/.test(line)) {
      const key = line.toLowerCase();
      if (seen.has(key)) repeated.add(key);
      seen.add(key);
    }
  }
  const questions = [];
  if (repeated.size) questions.push('Could you confirm whether the identical-looking lines are separate services, multiple units, or a duplicate entry? Please include dates, units and any modifiers.');
  if (priorVisit && [...codes].some(code => /^9920[2-5]$/.test(code))) questions.push('Could you explain the new-patient classification in light of my prior visit? Please confirm the practice, specialty and relevant dates.');
  if (codes.size > 1) questions.push('If any lines relate to the same encounter, could you explain who billed each service and whether any lines are separate professional or facility charges?');
  const difference = balance === null || responsibility === null ? null : balance - responsibility;
  if (difference !== null && difference > 0) questions.push('The balance I entered is ' + usd(difference) + ' above the EOB patient responsibility I entered. Could you reconcile the same claim and list payments, adjustments and any other claims included?');
  if (difference !== null && difference < 0) questions.push('The provider balance I entered is lower than the EOB amount. Could you confirm any payments, credits or adjustments already applied?');
  return {codes:[...codes].slice(0,100).map(code => [code, Object.hasOwn(descriptions, code) ? descriptions[code] : 'Check this possible code with your provider']), difference, questions};
}
export function medicalLetter(questions) {
  return ['Subject: Request for an itemized statement and account review','Dear Billing Office,','I am writing about account [account number] for services on [service date]. Please send an itemized statement showing each service, code, modifier, unit count, adjustment, insurance payment and patient payment.',...questions,'Please tell me whom to contact if I disagree with the review and let me know about any applicable deadlines.','Thank you,\n[Your name]\n[Preferred contact method]'].join('\n\n');
}
export const rules = {
  California:{days:21, note:'Common California residential rule under Civil Code § 1950.5. Check exceptions and any separate timing for estimated repairs.', source:'https://oag.ca.gov/system/files/media/Know-Your-Rights-Security-Deposits-English.pdf'},
  'New York':{days:14, note:'Applies when GOB § 7-108(1-a) governs your tenancy. Check coverage, including rent-regulated tenancies, before relying on the date.', source:'https://www.nysenate.gov/legislation/laws/GOB/7-108'},
  Washington:{days:30,note:'Measured from both lease termination and vacancy. Use the later date if they differ.',source:'https://app.leg.wa.gov/rcw/default.aspx?cite=59.18.280'},
  Oregon:{days:31,note:'Measured once the tenancy ends and possession has been delivered. Use the later date if they differ.',source:'https://www.oregonlegislature.gov/bills_laws/ors/ors090.html#90.300'},
  Texas:{days:30,note:'Measured from surrender. The landlord’s refund duty also depends on receiving your written forwarding address.',source:'https://guides.sll.texas.gov/landlord-tenant-law/security-deposit-refunds'},
  Ohio:{days:30,note:'Measured after lease termination and delivery of possession. Use the later date if they differ and provide a forwarding address.',source:'https://codes.ohio.gov/ohio-revised-code/section-5321.16'},
  Michigan:{days:30,note:'For mailing any itemized damages and remainder after occupancy ends. Check the forwarding-address rules.',source:'https://www.legislature.mi.gov/Laws/MCL?objectName=MCL-554-609'},
  'North Carolina':{days:30,note:'Measured after termination and return of possession. If deductions are still being calculated, an interim account may be followed by a final account within 60 days.',source:'https://www.ncleg.gov/enactedlegislation/statutes/html/bysection/chapter_42/gs_42-52.html'},
  Pennsylvania:{days:30,note:'Use the earlier of lease termination and accepted surrender. Check the written forwarding-address rule.',source:'https://www.attorneygeneral.gov/wp-content/uploads/ConsumerTenant-Landlord-Guide.pdf'},
  'New Jersey':{days:30,note:'Generally measured from lease termination. Check shorter timelines for applicable displacement exceptions.',source:'https://www.nj.gov/dca/codes/publications/pdf_lti/sdepsit_law.pdf'},
  Virginia:{days:45,note:'Use the later of tenancy termination and vacancy. Check whether a special extension applies.',source:'https://law.lis.virginia.gov/vacode/title55.1/chapter12/article2/section55.1-1226/'},
  Maryland:{days:45,note:'Measured from the end of tenancy. Check exceptions including abandonment or eviction.',source:'https://mgaleg.maryland.gov/mgawebsite/Laws/StatuteText?article=grp&section=8-203'},
  Minnesota:{days:21,note:'Generally measured from tenancy termination after providing a mailing address or delivery directions. Condemnation has a different timeline.',source:'https://www.revisor.mn.gov/statutes/cite/504B.178'}
};
export function deadline(date, days) {
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) return null;
  const start = new Date(date + 'T00:00:00.000Z');
  if (!Number.isFinite(+start) || start.toISOString().slice(0,10) !== date) return null;
  start.setUTCDate(start.getUTCDate() + days);
  return start.toISOString().slice(0,10);
}
export function depositLetter(state, date, amount) {
  const when = 'I returned possession of [rental address] on ' + date + ' (' + state + ').';
  const paid = amount === null ? '' : ' I paid a security deposit of ' + usd(amount) + '.';
  return 'Subject: Request for security deposit balance and itemized deductions\n\nDear [landlord or property manager],\n\n' + when + paid + '\n\nPlease send the remaining security deposit and a written, itemized explanation of any deductions. Please include supporting records such as receipts, invoices or photos, where available. If you have already sent the statement or refund, please confirm the date and method.\n\nMy forwarding address is [address].\n\nThank you,\n[Your name]';
}
