/**
 * NON-DESTRUCTIVE, IDEMPOTENT SPANISH CURRICULUM SEEDER
 * ------------------------------------------------------
 * Preserves all existing users, progress, subscriptions, earned premium,
 * learning sessions, and question attempts. Never executes DELETE, TRUNCATE,
 * or DROP. Inserts only missing courses, units, lessons, challenges, and
 * challenge options using natural identifiers.
 */

export interface CourseSpec {
  title: string;
  imageSrc: string;
  units: UnitSpec[];
}

export interface UnitSpec {
  title: string;
  description: string;
  order: number;
  lessons: LessonSpec[];
}

export interface LessonSpec {
  title: string;
  order: number;
  challenges: ChallengeSpec[];
}

export interface ChallengeSpec {
  type: "SELECT" | "ASSIST";
  question: string;
  order: number;
  options: ChallengeOptionSpec[];
}

export interface ChallengeOptionSpec {
  text: string;
  correct: boolean;
  imageSrc?: string | null;
  audioSrc?: string | null;
}

const DEFAULT_CHALLENGES: ChallengeSpec[] = [
  {
    type: "SELECT",
    question: 'Which one of these is "the man"?',
    order: 1,
    options: [
      { text: "el hombre", correct: true, imageSrc: "/man.svg", audioSrc: "/es_man.mp3" },
      { text: "la mujer", correct: false, imageSrc: "/woman.svg", audioSrc: "/es_woman.mp3" },
      { text: "el chico", correct: false, imageSrc: "/boy.svg", audioSrc: "/es_boy.mp3" },
    ],
  },
  {
    type: "SELECT",
    question: 'Which one of these is "the woman"?',
    order: 2,
    options: [
      { text: "la mujer", correct: true, imageSrc: "/woman.svg", audioSrc: "/es_woman.mp3" },
      { text: "el chico", correct: false, imageSrc: "/boy.svg", audioSrc: "/es_boy.mp3" },
      { text: "el hombre", correct: false, imageSrc: "/man.svg", audioSrc: "/es_man.mp3" },
    ],
  },
  {
    type: "SELECT",
    question: 'Which one of these is "the boy"?',
    order: 3,
    options: [
      { text: "la mujer", correct: false, imageSrc: "/woman.svg", audioSrc: "/es_woman.mp3" },
      { text: "el hombre", correct: false, imageSrc: "/man.svg", audioSrc: "/es_man.mp3" },
      { text: "el chico", correct: true, imageSrc: "/boy.svg", audioSrc: "/es_boy.mp3" },
    ],
  },
  {
    type: "ASSIST",
    question: '"the man"',
    order: 4,
    options: [
      { text: "la mujer", correct: false, audioSrc: "/es_woman.mp3" },
      { text: "el hombre", correct: true, audioSrc: "/es_man.mp3" },
      { text: "el chico", correct: false, audioSrc: "/es_boy.mp3" },
    ],
  },
  {
    type: "SELECT",
    question: 'Which one of these is "the zombie"?',
    order: 5,
    options: [
      { text: "el hombre", correct: false, imageSrc: "/man.svg", audioSrc: "/es_man.mp3" },
      { text: "la mujer", correct: false, imageSrc: "/woman.svg", audioSrc: "/es_woman.mp3" },
      { text: "el zombie", correct: true, imageSrc: "/zombie.svg", audioSrc: "/es_zombie.mp3" },
    ],
  },
  {
    type: "SELECT",
    question: 'Which one of these is "the robot"?',
    order: 6,
    options: [
      { text: "el robot", correct: true, imageSrc: "/robot.svg", audioSrc: "/es_robot.mp3" },
      { text: "el zombie", correct: false, imageSrc: "/zombie.svg", audioSrc: "/es_zombie.mp3" },
      { text: "el chico", correct: false, imageSrc: "/boy.svg", audioSrc: "/es_boy.mp3" },
    ],
  },
  {
    type: "SELECT",
    question: 'Which one of these is "the girl"?',
    order: 7,
    options: [
      { text: "la nina", correct: true, imageSrc: null, audioSrc: "/es_girl.mp3" },
      { text: "el zombie", correct: false, imageSrc: null, audioSrc: "/es_zombie.mp3" },
      { text: "el hombre", correct: false, imageSrc: null, audioSrc: "/es_man.mp3" },
    ],
  },
  {
    type: "ASSIST",
    question: '"the zombie"',
    order: 8,
    options: [
      { text: "la mujer", correct: false, audioSrc: "/es_woman.mp3" },
      { text: "el zombie", correct: true, audioSrc: "/es_zombie.mp3" },
      { text: "el chico", correct: false, audioSrc: "/es_boy.mp3" },
    ],
  },
];

const DEFAULT_LESSONS: LessonSpec[] = [
  { title: "Nouns", order: 1, challenges: DEFAULT_CHALLENGES },
  { title: "Verbs", order: 2, challenges: DEFAULT_CHALLENGES },
  { title: "Adjectives", order: 3, challenges: DEFAULT_CHALLENGES },
  { title: "Phrases", order: 4, challenges: DEFAULT_CHALLENGES },
  { title: "Sentences", order: 5, challenges: DEFAULT_CHALLENGES },
];

