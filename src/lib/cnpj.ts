/**
 * Utilitários de limpeza, formatação e validação oficial de CNPJ (Brasil)
 */

export function cleanCnpj(raw?: string | null): string {
  if (!raw) return "";
  return String(raw).replace(/\D/g, "");
}

export function formatCnpj(raw?: string | null): string {
  const digits = cleanCnpj(raw).slice(0, 14);
  if (!digits) return "";
  return digits
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

/**
 * Valida CNPJ brasileiro com 14 dígitos e cálculo real de dígitos verificadores.
 * Rejeita sequências repetidas (00000000000000, 11111111111111, etc.).
 */
export function isValidCnpj(raw?: string | null): boolean {
  const digits = cleanCnpj(raw);
  if (digits.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(digits)) return false;

  const calcDigit = (base: string, weights: number[]) => {
    let sum = 0;
    for (let i = 0; i < weights.length; i++) {
      sum += Number(base[i]) * weights[i];
    }
    const rem = sum % 11;
    return rem < 2 ? 0 : 11 - rem;
  };

  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const d1 = calcDigit(digits.slice(0, 12), w1);
  if (d1 !== Number(digits[12])) return false;

  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const d2 = calcDigit(digits.slice(0, 13), w2);
  return d2 === Number(digits[13]);
}
