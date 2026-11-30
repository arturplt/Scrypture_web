/**
 * Hand-written place facts for geography questions: cities and landmarks that sit in exactly one country. Written for this app from well-known,
 * uncontested facts (a city in two countries, a disputed place or a border landmark is left out). The country is a pack id (ISO code), which the
 * tests check, and the name never contains the country's own name (that would give the answer away).
 */
export const CITIES: [city: string, country: string][] = [
  ['Mumbai', 'IN'], ['Kolkata', 'IN'], ['Chennai', 'IN'], ['Istanbul', 'TR'], ['Izmir', 'TR'], ['Sao Paulo', 'BR'], ['Rio de Janeiro', 'BR'],
  ['Shanghai', 'CN'], ['Guangzhou', 'CN'], ['Shenzhen', 'CN'], ['Chengdu', 'CN'], ['Lagos', 'NG'], ['Kano', 'NG'], ['Port Harcourt', 'NG'], ['Karachi', 'PK'], ['Lahore', 'PK'],
  ['Osaka', 'JP'], ['Kyoto', 'JP'], ['Nagoya', 'JP'], ['Barcelona', 'ES'], ['Seville', 'ES'], ['Valencia', 'ES'], ['Milan', 'IT'], ['Naples', 'IT'], ['Venice', 'IT'], ['Florence', 'IT'],
  ['Munich', 'DE'], ['Hamburg', 'DE'], ['Frankfurt', 'DE'], ['Cologne', 'DE'], ['Sydney', 'AU'], ['Melbourne', 'AU'], ['Perth', 'AU'], ['Toronto', 'CA'], ['Vancouver', 'CA'], ['Montreal', 'CA'],
  ['Casablanca', 'MA'], ['Marrakesh', 'MA'], ['Dubai', 'AE'], ['Marseille', 'FR'], ['Lyon', 'FR'], ['Nice', 'FR'], ['Zurich', 'CH'], ['Geneva', 'CH'], ['Krakow', 'PL'], ['Gdansk', 'PL'], ['Wroclaw', 'PL'],
  ['Porto', 'PT'], ['Glasgow', 'GB'], ['Manchester', 'GB'], ['Birmingham', 'GB'], ['Edinburgh', 'GB'], ['Chicago', 'US'], ['Los Angeles', 'US'], ['Houston', 'US'], ['Auckland', 'NZ'],
  ['Cape Town', 'ZA'], ['Johannesburg', 'ZA'], ['Durban', 'ZA'], ['Alexandria', 'EG'], ['Mombasa', 'KE'], ['Kisumu', 'KE'], ['Timbuktu', 'ML'], ['Mandalay', 'MM'], ['Busan', 'KR'],
  ['Medellin', 'CO'], ['Guayaquil', 'EC'], ['Cusco', 'PE'], ['Valparaiso', 'CL'], ['Cordoba', 'AR'], ['Salzburg', 'AT'], ['Antwerp', 'BE'], ['Rotterdam', 'NL'], ['Gothenburg', 'SE'], ['Malmo', 'SE'],
  ['Bergen', 'NO'], ['Thessaloniki', 'GR'], ['Plovdiv', 'BG'], ['Lviv', 'UA'], ['Odesa', 'UA'], ['Kharkiv', 'UA'], ['Saint Petersburg', 'RU'], ['Novosibirsk', 'RU'], ['Brno', 'CZ'],
  ['Cluj-Napoca', 'RO'], ['Tabriz', 'IR'], ['Isfahan', 'IR'], ['Aleppo', 'SY'], ['Basra', 'IQ'], ['Jeddah', 'SA'], ['Mecca', 'SA'], ['Ho Chi Minh City', 'VN'], ['Chiang Mai', 'TH'], ['Phuket', 'TH'],
  ['Cebu City', 'PH'], ['Surabaya', 'ID'], ['Kandy', 'LK'], ['Pokhara', 'NP'], ['Almaty', 'KZ'], ['Samarkand', 'UZ'], ['Bukhara', 'UZ'], ['Tartu', 'EE'], ['Tampere', 'FI'], ['Aarhus', 'DK'],
  ['Arusha', 'TZ'], ['Oran', 'DZ'], ['Sfax', 'TN'], ['Benghazi', 'LY'],
];
/** Landmarks and natural wonders that belong to one country. */
export const LANDMARKS: [name: string, country: string][] = [
  ['Machu Picchu', 'PE'], ['Taj Mahal', 'IN'], ['the Colosseum', 'IT'], ['the Eiffel Tower', 'FR'], ['the Great Wall', 'CN'], ['Petra', 'JO'], ['Angkor Wat', 'KH'], ['Christ the Redeemer', 'BR'],
  ['the Pyramids of Giza', 'EG'], ['the Sagrada Familia', 'ES'], ['the Acropolis', 'GR'], ['Stonehenge', 'GB'], ['the Statue of Liberty', 'US'], ['the Sydney Opera House', 'AU'], ['the Burj Khalifa', 'AE'],
  ['Hagia Sophia', 'TR'], ['Chichen Itza', 'MX'], ['Mount Fuji', 'JP'], ['Table Mountain', 'ZA'], ['Mount Kilimanjaro', 'TZ'], ['Uluru', 'AU'], ['Neuschwanstein Castle', 'DE'], ['the Leaning Tower of Pisa', 'IT'],
  ['the Brandenburg Gate', 'DE'], ['the Alhambra', 'ES'], ['the Louvre', 'FR'], ['the Moai statues of Easter Island', 'CL'], ['the Cliffs of Moher', 'IE'], ['the Great Barrier Reef', 'AU'], ['the Petronas Towers', 'MY'],
  ['Borobudur', 'ID'], ['Mont Saint-Michel', 'FR'], ['the Atomium', 'BE'], ["the Giant's Causeway", 'GB'], ['the Parthenon', 'GR'], ['the Blue Mosque', 'TR'], ['the Forbidden City', 'CN'], ['Prague Castle', 'CZ'],
  ['Hallstatt', 'AT'], ['the Rialto Bridge', 'IT'], ['the Sistine Chapel', 'VA'], ["St. Peter's Basilica", 'VA'], ['the Golden Gate Bridge', 'US'], ['Angel Falls', 'VE'], ['the Galapagos Islands', 'EC'],
  ['Tower Bridge', 'GB'], ['Big Ben', 'GB'], ['the Kremlin', 'RU'], ['the Hermitage Museum', 'RU'], ['Kinkaku-ji, the Golden Pavilion', 'JP'],
];
/** Currencies that a handful of countries share, with every member listed: "name a country that uses ...". Stable ones only (the euro keeps gaining members). */
export const SHARED_CURRENCIES: [code: string, label: string][] = [['XOF', 'West African CFA franc (XOF)'], ['XAF', 'Central African CFA franc (XAF)'], ['XCD', 'East Caribbean dollar (XCD)']];
/** Countries whose currency in the data may be out of date (it adopted the euro in 2026): never asked. */
export const CURRENCY_STALE = new Set(['BG']);