const EASY_REFERENCE_IMAGES: Record<string, string> = {
  // Unit 1: Spanish Basics
  hablar: "/vocab/speak.svg",
  comer: "/vocab/eat.svg",
  vivir: "/vocab/house.svg",
  beber: "/vocab/drink.svg",
  leer: "/vocab/book.svg",
  grande: "/vocab/big.svg",
  pequeño: "/vocab/small.svg",
  nuevo: "/vocab/new.svg",
  rápido: "/vocab/fast.svg",
  bueno: "/vocab/good.svg",
  frío: "/vocab/cold.svg",
  feliz: "/vocab/happy.svg",
  "Buenos días": "/vocab/sunrise.svg",
  "Buenas noches": "/vocab/moon.svg",
  "De nada": "/vocab/happy.svg",
  "Lo siento": "/vocab/sorry.svg",
  "Por favor": "/vocab/please.svg",
  "Con permiso": "/vocab/wave.svg",
  "Yo hablo español": "/vocab/speak.svg",
  "Ella bebe agua": "/vocab/drink.svg",
  "La casa es grande": "/vocab/house.svg",
  "Él es mi amigo": "/vocab/friends.svg",
  "Nosotros leemos libros": "/vocab/book.svg",
  "Tú escribes una carta": "/vocab/write.svg",
  "Yo tengo un perro": "/vocab/dog.svg",

  // Unit 2: Grammar & Verbs
  "yo soy": "/vocab/person-me.svg",
  "tú eres": "/vocab/person-you.svg",
  "yo tengo": "/vocab/bag.svg",
  "él está": "/vocab/pin.svg",
  "nosotros somos": "/vocab/friends.svg",
  "ella puede": "/vocab/fast.svg",
  "yo hablo": "/vocab/speak.svg",
  "tú comes": "/vocab/eat.svg",
  "él vive": "/vocab/house.svg",
  "ella estudia": "/vocab/book.svg",
  "ellos corren": "/vocab/run.svg",
  "yo abro": "/vocab/door.svg",
  "los libros": "/vocab/books.svg",
  "las casas": "/vocab/houses.svg",
  "unos amigos": "/vocab/friends.svg",
  "unas flores": "/vocab/flower.svg",
  "un perro": "/vocab/dog.svg",
  "una gata": "/vocab/cat.svg",
  "No entiendo": "/vocab/question-confused.svg",
  "No tengo tiempo": "/vocab/clock.svg",
  "Nunca olvido": "/vocab/bulb.svg",
  "¿Quién es?": "/vocab/who.svg",
  "¿Qué quieres?": "/vocab/question.svg",
  "¿Por qué?": "/vocab/why.svg",
  "¿Cuál prefieres?": "/vocab/choice.svg",
  "Ayer comí pan": "/vocab/bread.svg",
  "Fui al cine": "/vocab/cinema.svg",
  "Voy a estudiar": "/vocab/book.svg",
  "Hablé con Ana": "/vocab/speak.svg",
  "Terminé la tarea": "/vocab/check.svg",

  // Unit 3: Food & Dining
  "el café": "/vocab/coffee.svg",
  "el agua": "/vocab/water.svg",
  "el pan": "/vocab/bread.svg",
  "la leche": "/vocab/milk.svg",
  "el huevo": "/vocab/egg.svg",
  "el té": "/vocab/tea.svg",
  "la manzana": "/vocab/apple.svg",
  "la naranja": "/vocab/orange.svg",
  "el plátano": "/vocab/banana.svg",
  "la fresa": "/vocab/strawberry.svg",
  "la uva": "/vocab/grapes.svg",
  "el tomate": "/vocab/tomato.svg",
  "el menú": "/vocab/menu.svg",
  "la mesa": "/vocab/table.svg",
  "la cuenta": "/vocab/bill.svg",
  "el plato": "/vocab/plate.svg",
  "el camarero": "/vocab/waiter.svg",
  "la propina": "/vocab/coin.svg",
  "el vaso": "/vocab/glass.svg",
  "el pollo": "/vocab/chicken.svg",
  "el pescado": "/vocab/fish.svg",
  "el arroz": "/vocab/rice.svg",
  "la carne": "/vocab/meat.svg",
  "la sopa": "/vocab/soup.svg",
  "el queso": "/vocab/cheese.svg",
  "Quiero agua": "/vocab/water.svg",
  "Tengo hambre": "/vocab/eat.svg",
  "Sin azúcar": "/vocab/no-sugar.svg",
  "La cuenta, por favor": "/vocab/bill.svg",
  "Buen provecho": "/vocab/plate.svg",
  "Está delicioso": "/vocab/happy.svg",
  "Tengo sed": "/vocab/drink.svg",

  // Unit 4: Travel & Places
  "la calle": "/vocab/road.svg",
  "el parque": "/vocab/park.svg",
  "la plaza": "/vocab/plaza.svg",
  "el museo": "/vocab/museum.svg",
  "el banco": "/vocab/bank.svg",
  "la tienda": "/vocab/store.svg",
  "el tren": "/vocab/train.svg",
  "el autobús": "/vocab/bus.svg",
  "el avión": "/vocab/plane.svg",
  "el taxi": "/vocab/taxi.svg",
  "el metro": "/vocab/metro.svg",
  "la bicicleta": "/vocab/bike.svg",
  "a la derecha": "/vocab/arrow-right.svg",
  "a la izquierda": "/vocab/arrow-left.svg",
  "todo recto": "/vocab/arrow-up.svg",
  "cerca de": "/vocab/near.svg",
  "lejos de": "/vocab/far.svg",
  "el hotel": "/vocab/hotel.svg",
  "el aeropuerto": "/vocab/plane.svg",
  "la habitación": "/vocab/bed.svg",
  "la llave": "/vocab/key.svg",
  "el pasaporte": "/vocab/passport.svg",
  "la maleta": "/vocab/suitcase.svg",
  "el vuelo": "/vocab/flight.svg",
  "Necesito ayuda": "/vocab/help.svg",
  "Estoy perdido": "/vocab/map.svg",
  "Buen viaje": "/vocab/suitcase.svg",
  "Hasta luego": "/vocab/wave.svg",
  "¿Cuánto cuesta?": "/vocab/coin.svg",
  "¿Habla inglés?": "/vocab/speak.svg",
  "Muchas gracias": "/vocab/please.svg",

  // Unit 5: Numbers & Time
  uno: "/vocab/num-1.svg",
  dos: "/vocab/num-2.svg",
  tres: "/vocab/num-3.svg",
  cuatro: "/vocab/num-4.svg",
  cinco: "/vocab/num-5.svg",
  seis: "/vocab/num-6.svg",
  once: "/vocab/num-11.svg",
  doce: "/vocab/num-12.svg",
  quince: "/vocab/num-15.svg",
  veinte: "/vocab/num-20.svg",
  treinta: "/vocab/num-30.svg",
  lunes: "/vocab/day-mon.svg",
  martes: "/vocab/day-tue.svg",
  miércoles: "/vocab/day-wed.svg",
  jueves: "/vocab/day-thu.svg",
  viernes: "/vocab/day-fri.svg",
  "la hora": "/vocab/clock.svg",
  "el minuto": "/vocab/timer.svg",
  "la mañana": "/vocab/sunrise.svg",
  "la tarde": "/vocab/sun.svg",
  "la noche": "/vocab/moon.svg",
  mediodía: "/vocab/noon.svg",
  hoy: "/vocab/today.svg",
  mañana: "/vocab/tomorrow.svg",
  ayer: "/vocab/yesterday.svg",
  siempre: "/vocab/infinity.svg",

  // Medium question reference images across all 5 units
  "el zombie": "/zombie.svg",
  "el robot": "/robot.svg",
  escribir: "/vocab/write.svg",
  dormir: "/vocab/sleep.svg",
  caminar: "/vocab/walk.svg",
  caliente: "/vocab/hot.svg",
  "Mucho gusto": "/vocab/handshake.svg",
  "¿Cómo estás?": "/vocab/happy.svg",
  "Ellos viven en Madrid": "/vocab/city.svg",
  "ellos van": "/vocab/walk.svg",
  "tú quieres": "/vocab/please.svg",
  "nosotros trabajamos": "/vocab/work.svg",
  "tú escribes": "/vocab/write.svg",
  "los carros rojos": "/vocab/car-red.svg",
  "la ciudad blanca": "/vocab/city.svg",
  "¿Cuándo vienes?": "/vocab/when.svg",
  "Vamos a cenar": "/vocab/dinner.svg",
  "Mañana viajaré": "/vocab/plane.svg",
  "Ellos llegaron tarde": "/vocab/late.svg",
  "el jugo": "/vocab/juice.svg",
  "la verdura": "/vocab/vegetable.svg",
  "la ensalada": "/vocab/salad.svg",
  "el tenedor": "/vocab/fork.svg",
  "la cena": "/vocab/dinner.svg",
  "Una mesa para dos": "/vocab/table.svg",
  "la farmacia": "/vocab/pharmacy.svg",
  "el hospital": "/vocab/hospital.svg",
  "el boleto": "/vocab/ticket.svg",
  "la estación": "/vocab/station.svg",
  "la esquina": "/vocab/corner.svg",
  "el mapa": "/vocab/map.svg",
  "la reserva": "/vocab/reservation.svg",
  "Un boleto, por favor": "/vocab/ticket.svg",
  ocho: "/vocab/num-8.svg",
  diez: "/vocab/num-10.svg",
  cincuenta: "/vocab/num-50.svg",
  cien: "/vocab/num-100.svg",
  sábado: "/vocab/day-sat.svg",
  domingo: "/vocab/day-sun.svg",
  nunca: "/vocab/never.svg",
  temprano: "/vocab/early.svg",
  tarde: "/vocab/late.svg",
  "cada día": "/vocab/everyday.svg",
};

