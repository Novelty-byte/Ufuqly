import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/admin/forms";
import { one } from "@/components/admin/ui";
import { HoldingPage } from "@/components/holding-page";
import { messages } from "@/messages/en";

const t = messages.admin;

export const metadata: Metadata = { title: `${t.login.title} | ${messages.site.name}`, robots: { index: false } };

export default function LoginPage({ searchParams }: PageProps<"/admin/login">) {
  return (
    <HoldingPage title={t.login.title} text={t.login.text}>
      <Suspense>
        <LoginError searchParams={searchParams} />
      </Suspense>
      <LoginForm />
    </HoldingPage>
  );
}

async function LoginError({ searchParams }: Pick<PageProps<"/admin/login">, "searchParams">) {
  const error = one((await searchParams).error);
  const text = error && error in t.login.errors ? t.login.errors[error as keyof typeof t.login.errors] : null;
  return text && <p role="alert" className="font-medium text-destructive">{text}</p>;
}
