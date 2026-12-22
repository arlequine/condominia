// User-facing messages (specs/asistente-reglamento.md §5). Kept in Spanish on purpose: users read them.
import { MAX_QUESTIONS_PER_DAY } from "./limits.ts";

export const messages = {
  assistantUnavailable: () => "El asistente no está disponible. Inténtalo de nuevo en unos minutos",
  threadNotFound: () => "Esta conversación ya no está disponible. Empieza una nueva",
  questionLimit: () => `Llegaste al límite de ${MAX_QUESTIONS_PER_DAY} preguntas en 24 horas. Inténtalo de nuevo más tarde`,
  withdrawalRejected: () => "La administración no aprobó retirar el artículo",
  nothingToDecide: () => "No hay nada pendiente de aprobar en esta conversación",
  noAnswer: () => "No pude completar la respuesta. Prueba con una pregunta más concreta",
};
