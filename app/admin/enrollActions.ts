"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { adminSession, logAdmin, ROLE_LABEL, type Result } from "@/lib/admin";
import { validateFullName } from "@/lib/names";
import { sendMail } from "@/lib/mailer";
import { resetIdentifier } from "@/lib/password";
import {
  ACTIVATION_TTL_MS,
  activationIdentifier,
  formatActivationCode,
  hashActivationCode,
  newActivationCode,
} from "@/lib/activation";

export type EnrollInput = {
  fullName: string;
  email: string;
  role: "STUDENT" | "INSTRUCTOR";
  cohortIds: string[];
};

const DENIED: Result = { error: "Only admins can do this." };

// The next free number for this year, e.g. SMLD-2026-0001.
async function nextMemberNumber(): Promise<string> {
  const prefix = `SMLD-${new Date().getFullYear()}-`;
  const last = await prisma.user.findFirst({
    where: { MemberNumber: { startsWith: prefix } },
    orderBy: { MemberNumber: "desc" },
    select: { MemberNumber: true },
  });
  const next = last?.MemberNumber ? Number(last.MemberNumber.slice(prefix.length)) + 1 : 1;
  return prefix + String(next).padStart(4, "0");
}

// Replaces any old code with a new one and emails it. Returns false if the email failed.
async function sendActivationCode(email: string): Promise<boolean> {
  const code = newActivationCode();
  const identifier = activationIdentifier(email);

  await prisma.$transaction([
    prisma.verificationToken.deleteMany({ where: { identifier } }),
    prisma.verificationToken.create({
      data: {
        identifier,
        token: hashActivationCode(email, code),
        expires: new Date(Date.now() + ACTIVATION_TTL_MS),
      },
    }),
  ]);

  const base = (process.env.NEXTAUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const link = `${base}/activate?email=${encodeURIComponent(email)}`;
  const shown = formatActivationCode(code);

  try {
    await sendMail({
      to: email,
      subject: "Activate your SMLD account",
      text: `Hello,\n\nYou have been enrolled on the SMLD platform.\n\nYour activation code is: ${shown}\n\nOpen this page to enter it and choose your password:\n${link}\n\nThe code works once and expires in 7 days.`,
      html: `<p>Hello,</p><p>You have been enrolled on the SMLD platform.</p><p>Your activation code is:</p><p style="font-size:24px;font-weight:700;letter-spacing:2px">${shown}</p><p><a href="${link}">Activate your account</a></p><p>The code works once and expires in 7 days.</p>`,
    });
    return true;
  } catch (err) {
    console.error("Activation email failed:", err);
    return false;
  }
}

export async function enrollPerson(input: EnrollInput): Promise<Result> {
  const admin = await adminSession();
  if (!admin) return DENIED;

  const name = validateFullName(input.fullName);
  if (!name.ok) return { error: name.error };

  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address." };

  if (input.role !== "STUDENT" && input.role !== "INSTRUCTOR") return { error: "Choose student or lecturer." };

  const cohortIds = [...new Set(input.cohortIds)];
  if (cohortIds.length === 0) return { error: "Choose a cohort." };
  if (input.role === "STUDENT" && cohortIds.length > 1) return { error: "A student can only be in one cohort." };
  const known = await prisma.cohort.count({ where: { CohortID: { in: cohortIds } } });
  if (known !== cohortIds.length) return { error: "Cohort not found." };

  let person: { UserID: string; MemberNumber: string | null } | null = null;
  for (let attempt = 0; attempt < 5 && !person; attempt++) {
    const taken = await prisma.user.findUnique({ where: { Email: email }, select: { UserID: true } });
    if (taken) return { error: "Someone with this email already has an account." };
    try {
      person = await prisma.user.create({
        data: {
          FullName: name.value,
          Email: email,
          Role: input.role,
          MemberNumber: await nextMemberNumber(),
          cohortMemberships: { create: cohortIds.map((CohortID) => ({ CohortID, Status: "ACTIVE" as const })) },
        },
        select: { UserID: true, MemberNumber: true },
      });
    } catch (err) {
      // P2002 = a unique value was taken by someone else a moment ago, so try again.
      const duplicate = err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
      if (!duplicate) throw err;
    }
  }
  if (!person) return { error: "Could not create a member number. Please try again." };

  await logAdmin(admin.id, `${ROLE_LABEL[input.role]} enrolled: ${name.value} (${person.MemberNumber})`, "User", person.UserID);
  const sent = await sendActivationCode(email);
  revalidatePath("/admin", "layout");

  return {
    error: null,
    id: person.UserID,
    message: sent
      ? `${name.value} enrolled as ${person.MemberNumber}. Activation code sent to ${email}.`
      : `${name.value} enrolled as ${person.MemberNumber}, but the email could not be sent. Use Resend code.`,
  };
}

export async function resendActivation(userId: string): Promise<Result> {
  const admin = await adminSession();
  if (!admin) return DENIED;

  const user = await prisma.user.findUnique({ where: { UserID: userId } });
  if (!user) return { error: "User not found." };
  if (user.Password) return { error: "This account is already active." };

  const sent = await sendActivationCode(user.Email);
  if (!sent) return { error: "The email could not be sent. Please try again." };
  await logAdmin(admin.id, `Activation code resent: ${user.FullName ?? user.Email}`, "User", userId);
  return { error: null, message: `New code sent to ${user.Email}. The old one no longer works.` };
}

export async function cancelActivation(userId: string): Promise<Result> {
  const admin = await adminSession();
  if (!admin) return DENIED;

  const user = await prisma.user.findUnique({ where: { UserID: userId } });
  if (!user) return { error: "User not found." };

  await prisma.verificationToken.deleteMany({ where: { identifier: activationIdentifier(user.Email) } });
  await logAdmin(admin.id, `Activation code cancelled: ${user.FullName ?? user.Email}`, "User", userId);
  return { error: null, message: "Code cancelled." };
}

/** Only admins can correct someone's name or email. */
export async function updatePersonDetails(userId: string, fullName: string, newEmail: string): Promise<Result> {
  const admin = await adminSession();
  if (!admin) return DENIED;

  const name = validateFullName(fullName);
  if (!name.ok) return { error: name.error };
  const email = newEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address." };

  const user = await prisma.user.findUnique({ where: { UserID: userId } });
  if (!user) return { error: "User not found." };
  const emailChanged = email !== user.Email;

  try {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { UserID: userId },
        data: { FullName: name.value, Email: email, TokenVersion: { increment: emailChanged ? 1 : 0 } },
      });
      if (emailChanged) {
        await tx.verificationToken.deleteMany({
          where: { identifier: { in: [activationIdentifier(user.Email), resetIdentifier(user.Email)] } },
        });
      }
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: "Someone else already uses that email." };
    }
    throw err;
  }

  await logAdmin(admin.id, `Details updated: ${user.FullName ?? user.Email} to ${name.value}${emailChanged ? ` (${user.Email} to ${email})` : ""}`, "User", userId);
  revalidatePath("/admin", "layout");
  if (!emailChanged) return { error: null, message: "Details saved." };
  return {
    error: null,
    message: user.Password ? "Saved. They must log in with the new email." : "Saved. Click Resend code to send a code to the new email.",
  };
}