import { z } from "zod";

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .email("Invalid email address");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(50),
  email,
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Must contain at least one uppercase letter")
    .regex(/[0-9]/, "Must contain at least one number")
    .refine(
      (value) => new TextEncoder().encode(value).length <= 72,
      "Use at most 72 bytes for your password",
    ),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required"),
});

export const createOrgSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(60),
  description: z.string().max(200).optional(),
});

export const createProjectSchema = z.object({
  name: z.string().trim().min(1, "Project name is required").max(80),
  description: z.string().max(500).optional(),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, "Task title is required").max(200),
  description: z.string().max(2000).nullish(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  columnId: z.string().cuid(),
  assigneeId: z.string().cuid().optional().nullable(),
  labels: z
    .array(z.string().trim().min(1).max(40))
    .max(20)
    .transform((values) => [...new Set(values)])
    .optional(),
  dueDate: z.string().datetime().optional().nullable(),
});

export const updateTaskSchema = createTaskSchema.partial().extend({
  order: z.number().int().nonnegative().optional(),
  expectedUpdatedAt: z.string().datetime(),
  expectedVersion: z.number().int().nonnegative().optional(),
});

export const inviteMemberSchema = z.object({
  email,
  role: z.enum(["ADMIN", "MEMBER", "GUEST"]).default("MEMBER"),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password: registerSchema.shape.password,
});

export const createCommentSchema = z.object({
  content: z.string().trim().min(1, "Comment cannot be empty").max(5000),
});

export const updateCommentSchema = createCommentSchema.extend({
  expectedUpdatedAt: z.string().datetime(),
});
