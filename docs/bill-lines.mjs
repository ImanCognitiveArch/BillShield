import {medicare} from './medicare.mjs';
const labels = {
  99202:'New-patient office visit',99203:'New-patient office visit',99204:'New-patient office visit',99205:'New-patient office visit',
  99211:'Established-patient office visit',99212:'Established-patient office visit',99213:'Established-patient office visit',
  99214:'Established-patient office visit',99215:'Established-patient office visit',
  99281:'Emergency department visit',99282:'Emergency department visit',99283:'Emergency department visit',
  99284:'Emergency department visit',99285:'Emergency department visit',
  80048:'Basic metabolic blood tests',80053:'Expanded metabolic blood tests',85025:'Blood-cell count with differential',
  81002:'Nonautomated urine dipstick test',71046:'Two-view chest X-ray',74177:'CT of abdomen and pelvis with contrast',
  72148:'Lumbar spine MRI without contrast',70553:'Brain MRI without and with contrast',93000:'Electrocardiogram',
  97110:'Therapeutic exercises',97140:'Hands-on physical therapy',90834:'Psychotherapy, approximately 45 minutes',
  90837:'Psychotherapy, approximately 60 minutes',99395:'Preventive visit for ages 18–39',
  99396:'Preventive visit for ages 40–64',90471:'Vaccine administration',90715:'Tdap vaccine'
};
export function billLines(input) {
  const rows = [], counts = new Map();
  for (const raw of input.split(/\r?\n/)) {
    const line = raw.trim();
    const match = /(?:^|[\s(|:])([A-Z][0-9]{4}|[0-9]{5})(?=$|[\s),|:-])/i.exec(line);
    if (!match) continue;
    const code = match[1].toUpperCase();
    const values = [...line.matchAll(/\$\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{2}))?(?![\d.,])/g)];
    const charged = values.length === 1 ? Number(values[0][1].replaceAll(',',''))*100 + Number(values[0][2] || 0) : null;
    counts.set(code,(counts.get(code) || 0)+1);
    const reference = Object.hasOwn(medicare,code) ? medicare[code] : null;
    rows.push({code,description:labels[code] || 'Ask your provider to explain this possible code',charged,reference});
    if (rows.length === 500) break;
  }
  let low = 0, high = 0, comparable = 0, matchedCharges = 0;
  for (const row of rows) {
    const flags = [];
    if (counts.get(row.code) > 1) flags.push('Repeat code — verify units and dates');
    if (/^9920[2-5]$/.test(row.code)) flags.push('Confirm new-patient status');
    if (row.reference && row.charged !== null) {
      low += row.reference[0]; high += row.reference[1]; matchedCharges += row.charged; comparable++;
      if (row.charged > 2*row.reference[1]) flags.push('Above twice the benchmark — ask how this was priced');
    }
    row.flags = flags;
  }
  return {rows,low,high,comparable,matchedCharges,facility:/\bfacility fee\b/i.test(input), repeated:[...counts.values()].some(count => count > 1)};
}
