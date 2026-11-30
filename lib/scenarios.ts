// Disaster scenarios: where it happens, who responds, and a timed script of
// what people say. The script is SIMULATED input; every line still goes
// through the real extraction, grouping and dispatch code.
//
// Place names are real localities; the coordinates are approximate and the
// events are invented.
import type { AckStatus, Lang, Role, ScenarioId, UnitKind } from './types';

export type ScenarioPlace = { name: string; aliases: string[]; at: [number, number] };

export type SimEvent = { t: number } & (
  | { say: string; from: string; role: Role; unit?: string; lang: Lang; at: string }
  | { dispatch: string; to: string } // unit name -> incident at this place
  | { ack: string; status: AckStatus } // unit name
);

export type Scenario = {
  id: ScenarioId;
  title: string;
  where: string;
  brief: string;
  center: [number, number];
  zoom: number;
  places: ScenarioPlace[];
  units: { name: string; kind: UnitKind; at: [number, number] }[];
  script: SimEvent[];
};

const say = (t: number, from: string, role: Role, unit: string | undefined, lang: Lang, at: string, text: string): SimEvent => ({ t, say: text, from, role, unit, lang, at });
const send = (t: number, unit: string, to: string): SimEvent => ({ t, dispatch: unit, to });
const ack = (t: number, unit: string, status: AckStatus): SimEvent => ({ t, ack: unit, status });