function buildTopicLesson(
  title: string,
  order: number,
  items: Array<{
    english: string;
    spanish: string;
    distractors: [string, string];
  }>
): LessonSpec {
  const challenges: ChallengeSpec[] = items.map((item, idx) => {
    const challengeOrder = idx + 1;
    const isAssist = challengeOrder >= 7;
    const showReferenceImage = challengeOrder <= 6 && !isAssist;
    const imageFor = (label: string) =>
      showReferenceImage ? (EASY_REFERENCE_IMAGES[label] ?? null) : null;

    const options: ChallengeOptionSpec[] = [
      { text: item.spanish, correct: true, imageSrc: imageFor(item.spanish), audioSrc: null },
      { text: item.distractors[0], correct: false, imageSrc: imageFor(item.distractors[0]), audioSrc: null },
      { text: item.distractors[1], correct: false, imageSrc: imageFor(item.distractors[1]), audioSrc: null },
    ];
    // Deterministic option rotation so the correct answer is evenly distributed
    const shift = idx % 3;
    const rotated = [...options.slice(shift), ...options.slice(0, shift)];

    return {
      type: isAssist ? "ASSIST" : "SELECT",
      question: isAssist
        ? `"${item.english}"`
        : `Which one of these is "${item.english}"?`,
      order: challengeOrder,
      options: rotated,
    };
  });

  return { title, order, challenges };
}

