import { localHour, sunElevation, type LatLon } from './geo.ts'
import { MACHINE, type Fist } from './morse.ts'

export const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]
export const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo)

// area: the call-area digits that fit that city ('' or none: any). sfx: first letters of the suffix, where they give the province too
type Place = [qth: string, lat: number, lon: number, area?: string, sfx?: string]
type Region = { pfx: string[]; w: number; names: string; places: Place[] }

const EN = 'JOHN BOB MIKE TOM JIM DAVE BILL STEVE RON GARY ED AL JOE RAY PAUL MARK RICH DAN KEN SCOTT JEFF BRIAN TIM GREG DOUG LARRY JERRY DON RICK SUE MARY'
const UK = 'GEOFF NIGEL IAN DAVE JOHN PETE COLIN STEVE ALAN TREVOR KEITH ROGER BRIAN GRAHAM TONY DEREK MARTIN NEIL BARRY CLIVE SIMON ROB CHRIS PHIL ROY LES STUART JANET'
const RUS = 'IVAN OLEG SERGEI ALEX VLAD YURI DIMA IGOR ANDREY NIKOLAI VICTOR BORIS ANATOLY MIKHAIL PAVEL ROMAN GENNADY VALERY VASILY EVGENY KONSTANTIN MAXIM OLGA'
// w: rough share of CW activity
export const REGIONS: Region[] = [
  {
    pfx: ['K', 'W', 'N', 'AA', 'KD', 'KE', 'KB', 'WA', 'WB', 'AC'],
    w: 30,
    names: `${EN} CHUCK HANK WALT FRED CARL GLENN WAYNE DALE RANDY DENNIS ROGER BRUCE PHIL CRAIG ERIC KEVIN TERRY STAN MARV GENE BUD CLIFF NORM HOWARD CAROL LINDA NANCY BARB`,
    places: [
      ['BOSTON', 42.4, -71.1, '1'], ['MAINE', 44.8, -69.2, '1'], ['HARTFORD', 41.8, -72.7, '1'], ['VERMONT', 44.3, -72.6, '1'], ['CONCORD', 43.2, -71.5, '1'], ['PROVIDENCE', 41.8, -71.4, '1'],
      ['BUFFALO', 42.9, -78.9, '2'], ['ALBANY', 42.7, -73.8, '2'], ['NEW YORK', 40.7, -74, '2'], ['ROCHESTER', 43.2, -77.6, '2'], ['SYRACUSE', 43, -76.1, '2'], ['NEW JERSEY', 40.2, -74.7, '2'],
      ['PITTSBURGH', 40.4, -80, '3'], ['BALTIMORE', 39.3, -76.6, '3'], ['PHILADELPHIA', 40, -75.2, '3'], ['DELAWARE', 39.2, -75.5, '3'], ['ERIE', 42.1, -80.1, '3'],
      ['ATLANTA', 33.7, -84.4, '4'], ['RALEIGH', 35.8, -78.6, '4'], ['TAMPA', 27.9, -82.5, '4'], ['MIAMI', 25.8, -80.2, '4'], ['ORLANDO', 28.5, -81.4, '4'], ['NASHVILLE', 36.2, -86.8, '4'],
      ['RICHMOND', 37.5, -77.4, '4'], ['CHARLOTTE', 35.2, -80.8, '4'], ['HUNTSVILLE', 34.7, -86.6, '4'], ['KENTUCKY', 38, -84.5, '4'],
      ['TEXAS', 32.8, -96.8, '5'], ['OKLAHOMA', 35.5, -97.5, '5'], ['HOUSTON', 29.8, -95.4, '5'], ['AUSTIN', 30.3, -97.7, '5'], ['NEW ORLEANS', 30, -90.1, '5'], ['LITTLE ROCK', 34.7, -92.3, '5'],
      ['ALBUQUERQUE', 35.1, -106.6, '5'], ['JACKSON', 32.3, -90.2, '5'],
      ['FRESNO', 36.7, -119.8, '6'], ['OAKLAND', 37.8, -122.3, '6'], ['LOS ANGELES', 34.1, -118.2, '6'], ['SAN DIEGO', 32.7, -117.2, '6'], ['SACRAMENTO', 38.6, -121.5, '6'], ['SAN JOSE', 37.3, -121.9, '6'],
      ['SEATTLE', 47.6, -122.3, '7'], ['PHOENIX', 33.4, -112, '7'], ['PORTLAND', 45.5, -122.7, '7'], ['SPOKANE', 47.7, -117.4, '7'], ['BOISE', 43.6, -116.2, '7'], ['SALT LAKE', 40.8, -111.9, '7'],
      ['LAS VEGAS', 36.2, -115.1, '7'], ['TUCSON', 32.2, -111, '7'], ['MONTANA', 46.6, -112, '7'], ['WYOMING', 42.8, -106.3, '7'],
      ['OHIO', 40, -83, '8'], ['DETROIT', 42.3, -83, '8'], ['CLEVELAND', 41.5, -81.7, '8'], ['CINCINNATI', 39.1, -84.5, '8'], ['DAYTON', 39.8, -84.2, '8'], ['GRAND RAPIDS', 43, -85.7, '8'], ['CHARLESTON', 38.3, -81.6, '8'],
      ['CHICAGO', 41.9, -87.6, '9'], ['INDIANA', 39.8, -86.2, '9'], ['MILWAUKEE', 43, -87.9, '9'], ['MADISON', 43.1, -89.4, '9'], ['PEORIA', 40.7, -89.6, '9'], ['FORT WAYNE', 41.1, -85.1, '9'],
      ['DENVER', 39.7, -105, '0'], ['IOWA', 41.6, -93.6, '0'], ['ST LOUIS', 38.6, -90.2, '0'], ['KANSAS', 37.7, -97.3, '0'], ['MINNEAPOLIS', 45, -93.3, '0'], ['OMAHA', 41.3, -96, '0'], ['FARGO', 46.9, -96.8, '0'], ['SOUTH DAKOTA', 43.5, -96.7, '0'],
    ],
  },
  {
    pfx: ['VE', 'VA'],
    w: 3.2,
    names: `${EN} GORD WAYNE BRUCE KEITH GLEN IAN NEIL STU`,
    places: [
      ['TORONTO', 43.7, -79.4, '3'], ['HALIFAX', 44.6, -63.6, '1'], ['OTTAWA', 45.4, -75.7, '3'], ['HAMILTON', 43.3, -79.9, '3'], ['LONDON', 43, -81.2, '3'], ['SUDBURY', 46.5, -81, '3'], ['THUNDER BAY', 48.4, -89.2, '3'],
      ['WINNIPEG', 49.9, -97.1, '4'], ['REGINA', 50.4, -104.6, '5'], ['SASKATOON', 52.1, -106.7, '5'], ['CALGARY', 51, -114.1, '6'], ['EDMONTON', 53.5, -113.5, '6'],
      ['VANCOUVER', 49.3, -123.1, '7'], ['VICTORIA', 48.4, -123.4, '7'], ['KELOWNA', 49.9, -119.5, '7'],
    ],
  },
  {
    pfx: ['VE', 'VA'],
    w: 0.8,
    names: 'LUC PIERRE JEAN MICHEL ANDRE GILLES YVON REAL GUY MARIO SERGE NORMAND CLAUDE DENIS RICHARD SYLVAIN YVES RENE',
    places: [['MONTREAL', 45.5, -73.6, '2'], ['QUEBEC', 46.8, -71.2, '2'], ['LAVAL', 45.6, -73.7, '2'], ['GATINEAU', 45.5, -75.7, '2'], ['SHERBROOKE', 45.4, -71.9, '2'], ['SAGUENAY', 48.4, -71.1, '2'], ['RIMOUSKI', 48.4, -68.5, '2']],
  },
  {
    pfx: ['XE'],
    w: 0.5,
    names: 'PACO JOSE LUIS JUAN MIGUEL CARLOS JORGE RAUL HECTOR ALFREDO ARTURO JAVIER PEDRO RAMON MARIO SERGIO OSCAR PEPE',
    places: [
      ['MEXICO CITY', 19.4, -99.1, '1'], ['GUADALAJARA', 20.7, -103.3, '1'], ['PUEBLA', 19, -98.2, '1'], ['QUERETARO', 20.6, -100.4, '1'], ['MORELIA', 19.7, -101.2, '1'], ['VERACRUZ', 19.2, -96.1, '1'],
      ['MONTERREY', 25.7, -100.3, '2'], ['TIJUANA', 32.5, -117, '2'], ['CHIHUAHUA', 28.6, -106.1, '2'], ['HERMOSILLO', 29.1, -111, '2'], ['DURANGO', 24, -104.7, '2'],
      ['MERIDA', 21, -89.6, '3'], ['OAXACA', 17.1, -96.7, '3'], ['CANCUN', 21.2, -86.8, '3'],
    ],
  },
  {
    pfx: ['G', 'M', '2E'],
    w: 2.4,
    names: UK,
    places: [
      ['LONDON', 51.5, -0.1], ['LEEDS', 53.8, -1.5], ['BRISTOL', 51.45, -2.6], ['YORK', 54, -1.1], ['MANCHESTER', 53.5, -2.2], ['LIVERPOOL', 53.4, -3], ['BIRMINGHAM', 52.5, -1.9], ['SHEFFIELD', 53.4, -1.5],
      ['NEWCASTLE', 55, -1.6], ['NOTTINGHAM', 53, -1.15], ['NORWICH', 52.6, 1.3], ['CAMBRIDGE', 52.2, 0.1], ['OXFORD', 51.75, -1.25], ['SOUTHAMPTON', 50.9, -1.4], ['EXETER', 50.7, -3.5], ['PLYMOUTH', 50.4, -4.1],
      ['KENT', 51.3, 0.5], ['LINCOLN', 53.2, -0.5], ['HULL', 53.7, -0.3], ['CORNWALL', 50.3, -5],
    ],
  },
  {
    pfx: ['GM', 'MM'],
    w: 0.3,
    names: 'IAN ALAN JIM STUART GORDON ANGUS HAMISH EWAN DOUGLAS ROBERT KEN BILL COLIN SANDY FRASER',
    places: [['EDINBURGH', 55.95, -3.2], ['GLASGOW', 55.9, -4.25], ['ABERDEEN', 57.15, -2.1], ['INVERNESS', 57.5, -4.2], ['DUNDEE', 56.5, -3], ['PERTH', 56.4, -3.4], ['ORKNEY', 59, -3]],
  },
  { pfx: ['GW', 'MW'], w: 0.2, names: 'GARETH DAI HUW RHYS GWYN EMRYS ALUN IWAN GLYN DAVE JOHN STEVE', places: [['CARDIFF', 51.5, -3.2], ['SWANSEA', 51.6, -3.9], ['WREXHAM', 53, -3], ['BANGOR', 53.2, -4.1], ['NEWPORT', 51.6, -3]] },
  { pfx: ['GI', 'MI'], w: 0.1, names: 'SEAN PAT LIAM BRENDAN DESSIE BILLY SAMMY JOHN IVAN TREVOR', places: [['BELFAST', 54.6, -5.9], ['DERRY', 55, -7.3], ['LISBURN', 54.5, -6], ['ARMAGH', 54.35, -6.65], ['OMAGH', 54.6, -7.3]] },
  {
    pfx: ['DL', 'DK', 'DJ', 'DF'],
    w: 7,
    names: 'HANS KLAUS PETER JUERGEN WOLF UWE DIETER FRANK THOMAS ANDY BERND HEINZ MANFRED WERNER GERD HORST RALF RAINER STEFAN MARTIN HELMUT GUENTER JOACHIM AXEL HARTMUT KARL OLAF FRITZ ULLI MICHAEL NORBERT SABINE',
    places: [
      ['BERLIN', 52.5, 13.4], ['MUNICH', 48.1, 11.6], ['HAMBURG', 53.6, 10], ['KOELN', 50.9, 7], ['FRANKFURT', 50.1, 8.7], ['STUTTGART', 48.8, 9.2], ['LEIPZIG', 51.3, 12.4], ['DRESDEN', 51.05, 13.7],
      ['HANNOVER', 52.4, 9.7], ['BREMEN', 53.1, 8.8], ['NUERNBERG', 49.45, 11.1], ['DORTMUND', 51.5, 7.5], ['ESSEN', 51.45, 7], ['BONN', 50.7, 7.1], ['KIEL', 54.3, 10.1], ['ROSTOCK', 54.1, 12.1],
      ['ERFURT', 51, 11], ['KASSEL', 51.3, 9.5], ['FREIBURG', 48, 7.85], ['ULM', 48.4, 10], ['AACHEN', 50.8, 6.1], ['MAINZ', 50, 8.3],
    ],
  },
  {
    pfx: ['F'],
    w: 2,
    names: 'JEAN PIERRE MICHEL ALAIN PHIL LUC ERIC DIDIER BERNARD CLAUDE JACQUES GERARD PATRICK DANIEL ANDRE LAURENT THIERRY PASCAL GUY YVES CHRISTIAN FRANCK OLIVIER MARC GILLES',
    places: [
      ['PARIS', 48.9, 2.35], ['LYON', 45.8, 4.8], ['NANTES', 47.2, -1.55], ['MARSEILLE', 43.3, 5.4], ['TOULOUSE', 43.6, 1.4], ['BORDEAUX', 44.8, -0.6], ['LILLE', 50.6, 3.1], ['STRASBOURG', 48.6, 7.75],
      ['NICE', 43.7, 7.3], ['RENNES', 48.1, -1.7], ['BREST', 48.4, -4.5], ['GRENOBLE', 45.2, 5.7], ['DIJON', 47.3, 5], ['MONTPELLIER', 43.6, 3.9], ['TOURS', 47.4, 0.7], ['LIMOGES', 45.8, 1.25], ['METZ', 49.1, 6.2], ['CAEN', 49.2, -0.4],
    ],
  },
  {
    pfx: ['EA'],
    w: 2,
    names: 'PACO JOSE TONI MANUEL JUAN PEPE CARLOS JAVI ANTONIO LUIS MIGUEL ANGEL RAFA JESUS PEDRO FERNANDO ALBERTO ENRIQUE RAMON JORGE SANTI VICENTE',
    places: [
      ['MADRID', 40.4, -3.7, '4'], ['TOLEDO', 39.9, -4, '4'], ['BADAJOZ', 38.9, -7, '4'], ['VIGO', 42.2, -8.7, '1'], ['OVIEDO', 43.4, -5.8, '1'], ['SANTANDER', 43.5, -3.8, '1'], ['LEON', 42.6, -5.6, '1'],
      ['BILBAO', 43.3, -2.9, '2'], ['ZARAGOZA', 41.65, -0.9, '2'], ['PAMPLONA', 42.8, -1.6, '2'], ['BARCELONA', 41.4, 2.2, '3'], ['GIRONA', 42, 2.8, '3'], ['TARRAGONA', 41.1, 1.25, '3'],
      ['VALENCIA', 39.5, -0.4, '5'], ['ALICANTE', 38.35, -0.5, '5'], ['MURCIA', 38, -1.1, '5'], ['MALLORCA', 39.6, 2.7, '6'], ['IBIZA', 38.9, 1.4, '6'],
      ['SEVILLA', 37.4, -6, '7'], ['MALAGA', 36.7, -4.4, '7'], ['GRANADA', 37.2, -3.6, '7'], ['CADIZ', 36.5, -6.3, '7'], ['TENERIFE', 28.5, -16.3, '8'], ['LAS PALMAS', 28.1, -15.4, '8'],
    ],
  },
  {
    pfx: ['I', 'IK', 'IZ'],
    w: 2.7,
    names: 'LUIGI MARCO GIANNI PAOLO FRANCO ROBERTO ENZO MARIO GIUSEPPE ANTONIO CARLO SERGIO BRUNO ANDREA LUCA STEFANO CLAUDIO FABIO MAURO PIERO ALDO DARIO RENATO SILVIO',
    places: [
      ['ROMA', 41.9, 12.5, '0'], ['PERUGIA', 43.1, 12.4, '0'], ['TORINO', 45.1, 7.7, '1'], ['GENOVA', 44.4, 8.9, '1'], ['MILANO', 45.5, 9.2, '2'], ['BERGAMO', 45.7, 9.7, '2'], ['BRESCIA', 45.5, 10.2, '2'],
      ['VENEZIA', 45.4, 12.3, '3'], ['PADOVA', 45.4, 11.9, '3'], ['VERONA', 45.4, 11, '3'], ['BOLOGNA', 44.5, 11.3, '4'], ['PARMA', 44.8, 10.3, '4'], ['MODENA', 44.6, 10.9, '4'],
      ['FIRENZE', 43.8, 11.25, '5'], ['PISA', 43.7, 10.4, '5'], ['LIVORNO', 43.55, 10.3, '5'], ['ANCONA', 43.6, 13.5, '6'], ['PESCARA', 42.5, 14.2, '6'], ['BARI', 41.1, 16.9, '7'], ['LECCE', 40.35, 18.2, '7'],
      ['NAPOLI', 40.85, 14.3, '8'], ['SALERNO', 40.7, 14.8, '8'], ['COSENZA', 39.3, 16.25, '8'],
    ],
  },
  { pfx: ['IT'], w: 0.2, names: 'SALVO TOTO NINO PIPPO CARMELO ENZO GIUSEPPE ANTONIO TURI ANGELO', places: [['PALERMO', 38.1, 13.4, '9'], ['CATANIA', 37.5, 15.1, '9'], ['MESSINA', 38.2, 15.55, '9'], ['SIRACUSA', 37.1, 15.3, '9'], ['TRAPANI', 38, 12.5, '9']] },
  { pfx: ['IS'], w: 0.1, names: 'EFISIO GAVINO ANTONIO MARIO GIANNI PAOLO SANDRO BRUNO', places: [['CAGLIARI', 39.2, 9.1, '0'], ['SASSARI', 40.7, 8.6, '0'], ['OLBIA', 40.9, 9.5, '0'], ['NUORO', 40.3, 9.3, '0']] },
  {
    pfx: ['PA', 'PD'],
    w: 2,
    names: 'JAN PIET KEES HENK WIM JOOP GERARD HANS PETER FRANS DICK TON THEO BERT ROB JOHAN GERRIT AAD RUUD MARCEL SJAAK EVERT',
    places: [
      ['AMSTERDAM', 52.4, 4.9], ['UTRECHT', 52.1, 5.1], ['ROTTERDAM', 51.9, 4.5], ['DEN HAAG', 52.1, 4.3], ['EINDHOVEN', 51.4, 5.5], ['GRONINGEN', 53.2, 6.6], ['ZWOLLE', 52.5, 6.1], ['ARNHEM', 52, 5.9],
      ['BREDA', 51.6, 4.8], ['TILBURG', 51.6, 5.1], ['ENSCHEDE', 52.2, 6.9], ['MAASTRICHT', 50.85, 5.7], ['LEIDEN', 52.2, 4.5], ['ASSEN', 53, 6.6],
    ],
  },
  {
    pfx: ['OK', 'OL'],
    w: 2,
    names: 'JAN PETR KAREL PAVEL JIRI TOMAS JOSEF MILAN VACLAV MARTIN ZDENEK LADA MIREK FRANTA JARDA STANDA RADEK LUBOS VLADA MILOS',
    places: [
      ['PRAHA', 50.1, 14.4, '1'], ['PLZEN', 49.75, 13.4, '1'], ['LIBEREC', 50.8, 15.1, '1'], ['PARDUBICE', 50, 15.8, '1'], ['KLADNO', 50.1, 14.1, '1'], ['TABOR', 49.4, 14.7, '1'],
      ['BRNO', 49.2, 16.6, '2'], ['OSTRAVA', 49.8, 18.3, '2'], ['OLOMOUC', 49.6, 17.25, '2'], ['ZLIN', 49.2, 17.7, '2'], ['OPAVA', 49.9, 17.9, '2'],
    ],
  },
  {
    pfx: ['SP', 'SQ'],
    w: 2,
    names: 'JAN ADAM PIOTR MAREK TOMEK JUREK ANDRZEJ KRZYSZTOF STAN ZBYSZEK JACEK WOJTEK RYSZARD LESZEK HENRYK PAWEL MIREK BOGDAN JANUSZ KAZIK WALDEK DAREK',
    places: [
      ['WARSZAWA', 52.2, 21, '5'], ['PLOCK', 52.5, 19.7, '5'], ['SZCZECIN', 53.4, 14.6, '1'], ['KOSZALIN', 54.2, 16.2, '1'], ['GDANSK', 54.35, 18.6, '2'], ['BYDGOSZCZ', 53.1, 18, '2'], ['TORUN', 53, 18.6, '2'],
      ['POZNAN', 52.4, 16.9, '3'], ['OLSZTYN', 53.8, 20.5, '4'], ['BIALYSTOK', 53.1, 23.2, '4'], ['WROCLAW', 51.1, 17, '6'], ['OPOLE', 50.7, 17.9, '6'], ['LODZ', 51.8, 19.5, '7'], ['KIELCE', 50.9, 20.6, '7'],
      ['LUBLIN', 51.25, 22.6, '8'], ['RZESZOW', 50, 22, '8'], ['KRAKOW', 50.1, 19.9, '9'], ['KATOWICE', 50.3, 19, '9'],
    ],
  },
  {
    pfx: ['OH'],
    w: 1,
    names: 'JUHA PEKKA MATTI KARI TIMO JARI JUKKA HEIKKI ESA MARKKU SEPPO ANTTI ILKKA MIKA TAPIO REIJO VEIKKO HANNU ARI OLLI',
    places: [
      ['HELSINKI', 60.2, 24.9, '2'], ['ESPOO', 60.2, 24.7, '2'], ['TURKU', 60.45, 22.3, '1'], ['PORI', 61.5, 21.8, '1'], ['TAMPERE', 61.5, 23.8, '3'], ['LAHTI', 61, 25.7, '3'], ['MIKKELI', 61.7, 27.3, '4'],
      ['KOTKA', 60.5, 26.9, '5'], ['VAASA', 63.1, 21.6, '6'], ['JYVASKYLA', 62.2, 25.7, '6'], ['KUOPIO', 62.9, 27.7, '7'], ['JOENSUU', 62.6, 29.8, '7'], ['OULU', 65, 25.5, '8'], ['ROVANIEMI', 66.5, 25.7, '9'],
    ],
  },
  {
    pfx: ['SM', 'SA'],
    w: 1,
    names: 'LARS ANDERS OLLE BENGT MATS GORAN SVEN KJELL LEIF ROLF JAN HAKAN STIG INGVAR BOSSE LENNART GUNNAR HASSE TORE ULF KARL BJORN',
    places: [
      ['STOCKHOLM', 59.3, 18.1, '0'], ['VISBY', 57.6, 18.3, '1'], ['UMEA', 63.8, 20.3, '2'], ['LULEA', 65.6, 22.1, '2'], ['SUNDSVALL', 62.4, 17.3, '3'], ['GAVLE', 60.7, 17.1, '3'], ['OREBRO', 59.3, 15.2, '4'], ['KARLSTAD', 59.4, 13.5, '4'], ['FALUN', 60.6, 15.6, '4'],
      ['UPPSALA', 59.9, 17.6, '5'], ['LINKOPING', 58.4, 15.6, '5'], ['VASTERAS', 59.6, 16.5, '5'], ['GOTEBORG', 57.7, 12, '6'], ['BORAS', 57.7, 12.9, '6'], ['HALMSTAD', 56.7, 12.9, '6'], ['MALMO', 55.6, 13, '7'], ['LUND', 55.7, 13.2, '7'], ['KALMAR', 56.7, 16.4, '7'],
    ],
  },
  {
    pfx: ['UA', 'RA', 'RU'],
    w: 4,
    names: RUS,
    places: [
      ['MOSCOW', 55.75, 37.6, '3', 'ABC'], ['ST PETERSBURG', 59.9, 30.3, '1', 'AB'], ['MURMANSK', 69, 33.1, '1', 'Z'], ['ARKHANGELSK', 64.5, 40.5, '1', 'O'], ['PSKOV', 57.8, 28.3, '1', 'W'], ['KALININGRAD', 54.7, 20.5, '2', 'F'],
      ['TULA', 54.2, 37.6, '3', 'P'], ['VORONEZH', 51.7, 39.2, '3', 'Q'], ['YAROSLAVL', 57.6, 39.9, '3', 'M'], ['SMOLENSK', 54.8, 32, '3', 'L'], ['RYAZAN', 54.6, 39.7, '3', 'S'], ['KURSK', 51.7, 36.2, '3', 'W'], ['NIZHNY NOVGOROD', 56.3, 44, '3', 'T'],
      ['KAZAN', 55.8, 49.1, '4', 'P'], ['SAMARA', 53.2, 50.1, '4', 'H'], ['SARATOV', 51.5, 46, '4', 'C'], ['VOLGOGRAD', 48.7, 44.5, '4', 'A'], ['PENZA', 53.2, 45, '4', 'F'], ['IZHEVSK', 56.85, 53.2, '4', 'W'],
      ['ROSTOV', 47.2, 39.7, '6', 'L'], ['KRASNODAR', 45, 39, '6', 'A'], ['STAVROPOL', 45, 42, '6', 'H'], ['ASTRAKHAN', 46.35, 48, '6', 'U'],
    ],
  },
  {
    pfx: ['UA', 'RA'],
    w: 0.8,
    names: RUS,
    places: [
      ['OMSK', 55, 73.4, '9', 'M'], ['NOVOSIBIRSK', 55, 82.9, '9', 'O'], ['YEKATERINBURG', 56.8, 60.6, '9', 'C'], ['CHELYABINSK', 55.2, 61.4, '9', 'A'], ['PERM', 58, 56.2, '9', 'F'], ['UFA', 54.7, 56, '9', 'W'],
      ['TYUMEN', 57.15, 65.5, '9', 'L'], ['TOMSK', 56.5, 85, '9', 'H'], ['KEMEROVO', 55.35, 86.1, '9', 'U'], ['BARNAUL', 53.35, 83.8, '9', 'Y'],
    ],
  },
  { pfx: ['UA', 'RA'], w: 0.2, names: RUS, places: [['IRKUTSK', 52.3, 104.3, '0', 'S'], ['KRASNOYARSK', 56, 92.9, '0', 'A'], ['ULAN UDE', 51.8, 107.6, '0', 'O'], ['CHITA', 52, 113.5, '0', 'U'], ['YAKUTSK', 62, 129.7, '0', 'Q'], ['KHABAROVSK', 48.5, 135.1, '0', 'C'], ['VLADIVOSTOK', 43.1, 131.9, '0', 'L']] },
  {
    pfx: ['JA', 'JH', 'JR', 'JE'],
    w: 6,
    names: 'TARO KEN HIRO TAKA YOSHI MASA AKI NOBU KAZU TOSHI YUKI SHIN JUN MAKO KOJI SATO HIDE TADASHI MINORU AKIRA KENJI SUSUMU OSAMU ISAO KIYO YASU TETSU KEIKO',
    places: [
      ['TOKYO', 35.7, 139.7, '1'], ['YOKOHAMA', 35.4, 139.6, '1'], ['CHIBA', 35.6, 140.1, '1'], ['SAITAMA', 35.9, 139.6, '1'], ['MITO', 36.4, 140.5, '1'], ['NAGOYA', 35.2, 136.9, '2'], ['SHIZUOKA', 35, 138.4, '2'], ['GIFU', 35.4, 136.8, '2'],
      ['OSAKA', 34.7, 135.5, '3'], ['KYOTO', 35, 135.8, '3'], ['KOBE', 34.7, 135.2, '3'], ['NARA', 34.7, 135.8, '3'], ['HIROSHIMA', 34.4, 132.5, '4'], ['OKAYAMA', 34.7, 133.9, '4'], ['MATSUYAMA', 33.8, 132.8, '5'], ['KOCHI', 33.6, 133.5, '5'],
      ['FUKUOKA', 33.6, 130.4, '6'], ['NAGASAKI', 32.75, 129.9, '6'], ['KUMAMOTO', 32.8, 130.7, '6'], ['SENDAI', 38.3, 140.9, '7'], ['AOMORI', 40.8, 140.7, '7'], ['AKITA', 39.7, 140.1, '7'],
      ['SAPPORO', 43.1, 141.4, '8'], ['HAKODATE', 41.8, 140.7, '8'], ['KANAZAWA', 36.6, 136.6, '9'], ['TOYAMA', 36.7, 137.2, '9'], ['NIIGATA', 37.9, 139, '0'], ['NAGANO', 36.65, 138.2, '0'],
    ],
  },
  {
    pfx: ['HL', 'DS'],
    w: 1,
    names: 'KIM PARK LEE JIN SUNG CHOI JUNG HAN MIN YOUNG HO CHUL SOO KANG CHO YOON LIM SHIN',
    places: [['SEOUL', 37.6, 127, '1'], ['INCHEON', 37.5, 126.7, '2'], ['SUWON', 37.3, 127, '2'], ['DAEJEON', 36.35, 127.4, '3'], ['CHEONGJU', 36.6, 127.5, '3'], ['GWANGJU', 35.2, 126.9, '4'], ['JEONJU', 35.8, 127.1, '4'], ['JEJU', 33.5, 126.5, '4'], ['BUSAN', 35.2, 129.1, '5'], ['DAEGU', 35.9, 128.6, '5'], ['ULSAN', 35.5, 129.3, '5']],
  },
  {
    pfx: ['BV', 'BX'],
    w: 0.5,
    names: 'CHEN LIN WANG JACK TOM HUANG CHANG WU TSAI LIU YANG JASON DAVID JIMMY ALAN',
    places: [['TAIPEI', 25, 121.5, '2'], ['KEELUNG', 25.1, 121.7, '1'], ['TAOYUAN', 25, 121.3, '3'], ['HSINCHU', 24.8, 121, '3'], ['TAICHUNG', 24.15, 120.7, '4'], ['CHIAYI', 23.5, 120.4, '6'], ['TAINAN', 23, 120.2, '6'], ['KAOHSIUNG', 22.6, 120.3, '7'], ['HUALIEN', 24, 121.6, '8']],
  },
  {
    pfx: ['YB', 'YC'],
    w: 1,
    names: 'BUDI AGUS ADI DEDI JOKO BAMBANG HENDRA EKO DWI TONO HARI IWAN RUDI YANTO ANTON SLAMET WAYAN ANDI',
    places: [
      ['JAKARTA', -6.2, 106.8, '0'], ['BANDUNG', -6.9, 107.6, '1'], ['BOGOR', -6.6, 106.8, '1'], ['SEMARANG', -7, 110.4, '2'], ['YOGYAKARTA', -7.8, 110.4, '2'], ['SOLO', -7.6, 110.8, '2'], ['SURABAYA', -7.3, 112.7, '3'], ['MALANG', -8, 112.6, '3'],
      ['PALEMBANG', -3, 104.8, '4'], ['PADANG', -0.95, 100.4, '5'], ['BATAM', 1.1, 104, '5'], ['MEDAN', 3.6, 98.7, '6'], ['BALIKPAPAN', -1.25, 116.8, '7'], ['MAKASSAR', -5.1, 119.4, '8'], ['MANADO', 1.5, 124.8, '8'], ['BALI', -8.65, 115.2, '9'], ['LOMBOK', -8.6, 116.1, '9'],
    ],
  },
  {
    pfx: ['DU'],
    w: 0.5,
    names: 'JUN BOY RON JOJO EDDIE BONG DODONG ROMY NONOY RENE RAMON DANNY JOSE REY ERNIE TONY MANNY',
    places: [['MANILA', 14.6, 121, '1'], ['QUEZON CITY', 14.7, 121, '1'], ['BATANGAS', 13.8, 121.1, '1'], ['BAGUIO', 16.4, 120.6, '2'], ['ANGELES', 15.15, 120.6, '3'], ['LEGAZPI', 13.1, 123.7, '4'], ['TACLOBAN', 11.2, 125, '5'], ['ILOILO', 10.7, 122.6, '6'], ['CEBU', 10.3, 123.9, '7'], ['ZAMBOANGA', 6.9, 122.1, '8'], ['DAVAO', 7.1, 125.6, '9']],
  },
  {
    pfx: ['VK'],
    w: 1.8,
    names: 'BRUCE GEOFF IAN PETER GRAHAM ROSS KEVIN DAVE MAL GREG BARRY WAYNE GLEN NEIL TREVOR DARRYL SHANE CRAIG ROD LES STEVE ANDREW PHIL TONY NEV MICK COL DEB',
    places: [
      ['SYDNEY', -33.9, 151.2, '2'], ['NEWCASTLE', -32.9, 151.8, '2'], ['WOLLONGONG', -34.4, 150.9, '2'], ['DUBBO', -32.25, 148.6, '2'], ['CANBERRA', -35.3, 149.1, '1'], ['MELBOURNE', -37.8, 145, '3'], ['GEELONG', -38.1, 144.4, '3'], ['BALLARAT', -37.6, 143.9, '3'], ['BENDIGO', -36.8, 144.3, '3'],
      ['BRISBANE', -27.5, 153, '4'], ['CAIRNS', -16.9, 145.8, '4'], ['TOWNSVILLE', -19.3, 146.8, '4'], ['TOOWOOMBA', -27.6, 151.95, '4'], ['GOLD COAST', -28, 153.4, '4'], ['ADELAIDE', -34.9, 138.6, '5'], ['MT GAMBIER', -37.8, 140.8, '5'],
      ['PERTH', -32, 115.9, '6'], ['ALBANY', -35, 117.9, '6'], ['BUNBURY', -33.3, 115.6, '6'], ['HOBART', -42.9, 147.3, '7'], ['LAUNCESTON', -41.4, 147.1, '7'], ['DARWIN', -12.5, 130.8, '8'], ['ALICE SPRINGS', -23.7, 133.9, '8'],
    ],
  },
  {
    pfx: ['ZL'],
    w: 0.7,
    names: 'BRUCE IAN PETER GRAHAM ROSS KEVIN MURRAY WARREN DOUG KEITH NEVILLE GARY BRIAN STUART GRANT BRENT ROB DON ALAN WIREMU',
    places: [
      ['AUCKLAND', -36.8, 174.8, '1'], ['HAMILTON', -37.8, 175.3, '1'], ['TAURANGA', -37.7, 176.2, '1'], ['ROTORUA', -38.1, 176.25, '1'], ['WHANGAREI', -35.7, 174.3, '1'], ['WELLINGTON', -41.3, 174.8, '2'], ['NAPIER', -39.5, 176.9, '2'], ['NEW PLYMOUTH', -39.1, 174.1, '2'],
      ['CHRISTCHURCH', -43.5, 172.6, '3'], ['TIMARU', -44.4, 171.25, '3'], ['DUNEDIN', -45.9, 170.5, '4'], ['INVERCARGILL', -46.4, 168.35, '4'],
    ],
  },
  {
    pfx: ['PY', 'PU'],
    w: 1.5,
    names: 'JOAO PAULO CARLOS ZE MARCOS LUIZ ANTONIO PEDRO FLAVIO ROBERTO SERGIO FABIO RICARDO EDSON WILSON RENATO CLAUDIO GILBERTO NELSON ALEX',
    places: [
      ['RIO', -22.9, -43.2, '1'], ['NITEROI', -22.9, -43.1, '1'], ['PETROPOLIS', -22.5, -43.2, '1'], ['SAO PAULO', -23.5, -46.6, '2'], ['CAMPINAS', -22.9, -47.1, '2'], ['SANTOS', -23.95, -46.3, '2'], ['PORTO ALEGRE', -30, -51.2, '3'], ['PELOTAS', -31.8, -52.3, '3'],
      ['BELO HORIZONTE', -19.9, -43.9, '4'], ['UBERLANDIA', -18.9, -48.3, '4'], ['CURITIBA', -25.4, -49.3, '5'], ['LONDRINA', -23.3, -51.2, '5'], ['SALVADOR', -13, -38.5, '6'], ['RECIFE', -8.05, -34.9, '7'], ['BELEM', -1.45, -48.5, '8'],
    ],
  },
  {
    pfx: ['LU'],
    w: 0.8,
    names: 'JUAN CARLOS JORGE RUBEN HUGO MIGUEL OSCAR HECTOR RAUL EDUARDO DANIEL ROBERTO ALBERTO PABLO DIEGO MARCELO HORACIO GUSTAVO CLAUDIO NESTOR',
    places: [
      ['BUENOS AIRES', -34.6, -58.4, '', 'ABC'], ['LA PLATA', -34.9, -57.95, '', 'DE'], ['MAR DEL PLATA', -38, -57.55, '', 'DE'], ['BAHIA BLANCA', -38.7, -62.3, '', 'DE'], ['CORDOBA', -31.4, -64.2, '', 'H'], ['ROSARIO', -32.95, -60.65, '', 'F'], ['SANTA FE', -31.6, -60.7, '', 'F'],
      ['MENDOZA', -32.9, -68.8, '', 'M'], ['TUCUMAN', -26.8, -65.2, '', 'K'], ['SALTA', -24.8, -65.4, '', 'O'], ['POSADAS', -27.4, -55.9, '', 'I'], ['PARANA', -31.7, -60.5, '', 'J'], ['NEUQUEN', -38.95, -68.1, '', 'Y'], ['BARILOCHE', -41.15, -71.3, '', 'V'],
    ],
  },
  {
    pfx: ['ZS'],
    w: 0.4,
    names: 'JOHAN PIET ANDRE JOHN DEON HENNIE KOBUS DANIE GERT PIETER CHRIS MIKE DAVE FRANS WILLEM THABO SIPHO',
    places: [['CAPE TOWN', -33.9, 18.4, '1'], ['GEORGE', -34, 22.5, '1'], ['EAST LONDON', -33, 27.9, '2'], ['KIMBERLEY', -28.7, 24.8, '3'], ['BLOEMFONTEIN', -29.1, 26.2, '4'], ['DURBAN', -29.9, 31, '5'], ['JOHANNESBURG', -26.2, 28, '6'], ['PRETORIA', -25.7, 28.2, '6'], ['POLOKWANE', -23.9, 29.45, '6']],
  },
  { pfx: ['KH'], w: 0.3, names: 'KIMO JOHN BOB MIKE KEN KAI KEONI KALANI KEOKI ALAN GLENN STAN LANI', places: [['HONOLULU', 21.3, -157.8, '6'], ['HILO', 19.7, -155.1, '6'], ['KONA', 19.6, -156, '6'], ['MAUI', 20.8, -156.4, '6'], ['KAUAI', 22, -159.4, '6']] },
  // Europe
  {
    pfx: ['UR', 'US', 'UT', 'UX', 'UY'],
    w: 2.5,
    names: 'OLEKSANDR SERHIY ANDRIY VOLODYMYR MYKOLA IVAN VASYL YURIY OLEG VICTOR PETRO TARAS BOHDAN ROMAN DMYTRO IHOR ALEX VLAD MAX OLENA',
    places: [
      ['KYIV', 50.45, 30.5, '', 'U'], ['KHARKIV', 50, 36.2, '', 'L'], ['ODESA', 46.5, 30.7, '', 'F'], ['LVIV', 49.8, 24, '', 'W'], ['DNIPRO', 48.5, 35, '', 'E'], ['POLTAVA', 49.6, 34.55, '', 'H'], ['SUMY', 50.9, 34.8, '', 'A'], ['TERNOPIL', 49.55, 25.6, '', 'B'],
      ['CHERKASY', 49.4, 32.1, '', 'C'], ['UZHHOROD', 48.6, 22.3, '', 'D'], ['RIVNE', 50.6, 26.25, '', 'K'], ['VINNYTSIA', 49.2, 28.5, '', 'N'], ['LUTSK', 50.75, 25.3, '', 'P'], ['ZAPORIZHZHIA', 47.8, 35.2, '', 'Q'], ['CHERNIHIV', 51.5, 31.3, '', 'R'],
      ['ZHYTOMYR', 50.25, 28.7, '', 'X'], ['CHERNIVTSI', 48.3, 25.9, '', 'Y'], ['MYKOLAIV', 47, 32, '', 'Z'],
    ],
  },
  {
    pfx: ['ON'],
    w: 0.8,
    names: 'LUC JAN PIERRE MARC GUIDO ERIK FRANS PAUL JEAN DIRK JOHAN WILLY ETIENNE LUDO PATRICK STEFAAN JOS KOEN',
    places: [['BRUSSELS', 50.85, 4.35], ['ANTWERPEN', 51.2, 4.4], ['GENT', 51.05, 3.7], ['BRUGGE', 51.2, 3.2], ['LIEGE', 50.6, 5.6], ['NAMUR', 50.5, 4.9], ['LEUVEN', 50.9, 4.7], ['HASSELT', 50.9, 5.3], ['CHARLEROI', 50.4, 4.4], ['OOSTENDE', 51.2, 2.9]],
  },
  {
    pfx: ['OE'],
    w: 0.7,
    names: 'FRANZ KARL HERBERT WOLFGANG GERHARD HELMUT KURT JOSEF HANNES ERNST ALOIS MARTIN PETER REINHARD FRITZ SEPP CHRISTIAN ERICH',
    places: [['WIEN', 48.2, 16.4, '1'], ['SALZBURG', 47.8, 13, '2'], ['KREMS', 48.4, 15.6, '3'], ['EISENSTADT', 47.85, 16.5, '4'], ['LINZ', 48.3, 14.3, '5'], ['WELS', 48.2, 14, '5'], ['GRAZ', 47.1, 15.4, '6'], ['INNSBRUCK', 47.3, 11.4, '7'], ['VILLACH', 46.6, 13.85, '8'], ['KLAGENFURT', 46.6, 14.3, '8'], ['BREGENZ', 47.5, 9.7, '9']],
  },
  {
    pfx: ['HB'],
    w: 0.6,
    names: 'URS BEAT RETO HANS PETER MARKUS ROLF DANIEL KURT RUEDI WERNER MARCEL PIERRE JEAN MARCO FRITZ HEINZ',
    places: [['ZURICH', 47.4, 8.5, '9'], ['BERN', 46.95, 7.4, '9'], ['BASEL', 47.55, 7.6, '9'], ['GENEVA', 46.2, 6.1, '9'], ['LAUSANNE', 46.5, 6.6, '9'], ['LUZERN', 47.05, 8.3, '9'], ['LUGANO', 46, 8.95, '9'], ['ST GALLEN', 47.4, 9.4, '9'], ['CHUR', 46.85, 9.5, '9']],
  },
  {
    pfx: ['HA', 'HG'],
    w: 1,
    names: 'LACI PISTA JOZSI GABOR ZOLI SANYI FERI IMRE TIBOR ATTILA JANOS KAROLY GYURI PETER ANDRAS BELA CSABA MIKLOS LAJOS TAMAS',
    places: [['BUDAPEST', 47.5, 19, '5'], ['GYOR', 47.7, 17.6, '1'], ['VESZPREM', 47.1, 17.9, '2'], ['PECS', 46.1, 18.2, '3'], ['KAPOSVAR', 46.4, 17.8, '3'], ['EGER', 47.9, 20.4, '6'], ['SZOLNOK', 47.2, 20.2, '7'], ['SZEGED', 46.25, 20.15, '8'], ['KECSKEMET', 46.9, 19.7, '8'], ['MISKOLC', 48.1, 20.8, '9'], ['DEBRECEN', 47.5, 21.6, '0']],
  },
  {
    pfx: ['LZ'],
    w: 1,
    names: 'IVAN GEORGI DIMITAR PETAR NIKOLAY STOYAN HRISTO VASIL KRASIMIR PLAMEN TODOR BOYKO EMIL ROSEN VLADO MITKO ANGEL STEFAN',
    places: [['SOFIA', 42.7, 23.3, '1'], ['PLOVDIV', 42.15, 24.75, '1'], ['BURGAS', 42.5, 27.5, '1'], ['STARA ZAGORA', 42.4, 25.6, '1'], ['VARNA', 43.2, 27.9, '2'], ['RUSE', 43.85, 25.95, '2'], ['PLEVEN', 43.4, 24.6, '2'], ['SHUMEN', 43.3, 26.9, '2']],
  },
  {
    pfx: ['YO'],
    w: 0.9,
    names: 'ION MIHAI GHEORGHE VASILE NICU DAN ADRIAN CRISTI SORIN MARIUS FLORIN COSTEL TRAIAN LIVIU RADU OVIDIU DORU PETRE',
    places: [['BUCURESTI', 44.4, 26.1, '3'], ['TIMISOARA', 45.75, 21.2, '2'], ['ARAD', 46.2, 21.3, '2'], ['CONSTANTA', 44.2, 28.6, '4'], ['GALATI', 45.4, 28, '4'], ['CLUJ', 46.8, 23.6, '5'], ['ORADEA', 47.05, 21.9, '5'], ['BRASOV', 45.65, 25.6, '6'], ['SIBIU', 45.8, 24.15, '6'], ['CRAIOVA', 44.3, 23.8, '7'], ['PITESTI', 44.85, 24.9, '7'], ['IASI', 47.2, 27.6, '8'], ['BACAU', 46.6, 26.9, '8'], ['PLOIESTI', 44.95, 26, '9']],
  },
  { pfx: ['YU', 'YT'], w: 0.7, names: 'DRAGAN ZORAN MILAN SASA GORAN NENAD DEJAN MIRKO VLADA RADE BRANKO SLOBODAN PERA ZIKA MIKI DUSAN', places: [['BEOGRAD', 44.8, 20.5, '1'], ['NIS', 43.3, 21.9, '1'], ['KRAGUJEVAC', 44, 20.9, '1'], ['CACAK', 43.9, 20.35, '1'], ['NOVI SAD', 45.25, 19.8, '7'], ['SUBOTICA', 46.1, 19.7, '7'], ['ZRENJANIN', 45.4, 20.4, '7']] },
  { pfx: ['9A'], w: 0.7, names: 'IVO MATE ANTE TOMISLAV ZVONKO DAMIR MLADEN KRESO DRAZEN BRANKO NIKOLA ZELJKO STIPE MARIN BOZO DARKO', places: [['ZAGREB', 45.8, 16], ['SPLIT', 43.5, 16.4], ['RIJEKA', 45.3, 14.4], ['OSIJEK', 45.55, 18.7], ['ZADAR', 44.1, 15.2], ['PULA', 44.9, 13.85], ['DUBROVNIK', 42.65, 18.1], ['VARAZDIN', 46.3, 16.3]] },
  { pfx: ['S5'], w: 0.8, names: 'JANEZ FRANC JOZE MARJAN BORUT TINE SLAVKO MIRAN DRAGO ALES BOJAN TOMAZ STANE IZTOK MATJAZ ROBI', places: [['LJUBLJANA', 46.05, 14.5], ['MARIBOR', 46.55, 15.65], ['CELJE', 46.2, 15.3], ['KOPER', 45.55, 13.7], ['KRANJ', 46.2, 14.4], ['NOVA GORICA', 45.95, 13.6], ['PTUJ', 46.4, 15.9]] },
  { pfx: ['E7'], w: 0.2, names: 'MIRZA EMIR SENAD DRAGAN ZORAN ADNAN GORAN BORO DAMIR NEDZAD', places: [['SARAJEVO', 43.85, 18.4], ['BANJA LUKA', 44.8, 17.2], ['TUZLA', 44.5, 18.7], ['MOSTAR', 43.3, 17.8], ['ZENICA', 44.2, 17.9]] },
  { pfx: ['Z3'], w: 0.1, names: 'VLADO GOCE KIRO MITKO STOJAN VENCO ZORAN BORIS', places: [['SKOPJE', 42, 21.4], ['BITOLA', 41, 21.3], ['OHRID', 41.1, 20.8], ['STIP', 41.7, 22.2]] },
  { pfx: ['OM'], w: 0.6, names: 'JOZEF JAN STEFAN PETER MILAN LACO IGOR DUSAN RUDO ONDREJ PALO MIRO TIBOR JURAJ MAREK', places: [['BRATISLAVA', 48.15, 17.1], ['KOSICE', 48.7, 21.25], ['ZILINA', 49.2, 18.7], ['NITRA', 48.3, 18.1], ['PRESOV', 49, 21.2], ['TRENCIN', 48.9, 18], ['POPRAD', 49.05, 20.3], ['TRNAVA', 48.4, 17.6]] },
  {
    pfx: ['SV'],
    w: 0.5,
    names: 'YANNIS KOSTAS NIKOS GEORGE DIMITRIS TAKIS MANOS STELIOS SPYROS VASILIS PANOS THANASIS CHRISTOS MIKE ARIS',
    places: [['ATHENS', 38, 23.7, '1'], ['THESSALONIKI', 40.6, 22.9, '2'], ['PATRAS', 38.25, 21.7, '3'], ['KALAMATA', 37, 22.1, '3'], ['LARISSA', 39.6, 22.4, '4'], ['VOLOS', 39.4, 22.9, '4'], ['RHODES', 36.4, 28.2, '5'], ['IOANNINA', 39.7, 20.85, '6'], ['KAVALA', 40.9, 24.4, '7'], ['CORFU', 39.6, 19.9, '8'], ['CRETE', 35.3, 25.1, '9'], ['CHANIA', 35.5, 24, '9']],
  },
  { pfx: ['CT'], w: 0.5, names: 'JOSE JOAO ANTONIO MANUEL CARLOS RUI PAULO LUIS FERNANDO PEDRO JORGE NUNO FILIPE MIGUEL TIAGO', places: [['LISBOA', 38.7, -9.1, '127'], ['PORTO', 41.15, -8.6, '127'], ['COIMBRA', 40.2, -8.4, '127'], ['BRAGA', 41.55, -8.4, '127'], ['AVEIRO', 40.6, -8.65, '127'], ['FARO', 37, -7.9, '127'], ['EVORA', 38.6, -7.9, '127'], ['MADEIRA', 32.65, -16.9, '3']] },
  { pfx: ['EI'], w: 0.3, names: 'SEAN PAT MICK LIAM BRENDAN DECLAN PADDY TOM JOE DAVE BRIAN GERRY KIERAN DERMOT NIALL', places: [['DUBLIN', 53.35, -6.3], ['CORK', 51.9, -8.5], ['GALWAY', 53.3, -9], ['LIMERICK', 52.7, -8.6], ['WATERFORD', 52.25, -7.1], ['KERRY', 52.1, -9.7], ['DONEGAL', 54.7, -8.1], ['SLIGO', 54.3, -8.5], ['WEXFORD', 52.3, -6.5]] },
  { pfx: ['LA', 'LB'], w: 0.6, names: 'OLE BJORN KJELL ARNE TOR JAN PER ODD SVEIN KNUT TERJE EINAR HARALD LEIF GEIR STEIN RUNE', places: [['OSLO', 59.9, 10.75], ['BERGEN', 60.4, 5.3], ['TRONDHEIM', 63.4, 10.4], ['STAVANGER', 58.95, 5.7], ['TROMSO', 69.65, 18.95], ['BODO', 67.3, 14.4], ['DRAMMEN', 59.7, 10.2], ['HAMAR', 60.8, 11.1], ['ALESUND', 62.5, 6.15]] },
  { pfx: ['OZ'], w: 0.6, names: 'JENS HANS JORGEN KURT BENT ERIK NIELS PALLE FINN SVEND OLE POUL FLEMMING CARSTEN HENNING ALLAN', places: [['COPENHAGEN', 55.7, 12.6], ['AARHUS', 56.15, 10.2], ['ODENSE', 55.4, 10.4], ['AALBORG', 57.05, 9.9], ['ESBJERG', 55.5, 8.45], ['ROSKILDE', 55.65, 12.1], ['VEJLE', 55.7, 9.5], ['BORNHOLM', 55.1, 14.9]] },
  { pfx: ['TF'], w: 0.1, names: 'JON GUNNAR SIGGI OLI BENNI EINAR KRISTJAN STEFAN', places: [['REYKJAVIK', 64.1, -21.9, '3'], ['AKUREYRI', 65.7, -18.1, '5']] },
  { pfx: ['ES'], w: 0.4, names: 'TONU JAAN TOOMAS ARVO PEETER MART JURI ENN TIIT REIN ANDRES', places: [['TALLINN', 59.4, 24.75, '1'], ['HAAPSALU', 58.9, 23.5, '3'], ['NARVA', 59.4, 28.2, '4'], ['TARTU', 58.4, 26.7, '5'], ['VALGA', 57.8, 26, '6'], ['VILJANDI', 58.4, 25.6, '7'], ['PARNU', 58.4, 24.5, '8'], ['SAAREMAA', 58.25, 22.5, '0']] },
  { pfx: ['YL'], w: 0.4, names: 'JANIS ANDRIS JURIS ALDIS GUNTIS VALDIS IVARS KASPARS AIVARS ARNIS GIRTS ULDIS', places: [['RIGA', 56.95, 24.1, '23'], ['LIEPAJA', 56.5, 21, '23'], ['DAUGAVPILS', 55.9, 26.5, '23'], ['JELGAVA', 56.65, 23.7, '23'], ['VENTSPILS', 57.4, 21.6, '23'], ['VALMIERA', 57.5, 25.4, '23']] },
  { pfx: ['LY'], w: 0.6, names: 'JONAS VYTAS ALGIS RIMAS GEDAS ANTANAS KESTAS SAULIUS DARIUS TOMAS ARUNAS VIDAS', places: [['VILNIUS', 54.7, 25.3], ['KAUNAS', 54.9, 23.9], ['KLAIPEDA', 55.7, 21.1], ['SIAULIAI', 55.9, 23.3], ['PANEVEZYS', 55.7, 24.35], ['ALYTUS', 54.4, 24]] },
  { pfx: ['EW', 'EU'], w: 0.6, names: 'IVAN SERGEI ALEX VLAD NIKOLAI VICTOR ANDREI IGOR YURI GENNADY VASIL LEONID', places: [['MINSK', 53.9, 27.6, '1'], ['BORISOV', 54.2, 28.5, '2'], ['BREST', 52.1, 23.7, '3'], ['GRODNO', 53.7, 23.8, '4'], ['VITEBSK', 55.2, 30.2, '6'], ['MOGILEV', 53.9, 30.3, '7'], ['GOMEL', 52.4, 31, '8']] },
  { pfx: ['ER'], w: 0.1, names: 'ION VASILE SLAVA VALERY SERGIU ANDREI VICTOR NICOLAE', places: [['CHISINAU', 47, 28.85, '1'], ['TIRASPOL', 46.85, 29.6, '2'], ['BALTI', 47.75, 27.9, '3'], ['CAHUL', 45.9, 28.2, '5']] },
  { pfx: ['LX'], w: 0.1, names: 'JEAN PAUL MARC CLAUDE JOS PHIL ROMAIN NICO', places: [['LUXEMBOURG', 49.6, 6.1, '12'], ['ESCH', 49.5, 6, '12'], ['ETTELBRUCK', 49.85, 6.1, '12']] },
  { pfx: ['9H'], w: 0.1, names: 'JOE CHARLIE PAUL MARIO TONY JOHN FRANS IVAN', places: [['VALLETTA', 35.9, 14.5, '1'], ['SLIEMA', 35.9, 14.5, '1'], ['MOSTA', 35.9, 14.4, '1'], ['GOZO', 36.05, 14.25, '4']] },
  { pfx: ['5B'], w: 0.15, names: 'ANDREAS COSTAS GEORGE NICOS PANOS MARIOS STAVROS CHRIS', places: [['NICOSIA', 35.2, 33.4, '4'], ['LIMASSOL', 34.7, 33, '4'], ['LARNACA', 34.9, 33.6, '4'], ['PAPHOS', 34.8, 32.4, '4']] },
  // Middle East and Asia
  { pfx: ['TA'], w: 0.3, names: 'MEHMET AHMET MUSTAFA ALI HASAN MURAT AYDIN CEM TEVFIK KEMAL OSMAN SERKAN EMRE', places: [['ISTANBUL', 41, 29, '12'], ['ANKARA', 39.9, 32.9, '2'], ['IZMIR', 38.4, 27.1, '3'], ['BURSA', 40.2, 29.1, '3'], ['ANTALYA', 36.9, 30.7, '4'], ['ADANA', 37, 35.3, '5'], ['SAMSUN', 41.3, 36.3, '6'], ['TRABZON', 41, 39.7, '7']] },
  { pfx: ['4X', '4Z'], w: 0.4, names: 'DAVID MOSHE YOSSI AVI DOV URI AMIR RON BORIS ILAN SHLOMO ELI GADI', places: [['TEL AVIV', 32.1, 34.8, '1456'], ['HAIFA', 32.8, 35, '1456'], ['JERUSALEM', 31.8, 35.2, '1456'], ['BEER SHEVA', 31.25, 34.8, '1456'], ['NETANYA', 32.3, 34.85, '1456'], ['EILAT', 29.55, 34.95, '1456']] },
  { pfx: ['A6'], w: 0.15, names: 'AHMED ALI KHALID OMAR SAEED HAMAD RASHID MOHAMED', places: [['DUBAI', 25.2, 55.3, '1'], ['ABU DHABI', 24.45, 54.4, '1'], ['SHARJAH', 25.35, 55.4, '1'], ['FUJAIRAH', 25.1, 56.3, '1']] },
  { pfx: ['HZ'], w: 0.1, names: 'AHMED ALI ABDULLAH FAHAD KHALID NASSER SALEH TURKI', places: [['RIYADH', 24.7, 46.7, '1'], ['JEDDAH', 21.5, 39.2, '1'], ['DAMMAM', 26.4, 50.1, '1'], ['TABUK', 28.4, 36.6, '1']] },
  { pfx: ['9K'], w: 0.1, names: 'AHMED FAISAL ABDULLAH HAMAD YOUSEF BADER MOHAMED', places: [['KUWAIT CITY', 29.4, 48, '2'], ['SALMIYA', 29.3, 48.1, '2'], ['JAHRA', 29.35, 47.65, '2']] },
  { pfx: ['4L'], w: 0.1, names: 'GIA ZAZA DAVID LEVAN MAMUKA VAKHTANG OMARI TEMO', places: [['TBILISI', 41.7, 44.8, '1467', 'ABCDEFGHIJKLMNOPRTU'], ['KUTAISI', 42.25, 42.7, '1467', 'ABCDEFGHIJKLMNOPRTU'], ['BATUMI', 41.6, 41.6, '1467', 'QS']] },
  { pfx: ['EK'], w: 0.1, names: 'ARMEN KAREN ARAM GAGIK HAYK ASHOT VAHAN TIGRAN', places: [['YEREVAN', 40.2, 44.5], ['GYUMRI', 40.8, 43.85], ['VANADZOR', 40.8, 44.5]] },
  { pfx: ['UN'], w: 0.4, names: 'SERGEI ALEX VLAD YURI OLEG ANDREY VICTOR NURLAN MARAT SERIK YERLAN BOLAT', places: [['ALMATY', 43.25, 76.9, '7', 'G'], ['ASTANA', 51.2, 71.4, '7', 'B'], ['KARAGANDA', 49.8, 73.1, '7', 'P'], ['PAVLODAR', 52.3, 77, '7', 'F'], ['KOSTANAY', 53.2, 63.6, '7', 'L'], ['SHYMKENT', 42.3, 69.6, '7', 'N'], ['AKTOBE', 50.3, 57.2, '7', 'I'], ['ATYRAU', 47.1, 51.9, '7', 'O'], ['OSKEMEN', 49.95, 82.6, '7', 'J']] },
  { pfx: ['UK'], w: 0.1, names: 'RUSTAM TIMUR ALISHER ALEX SERGEI FARHOD ANVAR BAHROM', places: [['TASHKENT', 41.3, 69.25, '789', 'A'], ['SAMARKAND', 39.65, 66.95, '789', 'I'], ['BUKHARA', 39.8, 64.4, '789', 'L'], ['FERGANA', 40.4, 71.8, '789', 'G']] },
  {
    pfx: ['VU'],
    w: 0.7,
    names: 'RAM RAJ KUMAR SURESH RAVI MOHAN GOPAL PRASAD ANIL VIJAY SANJAY KRISHNA RAMESH DEV MANI ARUN',
    places: [['DELHI', 28.6, 77.2, '23'], ['MUMBAI', 19.1, 72.9, '23'], ['BANGALORE', 13, 77.6, '23'], ['CHENNAI', 13.1, 80.3, '23'], ['HYDERABAD', 17.4, 78.5, '23'], ['KOLKATA', 22.6, 88.4, '23'], ['PUNE', 18.5, 73.9, '23'], ['KOCHI', 9.9, 76.3, '23'], ['MYSORE', 12.3, 76.6, '23'], ['GOA', 15.5, 73.8, '23'], ['JAIPUR', 26.9, 75.8, '23']],
  },
  { pfx: ['AP'], w: 0.1, names: 'ALI AHMED KHALID IMRAN TARIQ ASIF NASIR HASAN', places: [['ISLAMABAD', 33.7, 73, '2'], ['LAHORE', 31.5, 74.3, '2'], ['KARACHI', 24.9, 67, '2']] },
  { pfx: ['4S'], w: 0.1, names: 'KAMAL NIMAL SUNIL ERNEST VICTOR NIHAL ROHAN AJITH', places: [['COLOMBO', 6.9, 79.9, '7'], ['KANDY', 7.3, 80.6, '7'], ['GALLE', 6.05, 80.2, '7']] },
  {
    pfx: ['BA', 'BD', 'BG', 'BH'],
    w: 1.2,
    names: 'WANG LI ZHANG LIU CHEN YANG ZHAO HUANG ZHOU WU XU SUN MA ZHU HU GUO LIN HE LUO WEI TAO JUN BIN',
    places: [
      ['BEIJING', 39.9, 116.4, '1', 'ABCDEFGHIJKLMNOPQRSTUVWX'], ['HARBIN', 45.8, 126.5, '2', 'ABCDEFGH'], ['CHANGCHUN', 43.9, 125.3, '2', 'IJKLMNOP'], ['DALIAN', 38.9, 121.6, '2', 'QRSTUVWX'], ['TIANJIN', 39.1, 117.2, '3', 'ABCDEF'], ['TAIYUAN', 37.9, 112.55, '3', 'STUVWX'],
      ['SHANGHAI', 31.2, 121.5, '4', 'ABCDEFGH'], ['QINGDAO', 36.1, 120.4, '4', 'IJKLMNOP'], ['NANJING', 32.05, 118.8, '4', 'QRSTUVWX'], ['HANGZHOU', 30.3, 120.2, '5', 'ABCDEFGH'], ['XIAMEN', 24.5, 118.1, '5', 'QRSTUVWX'], ['HEFEI', 31.8, 117.2, '6', 'ABCDEFGH'],
      ['ZHENGZHOU', 34.75, 113.6, '6', 'IJKLMNOP'], ['WUHAN', 30.6, 114.3, '6', 'QRSTUVWX'], ['CHANGSHA', 28.2, 112.9, '7', 'ABCDEFGH'], ['GUANGZHOU', 23.1, 113.3, '7', 'IJKLMNOP'], ['SHENZHEN', 22.5, 114.1, '7', 'IJKLMNOP'], ['NANNING', 22.8, 108.4, '7', 'QRSTUVWX'],
      ['CHENGDU', 30.7, 104.1, '8', 'ABCDEF'], ['CHONGQING', 29.6, 106.55, '8', 'GHIJKL'], ['KUNMING', 25, 102.7, '8', 'STUVWX'], ['XIAN', 34.3, 108.9, '9', 'ABCDEF'], ['LANZHOU', 36.1, 103.8, '9', 'GHIJKL'], ['URUMQI', 43.8, 87.6, '0', 'ABCDEF'],
    ],
  },
  { pfx: ['VR'], w: 0.15, names: 'CHAN WONG LEE CHEUNG KEN PETER ALEX STEVE HO TONY', places: [['HONG KONG', 22.3, 114.2, '2'], ['KOWLOON', 22.3, 114.2, '2'], ['LANTAU', 22.3, 113.9, '2']] },
  { pfx: ['JT'], w: 0.1, names: 'BAT GANA BOLD CHAK DORJ NYAM TUMUR', places: [['ULAANBAATAR', 47.9, 106.9, '1']] },
  { pfx: ['HS', 'E2'], w: 0.4, names: 'SOMCHAI CHAI NARONG WAN PRASIT TONY KIT ANAN SURAT CHAMP BOON SAK', places: [['BANGKOK', 13.75, 100.5, '1'], ['PATTAYA', 12.9, 100.9, '2'], ['KORAT', 15, 102.1, '3'], ['KHON KAEN', 16.4, 102.8, '4'], ['CHIANG MAI', 18.8, 99, '5'], ['PHITSANULOK', 16.8, 100.3, '6'], ['HUA HIN', 12.6, 99.95, '7'], ['PHUKET', 7.9, 98.4, '8'], ['HAT YAI', 7, 100.5, '9']] },
  { pfx: ['9M'], w: 0.3, names: 'AHMAD TAN LIM RAZAK ZUL AZMAN WONG RAJ HASSAN LEE NOR JOHAN', places: [['KUALA LUMPUR', 3.1, 101.7, '2'], ['PENANG', 5.4, 100.3, '2'], ['IPOH', 4.6, 101.1, '2'], ['MELAKA', 2.2, 102.25, '2'], ['JOHOR', 1.5, 103.75, '2'], ['SABAH', 6, 116.1, '6'], ['KUCHING', 1.55, 110.35, '8']] },
  { pfx: ['9V'], w: 0.1, names: 'TAN LIM LEE JAMES DAVID SELVA ONG JOHN', places: [['SINGAPORE', 1.35, 103.8, '1']] },
  // Africa
  { pfx: ['CN'], w: 0.2, names: 'MOHAMED HASSAN AHMED SAID KAMAL RACHID ALI AZIZ YOUSSEF', places: [['RABAT', 34, -6.8, '8'], ['CASABLANCA', 33.6, -7.6, '8'], ['MARRAKECH', 31.6, -8, '8'], ['TANGIER', 35.8, -5.8, '8'], ['AGADIR', 30.4, -9.6, '8'], ['FES', 34, -5, '8']] },
  { pfx: ['7X'], w: 0.15, names: 'AHMED MOHAMED KARIM SAID OMAR FARID NACER RACHID', places: [['ALGIERS', 36.75, 3.05], ['ORAN', 35.7, -0.6], ['CONSTANTINE', 36.4, 6.6], ['ANNABA', 36.9, 7.75], ['SETIF', 36.2, 5.4]] },
  { pfx: ['SU'], w: 0.1, names: 'AHMED MOHAMED SAID HOSSAM KHALED MAGDI ADEL TAREK', places: [['CAIRO', 30, 31.2, '1'], ['ALEXANDRIA', 31.2, 29.9, '1'], ['LUXOR', 25.7, 32.6, '1']] },
  { pfx: ['6W'], w: 0.1, names: 'MAMADOU IBRAHIMA CHEIKH OUSMANE ALIOUNE MOUSSA ABDOU', places: [['DAKAR', 14.7, -17.4, '1'], ['ZIGUINCHOR', 12.6, -16.3, '2'], ['SAINT LOUIS', 16, -16.5, '4'], ['THIES', 14.8, -16.9, '7']] },
  { pfx: ['9G'], w: 0.1, names: 'KOFI KWAME KWESI YAW KOJO EMMANUEL SAMUEL JOE', places: [['ACCRA', 5.6, -0.2, '15'], ['KUMASI', 6.7, -1.6, '15'], ['TAMALE', 9.4, -0.85, '15']] },
  { pfx: ['5N'], w: 0.1, names: 'EMEKA CHIDI TUNDE SEGUN MUSA IBRAHIM YUSUF FEMI', places: [['LAGOS', 6.5, 3.4, '0'], ['ABUJA', 9.1, 7.4, '0'], ['IBADAN', 7.4, 3.9, '1'], ['ENUGU', 6.45, 7.5, '4'], ['JOS', 9.9, 8.9, '6'], ['KANO', 12, 8.5, '8'], ['KADUNA', 10.5, 7.4, '9']] },
  { pfx: ['5Z'], w: 0.1, names: 'JOHN PETER KAMAU JAMES TED DAVID OTIENO MWANGI', places: [['NAIROBI', -1.3, 36.8, '4'], ['MOMBASA', -4.05, 39.7, '4'], ['KISUMU', -0.1, 34.75, '4'], ['NAKURU', -0.3, 36.1, '4']] },
  { pfx: ['5H'], w: 0.1, names: 'JUMA HAMISI JOSEPH ALI SALIM DANIEL MIKE BARAKA', places: [['DAR ES SALAAM', -6.8, 39.3, '3'], ['ZANZIBAR', -6.2, 39.2, '1'], ['ARUSHA', -3.4, 36.7, '2'], ['MOROGORO', -6.8, 37.7, '4'], ['MWANZA', -2.5, 32.9, '9'], ['DODOMA', -6.2, 35.75, '0']] },
  { pfx: ['Z2'], w: 0.1, names: 'TENDAI JOHN MOLLY DAVE FARAI PETER TATENDA', places: [['HARARE', -17.8, 31, '1'], ['BULAWAYO', -20.15, 28.6, '1'], ['MUTARE', -19, 32.65, '1']] },
  { pfx: ['A2'], w: 0.1, names: 'THABO KAGISO MPHO TEBOGO JOHN PETER DAN', places: [['GABORONE', -24.65, 25.9, '25'], ['FRANCISTOWN', -21.2, 27.5, '25'], ['MAUN', -20, 23.4, '25']] },
  { pfx: ['V5'], w: 0.1, names: 'GUNTER JOHAN DERICK HANS WERNER FRITZ PIET KLAUS', places: [['WINDHOEK', -22.6, 17.1, '1'], ['SWAKOPMUND', -22.7, 14.5, '1'], ['OTJIWARONGO', -20.5, 16.65, '1'], ['TSUMEB', -19.2, 17.7, '1']] },
  // Americas
  { pfx: ['KL'], w: 0.15, names: 'JOHN BOB MIKE JIM DAVE BILL STEVE LARRY DAN RICK', places: [['ANCHORAGE', 61.2, -149.9, '7'], ['FAIRBANKS', 64.8, -147.7, '7'], ['JUNEAU', 58.3, -134.4, '7'], ['KENAI', 60.55, -151.3, '7'], ['WASILLA', 61.6, -149.4, '7']] },
  { pfx: ['KP', 'NP', 'WP'], w: 0.3, names: 'JOSE LUIS CARLOS ANGEL PEDRO RAFAEL HECTOR EDWIN VICTOR WILLIE JUAN RAMON', places: [['SAN JUAN', 18.45, -66.1, '4'], ['PONCE', 18, -66.6, '4'], ['MAYAGUEZ', 18.2, -67.1, '4'], ['ARECIBO', 18.45, -66.7, '4'], ['CAGUAS', 18.2, -66, '4']] },
  { pfx: ['CO', 'CM'], w: 0.6, names: 'JOSE PEDRO LAZARO CARLOS JORGE RAUL OSCAR ALEXIS DOUGLAS EDUARDO REINALDO JUAN PABLO ORLANDO', places: [['HAVANA', 23.1, -82.4, '2'], ['PINAR DEL RIO', 22.4, -83.7, '1'], ['MATANZAS', 23.05, -81.6, '5'], ['SANTA CLARA', 22.4, -79.95, '6'], ['CIENFUEGOS', 22.15, -80.45, '6'], ['CAMAGUEY', 21.4, -77.9, '7'], ['HOLGUIN', 20.9, -76.25, '8'], ['SANTIAGO', 20, -75.8, '8']] },
  { pfx: ['HI'], w: 0.15, names: 'JULIO RAFAEL JOSE LUIS TEO EDWIN PEDRO MANUEL', places: [['SANTO DOMINGO', 18.5, -69.9, '8'], ['SANTIAGO', 19.45, -70.7, '3']] },
  { pfx: ['6Y'], w: 0.1, names: 'LLOYD ERROL WINSTON DESMOND KEITH TREVOR GEORGE', places: [['KINGSTON', 18, -76.8, '5'], ['MONTEGO BAY', 18.5, -77.9, '5'], ['MANDEVILLE', 18.05, -77.5, '5']] },
  { pfx: ['9Y'], w: 0.1, names: 'JOHN RAVI ANTHONY PATRICK KELVIN ROGER KRISHNA', places: [['PORT OF SPAIN', 10.65, -61.5, '4'], ['SAN FERNANDO', 10.3, -61.45, '4'], ['TOBAGO', 11.2, -60.7, '4']] },
  { pfx: ['TI'], w: 0.15, names: 'CARLOS JOSE LUIS MARIO OSCAR KEKO RODRIGO JORGE', places: [['SAN JOSE', 9.9, -84.1, '2'], ['CARTAGO', 9.85, -83.9, '3'], ['HEREDIA', 10, -84.1, '4'], ['ALAJUELA', 10, -84.2, '5'], ['LIMON', 10, -83, '6'], ['LIBERIA', 10.6, -85.4, '7'], ['PUNTARENAS', 9.98, -84.8, '8']] },
  { pfx: ['HK'], w: 0.3, names: 'CARLOS JORGE LUIS JAIRO HERNAN ALVARO PEDRO OSCAR GERMAN FABIO GUSTAVO JUAN', places: [['BOGOTA', 4.7, -74.1, '3'], ['BARRANQUILLA', 11, -74.8, '1'], ['CARTAGENA', 10.4, -75.5, '1'], ['CUCUTA', 7.9, -72.5, '2'], ['MEDELLIN', 6.25, -75.6, '4'], ['CALI', 3.45, -76.5, '5'], ['PEREIRA', 4.8, -75.7, '6'], ['MANIZALES', 5.05, -75.5, '6'], ['BUCARAMANGA', 7.1, -73.1, '7'], ['PASTO', 1.2, -77.3, '8']] },
  { pfx: ['YV', 'YY'], w: 0.3, names: 'JOSE LUIS CARLOS PEDRO RAFAEL ALEXIS FREDDY JESUS RAMON NELSON OMAR EDGAR', places: [['CARACAS', 10.5, -66.9, '5'], ['MARACAIBO', 10.65, -71.6, '1'], ['MERIDA', 8.6, -71.15, '2'], ['SAN CRISTOBAL', 7.8, -72.2, '2'], ['BARQUISIMETO', 10.05, -69.3, '3'], ['VALENCIA', 10.2, -68, '4'], ['MARACAY', 10.25, -67.6, '4'], ['BARCELONA', 10.1, -64.7, '6'], ['MARGARITA', 11, -63.9, '7']] },
  { pfx: ['HC'], w: 0.15, names: 'JORGE LUIS CARLOS PEDRO RICARDO ALFREDO FABRICIO HERNAN', places: [['QUITO', -0.2, -78.5, '1'], ['GUAYAQUIL', -2.2, -79.9, '2'], ['MANTA', -0.95, -80.7, '4'], ['CUENCA', -2.9, -79, '5']] },
  { pfx: ['OA'], w: 0.15, names: 'JORGE LUIS CARLOS CESAR JOSE WALTER RAUL VICTOR PERCY', places: [['LIMA', -12.05, -77, '4'], ['PIURA', -5.2, -80.6, '1'], ['ICA', -14.1, -75.7, '5'], ['AREQUIPA', -16.4, -71.5, '6'], ['CUSCO', -13.5, -72, '7'], ['IQUITOS', -3.75, -73.25, '8']] },
  { pfx: ['CE'], w: 0.4, names: 'JUAN CARLOS LUIS PATRICIO SERGIO HERNAN ROBERTO MARCO JAIME CLAUDIO PEDRO DANIEL MARCELO', places: [['SANTIAGO', -33.45, -70.7, '3'], ['IQUIQUE', -20.2, -70.1, '1'], ['ANTOFAGASTA', -23.65, -70.4, '1'], ['VALPARAISO', -33, -71.6, '2'], ['LA SERENA', -29.9, -71.25, '2'], ['TALCA', -35.4, -71.7, '4'], ['CONCEPCION', -36.8, -73, '5'], ['TEMUCO', -38.7, -72.6, '6'], ['VALDIVIA', -39.8, -73.2, '6'], ['PUERTO MONTT', -41.5, -72.9, '7'], ['PUNTA ARENAS', -53.15, -70.9, '8']] },
  { pfx: ['CX'], w: 0.3, names: 'JORGE CARLOS JUAN LUIS GUSTAVO MARIO ALVARO DANIEL RUBEN TOM WALTER', places: [['MONTEVIDEO', -34.9, -56.2, '', 'ABC'], ['CANELONES', -34.5, -56.3, '', 'D'], ['SAN JOSE', -34.35, -56.7, '', 'E'], ['PAYSANDU', -32.3, -58.1, '', 'I'], ['SALTO', -31.4, -57.95, '', 'J'], ['MALDONADO', -34.9, -54.95, '', 'R'], ['MINAS', -34.4, -55.2, '', 'S']] },
  { pfx: ['ZP'], w: 0.1, names: 'JUAN CARLOS JOSE LUIS TOM RAMON VICTOR HUGO', places: [['ASUNCION', -25.3, -57.6, '56']] },
  { pfx: ['CP'], w: 0.1, names: 'JUAN CARLOS JOSE LUIS HUGO MARIO RENE WALTER', places: [['LA PAZ', -16.5, -68.15, '1'], ['COCHABAMBA', -17.4, -66.2, '5'], ['SANTA CRUZ', -17.8, -63.2, '6']] },
  // Pacific
  { pfx: ['3D'], w: 0.1, names: 'TONY JONE SIMI RAJ ANTOINE MIKE VIJAY', places: [['SUVA', -18.15, 178.4, '2'], ['NADI', -17.8, 177.4, '2'], ['LAUTOKA', -17.6, 177.45, '2']] },
  { pfx: ['FK'], w: 0.1, names: 'JEAN MICHEL ERIC REMI PATRICK ALAIN DANIEL', places: [['NOUMEA', -22.3, 166.45, '8'], ['KONE', -21.05, 164.85, '8']] },
]

