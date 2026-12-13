export type Day = '29' | '30' | '31';

export interface EventRecord {
  id: string;
  hall: string;
  booth: string;
  brand: string;
  coser: string;
  character: string;
  state: string;
  notes: string;
  source: string;
  profile: string;
  reference: string;
  photo: string;
  characterImage: string;
  photoLabel: string;
  characterImageLabel: string;
  dates: string[];
  slots: string[];
  updatedAt: string;
}

export interface Dataset {
  updated: string;
  mapUrl: string;
  events: EventRecord[];
}

export type PlaceKind = 'corp' | 'circle' | 'area' | 'pending';
export type PerkKind = 'free' | 'event' | 'photo';

export interface Place {
  id: string;
  hall: string;
  booth: string;
  /** 展示名(有中文名用中文名) */
  name: string;
  /** 主办方/日文原名,与 name 相同则为空 */
  original: string;
  kind: PlaceKind;
  entries: EventRecord[];
}
