// Is a message opening something, reporting progress, or closing it?
// Keyword rules, used without a key and as a check on the model: closing something that is
// not over is the one mistake that hurts, so any doubt in the words keeps it open.
import type { Need } from './types';

const norm = (s: string) => ` ${s.normalize('NFC').toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean).join(' ')} `;

// "finished", "हो गया" and "అయిపోయింది" are left out on purpose: "water is finished" means it ran
// out, and "बेहोश हो गया" means somebody fainted.
// radio talk ends with "over", so only "is over" and the like count
const CLOSED = / ((is|are|was|has been|its|now) (all )?over|(is|has|have) ended|all good|all safe|stand down|resolved|solved|sorted|sorted out|cleared|all clear|fixed|handled|no longer needed|not needed|completed|done|over now|back to normal) |हल हो|ठीक हो गय|सुलझ|काम (पूरा )?हो गय|काम झाल|प्रश्न सुटल|పరిష్కార|పని పూర్తయ/;
const DOUBT = / (not|isnt|hasnt|havent|wasnt|arent|cant|cannot|wont|never|yet|still|until|unless|if|when|will|should|almost|nearly|partly|is it|has it|any update) |नहीं|अभी तक|बाकी|नाही|अजून|కాలేదు|లేదు|ఇంకా/;
const QUESTION = /\?|^ (is|are|has|have|did|was|can|what|who|where|क्या|काय) /;
const MOVING = / (on the way|on my way|coming|reached|arrived|sent|sending|moving|heading|working on it|in progress|under control|attending|with the patient|at the spot) |रास्ते में|पहुंच|पहुँच|भेज दि|पोहोच|బయలుదేర|చేరుకు|వస్తున్న/;
const WARNING = / (warning|alert|danger|dangerous|caution|careful|leak|leaking|sparking|sparks|collapse|collapsing|crack|cracks|stampede|pushing|overcrowded|crowd is (building|growing|increasing)|gas (reading|smell)|smell of gas|rising|suspicious|weapon|stay away|keep away) |खतरा|भीड़ बढ|भीड बढ|गर्दी वाढ|ప్రమాదం|రద్దీ పెరు/;

/** True only when the words plainly say it is over. */
export function saysClosed(text: string): boolean {
  if (QUESTION.test(text) || QUESTION.test(norm(text))) return false;
  const t = norm(text).replace(/ (no longer needed|not needed|not required) /g, ' resolved ');
  return CLOSED.test(t) && !DOUBT.test(t);
}

/** True when the words leave doubt that it is over, whatever the model concluded. */
export const leavesDoubt = (text: string): boolean => {
  const t = norm(text).replace(/ (no longer needed|not needed|not required) /g, ' resolved ');
  return DOUBT.test(t) || QUESTION.test(text) || QUESTION.test(t);
};

export const saysProgress = (text: string): boolean => MOVING.test(norm(text));
const ASKS = / (need|needs|needed|send|require|requires|want|help|urgent|urgently) |चाहिए|चाहिये|भेजो|भेजिए|हवे|हवी|पाहिजे|కావాలి|పంపండి/;
/** Asks for something, so it is more than a progress report. */
export const saysNeed = (text: string): boolean => ASKS.test(norm(text));
export const saysWarning = (text: string): boolean => WARNING.test(norm(text));

const TITLES: [Need, string][] = [
  ['fire', 'Fire crew needed'], ['rescue', 'People need rescue'], ['ambulance', 'Ambulance needed'], ['medical', 'Medical help needed'],
  ['crowd', 'Crowd control needed'], ['security', 'Security needed'], ['repair', 'Repair needed'], ['oxygen', 'Oxygen needed'],
  ['airlift', 'Airlift needed'], ['boat', 'Boat needed'], ['stretcher', 'Stretcher needed'], ['wheelchair', 'Wheelchair needed'],
  ['medicine', 'Medicine needed'], ['water', 'Water needed'], ['food', 'Food needed'], ['shelter', 'Shelter needed'], ['blankets', 'Blankets needed'],
];

/** A headline when the model gave none. */
export const titleFor = (needs: Need[], blocked: string[]): string =>
  TITLES.find(([n]) => needs.includes(n))?.[1] ?? (blocked.length ? `${blocked[0]} is blocked` : 'Report to check');