const ANTS: [string, number][] = [['DIPOLE', 0], ['VERTICAL', -2], ['EFHW', -1], ['YAGI', 7], ['LOOP', 1], ['G5RV', 0], ['HEXBEAM', 5], ['WIRE', -3]]
const RIGS = ['IC7300', 'K3', 'FT991', 'TS590', 'FT710', 'K4', 'FTDX10', 'IC7610', 'TS890', 'HOMEBREW']
const QRP_RIGS = ['QMX', 'KX2', 'KX3', 'IC705', 'QCX', 'FT818']
const A_Z = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']

export type Op = {
  call: string
  name: string
  qth: string
  loc: LatLon
  watts: number
  ant: string
  antGain: number
  rig: string
  wpm: number
  fist: Fist
  bt: boolean // sends BT between thoughts
  wx: string
  lazyRst: boolean // sends 599 whatever your signal
  park: string // a POTA park near them, used if they go out activating
}

// POTA reference prefix by country (first callsign prefix of the region)
export const PARK: Record<string, string> = {
  K: 'US', VE: 'CA', XE: 'MX', G: 'GB', GM: 'GB', GW: 'GB', GI: 'GB', DL: 'DE', F: 'FR', EA: 'ES', I: 'IT', IT: 'IT', IS: 'IT', PA: 'NL', OK: 'CZ', SP: 'PL', OH: 'FI', SM: 'SE',
  UA: 'RU', JA: 'JP', HL: 'KR', BV: 'TW', YB: 'ID', DU: 'PH', VK: 'AU', ZL: 'NZ', PY: 'BR', LU: 'AR', ZS: 'ZA', KH: 'US',
  UR: 'UA', ON: 'BE', OE: 'AT', HB: 'CH', HA: 'HU', LZ: 'BG', YO: 'RO', YU: 'RS', '9A': 'HR', S5: 'SI', E7: 'BA', Z3: 'MK', OM: 'SK', SV: 'GR', CT: 'PT',
  EI: 'IE', LA: 'NO', OZ: 'DK', TF: 'IS', ES: 'EE', YL: 'LV', LY: 'LT', EW: 'BY', ER: 'MD', LX: 'LU', '9H': 'MT', '5B': 'CY',
  TA: 'TR', '4X': 'IL', A6: 'AE', HZ: 'SA', '9K': 'KW', '4L': 'GE', EK: 'AM', UN: 'KZ', UK: 'UZ', VU: 'IN', AP: 'PK', '4S': 'LK', BA: 'CN', VR: 'HK', JT: 'MN', HS: 'TH', '9M': 'MY', '9V': 'SG',
  CN: 'MA', '7X': 'DZ', SU: 'EG', '6W': 'SN', '9G': 'GH', '5N': 'NG', '5Z': 'KE', '5H': 'TZ', Z2: 'ZW', A2: 'BW', V5: 'NA',
  KL: 'US', KP: 'US', CO: 'CU', HI: 'DO', '6Y': 'JM', '9Y': 'TT', TI: 'CR', HK: 'CO', YV: 'VE', HC: 'EC', OA: 'PE', CE: 'CL', CX: 'UY', ZP: 'PY', CP: 'BO', '3D': 'FJ', FK: 'NC',
}

