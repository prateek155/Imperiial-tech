import type { EmailTemplateDefinition } from "./email-templates";
import { escapeHtml, safeEmailActionUrl, stripHeaderNewlines } from "./email-validation";

function interpolatePlain(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => vars[key] ?? "");
}

function interpolateHtml(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => escapeHtml(vars[key] ?? ""));
}

export type RenderedEmail = {
  subject: string;
  html: string;
  text: string;
};

export function renderEmailTemplate(
  template: EmailTemplateDefinition,
  variables: Record<string, string>,
  siteOrigin = "https://imperiial.tech",
): RenderedEmail {
  const safeVars: Record<string, string> = {
    supportEmail: "support@imperiialco.tech",
    dashboardUrl: siteOrigin,
    ...variables,
  };

  const subject = stripHeaderNewlines(interpolatePlain(template.subject, safeVars)).slice(0, 220);
  const preheader = escapeHtml(interpolatePlain(template.preheader, safeVars));
  const eyebrow = escapeHtml(interpolatePlain(template.eyebrow, safeVars));
  const heading = interpolateHtml(template.heading, safeVars);
  const ctaLabel = interpolateHtml(template.ctaLabel, safeVars);
  const actionUrl = safeEmailActionUrl(safeVars.dashboardUrl, siteOrigin);
  const supportEmail = escapeHtml(safeVars.supportEmail);
  const logoUrl = safeEmailActionUrl("/brand/logo-dark.png", siteOrigin);

  const paragraphsHtml = template.bodyParagraphs
    .map((p) => `<p style="margin:0 0 14px 0;color:#c9d6e8;font-size:15px;line-height:1.65;">${interpolateHtml(p, safeVars)}</p>`)
    .join("");

  const detailRows = template.detailLabels
    .map((item) => {
      const value = safeVars[item.variable];
      if (!value) return "";
      return `<tr>
        <td style="padding:8px 12px;border-bottom:1px solid #243148;color:#8fa1b9;font-size:12px;text-transform:uppercase;letter-spacing:0.06em;width:36%;">${escapeHtml(item.label)}</td>
        <td style="padding:8px 12px;border-bottom:1px solid #243148;color:#f5f7fc;font-size:13px;font-weight:600;">${escapeHtml(value)}</td>
      </tr>`;
    })
    .filter(Boolean)
    .join("");

  const detailsBlock = detailRows
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0 22px 0;border:1px solid #243148;border-radius:8px;background-color:#0b1322;border-collapse:collapse;">
        ${detailRows}
      </table>`
    : "";

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <meta name="color-scheme" content="dark light" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#080D18;color:#F5F7FC;font-family:Inter,'Segoe UI',Arial,sans-serif;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${preheader}</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#080D18;padding:28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#101827;border:1px solid #243148;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="height:4px;background:linear-gradient(90deg,#397BFF,#00D4FF);font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:24px 28px 16px 28px;border-bottom:1px solid #1e2c42;background-color:#0c1322;">
              <img src="${escapeHtml(logoUrl)}" alt="Imperiial.tech" width="132" style="display:block;height:auto;max-width:132px;border:0;" />
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 8px 0;color:#00D4FF;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;">${eyebrow}</p>
              <h1 style="margin:0 0 18px 0;color:#F5F7FC;font-size:22px;line-height:1.3;font-weight:700;">${heading}</h1>
              ${paragraphsHtml}
              ${detailsBlock}
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:22px;">
                <tr>
                  <td style="border-radius:6px;background-color:#397BFF;">
                    <a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:12px 22px;color:#FFFFFF;font-size:14px;font-weight:600;text-decoration:none;border-radius:6px;">${ctaLabel}</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;border-top:1px solid #1e2c42;background-color:#0b121f;color:#8394ac;font-size:12px;line-height:1.6;">
              <p style="margin:0 0 4px 0;">Imperiial Software Solutions &bull; Imperiial.tech &bull; Imperiial Startup Hub</p>
              <p style="margin:0;">Need assistance? Reply to this email or write to <a href="mailto:${supportEmail}" style="color:#00D4FF;text-decoration:none;">${supportEmail}</a>.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const plainBody = template.bodyParagraphs.map((p) => interpolatePlain(p, safeVars)).join("\n\n");
  const plainDetails = template.detailLabels
    .map((item) => (safeVars[item.variable] ? `${item.label}: ${safeVars[item.variable]}` : ""))
    .filter(Boolean)
    .join("\n");

  const text = [
    interpolatePlain(template.heading, safeVars),
    "",
    plainBody,
    plainDetails ? `\n${plainDetails}` : "",
    `\n${interpolatePlain(template.ctaLabel, safeVars)}: ${actionUrl}`,
    `\nSupport: ${safeVars.supportEmail}`,
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
}
