export const FROM_EMAIL = process.env.RESEND_FROM ?? "ClickCargo <onboarding@resend.dev>";

export async function sendEmail(options: {
  to: string;
  subject: string;
  html: string;
}) {
  const { Resend } = await import("resend");
  if (!process.env.RESEND_API_KEY) throw new Error("RESEND_API_KEY no configurada");
  const resend = new Resend(process.env.RESEND_API_KEY);
  return resend.emails.send({
    from: FROM_EMAIL,
    ...options,
  });
}

type EmailLote = { to: string; subject: string; html: string; headers?: Record<string, string> };

/** Hasta 100 emails por llamada (límite de la API batch de Resend). */
export async function sendEmailBatch(emails: EmailLote[]) {
  const { Resend } = await import("resend");
  if (!process.env.RESEND_API_KEY) throw new Error("RESEND_API_KEY no configurada");
  const resend = new Resend(process.env.RESEND_API_KEY);
  return resend.batch.send(emails.map((e) => ({ from: FROM_EMAIL, ...e })));
}
