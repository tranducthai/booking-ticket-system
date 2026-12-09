import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { adminApi } from "../../api/admin";
import { apiErrorMessage } from "../../api/client";
import type { Role } from "../../api/types";
import { check, digitsOnly, normalizePhone, rules } from "../../lib/validation";

type FieldName = "fullName" | "email" | "password" | "phone" | "nationalId" | "dateOfBirth";
const EMPTY: Record<FieldName, string> = { fullName: "", email: "", password: "", phone: "", nationalId: "", dateOfBirth: "" };

/** What each kind of account needs. */
const KINDS: Record<Role, { noun: string; fields: FieldName[]; nameLabel: string; note: string }> = {
  CUSTOMER: {
    noun: "khách hàng",
    fields: ["fullName", "email", "password", "nationalId", "dateOfBirth", "phone"],
    nameLabel: "Họ tên",
    note: "Số CCCD được in trong mã QR của vé. Giao email và mật khẩu cho khách.",
  },
  ORGANIZER: {
    noun: "ban tổ chức",
    fields: ["fullName", "email", "phone"],
    nameLabel: "Tên đơn vị / thương hiệu",
    note: "Ban tổ chức nhận email mời, tự đặt mật khẩu rồi tài khoản mới được tạo.",
  },
  ADMIN: {
    noun: "quản trị viên",
    fields: ["fullName", "email", "password", "phone"],
    nameLabel: "Họ tên",
    note: "Tài khoản này có toàn quyền quản trị hệ thống.",
  },
  CHECKER: {
    noun: "người soát vé",
    fields: ["fullName", "email", "password"],
    nameLabel: "Họ tên",
    note: "Đăng nhập ở trang soát vé.",
  },
};

function createAccount(role: Role, v: Record<FieldName, string>): Promise<unknown> {
  const base = { fullName: v.fullName.trim(), email: v.email.trim() };
  const phone = normalizePhone(v.phone) || undefined;
  if (role === "ORGANIZER") return adminApi.invitePartner({ ...base, phone });
  if (role === "CHECKER") return adminApi.createChecker({ ...base, password: v.password });
  return adminApi.createAccount({
    ...base,
    role,
    password: v.password,
    phone,
    ...(role === "CUSTOMER" ? { nationalId: v.nationalId, dateOfBirth: v.dateOfBirth } : {}),
  });
}

/** "+ Thêm …" under a role tab of the users page. */
export function AddAccountForm({ role, onCreated }: { role: Role; onCreated: () => void }) {
  const kind = KINDS[role];
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () => {
      check(
        rules.length(form.fullName, kind.nameLabel, 2, 100),
        rules.email(form.email),
        kind.fields.includes("password") ? rules.password(form.password) : null,
        kind.fields.includes("phone") ? rules.phone(form.phone) : null,
        kind.fields.includes("nationalId") && !/^\d{12}$/.test(form.nationalId) ? "Số CCCD gồm đúng 12 chữ số" : null,
        kind.fields.includes("dateOfBirth") && !form.dateOfBirth ? "Chọn ngày sinh" : null,
      );
      return createAccount(role, form);
    },
    onSuccess: () => {
      setDone(role === "ORGANIZER" ? `Đã gửi email mời tới ${form.email.trim()}.` : `Đã tạo tài khoản ${form.email.trim()}.`);
      setForm(EMPTY);
      setError(null);
      setOpen(false);
      onCreated();
    },
    onError: (err) => setError(apiErrorMessage(err, "Không thể tạo tài khoản.")),
  });

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={() => {
            setDone(null);
            setOpen(true);
          }}
          className="btn-primary"
        >
          + Thêm {kind.noun}
        </button>
        {done && <p className="text-sm font-semibold text-emerald-700">{done}</p>}
      </div>
    );
  }

  const set = (name: FieldName, value: string) => setForm((f) => ({ ...f, [name]: value }));
  const field = (name: FieldName) => {
    const input = { value: form[name], className: "input", required: name !== "phone" };
    switch (name) {
      case "fullName":
        return [kind.nameLabel, <input key={name} {...input} onChange={(e) => set(name, e.target.value)} />] as const;
      case "email":
        return ["Email đăng nhập", <input key={name} {...input} type="email" autoComplete="off" onChange={(e) => set(name, e.target.value)} />] as const;
      case "password":
        // Shown as text: the admin hands it over to the account's owner.
        return ["Mật khẩu (ít nhất 12 ký tự, có chữ hoa và số)", <input key={name} {...input} type="text" autoComplete="off" onChange={(e) => set(name, e.target.value)} />] as const;
      case "phone":
        return ["Số điện thoại (không bắt buộc)", <input key={name} {...input} type="tel" inputMode="tel" maxLength={12} onChange={(e) => set(name, digitsOnly(e.target.value, true))} />] as const;
      case "nationalId":
        return ["Số CCCD", <input key={name} {...input} inputMode="numeric" maxLength={12} onChange={(e) => set(name, digitsOnly(e.target.value))} />] as const;
      case "dateOfBirth":
        return ["Ngày sinh", <input key={name} {...input} type="date" max={new Date().toISOString().slice(0, 10)} onChange={(e) => set(name, e.target.value)} />] as const;
    }
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        create.mutate();
      }}
      className="card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3"
    >
      <p className="font-bold text-ink-900 sm:col-span-2 lg:col-span-3">Thêm {kind.noun}</p>
      {kind.fields.map((name) => {
        const [label, control] = field(name);
        return (
          <label key={name} className="block">
            <span className="label">{label}</span>
            {control}
          </label>
        );
      })}
      <p className="text-xs text-ink-500 sm:col-span-2 lg:col-span-3">{kind.note}</p>
      {error && <p className="text-sm text-red-600 sm:col-span-2 lg:col-span-3">{error}</p>}
      <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
        <button type="submit" disabled={create.isPending} className="btn-primary">
          {create.isPending ? "Đang xử lý..." : role === "ORGANIZER" ? "Gửi lời mời" : "Tạo tài khoản"}
        </button>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
          className="btn-ghost"
        >
          Hủy
        </button>
      </div>
    </form>
  );
}
