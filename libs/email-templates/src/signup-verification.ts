import { escapeHtml } from "./escape-html";
import { callout, emailButton, emailLayout, fallbackLink, paragraph, signoff, subjectLine } from "./layout";
import { EmailContent } from "./types";

export interface SignupVerificationEmailData {
  verifyUrl: string;
  /** From the sign-up form; the greeting falls back to "Xin chào," without it. */
  fullName?: string;
  /** "Người mua vé" / "Ban tổ chức" account being signed up for. */
  organizer: boolean;
  /** How long the link stays valid, already human-readable ("24 giờ"). */
  validFor: string;
}

/** "Xác nhận email đăng ký" — sent on SignupRequested (user-service); the account is created when the link is used. */
export function signupVerificationEmail({ verifyUrl, fullName, organizer, validFor }: SignupVerificationEmailData): EmailContent {
  const kind = organizer ? "tài khoản ban tổ chức" : "tài khoản";
  return {
    subject: subjectLine("Xác nhận email để kích hoạt tài khoản"),
    html: emailLayout({
      title: "Xác nhận email của bạn",
      preheader: `Bấm vào liên kết để kích hoạt ${kind} EventPass.`,
      body: [
        paragraph(fullName ? `Xin chào ${escapeHtml(fullName)},` : "Xin chào,"),
        paragraph(`Bạn vừa đăng ký <strong>${kind}</strong> trên EventPass bằng địa chỉ email này.`),
        paragraph("Bấm vào nút bên dưới để xác nhận email. Tài khoản được kích hoạt ngay, sau đó bạn đăng nhập bằng email và mật khẩu đã đặt."),
        emailButton(verifyUrl, "Xác nhận email"),
        callout("warning", `Liên kết chỉ dùng được <strong>một lần</strong> và sẽ hết hạn sau <strong>${escapeHtml(validFor)}</strong>.`),
        fallbackLink(verifyUrl),
        paragraph("Nếu bạn không đăng ký, hãy bỏ qua email này. Sẽ không có tài khoản nào được tạo."),
        signoff(),
      ].join("\n"),
    }),
  };
}
