export type SectorId =
  | 'hospital'
  | 'pharmacy'
  | 'household'
  | 'station'
  | 'market'
  | 'workshop'
  | 'electronics';

export type HazardClassId =
  | 'sharps'
  | 'infectious'
  | 'chemical'
  | 'battery'
  | 'glass'
  | 'flammable'
  | 'general';

export type ContainerStatus =
  | 'ISSUED'
  | 'DISPOSED'
  | 'COLLECTED'
  | 'VERIFIED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'SENT_BACK'
  | 'ON_HOLD'
  | 'RECEIVED';

export type LanguageCode = 'en' | 'hi' | 'kn' | 'icon';

export interface SectorProfile {
  id: SectorId;
  name: string;
  shortName: string;
  issuerRole: string;
  handlerRole: string;
  endPoint: string;
  contextId: string;
  items: WasteItemRule[];
}

export interface WasteItemRule {
  id: string;
  name: string;
  hazardClass: HazardClassId;
  reason: string;
  confidence: number; // 0.0 - 1.0
  isSharp?: boolean;
}

export interface HazardClassMeta {
  id: HazardClassId;
  label: string;
  biomedicalCategory?: string;
  colorName: string;
  bgHex: string;
  textHex: string;
  borderHex: string;
  icon: string;
  warning: Record<Exclude<LanguageCode, 'icon'>, string>;
}

export interface CoverRecord {
  coverId: string;
  hazardClass: HazardClassId;
  contextId: SectorId;
  issuerId: string;
  issuerName: string;
  site: string;
  item: string;
  createdAt: string;
  status: ContainerStatus;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  approvalToken?: string;
  approvalStatus: 'NONE' | 'ACTIVE' | 'REVOKED' | 'USED';
  loopCount: number;
  sendBackReason?: string;
  receivedBy?: string;
  receivedAt?: string;
}

export interface AuditEvent {
  eventId: string;
  personName: string;
  supervisorName: string;
  stage: string;
  action: string;
  targetId: string;
  site: string;
  timestamp: string;
  result: 'OK' | 'ALERT' | 'REJECTED' | 'ESCALATED';
  offlineQueued?: boolean;
}

export interface AlertRecord {
  id: string;
  type:
    | 'SHARPS_WRONG_BIN'
    | 'HIDDEN_HAZARD'
    | 'LOW_CONFIDENCE'
    | 'MISSING_QR_AT_GATE'
    | 'DOUBLE_SEND_BACK'
    | 'SIMULATED_BIN_FULL'
    | 'REFUSED_MEDICAL_COMMUNITY';
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  site: string;
  targetId: string;
  description: string;
  time: string;
  status: 'OPEN' | 'ACKNOWLEDGED';
}

export interface SupervisorRecord {
  id: string;
  name: string;
  level: string;
  site: string;
  status: 'ACTIVE' | 'ON_DUTY';
  teamMembers: string[];
}
