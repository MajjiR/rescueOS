import type { Lang } from './types';

// 12 sample reports across 5 incidents, in the three languages.
// They go through the same extraction as a spoken report.
export const DEMO: { lang: Lang; minsAgo: number; text: string }[] = [
  // Temple Street
  { lang: 'en', minsAgo: 24, text: 'Temple street, six rescued, one elderly woman needs a stretcher, school lane blocked' },
  { lang: 'hi', minsAgo: 21, text: 'मंदिर गली में छह लोगों को बचाया है, एक बुजुर्ग महिला को स्ट्रेचर चाहिए, स्कूल लेन बंद है' },
  { lang: 'te', minsAgo: 19, text: 'గుడి వీధిలో ఆరుగురిని కాపాడాము, ఒక వృద్ధురాలికి స్ట్రెచర్ కావాలి, స్కూల్ లేన్ మూసుకుపోయింది' },
  // Market Road
  { lang: 'en', minsAgo: 18, text: 'Market road, about forty people on the first floor, they need food and drinking water' },
  { lang: 'hi', minsAgo: 15, text: 'मार्केट रोड पर चालीस लोग हैं, खाना और पानी चाहिए' },
  { lang: 'te', minsAgo: 13, text: 'మార్కెట్ రోడ్డులో నలభై మంది ఉన్నారు, ఆహారం మరియు నీళ్లు కావాలి' },
  // Hospital Road
  { lang: 'en', minsAgo: 11, text: 'Hospital road near the pharmacy, two people trapped, one man unconscious and bleeding, need ambulance immediately, bridge road is flooded' },
  { lang: 'te', minsAgo: 9, text: 'హాస్పిటల్ రోడ్డులో ఇద్దరు చిక్కుకున్నారు, ఒకరు స్పృహ లేకుండా ఉన్నారు, అంబులెన్స్ త్వరగా పంపండి' },
  // Gandhi Nagar
  { lang: 'hi', minsAgo: 8, text: 'गांधी नगर में बारह लोग छत पर फंसे हैं, तीन बच्चे हैं, नाव भेजो जल्दी' },
  { lang: 'en', minsAgo: 6, text: 'Gandhi Nagar, twelve people stuck on a rooftop, three children, water is rising, send a boat' },
  // Station Road
  { lang: 'en', minsAgo: 4, text: 'Station road, eight people rescued and all safe, church lane is blocked by a fallen tree' },
  { lang: 'te', minsAgo: 2, text: 'స్టేషన్ రోడ్డులో ఎనిమిది మంది సురక్షితంగా ఉన్నారు, చర్చి లేన్ మూసుకుపోయింది' },
];
