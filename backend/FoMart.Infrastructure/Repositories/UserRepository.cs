using FoMart.Application.DTO.Auth;
using FoMart.Application.Interfaces.Repositories;
using FoMart.Domain.Entities;
using FoMart.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace FoMart.Infrastructure.Repositories;

public sealed class UserRepository(FoMartDbContext dbContext)
    : RepositoryBase<User>(dbContext), IUserRepository
{
    // Tìm theo số điện thoại (UQ_users_phone).
    public Task<User?> GetByPhoneAsync(string phone, CancellationToken cancellationToken = default) =>
        DbContext.Users.SingleOrDefaultAsync(u => u.Phone == phone, cancellationToken);

    // Đã có chủ tiệm nào chưa.
    public Task<bool> AnyOwnerAsync(CancellationToken cancellationToken = default) =>
        DbContext.Users.AnyAsync(u => u.Role == UserRole.Owner, cancellationToken);

    // Số chủ tiệm đang hoạt động.
    public Task<int> CountActiveOwnersAsync(CancellationToken cancellationToken = default) =>
        DbContext.Users.CountAsync(u => u.Role == UserRole.Owner && u.IsActive, cancellationToken);

    // Số điện thoại đã bị tài khoản khác dùng chưa.
    public Task<bool> PhoneExistsAsync(string phone, int? excludeUserId, CancellationToken cancellationToken = default) =>
        DbContext.Users.AnyAsync(u => u.Phone == phone && u.Id != excludeUserId, cancellationToken);

    // Danh sách tài khoản, chủ tiệm trước rồi theo tên.
    public async Task<IReadOnlyList<UserResponse>> GetAllAsync(bool includeInactive, CancellationToken cancellationToken = default) =>
        await DbContext.Users.AsNoTracking()
            .Where(u => includeInactive || u.IsActive)
            .OrderBy(u => u.Role == UserRole.Owner ? 0 : 1).ThenBy(u => u.Name)
            .Select(u => new UserResponse(
                u.Id, u.Name, u.Phone, u.Role, u.IsActive,
                u.PasswordHash != null, u.PinHash != null, u.LastLoginAt, u.CreatedAt, u.RowVersion))
            .ToListAsync(cancellationToken);

    // Chỉ cập nhật khi có thao tác, thay đổi cấu hình hoặc phiên vừa hết hạn.
    public async Task<SessionResponse?> CheckSessionAsync(int userId, long sessionId, bool activity, CancellationToken cancellationToken)
    {
        var query = from token in DbContext.RefreshTokens.AsNoTracking()
                    from store in DbContext.Stores
                    where token.Id == sessionId && token.UserId == userId && store.Id == 1
                        && token.RevokedAt == null && token.User.IsActive
                    select new { token.LastActivityAt, token.IdleExpiresAt, token.ExpiresAt, store.IdleLockMinutes };

        while (true)
        {
            var row = await query.SingleOrDefaultAsync(cancellationToken);
            var now = DateTime.UtcNow;
            if (row?.LastActivityAt is not DateTime last || row.IdleExpiresAt is not DateTime previous
                || row.ExpiresAt <= now || previous <= now) return null;

            var limit = last.AddMinutes(row.IdleLockMinutes);
            var next = activity && limit > now && now > last ? now : last;
            var deadline = next.AddMinutes(row.IdleLockMinutes);
            if (deadline != previous || next != last)
            {
                // So sánh cả hai mốc để một request chậm không ghi đè hoạt động mới.
                var changed = await DbContext.RefreshTokens
                    .Where(t => t.Id == sessionId && t.RevokedAt == null
                        && t.LastActivityAt == last && t.IdleExpiresAt == previous)
                    .ExecuteUpdateAsync(s => s.SetProperty(t => t.LastActivityAt, next)
                        .SetProperty(t => t.IdleExpiresAt, deadline), cancellationToken);
                if (changed == 0) continue;
            }
            return deadline <= now ? null : new SessionResponse(row.IdleLockMinutes, now, deadline);
        }
    }

    // Cùng thứ tự khóa với thao tác quản trị: user trước, refresh token sau.
    // Đọc lại token sau khi lấy khóa để thấy giao dịch vừa hoàn tất dưới RCSI.
    public async Task<RefreshToken?> GetForRotationAsync(string tokenHash, CancellationToken cancellationToken)
    {
        var userId = await DbContext.RefreshTokens.Where(t => t.TokenHash == tokenHash)
            .Select(t => (int?)t.UserId).SingleOrDefaultAsync(cancellationToken);
        if (userId is null) return null;
        await DbContext.Users.FromSqlInterpolated($"SELECT * FROM auth.users WITH (UPDLOCK, ROWLOCK) WHERE id={userId.Value}")
            .LoadAsync(cancellationToken);
        return await DbContext.RefreshTokens.FromSqlInterpolated(
            $"SELECT * FROM auth.refresh_tokens WITH (UPDLOCK, ROWLOCK) WHERE token_hash={tokenHash}")
            .Include(t => t.User).SingleOrDefaultAsync(cancellationToken);
    }

    // Tra refresh token theo bản băm (UQ_refresh_tokens_token_hash), kèm người dùng.
    public Task<RefreshToken?> GetRefreshTokenAsync(string tokenHash, CancellationToken cancellationToken = default) =>
        DbContext.RefreshTokens
            .Include(t => t.User)
            .SingleOrDefaultAsync(t => t.TokenHash == tokenHash, cancellationToken);

    // Thu hồi mọi refresh token còn hiệu lực của người dùng (chạy UPDATE thẳng, không cần SaveChanges).
    public Task RevokeActiveRefreshTokensAsync(int userId, DateTime revokedAt, CancellationToken cancellationToken = default) =>
        DbContext.RefreshTokens
            .Where(t => t.UserId == userId && t.RevokedAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAt, revokedAt), cancellationToken);
}
