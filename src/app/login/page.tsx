import { homeScreen } from "@/lib/home-screen";
import type { Metadata } from "next";
import LoginForm from "./login-form";
import Wordmark from "@/components/wordmark";

export const metadata: Metadata = { ...homeScreen, title: "Sign in · Havenmark Appointments" };

export default function LoginPage() {
  return (
    <div className="auth">
      <div className="auth-card card pad">
        <div className="brand dark">
          <Wordmark size={36} />
        </div>
        <LoginForm />
      </div>
    </div>
  );
}
