import { escapeHtml } from "./escape-html";
import { callout, emailButton, emailLayout, fallbackLink, greeting, paragraph, signoff, subjectLine } from "./layout";
import { EmailContent } from "./types";

export interface EmailChangeEmailData {
  fullName: string;
  /** The account's current email (where this is sent). */
  email: string;
  /** Opens the page where the new email is entered. */
  changeUrl: string;
  /** How long the link stays valid, already human-readable ("30 phút"). */
  validFor: string;
}

/** "Đổi email" — sent to the CURRENT address on EmailChangeRequested (user-service). */
export function emailChangeEmail({ fullName, email, changeUrl, validFor }: EmailChangeEmailData): EmailContent {
  return {
    subject: subjectLine("Yêu cầu đổi email tài khoản"),
    html: emailLayout({
      title: "Đổi email tài khoản",
      preheader: `Liên kết đổi email của ${email} có hiệu lực trong ${validFor}.`,
      body: [
        greeting(fullName),
        paragraph(`Chúng tôi nhận được yêu cầu đổi email đăng nhập của tài khoản EventPass đang dùng <strong>${escapeHtml(email)}</strong>. Bấm vào nút bên dưới để nhập email mới:`),
        emailButton(changeUrl, "Đổi email"),
        callout("warning", `Liên kết chỉ dùng được <strong>một lần</strong> và hết hạn sau <strong>${escapeHtml(validFor)}</strong>. Sau khi đổi, bạn sẽ được đăng xuất khỏi các thiết bị và cần đăng nhập lại bằng email mới.`),
        fallbackLink(changeUrl),
        paragraph("<strong>Không phải bạn yêu cầu?</strong> Hãy bỏ qua email này — email của tài khoản sẽ không thay đổi. Nếu bạn nhận được email này ngoài ý muốn, chúng tôi khuyến nghị bạn đổi mật khẩu."),
        signoff(),
      ].join("\n"),
    }),
  };
}
