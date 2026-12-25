using System.Collections.Concurrent;
using System.Globalization;
using System.Threading.Channels;
using FoMart.Application.Interfaces.UnitOfWork;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace FoMart.Api;

[Authorize]
public sealed class ChangeHub(ChangeFeed feed) : Hub
{
    public override Task OnConnectedAsync()
    {
        var principal = Context.User!;
        if (int.TryParse(principal.FindFirst("sub")?.Value, CultureInfo.InvariantCulture, out var user)
            && long.TryParse(principal.FindFirst("sid")?.Value, CultureInfo.InvariantCulture, out var sid)
            && long.TryParse(principal.FindFirst("exp")?.Value, CultureInfo.InvariantCulture, out var exp)
            && exp > DateTimeOffset.UtcNow.ToUnixTimeSeconds())
            feed.Subscribe(Context.ConnectionId, user, sid, exp);
        else
            Context.Abort();
        return base.OnConnectedAsync();
    }

    public override Task OnDisconnectedAsync(Exception? exception)
    {
        feed.Remove(Context.ConnectionId);
        return base.OnDisconnectedAsync(exception);
    }
}

// Mỗi tiến trình phục vụ một cửa hàng. Chỉ gửi cờ sau commit, không giữ dữ liệu chứng từ.
public sealed partial class ChangeFeed(IHubContext<ChangeHub> hub, IServiceScopeFactory scopes,
    ILogger<ChangeFeed> logger) : BackgroundService, IChangePublisher
{
    private sealed record Session(int User, long Sid, long Exp);
    private sealed record Change(bool Stock, bool Sales);
    private readonly ConcurrentDictionary<string, Session> clients = new();
    private readonly Channel<Change> changes = Channel.CreateBounded<Change>(
        new BoundedChannelOptions(256) { SingleReader = true });

    internal void Subscribe(string id, int user, long sid, long exp) => clients[id] = new(user, sid, exp);
    internal void Remove(string id) => clients.TryRemove(id, out _);

    public void Publish(bool stock, bool sales)
    {
        if (!clients.IsEmpty && !changes.Writer.TryWrite(new(stock, sales))) DeliveryFailed();
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (var change in changes.Reader.ReadAllAsync(stoppingToken))
        {
            await Task.WhenAll(clients.Select(pair => SendAsync(pair.Key, pair.Value, change, stoppingToken)));
        }
    }

    private async Task SendAsync(string id, Session session, Change change, CancellationToken stoppingToken)
    {
        try
        {
            using var deadline = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken);
            deadline.CancelAfter(TimeSpan.FromSeconds(2));
            await using var scope = scopes.CreateAsyncScope();
            var users = scope.ServiceProvider.GetRequiredService<IUnitOfWork>().UserRepository;
            if (await users.CheckSessionAsync(session.User, session.Sid, false, deadline.Token) is null ||
                session.Exp <= DateTimeOffset.UtcNow.ToUnixTimeSeconds())
            {
                Remove(id);
                return;
            }
            if (clients.ContainsKey(id))
                await hub.Clients.Client(id).SendAsync("DataChanged", change, deadline.Token);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { }
        catch (Exception) { DeliveryFailed(); }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Change notification missed. Clients will reconcile on refresh.")]
    private partial void DeliveryFailed();
}
