
export interface TakwimEvent {
  date: Date;
  program: string;
  unit: string;
  catatan: string;
}

export interface ProgramActivity {
  date: Date;
  bidang: string;
  unit: string;
  program: string;
}

// Added PanitiaStatus interface to support the PanitiaStatus component
export interface PanitiaStatus {
  name: string;
  focus: string;
  status: 'Selesai' | 'Dalam Proses' | 'Perlu Tindakan';
}
