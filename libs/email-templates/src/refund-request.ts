import { escapeHtml } from "./escape-html";
import { callout, detailsTable, emailButton, emailLayout, greeting, paragraph, signoff, subjectLine } from "./layout";
import { EmailContent } from "./types";

export interface RefundRequestEmailData {
  fullName: string;
  /** "HT-1A2B3C4D". */
  code: string;
  eventTitle?: string;
  ticketLabel: string;
  /** Already formatted, e.g. "20:00, 10/01/2027". */
  performance: string;
  /** Already formatted, e.g. "1.500.000 ₫". */
  amount: string;
  bankName: string;
  accountLast4: string;
  /** Absolute link to the order with this ticket. */
  ticketsUrl: string;
}

function details({ code, eventTitle, ticketLabel, performance, amount, bankName, accountLast4 }: RefundRequestEmailData): string {
  const ticket = eventTitle ? `${escapeHtml(eventTitle)} · ${escapeHtml(ticketLabel)}` : escapeHtml(ticketLabel);
  return detailsTable([
    ["Mã yêu cầu", escapeHtml(code)],
    ["Vé", ticket],
    ["Suất diễn", escapeHtml(performance)],
    ["Nhận về", `${escapeHtml(bankName)} ••• ${escapeHtml(accountLast4)}`],
    ["Số tiền hoàn", `<strong>${escapeHtml(amount)}</strong>`],
  ]);
}

/** Sent when an admin approves a ticket's refund request — the money has been transferred and the ticket is canceled. */
export function refundRequestApprovedEmail(data: RefundRequestEmailData): EmailContent {
  return {
    subject: subjectLine(`Đã hoàn tiền yêu cầu hủy vé ${data.code}`),
    html: emailLayout({
      title: "Yêu cầu hủy vé đã được duyệt",
      preheader: `${data.amount} đã được chuyển vào tài khoản ${data.bankName} của bạn.`,
      body: [
        greeting(data.fullName),
        paragraph("Yêu cầu hủy vé của bạn đã được duyệt và tiền đã được chuyển khoản. Vé đã bị hủy và không còn dùng để vào cửa."),
        details(data),
        callout("info", "Tùy ngân hàng, tiền có thể mất một chút thời gian để hiện trong tài khoản."),
        emailButton(data.ticketsUrl, "Xem vé của tôi"),
        signoff(),
      ].join("\n"),
    }),
  };
}

/** Sent when an admin rejects a ticket's refund request — the ticket is untouched and still valid. */
export function refundRequestRejectedEmail(data: RefundRequestEmailData & { reason: string; deadline?: string }): EmailContent {
  const again = data.deadline
    ? `Bạn có thể gửi lại yêu cầu trước <strong>${escapeHtml(data.deadline)}</strong> (3 ngày trước suất diễn).`
    : "Bạn có thể gửi lại yêu cầu trước hạn hủy vé (3 ngày trước suất diễn).";
  return {
    subject: subjectLine(`Yêu cầu hủy vé ${data.code} bị từ chối`),
    html: emailLayout({
      title: "Yêu cầu hủy vé bị từ chối",
      preheader: "Vé của bạn vẫn dùng bình thường.",
      body: [
        greeting(data.fullName),
        paragraph("Yêu cầu hủy vé của bạn chưa được chấp nhận. Vé vẫn còn hiệu lực và dùng bình thường."),
        callout("danger", `<strong>Lý do:</strong><br/>${escapeHtml(data.reason)}`),
        details(data),
        paragraph(again),
        emailButton(data.ticketsUrl, "Xem vé của tôi"),
        signoff(),
      ].join("\n"),
    }),
  };
}