/** How likely someone there is on the air: nobody's on at 3am local (well, almost nobody). */
export function onAir(p: LatLon, d: Date) {
  const h = localHour(p, d)
  return h >= 7 && h < 23 ? 1 : h >= 5 && h < 7 ? 0.4 : 0.1
}

/** Weather that fits the latitude, the season and whether the sun is up. */
export function wxAt(p: LatLon, d: Date) {
  const lat = Math.abs(p.lat)
  const summer = Math.cos((2 * Math.PI * (d.getUTCMonth() - 6.5)) / 12) * Math.sign(p.lat) // 1 in late July up north, -1 down south
  const c = Math.round(34 - 0.45 * lat + 0.25 * lat * summer + rand(-6, 6))
  const sky = ['CLOUDY', 'WINDY', 'FOG', 'OVERCAST', c <= 1 ? 'SNOW' : 'RAIN', sunElevation(p, d) > 0 ? 'SUNNY' : 'CLEAR']
  return `${pick(sky)} ${c} C`
}

function weightedRegion(d: Date) {
  const w = REGIONS.map(r => r.w * onAir({ lat: r.places[0][1], lon: r.places[0][2] }, d))
  let x = Math.random() * w.reduce((a, b) => a + b)
  return REGIONS.find((_, i) => (x -= w[i]) < 0) ?? REGIONS[0]
}

