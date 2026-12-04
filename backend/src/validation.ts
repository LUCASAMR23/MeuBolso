export class ValidationError extends Error {}

export function objectBody(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ValidationError('Envie um objeto JSON.');
  }
  return value as Record<string, unknown>;
}

export function text(value: unknown, label: string, max: number): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
    throw new ValidationError(`${label}: informe um texto de até ${max} caracteres.`);
  }
  return value.trim();
}

export function money(value: unknown): string {
  if ((typeof value !== 'string' && typeof value !== 'number') ||
      !/^\d{1,10}(\.\d{1,2})?$/.test(String(value)) || Number(value) <= 0) {
    throw new ValidationError('Informe um valor positivo de até 9.999.999.999,99, com no máximo duas casas decimais.');
  }
  return String(value);
}

export function transactionType(value: unknown): 'income' | 'expense' {
  if (value !== 'income' && value !== 'expense') throw new ValidationError('Tipo inválido.');
  return value;
}

export function dateOnly(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) {
    throw new ValidationError('Informe uma data válida no formato AAAA-MM-DD.');
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new ValidationError('Informe uma data existente no calendário.');
  }
  return value;
}

export function optionalDate(value: unknown): string | null {
  return value === undefined || value === null || value === '' ? null : dateOnly(value);
}

export function categoryId(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value)) {
    throw new ValidationError('Categoria inválida.');
  }
  return value;
}

export function color(value: unknown): string {
  if (value === undefined || value === null || value === '') return '#6366f1';
  if (typeof value !== 'string' || !/^#[a-f\d]{6}$/i.test(value)) throw new ValidationError('Cor inválida. Use #RRGGBB.');
  return value;
}

export function monthBounds(value: unknown): [string, string] {
  const month = value === undefined ? new Date().toISOString().slice(0, 7) : value;
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    throw new ValidationError('Informe um mês válido no formato AAAA-MM.');
  }
  const year = Number(month.slice(0, 4));
  const number = Number(month.slice(5));
  if (year < 1 || year > 9998) throw new ValidationError('Ano fora do intervalo de 0001 a 9998.');
  const next = number === 12 ? `${String(year + 1).padStart(4, '0')}-01` : `${month.slice(0, 4)}-${String(number + 1).padStart(2, '0')}`;
  return [`${month}-01`, `${next}-01`];
}
