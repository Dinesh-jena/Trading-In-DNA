let _nodemailer = null;
async function getNodemailer() {
  if (_nodemailer) return _nodemailer;
  try { _nodemailer = (await import("nodemailer")).default; return _nodemailer; }
  catch { return null; }
}

function hasSmtpConfig() {
  return Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}
function hasBrevoConfig() {
  return Boolean(process.env.BREVO_API_KEY && process.env.EMAIL_FROM);
}

function buildTemplate({ code, purpose, name }) {
  const title = purpose === "signup" ? "Verify your Trading DNA account" : "Trading DNA login verification";
  const action = purpose === "signup" ? "complete your signup" : "complete your login";
  return {
    subject: `${code} is your Trading DNA verification code`,
    text: `Your Trading DNA verification code is ${code}. Use this code to ${action}. Expires in 5 minutes.`,
    html: `
      <div style="margin:0;padding:32px;background:#f8fafc;font-family:Inter,Arial,sans-serif;color:#0f172a;">
        <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
          <div style="padding:24px 28px;border-bottom:1px solid #e2e8f0;">
            <div style="font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:#475569;">Trading DNA</div>
            <h1 style="margin:10px 0 0;font-size:28px;line-height:1.2;color:#0f172a;">${title}</h1>
          </div>
          <div style="padding:28px;">
            <p style="margin:0 0 14px;font-size:15px;line-height:1.7;color:#334155;">Hi ${name || "Trader"},</p>
            <p style="margin:0 0 18px;font-size:15px;line-height:1.7;color:#334155;">Use this code to ${action}. This code expires in <strong>5 minutes</strong>.</p>
            <div style="margin:22px 0;padding:18px;border:1px solid #e2e8f0;border-radius:12px;background:#f8fafc;text-align:center;">
              <div style="font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#64748b;margin-bottom:8px;">Verification Code</div>
              <div style="font-size:36px;letter-spacing:.28em;font-weight:700;color:#0f172a;">${code}</div>
            </div>
            <p style="margin:0;font-size:13px;line-height:1.7;color:#64748b;">If you did not request this, ignore this email. Never share this code.</p>
          </div>
          <div style="padding:16px 28px;border-top:1px solid #e2e8f0;background:#ffffff;font-size:12px;color:#64748b;">Trading DNA - Secure verification</div>
        </div>
      </div>`,
  };
}

function parseFrom(value) {
  const raw = String(value || "").trim();
  const m = raw.match(/^(.*)<([^>]+)>$/);
  if (m) return { name: m[1].trim().replace(/^"|"$/g, ""), email: m[2].trim() };
  return { name: "Trading DNA", email: raw };
}

async function sendViaBrevo({ to, content }) {
  const sender = parseFrom(process.env.EMAIL_FROM);
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "accept": "application/json",
      "content-type": "application/json",
      "api-key": process.env.BREVO_API_KEY,
    },
    body: JSON.stringify({
      sender,
      to: [{ email: to }],
      subject: content.subject,
      htmlContent: content.html,
      textContent: content.text,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Brevo email failed (${res.status}): ${body.slice(0, 200)}`);
  }
  return { delivered: true, dev: false, provider: "brevo" };
}

async function sendViaSmtp({ to, content }) {
  const nodemailer = await getNodemailer();
  if (!nodemailer) throw new Error("nodemailer package is not installed. Run npm install in server.");
  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 587,
    secure: false,
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  await transporter.sendMail({
    from: process.env.EMAIL_FROM || `"Trading DNA" <${process.env.GMAIL_USER}>`,
    to, subject: content.subject, text: content.text, html: content.html,
  });
  return { delivered: true, dev: false, provider: "smtp" };
}

export async function sendGmailOtp({ to, code, purpose = "login", name = "" }) {
  const content = buildTemplate({ code, purpose, name });

  // Prefer HTTPS email API on cloud hosts (Render often blocks SMTP).
  if (hasBrevoConfig()) return sendViaBrevo({ to, content });

  if (hasSmtpConfig()) return sendViaSmtp({ to, content });

  if ((process.env.NODE_ENV || "development") !== "production") {
    console.log(`[DEV GMAIL OTP] to=${to} purpose=${purpose} code=${code}`);
    return { delivered: false, dev: true, provider: "console" };
  }
  throw new Error("Email service not configured. Set BREVO_API_KEY+EMAIL_FROM (recommended on Render) or GMAIL_USER+GMAIL_APP_PASSWORD.");
}
