import { escapeHtml } from "./escape-html";
import { callout, detailsTable, emailButton, emailLayout, greeting, paragraph, signoff, subjectLine } from "./layout";
import { EmailContent } from "./types";

export interface EventCanceledEmailData {
  fullName: string;
  eventTitle: string;
  reason: string;
  /** Absolute link to the customer's orders. */
  ordersUrl?: string;
}

/** Sent to every ticket holder when an admin cancels an event. */
export function eventCanceledEmail({ fullName, eventTitle, reason, ordersUrl }: EventCanceledEmailData): EmailContent {
  return {
    subject: subjectLine(`Thông báo hủy sự kiện: ${eventTitle}`),
    html: emailLayout({
      title: "Sự kiện bạn đã đặt vé đã bị hủy",
      preheader: `${eventTitle} đã bị hủy.`,
      body: [
        greeting(fullName),
        paragraph(`Chúng tôi rất tiếc phải thông báo rằng sự kiện <strong>${escapeHtml(eventTitle)}</strong> mà bạn đã mua vé <strong>đã bị hủy</strong>.`),
        callout("danger", `<strong>Lý do:</strong> ${escapeHtml(reason)}`),
        paragraph("Vé của bạn cho sự kiện này đã được vô hiệu hóa. Thành thật xin lỗi vì sự bất tiện này."),
        ordersUrl ? emailButton(ordersUrl, "Xem giao dịch") : "",
        signoff(),
      ].join("\n"),
    }),
  };
}

export interface EventPostponedEmailData {
  fullName: string;
  eventTitle: string;
  /** Already formatted for display (vi-VN). */
  newWhen: string;
  /** Absolute link to the customer's orders. */
  ordersUrl?: string;
}

/** Tickets stay valid for the new date. */
export function eventPostponedEmail({ fullName, eventTitle, newWhen, ordersUrl }: EventPostponedEmailData): EmailContent {
  return {
    subject: subjectLine(`Thông báo đổi lịch sự kiện: ${eventTitle}`),
    html: emailLayout({
      title: "Sự kiện bạn đã đặt vé được đổi lịch",
      preheader: `${eventTitle} được dời sang ${newWhen}.`,
      body: [
        greeting(fullName),
        paragraph(`Ban tổ chức thông báo sự kiện <strong>${escapeHtml(eventTitle)}</strong> đã được dời sang thời gian mới:`),
        detailsTable([
          ["Sự kiện", escapeHtml(eventTitle)],
          ["Thời gian mới", escapeHtml(newWhen)],
        ]),
        callout("success", "Vé hiện tại của bạn <strong>vẫn có hiệu lực</strong> cho ngày mới. Nếu bạn vẫn tham dự, bạn không cần làm gì thêm."),
        ordersUrl ? emailButton(ordersUrl, "Xem giao dịch") : "",
        paragraph("Xin lỗi vì sự thay đổi này và cảm ơn bạn đã thông cảm."),
        signoff(),
      ].join("\n"),
    }),
  };
}
