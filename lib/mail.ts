import { put } from "./store";
export async function mail(
  id: string,
  to: string,
  subject: string,
  text: string,
) {
  const message = { id, to, subject, text };
  await put("mail", id, { ...message, status: "queued" });
  if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM || !to)
    return false;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json",
        "Idempotency-Key": id,
      },
      body: JSON.stringify({
        from: process.env.MAIL_FROM,
        to: [to],
        subject,
        text,
      }),
    });
    if (!r.ok) return false;
    await put("mail", id, { ...message, status: "sent" });
    return true;
  } catch {
    return false;
  }
}
