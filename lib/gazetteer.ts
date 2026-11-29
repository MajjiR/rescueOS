// Demo gazetteer: a made-up neighbourhood on a 100 x 70 schematic grid.
// Replace with real lanes (and lat/lng) for a real deployment.

export type Place = {
  id: string;
  name: string;
  aliases: string[]; // how people say it, in any language or script
  line: [[number, number], [number, number]];
};

export const PLACES: Place[] = [
  {
    id: 'temple-street',
    name: 'Temple Street',
    aliases: ['temple street', 'temple road', 'mandir gali', 'mandir street', 'gudi veedhi', 'टेंपल स्ट्रीट', 'मंदिर गली', 'मंदिर स्ट्रीट', 'గుడి వీధి', 'టెంపుల్ స్ట్రీట్'],
    line: [[15, 20], [45, 20]],
  },
  {
    id: 'school-lane',
    name: 'School Lane',
    aliases: ['school lane', 'school gali', 'school street', 'badi veedhi', 'स्कूल लेन', 'स्कूल गली', 'స్కూల్ లేన్', 'బడి వీధి', 'స్కూల్ వీధి'],
    line: [[45, 20], [45, 38]],
  },
  {
    id: 'market-road',
    name: 'Market Road',
    aliases: ['market road', 'bazaar road', 'bazar road', 'मार्केट रोड', 'बाज़ार रोड', 'बाजार रोड', 'మార్కెట్ రోడ్', 'మార్కెట్ రోడ్డు', 'బజార్ రోడ్డు'],
    line: [[15, 38], [75, 38]],
  },
  {
    id: 'hospital-road',
    name: 'Hospital Road',
    aliases: ['hospital road', 'aspatal road', 'हॉस्पिटल रोड', 'अस्पताल रोड', 'హాస్పిటల్ రోడ్', 'హాస్పిటల్ రోడ్డు', 'ఆసుపత్రి రోడ్డు'],
    line: [[60, 8], [75, 38]],
  },
  {
    id: 'gandhi-nagar',
    name: 'Gandhi Nagar',
    aliases: ['gandhi nagar', 'gandhinagar', 'गांधी नगर', 'गाँधी नगर', 'గాంధీ నగర్', 'గాంధీనగర్'],
    line: [[10, 8], [40, 8]],
  },
  {
    id: 'church-lane',
    name: 'Church Lane',
    aliases: ['church lane', 'church street', 'चर्च लेन', 'చర్చి లేన్', 'చర్చ్ లేన్', 'చర్చి వీధి'],
    line: [[68, 14], [94, 14]],
  },
  {
    id: 'bus-stand-road',
    name: 'Bus Stand Road',
    aliases: ['bus stand road', 'bus stand', 'bus station road', 'बस स्टैंड रोड', 'बस स्टैंड', 'బస్ స్టాండ్ రోడ్డు', 'బస్ స్టాండ్', 'బస్టాండ్'],
    line: [[75, 38], [75, 56]],
  },
  {
    id: 'station-road',
    name: 'Station Road',
    aliases: ['station road', 'railway station road', 'स्टेशन रोड', 'స్టేషన్ రోడ్', 'స్టేషన్ రోడ్డు'],
    line: [[75, 56], [96, 56]],
  },
  {
    id: 'bridge-road',
    name: 'Bridge Road',
    aliases: ['bridge road', 'pul road', 'ब्रिज रोड', 'पुल रोड', 'బ్రిడ్జ్ రోడ్', 'బ్రిడ్జి రోడ్డు', 'వంతెన రోడ్డు'],
    line: [[5, 60], [15, 38]],
  },
  {
    id: 'canal-street',
    name: 'Canal Street',
    aliases: ['canal street', 'canal road', 'nahar road', 'kaluva veedhi', 'कैनाल स्ट्रीट', 'नहर रोड', 'కెనాల్ స్ట్రీట్', 'కాలువ వీధి', 'కాలువ రోడ్డు'],
    line: [[20, 62], [75, 56]],
  },
];

export const placeByName = (name: string | null) =>
  name ? PLACES.find((p) => p.name.toLowerCase() === name.toLowerCase()) ?? null : null;

export const midpoint = (p: Place): [number, number] => [
  (p.line[0][0] + p.line[1][0]) / 2,
  (p.line[0][1] + p.line[1][1]) / 2,
];
