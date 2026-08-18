import bcrypt from "bcryptjs";

const SALT_ROUNDS = 12;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

const PASSWORD_MIN_LENGTH = 8;

export function isPasswordStrongEnough(plain: string): boolean {
  if (plain.length < PASSWORD_MIN_LENGTH) return false;
  const hasLetter = /[A-Za-z]/.test(plain);
  const hasNumber = /\d/.test(plain);
  return hasLetter && hasNumber;
}
