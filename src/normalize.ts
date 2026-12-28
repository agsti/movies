const EXCLUDED_TITLES = new Set(
  [
    "k-dramas (korean dramas)",
    "adam curtis documentaries",
    "climbing documentaries (alex honnold / jimmy chin)",
    "old bbc documentaries (70s/80s)",
    "cosmos (and similar space/black hole documentary series)",
    "dreaming spanish (youtube channel)",
    "youtube (ai learning, e.g. andrej karpathy seminars)",
    "kurzgesagt",
    "expedition 33",
    "olympics",
  ].map((title) => title.toLowerCase()),
);

const TITLE_ALIASES: Record<string, string> = {
  "dune 2": "Dune: Part Two",
  "dune ii": "Dune: Part Two",
  "dune: part two": "Dune: Part Two",
  "dune (latest film)": "Dune",
  dune: "Dune",
  "break point": "Break Point",
  breakpoint: "Break Point",
  "drive to survive": "Formula 1: Drive to Survive",
  "formula 1: drive to survive": "Formula 1: Drive to Survive",
  "formula one": "Formula 1: Drive to Survive",
  f1: "F1",
  "the formula 1 movie": "F1",
  "the office": "The Office",
  "the office (us)": "The Office",
  yellowstone: "Yellowstone",
  "yellowstone (and taylor sheridan universe)": "Yellowstone",
  "a sentimental value": "Sentimental Value",
  "the american revolution (ken burns documentary)": "The American Revolution",
  "the vietnam war (ken burns series)": "The Vietnam War",
  "teenage mutant ninja turtles (new movie)": "Teenage Mutant Ninja Turtles: Mutant Mayhem",
  "deadly games (3615 code père noël)": "Deadly Games",
  "deadly games (3615 code pere noel)": "Deadly Games",
  monarch: "Monarch: Legacy of Monsters",
  storybots: "Ask the StoryBots",
  "old enough": "Old Enough!",
  "las azules": "Women in Blue",
  "yanxi palace": "Story of Yanxi Palace",
  shogun: "Shōgun",
  "x-men '97": "X-Men '97",
};

export function stripHtml(value: string): string {
  return value.replace(/<[^>]*>/g, " ");
}

