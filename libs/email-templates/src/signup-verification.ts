import { escapeHtml } from "./escape-html";
import { callout, emailButton, emailLayout, fallbackLink, paragraph, signoff, subjectLine } from "./layout";
import { EmailContent } from "./types";

export interface SignupVerificationEmailData {
  verifyUrl: string;
  /** "Người mua vé" / "Ban tổ chức" account being signed up for. */
  organizer: boolean;
  /** How long the link stays valid, already human-readable ("24 giờ"). */
  validFor: string;
}

/** "Xác minh email đăng ký" — sent on SignupRequested (user-service); the account is created when the link is used. */
export function signupVerificationEmail({ verifyUrl, organizer, validFor }: SignupVerificationEmailData): EmailContent {
  const kind = organizer ? "tài khoản ban tổ chức" : "tài khoản";
  return {
    subject: subjectLine("Xác minh email để tạo tài khoản"),
    html: emailLayout({
      title: "Xác minh email của bạn",
      preheader: `Bấm vào liên kết để hoàn tất ${kind} EventPass.`,
      body: [
        paragraph("Xin chào,"),
        paragraph(`Ai đó (hy vọng là bạn) vừa dùng địa chỉ email này để đăng ký <strong>${kind}</strong> trên EventPass.`),
        paragraph("Bấm vào nút bên dưới để xác minh email và thiết lập thông tin tài khoản của bạn."),
        emailButton(verifyUrl, "Xác minh & thiết lập tài khoản"),
        callout("warning", `Liên kết chỉ dùng được <strong>một lần</strong> và sẽ hết hạn sau <strong>${escapeHtml(validFor)}</strong>.`),
        fallbackLink(verifyUrl),
        paragraph("Nếu bạn không đăng ký, hãy bỏ qua email này — sẽ không có tài khoản nào được tạo."),
        signoff(),
      ].join("\n"),
    }),
  };
}