export function randomOp(d: Date): Op {
  const r = weightedRegion(d)
  const [qth, lat, lon, area, sfx] = pick(r.places)
  const call =
    pick(r.pfx) + pick([...(area || '0123456789')]) + pick([...(sfx ?? A_Z)]) + Array.from({ length: Math.floor(Math.random() * 3) }, () => pick(A_Z)).join('')
  const watts = pick([5, 5, 10, 50, 100, 100, 100, 100, 100, 100, 500, 1000, 1500, 2000])
  const [ant, antGain] = pick(ANTS)
  const loc = { lat: lat + rand(-1, 1), lon: lon + rand(-1, 1) }
  return {
    call,
    name: pick(r.names.split(' ')),
    qth,
    loc,
    watts,
    ant,
    antGain,
    rig: pick(watts <= 10 ? QRP_RIGS : RIGS),
    wpm: Math.round(rand(14, 32)),
    fist: Math.random() < 0.3 ? MACHINE : { dah: rand(2.6, 4), gap: rand(0.7, 1.4), jitter: rand(0.02, 0.06) },
    bt: Math.random() < 0.7,
    wx: wxAt(loc, d),
    lazyRst: Math.random() < 0.3,
    park: `${PARK[r.pfx[0]]}-${String(Math.floor(rand(1, 10000))).padStart(4, '0')}`,
  }
}

