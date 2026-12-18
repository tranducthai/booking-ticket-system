import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { SUPPORT_EMAIL, SUPPORT_PHONE } from "./SupportPages";
import { Trans } from "react-i18next";
import { tr } from "../i18n";

// Bản nháp cho đồ án — cần người có chuyên môn pháp lý rà soát trước khi dùng thật.
const CANCEL_POLICY_UPDATED = "18/12/2026";
/** Terms and privacy policy, rewritten after Ticketbox's 2023 customer terms and privacy policy, fitted to this system. */
const TERMS_PRIVACY_UPDATED = "14/12/2026";

const link = "font-semibold text-brand-600 hover:underline";

function LegalPage({ title, intro, updated, children }: { title: string; intro: string; updated: string; children: ReactNode }) {
  return (
    <div className="container-page max-w-3xl py-12">
      <h1 className="text-3xl">{title}</h1>
      <p className="mt-2 text-sm text-ink-500">{tr("Cập nhật lần cuối:")}{" "}{updated}</p>
      <p className="mt-4 text-ink-600">{intro}</p>
      <div className="mt-8 space-y-4">{children}</div>
    </div>
  );
}

function Clause({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card p-6">
      <h2 className="text-lg">{title}</h2>
      <div className="mt-2 space-y-2 text-sm leading-relaxed text-ink-600">{children}</div>
    </section>
  );
}

/** A lettered or numbered sub-heading inside a clause ("3.1 Đăng ký tài khoản"). */
function Sub({ children }: { children: ReactNode }) {
  return <p className="pt-1 font-semibold text-ink-800">{children}</p>;
}

function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((it, i) => (
        <li key={i}>{it}</li>
      ))}
    </ul>
  );
}

const ContactLine = () => (
  <p>
    Email:{" "}
    <a href={`mailto:${SUPPORT_EMAIL}`} className={link}>
      {SUPPORT_EMAIL}
    </a>{" "}
    · Hotline: {SUPPORT_PHONE} ·{" "}
    <Link to="/contact" className={link}>
      {tr("Trang Liên hệ")}
    </Link>
  </p>
);

export function CancelPolicyPage() {
  return (
    <LegalPage
      title={tr("Chính sách hủy vé")}
      updated={CANCEL_POLICY_UPDATED}
      intro={tr("Bạn có thể yêu cầu hủy vé chưa sử dụng và được hoàn đủ tiền vé, hoặc tự hủy thẻ thành viên ngay trên EventPass. Trang này giải thích khi nào được hủy, cách hoàn tiền và điều gì xảy ra sau khi hủy.")}
    >
      <Clause title={tr("1. Vé nào được hủy")}>
        <List
          items={[
            tr("Vé đang có hiệu lực, chưa check-in, và còn ít nhất 3 ngày trước giờ bắt đầu suất diễn của vé. Với sự kiện nhiều suất, hạn hủy tính theo suất ghi trên vé."),
            tr("Chỉ chủ sở hữu vé mới hủy được vé của mình. Mỗi vé trong một đơn được hủy riêng lẻ; các vé còn lại trong đơn vẫn giữ nguyên hiệu lực."),
            tr("Sau hạn hủy, nút Hủy vé chuyển thành Đã quá hạn hủy vé và vé không hủy được nữa."),
          ]}
        />
      </Clause>

      <Clause title={tr("2. Yêu cầu hủy vé và hoàn tiền")}>
        <List
          items={[
            <Trans
              key="full"
              i18nKey="Vé đã thanh toán được <b>hoàn đủ số tiền bạn đã trả cho vé đó</b>, không trừ phí. Nếu đơn có mã giảm giá, số tiền hoàn là phần giá đã giảm của vé."
              components={{ b: <strong className="text-ink-800" /> }}
            />,
            tr("Bạn gửi yêu cầu hủy vé tại mục Vé của tôi, kèm lý do và tài khoản ngân hàng nhận tiền."),
            tr("Chúng tôi xem xét yêu cầu trong vài ngày. Khi duyệt, tiền được chuyển khoản vào tài khoản bạn đã cung cấp và bạn nhận email xác nhận. Khi từ chối, bạn nhận email kèm lý do."),
            tr("Trong lúc chờ duyệt, vé vẫn dùng bình thường. Bạn có thể rút yêu cầu để giữ vé bất cứ lúc nào trước khi được duyệt."),
            tr("Vé miễn phí được hủy ngay, không cần gửi yêu cầu."),
          ]}
        />
      </Clause>

      <Clause title={tr("3. Sau khi hủy")}>
        <List
          items={[
            tr("Vé bị vô hiệu khi yêu cầu được duyệt (vé miễn phí: ngay khi hủy): mã QR không còn dùng được để vào cửa, kể cả bản đã chụp màn hình hay in ra."),
            tr("Ghế hoặc suất vé được trả lại để người khác có thể mua."),
            tr("Vé đã hủy không còn tính vào giới hạn số vé mỗi tài khoản, nên bạn có thể mua vé khác nếu sự kiện còn bán."),
            tr("Việc hủy không thể hoàn tác. Vé đã hủy được chuyển sang tab Đã hủy trong mục Vé của tôi."),
          ]}
        />
      </Clause>

      <Clause title={tr("4. Sự kiện bị hủy hoặc dời lịch")}>
        <p>
          {tr("Nếu ban tổ chức hủy sự kiện, mọi vé của sự kiện bị vô hiệu và bạn sẽ được thông báo qua email và thông báo trong ứng dụng. Nếu sự kiện dời lịch, vé vẫn có hiệu lực cho ngày mới. Xem thêm mục 7 của")}{" "}
          <Link to="/terms" className={link}>
            {tr("Điều khoản người dùng")}
          </Link>
          .
        </p>
      </Clause>

      <Clause title={tr("5. Hủy thẻ thành viên")}>
        <List
          items={[
            <>
              {tr("Bạn có thể hủy thẻ thành viên còn hạn (kể cả thẻ gia hạn chưa bắt đầu) tại mục")}{" "}
              <Link to="/memberships" className={link}>
                {tr("Thẻ thành viên")}
              </Link>
              .
            </>,
            tr("Hủy thẻ không được hoàn tiền, kể cả phần thời hạn chưa dùng."),
            tr("Quyền lợi của thẻ (giảm giá vé, mua sớm) chấm dứt ngay sau khi hủy. Vé đã mua trước đó bằng quyền lợi thẻ vẫn giữ nguyên hiệu lực."),
            tr("Việc hủy không thể hoàn tác, nhưng bạn có thể đăng ký thẻ mới của nghệ sĩ đó bất cứ lúc nào khi gói còn mở đăng ký."),
          ]}
        />
      </Clause>

      <Clause title={tr("6. Cần hỗ trợ?")}>
        <ContactLine />
      </Clause>
    </LegalPage>
  );
}

