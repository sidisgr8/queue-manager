import { z } from "zod";

export const UserRoleSchema = z.enum([
  "customer",
  "staff",
  "manager",
  "owner",
  "platform_admin",
]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const OAuthProviderSchema = z.enum(["google", "microsoft"]);
export type OAuthProvider = z.infer<typeof OAuthProviderSchema>;

export const StrongPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters")
  .regex(/[A-Z]/, "Password must include at least one uppercase letter")
  .regex(/[a-z]/, "Password must include at least one lowercase letter")
  .regex(/[0-9]/, "Password must include at least one number")
  .regex(/[^A-Za-z0-9]/, "Password must include at least one special character");

export const SendSignupCodeRequestSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").max(254).transform((v) => v.toLowerCase()),
});
export type SendSignupCodeRequest = z.infer<typeof SendSignupCodeRequestSchema>;

export const RegisterRequestSchema = z.object({
  email: z.string().trim().email().max(254).transform((v) => v.toLowerCase()),
  password: StrongPasswordSchema,
  name: z.string().trim().min(1).max(100),
  accountType: z.enum(["customer", "business"]).default("customer"),
  businessName: z.string().trim().min(1).max(120).optional(),
  emailCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Verification code must be 6 digits")
    .optional(),
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  email: z.string().trim().email().max(254).transform((v) => v.toLowerCase()),
  password: z.string().min(1).max(128),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const ForgotPasswordRequestSchema = z.object({
  email: z.string().trim().email().max(254).transform((v) => v.toLowerCase()),
});
export type ForgotPasswordRequest = z.infer<typeof ForgotPasswordRequestSchema>;

export const ResetPasswordRequestSchema = z.object({
  token: z.string().min(16).max(512),
  newPassword: StrongPasswordSchema,
});
export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequestSchema>;

export const VerifyEmailRequestSchema = z.object({
  token: z.string().min(16).max(512),
});
export type VerifyEmailRequest = z.infer<typeof VerifyEmailRequestSchema>;

export const ResendVerificationRequestSchema = z.object({
  email: z.string().trim().email().max(254).transform((v) => v.toLowerCase()),
});
export type ResendVerificationRequest = z.infer<typeof ResendVerificationRequestSchema>;

export const UpgradeToBusinessRequestSchema = z.object({
  businessName: z.string().trim().min(1, "Business name is required").max(120),
});
export type UpgradeToBusinessRequest = z.infer<typeof UpgradeToBusinessRequestSchema>;

export const UpdateProfileRequestSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100).optional(),
  emailNotifications: z.boolean().optional(),
});
export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequestSchema>;

export const ChangePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required").max(128),
  newPassword: StrongPasswordSchema,
});
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

export const PublicUserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string(),
  role: UserRoleSchema,
  emailVerified: z.boolean(),
  emailNotifications: z.boolean().optional(),
  hasPassword: z.boolean().optional(),
  linkedProviders: z.array(OAuthProviderSchema),
  activeTenantId: z.string().nullable(),
  createdAt: z.string(),
});
export type PublicUser = z.infer<typeof PublicUserSchema>;

export const AuthResponseSchema = z.object({
  accessToken: z.string(),
  user: PublicUserSchema,
});
export type AuthResponse = z.infer<typeof AuthResponseSchema>;

export const OAuthStartResponseSchema = z.object({
  provider: OAuthProviderSchema,
  authorizationUrl: z.string().url(),
});
export type OAuthStartResponse = z.infer<typeof OAuthStartResponseSchema>;