/** Report for a signal: R from SNR, S from the meter, T always 9. */
export function rst(op: Op, dbm: number, snr: number) {
  if (op.lazyRst) return '599'
  const r = snr > 10 ? 5 : snr > 5 ? 4 : 3
  const s = Math.min(9, Math.max(1, Math.round(9 + (dbm + 73) / 6)))
  return `${r}${s}9`
}

/** Their CWops member number. From the call, so it's the same every week, and for friends saved before there was a CWT. */
export const cwtNr = (op: Op) => String(1 + [...op.call].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 3700, 0))

const greet = (op: Op, d: Date) => {
  const h = localHour(op.loc, d)
  return h < 12 ? 'GM' : h < 18 ? 'GA' : 'GE'
}
/** Between two thoughts: BT, or just a space for those who don't bother. */
const bt = (a: Op) => (a.bt ? ' = ' : ' ')
const times = (n: number, x: string) => Array(n).fill(x).join(' ')

/** A human slip now and then: a wrong letter, the error signal, and the word again. */
export const slip = (text: string, chance: number) =>
  text
    .split(' ')
    .map(w => {
      if (w.length < 3 || Math.random() >= chance) return w
      const k = 1 + Math.floor(Math.random() * (w.length - 1))
      return `${w.slice(0, k)}${pick([...'ETIANMS'].filter(c => c !== w[k]))} EEE ${w}`
    })
    .join(' ')

