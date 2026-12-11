import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { SUPPORT_EMAIL, SUPPORT_PHONE } from "./SupportPages";
import { Trans } from "react-i18next";
import { tr } from "../i18n";

// Bản nháp cho đồ án — cần người có chuyên môn pháp lý rà soát trước khi dùng thật.
const LAST_UPDATED = "26/11/2026";

const link = "font-semibold text-brand-600 hover:underline";

function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="container-page max-w-3xl py-12">
      <h1 className="text-3xl">{title}</h1>
      <p className="mt-2 text-sm text-ink-500">{tr("Cập nhật lần cuối:")}{" "}{LAST_UPDATED}</p>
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
      intro={tr("Bạn có thể tự hủy vé chưa sử dụng và thẻ thành viên ngay trên EventPass. Trang này giải thích khi nào được hủy, điều gì xảy ra sau khi hủy và vì sao những gì đã hủy không được hoàn tiền.")}
    >
      <Clause title={tr("1. Vé nào được hủy")}>
        <List
          items={[
            tr("Vé đang có hiệu lực, chưa check-in, của sự kiện chưa kết thúc."),
            tr("Chỉ chủ sở hữu vé mới hủy được vé của mình. Mỗi vé trong một đơn được hủy riêng lẻ; các vé còn lại trong đơn vẫn giữ nguyên hiệu lực."),
          ]}
        />
      </Clause>

      <Clause title={tr("2. Không hoàn tiền")}>
        <p>
          <Trans
            i18nKey="Hủy vé <b>không được hoàn tiền</b>, kể cả một phần. Số tiền đã thanh toán cho đơn hàng được giữ nguyên."
            components={{ b: <strong className="text-ink-800" /> }}
          />
        </p>
      </Clause>

      <Clause title={tr("3. Sau khi hủy")}>
        <List
          items={[
            tr("Vé bị vô hiệu ngay lập tức: mã QR không còn dùng được để vào cửa, kể cả bản đã chụp màn hình hay in ra."),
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
      intro={tr("EventPass coi trọng quyền riêng tư của bạn. Chính sách này giải thích chúng tôi thu thập dữ liệu cá nhân nào, dùng vào việc gì, chia sẻ với ai và bạn có những quyền gì khi sử dụng nền tảng.")}
    >
      <Clause title={tr("1. Phạm vi áp dụng")}>
        <p>
          {tr("Chính sách áp dụng cho mọi người dùng của EventPass: khách mua vé, ban tổ chức sự kiện, nhân viên soát vé và quản trị viên. Khi tạo tài khoản hoặc sử dụng dịch vụ, bạn xác nhận đã đọc và đồng ý với chính sách này cùng")}{" "}
          <Link to="/terms" className={link}>
            {tr("Điều khoản người dùng")}
          </Link>
          .
        </p>
      </Clause>

      <Clause title={tr("2. Dữ liệu chúng tôi thu thập")}>
        <p className="font-semibold text-ink-800">{tr("a) Dữ liệu bạn cung cấp")}</p>
        <List
          items={[
            tr("Thông tin tài khoản: email, mật khẩu (chỉ lưu dạng đã mã hóa một chiều), họ tên, số điện thoại."),
            tr("Thông tin hồ sơ tùy chọn: ảnh đại diện, ngày sinh, giới tính."),
            tr("Số căn cước công dân (CCCD, 12 số) — xem thêm mục 5."),
            tr("Với ban tổ chức: tên, logo, mô tả tổ chức và thông tin sự kiện bạn đăng tải."),
            tr("Nội dung bạn gửi cho chúng tôi: tin nhắn hỗ trợ và tệp đính kèm."),
          ]}
        />
        <p className="font-semibold text-ink-800">{tr("b) Dữ liệu phát sinh khi bạn sử dụng dịch vụ")}</p>
        <List
          items={[
            tr("Giao dịch, vé đã mua, sự kiện yêu thích, lịch sử soát vé."),
            tr("Thông tin thanh toán chuyển khoản: số tiền, nội dung chuyển khoản, trạng thái và mã giao dịch ngân hàng. Chúng tôi không thu thập mật khẩu hay mã OTP ngân hàng của bạn."),
            tr("Dữ liệu kỹ thuật: phiên đăng nhập, nhật ký hoạt động hệ thống phục vụ bảo mật, chống gian lận và khắc phục sự cố."),
          ]}
        />
        <p className="font-semibold text-ink-800">{tr("c) Dữ liệu từ dịch vụ đăng nhập bên thứ ba")}</p>
        <p>{tr("Nếu bạn đăng nhập bằng Google, chúng tôi nhận email, họ tên và ảnh đại diện mà Google cho phép chia sẻ. Chúng tôi không nhận mật khẩu Google của bạn.")}</p>
      </Clause>

      <Clause title={tr("3. Mục đích sử dụng")}>
        <List
          items={[
            tr("Tạo và quản lý tài khoản, xác thực đăng nhập."),
            tr("Xử lý đặt vé, giữ chỗ, ghi nhận thanh toán, phát hành vé điện tử và soát vé tại sự kiện."),
            tr("Xử lý hủy vé và giải quyết khiếu nại."),
            tr("Gửi thông báo trong ứng dụng và email về giao dịch, vé, thay đổi hoặc hủy sự kiện."),
            tr("Bảo đảm an toàn hệ thống, phát hiện và ngăn chặn gian lận, lạm dụng."),
            tr("Cải thiện dịch vụ, gợi ý sự kiện phù hợp và thực hiện nghĩa vụ pháp lý."),
          ]}
        />
      </Clause>

      <Clause title={tr("4. Chia sẻ dữ liệu")}>
        <p>{tr("Chúng tôi không bán dữ liệu cá nhân của bạn. Dữ liệu chỉ được chia sẻ trong các trường hợp sau:")}</p>
        <List
          items={[
            <>
              <strong>{tr("Ban tổ chức sự kiện bạn mua vé:")}</strong>{" "}{tr("nhận thông tin cần thiết để tổ chức sự kiện và hỗ trợ người tham dự (ví dụ danh sách người tham dự gồm tên, email, loại vé, trạng thái check-in).")}
            </>,
            <>
              <strong>{tr("Nhân viên soát vé:")}</strong>{" "}{tr("khi quét mã QR tại cổng thấy thông tin tài khoản của chủ vé (họ tên, ảnh đại diện, email, số điện thoại, ngày sinh, số CCCD) và lịch sử check-in.")}
            </>,
            <>
              <strong>{tr("Nhà cung cấp dịch vụ:")}</strong>{" "}{tr("ngân hàng và đơn vị đối soát chuyển khoản, dịch vụ lưu trữ tệp, dịch vụ gửi email, nhà cung cấp đăng nhập Google. Họ chỉ được xử lý dữ liệu theo yêu cầu của chúng tôi và cho mục đích nêu trên.")}
            </>,
            <>
              <strong>{tr("Cơ quan nhà nước có thẩm quyền:")}</strong>{" "}{tr("khi có yêu cầu hợp pháp theo quy định pháp luật.")}
            </>,
          ]}
        />
      </Clause>

      <Clause title={tr("5. Số căn cước công dân (CCCD)")}>
        <p>
          {tr("CCCD là dữ liệu cá nhân nhạy cảm. Với các sự kiện yêu cầu, số CCCD của bạn được in vào mã QR của vé để nhân viên soát vé đối chiếu danh tính tại cổng và hạn chế việc mua đi bán lại vé trái phép.")}
        </p>
        <List
          items={[
            tr("Chỉ cung cấp CCCD khi sự kiện hoặc tính năng bạn dùng yêu cầu; bạn có thể cập nhật hoặc xóa số này trong trang Hồ sơ, trừ phần còn cần để giữ vé đã phát hành hợp lệ."),
            tr("Hãy giữ kín mã QR vé. Ai có mã QR có thể thấy dữ liệu trong đó."),
            tr("Chúng tôi không dùng CCCD cho mục đích quảng cáo và không chia sẻ ngoài các trường hợp ở mục 4."),
          ]}
        />
      </Clause>

      <Clause title={tr("6. Thời gian lưu trữ")}>
        <p>
          {tr("Chúng tôi lưu dữ liệu trong thời gian tài khoản còn hoạt động và trong thời hạn cần thiết cho các mục đích ở mục 3. Chứng từ giao dịch và dữ liệu phục vụ đối soát, khiếu nại được lưu theo thời hạn pháp luật yêu cầu. Khi bạn yêu cầu xóa tài khoản, dữ liệu cá nhân được xóa hoặc ẩn danh, trừ phần chúng tôi buộc phải giữ theo quy định.")}
        </p>
      </Clause>

      <Clause title={tr("7. Bảo mật dữ liệu")}>
        <List
          items={[
            tr("Mật khẩu được băm một chiều, không ai kể cả quản trị viên đọc được mật khẩu gốc."),
            tr("Dữ liệu được truyền qua kết nối mã hóa; quyền truy cập được phân theo vai trò (khách, ban tổ chức, quản trị, soát vé)."),
            tr("Mỗi tài khoản chỉ có một phiên đăng nhập hoạt động; đăng xuất, đăng nhập nơi khác hoặc khóa tài khoản sẽ thu hồi phiên ngay."),
            tr("Các dịch vụ nội bộ giao tiếp bằng thông tin xác thực riêng."),
          ]}
        />
        <p>{tr("Không có hệ thống nào an toàn tuyệt đối. Nếu phát hiện sự cố ảnh hưởng đến dữ liệu của bạn, chúng tôi sẽ thông báo theo quy định pháp luật.")}</p>
      </Clause>

      <Clause title={tr("8. Quyền của bạn")}>
        <p>{tr("Theo quy định pháp luật Việt Nam về bảo vệ dữ liệu cá nhân (bao gồm Nghị định 13/2023/NĐ-CP và Luật Bảo vệ dữ liệu cá nhân), bạn có quyền:")}</p>
        <List
          items={[
            tr("Được biết và truy cập dữ liệu cá nhân chúng tôi đang xử lý."),
            tr("Chỉnh sửa dữ liệu chưa chính xác (phần lớn có thể tự sửa tại trang Hồ sơ)."),
            tr("Yêu cầu xóa dữ liệu, hạn chế hoặc phản đối việc xử lý."),
            tr("Rút lại sự đồng ý đã cung cấp (không ảnh hưởng đến việc xử lý đã thực hiện trước đó)."),
            tr("Khiếu nại với chúng tôi hoặc cơ quan có thẩm quyền."),
          ]}
        />
        <p>{tr("Việc rút đồng ý hoặc xóa dữ liệu có thể khiến chúng tôi không thể tiếp tục cung cấp một số dịch vụ, ví dụ vé đã mua cần dữ liệu để soát vé. Để thực hiện quyền, vui lòng liên hệ theo mục 12.")}</p>
      </Clause>

      <Clause title={tr("9. Lưu trữ trên trình duyệt")}>
        <p>
          {tr("Trang web lưu thông tin đăng nhập (mã phiên và thông tin tài khoản cơ bản) trong bộ nhớ cục bộ của trình duyệt để bạn không phải đăng nhập lại mỗi lần. Khi đăng xuất, thông tin này bị xóa. Bạn có thể xóa dữ liệu trình duyệt bất cứ lúc nào; việc này sẽ đăng xuất bạn.")}
        </p>
      </Clause>

      <Clause title={tr("10. Thông báo và email")}>
        <p>
          {tr("Email về giao dịch, vé, thay đổi hoặc hủy sự kiện là thông báo dịch vụ bắt buộc và sẽ được gửi đến email tài khoản của bạn. Nếu sau này có email quảng bá, bạn sẽ có lựa chọn từ chối nhận.")}
        </p>
      </Clause>

      <Clause title={tr("11. Người dùng chưa thành niên")}>
        <p>
          {tr("Dịch vụ dành cho người từ đủ 16 tuổi. Người dưới 16 tuổi chỉ nên sử dụng khi có sự đồng ý và giám sát của cha mẹ hoặc người giám hộ. Nếu biết dữ liệu của trẻ em được thu thập mà không có sự đồng ý phù hợp, hãy báo cho chúng tôi để xử lý.")}
        </p>
      </Clause>

      <Clause title={tr("12. Thay đổi chính sách và liên hệ")}>
        <p>{tr("Chúng tôi có thể cập nhật chính sách này; phiên bản mới có hiệu lực khi đăng trên trang này và ghi rõ ngày cập nhật. Với thay đổi quan trọng, chúng tôi sẽ thông báo trong ứng dụng hoặc qua email.")}</p>
        <p>{tr("Mọi câu hỏi hoặc yêu cầu về dữ liệu cá nhân, vui lòng liên hệ:")}</p>
        <ContactLine />
      </Clause>
    </LegalPage>
  );
}

