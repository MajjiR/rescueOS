// The VoiceLink OS app registry. Each "OS" is an agent that turns spoken reports
// into structured, reviewable work for one kind of operation. RescueOS is the
// live one (it has its own full dashboard at /rescue); the others are
// prototype dashboards that play a scripted, clearly labelled simulation.

export type Level = 1 | 2 | 3; // 1 critical, 2 high, 3 routine

export type VoiceEvent = {
  who: string; // speaker / channel
  say: string; // what was heard (already transcribed)
  title: string; // structured incident / task
  place: string;
  level: Level;
  facts: string[];
  action: string; // what the officer is asked to approve
  unit?: string; // unit the action would use
};

export type OsApp = {
  slug: string;
  name: string;
  tagline: string;
  blurb: string;
  accent: string; // single accent colour per app
  status: 'live' | 'prototype';
  href: string;
  who: string; // who uses it
  noun: string; // what an item is called
  approve: string; // button wording
  units: string[];
  events: VoiceEvent[];
};

export const APPS: OsApp[] = [
  {
    slug: 'rescue', name: 'DisasterOS', status: 'live', href: '/rescue', accent: '#d92d20',
    tagline: 'Disaster response by voice',
    blurb: 'Radio calls from the field become incidents on a live map. An officer approves and dispatches.',
    who: 'Disaster response officers', noun: 'incident', approve: 'Dispatch', units: [], events: [],
  },
  {
    slug: 'police', name: 'PoliceOS', status: 'prototype', href: '/police', accent: '#1d4ed8',
    tagline: 'Dispatch and patrol by voice',
    blurb: 'Patrol radio and emergency calls become structured incidents, ranked and ready to assign.',
    who: 'Control-room dispatchers', noun: 'incident', approve: 'Assign unit',
    units: ['Patrol 12', 'Patrol 7', 'Patrol 21', 'Traffic 3', 'Supervisor 1'],
    events: [
      { who: 'Patrol 12', say: 'Two-vehicle collision at the Ring Road flyover, one driver trapped, traffic fully blocked.', title: 'Road collision, driver trapped', place: 'Ring Road flyover', level: 1, facts: ['2 vehicles', '1 trapped', 'Road blocked'], action: 'Assign Traffic 3 and request ambulance', unit: 'Traffic 3' },
      { who: 'Caller', say: 'Someone is breaking the shutter of the jewellery shop on Market Street, I can hear it from my flat.', title: 'Break-in in progress', place: 'Market Street', level: 1, facts: ['Shop shutter', 'In progress', 'Caller nearby'], action: 'Assign nearest patrol', unit: 'Patrol 7' },
      { who: 'Patrol 21', say: 'Crowd of about two hundred outside the stadium gate, peaceful but growing, need more hands on crowd control.', title: 'Crowd building at stadium gate', place: 'Stadium gate B', level: 2, facts: ['~200 people', 'Peaceful', 'Growing'], action: 'Send supervisor to assess', unit: 'Supervisor 1' },
      { who: 'Caller', say: 'My neighbour has been shouting for an hour, I think there is a fight inside the house.', title: 'Possible domestic disturbance', place: 'Sector 9, house 14', level: 2, facts: ['Ongoing 1 hr', 'Residence', 'Caller anonymous'], action: 'Assign patrol for welfare check', unit: 'Patrol 12' },
      { who: 'Traffic 3', say: 'Signal is down at the railway crossing, I am directing traffic by hand.', title: 'Signal failure at crossing', place: 'Railway crossing', level: 3, facts: ['Signal down', 'Manual control'], action: 'Notify signals team' },
      { who: 'Patrol 7', say: 'Lost child found near the bus stand, a girl about six, she is calm and with me.', title: 'Lost child found', place: 'Bus stand', level: 3, facts: ['Girl, ~6', 'Safe', 'With patrol'], action: 'Log and contact guardians', unit: 'Patrol 7' },
    ],
  },
  {
    slug: 'fire', name: 'FireOS', status: 'prototype', href: '/fire', accent: '#ef6820',
    tagline: 'Fire and hazard response by voice',
    blurb: 'Fire calls and crew radio become incident cards with hazards and the right engine suggested.',
    who: 'Fire control-room officers', noun: 'call-out', approve: 'Dispatch engine',
    units: ['Engine 1', 'Engine 4', 'Ladder 2', 'Rescue 1', 'Tanker 3'],
    events: [
      { who: 'Caller', say: 'Smoke is coming out of the third floor of the textile warehouse on Mill Road, people are still inside.', title: 'Warehouse fire, people inside', place: 'Mill Road warehouse', level: 1, facts: ['3rd floor', 'People inside', 'Heavy smoke'], action: 'Dispatch Engine 1 and Ladder 2', unit: 'Ladder 2' },
      { who: 'Engine 4', say: 'On scene at the apartment fire, flames contained to one flat, residents are out, need a second hose line.', title: 'Apartment fire contained to one flat', place: 'Lake View apartments', level: 2, facts: ['1 flat', 'Residents out', 'Needs 2nd hose'], action: 'Send Tanker 3 for water', unit: 'Tanker 3' },
      { who: 'Caller', say: 'There is a gas smell all along the lane near the school, my eyes are burning.', title: 'Gas leak near school', place: 'School Lane', level: 1, facts: ['Gas smell', 'Near school', 'Eye irritation'], action: 'Dispatch Rescue 1 and evacuate lane', unit: 'Rescue 1' },
      { who: 'Ladder 2', say: 'Fire is out, we are overhauling the roof, no injuries.', title: 'Warehouse fire knocked down', place: 'Mill Road warehouse', level: 3, facts: ['Fire out', 'No injuries'], action: 'Log and stand down second engine' },
      { who: 'Caller', say: 'A tree has fallen on the power line outside my house and the wire is sparking.', title: 'Live wire on fallen tree', place: 'Green Park, lane 3', level: 2, facts: ['Sparking wire', 'Tree down'], action: 'Notify utility and send Engine 4', unit: 'Engine 4' },
      { who: 'Rescue 1', say: 'Cylinder has been isolated, the lane is clear to reopen.', title: 'Gas leak isolated', place: 'School Lane', level: 3, facts: ['Cylinder isolated', 'Lane clear'], action: 'Log and reopen lane' },
    ],
  },
  {
    slug: 'event', name: 'EventOS', status: 'prototype', href: '/event', accent: '#7c3aed',
    tagline: 'Live event operations by voice',
    blurb: 'Crew radio from a venue becomes a live task board: issues, owners and who is free to help.',
    who: 'Event and venue managers', noun: 'task', approve: 'Assign crew',
    units: ['Gate team', 'Stage crew', 'Medics', 'Security', 'Hospitality'],
    events: [
      { who: 'Gate team', say: 'Queue at Gate A is around four hundred people, scanners are slow, need two more hands.', title: 'Long queue at Gate A', place: 'Gate A', level: 2, facts: ['~400 waiting', 'Scanners slow'], action: 'Move two from Hospitality', unit: 'Hospitality' },
      { who: 'Stage crew', say: 'The lead mic on stage two is cutting out, we need a spare wireless before the keynote.', title: 'Mic failing before keynote', place: 'Stage 2', level: 1, facts: ['Keynote soon', 'Spare needed'], action: 'Send spare mic from stores', unit: 'Stage crew' },
      { who: 'Medics', say: 'A guest has fainted near the food court, she is awake and drinking water, no ambulance needed.', title: 'Guest fainted, stable', place: 'Food court', level: 2, facts: ['Awake', 'Stable', 'No ambulance'], action: 'Keep medic with guest', unit: 'Medics' },
      { who: 'Security', say: 'Someone is selling tickets outside Gate C, I have asked them to move on.', title: 'Unofficial ticket sale', place: 'Gate C', level: 3, facts: ['Moved on', 'Gate C'], action: 'Log and add a patrol', unit: 'Security' },
      { who: 'Hospitality', say: 'We are out of water at the green room and the speakers are arriving.', title: 'Green room out of water', place: 'Green room', level: 2, facts: ['No water', 'Speakers arriving'], action: 'Restock now', unit: 'Hospitality' },
      { who: 'Gate team', say: 'Queue is back under fifty, scanners are fine now.', title: 'Gate A queue cleared', place: 'Gate A', level: 3, facts: ['< 50 waiting'], action: 'Return crew to posts' },
    ],
  },
  {
    slug: 'industry', name: 'IndustryOS', status: 'prototype', href: '/industry', accent: '#0e7490',
    tagline: 'Plant floor operations by voice',
    blurb: 'Supervisors report faults and safety issues by voice. They become work orders with severity and owner.',
    who: 'Plant supervisors and maintenance leads', noun: 'work order', approve: 'Create work order',
    units: ['Maintenance A', 'Maintenance B', 'Electrical', 'Safety officer', 'Quality'],
    events: [
      { who: 'Line 3', say: 'Press two is making a grinding noise and the oil temperature is climbing, I am stopping the line.', title: 'Press 2 overheating, line stopped', place: 'Line 3, Press 2', level: 1, facts: ['Grinding noise', 'Oil temp rising', 'Line stopped'], action: 'Maintenance A to inspect now', unit: 'Maintenance A' },
      { who: 'Packing', say: 'Forklift near the loading bay had a close call with a worker, nobody hurt.', title: 'Near miss at loading bay', place: 'Loading bay', level: 2, facts: ['Near miss', 'No injury', 'Forklift'], action: 'Safety officer to review', unit: 'Safety officer' },
      { who: 'Line 1', say: 'The conveyor belt is drifting to the left and scraping the guard.', title: 'Conveyor belt misaligned', place: 'Line 1', level: 3, facts: ['Drifting left', 'Scraping guard'], action: 'Schedule alignment at shift end', unit: 'Maintenance B' },
      { who: 'Paint shop', say: 'Batch forty-two has colour variation across the panels, I need quality to look at it before it ships.', title: 'Colour variation in batch 42', place: 'Paint shop', level: 2, facts: ['Batch 42', 'Colour variance', 'Hold shipment'], action: 'Hold batch, Quality to inspect', unit: 'Quality' },
      { who: 'Utilities', say: 'Compressor pressure dropped below the minimum twice in ten minutes.', title: 'Compressor pressure dips', place: 'Utility room', level: 2, facts: ['2 dips in 10 min', 'Below minimum'], action: 'Electrical to check supply', unit: 'Electrical' },
      { who: 'Line 3', say: 'Press two is cooled down and running at normal temperature again.', title: 'Press 2 back to normal', place: 'Line 3, Press 2', level: 3, facts: ['Temp normal'], action: 'Restart line and log' },
    ],
  },
  {
    slug: 'mine', name: 'MineOS', status: 'prototype', href: '/mine', accent: '#a16207',
    tagline: 'Underground and surface mining by voice',
    blurb: 'Shift reports from the face and haul roads become a safety and production log, with hazards flagged first.',
    who: 'Mine shift supervisors and safety officers', noun: 'report', approve: 'Escalate',
    units: ['Shift lead', 'Blast crew', 'Ventilation', 'Rescue team', 'Haulage'],
    events: [
      { who: 'Level 3', say: 'Methane reading is climbing at the east heading, point eight percent and rising, I am pulling the crew back.', title: 'Methane rising at east heading', place: 'Level 3, east heading', level: 1, facts: ['0.8% and rising', 'Crew withdrawn'], action: 'Ventilation to boost airflow, hold entry', unit: 'Ventilation' },
      { who: 'Haulage', say: 'Part of the haul road has slumped after the rain, trucks are stopped before the bend.', title: 'Haul road slump', place: 'Haul road, bend 4', level: 2, facts: ['After rain', 'Trucks stopped'], action: 'Survey and reroute trucks', unit: 'Haulage' },
      { who: 'Blast crew', say: 'Misfire on hole twelve, we are holding the area and waiting for the shot-firer.', title: 'Misfire on hole 12', place: 'Bench 2', level: 1, facts: ['Hole 12', 'Area held'], action: 'Cordon bench, shot-firer on the way', unit: 'Blast crew' },
      { who: 'Level 2', say: 'Roof bolting finished on the south drive, all bolts torqued and tested.', title: 'Roof bolting complete', place: 'Level 2, south drive', level: 3, facts: ['All torqued', 'Tested'], action: 'Log and reopen drive' },
      { who: 'Shift lead', say: 'One worker reports dizziness near the pump station, he is out in fresh air now.', title: 'Worker dizzy near pump station', place: 'Pump station', level: 2, facts: ['1 worker', 'In fresh air'], action: 'Send rescue team to check gas', unit: 'Rescue team' },
      { who: 'Level 3', say: 'Methane is back to point two, within limit, we can re-enter.', title: 'Methane back within limit', place: 'Level 3, east heading', level: 3, facts: ['0.2%', 'Within limit'], action: 'Approve re-entry' },
    ],
  },
];

export const bySlug = (slug: string) => APPS.find((a) => a.slug === slug);
export const LEVEL_LABEL: Record<Level, string> = { 1: 'Critical', 2: 'High', 3: 'Routine' };
