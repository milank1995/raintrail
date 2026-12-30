import type { LngLat } from './types';

/** Famous rivers, each from near its source. `km` and `end` are what the route finder gives. */
export const FAMOUS: { river: string; from: string; at: LngLat; km: number; end: string }[] = [
  { river: 'Ganga', from: 'Gangotri', at: [78.9398, 30.9947], km: 2578, end: 'Bay of Bengal' },
  { river: 'Yamuna', from: 'Yamunotri', at: [78.46, 31.014], km: 2943, end: 'Bay of Bengal' },
  { river: 'Indus', from: 'Leh', at: [77.58, 34.13], km: 2666, end: 'Arabian Sea' },
  { river: 'Brahmaputra', from: 'Pasighat', at: [95.326, 28.066], km: 1287, end: 'Bay of Bengal' },
  { river: 'Godavari', from: 'Trimbak', at: [73.532, 19.934], km: 1524, end: 'Bay of Bengal' },
  { river: 'Narmada', from: 'Amarkantak', at: [81.7575, 22.6717], km: 1390, end: 'Arabian Sea' },
  { river: 'Krishna', from: 'Wai', at: [73.89, 17.953], km: 1350, end: 'Bay of Bengal' },
  { river: 'Kaveri', from: 'Talakaveri', at: [75.4917, 12.3853], km: 813, end: 'Bay of Bengal' },
  { river: 'Mahanadi', from: 'Sihawa', at: [81.93, 20.31], km: 941, end: 'Bay of Bengal' },
  { river: 'Tapi', from: 'Multai', at: [78.256, 21.774], km: 807, end: 'Arabian Sea' },
  { river: 'Chambal', from: 'Nagda', at: [75.41, 23.45], km: 2757, end: 'Bay of Bengal' },
  { river: 'Teesta', from: 'Lachung', at: [88.74, 27.69], km: 846, end: 'Bay of Bengal' },
  { river: 'Periyar', from: 'Thekkady', at: [77.2, 9.53], km: 209, end: 'Arabian Sea' },
];
