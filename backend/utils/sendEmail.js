import transporter from "../config/email.js";

const sendViaResend = async ({ to, subject, html }) => {
  const from = process.env.EMAIL_FROM || "LifeLink <onboarding@resend.dev>";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to: [to], subject, html }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Resend API error (${response.status}): ${errText}`);
  }

  return response.json();
};

const sendViaBrevo = async ({ to, subject, html }) => {
  const senderEmail = process.env.SMTP_USER || process.env.EMAIL_FROM;
  if (!senderEmail) {
    throw new Error("SMTP_USER or EMAIL_FROM is required for Brevo");
  }

  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": process.env.BREVO_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      sender: { name: "LifeLink", email: senderEmail },
      to: [{ email: to }],
      subject,
      htmlContent: html,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Brevo API error (${response.status}): ${errText}`);
  }

  return response.json();
};

const sendEmail = async ({ to, subject, html }) => {
  if (process.env.RESEND_API_KEY) {
    return sendViaResend({ to, subject, html });
  }

  if (process.env.BREVO_API_KEY) {
    return sendViaBrevo({ to, subject, html });
  }

  const mailOptions = {
    from: `"LifeLink" <${process.env.SMTP_USER}>`,
    to,
    subject,
    html,
  };

  return transporter.sendMail(mailOptions);
};

export default sendEmail;