export const SCENARIOS: Scenario[] = [
  {
    id: 'cyclone',
    title: 'Cyclone landfall',
    where: 'Machilipatnam coast, Andhra Pradesh',
    brief: 'A severe cyclone has crossed the coast. Fishing colonies are flooded, power is down, and roads are blocked by fallen poles.',
    center: [16.1905, 81.1445],
    zoom: 14,
    places: [
      { name: 'Fishermen Colony', aliases: ['fishermen colony', 'fisherman colony', 'मछुआरा कॉलोनी', 'మత్స్యకారుల కాలనీ', 'జాలరి పేట'], at: [16.179, 81.156] },
      { name: 'Harbour Road', aliases: ['harbour road', 'harbor road', 'हार्बर रोड', 'హార్బర్ రోడ్డు', 'హార్బర్ రోడ్'], at: [16.1835, 81.15] },
      { name: 'Koneru Centre', aliases: ['koneru centre', 'koneru center', 'कोनेरु सेंटर', 'కోనేరు సెంటర్'], at: [16.1872, 81.1385] },
      { name: 'Bandar Fort', aliases: ['bandar fort', 'बंदर फोर्ट', 'బందరు కోట'], at: [16.176, 81.147] },
      { name: 'Chilakalapudi', aliases: ['chilakalapudi', 'चिलकलपूडि', 'చిలకలపూడి'], at: [16.201, 81.14] },
      { name: 'Beach Road', aliases: ['beach road', 'बीच रोड', 'బీచ్ రోడ్డు', 'బీచ్ రోడ్'], at: [16.204, 81.156] },
      { name: 'Zilla Parishad School Camp', aliases: ['zp school', 'zilla parishad school', 'relief camp', 'राहत शिविर', 'పునరావాస కేంద్రం'], at: [16.19, 81.132] },
    ],
    units: [
      { name: 'NDRF Team 1', kind: 'team', at: [16.1885, 81.1365] },
      { name: 'NDRF Team 2', kind: 'team', at: [16.192, 81.139] },
      { name: 'Boat 1', kind: 'boat', at: [16.184, 81.146] },
      { name: 'Ambulance 108', kind: 'ambulance', at: [16.1895, 81.1335] },
      { name: 'Navy Helicopter', kind: 'airlift', at: [16.197, 81.13] },
      { name: 'Supply Truck', kind: 'supply', at: [16.1905, 81.1325] },
    ],
    script: [
      say(2, 'Ravi', 'responder', 'NDRF Team 1', 'en', 'Fishermen Colony', 'Fishermen colony, two families here, one is critical, need ambulance and a stretcher'),
      say(8, 'Lakshmi', 'responder', 'NDRF Team 2', 'te', 'Harbour Road', 'హార్బర్ రోడ్డులో పది కుటుంబాలకు ఆహారం మరియు నీళ్లు కావాలి, సుమారు పది లీటర్లు'),
      say(15, 'Sita', 'victim', undefined, 'te', 'Fishermen Colony', 'మేము మత్స్యకారుల కాలనీలో ఇంటి పైకప్పు మీద ఉన్నాము, ఐదుగురు చిక్కుకున్నాము, నీళ్లు పెరుగుతున్నాయి'),
      say(22, 'Arjun', 'responder', 'Boat 1', 'hi', 'Bandar Fort', 'बंदर फोर्ट के पास बारह लोग फंसे हैं, दो व्हीलचेयर चाहिए, हार्बर रोड बंद है'),
      send(27, 'Ambulance 108', 'Fishermen Colony'),
      ack(31, 'Ambulance 108', 'received'),
      say(35, 'Ravi', 'responder', 'NDRF Team 1', 'en', 'Fishermen Colony', 'Command, wind is very strong here and visibility is low'),
      send(39, 'Boat 1', 'Bandar Fort'),
      ack(42, 'Ambulance 108', 'on the way'),
      ack(44, 'Boat 1', 'on the way'),
      say(49, 'Meena', 'responder', 'NDRF Team 2', 'en', 'Chilakalapudi', 'Chilakalapudi, thirty people in the school building, need 30 food packets and 5 blankets, one pregnant woman needs a doctor'),
      send(55, 'Supply Truck', 'Harbour Road'),
      ack(58, 'Ambulance 108', 'reached'),
      say(63, 'Kiran', 'volunteer', undefined, 'en', 'Beach Road', 'Beach road is blocked, electric poles have fallen across it'),
      ack(68, 'Boat 1', 'reached'),
      ack(72, 'Ambulance 108', 'done'),
      say(78, 'Arjun', 'responder', 'Boat 1', 'en', 'Bandar Fort', 'Bandar fort, all twelve people rescued, moving them to the camp now'),
      ack(84, 'Boat 1', 'done'),
      say(90, 'Raju', 'victim', undefined, 'en', 'Koneru Centre', 'We are near Koneru Centre, my father cannot breathe, we need oxygen'),
      send(95, 'Ambulance 108', 'Koneru Centre'),
      ack(99, 'Ambulance 108', 'on the way'),
    ],
  },
  {
    id: 'flood',
    title: 'Flash flood',
    where: 'Singh Nagar, Vijayawada, Andhra Pradesh',
    brief: 'A canal has breached overnight. Low-lying colonies are under several feet of water and people are on rooftops.',
    center: [16.541, 80.641],
    zoom: 14,
    places: [
      { name: 'Singh Nagar', aliases: ['singh nagar', 'सिंह नगर', 'సింగ్ నగర్'], at: [16.539, 80.642] },
      { name: 'Payakapuram', aliases: ['payakapuram', 'पायकापुरम', 'పాయకాపురం'], at: [16.546, 80.648] },
      { name: 'Vambay Colony', aliases: ['vambay colony', 'वाम्बे कॉलोनी', 'వాంబే కాలనీ'], at: [16.542, 80.633] },
      { name: 'Budameru Bridge', aliases: ['budameru bridge', 'बुडामेरु पुल', 'బుడమేరు వంతెన'], at: [16.534, 80.635] },
      { name: 'Kandrika', aliases: ['kandrika', 'कंड्रिका', 'కండ్రిక'], at: [16.549, 80.639] },
      { name: 'Nunna Road', aliases: ['nunna road', 'नुन्ना रोड', 'నున్న రోడ్డు', 'నున్న రోడ్'], at: [16.553, 80.652] },
      { name: 'Stadium Relief Camp', aliases: ['stadium camp', 'stadium relief camp', 'स्टेडियम शिविर', 'స్టేడియం క్యాంప్'], at: [16.5285, 80.631] },
    ],
    units: [
      { name: 'NDRF Boat 1', kind: 'boat', at: [16.536, 80.637] },
      { name: 'NDRF Boat 2', kind: 'boat', at: [16.5375, 80.634] },
      { name: 'SDRF Team', kind: 'team', at: [16.5445, 80.6405] },
      { name: 'Ambulance 108', kind: 'ambulance', at: [16.53, 80.632] },
      { name: 'Food Van', kind: 'supply', at: [16.529, 80.63] },
      { name: 'Air Force Helicopter', kind: 'airlift', at: [16.5275, 80.6455] },
    ],
    script: [
      say(2, 'Suresh', 'responder', 'NDRF Boat 1', 'te', 'Singh Nagar', 'సింగ్ నగర్ లో ఆరుగురిని కాపాడాము, ఒక వృద్ధురాలికి స్ట్రెచర్ కావాలి, బుడమేరు వంతెన మూసుకుపోయింది'),
      say(8, 'Anil', 'responder', 'NDRF Boat 2', 'hi', 'Vambay Colony', 'वाम्बे कॉलोनी में चालीस लोग छत पर फंसे हैं, खाना और पानी चाहिए, बीस लीटर पानी'),
      say(14, 'Padma', 'victim', undefined, 'te', 'Payakapuram', 'పాయకాపురంలో మా ఇంట్లోకి నీళ్లు వచ్చాయి, ముగ్గురు పిల్లలు ఉన్నారు, పడవ పంపండి'),
      send(19, 'Food Van', 'Vambay Colony'),
      send(21, 'NDRF Boat 1', 'Payakapuram'),
      ack(24, 'NDRF Boat 1', 'received'),
      say(27, 'Farah', 'volunteer', undefined, 'en', 'Kandrika', 'Kandrika, two people trapped, one man unconscious and bleeding, need ambulance immediately, nunna road is flooded'),
      ack(30, 'NDRF Boat 1', 'on the way'),
      send(32, 'Ambulance 108', 'Kandrika'),
      say(36, 'Suresh', 'responder', 'NDRF Boat 1', 'en', 'Singh Nagar', 'Command, the current is very strong here, approach from the north side'),
      ack(39, 'Ambulance 108', 'on the way'),
      ack(43, 'NDRF Boat 1', 'reached'),
      say(47, 'Imran', 'victim', undefined, 'hi', 'Singh Nagar', 'सिंह नगर में मेरी मां को बुखार है, दवा चाहिए, हम पांच लोग हैं'),
      ack(52, 'Ambulance 108', 'reached'),
      ack(56, 'NDRF Boat 1', 'done'),
      say(60, 'Anil', 'responder', 'NDRF Boat 2', 'en', 'Vambay Colony', 'Vambay colony, need two more boats and 40 food packets'),
      ack(65, 'Food Van', 'on the way'),
      ack(70, 'Ambulance 108', 'done'),
      ack(76, 'Food Van', 'reached'),
    ],
  },
  {
    id: 'earthquake',
    title: 'Earthquake',
    where: 'Bhuj, Kutch, Gujarat',
    brief: 'A strong earthquake has brought down buildings in the old town. People are buried under rubble and aftershocks continue.',
    center: [23.2475, 69.666],
    zoom: 14,
    places: [
      { name: 'Soniwad', aliases: ['soniwad', 'सोनीवाड', 'సోనివాడ్'], at: [23.2535, 69.669] },
      { name: 'Vaniyawad', aliases: ['vaniyawad', 'वाणियावाड', 'వాణియావాడ్'], at: [23.251, 69.6735] },
      { name: 'Jubilee Circle', aliases: ['jubilee circle', 'जुबली सर्कल', 'జూబ్లీ సర్కిల్'], at: [23.242, 69.66] },
      { name: 'Station Road', aliases: ['station road', 'स्टेशन रोड', 'స్టేషన్ రోడ్డు', 'స్టేషన్ రోడ్'], at: [23.258, 69.676] },
      { name: 'Hospital Road', aliases: ['hospital road', 'हॉस्पिटल रोड', 'अस्पताल रोड', 'హాస్పిటల్ రోడ్డు', 'హాస్పిటల్ రోడ్'], at: [23.247, 69.656] },
      { name: 'Lal Tekri', aliases: ['lal tekri', 'लाल टेकरी', 'లాల్ టేక్రీ'], at: [23.239, 69.674] },
    ],
    units: [
      { name: 'Search Team 1', kind: 'team', at: [23.249, 69.664] },
      { name: 'Search Team 2', kind: 'team', at: [23.2465, 69.6685] },
      { name: 'Army Engineers', kind: 'team', at: [23.2415, 69.667] },
      { name: 'Ambulance 108', kind: 'ambulance', at: [23.2462, 69.6575] },
      { name: 'Air Force Helicopter', kind: 'airlift', at: [23.2375, 69.659] },
      { name: 'Supply Truck', kind: 'supply', at: [23.2405, 69.6625] },
    ],
    script: [
      say(2, 'Vikram', 'responder', 'Search Team 1', 'hi', 'Soniwad', 'सोनीवाड में तीन मंजिला इमारत गिर गई है, आठ लोग मलबे में फंसे हैं, दो गंभीर हैं'),
      say(9, 'Neha', 'responder', 'Search Team 2', 'en', 'Vaniyawad', 'Vaniyawad, four people buried under rubble, we can hear voices, need two stretchers and oxygen'),
      say(15, 'Kavita', 'victim', undefined, 'hi', 'Jubilee Circle', 'जुबली सर्कल के पास हमारा घर टूट गया है, छह लोग बाहर हैं, कंबल और पानी चाहिए'),
      send(20, 'Army Engineers', 'Soniwad'),
      send(22, 'Ambulance 108', 'Soniwad'),
      ack(25, 'Army Engineers', 'received'),
      say(28, 'Vikram', 'responder', 'Search Team 1', 'en', 'Station Road', 'Station road is blocked by debris, vehicles cannot pass'),
      say(33, 'Neha', 'responder', 'Search Team 2', 'en', 'Vaniyawad', 'Command, aftershock just now, everyone here is okay'),
      ack(36, 'Army Engineers', 'on the way'),
      ack(38, 'Ambulance 108', 'on the way'),
      send(41, 'Air Force Helicopter', 'Vaniyawad'),
      say(45, 'Rahul', 'volunteer', undefined, 'hi', 'Lal Tekri', 'लाल टेकरी में पचास परिवार खुले में हैं, सौ खाने के पैकेट और बीस कंबल चाहिए'),
      ack(49, 'Army Engineers', 'reached'),
      ack(52, 'Air Force Helicopter', 'on the way'),
      say(56, 'Aslam', 'victim', undefined, 'en', 'Hospital Road', 'Hospital road, my leg is fractured, I cannot walk, need a wheelchair'),
      send(60, 'Supply Truck', 'Lal Tekri'),
      ack(63, 'Ambulance 108', 'reached'),
      say(67, 'Vikram', 'responder', 'Search Team 1', 'hi', 'Soniwad', 'सोनीवाड, पांच लोगों को निकाल लिया, तीन अभी भी अंदर फंसे हैं'),
      ack(72, 'Air Force Helicopter', 'reached'),
      ack(78, 'Supply Truck', 'on the way'),
    ],
  },
  {
    id: 'fire',
    title: 'Building fire',
    where: 'Secunderabad, Hyderabad, Telangana',
    brief: 'Fire has broken out in a multi-storey commercial complex. People are trapped on the upper floors and the road is crowded.',
    center: [17.4405, 78.492],
    zoom: 16,
    places: [
      { name: 'Deccan Plaza', aliases: ['deccan plaza', 'डेक्कन प्लाजा', 'డెక్కన్ ప్లాజా'], at: [17.4405, 78.489] },
      { name: 'SD Road', aliases: ['sd road', 's d road', 'एसडी रोड', 'ఎస్ డి రోడ్', 'ఎస్డీ రోడ్'], at: [17.442, 78.4935] },
      { name: 'Paradise Circle', aliases: ['paradise circle', 'पैराडाइज सर्कल', 'ప్యారడైజ్ సర్కిల్'], at: [17.4435, 78.4855] },
      { name: 'MG Road', aliases: ['mg road', 'm g road', 'एमजी रोड', 'ఎంజీ రోడ్'], at: [17.437, 78.49] },
      { name: 'Clock Tower', aliases: ['clock tower', 'क्लॉक टावर', 'క్లాక్ టవర్'], at: [17.441, 78.499] },
    ],
    units: [
      { name: 'Fire Engine 1', kind: 'fire', at: [17.4398, 78.4905] },
      { name: 'Fire Engine 2', kind: 'fire', at: [17.4445, 78.497] },
      { name: 'Sky Lift', kind: 'fire', at: [17.438, 78.4955] },
      { name: 'Ambulance 108', kind: 'ambulance', at: [17.4425, 78.4875] },
      { name: 'Ambulance 2', kind: 'ambulance', at: [17.436, 78.493] },
      { name: 'Police Team', kind: 'team', at: [17.4415, 78.495] },
    ],
    script: [
      say(2, 'Prasad', 'responder', 'Fire Engine 1', 'en', 'Deccan Plaza', 'Deccan plaza, fire on the fourth floor, about fifteen people trapped on the fifth floor, heavy smoke'),
      say(8, 'Anjali', 'victim', undefined, 'te', 'Deccan Plaza', 'డెక్కన్ ప్లాజా ఐదో అంతస్తులో ఉన్నాము, పొగ చాలా ఉంది, నలుగురు ఉన్నాము, ఒకరికి ఊపిరి ఆడటం లేదు'),
      say(13, 'Salim', 'responder', 'Police Team', 'hi', 'SD Road', 'एसडी रोड बंद कर दिया है, यहां भीड़ बहुत है'),
      send(17, 'Sky Lift', 'Deccan Plaza'),
      send(19, 'Ambulance 108', 'Deccan Plaza'),
      ack(22, 'Sky Lift', 'received'),
      ack(24, 'Ambulance 108', 'on the way'),
      ack(27, 'Sky Lift', 'on the way'),
      say(30, 'Prasad', 'responder', 'Fire Engine 1', 'en', 'Deccan Plaza', 'Deccan plaza, six people brought down, two have burns, need two stretchers and one more ambulance'),
      say(36, 'Prasad', 'responder', 'Fire Engine 1', 'en', 'Deccan Plaza', 'Command, we are running low on foam, send the second engine'),
      send(39, 'Fire Engine 2', 'Deccan Plaza'),
      ack(43, 'Sky Lift', 'reached'),
      ack(45, 'Ambulance 108', 'reached'),
      ack(47, 'Fire Engine 2', 'on the way'),
      say(49, 'Deepa', 'volunteer', undefined, 'en', 'Paradise Circle', 'Paradise circle, ten people with smoke in their eyes, need water and a doctor'),
      say(51, 'Farid', 'victim', undefined, 'en', 'Clock Tower', 'I am near clock tower, my mother is in a wheelchair, we cannot get through the crowd, she needs her medicine'),
      send(56, 'Police Team', 'Clock Tower'),
      ack(60, 'Fire Engine 2', 'reached'),
      say(64, 'Prasad', 'responder', 'Fire Engine 1', 'en', 'Deccan Plaza', 'Deccan plaza, all fifteen people are out, the fire is under control'),
      ack(68, 'Ambulance 108', 'done'),
      ack(72, 'Sky Lift', 'done'),
      ack(76, 'Fire Engine 2', 'done'),
    ],
  },
  {
    id: 'pandemic',
    title: 'Pandemic containment',
    where: 'Old City containment zone, Hyderabad, Telangana',
    brief: 'A COVID-style outbreak: several wards are sealed. Health teams go door to door; families in quarantine need oxygen, medicine and rations.',
    center: [17.36, 78.4775],
    zoom: 14,
    places: [
      { name: 'Charminar', aliases: ['charminar', 'चारमीनार', 'చార్మినార్'], at: [17.3616, 78.4747] },
      { name: 'Moghalpura', aliases: ['moghalpura', 'mughalpura', 'मुगलपुरा', 'మొఘల్పురా', 'మొగల్పురా'], at: [17.365, 78.479] },
      { name: 'Shalibanda', aliases: ['shalibanda', 'शालीबंडा', 'శాలిబండ'], at: [17.356, 78.472] },
      { name: 'Yakutpura', aliases: ['yakutpura', 'याकूतपुरा', 'యాకుత్పురా'], at: [17.361, 78.489] },
      { name: 'Falaknuma', aliases: ['falaknuma', 'फलकनुमा', 'ఫలక్నుమా'], at: [17.346, 78.469] },
      { name: 'Osmania Hospital', aliases: ['osmania hospital', 'osmania', 'उस्मानिया अस्पताल', 'ఉస్మానియా'], at: [17.372, 78.474] },
    ],
    units: [
      { name: 'Health Team 1', kind: 'team', at: [17.3635, 78.4765] },
      { name: 'Health Team 2', kind: 'team', at: [17.358, 78.474] },
      { name: 'Ambulance 108', kind: 'ambulance', at: [17.371, 78.4745] },
      { name: 'Oxygen Van', kind: 'supply', at: [17.37, 78.477] },
      { name: 'Ration Van', kind: 'supply', at: [17.3525, 78.48] },
      { name: 'Police Team', kind: 'team', at: [17.3605, 78.483] },
    ],
    script: [
      say(2, 'Dr Asha', 'responder', 'Health Team 1', 'en', 'Moghalpura', 'Moghalpura, three patients with high fever, one is critical with low oxygen, need an ambulance and two oxygen cylinders'),
      say(9, 'Rekha', 'volunteer', undefined, 'hi', 'Shalibanda', 'शालीबंडा में बीस परिवार क्वारंटीन में हैं, राशन और दवा चाहिए, चालीस खाने के पैकेट'),
      say(15, 'Yusuf', 'victim', undefined, 'hi', 'Yakutpura', 'याकूतपुरा, मेरे पिताजी को सांस लेने में तकलीफ है, ऑक्सीजन चाहिए'),
      send(20, 'Ambulance 108', 'Moghalpura'),
      send(22, 'Oxygen Van', 'Yakutpura'),
      ack(25, 'Ambulance 108', 'received'),
      ack(27, 'Oxygen Van', 'on the way'),
      say(30, 'Rekha', 'volunteer', undefined, 'te', 'Shalibanda', 'శాలిబండలో ఇద్దరు వృద్ధులకు వీల్ చైర్ కావాలి, ఒకరికి మందులు కావాలి'),
      ack(33, 'Ambulance 108', 'on the way'),
      say(36, 'Dr Asha', 'responder', 'Health Team 1', 'en', 'Moghalpura', 'Command, the testing desk is set up, we will continue door to door'),
      send(40, 'Ration Van', 'Shalibanda'),
      say(44, 'Zainab', 'victim', undefined, 'en', 'Falaknuma', 'Falaknuma, my mother is diabetic, we have no insulin and no food for two days'),
      ack(48, 'Ambulance 108', 'reached'),
      ack(51, 'Oxygen Van', 'reached'),
      ack(54, 'Ration Van', 'on the way'),
      say(58, 'Dr Asha', 'responder', 'Health Team 1', 'en', 'Moghalpura', 'Moghalpura, ten more people have fever, they need medicine'),
      ack(62, 'Ambulance 108', 'done'),
      ack(66, 'Oxygen Van', 'done'),
      ack(70, 'Ration Van', 'reached'),
    ],
  },
];

export const scenarioById = (id: string) => SCENARIOS.find((s) => s.id === id);

/** Every known place, for the extraction rules. */
export const PLACES = SCENARIOS.flatMap((s) => s.places);
