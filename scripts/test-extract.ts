// npm test — checks the extraction rules against the demo reports and the
// confirm / correct / acknowledge helpers. No test framework needed.
import { DEMO } from '../lib/demo';
import { ackFromSpeech, correction, detectField, extract, priorityOf, yesNo } from '../lib/extract';

let failed = 0;
const eq = (label: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : `\n     got  ${JSON.stringify(got)}\n     want ${JSON.stringify(want)}`}`);
};

// [landmark, people, needs, blocked, priority] for each demo report, in order
const want: [string, number, string[], string[], number][] = [
  ['Temple Street', 6, ['medical'], ['School Lane'], 2],
  ['Temple Street', 6, ['medical'], ['School Lane'], 2],
  ['Temple Street', 6, ['medical'], ['School Lane'], 2],
  ['Market Road', 40, ['food', 'water'], [], 3],
  ['Market Road', 40, ['food', 'water'], [], 3],
  ['Market Road', 40, ['food', 'water'], [], 3],
  ['Hospital Road', 2, ['medical', 'rescue'], ['Bridge Road'], 1],
  ['Hospital Road', 2, ['medical', 'rescue'], [], 1],
  ['Gandhi Nagar', 12, ['boat', 'rescue'], [], 2],
  ['Gandhi Nagar', 12, ['boat', 'rescue'], [], 2],
  ['Station Road', 8, [], ['Church Lane'], 4],
  ['Station Road', 8, [], ['Church Lane'], 4],
];

DEMO.forEach((d, i) => {
  const f = extract(d.text);
  eq(`demo ${i + 1} (${d.lang}) ${want[i][0]}`, [f.landmark, f.people, f.needs, f.blocked, priorityOf(f)], want[i]);
  // recognisers usually drop punctuation: the result must not depend on it
  const bare = extract(d.text.replace(/[,.]/g, ''));
  eq(`demo ${i + 1} without punctuation`, bare, f);
});

eq('unknown place', extract('we are at kamala nagar five people need food').landmark, 'Kamala Nagar');
eq('flood water is not a water need', extract('market road water is rising ten people stuck').needs, ['rescue']);

eq('yes', yesNo('yes correct'), 'yes');
eq('haan', yesNo('हाँ सही है'), 'yes');
eq('avunu', yesNo('అవును'), 'yes');
eq('no', yesNo('no that is wrong'), 'no');
eq('nahi', yesNo('नहीं'), 'no');
eq('kaadu', yesNo('కాదు'), 'no');
eq('neither', yesNo('temple street'), null);

eq('fix people only', correction('no eight people', null), { people: 8 });
eq('fix place only', correction('no it is market road', null), { landmark: 'Market Road' });
eq('bare no gives no patch', correction('no', null), {});
eq('targeted people', correction('nine', 'people'), { people: 9 });
eq('targeted place, unknown', correction('kamala talkies', 'landmark'), { landmark: 'Kamala Talkies' });
eq('targeted needs none', correction('nothing', 'needs'), { needs: [] });
eq('targeted urgency', correction('critical', 'urgency'), { urgency: 'critical' });
eq('field word', detectField('the people count'), 'people');
eq('field word hi', detectField('जगह गलत है'), 'landmark');

eq('ack reached', ackFromSpeech('we have reached'), 'reached');
eq('ack on the way', ackFromSpeech('on the way'), 'on the way');
eq('ack hi', ackFromSpeech('मिल गया'), 'received');
eq('ack te', ackFromSpeech('చేరుకున్నాము'), 'reached');

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
