export type Lang = 'en' | 'hi' | 'te';
export type Need = 'medical' | 'food' | 'water' | 'boat' | 'rescue' | 'shelter';
export type Urgency = 'critical' | 'high' | 'medium' | 'low';
export type FieldKey = 'landmark' | 'people' | 'needs' | 'blocked' | 'urgency';

export type Fields = {
  landmark: string | null;
  people: number | null;
  needs: Need[];
  blocked: string[];
  urgency: Urgency;
};

/** What the phone sends once the speaker has said "yes" to the read-back. */
export type ReportInput = {
  clientId: string; // made on the phone, so a retried sync never duplicates
  createdAt: number;
  transcript: string;
  corrections?: string[];
  lang: Lang;
  fields: Fields;
};

export type Report = ReportInput & { id: string; receivedAt: number; incidentId: string };

export type Incident = {
  id: string;
  reportIds: string[];
  fields: Fields; // combined from its reports
  priority: 1 | 2 | 3 | 4;
  placeId: string | null;
  dupOf: string | null; // likely duplicate of this incident, waiting for the officer
  createdAt: number;
};

export type AckStatus = 'dispatched' | 'received' | 'on the way' | 'reached' | 'done';

export type Dispatch = {
  id: string;
  teamId: string;
  incidentId: string;
  instruction: string;
  status: AckStatus;
  createdAt: number;
  updatedAt: number;
};

export type Team = { id: string; name: string; x: number; y: number; status: AckStatus | 'idle' };

export type LaneState = 'blocked' | 'checked' | 'unchecked';

export type Snapshot = {
  reports: Report[];
  incidents: Incident[];
  dispatches: Dispatch[];
  teams: Team[];
  lanes: Record<string, LaneState>;
  counters: {
    criticalSurvivors: number;
    medical: number;
    food: number;
    water: number;
    blockedLanes: number;
    uncheckedLanes: number;
  };
  phoneUrls: string[];
};
