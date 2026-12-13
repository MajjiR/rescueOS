// npm test — runs every scenario line through the extraction rules and checks
// the confirm / correct / acknowledge helpers. No test framework needed.
import { ackFromSpeech, correction, detectField, extract, isReport, priorityOf, yesNo } from '../lib/extract';
import { leavesDoubt, saysClosed } from '../lib/intent';
import { SCENARIOS } from '../lib/scenarios';

let failed = 0;
const eq = (label: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  if (!ok || process.argv.includes('-v')) console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${ok ? '' : `\n     got  ${JSON.stringify(got)}\n     want ${JSON.stringify(want)}`}`);
};

// Every spoken scenario line: reports must name the place they are spoken at;
// lines addressed to "Command" are channel talk, and "resolved" or "not fixed yet" follow up an earlier report.
for (const s of SCENARIOS) {
  for (const e of s.script) {
    if (!('say' in e) || e.means) continue; // a template line says what it means
    if (s.id === 'crowd' && (saysClosed(e.say) || leavesDoubt(e.say))) continue;
    const f = extract(e.say);
    const talk = e.say.startsWith('Command');
    eq(`${s.id} t=${e.t} is ${talk ? 'talk' : 'a report'}`, isReport(e.say), !talk);
    if (!talk) eq(`${s.id} t=${e.t} place`, f.landmark, e.at);
    if (process.argv.includes('--dump'))
      console.log(`  [${s.id} ${e.t}] P${priorityOf(f)} ${f.landmark} people=${f.people} fam=${f.families} crit=${f.critical} needs=${f.needs} qty=${JSON.stringify(f.qty)} blocked=${f.blocked}\n      ${e.say}`);
  }
}

const pick = (text: string) => {
  const f = extract(text);
  return [f.landmark, f.people, f.families, f.critical, f.needs, f.qty, f.blocked, priorityOf(f)];
};
eq('families, critical, stretcher', pick('Fishermen colony, two families here, one is critical, need ambulance and a stretcher'),
  ['Fishermen Colony', null, 2, 1, ['ambulance', 'stretcher'], {}, [], 1]);
eq('telugu families and litres', pick('హార్బర్ రోడ్డులో పది కుటుంబాలకు ఆహారం మరియు నీళ్లు కావాలి, సుమారు పది లీటర్లు'),
  ['Harbour Road', null, 10, null, ['food', 'water'], { water: 10 }, [], 3]);
eq('hindi people, wheelchairs, blocked', pick('बंदर फोर्ट के पास बारह लोग फंसे हैं, दो व्हीलचेयर चाहिए, हार्बर रोड बंद है'),
  ['Bandar Fort', 12, null, null, ['rescue', 'wheelchair'], { wheelchair: 2 }, ['Harbour Road'], 2]);
eq('packets and blankets', pick('Chilakalapudi, thirty people in the school building, need 30 food packets and 5 blankets, one pregnant woman needs a doctor'),
  ['Chilakalapudi', 30, null, null, ['medical', 'food', 'blankets'], { food: 30, blankets: 5 }, [], 2]);
eq('hindi rubble', pick('सोनीवाड में तीन मंजिला इमारत गिर गई है, आठ लोग मलबे में फंसे हैं, दो गंभीर हैं'),
  ['Soniwad', 8, null, 2, ['rescue'], {}, [], 1]);
eq('more boats', pick('Vambay colony, need two more boats and 40 food packets'),
  ['Vambay Colony', null, null, null, ['food', 'boat'], { boat: 2, food: 40 }, [], 3]);
eq('days are not people', extract('Falaknuma, my mother is diabetic, we have no insulin and no food for two days').people, null);
eq('unknown place', extract('we are at kamala nagar five people need food').landmark, 'Kamala Nagar');
eq('flood water is not a water need', extract('market road water is rising ten people stuck').needs, ['rescue']);
eq('place name is not a need', extract('hospital road is blocked').needs, []);
eq('team number is not a report', isReport('team two what is your position'), false);
eq('unit callsign is not a need', isReport('boat two where are you now'), false);
eq('need then people still counts', pick('singh nagar need a boat two people trapped').slice(1, 5), [2, null, null, ['rescue', 'boat']]);

eq('yes', yesNo('yes correct'), 'yes');
eq('haan', yesNo('हाँ सही है'), 'yes');
eq('avunu', yesNo('అవును'), 'yes');
eq('no', yesNo('no that is wrong'), 'no');
eq('nahi', yesNo('नहीं'), 'no');
eq('kaadu', yesNo('కాదు'), 'no');
eq('neither', yesNo('temple street'), null);

eq('fix people only', correction('no eight people', null), { people: 8 });
eq('fix place only', correction('no it is harbour road', null), { landmark: 'Harbour Road' });
eq('bare no gives no patch', correction('no', null), {});
eq('targeted people', correction('nine', 'people'), { people: 9 });
eq('targeted place, unknown', correction('kamala talkies', 'landmark'), { landmark: 'Kamala Talkies' });
eq('targeted needs none', correction('nothing', 'needs'), { needs: [], qty: {} });
eq('targeted needs with quantity', correction('three stretchers', 'needs'), { needs: ['stretcher'], qty: { stretcher: 3 } });
eq('targeted urgency', correction('critical', 'urgency'), { urgency: 'critical' });
eq('field word', detectField('the people count'), 'people');
eq('field word hi', detectField('जगह गलत है'), 'landmark');

eq('ack reached', ackFromSpeech('we have reached'), 'reached');
eq('ack on the way', ackFromSpeech('on the way'), 'on the way');
eq('ack hi', ackFromSpeech('मिल गया'), 'received');
eq('ack te', ackFromSpeech('చేరుకున్నాము'), 'reached');

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
