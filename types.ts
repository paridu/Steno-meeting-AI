
export interface TranscriptSegment {
  speaker: string;
  text: string;
}

export interface SpeakerInfo {
  name: string;
  contribution: string;
}

export interface MeetingSummary {
  overview: string;
  keyPoints: string[];
  actionItems: string[];
  sentiment: string;
  speakers: SpeakerInfo[];
}

export interface Meeting {
  id: string;
  title: string;
  date: number;
  duration: number;
  transcript: TranscriptSegment[];
  summary: MeetingSummary;
  audioBlobUrl?: string;
}

export enum AppState {
  IDLE = 'IDLE',
  RECORDING = 'RECORDING',
  PROCESSING = 'PROCESSING',
  VIEWING = 'VIEWING'
}