const FOOD_DINING_LESSONS: LessonSpec[] = [
  buildTopicLesson("Breakfast & Drinks", 1, [
    { english: "the coffee", spanish: "el café", distractors: ["el agua", "el pan"] },
    { english: "the water", spanish: "el agua", distractors: ["la leche", "el café"] },
    { english: "the bread", spanish: "el pan", distractors: ["el huevo", "el té"] },
    { english: "the milk", spanish: "la leche", distractors: ["el jugo", "el agua"] },
    { english: "the juice", spanish: "el jugo", distractors: ["el café", "la leche"] },
    { english: "the tea", spanish: "el té", distractors: ["el pan", "el huevo"] },
    { english: "the egg", spanish: "el huevo", distractors: ["el desayuno", "el pan"] },
    { english: "the breakfast", spanish: "el desayuno", distractors: ["el café", "la leche"] },
  ]),
  buildTopicLesson("Fruits & Produce", 2, [
    { english: "the apple", spanish: "la manzana", distractors: ["la naranja", "el plátano"] },
    { english: "the banana", spanish: "el plátano", distractors: ["la fresa", "la manzana"] },
    { english: "the orange", spanish: "la naranja", distractors: ["la uva", "el tomate"] },
    { english: "the strawberry", spanish: "la fresa", distractors: ["la manzana", "la verdura"] },
    { english: "the tomato", spanish: "el tomate", distractors: ["la ensalada", "la naranja"] },
    { english: "the salad", spanish: "la ensalada", distractors: ["la verdura", "el plátano"] },
    { english: "the grape", spanish: "la uva", distractors: ["la fresa", "la manzana"] },
    { english: "the vegetable", spanish: "la verdura", distractors: ["la ensalada", "el tomate"] },
  ]),
  buildTopicLesson("At the Restaurant", 3, [
    { english: "the menu", spanish: "el menú", distractors: ["la mesa", "la cuenta"] },
    { english: "the table", spanish: "la mesa", distractors: ["el plato", "el menú"] },
    { english: "the waiter", spanish: "el camarero", distractors: ["la propina", "el vaso"] },
    { english: "the bill", spanish: "la cuenta", distractors: ["la mesa", "el menú"] },
    { english: "the plate", spanish: "el plato", distractors: ["el vaso", "el tenedor"] },
    { english: "the glass", spanish: "el vaso", distractors: ["el plato", "la cuenta"] },
    { english: "the fork", spanish: "el tenedor", distractors: ["el vaso", "el camarero"] },
    { english: "the tip", spanish: "la propina", distractors: ["la cuenta", "la mesa"] },
  ]),
  buildTopicLesson("Main Dishes", 4, [
    { english: "the chicken", spanish: "el pollo", distractors: ["el pescado", "el arroz"] },
    { english: "the fish", spanish: "el pescado", distractors: ["la carne", "el pollo"] },
    { english: "the rice", spanish: "el arroz", distractors: ["la sopa", "el queso"] },
    { english: "the soup", spanish: "la sopa", distractors: ["el arroz", "la cena"] },
    { english: "the cheese", spanish: "el queso", distractors: ["el pollo", "la carne"] },
    { english: "the meat", spanish: "la carne", distractors: ["el pescado", "el queso"] },
    { english: "the lunch", spanish: "el almuerzo", distractors: ["la cena", "la sopa"] },
    { english: "the dinner", spanish: "la cena", distractors: ["el almuerzo", "el arroz"] },
  ]),
  buildTopicLesson("Dining Phrases", 5, [
    { english: "I want water", spanish: "Quiero agua", distractors: ["Tengo hambre", "Sin azúcar"] },
    { english: "The bill, please", spanish: "La cuenta, por favor", distractors: ["Buen provecho", "Quiero agua"] },
    { english: "It is delicious", spanish: "Está delicioso", distractors: ["Tengo sed", "Sin azúcar"] },
    { english: "I am hungry", spanish: "Tengo hambre", distractors: ["Tengo sed", "Está delicioso"] },
    { english: "I am thirsty", spanish: "Tengo sed", distractors: ["Tengo hambre", "Quiero agua"] },
    { english: "Without sugar", spanish: "Sin azúcar", distractors: ["Una mesa para dos", "Está delicioso"] },
    { english: "A table for two", spanish: "Una mesa para dos", distractors: ["La cuenta, por favor", "Buen provecho"] },
    { english: "Enjoy your meal", spanish: "Buen provecho", distractors: ["Está delicioso", "Tengo hambre"] },
  ]),
];

const TRAVEL_PLACES_LESSONS: LessonSpec[] = [
  buildTopicLesson("City Places", 1, [
    { english: "the street", spanish: "la calle", distractors: ["el parque", "la plaza"] },
    { english: "the park", spanish: "el parque", distractors: ["el museo", "la calle"] },
    { english: "the museum", spanish: "el museo", distractors: ["el banco", "la tienda"] },
    { english: "the bank", spanish: "el banco", distractors: ["la farmacia", "el hospital"] },
    { english: "the pharmacy", spanish: "la farmacia", distractors: ["la tienda", "el banco"] },
    { english: "the store", spanish: "la tienda", distractors: ["la plaza", "el museo"] },
    { english: "the hospital", spanish: "el hospital", distractors: ["el parque", "la farmacia"] },
    { english: "the square", spanish: "la plaza", distractors: ["la calle", "la tienda"] },
  ]),
  buildTopicLesson("Transportation", 2, [
    { english: "the train", spanish: "el tren", distractors: ["el autobús", "el avión"] },
    { english: "the bus", spanish: "el autobús", distractors: ["el taxi", "el tren"] },
    { english: "the airplane", spanish: "el avión", distractors: ["el metro", "la bicicleta"] },
    { english: "the taxi", spanish: "el taxi", distractors: ["el boleto", "el autobús"] },
    { english: "the ticket", spanish: "el boleto", distractors: ["la estación", "el tren"] },
    { english: "the station", spanish: "la estación", distractors: ["el metro", "el avión"] },
    { english: "the subway", spanish: "el metro", distractors: ["el taxi", "la bicicleta"] },
    { english: "the bicycle", spanish: "la bicicleta", distractors: ["el boleto", "la estación"] },
  ]),
  buildTopicLesson("Directions", 3, [
    { english: "to the right", spanish: "a la derecha", distractors: ["a la izquierda", "todo recto"] },
    { english: "to the left", spanish: "a la izquierda", distractors: ["a la derecha", "cerca de"] },
    { english: "straight ahead", spanish: "todo recto", distractors: ["lejos de", "a la derecha"] },
    { english: "near", spanish: "cerca de", distractors: ["lejos de", "la esquina"] },
    { english: "far from", spanish: "lejos de", distractors: ["cerca de", "todo recto"] },
    { english: "the corner", spanish: "la esquina", distractors: ["el mapa", "a la izquierda"] },
    { english: "the map", spanish: "el mapa", distractors: ["la esquina", "cerca de"] },
    { english: "Where is...?", spanish: "¿Dónde está...?", distractors: ["todo recto", "el mapa"] },
  ]),
  buildTopicLesson("Hotel & Airport", 4, [
    { english: "the hotel", spanish: "el hotel", distractors: ["el aeropuerto", "la habitación"] },
    { english: "the room", spanish: "la habitación", distractors: ["la llave", "el hotel"] },
    { english: "the passport", spanish: "el pasaporte", distractors: ["la maleta", "el vuelo"] },
    { english: "the suitcase", spanish: "la maleta", distractors: ["la reserva", "el pasaporte"] },
    { english: "the airport", spanish: "el aeropuerto", distractors: ["el hotel", "el vuelo"] },
    { english: "the flight", spanish: "el vuelo", distractors: ["el aeropuerto", "la llave"] },
    { english: "the key", spanish: "la llave", distractors: ["la maleta", "la habitación"] },
    { english: "the reservation", spanish: "la reserva", distractors: ["el pasaporte", "el vuelo"] },
  ]),
  buildTopicLesson("Travel Phrases", 5, [
    { english: "I need help", spanish: "Necesito ayuda", distractors: ["Estoy perdido", "Buen viaje"] },
    { english: "I am lost", spanish: "Estoy perdido", distractors: ["Necesito ayuda", "Hasta luego"] },
    { english: "How much does it cost?", spanish: "¿Cuánto cuesta?", distractors: ["¿Habla inglés?", "Muchas gracias"] },
    { english: "One ticket, please", spanish: "Un boleto, por favor", distractors: ["Necesito ayuda", "¿Cuánto cuesta?"] },
    { english: "Do you speak English?", spanish: "¿Habla inglés?", distractors: ["Estoy perdido", "Buen viaje"] },
    { english: "See you later", spanish: "Hasta luego", distractors: ["Muchas gracias", "Un boleto, por favor"] },
    { english: "Have a good trip", spanish: "Buen viaje", distractors: ["Hasta luego", "¿Cuánto cuesta?"] },
    { english: "Thank you very much", spanish: "Muchas gracias", distractors: ["Necesito ayuda", "¿Habla inglés?"] },
  ]),
];

