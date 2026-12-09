import { saleOpensAt } from "./sale-opening";

describe("saleOpensAt (Sắp mở bán / Mới mở bán)", () => {
  const day = (d: number) => new Date(Date.UTC(2026, 11, d));
  const base = { createdAt: day(1), salesStartTime: day(10), ticketMode: "GENERAL", ticketTypes: [] as Array<{ salesStart: Date | null; isHidden: boolean }> };
  const tier = (salesStart: Date | null, isHidden = false) => ({ salesStart, isHidden });

  it("is not on sale while no category has reached its opening date", () => {
    expect(saleOpensAt({ ...base, ticketTypes: [tier(day(20)), tier(day(15))] })).toEqual(day(15));
  });

  it("opens with the earliest category; one without its own date follows the event's", () => {
    expect(saleOpensAt({ ...base, ticketTypes: [tier(day(20)), tier(null)] })).toEqual(day(10));
    expect(saleOpensAt({ ...base, ticketTypes: [tier(day(5)), tier(null)] })).toEqual(day(5));
  });

  it("ignores hidden categories", () => {
    expect(saleOpensAt({ ...base, ticketTypes: [tier(day(2), true), tier(day(20))] })).toEqual(day(20));
  });

  it("follows the event's date for a seat map, and counts from creation when there is no date", () => {
    expect(saleOpensAt({ ...base, ticketMode: "SEATMAP", ticketTypes: [tier(day(2))] })).toEqual(day(10));
    expect(saleOpensAt({ ...base, salesStartTime: null, ticketTypes: [tier(null)] })).toEqual(day(1));
  });
});
