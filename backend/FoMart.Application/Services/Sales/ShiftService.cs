using System.Security.Cryptography;
using System.Text.Json;
using FoMart.Application.DTO;
using FoMart.Application.DTO.Sales;
using FoMart.Application.Interfaces.Repositories;
using FoMart.Application.Interfaces.UnitOfWork;
using FoMart.Domain.Entities;
using FoMart.Domain.Enums;

namespace FoMart.Application.Services.Sales;

public sealed class ShiftService(IUnitOfWork work)
{
    private ISaleRepository Repo => work.SaleRepository;
    private const string Forbidden = "Bạn chỉ được xem và đóng ca của mình.";
    private static DateTime Now() => DateTime.UnixEpoch.AddMilliseconds(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());

    public async Task<HTTPResponseData<ShiftTotals?>> OutsideAsync(bool owner, DateOnly date, CancellationToken ct)
    {
        if (!owner) return HTTPResponse.Fail<ShiftTotals>(403, Forbidden);
        if (date.Year < 2000 || date > DateOnly.FromDateTime(Now().AddHours(7)))
            return HTTPResponse.Fail<ShiftTotals>(400, "Ngày đối chiếu không hợp lệ.");
        var start = date.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc).AddHours(-7);
        var totals = await Repo.OutsideAsync(start, start.AddDays(1), ct);
        return HTTPResponse.Success(totals ?? new ShiftTotals(0, 0, 0, 0, 0), "Doanh thu ngoài ca.");
    }

    private static ShiftTotals Totals(IEnumerable<ShiftBill> bills)
    {
        var paid = bills.Where(b => b.Status == SaleStatus.Paid).ToArray();
        var pending = bills.Where(b => b.Status == SaleStatus.PendingPayment).ToArray();
        return new(paid.Length, paid.Where(b => b.Method == PaymentMethod.Cash).Sum(b => b.Total),
            paid.Where(b => b.Method == PaymentMethod.Transfer).Sum(b => b.Total), pending.Length, pending.Sum(b => b.Total));
    }

    private static string Version(ShiftBill[] bills) =>
        Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(bills)));

    private static ShiftReport Report(SalesShift shift, string name, ShiftBill[] bills)
    {
        var original = shift.Handover == null ? null : JsonSerializer.Deserialize<ShiftBill[]>(shift.Handover);
        var changes = new List<ShiftChange>();
        if (original != null)
        {
            var byId = original.ToDictionary(b => b.Id);
            foreach (var bill in bills)
            {
                var before = byId.GetValueOrDefault(bill.Id);
                if (before?.Status == bill.Status) continue;
                var delta = (bill.Status == SaleStatus.Paid ? bill.Total : 0) -
                    (before?.Status == SaleStatus.Paid ? before.Total : 0);
                changes.Add(new(bill.Code, before?.Status, bill.Status, delta));
            }
        }
        return new(shift.Id, shift.SellerId, name, shift.OpenedAt, shift.ClosedAt, shift.ClosedBy, shift.Reason,
            Version(bills), Totals(bills), original == null ? null : Totals(original), changes,
            bills.Where(b => b.Status == SaleStatus.PendingPayment).Select(b => b.Code).ToArray());
    }

    public async Task<HTTPResponseData<PagedResult<ShiftReport>?>> ListAsync(
        int actor, bool owner, bool all, bool active, int page, CancellationToken ct)
    {
        if (all && !owner) return HTTPResponse.Fail<PagedResult<ShiftReport>>(403, Forbidden);
        if (page is < 1 or > 1000000) return HTTPResponse.Fail<PagedResult<ShiftReport>>(400, "Trang không hợp lệ.");
        var result = await Repo.ShiftsAsync(all ? null : actor, page, active, ct);
        var shifts = result.Items;
        if (shifts.Count == 0)
            return HTTPResponse.Success(new PagedResult<ShiftReport>([], page, result.PageSize, result.TotalCount), "Chưa có ca.");
        var names = await Repo.SellerNamesAsync(shifts.Select(s => s.SellerId).Distinct().ToArray(), ct);
        var bills = (await Repo.ShiftBillsAsync(shifts.Select(s => s.Id).ToArray(), ct)).ToLookup(b => b.ShiftId);
        var rows = shifts.Select(s => Report(s, names[s.SellerId], bills[s.Id].ToArray())).ToArray();
        return HTTPResponse.Success(new PagedResult<ShiftReport>(rows, page, result.PageSize, result.TotalCount), "Danh sách ca.");
    }

    private async Task<HTTPResponseData<ShiftReport?>> Result(SalesShift shift, CancellationToken ct, int status = 200)
    {
        var names = await Repo.SellerNamesAsync([shift.SellerId], ct);
        var bills = await Repo.ShiftBillsAsync([shift.Id], ct);
        return HTTPResponse.Success(Report(shift, names[shift.SellerId], bills.ToArray()), "Thông tin ca bán.", status);
    }

    public async Task<HTTPResponseData<ShiftReport?>> GetAsync(Guid id, int actor, bool owner, CancellationToken ct)
    {
        var shift = await Repo.ShiftAsync(id, ct);
        if (shift == null) return HTTPResponse.Fail<ShiftReport>(404, "Không tìm thấy ca.");
        if (!owner && shift.SellerId != actor) return HTTPResponse.Fail<ShiftReport>(403, Forbidden);
        return await Result(shift, ct);
    }

    public async Task<HTTPResponseData<ShiftReport?>> OpenAsync(Guid id, int actor, CancellationToken ct)
    {
        if (id == Guid.Empty) return HTTPResponse.Fail<ShiftReport>(400, "Thiếu mã mở ca.");
        await using var write = await work.BeginWriteAsync(ct);
        await Repo.LockShiftAsync(actor, true, ct);
        var existing = await Repo.ShiftAsync(id, ct);
        if (existing != null)
            return existing.SellerId == actor ? await Result(existing, ct) : HTTPResponse.Fail<ShiftReport>(409, "Mã ca đã dùng.");
        if (await Repo.ActiveShiftAsync(actor, ct) != null)
            return HTTPResponse.Fail<ShiftReport>(409, "Bạn đã có ca đang mở. Hãy tải lại.");
        var shift = new SalesShift { Id = id, SellerId = actor, OpenedAt = Now() };
        Repo.AddShift(shift);
        await work.SaveChangesAsync(ct);
        var result = await Result(shift, ct, 201);
        await write.CommitAsync(ct);
        return result;
    }

    public async Task<HTTPResponseData<ShiftReport?>> CloseAsync(
        Guid id, CloseShiftRequest input, int actor, bool owner, CancellationToken ct)
    {
        var seller = await Repo.ShiftSellerAsync(id, ct);
        if (!seller.HasValue) return HTTPResponse.Fail<ShiftReport>(404, "Không tìm thấy ca.");
        if (seller != actor && !owner) return HTTPResponse.Fail<ShiftReport>(403, Forbidden);
        var reason = input.Reason?.Trim();
        if (seller != actor && (reason?.Length ?? 0) < 5)
            return HTTPResponse.Fail<ShiftReport>(400, "Ghi lý do đóng hộ từ 5 ký tự.");
        if (input.CloseId == Guid.Empty) return HTTPResponse.Fail<ShiftReport>(400, "Thiếu mã đóng ca.");
        await using var write = await work.BeginWriteAsync(ct);
        await Repo.LockShiftAsync(seller.Value, true, ct);
        var shift = (await Repo.ShiftAsync(id, ct))!;
        if (shift.ClosedAt.HasValue)
            return shift.CloseId == input.CloseId && shift.ClosedBy == actor && shift.Reason == reason
                ? await Result(shift, ct) : HTTPResponse.Fail<ShiftReport>(409, "Ca đã đóng.");
        var bills = (await Repo.ShiftBillsAsync([id], ct)).ToArray();
        if (input.Version != Version(bills))
            return HTTPResponse.Fail<ShiftReport>(409, "Ca đã thay đổi. Kiểm tra lại trước khi đóng.");
        shift.ClosedAt = Now();
        shift.ClosedBy = actor;
        shift.CloseId = input.CloseId;
        shift.Reason = reason;
        shift.Handover = JsonSerializer.Serialize(bills);
        await work.SaveChangesAsync(ct);
        var result = await Result(shift, ct);
        await write.CommitAsync(ct);
        return result;
    }
}