const NUMBERS_TIME_LESSONS: LessonSpec[] = [
  buildTopicLesson("Numbers 1 to 10", 1, [
    { english: "one", spanish: "uno", distractors: ["dos", "tres"] },
    { english: "two", spanish: "dos", distractors: ["cuatro", "uno"] },
    { english: "three", spanish: "tres", distractors: ["cinco", "seis"] },
    { english: "four", spanish: "cuatro", distractors: ["ocho", "dos"] },
    { english: "five", spanish: "cinco", distractors: ["diez", "tres"] },
    { english: "six", spanish: "seis", distractors: ["ocho", "cuatro"] },
    { english: "eight", spanish: "ocho", distractors: ["seis", "diez"] },
    { english: "ten", spanish: "diez", distractors: ["cinco", "uno"] },
  ]),
  buildTopicLesson("Numbers & Counting", 2, [
    { english: "eleven", spanish: "once", distractors: ["doce", "quince"] },
    { english: "twelve", spanish: "doce", distractors: ["veinte", "once"] },
    { english: "fifteen", spanish: "quince", distractors: ["treinta", "doce"] },
    { english: "twenty", spanish: "veinte", distractors: ["cincuenta", "quince"] },
    { english: "thirty", spanish: "treinta", distractors: ["veinte", "cien"] },
    { english: "fifty", spanish: "cincuenta", distractors: ["treinta", "once"] },
    { english: "one hundred", spanish: "cien", distractors: ["cincuenta", "primero"] },
    { english: "first", spanish: "primero", distractors: ["cien", "veinte"] },
  ]),
  buildTopicLesson("Days of the Week", 3, [
    { english: "Monday", spanish: "lunes", distractors: ["martes", "jueves"] },
    { english: "Tuesday", spanish: "martes", distractors: ["miércoles", "lunes"] },
    { english: "Wednesday", spanish: "miércoles", distractors: ["viernes", "martes"] },
    { english: "Thursday", spanish: "jueves", distractors: ["sábado", "miércoles"] },
    { english: "Friday", spanish: "viernes", distractors: ["domingo", "jueves"] },
    { english: "Saturday", spanish: "sábado", distractors: ["lunes", "viernes"] },
    { english: "Sunday", spanish: "domingo", distractors: ["sábado", "el fin de semana"] },
    { english: "the weekend", spanish: "el fin de semana", distractors: ["domingo", "lunes"] },
  ]),
  buildTopicLesson("Telling Time", 4, [
    { english: "the hour", spanish: "la hora", distractors: ["el minuto", "la mañana"] },
    { english: "the minute", spanish: "el minuto", distractors: ["la hora", "la tarde"] },
    { english: "the morning", spanish: "la mañana", distractors: ["la noche", "mediodía"] },
    { english: "the afternoon", spanish: "la tarde", distractors: ["la mañana", "la noche"] },
    { english: "the night", spanish: "la noche", distractors: ["la tarde", "el minuto"] },
    { english: "noon", spanish: "mediodía", distractors: ["la hora", "la noche"] },
    { english: "What time is it?", spanish: "¿Qué hora es?", distractors: ["Son las tres", "mediodía"] },
    { english: "It is three o'clock", spanish: "Son las tres", distractors: ["¿Qué hora es?", "la tarde"] },
  ]),
  buildTopicLesson("Daily Schedule", 5, [
    { english: "today", spanish: "hoy", distractors: ["mañana", "ayer"] },
    { english: "tomorrow", spanish: "mañana", distractors: ["hoy", "ayer"] },
    { english: "yesterday", spanish: "ayer", distractors: ["siempre", "hoy"] },
    { english: "always", spanish: "siempre", distractors: ["nunca", "temprano"] },
    { english: "never", spanish: "nunca", distractors: ["siempre", "tarde"] },
    { english: "early", spanish: "temprano", distractors: ["tarde", "cada día"] },
    { english: "late", spanish: "tarde", distractors: ["temprano", "nunca"] },
    { english: "every day", spanish: "cada día", distractors: ["hoy", "siempre"] },
  ]),
];

