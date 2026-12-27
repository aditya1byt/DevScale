import bcrypt from "bcryptjs";
import { randomBytes, createHash } from "node:crypto";

export const hashPassword = (value: string) => bcrypt.hash(value, 12);
export const comparePassword = (value: string, hash: string) =>
  bcrypt.compare(value, hash);
export const generateRandomToken = () => randomBytes(32).toString("hex");
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
