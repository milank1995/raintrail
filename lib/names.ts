/** Some names in data/ and in the map tiles are in Hindi; these are shown instead. */
export const ENGLISH: Record<string, string> = {
  'Chhoti dhaara': 'A small stream', Sindhu: 'Indus', 'Manipur nadi': 'Manipur River',
  'Bilar nadi': 'Bilar River', 'Narherl nadi': 'Narherl River',
  'Palain Nadi (Haldgadi Rao)': 'Palain River (Haldgadi Rao)', 'Tantanwa Nadi ( Baghata Nadi)': 'Tantanwa River (Baghata River)',
  'Arab Sagar': 'Arabian Sea', 'Bangal ki Khadi': 'Bay of Bengal', 'Andaman Sagar': 'Andaman Sea',
  'Kutch ka Rann': 'Rann of Kutch',
};
export const english = (name: string) => ENGLISH[name] ?? name;

export const SMALL = english('Chhoti dhaara');
export const ARABIAN = english('Arab Sagar'), BENGAL = english('Bangal ki Khadi'), ANDAMAN = english('Andaman Sagar');
export const RANN = english('Kutch ka Rann'), DESERT = 'Desert sands';

/** A river or sea inside a sentence: "the Godavari", "a small stream", "the desert sands". */
export const the = (name: string) => name === SMALL ? 'a small stream' : name === DESERT ? 'the desert sands' : `the ${name}`;
/** The same, for something already spoken of, at the start of a sentence. */
export const The = (name: string) => name === SMALL ? 'The small stream' : `The ${name}`;

/** A start that is not a town is named "Near Pune" or "This spot", which does not read well after "from". */
export const UNKNOWN = 'This spot';
export const near = (town: string) => `Near ${town}`;
export const town = (start: string) => start === UNKNOWN ? '' : start.replace(/^Near /, '');
export const from = (start: string) => start === UNKNOWN || start.startsWith('Near ') ? 'the start' : start;