const UNIT_1_BASICS_LESSONS: LessonSpec[] = [
  { title: "Nouns", order: 1, challenges: DEFAULT_CHALLENGES },
  buildTopicLesson("Verbs", 2, [
    { english: "to speak", spanish: "hablar", distractors: ["comer", "vivir"] },
    { english: "to eat", spanish: "comer", distractors: ["beber", "hablar"] },
    { english: "to drink", spanish: "beber", distractors: ["leer", "comer"] },
    { english: "to live", spanish: "vivir", distractors: ["escribir", "dormir"] },
    { english: "to read", spanish: "leer", distractors: ["caminar", "beber"] },
    { english: "to write", spanish: "escribir", distractors: ["hablar", "vivir"] },
    { english: "to sleep", spanish: "dormir", distractors: ["caminar", "leer"] },
    { english: "to walk", spanish: "caminar", distractors: ["dormir", "escribir"] },
  ]),
  buildTopicLesson("Adjectives", 3, [
    { english: "big", spanish: "grande", distractors: ["pequeño", "nuevo"] },
    { english: "small", spanish: "pequeño", distractors: ["grande", "rápido"] },
    { english: "good", spanish: "bueno", distractors: ["frío", "feliz"] },
    { english: "new", spanish: "nuevo", distractors: ["bueno", "caliente"] },
    { english: "fast", spanish: "rápido", distractors: ["pequeño", "frío"] },
    { english: "happy", spanish: "feliz", distractors: ["nuevo", "grande"] },
    { english: "cold", spanish: "frío", distractors: ["caliente", "rápido"] },
    { english: "hot", spanish: "caliente", distractors: ["frío", "bueno"] },
  ]),
  buildTopicLesson("Phrases", 4, [
    { english: "Good morning", spanish: "Buenos días", distractors: ["Buenas noches", "De nada"] },
    { english: "Good night", spanish: "Buenas noches", distractors: ["Buenos días", "Lo siento"] },
    { english: "Please", spanish: "Por favor", distractors: ["De nada", "Con permiso"] },
    { english: "I am sorry", spanish: "Lo siento", distractors: ["Mucho gusto", "Por favor"] },
    { english: "Excuse me", spanish: "Con permiso", distractors: ["¿Cómo estás?", "Buenas noches"] },
    { english: "You're welcome", spanish: "De nada", distractors: ["Lo siento", "Buenos días"] },
    { english: "How are you?", spanish: "¿Cómo estás?", distractors: ["Mucho gusto", "Con permiso"] },
    { english: "Nice to meet you", spanish: "Mucho gusto", distractors: ["¿Cómo estás?", "Por favor"] },
  ]),
  buildTopicLesson("Sentences", 5, [
    { english: "I speak Spanish", spanish: "Yo hablo español", distractors: ["Ella bebe agua", "La casa es grande"] },
    { english: "She drinks water", spanish: "Ella bebe agua", distractors: ["Yo hablo español", "Él es mi amigo"] },
    { english: "We read books", spanish: "Nosotros leemos libros", distractors: ["Tú escribes una carta", "Yo tengo un perro"] },
    { english: "He is my friend", spanish: "Él es mi amigo", distractors: ["Ellos viven en Madrid", "Ella bebe agua"] },
    { english: "The house is big", spanish: "La casa es grande", distractors: ["Yo tengo un perro", "Nosotros leemos libros"] },
    { english: "They live in Madrid", spanish: "Ellos viven en Madrid", distractors: ["Él es mi amigo", "Yo hablo español"] },
    { english: "I have a dog", spanish: "Yo tengo un perro", distractors: ["La casa es grande", "Tú escribes una carta"] },
    { english: "You write a letter", spanish: "Tú escribes una carta", distractors: ["Nosotros leemos libros", "Ellos viven en Madrid"] },
  ]),
];

