"use client";

import { useState } from "react";
import { enrollPerson, resendActivation, cancelActivation, updatePersonDetails } from "@/app/admin/enrollActions";
import { Status, useAction } from "@/components/admin/AdminClient";

const BORDER = { border: "0.5px solid #e5e7eb" } as const;
const FIELD = "w-full rounded-lg px-3 py-2.5 text-sm bg-white text-gray-900";
const BTN = "rounded-lg px-3 py-2 text-xs font-semibold bg-white text-gray-900 disabled:opacity-50";
const BTN_RED = "rounded-lg px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50";

type Cohort = { id: string; name: string };

export function EnrollForm({ cohorts }: { cohorts: Cohort[] }) {
  const { pending, msg, run } = useAction();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"STUDENT" | "INSTRUCTOR">("STUDENT");
  const [cohortIds, setCohortIds] = useState<string[]>([]);

  const toggleCohort = (id: string) =>
    setCohortIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  return (
    <details className="rounded-xl p-4 mb-5" style={BORDER}>
      <summary className="cursor-pointer text-sm font-semibold" style={{ color: "#E02020" }}>Enroll person</summary>
      <form
        className="grid gap-3 mt-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => enrollPerson({ fullName, email, role, cohortIds }), () => {
            setFullName("");
            setEmail("");
          });
        }}
      >
        <input aria-label="Full name (first, middle, last)" placeholder="Full name (first, middle, last)" required className={FIELD} style={BORDER}
          value={fullName} onChange={(e) => setFullName(e.target.value)} />
        <input aria-label="Personal email" placeholder="Personal email" type="email" required className={FIELD} style={BORDER}
          value={email} onChange={(e) => setEmail(e.target.value)} />

        <select aria-label="Role" className={FIELD} style={BORDER} value={role}
          onChange={(e) => {
            setRole(e.target.value as typeof role);
            setCohortIds([]);
          }}>
          <option value="STUDENT">Student</option>
          <option value="INSTRUCTOR">Lecturer</option>
        </select>

        {role === "STUDENT" ? (
          <select aria-label="Cohort" required className={FIELD} style={BORDER} value={cohortIds[0] ?? ""}
            onChange={(e) => setCohortIds(e.target.value ? [e.target.value] : [])}>
            <option value="">Choose a cohort</option>
            {cohorts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        ) : (
          <fieldset className="text-sm text-gray-900">
            <legend className="text-xs font-semibold mb-1.5" style={{ color: "#6b7280" }}>Cohorts they teach</legend>
            {cohorts.map((c) => (
              <label key={c.id} className="flex items-center gap-2 py-1">
                <input type="checkbox" checked={cohortIds.includes(c.id)} onChange={() => toggleCohort(c.id)} />
                {c.name}
              </label>
            ))}
          </fieldset>
        )}

        <div className="flex items-center gap-3 sm:col-span-2">
          <button type="submit" className={BTN_RED} style={{ background: "#E02020" }} disabled={pending || cohortIds.length === 0}>
            {pending ? "Enrolling…" : "Enroll and send code"}
          </button>
          <Status msg={msg} />
        </div>
      </form>
    </details>
  );
}

export function EnrollmentPanel({ person }: {
  person: { id: string; memberNumber: string | null; active: boolean; codeExpires: string | null };
}) {
  const { pending, msg, run } = useAction();

  return (
    <div className="rounded-xl p-5 flex flex-col gap-3 text-sm text-gray-900" style={BORDER}>
      <p className="font-bold">Enrollment</p>
      <p>Member number: {person.memberNumber ?? "None"}</p>
      <p>Status: {person.active ? "Active" : "Waiting for activation"}</p>

      {!person.active && (
        <>
          <p className="text-xs" style={{ color: "#6b7280" }}>
            {person.codeExpires ? `Code valid until ${person.codeExpires}.` : "No working code. Send a new one."}
          </p>
          <div className="flex gap-2">
            <button className={BTN} style={BORDER} disabled={pending} onClick={() => run(() => resendActivation(person.id))}>
              Resend code
            </button>
            {person.codeExpires && (
              <button className={BTN} style={BORDER} disabled={pending}
                onClick={() => {
                  if (confirm("Cancel this code? The person stays enrolled but can't activate until you send a new one.")) {
                    run(() => cancelActivation(person.id));
                  }
                }}>
                Cancel code
              </button>
            )}
          </div>
        </>
      )}
      <Status msg={msg} />
    </div>
  );
}

export function DetailsForm({ person }: { person: { id: string; fullName: string; email: string } }) {
  const { pending, msg, run } = useAction();
  const [fullName, setFullName] = useState(person.fullName);
  const [email, setEmail] = useState(person.email);

  return (
    <form
      className="rounded-xl p-5 flex flex-col gap-3 text-sm text-gray-900"
      style={BORDER}
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updatePersonDetails(person.id, fullName, email));
      }}
    >
      <p className="font-bold">Details</p>
      <input aria-label="Full name" placeholder="First, middle and last name" required className={FIELD} style={BORDER}
        value={fullName} onChange={(e) => setFullName(e.target.value)} />
      <input aria-label="Email" type="email" required className={FIELD} style={BORDER}
        value={email} onChange={(e) => setEmail(e.target.value)} />
      <button type="submit" className={BTN} style={BORDER} disabled={pending}>Save details</button>
      <Status msg={msg} />
    </form>
  );
}
