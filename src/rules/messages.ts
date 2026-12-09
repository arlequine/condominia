// User-facing messages (spec HU-12 §5). Kept in Spanish on purpose: users read them.
export const messages = {
  forbidden: () => "No tienes permiso para cambiar los reglamentos",
  emptyName: () => "Indica el nombre del reglamento",
  nameTooLong: () => "El nombre admite como máximo 80 caracteres",
  emptyTitle: () => "Indica el título del artículo",
  titleTooLong: () => "El título admite como máximo 80 caracteres",
  emptyBody: () => "Escribe el texto del artículo",
  bodyTooLong: () => "El texto admite como máximo 10 000 caracteres",
  subdivisionNotFound: () => "La privada no existe",
  rulebookNotFound: () => "El reglamento no existe",
  rulebookAlreadyExists: (name: string) => `El reglamento ${name} ya existe en esta privada`,
  articleNotFound: () => "El artículo no existe",
  versionConflict: () => "El artículo cambió mientras lo editabas. Revísalo e inténtalo de nuevo",
  articleAlreadyExists: (title: string) => `El artículo ${title} ya existe en este reglamento`,
  emptyQuestion: () => "Escribe tu pregunta",
  questionTooLong: () => "La pregunta admite como máximo 500 caracteres",
  searchUnavailable: () => "No se pudo consultar el reglamento. Inténtalo de nuevo en unos minutos",
};
