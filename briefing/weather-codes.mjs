// WMO-Wettercodes (Open-Meteo) → Text
export const WEATHER = {
  0: ['Klar', 'Klart'], 1: ['Überwiegend klar', 'Mestadels klart'], 2: ['Teilweise bewölkt', 'Växlande molnighet'], 3: ['Bedeckt', 'Mulet'],
  45: ['Nebel', 'Dimma'], 48: ['Reifnebel', 'Frostdimma'],
  51: ['Leichter Nieselregen', 'Lätt duggregn'], 53: ['Nieselregen', 'Duggregn'], 55: ['Starker Nieselregen', 'Kraftigt duggregn'],
  56: ['Gefrierender Niesel', 'Underkylt duggregn'], 57: ['Gefrierender Niesel', 'Underkylt duggregn'],
  61: ['Leichter Regen', 'Lätt regn'], 63: ['Regen', 'Regn'], 65: ['Starker Regen', 'Kraftigt regn'],
  66: ['Gefrierender Regen', 'Underkylt regn'], 67: ['Gefrierender Regen', 'Underkylt regn'],
  71: ['Leichter Schneefall', 'Lätt snöfall'], 73: ['Schneefall', 'Snöfall'], 75: ['Starker Schneefall', 'Kraftigt snöfall'], 77: ['Schneegriesel', 'Snökorn'],
  80: ['Regenschauer', 'Regnskurar'], 81: ['Regenschauer', 'Regnskurar'], 82: ['Heftige Regenschauer', 'Kraftiga regnskurar'],
  85: ['Schneeschauer', 'Snöbyar'], 86: ['Starke Schneeschauer', 'Kraftiga snöbyar'],
  95: ['Gewitter', 'Åska'], 96: ['Gewitter mit Hagel', 'Åska med hagel'], 99: ['Gewitter mit Hagel', 'Åska med hagel'],
};
export const weatherText = (code, lang) => (WEATHER[code] ?? ['–', '–'])[lang === 'sv' ? 1 : 0];
