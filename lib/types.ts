export type LngLat = [number, number];
export type EventKind = 'start' | 'join' | 'town' | 'dam' | 'border' | 'end';
export interface TripEvent { km: number; name: string; note?: string; kind: EventKind; big?: boolean /* a large city */ }
export interface RiverPart { name: string; from: number; to: number }
export interface Why {
  sea: string;        // the nearer sea the drop did not reach
  nearKm: number;
  section: number[];  // height in metres from that coast to the drop
  ridge: number;      // index of the highest point in section
  sahyadri: boolean;
  coast: LngLat;
}
export interface Trip {
  name: string; end: string; endNote: string; km: number;
  path: string;       // encoded polyline, 5 decimals
  profile: number[];  // height in metres, evenly spaced along the path
  events: TripEvent[]; rivers: RiverPart[]; why: Why | null;
}
export type Town = [name: string, weight: number, lng: number, lat: number, state?: string, also?: string];