// '~' is the SK prosign, '(' is KN, '#' is BK (see morse.ts)
export const msg = {
  cq: (a: Op) => pick([`CQ CQ CQ DE ${a.call} ${a.call} K`, `CQ CQ DE ${a.call} ${a.call} ${a.call} K`, `CQ CQ CQ DE ${a.call} ${a.call} PSE K`]),
  answer: (b: Op, to: string) => pick([`${to} DE ${b.call} ${b.call} K`, `${to} DE ${b.call} K`, `DE ${b.call} ${b.call}`]),
  /** First full over: report, name, QTH. tnx: the name we copied from them, if any. again: the name of someone we've worked before. weak: they may struggle to copy us too. */
  info: (a: Op, to: string, report: string, d: Date, { tnx, again, weak = false }: { tnx?: string; again?: string; weak?: boolean } = {}) => {
    const n = (weak ? 3 : 2) - (again ? 1 : 0) // an old friend needs less of an introduction
    return [
      `${to} DE ${a.call} ${again ? `${greet(a, d)} ${again} TNX AGN` : tnx ? `R TNX ${tnx}` : `${greet(a, d)} TNX FER CALL`}`,
      `UR RST ${times(weak ? 3 : 2, report)}`,
      `NAME ${times(n, a.name)}`,
      `QTH ${times(n, a.qth)}`,
      `HW? ${to} DE ${a.call} (`,
    ].join(bt(a))
  },
  /** Report and out, the way most DX QSOs go. Half of them cut the nines. */
  quick: (a: Op, to: string, report: string, d: Date, { again, weak = false }: { again?: string; weak?: boolean } = {}) => {
    const r = times(weak ? 3 : 2, Math.random() < 0.5 ? report.replace(/9/g, 'N') : report)
    if (again) return `${to} DE ${a.call} ${greet(a, d)} ${again} TNX AGN UR ${r} BK`
    return pick([`${to} DE ${a.call} ${greet(a, d)} UR ${r} BK`, `R ${to} UR ${r} TU BK`, `${to} DE ${a.call} TNX UR RST ${r} K`])
  },
  station: (a: Op, to: string, name?: string) =>
    [`${to} DE ${a.call} R FB ${name ?? 'OM'}`, `RIG ${a.rig} PWR ${a.watts} W`, `ANT ${a.ant}`, `WX ${a.wx}`, `${to} DE ${a.call} (`].join(bt(a)),
  /** You asked for something ("NAME?"): just that, twice. */
  asked: (a: Op, asks: Ask[], report: string, park?: string) => {
    const item: Record<Ask, string> = {
      name: `NAME ${times(2, a.name)}`,
      qth: `QTH ${times(2, a.qth)}`,
      rst: `UR RST ${times(2, report)}`,
      rig: `RIG ${times(2, a.rig)}`,
      ant: `ANT ${times(2, a.ant)}`,
      pwr: `PWR ${times(2, `${a.watts} W`)}`,
      wx: `WX ${times(2, a.wx)}`,
      call: `DE ${times(2, a.call)}`,
      park: park ? times(2, park) : 'NO PARK HR',
      nr: `NR ${times(2, cwtNr(a))}`,
    }
    return `${asks.map(k => item[k]).join(bt(a))} BK`
  },
  /** They missed part of your over. */
  missed: (what: string) => pick([`${what}?`, `PSE ${what} AGN BK`, `PSE RPT ${what} BK`, `${pick(CONDITIONS)} PSE ${what} AGN BK`]),
  /** They missed all of it. */
  missedAll: () => pick(['AGN?', 'PSE AGN', '?', 'PSE RPT', `${pick(CONDITIONS)} PSE RPT`]),
  /** You're too fast for them. */
  tooFast: () => pick(['PSE QRS', 'QRS PSE', 'PSE QRS QRS']),
  bye: (a: Op, to: string, name?: string) => `${to} DE ${a.call} R TNX FER QSO ${name ?? 'OM'}${bt(a)}73 ES GUD DX ${to} DE ${a.call} ~`,
  lastBye: (a: Op, to: string, name?: string) => `TU ${name ? `${name} ` : ''}73 ${to} DE ${a.call} ~ E E`,
  busy: () => pick(['QRL', 'C', 'YES', 'QRL PSE QSY', 'PSE QSY']),
  // POTA: short and fast. Activators rarely send their park; hunters read it off the spots.
  potaCq: (a: Op) => pick([`CQ POTA CQ POTA DE ${a.call} ${a.call} K`, `CQ POTA DE ${a.call} ${a.call} POTA K`, `CQ POTA CQ POTA DE ${a.call} K`]),
  potaCall: (h: Op) => pick([h.call, h.call, `${h.call} ${h.call}`, `DE ${h.call}`]),
  potaReport: (to: string, r: string, again?: string) => again ? `${to} GM ${again} UR ${r} ${r} BK` : pick([`${to} ${r} ${r} BK`, `${to} UR ${r} BK`, `${to} GM UR ${r} ${r} BK`, `${to} TU ${r} BK`]),
  potaHunterReply: (r: string, again?: string) => again ? `BK TU ${again} UR ${r} ${r} 73 BK` : pick([`BK TU UR ${r} ${r} 73 BK`, `R TU ${r} ${r} 73`, `BK TU ${r} 73 BK`, `RR UR ${r} TU 73 E E`]),
  potaTu: (a: Op) => pick(['TU 73 QRZ?', `TU 73 DE ${a.call}`, 'TU QRZ?', `E E TU ${a.call}`]),
  // CWT: no report, no K
  cwtCq: (a: Op) => pick([`CQ CWT ${a.call} ${a.call}`, `CQ CWT ${a.call}`, `CWT ${a.call} ${a.call}`, `CQ CWT DE ${a.call}`]),
  cwtExchange: (a: Op) => `${a.name} ${cwtNr(a)}`,
  cwtTu: (a: Op) => pick([`TU ${a.call}`, `TU ${a.call} CWT`, `TU CWT ${a.call}`, `R TU ${a.call}`]),
}