const UNIT_2_GRAMMAR_LESSONS: LessonSpec[] = [
  buildTopicLesson("Core Verbs", 1, [
    { english: "I am (identity)", spanish: "yo soy", distractors: ["tú eres", "yo tengo"] },
    { english: "you are (identity)", spanish: "tú eres", distractors: ["él está", "yo soy"] },
    { english: "he is (location)", spanish: "él está", distractors: ["nosotros somos", "ella puede"] },
    { english: "we are (identity)", spanish: "nosotros somos", distractors: ["ellos van", "tú eres"] },
    { english: "I have", spanish: "yo tengo", distractors: ["tú quieres", "yo soy"] },
    { english: "you want", spanish: "tú quieres", distractors: ["yo tengo", "ella puede"] },
    { english: "she can", spanish: "ella puede", distractors: ["él está", "ellos van"] },
    { english: "they go", spanish: "ellos van", distractors: ["nosotros somos", "tú quieres"] },
  ]),
  buildTopicLesson("Conjugations", 2, [
    { english: "I speak", spanish: "yo hablo", distractors: ["tú comes", "él vive"] },
    { english: "you eat", spanish: "tú comes", distractors: ["yo hablo", "ella estudia"] },
    { english: "he lives", spanish: "él vive", distractors: ["ellos corren", "yo abro"] },
    { english: "we work", spanish: "nosotros trabajamos", distractors: ["ella estudia", "tú escribes"] },
    { english: "she studies", spanish: "ella estudia", distractors: ["nosotros trabajamos", "tú comes"] },
    { english: "they run", spanish: "ellos corren", distractors: ["él vive", "yo hablo"] },
    { english: "I open", spanish: "yo abro", distractors: ["tú escribes", "ellos corren"] },
    { english: "you write", spanish: "tú escribes", distractors: ["yo abro", "nosotros trabajamos"] },
  ]),
  buildTopicLesson("Gender & Plurals", 3, [
    { english: "the books", spanish: "los libros", distractors: ["las casas", "unos amigos"] },
    { english: "the houses", spanish: "las casas", distractors: ["los libros", "unas flores"] },
    { english: "a dog", spanish: "un perro", distractors: ["una gata", "los libros"] },
    { english: "a female cat", spanish: "una gata", distractors: ["un perro", "las casas"] },
    { english: "some friends", spanish: "unos amigos", distractors: ["unas flores", "los carros rojos"] },
    { english: "some flowers", spanish: "unas flores", distractors: ["unos amigos", "la ciudad blanca"] },
    { english: "the white city", spanish: "la ciudad blanca", distractors: ["los carros rojos", "una gata"] },
    { english: "the red cars", spanish: "los carros rojos", distractors: ["la ciudad blanca", "un perro"] },
  ]),
  buildTopicLesson("Questions", 4, [
    { english: "I do not understand", spanish: "No entiendo", distractors: ["No tengo tiempo", "Nunca olvido"] },
    { english: "Who is it?", spanish: "¿Quién es?", distractors: ["¿Qué quieres?", "¿Por qué?"] },
    { english: "What do you want?", spanish: "¿Qué quieres?", distractors: ["¿Quién es?", "¿Cuál prefieres?"] },
    { english: "When are you coming?", spanish: "¿Cuándo vienes?", distractors: ["¿Por qué?", "No entiendo"] },
    { english: "Why?", spanish: "¿Por qué?", distractors: ["¿Cuándo vienes?", "¿Quién es?"] },
    { english: "I have no time", spanish: "No tengo tiempo", distractors: ["No entiendo", "Nunca olvido"] },
    { english: "Which one do you prefer?", spanish: "¿Cuál prefieres?", distractors: ["¿Qué quieres?", "¿Cuándo vienes?"] },
    { english: "I never forget", spanish: "Nunca olvido", distractors: ["No tengo tiempo", "¿Cuál prefieres?"] },
  ]),
  buildTopicLesson("Past & Future", 5, [
    { english: "Yesterday I ate bread", spanish: "Ayer comí pan", distractors: ["Fui al cine", "Voy a estudiar"] },
    { english: "I went to the cinema", spanish: "Fui al cine", distractors: ["Hablé con Ana", "Ayer comí pan"] },
    { english: "I spoke with Ana", spanish: "Hablé con Ana", distractors: ["Terminé la tarea", "Fui al cine"] },
    { english: "I am going to study", spanish: "Voy a estudiar", distractors: ["Vamos a cenar", "Mañana viajaré"] },
    { english: "Tomorrow I will travel", spanish: "Mañana viajaré", distractors: ["Voy a estudiar", "Ellos llegaron tarde"] },
    { english: "They arrived late", spanish: "Ellos llegaron tarde", distractors: ["Hablé con Ana", "Vamos a cenar"] },
    { english: "We are going to have dinner", spanish: "Vamos a cenar", distractors: ["Ayer comí pan", "Terminé la tarea"] },
    { english: "I finished the homework", spanish: "Terminé la tarea", distractors: ["Mañana viajaré", "Ellos llegaron tarde"] },
  ]),
];

export const SPANISH_CURRICULUM_SPEC: CourseSpec[] = [
  {
    title: "Spanish",
    imageSrc: "/es.svg",
    units: [
      {
        title: "Spanish Basics",
        description: "Learn foundational Spanish vocabulary and phrases",
        order: 1,
        lessons: UNIT_1_BASICS_LESSONS,
      },
      {
        title: "Grammar & Verbs",
        description: "Practice intermediate Spanish grammar and verbs",
        order: 2,
        lessons: UNIT_2_GRAMMAR_LESSONS,
      },
      {
        title: "Food & Dining",
        description: "Order meals, drinks, and everyday Spanish food vocabulary",
        order: 3,
        lessons: FOOD_DINING_LESSONS,
      },
      {
        title: "Travel & Places",
        description: "Navigate cities, directions, and Spanish travel essentials",
        order: 4,
        lessons: TRAVEL_PLACES_LESSONS,
      },
      {
        title: "Numbers & Time",
        description: "Count, tell time, and talk about days and schedules",
        order: 5,
        lessons: NUMBERS_TIME_LESSONS,
      },
    ],
  },
];

export interface ExistingCourse {
  id: number;
  title: string;
}
export interface ExistingUnit {
  id: number;
  courseId: number;
  title: string;
  order: number;
}
export interface ExistingLesson {
  id: number;
  unitId: number;
  title: string;
  order: number;
}
export interface ExistingChallenge {
  id: number;
  lessonId: number;
  question: string;
  order: number;
}
export interface ExistingChallengeOption {
  id: number;
  challengeId: number;
  text: string;
}

export interface CurriculumSeedStore {
  findCourseByTitle(title: string): Promise<ExistingCourse | null>;
  insertCourse(data: { title: string; imageSrc: string }): Promise<ExistingCourse>;

  findUnitsByCourse(courseId: number): Promise<ExistingUnit[]>;
  insertUnit(data: {
    courseId: number;
    title: string;
    description: string;
    order: number;
  }): Promise<ExistingUnit>;

  findLessonsByUnit(unitId: number): Promise<ExistingLesson[]>;
  insertLesson(data: {
    unitId: number;
    title: string;
    order: number;
  }): Promise<ExistingLesson>;

  findChallengesByLesson(lessonId: number): Promise<ExistingChallenge[]>;
  insertChallenge(data: {
    lessonId: number;
    type: "SELECT" | "ASSIST";
    question: string;
    order: number;
  }): Promise<ExistingChallenge>;

