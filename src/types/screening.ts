export type CollectionMethod = 'staff' | 'self';
export type StaffStatus = 'pending' | 'authen_completed' | 'sent_to_lab';
export type PriorScreeningStatus = 'none' | 'hpv_dna' | 'pap_smear';
export type LabResultStatus = 'pending' | 'negative' | 'positive' | 'unsatisfactory';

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
  qrTitle: 120,
  qrUrl: 500,
} as const;

export const DEFAULT_CLINIC_SETTINGS: ClinicSettings = {
  clinicName: '',
  qrVideoTitle: 'วิดีโอสาธิตการเก็บสิ่งส่งตรวจ HPV Self-sampling',
  qrVideoUrl: 'https://www.nci.go.th',
  qrGuideTitle: 'ขั้นตอนแนะนำการเก็บสิ่งส่งตรวจ HPV Self-sampling',
  qrGuideUrl: 'https://www.nhso.go.th',
};
