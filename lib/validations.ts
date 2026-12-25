import { z } from "zod";
import { isValidPhoneNumber } from "libphonenumber-js";

const emailSchema = z
  .string()
  .min(1, "Email is required")
  .email("Enter a valid email address");

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .regex(/[A-Z]/, "Include at least one uppercase letter")
  .regex(/[a-z]/, "Include at least one lowercase letter")
  .regex(/[0-9]/, "Include at least one number")
  .regex(/[^A-Za-z0-9]/, "Include at least one symbol");

export const credentialsSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  phoneNumber: z
    .string()
    .min(1, "Phone number is required")
    .refine((val) => isValidPhoneNumber(val), {
      message: "Enter a valid phone number including country code",
    }),
});

export type CredentialsInput = z.infer<typeof credentialsSchema>;

export const demographicsSchema = z.object({
  dateOfBirth: z
    .string()
    .min(1, "Date of birth is required")
    .refine(
      (val) => {
        const dob = new Date(val);
        if (Number.isNaN(dob.getTime())) return false;
        const minAgeDate = new Date();
        minAgeDate.setFullYear(minAgeDate.getFullYear() - 13);
        return dob <= minAgeDate;
      },
      { message: "You must be at least 13 years old to register" }
    ),
});

export type DemographicsInput = z.infer<typeof demographicsSchema>;

export const otpSchema = z.object({
  code: z
    .string()
    .length(6, "Enter the 6-digit code")
    .regex(/^\d{6}$/, "Code must be numeric"),
});

export type OtpInput = z.infer<typeof otpSchema>;

export const usernameSchema = z.object({
  username: z
    .string()
    .min(3, "Username must be at least 3 characters")
    .max(20, "Username must be at most 20 characters")
    .regex(
      /^[a-zA-Z0-9_]+$/,
      "Only letters, numbers, and underscores are allowed"
    ),
});

export type UsernameInput = z.infer<typeof usernameSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

/** Body of POST /api/auth/reset-password. */
export const resetPasswordApiSchema = z.object({
  email: emailSchema,
  code: otpSchema.shape.code,
  password: passwordSchema,
});

/** The on-screen form additionally asks for the new password twice. */
export const resetPasswordFormSchema = resetPasswordApiSchema
  .extend({ confirmPassword: z.string().min(1, "Confirm your new password") })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Passwords don’t match",
    path: ["confirmPassword"],
  });

export type ResetPasswordFormInput = z.infer<typeof resetPasswordFormSchema>;

/** Body of POST /api/auth/change-password. */
export const changePasswordApiSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(200),
    newPassword: passwordSchema,
  })
  .refine((values) => values.newPassword !== values.currentPassword, {
    message: "Choose a password you haven’t used just now",
    path: ["newPassword"],
  });

/** The on-screen form additionally asks for the new password twice. */
export const changePasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(200),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: "Passwords don’t match",
    path: ["confirmPassword"],
  })
  .refine((values) => values.newPassword !== values.currentPassword, {
    message: "Choose a password you haven’t used just now",
    path: ["newPassword"],
  });

export type ChangePasswordFormInput = z.infer<typeof changePasswordFormSchema>;