export function cleanTitle(value: string): string {
  return stripHtml(value)
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function foldTitle(value: string): string {
  return cleanTitle(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function isExcludedTitle(title: string): boolean {
  return EXCLUDED_TITLES.has(foldTitle(title));
}

export function canonicalTitle(title: string): string {
  const cleaned = cleanTitle(title);
  return TITLE_ALIASES[foldTitle(cleaned)] ?? cleaned;
}

export function searchQueryForTitle(title: string): string {
  const canonical = canonicalTitle(title);
  const folded = foldTitle(canonical);
  const queries: Record<string, string> = {
    rise: "Rise",
    "deadly games": "3615 code Pere Noel",
    "monarch: legacy of monsters": "Monarch Legacy of Monsters",
    "ask the storybots": "Ask the StoryBots",
    "old enough!": "Old Enough!",
    "women in blue": "Las Azules",
    "story of yanxi palace": "Story of Yanxi Palace",
    "teenage mutant ninja turtles: mutant mayhem": "Teenage Mutant Ninja Turtles Mutant Mayhem",
    "the american revolution": "The American Revolution Ken Burns",
    f1: "F1 The Movie",
    "formula 1: drive to survive": "Formula 1 Drive to Survive",
    "break point": "Break Point tennis",
    connections: "Connections James Burke",
    "war of the worlds": "War of the Worlds 2019",
    stick: "Stick Owen Wilson",
    mo: "Mo Netflix",
    "roald dahl's matilda the musical": "Matilda the Musical",
    "star wars": "Star Wars A New Hope",
    "the wandering earth 2": "The Wandering Earth II",
  };
  return queries[folded] ?? canonical;
}

export const KNOWN_SEARCH_ALIASES: Record<string, string> = {
  "127 horas": "127 Hours",
  "pobres criaturas": "Poor Things",
  "salvar soldado ryan": "Saving Private Ryan",
  "salvar al soldado ryan": "Saving Private Ryan",
  "la casa en flames": "A House on Fire",
  "casa en flames": "A House on Fire",
  "lo imposible": "The Impossible",
  "the wind raises": "The Wind Rises",
  "life in our planet": "Life on Our Planet",
  "century of the self": "The Century of the Self",
  "y tu que sabes": "What the Bleep Do We Know",
  fritzcarraldo: "Fitzcarraldo",
  "snatch cerdos y diama tes": "Snatch",
  "snatch cerdos y diamantes": "Snatch",
  "filo del manana": "Edge of Tomorrow",
  "zona de interes": "The Zone of Interest",
  "el enemigo a la puerta": "Enemy at the Gates",
  "el enemigo a las puertas": "Enemy at the Gates",
  "dont worry he wont get far on the foot": "Don't Worry, He Won't Get Far on Foot",
  "anatomia de una caida": "Anatomy of a Fall",
  "sociedad de la nieve": "Society of the Snow",
  "el imperio de los chimpances": "Chimp Empire",
  "metodo william": "King Richard",
  "criadas y senoras": "The Help",
  "fotografo de minimata": "Minamata",
  "estrangulador de boston": "Boston Strangler",
  "sin novedades en el frente": "All Quiet on the Western Front",
  "sin novedad en el frente": "All Quiet on the Western Front",
  "asterix y obelix y las 12 pruebas": "The Twelve Tasks of Asterix",
  "teacher's room": "The Teachers' Lounge",
  "teachers room": "The Teachers' Lounge",
  "la segunda guerra mundial dia a dia": "Apocalypse: The Second World War",
  viven: "Alive",
  "9 reinas": "Nine Queens",
  "scavengers range": "Scavengers Reign",
  drunk: "Another Round",
  "la cabana": "The Shack",
  "sin senales particulares": "Identifying Features",
  "your name": "Your Name.",
  "a silent voice": "A Silent Voice",
  "in this corner of the world": "In This Corner of the World",
  "the last dance": "The Last Dance",
  colonia: "Colonia",
  "colonia dignidad: a sinister sect": "Colonia Dignidad: A Sinister Sect",
  "charles bronson": "Bronson",
  "el infierno": "Hell",
  "la roca": "The Rock",
  "el juego": "The Game",
  "la caida": "Downfall",
  "el hoyo": "The Platform",
  "tomates verdes fritos": "Fried Green Tomatoes",
  "relatos salvajes": "Wild Tales",
  "mientras duermes": "Sleep Tight",
  "enemigo mio": "Enemy Mine",
  "el circulo": "The Circle",
  "palmtree in the snow": "Palm Trees in the Snow",
  "la llamada (musical)": "Holy Camp!",
  "un monstruo viene a verme (2016)": "A Monster Calls",
  "jhon q": "John Q",
  "stand by me doraemonm": "Stand by Me Doraemon",
  "the girl who leapd through time": "The Girl Who Leapt Through Time",
  "symphathy for the devil (in french)": "Sympathy for the Devil",
  "social dilema": "The Social Dilemma",
  "millenium actress": "Millennium Actress",
  "elisabeth the golden age": "Elizabeth: The Golden Age",
  "trasendece": "Transcendence",
  "why women kill": "Why Women Kill",
  "patria - s": "Patria",
  "this is us - s": "This Is Us",
  "years and years s": "Years and Years",
  "my mad fat diary (s)": "My Mad Fat Diary",
  "ozarks": "Ozark",
  "modern love": "Modern Love",
  "perfect planet": "A Perfect Planet",
  "george carlin - place for my stuff": "George Carlin: A Place for My Stuff",
  "shape of the water": "The Shape of Water",
  "loving vincent": "Loving Vincent",
  "the death of stalin": "The Death of Stalin",
  "man from earth": "The Man from Earth",
  "ferris buellers day off": "Ferris Bueller's Day Off",
  "leon the professional": "Léon: The Professional",
  "usual suspects": "The Usual Suspects",
  "my octopus teacher": "My Octopus Teacher",
  "children of men": "Children of Men",
  "7 years in tibet": "Seven Years in Tibet",
  "across the universe": "Across the Universe",
  "before sunrise": "Before Sunrise",
  "moonrise kingdom": "Moonrise Kingdom",
  "shawshank redemption": "The Shawshank Redemption",
  "the shawshank redemption": "The Shawshank Redemption",
  "frantz - ger fr": "Frantz",
  "persépolis ui": "Persepolis",
  "persepolis ui": "Persepolis",
  coco: "Coco",
  "a house on fire": "A House on Fire",
};

export function localizedSearchQuery(title: string): string {
  const cleaned = cleanTitle(title)
    .replace(/[💃🕺❤️💘💞]/g, "")
    .replace(/\s+-\s*s$/i, "")
    .replace(/\s+\(s\)$/i, "")
    .trim();
  const folded = foldTitle(cleaned);
  return KNOWN_SEARCH_ALIASES[folded] ?? searchQueryForTitle(cleaned);
}