export function PrivacyPage() {
  return (
    <LegalPage
      title={tr("Chính sách bảo mật")}
      updated={TERMS_PRIVACY_UPDATED}
      intro={tr("Chính sách này cho biết EventPass thu thập những dữ liệu cá nhân nào, dùng vào việc gì, lưu trong bao lâu, ai được tiếp cận và bạn có thể tự quản lý dữ liệu của mình ra sao.")}
    >
      <Clause title={tr("1. Sự chấp thuận")}>
        <p>
          {tr("Khi tạo tài khoản, cung cấp thông tin hoặc sử dụng EventPass, bạn đồng ý để dữ liệu cá nhân của mình được thu thập và sử dụng như mô tả trong chính sách này và")}{" "}
          <Link to="/terms" className={link}>
            {tr("Điều khoản người dùng")}
          </Link>
          .
        </p>
        <p>{tr("Nếu không đồng ý, bạn hãy ngừng cung cấp dữ liệu cho chúng tôi và có thể xóa tài khoản hoặc thực hiện các quyền khác nêu ở mục 8.")}</p>
        <p>{tr("Chính sách áp dụng cho mọi người dùng: khách mua vé, ban tổ chức sự kiện, nhân viên soát vé và quản trị viên.")}</p>
      </Clause>

      <Clause title={tr("2. Mục đích thu thập và sử dụng")}>
        <p>{tr("Chúng tôi chỉ thu thập dữ liệu cần cho các mục đích sau:")}</p>
        <List
          items={[
            <>
              <strong>{tr("Đơn hàng và vé:")}</strong>{" "}{tr("giữ chỗ, ghi nhận thanh toán, phát hành vé điện tử, soát vé tại cổng và xử lý hủy vé.")}
            </>,
            <>
              <strong>{tr("Tài khoản:")}</strong>{" "}{tr("tạo và duy trì tài khoản, xác thực đăng nhập, quản lý thẻ thành viên nghệ sĩ và các ưu đãi đi kèm.")}
            </>,
            <>
              <strong>{tr("Hỗ trợ khách hàng:")}</strong>{" "}{tr("trả lời câu hỏi, yêu cầu và khiếu nại của bạn.")}
            </>,
            <>
              <strong>{tr("Thông báo:")}</strong>{" "}{tr("gửi thông báo trong ứng dụng và email về giao dịch, vé, thay đổi hoặc hủy sự kiện.")}
            </>,
            <>
              <strong>{tr("Cá nhân hóa:")}</strong>{" "}{tr("gợi ý sự kiện tương tự dựa trên sự kiện bạn đang xem và những sự kiện được người dùng lưu yêu thích. Chúng tôi không hiển thị quảng cáo của bên thứ ba.")}
            </>,
            <>
              <strong>{tr("An ninh:")}</strong>{" "}{tr("bảo vệ tài khoản, phát hiện và ngăn chặn gian lận, mạo danh, lạm dụng hệ thống.")}
            </>,
            <>
              <strong>{tr("Theo yêu cầu pháp luật:")}</strong>{" "}{tr("lưu trữ và cung cấp dữ liệu khi cơ quan nhà nước có thẩm quyền yêu cầu hợp pháp.")}
            </>,
          ]}
        />
        <p>{tr("Chúng tôi không bán dữ liệu cá nhân và không dùng dữ liệu của bạn ngoài các mục đích trên khi chưa có sự đồng ý của bạn.")}</p>
      </Clause>

      <Clause title={tr("3. Dữ liệu chúng tôi thu thập")}>
        <Sub>{tr("a) Dữ liệu bạn cung cấp")}</Sub>
        <List
          items={[
            tr("Khi đăng ký: họ tên, email, mật khẩu, số điện thoại; với tài khoản người mua vé còn có số căn cước công dân (CCCD) và ngày sinh."),
            tr("Trong hồ sơ: ảnh đại diện, giới tính và các thông tin bạn cập nhật sau."),
            tr("Với ban tổ chức: tên, logo, mô tả tổ chức, số điện thoại liên hệ và thông tin sự kiện bạn đăng tải."),
            tr("Nội dung bạn gửi cho chúng tôi: tin nhắn hỗ trợ và tệp đính kèm."),
          ]}
        />
        <Sub>{tr("b) Dữ liệu phát sinh khi bạn sử dụng dịch vụ")}</Sub>
        <List
          items={[
            tr("Giao dịch, vé đã mua, vé đã hủy, sự kiện yêu thích, thẻ thành viên, vị trí trong phòng chờ và lịch sử soát vé."),
            tr("Thông tin thanh toán: với chuyển khoản, số tiền, nội dung chuyển khoản và mã giao dịch ngân hàng; với PayPal, mã giao dịch và trạng thái thanh toán. Chúng tôi không nhận và không lưu số thẻ, mật khẩu hay mã OTP của bạn."),
            tr("Dữ liệu kỹ thuật: phiên đăng nhập và nhật ký hoạt động hệ thống, phục vụ bảo mật, chống gian lận và khắc phục sự cố."),
            tr("Bộ nhớ trình duyệt: trang web lưu mã phiên đăng nhập, thông tin tài khoản cơ bản và ngôn ngữ bạn chọn trong bộ nhớ cục bộ của trình duyệt. Chúng tôi không dùng cookie quảng cáo hay công cụ theo dõi của bên thứ ba."),
          ]}
        />
        <Sub>{tr("c) Dữ liệu từ nguồn hợp pháp khác")}</Sub>
        <p>{tr("Nếu bạn đăng nhập bằng Google, chúng tôi nhận email, họ tên và ảnh đại diện mà Google cho phép chia sẻ. Chúng tôi không nhận mật khẩu Google của bạn.")}</p>
      </Clause>

      <Clause title={tr("4. Số căn cước công dân (CCCD)")}>
        <p>
          {tr("CCCD là dữ liệu cá nhân nhạy cảm. Số CCCD của người mua được in vào mã QR của vé để nhân viên soát vé đối chiếu danh tính tại cổng và hạn chế việc mua đi bán lại vé trái phép.")}
        </p>
        <List
          items={[
            tr("Hãy giữ kín mã QR vé: ai có mã QR đều có thể đọc được dữ liệu trong đó."),
            tr("Chúng tôi không dùng CCCD cho mục đích quảng cáo và không chia sẻ ngoài các trường hợp ở mục 6."),
          ]}
        />
      </Clause>

      <Clause title={tr("5. Thời gian lưu trữ")}>
        <List
          items={[
            tr("Dữ liệu được lưu trong thời gian tài khoản còn hoạt động, cho đến khi bạn xóa tài khoản."),
            tr("Khi bạn xóa tài khoản, dữ liệu được giữ thêm 30 ngày để bạn có thể khôi phục. Hết thời hạn này, họ tên, email, số điện thoại, CCCD, ngày sinh và ảnh đại diện bị xóa vĩnh viễn, và mã QR của các vé bạn đã mua được tạo lại không còn chứa CCCD."),
            tr("Lịch sử giao dịch và vé được giữ ở dạng ẩn danh, không còn gắn với thông tin nhận dạng của bạn, để phục vụ đối soát và báo cáo của ban tổ chức."),
            tr("Bản sao lưu cơ sở dữ liệu được tạo hằng ngày và được thay thế theo chu kỳ; bản sao lưu ngoài máy chủ (nếu có) được mã hóa và giữ tối đa 30 ngày."),
            tr("Chứng từ và dữ liệu cần cho việc giải quyết khiếu nại được lưu trong thời hạn pháp luật yêu cầu."),
          ]}
        />
      </Clause>

      <Clause title={tr("6. Những ai được tiếp cận dữ liệu")}>
        <p>{tr("Chúng tôi không cung cấp dữ liệu cá nhân của bạn cho bên thứ ba, trừ các trường hợp cần thiết sau:")}</p>
        <List
          items={[
            <>
              <strong>{tr("Ban tổ chức sự kiện bạn mua vé:")}</strong>{" "}{tr("danh sách người mua gồm mã giao dịch, họ tên, email, số điện thoại, loại vé, số lượng và trạng thái vé, để tổ chức sự kiện và hỗ trợ người tham dự.")}
            </>,
            <>
              <strong>{tr("Nhân viên soát vé:")}</strong>{" "}{tr("khi quét mã QR tại cổng thấy thông tin của chủ vé (họ tên, ảnh đại diện, email, số điện thoại, ngày sinh, số CCCD) và lịch sử check-in.")}
            </>,
            <>
              <strong>{tr("Nhà cung cấp dịch vụ:")}</strong>{" "}{tr("đơn vị đối soát chuyển khoản ngân hàng, PayPal, dịch vụ lưu trữ tệp và đăng nhập Google, dịch vụ gửi email và hạ tầng máy chủ. Họ chỉ được xử lý dữ liệu theo yêu cầu của chúng tôi, trong phạm vi cần thiết và phải tuân thủ quy định về bảo vệ dữ liệu cá nhân.")}
            </>,
            <>
              <strong>{tr("Cơ quan nhà nước có thẩm quyền:")}</strong>{" "}{tr("khi pháp luật yêu cầu và việc cung cấp là cần thiết để tuân thủ thủ tục pháp lý, ví dụ theo yêu cầu của cơ quan điều tra, viện kiểm sát hoặc tòa án.")}
            </>,
            <>
              <strong>{tr("Chuyển giao hoạt động:")}</strong>{" "}{tr("nếu EventPass sáp nhập, hợp nhất hoặc chuyển giao toàn bộ hay một phần hoạt động, bên tiếp nhận được tiếp cận dữ liệu và phải tiếp tục tuân thủ chính sách này.")}
            </>,
          ]}
        />
      </Clause>

      <Clause title={tr("7. Đơn vị thu thập và quản lý dữ liệu")}>
        <p>{tr("Ban quản trị EventPass thu thập và quản lý dữ liệu cá nhân của bạn. Liên hệ:")}</p>
        <ContactLine />
      </Clause>

      <Clause title={tr("8. Cách bạn xem, chỉnh sửa và xóa dữ liệu")}>
        <List
          items={[
            <>
              {tr("Xem và chỉnh sửa họ tên, số điện thoại, CCCD, ngày sinh, giới tính và ảnh đại diện tại trang")}{" "}
              <Link to="/profile" className={link}>
                {tr("Hồ sơ")}
              </Link>
              {tr("; đổi email bằng liên kết xác nhận gửi tới email hiện tại.")}
            </>,
            <>
              {tr("Quên mật khẩu: dùng")}{" "}
              <Link to="/forgot-password" className={link}>
                {tr("Quên mật khẩu")}
              </Link>{" "}
              {tr("để nhận liên kết đặt lại qua email.")}
            </>,
            tr("Xóa tài khoản: tự thực hiện tại trang Hồ sơ. Bạn được đăng xuất khỏi mọi thiết bị ngay, và trong 30 ngày có thể khôi phục tài khoản qua liên kết gửi tới email. Hết 30 ngày, dữ liệu bị xóa như mô tả ở mục 5."),
            tr("Với những yêu cầu không tự làm được (ví dụ tài khoản bị khóa), hãy liên hệ chúng tôi theo mục 7."),
            tr("Nếu cho rằng dữ liệu của mình bị lộ cho bên thứ ba, bạn có thể gửi khiếu nại. Chúng tôi sẽ xác minh, trả lời nguyên nhân và hướng dẫn bạn bảo vệ lại tài khoản."),
          ]}
        />
        <p>{tr("Theo pháp luật Việt Nam về bảo vệ dữ liệu cá nhân (bao gồm Nghị định 13/2023/NĐ-CP và Luật Bảo vệ dữ liệu cá nhân), bạn còn có quyền được biết về việc xử lý dữ liệu, rút lại sự đồng ý, hạn chế hoặc phản đối việc xử lý, và khiếu nại với cơ quan có thẩm quyền. Rút đồng ý hoặc xóa dữ liệu có thể khiến chúng tôi không tiếp tục cung cấp được một số dịch vụ, ví dụ vé đã mua cần dữ liệu để soát vé.")}</p>
      </Clause>

      <Clause title={tr("9. Cam kết bảo mật")}>
        <List
          items={[
            tr("Mật khẩu được băm một chiều; không ai, kể cả quản trị viên, đọc được mật khẩu gốc."),
            tr("Số điện thoại, số CCCD và ngày sinh được mã hóa (AES-256) khi lưu trong cơ sở dữ liệu."),
            tr("Dữ liệu được truyền qua kết nối mã hóa; quyền truy cập được phân theo vai trò (khách, ban tổ chức, quản trị, soát vé)."),
            tr("Mỗi tài khoản chỉ có một phiên đăng nhập hoạt động; đăng xuất, đăng nhập nơi khác hoặc khóa tài khoản sẽ thu hồi phiên ngay."),
            tr("Chúng tôi chỉ thu thập và sử dụng dữ liệu khi có sự đồng ý của bạn, trừ trường hợp pháp luật quy định khác."),
            tr("Nếu máy chủ bị tấn công dẫn đến mất mát dữ liệu cá nhân, chúng tôi sẽ báo cho cơ quan chức năng để điều tra, xử lý và thông báo cho bạn theo quy định pháp luật."),
          ]}
        />
        <p>{tr("Bạn chịu trách nhiệm về tính chính xác của thông tin mình cung cấp. Thông tin sai, đặc biệt là họ tên và CCCD, có thể khiến bạn không được vào cổng sự kiện.")}</p>
      </Clause>

      <Clause title={tr("10. Thông báo và email")}>
        <p>
          {tr("Email về tài khoản, giao dịch, vé, thay đổi hoặc hủy sự kiện là thông báo dịch vụ và được gửi tới email tài khoản của bạn. Hiện chúng tôi không gửi email quảng cáo; nếu sau này có, bạn sẽ có lựa chọn từ chối nhận.")}
        </p>
      </Clause>

      <Clause title={tr("11. Người dùng chưa thành niên")}>
        <p>
          {tr("Người dưới 18 tuổi chỉ nên sử dụng dịch vụ dưới sự giám sát của cha mẹ hoặc người giám hộ hợp pháp. Nếu biết dữ liệu của trẻ em được thu thập mà không có sự đồng ý phù hợp, hãy báo cho chúng tôi để xử lý.")}
        </p>
      </Clause>

      <Clause title={tr("12. Thay đổi và hiệu lực")}>
        <p>{tr("Chúng tôi có thể sửa đổi, bổ sung chính sách này. Phiên bản mới có hiệu lực khi đăng trên trang này kèm ngày cập nhật; với thay đổi quan trọng, chúng tôi sẽ thông báo trong ứng dụng hoặc qua email.")}</p>
        <p>{tr("Chính sách này có hiệu lực từ ngày 14/12/2026.")}</p>
      </Clause>
    </LegalPage>
  );
}