const CONDITIONS = ['QRM', 'QRN', 'QSB']

const CALL = /^([A-Z]{1,2}|\d[A-Z]|[A-Z]\d)\d[A-Z]{1,4}(\/[A-Z0-9]+)?$/
export const isCall = (t: string) => CALL.test(t)

/** Same call, or one letter wrong, missing or extra: close enough for an op to know you mean them. */
export function nearCall(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (i === a.length && i === b.length) return true
  const [x, y] = [a.slice(i), b.slice(i)]
  return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y
}

const NAME_STOP = new Set(['AGN', 'PSE', 'QTH', 'RST', 'UR', 'WX', 'RIG', 'ANT', 'PWR', 'HW', 'HW?', 'ES', 'BK', 'K', '=', '#', '(', '~'])
/** The name after NAME/NM/OP, copied the way a person would: "J ON JON" is JON (the most repeated word or run-together pair, then the longest). */
function copyName(words: string[]) {
  const i = words.findIndex(w => w === 'NAME' || w === 'NM' || w === 'OP')
  if (i < 0) return undefined
  const near: string[] = []
  for (const w of words.slice(i + 1, i + 5)) {
    if (NAME_STOP.has(w)) break
    if (w !== 'IS' && w !== 'HR') near.push(w)
  }
  const cands = [...near, ...near.slice(1).map((w, j) => near[j] + w)].filter(w => /^[A-Z]{2,}$/.test(w))
  const n = (w: string) => cands.filter(c => c === w).length
  return cands.sort((a, b) => n(b) - n(a) || b.length - a.length)[0]
}

