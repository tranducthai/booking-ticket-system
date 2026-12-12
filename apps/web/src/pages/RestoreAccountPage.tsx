import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { authApi } from "../api/auth";
import { apiErrorMessage } from "../api/client";
import { AuthCard } from "../components/auth/AuthCard";
import { tr } from "../i18n";

/** The "Khôi phục tài khoản" link from the email: cancels the pending deletion as soon as it opens. */
export function RestoreAccountPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const valid = /^[0-9a-f]{64}$/i.test(token);
  const [state, setState] = useState<{ status: "working" } | { status: "done"; email: string } | { status: "error"; message: string }>({ status: "working" });
  const started = useRef(false);

  useEffect(() => {
    // Once only — StrictMode runs effects twice, and the token is single-use.
    if (!valid || started.current) return;
    started.current = true;
    authApi
      .confirmAccountRestore(token)
      .then((res) => setState({ status: "done", email: res.email }))
      .catch((err) => setState({ status: "error", message: apiErrorMessage(err, tr("Liên kết khôi phục tài khoản không hợp lệ hoặc đã hết hạn.")) }));
  }, [token, valid]);

  if (!valid || state.status === "error") {
    return (
      <AuthCard
        title={tr("Liên kết không hợp lệ")}
        subtitle={state.status === "error" ? state.message : tr("Liên kết khôi phục tài khoản bị thiếu hoặc sai.")}
      >
        <p className="mb-4 text-sm text-ink-600">{tr("Đăng nhập lại để nhận liên kết khôi phục mới.")}</p>
        <Link to="/login" className="btn-primary w-full py-3 text-base">
          {tr("Về trang đăng nhập")}
        </Link>
      </AuthCard>
    );
  }

  if (state.status === "working") {
    return <AuthCard title={tr("Đang khôi phục tài khoản…")} subtitle={tr("Vui lòng chờ trong giây lát.")}>{null}</AuthCard>;
  }

  return (
    <AuthCard title={tr("Đã khôi phục tài khoản ✓")} subtitle={tr("Yêu cầu xóa đã được hủy. Hãy đăng nhập để tiếp tục dùng tài khoản.")}>
      <Link to="/login" state={{ email: state.email }} replace className="btn-primary w-full py-3 text-base">
        {tr("Đăng nhập ngay")}
      </Link>
    </AuthCard>
  );
}
