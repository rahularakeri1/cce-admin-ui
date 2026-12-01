import type { Attention } from "../api/users";

/** How each "needs attention" state reads on the Users screens (the states come from Keycloak via the admin service). */
export const ATTENTION: Record<Attention, { label: string; title: string; action: string }> = {
  INVITE_PENDING: {
    label: "Invitation pending",
    title: "Invited, but hasn't set a password yet",
    action: "Resend invite",
  },
  INVITE_EXPIRED: {
    label: "Invite expired",
    title: "The invitation link has expired and no password was set",
    action: "Resend invite",
  },
  RESET_PENDING: {
    label: "Password reset pending",
    title: "A password reset email was sent and hasn't been used yet",
    action: "Resend reset",
  },
  EMAIL_UNVERIFIED: {
    label: "Email not verified",
    title: "The email address hasn't been verified yet",
    action: "Resend verification",
  },
};

/** An invitation (not a reset): the person has never set a password. */
export const isInvitation = (a: Attention | null) => a === "INVITE_PENDING" || a === "INVITE_EXPIRED";
