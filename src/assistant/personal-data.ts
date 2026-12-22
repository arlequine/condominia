// Emails, phones and cards that a person writes in a question (specs/asistente-reglamento.md, B-25).
// Not piiMiddleware: it knows no phones, and it changes what the conversation keeps. Names and homes are not found (S-08).

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
// 10 digits, with the code of Mexico or not. Not if it ends in the hour of a time: 2026-12-21 10:30.
const PHONE = /(?<!\d)(?:\+?52[ .-]?(?:1[ .-]?)?)?\(?\d(?:[ .()-]{0,2}\d){9}(?![\d:])/g;
const LONG_NUMBER = /\d(?:[ -]?\d){13,}/g;

export function hidePersonalData(text: string): string {
  return text.replace(EMAIL, "[correo]").replace(LONG_NUMBER, hideCards).replace(PHONE, "[teléfono]");
}

/** Other numbers may come next to the card, such as its expiry: it looks for it group by group. */
function hideCards(numbers: string): string {
  const parts = numbers.split(/([ -])/); // the groups of digits, and what separates them
  for (let start = 0; start < parts.length; start += 2) {
    if (parts[start] === "") continue; // what is left after a card starts with a separator
    for (let end = parts.length; end > start; end -= 2) {
      const digits = parts.slice(start, end).join("").replace(/\D/g, "");
      if (isCard(digits)) return `${parts.slice(0, start).join("")}[tarjeta]${hideCards(parts.slice(end).join(""))}`;
    }
  }
  return numbers;
}

/** The length of a card, and its check digit (Luhn). Not 13, as very old ones had: a phone with +52 1 has 13. */
function isCard(digits: string): boolean {
  if (digits.length < 14 || digits.length > 19) return false;
  const sum = [...digits].reverse().reduce((total, digit, i) => {
    const value = Number(digit) * (i % 2 === 0 ? 1 : 2);
    return total + (value > 9 ? value - 9 : value);
  }, 0);
  return sum % 10 === 0;
}
