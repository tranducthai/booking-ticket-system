import { escapeHtml } from "./escape-html";
import { callout, emailButton, emailLayout, fallbackLink, greeting, paragraph, signoff, subjectLine } from "./layout";
import { EmailContent } from "./types";

export interface AccountDeletionRequestedEmailData {
  fullName: string;
  /** When the data is erased, already formatted for display ("12/01/2027"). */
  deletionDate: string;
  loginUrl: string;
}

/** "Xóa tài khoản" — sent on AccountDeletionRequested (user-service). */
export function accountDeletionRequestedEmail({ fullName, deletionDate, loginUrl }: AccountDeletionRequestedEmailData): EmailContent {
  const date = escapeHtml(deletionDate);
  return {
    subject: subjectLine("Tài khoản của bạn sẽ bị xóa"),
    html: emailLayout({
      title: "Yêu cầu xóa tài khoản",
      preheader: `Tài khoản EventPass của bạn sẽ bị xóa vào ${deletionDate}.`,
      body: [
        greeting(fullName),
        paragraph("Chúng tôi đã nhận được yêu cầu xóa tài khoản EventPass của bạn. Bạn đã được đăng xuất khỏi mọi thiết bị."),
        callout(
          "warning",
          `Nếu bạn không làm gì, toàn bộ thông tin cá nhân của tài khoản (họ tên, email, số điện thoại, CCCD, ngày sinh, ảnh đại diện) sẽ bị <strong>xóa vĩnh viễn vào ${date}</strong>. Vé đã mua sẽ không còn dùng được.`,
        ),
        paragraph("<strong>Đổi ý?</strong> Trước ngày đó, hãy đăng nhập lại và chọn <strong>Khôi phục tài khoản</strong> — chúng tôi sẽ gửi email xác nhận để khôi phục."),
        emailButton(loginUrl, "Đăng nhập để khôi phục"),
        paragraph("<strong>Không phải bạn yêu cầu?</strong> Hãy khôi phục tài khoản ngay và đổi mật khẩu."),
        signoff(),
      ].join("\n"),
    }),
  };
}

export interface AccountRestoreEmailData {
  fullName: string;
  restoreUrl: string;
  /** How long the link stays valid, already human-readable ("24 giờ"). */
  validFor: string;
  /** Already formatted for display. */
  deletionDate: string;
}

/** "Khôi phục tài khoản" — sent on AccountRestoreRequested (user-service). */
export function accountRestoreEmail({ fullName, restoreUrl, validFor, deletionDate }: AccountRestoreEmailData): EmailContent {
  return {
    subject: subjectLine("Xác nhận khôi phục tài khoản"),
    html: emailLayout({
      title: "Khôi phục tài khoản",
      preheader: `Bấm để hủy yêu cầu xóa tài khoản — liên kết có hiệu lực trong ${validFor}.`,
      body: [
        greeting(fullName),
        paragraph(`Tài khoản EventPass của bạn đang chờ xóa vào <strong>${escapeHtml(deletionDate)}</strong>. Bấm vào nút bên dưới để hủy yêu cầu xóa và dùng lại tài khoản:`),
        emailButton(restoreUrl, "Khôi phục tài khoản"),
        callout("info", `Liên kết chỉ dùng được <strong>một lần</strong> và hết hạn sau <strong>${escapeHtml(validFor)}</strong>. Sau khi khôi phục, hãy đăng nhập như bình thường.`),
        fallbackLink(restoreUrl),
        paragraph("<strong>Không phải bạn yêu cầu?</strong> Hãy bỏ qua email này — tài khoản vẫn sẽ bị xóa đúng hạn."),
        signoff(),
      ].join("\n"),
    }),
  };
}