  findOptionsByChallenge(challengeId: number): Promise<ExistingChallengeOption[]>;
  insertOptions(
    rows: Array<{
      challengeId: number;
      text: string;
      correct: boolean;
      imageSrc?: string | null;
      audioSrc?: string | null;
    }>
  ): Promise<void>;
}

export interface SeedSummary {
  dryRun: boolean;
  destructiveOperationsExecuted: 0;
  courses: { inserted: number; reused: number };
  units: { inserted: number; reused: number };
  lessons: { inserted: number; reused: number };
  challenges: { inserted: number; reused: number };
  challengeOptions: { inserted: number; reused: number };
  plannedOperations: string[];
}

export async function seedSpanishCurriculum(
  store: CurriculumSeedStore,
  options: { dryRun?: boolean; curriculum?: CourseSpec[] } = {}
): Promise<SeedSummary> {
  const dryRun = Boolean(options.dryRun);
  const curriculum = options.curriculum ?? SPANISH_CURRICULUM_SPEC;

  const summary: SeedSummary = {
    dryRun,
    destructiveOperationsExecuted: 0,
    courses: { inserted: 0, reused: 0 },
    units: { inserted: 0, reused: 0 },
    lessons: { inserted: 0, reused: 0 },
    challenges: { inserted: 0, reused: 0 },
    challengeOptions: { inserted: 0, reused: 0 },
    plannedOperations: [],
  };

  let virtualId = -1;

  for (const courseSpec of curriculum) {
    let course = await store.findCourseByTitle(courseSpec.title);
    if (course) {
      summary.courses.reused += 1;
      summary.plannedOperations.push(`REUSE course "${courseSpec.title}" (id=${course.id})`);
    } else {
      summary.courses.inserted += 1;
      summary.plannedOperations.push(`INSERT course "${courseSpec.title}"`);
      if (dryRun) {
        course = { id: virtualId--, title: courseSpec.title };
      } else {
        course = await store.insertCourse({
          title: courseSpec.title,
          imageSrc: courseSpec.imageSrc,
        });
      }
    }

    const existingUnits =
      course.id > 0 ? await store.findUnitsByCourse(course.id) : [];

    for (const unitSpec of courseSpec.units) {
      let unit =
        existingUnits.find(
          (u) => u.title === unitSpec.title || u.order === unitSpec.order
        ) ?? null;

      if (unit) {
        summary.units.reused += 1;
        summary.plannedOperations.push(
          `REUSE unit "${unit.title}" (order=${unit.order}, id=${unit.id})`
        );
      } else {
        summary.units.inserted += 1;
        summary.plannedOperations.push(
          `INSERT unit "${unitSpec.title}" (order=${unitSpec.order}) under course "${courseSpec.title}"`
        );
        if (dryRun) {
          unit = {
            id: virtualId--,
            courseId: course.id,
            title: unitSpec.title,
            order: unitSpec.order,
          };
        } else {
          unit = await store.insertUnit({
            courseId: course.id,
            title: unitSpec.title,
            description: unitSpec.description,
            order: unitSpec.order,
          });
          existingUnits.push(unit);
        }
      }

      const existingLessons =
        unit.id > 0 ? await store.findLessonsByUnit(unit.id) : [];

      for (const lessonSpec of unitSpec.lessons) {
        let lesson =
          existingLessons.find(
            (l) => l.order === lessonSpec.order || l.title === lessonSpec.title
          ) ?? null;

        if (lesson) {
          summary.lessons.reused += 1;
        } else {
          summary.lessons.inserted += 1;
          summary.plannedOperations.push(
            `INSERT lesson "${lessonSpec.title}" (order=${lessonSpec.order}) under unit "${unitSpec.title}"`
          );
          if (dryRun) {
            lesson = {
              id: virtualId--,
              unitId: unit.id,
              title: lessonSpec.title,
              order: lessonSpec.order,
            };
          } else {
            lesson = await store.insertLesson({
              unitId: unit.id,
              title: lessonSpec.title,
              order: lessonSpec.order,
            });
            existingLessons.push(lesson);
          }
        }

        const existingChallenges =
          lesson.id > 0 ? await store.findChallengesByLesson(lesson.id) : [];

        for (const chSpec of lessonSpec.challenges) {
          let challenge =
            existingChallenges.find(
              (c) => c.order === chSpec.order || c.question === chSpec.question
            ) ?? null;

          if (challenge) {
            summary.challenges.reused += 1;
          } else {
            summary.challenges.inserted += 1;
            if (dryRun) {
              challenge = {
                id: virtualId--,
                lessonId: lesson.id,
                question: chSpec.question,
                order: chSpec.order,
              };
            } else {
              challenge = await store.insertChallenge({
                lessonId: lesson.id,
                type: chSpec.type,
                question: chSpec.question,
                order: chSpec.order,
              });
              existingChallenges.push(challenge);
            }
          }

          const existingOpts =
            challenge.id > 0
              ? await store.findOptionsByChallenge(challenge.id)
              : [];
          const existingTexts = new Set(existingOpts.map((o) => o.text));

          const missingOpts = chSpec.options.filter(
            (opt) => !existingTexts.has(opt.text)
          );
          summary.challengeOptions.reused +=
            chSpec.options.length - missingOpts.length;

          if (missingOpts.length > 0) {
            summary.challengeOptions.inserted += missingOpts.length;
            if (!dryRun) {
              await store.insertOptions(
                missingOpts.map((opt) => ({
                  challengeId: challenge!.id,
                  text: opt.text,
                  correct: opt.correct,
                  imageSrc: opt.imageSrc ?? null,
                  audioSrc: opt.audioSrc ?? null,
                }))
              );
            }
          }
        }
      }
    }
  }

  return summary;
}
