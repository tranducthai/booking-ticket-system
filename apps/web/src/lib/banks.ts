/**
 * Vietnamese banks a refund can be sent to — code = the VietQR short name (also the logo's file name on
 * api.vietqr.io), bin = the bank's NAPAS BIN, used to build the VietQR transfer code on the admin refunds page.
 */
export interface Bank {
  code: string;
  bin: string;
  name: string;
  fullName: string;
}

export const BANKS: Bank[] = [
  { code: "VCB", bin: "970436", name: "Vietcombank", fullName: "Ngân hàng TMCP Ngoại thương Việt Nam" },
  { code: "BIDV", bin: "970418", name: "BIDV", fullName: "Ngân hàng TMCP Đầu tư và Phát triển Việt Nam" },
  { code: "ICB", bin: "970415", name: "VietinBank", fullName: "Ngân hàng TMCP Công thương Việt Nam" },
  { code: "VBA", bin: "970405", name: "Agribank", fullName: "Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam" },
  { code: "TCB", bin: "970407", name: "Techcombank", fullName: "Ngân hàng TMCP Kỹ thương Việt Nam" },
  { code: "MB", bin: "970422", name: "MB Bank", fullName: "Ngân hàng TMCP Quân đội" },
  { code: "ACB", bin: "970416", name: "ACB", fullName: "Ngân hàng TMCP Á Châu" },
  { code: "VPB", bin: "970432", name: "VPBank", fullName: "Ngân hàng TMCP Việt Nam Thịnh Vượng" },
  { code: "TPB", bin: "970423", name: "TPBank", fullName: "Ngân hàng TMCP Tiên Phong" },
  { code: "STB", bin: "970403", name: "Sacombank", fullName: "Ngân hàng TMCP Sài Gòn Thương Tín" },
  { code: "HDB", bin: "970437", name: "HDBank", fullName: "Ngân hàng TMCP Phát triển TP. Hồ Chí Minh" },
  { code: "VIB", bin: "970441", name: "VIB", fullName: "Ngân hàng TMCP Quốc tế Việt Nam" },
  { code: "SHB", bin: "970443", name: "SHB", fullName: "Ngân hàng TMCP Sài Gòn – Hà Nội" },
  { code: "MSB", bin: "970426", name: "MSB", fullName: "Ngân hàng TMCP Hàng Hải" },
  { code: "OCB", bin: "970448", name: "OCB", fullName: "Ngân hàng TMCP Phương Đông" },
  { code: "EIB", bin: "970431", name: "Eximbank", fullName: "Ngân hàng TMCP Xuất Nhập khẩu Việt Nam" },
  { code: "LPB", bin: "970449", name: "LPBank", fullName: "Ngân hàng TMCP Lộc Phát Việt Nam" },
  { code: "SEAB", bin: "970440", name: "SeABank", fullName: "Ngân hàng TMCP Đông Nam Á" },
  { code: "NAB", bin: "970428", name: "Nam A Bank", fullName: "Ngân hàng TMCP Nam Á" },
  { code: "ABB", bin: "970425", name: "ABBANK", fullName: "Ngân hàng TMCP An Bình" },
  { code: "BAB", bin: "970409", name: "Bac A Bank", fullName: "Ngân hàng TMCP Bắc Á" },
  { code: "PGB", bin: "970430", name: "PGBank", fullName: "Ngân hàng TMCP Thịnh vượng và Phát triển" },
  { code: "KLB", bin: "970452", name: "KienlongBank", fullName: "Ngân hàng TMCP Kiên Long" },
  { code: "VAB", bin: "970427", name: "VietABank", fullName: "Ngân hàng TMCP Việt Á" },
  { code: "SCB", bin: "970429", name: "SCB", fullName: "Ngân hàng TMCP Sài Gòn" },
  { code: "SHBVN", bin: "970424", name: "Shinhan Bank", fullName: "Ngân hàng TNHH MTV Shinhan Việt Nam" },
];

export const bankByCode = (code: string) => BANKS.find((b) => b.code === code);

/** The bank's logo as VietQR serves it. */
export const bankLogoUrl = (code: string) => `https://api.vietqr.io/img/${encodeURIComponent(code)}.png`;

/** A VietQR transfer code for the admin to scan: bank, account, amount and the transfer note already filled in. */
export function vietQrImageUrl(bank: Bank, accountNumber: string, amount: number, note: string, accountName: string): string {
  const params = new URLSearchParams({ amount: String(Math.round(amount)), addInfo: note, accountName });
  return `https://img.vietqr.io/image/${bank.bin}-${encodeURIComponent(accountNumber)}-compact.png?${params.toString()}`;
}
