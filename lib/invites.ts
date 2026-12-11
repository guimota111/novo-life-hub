import { randomInt } from 'crypto';

// Convites para criar conta. Documento invites/{code}:
//   { createdBy: uid, createdAt, usedBy?: uid, usedEmail?: string, usedAt? }
// Só o servidor (Admin SDK) lê e escreve essa coleção.

// Sem 0/O, 1/I/L para não confundir ao digitar.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const INVITE_LENGTH = 8;
export const MAX_PENDING_INVITES = 5;

export function generateInviteCode(): string {
  let code = '';
  for (let i = 0; i < INVITE_LENGTH; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

export function normalizeInviteCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.length === INVITE_LENGTH ? code : null;
}

export function normalizeDisplayName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.trim().replace(/\s+/g, ' ');
  return name.length >= 2 && name.length <= 30 ? name : null;
}
