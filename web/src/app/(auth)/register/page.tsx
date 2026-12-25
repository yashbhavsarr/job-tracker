import type { Metadata } from "next";
import { RegistrationForm } from "@/features/auth/registration-form";

export const metadata: Metadata = { title: "Register | JobTrack" };

export default function RegisterPage() {
  return <RegistrationForm google={process.env.GOOGLE_AUTH_ENABLED === "true"} />;
}
