// Adds to every town in public/towns.json its state and other names people search by, and
// adds well known places that the town list does not have. Run: npm run towns
import fs from 'node:fs';
const file = f => new URL(`../public/${f}`, import.meta.url);
const towns = JSON.parse(fs.readFileSync(file('towns.json')).toString()).map(t => t.slice(0, 4));
const shapes = JSON.parse(fs.readFileSync(file('states.json')).toString()).features.map(f => f.geometry.coordinates);
// states.json holds the outlines in this order
const STATES = ['Andaman and Nicobar', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli', 'Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Lakshadweep', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
const inside = (p, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const away = (p, ring) => Math.min(...ring.map(q => Math.hypot((q[0] - p[0]) * 0.93, q[1] - p[1])));
function state(p) {
  // the small territories lie inside larger states, so they are asked first
  const order = [5, 7, 8, 9, 26, ...STATES.keys()];
  let i = order.find(k => shapes[k].some(r => inside(p, r)));
  if (i === undefined) i = shapes.map((s, k) => [Math.min(...s.map(r => away(p, r))), k]).sort((a, b) => a[0] - b[0])[0][1];
  // the outlines are older than the split of Ladakh
  return i === 14 && ((p[0] > 75.9 && p[1] > 34.2) || (p[0] > 76.35 && p[1] > 33)) ? 'Ladakh' : STATES[i];
}
const ALSO = {
  Bengaluru: 'Bangalore', Mumbai: 'Bombay', Chennai: 'Madras', Kolkata: 'Calcutta', Prayagraj: 'Allahabad', Gurugram: 'Gurgaon', Vadodara: 'Baroda', Varanasi: 'Banaras, Kashi', Kochi: 'Cochin',
  Thiruvananthapuram: 'Trivandrum', Kozhikode: 'Calicut', Mysuru: 'Mysore', Mangaluru: 'Mangalore', Hubballi: 'Hubli', Belagavi: 'Belgaum', Kalaburagi: 'Gulbarga', Ballari: 'Bellary', Shivamogga: 'Shimoga', Tumakuru: 'Tumkur',
  Vijayapura: 'Bijapur', Visakhapatnam: 'Vizag', Puducherry: 'Pondicherry', Kanniyakumari: 'Kanyakumari', Ooty: 'Udhagamandalam', Tiruchirappalli: 'Trichy', Thoothukudi: 'Tuticorin', Thanjavur: 'Tanjore', Alappuzha: 'Alleppey', Kollam: 'Quilon',
  Thrissur: 'Trichur', Palakkad: 'Palghat', Kannur: 'Cannanore', Madikeri: 'Coorg, Kodagu', Trimbak: 'Trimbakeshwar', Panaji: 'Panjim, Goa', Nashik: 'Nasik', Guwahati: 'Gauhati', Shimla: 'Simla', Cherrapunji: 'Sohra', Vrindavan: 'Vrindaban',
  Kanpur: 'Cawnpore', Rameswaram: 'Rameshwaram', Vijayawada: 'Bezawada', Rajamahendravaram: 'Rajahmundry', Nagapattinam: 'Negapatam', Aurangabad: 'Chhatrapati Sambhajinagar', Osmanabad: 'Dharashiv', Ahmednagar: 'Ahilyanagar', Ahmadnagar: 'Ahmednagar, Ahilyanagar', Chanda: 'Chandrapur', Narmadapuram: 'Hoshangabad', Hoshangabad: 'Narmadapuram',
};
const FIX = { Daman: 'Daman and Diu', Diu: 'Daman and Diu' }; // too small for the outline
const ONLY = { Aurangabad: 'Maharashtra' }; // the other name belongs to this one alone
const PLACES = [
  ['Ayodhya', 26.7956, 82.1943], ['Lonavala', 18.7481, 73.4072], ['Kedarnath', 30.7346, 79.0669], ['Badrinath', 30.7433, 79.4938], ['Gangotri', 30.9947, 78.9398], ['Yamunotri', 31.014, 78.46], ['Somnath', 20.888, 70.4013],
  ['Amarkantak', 22.6717, 81.7575], ['Khajuraho', 24.8318, 79.9199], ['Ajanta Caves', 20.5519, 75.7033], ['Ellora Caves', 20.0268, 75.1771], ['Sabarimala', 9.4346, 77.0814], ['Vaishno Devi', 33.0308, 74.949],
  ['Gulmarg', 34.0484, 74.3805], ['Pahalgam', 34.0161, 75.315], ['Sonamarg', 34.3032, 75.2931], ['Auli', 30.5286, 79.5669], ['Kasol', 32.01, 77.315], ['Kaza', 32.2276, 78.071], ['McLeod Ganj', 32.2426, 76.3213],
  ['Mahabalipuram', 12.6208, 80.1945], ['Gokarna', 14.5479, 74.3188], ['Bhimashankar', 19.072, 73.5358], ['Talakaveri', 12.3853, 75.4917], ['Pachmarhi', 22.4674, 78.4346], ['Omkareshwar', 22.2456, 76.151], ['Sanchi', 23.4794, 77.7398],
  ['Nalanda', 25.1357, 85.4438], ['Kaziranga', 26.5775, 93.1711], ['Ziro', 27.5449, 93.8197], ['Dawki', 25.1867, 92.0186], ['Konark', 19.8876, 86.0945], ['Statue of Unity', 21.838, 73.7191], ['Gir National Park', 21.1243, 70.8242],
];
const seen = new Set(towns.map(t => t[0].toLowerCase()));
for (const [n, lat, lng] of PLACES) if (!seen.has(n.toLowerCase())) towns.push([n, 4.4, lng, lat]);
const out = towns.map(([n, w, lng, lat]) => {
  const s = FIX[n] ?? state([lng, lat]), also = ALSO[n] && (!ONLY[n] || ONLY[n] === s) ? [ALSO[n]] : [];
  return [n, w, lng, lat, s, ...also];
});
// two towns of one name in one state: say which larger town is near
const twins = new Map();
for (const t of out) twins.set(t[0] + t[4], (twins.get(t[0] + t[4]) ?? 0) + 1);
const big = out.filter(t => t[1] >= 5);
for (const t of out) if (twins.get(t[0] + t[4]) > 1) {
  const near = big.filter(b => b[0] !== t[0]).map(b => [Math.hypot((b[2] - t[2]) * 0.93, b[3] - t[3]), b[0]]).sort((a, b) => a[0] - b[0])[0][1];
  t.twin = `${t[4]}, near ${near}`;
}
for (const t of out) if (t.twin) { t[4] = t.twin; delete t.twin; }
fs.writeFileSync(file('towns.json'), JSON.stringify(out));
console.log(`${out.length} places in ${new Set(out.map(t => t[4])).size} states, ${out.filter(t => t[5]).length} with another name`);
