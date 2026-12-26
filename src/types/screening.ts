export type CollectionMethod = 'staff' | 'self';
export type StaffStatus = 'pending' | 'authen_completed' | 'sent_to_lab';
export type PriorScreeningStatus = 'none' | 'hpv_dna' | 'pap_smear';
export type LabResultStatus = 'pending' | 'negative' | 'positive' | 'unsatisfactory';
export type FollowUpStatus = 'not_required' | 'pending_contact' | 'contacted' | 'unreachable';

export type SignaturePoint = [number, number];
export type SignatureStroke = SignaturePoint[];

export interface ScreeningFormData {
  collectionMethod: CollectionMethod;
  collectionDate: string;
  authenCode: string;
  authenDate: string;
  clinicName: string;
  hn: string;
  staffStatus: StaffStatus;
  nationalId: string;
  fullName: string;
  previousNameHistory: string;
  phone: string;
  address: string;
  neverPregnant: boolean;
  gravida: number;
  para: number;
  abortus: number;
  living: number;
  highRiskAge15To29: boolean;
  lastChildAge: string;
  lmpDate: string;
  hormonalContraception: string;
  birthDate: string;
  age: number;
  priorScreeningStatus: PriorScreeningStatus;
  priorScreeningDate: string;
  priorScreeningDetails: string;
  patientSignatureStrokes: string;
  staffSignatureStrokes: string;
  patientSignedName: string;
  staffSignedName: string;
  labResultStatus: LabResultStatus;
  hpvGenotype: string;
  labResultDate: string;
  labResultNote: string;
  followUpStatus: FollowUpStatus;
  colposcopyDate: string;
  followUpNote: string;
}

export interface ScreeningRecord extends ScreeningFormData {
  id: string;
  submittedByUid: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ClinicSettings {
  clinicName: string;
  qrVideoTitle: string;
  qrVideoUrl: string;
  qrGuideTitle: string;
  qrGuideUrl: string;
  updatedBy?: string;
}

export interface StaffMember {
  uid: string;
  email: string;
  displayName: string;
  role: 'staff' | 'admin';
}

export type NotificationType = 'new_submission';
export type NotificationSource = 'public_form' | 'staff_entry';

export interface TeamNotification {
  id: string;
  screeningId: string;
  type: NotificationType;
  source: NotificationSource;
  customerName: string;
  clinicName: string;
  collectionMethod: CollectionMethod;
  highRiskFlag: boolean;
  message: string;
  isRead: boolean;
  readBy: string;
  createdAtMs: number;
}

export interface NotificationSettings {
  notifyOnPublicSubmit: boolean;
  notifyOnStaffEntry: boolean;
  highlightHighRisk: boolean;
  teamNotifyEmails: string;
  lineContactNote: string;
  updatedBy?: string;
}

export const FIELD_LIMITS = {
  collectionDate: 20,
  authenCode: 60,
  authenDate: 20,
  clinicName: 150,
  hn: 40,
  nationalId: 13,
  fullName: 150,
  previousNameHistory: 150,
  phone: 30,
  address: 500,
  lastChildAge: 60,
  lmpDate: 60,
  hormonalContraception: 120,
  birthDate: 10,
  priorScreeningDate: 60,
  priorScreeningDetails: 200,
  signatureStrokes: 8000,
  signedName: 150,
  hpvGenotype: 100,
  labResultDate: 20,
  labResultNote: 300,
  colposcopyDate: 20,
  followUpNote: 200,
  qrTitle: 120,
  qrUrl: 500,
  notificationMessage: 300,
  teamNotifyEmails: 500,
  lineContactNote: 200,
} as const;

export const DEFAULT_CLINIC_SETTINGS: ClinicSettings = {
  clinicName: '',
  qrVideoTitle: 'วิดีโอสาธิตการเก็บสิ่งส่งตรวจ HPV Self-sampling',
  qrVideoUrl: 'https://www.nci.go.th',
  qrGuideTitle: 'ขั้นตอนแนะนำการเก็บสิ่งส่งตรวจ HPV Self-sampling',
  qrGuideUrl: 'https://www.nhso.go.th',
};

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  notifyOnPublicSubmit: true,
  notifyOnStaffEntry: true,
  highlightHighRisk: true,
  teamNotifyEmails: '',
  lineContactNote: '',
};
