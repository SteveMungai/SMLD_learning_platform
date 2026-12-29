import { createHmac, randomInt } from "crypto";

export const ACTIVATION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const LENGTH = 8;

export const activationIdentifier = (email: string) => `activate:${email}`;

export function newActivationCode(): string {
  let code = "";
  for (let i = 0; i < LENGTH; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

export const normalizeActivationCode = (input: string) =>
  input.toUpperCase().replace(/[^A-Z0-9]/g, "");

export const formatActivationCode = (code: string) =>
  `${code.slice(0, 4)}-${code.slice(4)}`;

export function hashActivationCode(email: string, code: string): string {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("NEXTAUTH_SECRET is not set.");
  return createHmac("sha256", secret).update(`${email}:${code}`).digest("hex");
}