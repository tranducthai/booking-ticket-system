import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { RegisterDto } from "../auth/dto/register.dto";
import { UpdateMeDto } from "../users/dto/update-me.dto";

const errorsOf = (input: object) =>
  validateSync(plainToInstance(RegisterDto, input)).flatMap((e) => Object.values(e.constraints ?? {}));

const valid = { email: "a@test.com", password: "Matkhau123456", fullName: "Nguyễn Văn A", nationalId: "012345678901", dateOfBirth: "1999-05-20" };

describe("account input rules (RegisterDto)", () => {
  it("accepts a normal Vietnamese registration and normalizes the phone", () => {
    const dto = plainToInstance(RegisterDto, { ...valid, phone: "091 234.5678" });
    expect(validateSync(dto)).toHaveLength(0);
    expect(dto.phone).toBe("0912345678");
  });

  it.each(["0123456789", "091234567", "abc0912345", "+8412345678"])("rejects phone %s", (phone) => {
    expect(errorsOf({ ...valid, phone }).join()).toContain("Số điện thoại");
  });

  it("requires a CCCD and a date of birth from a buyer", () => {
    const { nationalId: _n, dateOfBirth: _d, ...bare } = valid;
    const m = errorsOf(bare);
    expect(m).toContain("Số CCCD gồm đúng 12 chữ số");
    expect(m).toContain("Ngày sinh không hợp lệ");
  });

  it.each(["12345", "01234567890a", "0123456789012"])("rejects CCCD %s", (nationalId) => {
    expect(errorsOf({ ...valid, nationalId })).toContain("Số CCCD gồm đúng 12 chữ số");
  });

  it("does not ask an organizer for them", () => {
    const { nationalId: _n, dateOfBirth: _d, ...bare } = valid;
    expect(errorsOf({ ...bare, accountType: "ORGANIZER", phone: "0912345678" })).toEqual([]);
  });

  it("accepts +84 numbers", () => {
    expect(errorsOf({ ...valid, phone: "+84912345678" })).toHaveLength(0);
  });

  it.each(["not-an-email", "a@b", "@test.com"])("rejects email %s", (email) => {
    expect(errorsOf({ ...valid, email }).join()).toContain("Email");
  });

  it.each(["abcdefgh", "12345678", "a1", "matkhau12345", "Matkhau12345".slice(0, 11), "MatkhauMatkhau"])("rejects weak password %s", (password) => {
    expect(errorsOf({ ...valid, password }).join()).toContain("Mật khẩu");
  });

  it.each(["A", "Nguyen123", "Lê <script>"])("rejects name %s", (fullName) => {
    expect(errorsOf({ ...valid, fullName }).length).toBeGreaterThan(0);
  });
});

describe("profile rules (UpdateMeDto)", () => {
  const errors = (input: object) => validateSync(plainToInstance(UpdateMeDto, input)).flatMap((e) => Object.values(e.constraints ?? {}));

  it("accepts a birth date and gender, and null to clear them", () => {
    expect(errors({ dateOfBirth: "2001-05-20", gender: "FEMALE" })).toEqual([]);
    expect(errors({ dateOfBirth: null, gender: null })).toEqual([]);
  });

  it.each(["2999-01-01", "1850-01-01", "not-a-date"])("rejects birth date %s", (dateOfBirth) => {
    expect(errors({ dateOfBirth })).toContain("Ngày sinh không hợp lệ");
  });

  it("rejects an unknown gender", () => {
    expect(errors({ gender: "X" })).toContain("Giới tính không hợp lệ");
  });
});
