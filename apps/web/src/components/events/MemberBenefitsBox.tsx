import { Link } from "react-router-dom";
import type { EventMemberBenefits } from "../../api/types";
import { formatDateTime, formatVnd } from "../../lib/format";
import { tr } from "../../i18n";

/**
 * Event page: which artists' membership cards count here and what they give.
 * The viewer's own card (if any) is called out, with the presale window when
 * sales haven't opened yet.
 */
export function MemberBenefitsBox({ benefits, salesStart }: { benefits: EventMemberBenefits; salesStart: Date | null }) {
  if (!benefits.memberBenefits || (benefits.offers.length === 0 && !benefits.member)) return null;
  const { member } = benefits;
  const presaleOpens = member && salesStart && member.presaleHours > 0 ? new Date(salesStart.getTime() - member.presaleHours * 3_600_000) : null;

  return (
    <div className="mt-5 rounded-xl border border-brand-100 bg-brand-50/60 px-4 py-3 text-sm">
      <p className="font-bold text-brand-700">{tr("Ưu đãi thẻ thành viên")}</p>
      {member ? (
        <p className="mt-1 text-ink-700">
          {tr("Bạn có thẻ thành viên")}{" "}<strong>{member.artistName}</strong> ({member.cardNumber})
          {member.discountPercent > 0 && <>{" "}{tr("— được giảm")}{" "}<strong>{member.discountPercent}%</strong>{" "}{tr("giá vé")}</>}
          {presaleOpens && salesStart!.getTime() > Date.now() && (
            <>
              {" "}
              {tr("và mua sớm từ")}{" "}<strong>{formatDateTime(presaleOpens.toISOString())}</strong>
            </>
          )}
          .
        </p>
      ) : (
        <ul className="mt-1 space-y-1 text-ink-700">
          {benefits.offers.map((o) => (
            <li key={o.planId}>
              {tr("Thành viên")}{" "}<strong>{o.artistName}</strong>:
              {o.discountPercent > 0 && tr(" giảm {{discountPercent}}%", { discountPercent: o.discountPercent })}
              {o.discountPercent > 0 && o.presaleHours > 0 && ","}
              {o.presaleHours > 0 && tr(" mua sớm {{presaleHours}} giờ", { presaleHours: o.presaleHours })}.{" "}
              <Link to={`/artists/${o.artistId}`} className="font-semibold text-brand-600 hover:underline">
                {o.price === 0 ? tr("Đăng ký miễn phí") : tr("Mua thẻ {{v0}}", { v0: formatVnd(o.price) })}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
