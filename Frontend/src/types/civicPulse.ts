export type PublicAlertSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
export type PublicAlertStatus = 'ACTIVE' | 'RESOLVED';

export interface PublicCivicAlert {
  id: string;
  title: string;
  description: string;
  locality: string;
  department: string;
  severity: PublicAlertSeverity;
  status: PublicAlertStatus;
  publishedAt: string;
  updatedAt: string;
  expiresAt: string | null;
  expectedRestorationAt: string | null;
}

export interface PublicCivicHotspot {
  rank: number;
  locality: string;
  incidentCount: number;
}

export interface CivicPulseData {
  alerts: PublicCivicAlert[];
  hotspots: PublicCivicHotspot[];
  reportingWindowDays: number;
  updatedAt: string;
}