/** Your name when they asked for it: "JONO JONO BK" will do, without NAME in front. */
export function answeredName(o: Over) {
  const filler = new Set(['R', 'RR', 'DE', 'BK', 'MY', 'ES', 'OK', 'UR', 'RST', 'TU'])
  return o.name ?? copyName(['NAME', ...o.text.split(' ').filter(w => !filler.has(w) && !isCall(w))])
}

const CWT_FILLER = new Set('TU R RR UR K BK NAME NR NBR ES CQ CWT TEST AGN QSL E EE 73 5NN 599 = # ( ~ +'.split(' '))
/** Your CWT exchange: your name, then your CWops number, or your state, province, country prefix or CWA. name: the one they already have, so a bare "MA" is not taken for it. */
export function cwtExchange(text: string, name?: string) {
  const words = text
    .replace(/\bG[MAE] (?=[A-Z]{3})/g, '') // a greeting, but "BOB GA" is in Georgia
    .split(' ')
    .filter((w, i, all) => !CWT_FILLER.has(w) && !isCall(w) && !(w === 'DE' && isCall(all[i + 1] ?? ''))) // "BOB DE" is in Delaware
  name ??= words.find(w => /^[A-Z]{2,}$/.test(w))
  return { name, nr: words.findLast(w => w !== name && /^([\dTN]+|[A-Z]{1,3}|[A-Z]{1,2}\d|\d[A-Z]\d?)$/.test(w)) }
}

export type Ask = 'name' | 'qth' | 'rst' | 'rig' | 'ant' | 'pwr' | 'wx' | 'call' | 'park' | 'nr'
const ASKS: Record<string, Ask> = { NAME: 'name', NM: 'name', OP: 'name', QTH: 'qth', RST: 'rst', RIG: 'rig', ANT: 'ant', PWR: 'pwr', WX: 'wx', CALL: 'call', PARK: 'park', REF: 'park', NR: 'nr', NBR: 'nr' }
const ITEM = `(?:${Object.keys(ASKS).join('|')})`
const ITEMS = `\\b(${ITEM}(?: (?:ES )?${ITEM})*)`
// "NAME?", "NAME ES QTH?", "RST AGN", "NAME PSE AGN", or an over that ends in "PSE NAME" / "AGN NAME"
const END = '(?= ?(?:K|BK|KN|[(#+])?$)'
const ASKED = new RegExp(`${ITEMS}(?:\\?| (?:PSE )?AGN(?: PSE)?(?:\\?|${END}))|\\b(?:PSE|AGN) ${ITEMS}${END}`, 'g')
const askedFor = (t: string) => [...new Set([...t.matchAll(ASKED)].flatMap(m => (m[1] ?? m[2]).split(' ').flatMap(w => ASKS[w] ?? [])))]

// the "dit dit" that ends a QSO, on its own or before a K. Not a longer run of E's: that's an error signal.
const DIT_DIT = /(?<!\bE )\bE ?E(?: K)?$/

/** Does this end the way an op hands over (K, KN, BK, SK, AR, '?' or dit dit)? */
export const handsOver = (over: string) => /(^|\s)(K|BK|KN)$|[(~#+?]$/.test(over.trim()) || DIT_DIT.test(over.trim())

/** What a station copies from your over. */
export function parseOver(text: string) {
  // forgive a learner's fist: drop undecodable letters and punctuation, and a '?' sent after a word gap still belongs to the word
  const t = text.toUpperCase().replace(/[*.,:;'"!]/g, '').replace(/\s+\?/g, '?').replace(/\s+/g, ' ').trim()
    // RPT is "repeat", same as AGN, except in "TNX FER RPT" or "UR RPT 579", where it's your report
    .replace(/(?<!\b(?:TNX|FER|UR|TU|FB|MY) )\bRPT\b(?! (?:IS )?[1-5])/g, 'AGN')
  const words = t.split(' ')
  const calls = words.map(w => w.replace(/\?+$/, '')).filter(isCall)
  const de = /\bDE ([A-Z0-9/]+)/.exec(t)?.[1]
  const qth = /\bQTH (?:(?:IS|HR) )?([A-Z]{2,})/.exec(t)?.[1]
  return {
    text: t,
    calls,
    de: de && isCall(de) ? de : undefined,
    cq: words.includes('CQ'),
    qrl: words.some(w => w.startsWith('QRL')),
    agn: /^(AGN|PSE AGN|\?+)\??$/.test(t) || words.includes('AGN'),
    qrs: words.includes('QRS'),
    bye: words.some(w => w === '73' || w === '~' || w === 'SK' || w === 'GB') || t.endsWith('TU') || DIT_DIT.test(t),
    name: copyName(words),
    qth: qth && !NAME_STOP.has(qth) && !ASKS[qth] ? qth : undefined,
    // right after RST/UR a person expects a report, so "5 79" still reads as 579
    rst: /\b(?:RST|UR)(?: IS)? ([1-5]) ?([1-9N]) ?([1-9N])\b/.exec(t)?.slice(1).join('') ?? /\b([345][1-9N][9N])\b/.exec(t)?.[1],
    asks: askedFor(t),
    lost: [] as Lost[], // what they missed of it: see copyThrough
    /** Partial call with '?', e.g. "K1A?" or "?" alone. QRZ? and AGN? ask everyone to call again. */
    partial: /(^|\s)(?!(?:QRZ|AGN|CALL|NAME)\?)([A-Z0-9/]*)\?$/.exec(t)?.[2],
  }
}

export type Over = ReturnType<typeof parseOver>
type Lost = 'name' | 'rst' | 'qth'

/** What's left of your over at this SNR: near the noise they miss your report, name or QTH, less often if you sent it more than once. */
export function copyThrough(o: Over, snr: number): Over {
  const miss = Math.min(0.6, Math.max(0, (10 - snr) / 16))
  const words = o.text.split(' ')
  const lost = (['name', 'rst', 'qth'] as const).filter(k => o[k] && Math.random() < miss ** Math.max(1, words.filter(w => w === o[k]).length))
  return { ...o, lost, name: lost.includes('name') ? undefined : o.name, rst: lost.includes('rst') ? undefined : o.rst, qth: lost.includes('qth') ? undefined : o.qth }
}

// in a CWT, sent and rcvd hold the numbers (or state, province, prefix) instead of reports
export type LogFields = { call: string; sent: string; rcvd: string; name: string; qth: string; park?: string } // park: theirs, when you hunt them
/** What really happened: what they sent you (rcvd), what they copied from you (sent), and whether they logged you. */
export type Qso = LogFields & { status: 'open' | 'logged' | 'abandoned'; wpm?: number; you?: string } // wpm: their speed when the QSO started; you: your call as they logged it
/** wrong: the true value of every field you got wrong ('—' when there was none). */
export type Check = { valid: boolean; note: string; wrong: Partial<LogFields> }

const FIELDS = ['call', 'sent', 'rcvd', 'name', 'qth', 'park'] as const
// cut numbers: 5NN is 599, T is 0
const norm = (k: keyof LogFields, v = '') => {
  const t = v.trim().toUpperCase()
  return k === 'sent' || k === 'rcvd' ? t.replace(/N/g, '9').replace(/T/g, '0') : t
}

/** Your log entry against the QSO it most likely is: the latest with the same call, a near call, or any call. me: your call, if you set it. */
export function checkQso(e: LogFields, qsos: Qso[], me = ''): { q?: Qso; check: Check } {
  const q = qsos.findLast(q => q.call === norm('call', e.call)) ?? qsos.findLast(q => nearCall(norm('call', e.call), q.call)) ?? qsos.at(-1)
  if (!q) return { check: { valid: false, note: 'not valid: nobody worked you', wrong: {} } }
  const wrong: Partial<LogFields> = {}
  for (const k of FIELDS) if (norm(k, e[k]) !== norm(k, q[k])) wrong[k] = q[k] || '—'
  const theyBusted = !!me && !!q.you && q.you !== me.toUpperCase() // they logged your call wrong
  const valid = q.status === 'logged' && !wrong.call && !theyBusted
  const note = wrong.call
    ? `not valid: busted call, you're not in ${q.call}'s log`
    : theyBusted
      ? `not valid: ${q.call} logged you as ${q.you}`
    : q.status === 'open'
      ? 'QSO still going: checked again when it ends'
      : q.status === 'abandoned'
        ? `not valid: ${q.call} never logged you, the QSO didn't finish`
        : !q.sent
          ? `valid, but ${q.call} didn't copy your report`
          : 'valid'
  const swapped = wrong.sent && wrong.rcvd && norm('sent', e.sent) === norm('sent', q.rcvd) && norm('rcvd', e.rcvd) === norm('rcvd', q.sent)
  return { q, check: { valid, note: swapped ? `${note} (Sent and Rcvd swapped)` : note, wrong } }
}
