import { z } from "zod";

// Mirrors the server's CreateUserRequest; the server stays the authority (and lower-cases both
// username and email itself, as Keycloak does).
export const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "At least 3 characters")
    .max(100, "At most 100 characters")
    .regex(/^[A-Za-z0-9._@+-]+$/, "Letters, digits and . _ @ + - only"),
  email: z.string().trim().min(1, "Email is required").email("Enter a valid email address").max(255),
  // Optional, as in Keycloak (only username is required there); email stays required because the invitation is an email.
  firstName: z.string().trim().max(100, "At most 100 characters").optional(),
  lastName: z.string().trim().max(100, "At most 100 characters").optional(),
  facilityScope: z.string().trim().max(255).optional(),
});

export type CreateUserForm = z.infer<typeof createUserSchema>;

// Profile edit: same rules as create, minus the username (permanent).
export const updateUserSchema = createUserSchema.omit({ username: true });
export type UpdateUserForm = z.infer<typeof updateUserSchema>;