export function TermsPage() {
  return (
    <LegalPage
      title={tr("Điều khoản người dùng")}
      intro={tr("Vui lòng đọc kỹ các điều khoản dưới đây trước khi sử dụng EventPass. Việc tạo tài khoản, đặt mua vé hoặc tiếp tục sử dụng nền tảng đồng nghĩa với việc bạn chấp nhận các điều khoản này.")}
    >
      <Clause title={tr("1. Giải thích từ ngữ")}>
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
      </Clause>

      <Clause title={tr("2. Vai trò của EventPass")}>
        <p>
          {tr("EventPass là nền tảng trung gian kết nối người mua vé với ban tổ chức. Nội dung, chất lượng, thời gian, địa điểm và việc tổ chức sự kiện thuộc trách nhiệm của ban tổ chức. Chúng tôi chịu trách nhiệm vận hành nền tảng: nhận giao dịch, ghi nhận thanh toán, phát hành vé và hỗ trợ người dùng.")}
        </p>
      </Clause>

      <Clause title={tr("3. Tài khoản")}>
        <List
          items={[
            tr("Bạn cần từ đủ 16 tuổi, hoặc có sự đồng ý của cha mẹ/người giám hộ, và cung cấp thông tin chính xác, đầy đủ."),
            tr("Bạn tự bảo mật mật khẩu và chịu trách nhiệm về mọi hoạt động từ tài khoản của mình. Hãy báo ngay cho chúng tôi nếu nghi ngờ bị truy cập trái phép."),
            tr("Mỗi tài khoản chỉ có một phiên đăng nhập hoạt động; đăng nhập ở thiết bị khác sẽ đăng xuất phiên cũ."),
            tr("Mỗi người nên dùng một tài khoản. Chúng tôi có quyền khóa tài khoản trùng lặp hoặc giả mạo."),
          ]}
        />
      </Clause>

      <Clause title={tr("4. Đặt vé và giữ chỗ")}>
        <List
          items={[
            tr("Vé hoặc ghế bạn chọn được giữ trong 10 phút kể từ lúc tạo giao dịch. Hết thời gian mà chưa thanh toán, giao dịch tự hủy và vé được nhả lại cho người khác."),
            tr("Ban tổ chức có thể giới hạn số vé tối đa trên mỗi tài khoản, thời gian mở bán và ngừng bán, hoặc điều kiện tham gia (độ tuổi tối thiểu, chương trình thành viên…). Các điều kiện này hiển thị ở trang sự kiện và được kiểm tra khi đặt vé."),
            tr("Sự kiện có nhu cầu cao có thể áp dụng phòng chờ; thứ tự vào phòng chờ do hệ thống quyết định."),
          ]}
        />
      </Clause>

      <Clause title={tr("5. Giá và thanh toán")}>
        <List
          items={[
            tr("Giá hiển thị bằng đồng Việt Nam (VNĐ) tại thời điểm đặt vé và do ban tổ chức quy định."),
            tr("Thanh toán bằng chuyển khoản ngân hàng theo mã QR và nội dung chuyển khoản do hệ thống cung cấp. Bạn cần chuyển đúng số tiền và đúng nội dung để được ghi nhận tự động."),
            tr("Khoản chuyển đến sau khi giao dịch đã hết hạn, hoặc sai số tiền/nội dung, sẽ được xử lý thủ công theo quy trình hỗ trợ — hãy liên hệ chúng tôi kèm ảnh chụp chuyển khoản."),
            tr("Giao dịch chỉ được coi là thanh toán thành công khi hệ thống ghi nhận được khoản tiền. Vé được phát hành ngay sau đó."),
          ]}
        />
      </Clause>

      <Clause title={tr("6. Vé điện tử và sử dụng vé")}>
        <List
          items={[
            <>
              {tr("Vé nằm trong mục")}{" "}
              <Link to="/my-tickets" className={link}>
                {tr("Vé của tôi")}
              </Link>{" "}
              {tr("với mã QR riêng. Mỗi vé chỉ được sử dụng một lần; sau khi quét tại cổng, vé không dùng lại được.")}
            </>,
            tr("Với sự kiện yêu cầu, thông tin định danh (ví dụ số CCCD) được in vào mã QR và bạn có thể được yêu cầu xuất trình giấy tờ tùy thân khớp với thông tin trên vé khi vào cổng."),
            tr("Bạn tự bảo quản mã QR. Chúng tôi không chịu trách nhiệm nếu vé bị sử dụng do bạn để lộ mã."),
            tr("Ban tổ chức và nhân viên soát vé có quyền từ chối cho vào nếu vé không hợp lệ, đã được sử dụng hoặc bạn không đáp ứng điều kiện tham gia."),
          ]}
        />
      </Clause>

      <Clause title={tr("7. Hủy vé, hủy hoặc dời sự kiện")}>
        <List
          items={[
            tr("Vé đã mua không được hoàn tiền."),
            <>
              {tr("Bạn có thể tự hủy vé chưa sử dụng tại mục Vé của tôi. Vé bị hủy không được hoàn tiền; suất vé được trả lại để người khác mua, và bạn có thể mua vé khác nếu sự kiện còn cho phép. Chi tiết xem")}{" "}
              <Link to="/cancel-policy" className={link}>
                {tr("Chính sách hủy vé")}
              </Link>
              .
            </>,
            tr("Nếu sự kiện bị hủy, vé bị vô hiệu và ban tổ chức cùng EventPass sẽ thông báo cho bạn. Nếu dời lịch, vé vẫn có hiệu lực cho ngày mới."),
          ]}
        />
      </Clause>

      <Clause title={tr("8. Chuyển nhượng vé")}>
        <List
          items={[
            tr("EventPass không hỗ trợ bán lại hay chuyển nhượng vé giữa người dùng. Vé gắn với tài khoản đã mua."),
            tr("Việc bán, chuyển nhượng vé ngoài nền tảng không được hệ thống bảo vệ và có thể khiến vé bị vô hiệu."),
          ]}
        />
      </Clause>

      <Clause title={tr("9. Hành vi bị cấm")}>
        <List
          items={[
            tr("Gian lận thanh toán, sử dụng thông tin của người khác khi chưa được phép."),
            tr("Dùng công cụ tự động (bot, script) để mua vé hoặc làm quá tải hệ thống; đầu cơ, bán vé với giá cao hơn quy định."),
            tr("Làm giả, sao chép vé hoặc mã QR; cố ý vượt qua kiểm tra tại cổng."),
            tr("Tấn công, dò quét lỗ hổng, truy cập trái phép vào hệ thống hoặc dữ liệu của người dùng khác."),
            tr("Đăng tải nội dung vi phạm pháp luật, xúc phạm, sai sự thật hoặc xâm phạm quyền của người khác."),
          ]}
        />
      </Clause>

      <Clause title={tr("10. Quyền của ban tổ chức đăng tải sự kiện")}>
        <p>
          {tr("Ban tổ chức cam kết thông tin sự kiện (nội dung, thời gian, địa điểm, giá) là trung thực và có đầy đủ giấy phép cần thiết. Sự kiện cần được quản trị viên duyệt trước khi hiển thị công khai. EventPass có quyền gỡ hoặc từ chối sự kiện vi phạm điều khoản hoặc pháp luật.")}
        </p>
      </Clause>

      <Clause title={tr("11. Sở hữu trí tuệ")}>
        <p>
          {tr("Giao diện, thương hiệu, mã nguồn và nội dung do EventPass tạo ra thuộc quyền của chúng tôi. Hình ảnh, tên và nội dung sự kiện thuộc quyền của ban tổ chức hoặc bên cấp phép. Bạn không được sao chép, phân phối hoặc khai thác thương mại khi chưa được phép. Với nội dung bạn đăng tải, bạn cho phép chúng tôi hiển thị nó trên nền tảng để vận hành dịch vụ.")}
        </p>
      </Clause>

      <Clause title={tr("12. Tạm ngưng và khóa tài khoản")}>
        <p>
          {tr("Chúng tôi có thể cảnh báo, giới hạn tính năng, hủy giao dịch/vé liên quan hoặc khóa tài khoản nếu bạn vi phạm điều khoản, có dấu hiệu gian lận hoặc theo yêu cầu của cơ quan có thẩm quyền. Trường hợp bị khóa, bạn có thể liên hệ để được xem xét lại.")}
        </p>
      </Clause>

      <Clause title={tr("13. Giới hạn trách nhiệm")}>
        <List
          items={[
            tr("Chúng tôi nỗ lực duy trì nền tảng ổn định nhưng không bảo đảm hoạt động liên tục, không gián đoạn; có thể có bảo trì hoặc sự cố ngoài tầm kiểm soát (đường truyền, ngân hàng, bên thứ ba)."),
            tr("Chúng tôi không chịu trách nhiệm về chất lượng, nội dung hay việc tổ chức sự kiện của ban tổ chức, ngoài các nghĩa vụ theo quy định pháp luật."),
            tr("Trong phạm vi pháp luật cho phép, trách nhiệm của chúng tôi đối với một giao dịch không vượt quá số tiền bạn đã thanh toán cho giao dịch đó."),
          ]}
        />
      </Clause>

      <Clause title={tr("14. Bảo vệ dữ liệu cá nhân")}>
        <p>
          {tr("Việc thu thập và sử dụng dữ liệu cá nhân của bạn được mô tả tại")}{" "}
          <Link to="/privacy" className={link}>
            {tr("Chính sách bảo mật")}
          </Link>
          {tr(", là một phần không tách rời của điều khoản này.")}
        </p>
      </Clause>

      <Clause title={tr("15. Luật áp dụng và giải quyết tranh chấp")}>
        <p>
          {tr("Điều khoản này được điều chỉnh bởi pháp luật Việt Nam. Khi có tranh chấp, các bên ưu tiên thương lượng, hòa giải; nếu không đạt được thỏa thuận, tranh chấp được giải quyết tại tòa án có thẩm quyền tại Việt Nam.")}
        </p>
      </Clause>

      <Clause title={tr("16. Thay đổi điều khoản và liên hệ")}>
        <p>
          {tr("Chúng tôi có thể cập nhật điều khoản; phiên bản mới có hiệu lực khi đăng trên trang này kèm ngày cập nhật. Việc bạn tiếp tục sử dụng nền tảng sau đó nghĩa là bạn chấp nhận phiên bản mới. Mọi thắc mắc, vui lòng liên hệ:")}
        </p>
        <ContactLine />
      </Clause>
    </LegalPage>
  );
}