export function TermsPage() {
  return (
    <LegalPage
      title={tr("Điều khoản người dùng")}
      updated={TERMS_PRIVACY_UPDATED}
      intro={tr("Các điều khoản dưới đây là thỏa thuận giữa bạn và EventPass khi bạn sử dụng nền tảng. Vui lòng đọc kỹ trước khi tạo tài khoản hoặc mua vé.")}
    >
      <Clause title={tr("1. Quy định chung")}>
        <p>
          {tr("EventPass là nền tảng trung gian bán vé sự kiện trực tuyến, nơi ban tổ chức đăng tải sự kiện và người dùng mua vé điện tử. Nội dung, chất lượng, thời gian, địa điểm và việc tổ chức sự kiện thuộc trách nhiệm của ban tổ chức; EventPass vận hành nền tảng: nhận giao dịch, ghi nhận thanh toán, phát hành vé và hỗ trợ người dùng.")}
        </p>
        <List
          items={[
            <>
              <strong>{tr("“EventPass”, “chúng tôi”, “nền tảng”:")}</strong>{" "}{tr("website và các dịch vụ bán vé sự kiện trực tuyến.")}
            </>,
            <>
              <strong>{tr("“Người dùng”, “bạn”:")}</strong>{" "}{tr("người truy cập hoặc có tài khoản trên nền tảng.")}
            </>,
            <>
              <strong>{tr("“Ban tổ chức”:")}</strong>{" "}{tr("cá nhân, tổ chức đăng tải và chịu trách nhiệm tổ chức sự kiện.")}
            </>,
            <>
              <strong>{tr("“Vé”:")}</strong>{" "}{tr("vé điện tử có mã QR, cho phép vào một sự kiện cụ thể theo loại vé đã mua.")}
            </>,
          ]}
        />
        <p>{tr("Khi sử dụng EventPass, bạn cam kết sử dụng dịch vụ trung thực, tuân thủ pháp luật và chịu trách nhiệm về tính chính xác của thông tin mình cung cấp. Nếu không đồng ý với các điều khoản này, vui lòng không sử dụng dịch vụ.")}</p>
      </Clause>

      <Clause title={tr("2. Sửa đổi điều khoản")}>
        <p>
          {tr("Chúng tôi có thể sửa đổi, bổ sung điều khoản khi cần. Phiên bản mới có hiệu lực khi được đăng trên trang này kèm ngày cập nhật. Việc bạn tiếp tục truy cập hoặc sử dụng nền tảng sau đó nghĩa là bạn đồng ý với phiên bản mới.")}
        </p>
      </Clause>

      <Clause title={tr("3. Tài khoản")}>
        <Sub>{tr("3.1 Đăng ký tài khoản")}</Sub>
        <List
          items={[
            tr("Bạn cần đủ 18 tuổi, hoặc sử dụng dưới sự giám sát của cha mẹ hay người giám hộ hợp pháp, và có đủ năng lực hành vi dân sự để mua vé."),
            tr("Thông tin đăng ký (họ tên, email, số điện thoại, CCCD, ngày sinh) phải chính xác, là của chính bạn và được cập nhật khi thay đổi. Tài khoản chỉ được kích hoạt sau khi bạn xác nhận email."),
            tr("Bạn tự bảo mật mật khẩu và chịu trách nhiệm về mọi hoạt động từ tài khoản của mình. Hãy báo ngay cho chúng tôi nếu nghi ngờ bị truy cập trái phép. Chúng tôi không chịu trách nhiệm về thiệt hại phát sinh do bạn không tuân thủ quy định này."),
            tr("Mỗi tài khoản chỉ có một phiên đăng nhập hoạt động; đăng nhập ở thiết bị khác sẽ đăng xuất phiên cũ. Mỗi người chỉ nên dùng một tài khoản."),
            tr("Không được dùng nền tảng cho mục đích thương mại hoặc nhân danh bên thứ ba khi chưa được EventPass đồng ý bằng văn bản."),
          ]}
        />
        <Sub>{tr("3.2 Khóa tài khoản khi vi phạm")}</Sub>
        <p>{tr("Tài khoản có thể bị khóa toàn bộ hoặc giới hạn một phần tính năng khi:")}</p>
        <List
          items={[
            tr("Có quyết định hoặc yêu cầu bằng văn bản của cơ quan có thẩm quyền."),
            tr("Có hành vi gian dối, lừa đảo, gian lận thanh toán hoặc dùng thông tin của người khác."),
            tr("Tạo nhiều tài khoản để vượt giới hạn số vé mỗi tài khoản, chiếm chỗ trong phòng chờ hoặc hưởng ưu đãi thành viên nhiều lần."),
            tr("Ngân hàng, đối tác thanh toán hoặc ban tổ chức báo cho chúng tôi về giao dịch gian lận hay tranh chấp liên quan đến tài khoản."),
            tr("Có hành vi bị cấm ở mục 6, hoặc các trường hợp khác theo quy định pháp luật."),
          ]}
        />
        <p>{tr("Tùy mức độ, chúng tôi có thể cảnh báo, giới hạn tính năng, hủy giao dịch hoặc vé liên quan, hoặc khóa tài khoản mà không cần báo trước. Bạn có thể liên hệ để được xem xét lại; tài khoản được mở khóa khi tranh chấp đã được giải quyết, cơ quan có thẩm quyền xác nhận giao dịch hợp pháp, hoặc khi chúng tôi kiểm tra giấy tờ, thông tin bạn cung cấp và quyết định mở khóa.")}</p>
        <Sub>{tr("3.3 Xóa tài khoản")}</Sub>
        <p>
          {tr("Bạn có thể ngừng sử dụng dịch vụ bất cứ lúc nào và tự xóa tài khoản tại trang Hồ sơ. Sau khi yêu cầu, bạn được đăng xuất khỏi mọi thiết bị; trong 30 ngày bạn có thể khôi phục tài khoản qua liên kết gửi tới email. Hết 30 ngày, dữ liệu cá nhân bị xóa vĩnh viễn như mô tả trong")}{" "}
          <Link to="/privacy" className={link}>
            {tr("Chính sách bảo mật")}
          </Link>
          .
        </p>
      </Clause>

      <Clause title={tr("4. Đặt vé và thanh toán")}>
        <Sub>{tr("4.1 Đặt vé và giữ chỗ")}</Sub>
        <List
          items={[
            tr("Vé hoặc ghế bạn chọn được giữ trong 10 phút kể từ lúc tạo giao dịch. Hết thời gian mà chưa thanh toán, giao dịch tự hủy và vé được nhả lại cho người khác."),
            tr("Ban tổ chức có thể giới hạn số vé tối đa trên mỗi tài khoản, thời gian mở bán và ngừng bán, hoặc điều kiện tham gia (độ tuổi tối thiểu, chương trình thành viên…). Các điều kiện này hiển thị ở trang sự kiện và được kiểm tra khi đặt vé."),
          ]}
        />
        <Sub>{tr("4.2 Phòng chờ")}</Sub>
        <List
          items={[
            tr("Sự kiện có nhu cầu cao có thể dùng phòng chờ. Phòng chờ mở trước giờ mở bán 2 giờ; mỗi tài khoản giữ một vị trí, xếp theo thứ tự vào phòng."),
            tr("Khi mở bán, người đến lượt có 10 phút để chọn vé. Rời phòng chờ hoặc mất kết nối quá lâu sẽ mất vị trí; khi vé đã bán hết, phòng chờ đóng lại."),
          ]}
        />
        <Sub>{tr("4.3 Giá và thanh toán")}</Sub>
        <List
          items={[
            tr("Giá hiển thị bằng đồng Việt Nam (VNĐ) tại thời điểm đặt vé và do ban tổ chức quy định."),
            tr("Chuyển khoản ngân hàng: quét mã VietQR hoặc chuyển đúng số tiền và nội dung do hệ thống cung cấp để được ghi nhận tự động."),
            tr("PayPal: thanh toán bằng thẻ quốc tế hoặc ví PayPal, tính bằng USD theo tỷ giá cố định hiển thị khi thanh toán. EventPass không nhận và không lưu thông tin thẻ của bạn."),
            tr("Giao dịch chỉ được coi là thanh toán thành công khi hệ thống ghi nhận được khoản tiền; vé được phát hành ngay sau đó."),
            tr("Khoản chuyển đến sau khi giao dịch đã hết hạn, hoặc sai số tiền, sai nội dung, được xử lý thủ công: hãy liên hệ chúng tôi kèm ảnh chụp giao dịch."),
          ]}
        />
        <Sub>{tr("4.4 Từ chối hoặc hủy đơn hàng")}</Sub>
        <List
          items={[
            tr("Chúng tôi có thể từ chối hoặc hủy đơn hàng khi có lỗi kỹ thuật, lỗi hệ thống hoặc giá hiển thị sai. Nếu đơn đã được thanh toán, chúng tôi sẽ liên hệ để hướng dẫn và hoàn lại khoản đã thanh toán cho đơn bị hủy vì lý do này."),
            tr("Để bảo đảm công bằng cho người mua vé để sử dụng, chúng tôi có thể từ chối đơn hàng có dấu hiệu mua số lượng lớn để bán lại hoặc không nhằm mục đích sử dụng cá nhân."),
          ]}
        />
      </Clause>

      <Clause title={tr("5. Vé điện tử")}>
        <List
          items={[
            <>
              {tr("Sau khi thanh toán thành công, vé xuất hiện trong mục")}{" "}
              <Link to="/my-tickets" className={link}>
                {tr("Vé của tôi")}
              </Link>{" "}
              {tr("và được gửi tới email của bạn, mỗi vé có một mã QR riêng. Sau khi quét tại cổng, vé không dùng lại được.")}
            </>,
            tr("Bạn tự bảo quản mã QR. Chúng tôi không chịu trách nhiệm nếu vé bị sử dụng do bạn để lộ mã."),
            tr("Ban tổ chức và nhân viên soát vé có thể yêu cầu bạn xuất trình vé, thông tin đơn hàng hoặc giấy tờ tùy thân khớp với thông tin trên vé, và có quyền từ chối cho vào nếu vé không hợp lệ, đã được sử dụng hoặc bạn không đáp ứng điều kiện tham gia."),
            tr("Vé gắn với tài khoản đã mua; EventPass không hỗ trợ bán lại hay chuyển nhượng vé giữa người dùng. Chúng tôi có thể hủy vé mà không bồi thường nếu vé bị bán lại, làm giả hoặc sao chép, và có thể hạn chế quyền mua vé của tài khoản vi phạm."),
            tr("Chúng tôi chỉ bảo đảm tính hợp lệ của vé mua trực tiếp trên EventPass và không chịu trách nhiệm với vé mua từ nguồn khác, như cá nhân môi giới hay đại lý không được ủy quyền."),
            tr("Không được dùng vé mua trên EventPass cho mục đích quảng cáo, khuyến mãi, bốc thăm trúng thưởng hay giải thưởng cuộc thi khi chưa được EventPass đồng ý bằng văn bản."),
            <>
              {tr("Bạn có thể yêu cầu hủy vé chưa sử dụng tại mục Vé của tôi, đến 3 ngày trước suất diễn, và được hoàn đủ tiền vé sau khi yêu cầu được duyệt; chi tiết xem")}{" "}
              <Link to="/cancel-policy" className={link}>
                {tr("Chính sách hủy vé")}
              </Link>
              .
            </>,
            tr("Nếu sự kiện bị hủy, vé bị vô hiệu và ban tổ chức cùng EventPass sẽ thông báo cho bạn. Nếu dời lịch, vé vẫn có hiệu lực cho ngày mới."),
          ]}
        />
      </Clause>

      <Clause title={tr("6. Hành vi bị cấm")}>
        <List
          items={[
            tr("Gian lận thanh toán, sử dụng thông tin của người khác khi chưa được phép."),
            tr("Dùng công cụ tự động (bot, script) để mua vé, giữ chỗ trong phòng chờ hoặc làm quá tải hệ thống; đầu cơ, bán vé với giá cao hơn quy định."),
            tr("Làm giả, sao chép vé hoặc mã QR; cố ý vượt qua kiểm tra tại cổng."),
            tr("Tấn công, dò quét lỗ hổng, truy cập trái phép vào hệ thống hoặc dữ liệu của người dùng khác."),
            tr("Đăng tải nội dung vi phạm pháp luật, xúc phạm, sai sự thật hoặc xâm phạm quyền của người khác."),
          ]}
        />
      </Clause>

      <Clause title={tr("7. Ban tổ chức sự kiện")}>
        <p>
          {tr("Ban tổ chức cam kết thông tin sự kiện (nội dung, thời gian, địa điểm, giá) là trung thực, có đầy đủ giấy phép cần thiết, và là chủ sở hữu hoặc có quyền hợp pháp đối với hình ảnh, video, âm thanh, nội dung sự kiện cung cấp cho EventPass. Sự kiện cần được quản trị viên duyệt trước khi hiển thị công khai; EventPass có quyền gỡ hoặc từ chối sự kiện vi phạm điều khoản hoặc pháp luật.")}
        </p>
      </Clause>

      <Clause title={tr("8. Sở hữu trí tuệ")}>
        <p>
          {tr("Giao diện, thương hiệu, mã nguồn và nội dung do EventPass tạo ra thuộc quyền của chúng tôi. Hình ảnh, tên và nội dung sự kiện thuộc quyền của ban tổ chức hoặc bên cấp phép. Bạn không được sao chép, phân phối, dịch ngược hoặc khai thác thương mại khi chưa được phép. Với nội dung bạn đăng tải, bạn cho phép chúng tôi hiển thị nó trên nền tảng để vận hành dịch vụ.")}
        </p>
      </Clause>

      <Clause title={tr("9. Bảo vệ dữ liệu cá nhân")}>
        <p>
          {tr("Việc thu thập, sử dụng và bảo vệ dữ liệu cá nhân của bạn, kể cả thông tin thanh toán, được mô tả tại")}{" "}
          <Link to="/privacy" className={link}>
            {tr("Chính sách bảo mật")}
          </Link>
          {tr(", là một phần không tách rời của điều khoản này.")}
        </p>
      </Clause>

      <Clause title={tr("10. Điều khoản chung")}>
        <Sub>{tr("10.1 Luật áp dụng và giải quyết tranh chấp")}</Sub>
        <p>
          {tr("Điều khoản này được điều chỉnh bởi pháp luật Việt Nam. Tranh chấp phát sinh được ưu tiên giải quyết bằng thương lượng, hòa giải. Nếu không đạt được thỏa thuận trong vòng 30 ngày kể từ ngày phát sinh tranh chấp, mỗi bên có quyền đưa tranh chấp ra Trung tâm Trọng tài Quốc tế Việt Nam (VIAC) giải quyết theo quy tắc tố tụng của trung tâm này, tại Thành phố Hồ Chí Minh, bằng tiếng Việt.")}
        </p>
        <Sub>{tr("10.2 Hiệu lực từng phần")}</Sub>
        <p>{tr("Nếu một điều khoản bị vô hiệu hoặc không thể thi hành, toàn bộ hay một phần, các điều khoản còn lại vẫn giữ nguyên hiệu lực.")}</p>
        <Sub>{tr("10.3 Giới hạn trách nhiệm")}</Sub>
        <List
          items={[
            tr("Chúng tôi nỗ lực duy trì nền tảng ổn định nhưng không bảo đảm hoạt động liên tục; có thể có bảo trì, lỗi, gián đoạn hoặc chậm trễ do vi-rút, đường truyền hay sự cố ngoài tầm kiểm soát hợp lý của chúng tôi (ngân hàng, đối tác thanh toán, bên thứ ba)."),
            tr("Chúng tôi không chịu trách nhiệm về chất lượng, nội dung hay việc tổ chức sự kiện của ban tổ chức, ngoài các nghĩa vụ theo quy định pháp luật."),
            tr("Trong phạm vi pháp luật cho phép, trách nhiệm của chúng tôi đối với một giao dịch không vượt quá số tiền bạn đã thanh toán cho giao dịch đó."),
          ]}
        />
        <Sub>{tr("10.4 Bồi thường")}</Sub>
        <p>{tr("Bạn đồng ý bồi thường cho EventPass và nhân sự của chúng tôi những khiếu nại, thiệt hại, tổn thất và chi phí hợp lý (kể cả phí luật sư) phát sinh do bạn vi phạm các điều khoản này.")}</p>
        <Sub>{tr("10.5 Chuyển giao quyền và nghĩa vụ")}</Sub>
        <p>{tr("Bạn không được chuyển giao quyền và nghĩa vụ theo điều khoản này cho người khác khi chưa được EventPass đồng ý bằng văn bản. EventPass có thể chuyển giao quyền và nghĩa vụ của mình cho bên thứ ba, với điều kiện quyền lợi của bạn theo điều khoản này không bị ảnh hưởng.")}</p>
      </Clause>

      <Clause title={tr("11. Liên hệ")}>
        <p>{tr("Mọi thắc mắc về điều khoản này, vui lòng liên hệ:")}</p>
        <ContactLine />
      </Clause>
    </LegalPage>
  );
}
