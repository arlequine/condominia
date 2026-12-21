// A made-up set of rules and questions about it, to measure whether the search finds what it should (HU-12, P-03).
// Questions avoid the words of the article on purpose: finding the same words needs no embeddings.

export const articles: Record<string, string> = {
  Ruido:
    "Se prohíbe la música alta y cualquier sonido que moleste a los vecinos después de las 23:00 de domingo a jueves, y después de la 1:00 los viernes y sábados.",
  Mascotas: "Cada vivienda puede tener como máximo dos animales de compañía. En las áreas comunes siempre van con correa, y su dueño recoge sus desechos.",
  Mudanzas:
    "Las mudanzas se hacen de lunes a sábado, de 8:00 a 18:00. Se avisa a la administración con 48 horas de anticipación para autorizar la entrada del camión.",
  Estacionamiento:
    "Cada vivienda dispone de dos cajones. Queda prohibido dejar vehículos en las calles internas, frente a otras cocheras o en los lugares de visitas por más de 24 horas.",
  Basura:
    "El camión recolector pasa los martes y viernes a las 7:00. Las bolsas se sacan cerradas, no antes de las 20:00 del día previo, y separando orgánico de inorgánico.",
  "Obras y remodelaciones":
    "Toda construcción necesita permiso por escrito de la mesa directiva. Los albañiles trabajan de lunes a viernes, de 8:00 a 17:00, y el escombro se retira cada semana.",
  Fachadas:
    "Las casas conservan los colores aprobados: blanco, arena y terracota. No se permite cambiar ventanas, portones ni tejas visibles desde la calle sin autorización.",
  Velocidad: "El límite dentro de la privada es de 20 km/h. Los peatones y ciclistas tienen siempre preferencia.",
  Arrendamiento:
    "El propietario que alquile su vivienda registra al inquilino ante la administración. Se prohíben las rentas por menos de seis meses, incluidas las de plataformas de hospedaje.",
  "Áreas comunes":
    "La alberca abre de martes a domingo, de 7:00 a 21:00. Los lunes permanece cerrada por limpieza. Los menores de 12 años entran siempre acompañados por un adulto. Es obligatorio ducharse antes de entrar y usar traje de baño. No se permiten envases de vidrio, alimentos ni bebidas alcohólicas a menos de tres metros del agua. No hay salvavidas: cada persona es responsable de su seguridad y la de sus invitados.\n\n" +
    "El salón de eventos se reserva con una semana de anticipación y un depósito de $2,000, que se devuelve si se entrega limpio y sin daños. El aforo máximo es de 60 personas y el evento termina a la medianoche. Quien reserva responde por lo que hagan sus invitados. Cada vivienda puede reservarlo como máximo una vez al mes, y solo si está al corriente de sus obligaciones con la privada.\n\n" +
    "El gimnasio abre todos los días, de 5:00 a 23:00, y es para mayores de 16 años. Los aparatos se limpian con una toalla después de usarlos, y las pesas vuelven a su lugar. Los entrenadores externos necesitan registrarse con la administración. Queda prohibido reservar aparatos dejando objetos personales en ellos.",
};

export interface Case {
  question: string;
  /** The title of the article that answers it, or null if none does. */
  expected: string | null;
  /** The minimum similarity is chosen with "tuning" and judged with "holdout", which it has not seen. */
  set: "tuning" | "holdout";
}

const tuning: [string, string | null][] = [
  ["¿puedo hacer una fiesta el sábado en la noche?", "Ruido"],
  ["¿puedo tener un perro?", "Mascotas"],
  ["¿qué días puedo meter muebles?", "Mudanzas"],
  ["mi vecino dejó su carro tapando mi entrada", "Estacionamiento"],
  ["¿cuándo recogen los desperdicios?", "Basura"],
  ["quiero ampliar la cocina, ¿qué necesito?", "Obras y remodelaciones"],
  ["¿puedo pintar mi casa de azul?", "Fachadas"],
  ["¿qué tan rápido puedo manejar aquí adentro?", "Velocidad"],
  ["¿puedo poner mi casa en Airbnb?", "Arrendamiento"],
  ["¿mi hijo de 10 años puede nadar solo?", "Áreas comunes"],
  ["¿cuánto cuesta apartar el lugar para un cumpleaños?", "Áreas comunes"],
  ["¿a qué hora puedo ir a hacer pesas?", "Áreas comunes"],
  ["¿cuánto es la cuota de mantenimiento?", null],
  ["¿puedo poner paneles solares?", null],
  ["¿cuál es la contraseña del wifi?", null],
  ["¿quién ganó el mundial?", null],
  ["¿hay transporte escolar?", null],
  ["¿cómo hago un pastel de chocolate?", null],
  ["se fue la luz, ¿a quién llamo?", null],
  ["¿puedo volar un dron?", null],
];

const holdout: [string, string | null][] = [
  ["los de al lado tienen la bocina a todo volumen a las 2 de la mañana", "Ruido"],
  ["¿cuántos gatos se permiten?", "Mascotas"],
  ["mañana llega el flete con mis cosas, ¿hay problema?", "Mudanzas"],
  ["viene mi familia en tres coches, ¿dónde los dejan?", "Estacionamiento"],
  ["¿tengo que reciclar?", "Basura"],
  ["¿los trabajadores pueden venir el domingo a arreglar el baño?", "Obras y remodelaciones"],
  ["quiero cambiar la puerta del garaje por una de madera", "Fachadas"],
  ["los repartidores en moto pasan volados", "Velocidad"],
  ["me voy a vivir fuera un año y quiero que alguien ocupe mi casa pagando", "Arrendamiento"],
  ["¿puedo llevar cervezas a la piscina?", "Áreas comunes"],
  ["¿cuánta gente cabe en el salón?", "Áreas comunes"],
  ["¿puedo traer a mi coach personal?", "Áreas comunes"],
  ["¿cuándo es la próxima asamblea?", null],
  ["¿se puede hacer una carne asada en el jardín?", null],
  ["¿qué tiempo hará mañana?", null],
  ["¿puedo instalar una antena parabólica?", null],
  ["¿dónde recojo mis paquetes?", null],
  ["recomiéndame una película", null],
  ["¿quién es el presidente de la mesa directiva?", null],
  ["hay una fuga de agua en la calle", null],
];

export const cases: Case[] = [
  ...tuning.map(([question, expected]): Case => ({ question, expected, set: "tuning" })),
  ...holdout.map(([question, expected]): Case => ({ question, expected, set: "holdout" })),
];
