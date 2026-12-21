using System.Text.Json.Nodes;
using Xunit;

namespace FoMart.Tests;

public sealed class IdleLockTests(GrossProfitFixture db) : IClassFixture<GrossProfitFixture>
{
    private const string Settings = "/api/stores/settings";
    private const string Session = "/api/auth/session";
    private const string Activity = "/api/auth/activity";

    private async Task<JsonNode> Login(bool staff = false) =>
        (await db.SendAsync(staff ? "/api/auth/login-pin" : "/api/auth/login", HttpMethod.Post,
            staff ? new { phone = "0900000002", pin = "1234" } : (object)new { phone = "0900000001", password = "Test@123" }, token: ""))!;

    private static string Access(JsonNode auth) => auth["accessToken"]!.ToString();
    private Task<JsonNode?> Rotate(JsonNode auth, int status = 200) =>
        db.SendAsync("/api/auth/refresh", HttpMethod.Post, new { refreshToken = auth["refreshToken"]!.ToString() }, status, "");

    [Fact]
    public async Task A01_A02_Settings()
    {
        var owner = Access(await Login());
        var current = (await db.SendAsync(Settings, token:owner))!.AsObject();
        Assert.Equal(15, current["idleLockMinutes"]!.GetValue<int>());
        foreach (var token in new[] { "", db.StaffToken })
            await db.SendAsync(Settings, HttpMethod.Put, current, token == "" ? 401 : 403, token);
        Assert.False((await db.SendAsync("/api/stores", token:""))!.AsObject().ContainsKey("idleLockMinutes"));
        foreach (var json in new[] { "0","-1","481","1.5","\"15\"","null" })
        {
            var bad = current.DeepClone();
            bad["name"] = "Must not save";
            bad["idleLockMinutes"] = JsonNode.Parse(json);
            await db.SendAsync(Settings,HttpMethod.Put,bad,400,owner);
            Assert.True(JsonNode.DeepEquals(current,await db.SendAsync(Settings,token:owner)));
        }
        try
        {
            foreach (var minutes in new[] { 1,480,15 })
            {
                current["idleLockMinutes"] = minutes;
                var saved = (await db.SendAsync(Settings,HttpMethod.Put,current,token:owner))!.AsObject();
                Assert.Equal(minutes,saved["idleLockMinutes"]!.GetValue<int>());
                await db.SendAsync(Settings,HttpMethod.Put,current,409,owner);
                saved.Remove("idleLockMinutes");
                current = (await db.SendAsync(Settings,HttpMethod.Put,saved,token:owner))!.AsObject();
                Assert.Equal(minutes,current["idleLockMinutes"]!.GetValue<int>());
            }
        }
        finally { await db.SqlAsync("UPDATE core.stores SET idle_lock_minutes=15"); }
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task A03_A04_A05_A08_ActivityRotationAndExpiry(bool staff)
    {
        var other = Access(await Login(staff));
        var first = await Login(staff);
        var access = Access(first);
        var state = (await db.SendAsync(Session, token:access))!;
        Assert.Equal(15, state["idleLockMinutes"]!.GetValue<int>());
        Assert.Equal(first["idleExpiresAt"]!.ToString(),state["idleExpiresAt"]!.ToString());
        await db.SendAsync(Activity,HttpMethod.Post,new {},401,"");
        await db.SqlAsync("UPDATE auth.refresh_tokens SET last_activity_at=DATEADD(minute,-12,SYSUTCDATETIME()), idle_expires_at=DATEADD(minute,3,SYSUTCDATETIME()) WHERE id=(SELECT MAX(id) FROM auth.refresh_tokens)");
        var active = (await db.SendAsync(Activity,HttpMethod.Post,new { now="2099-01-01" },token:access))!;
        Assert.InRange((active["idleExpiresAt"]!.GetValue<DateTime>()-DateTime.UtcNow).TotalSeconds,890,901);
        var rotated = (await Rotate(first))!;
        Assert.Equal(active["idleExpiresAt"]!.ToString(),rotated["idleExpiresAt"]!.ToString());
        access = Access(rotated);
        await db.SqlAsync("UPDATE auth.refresh_tokens SET idle_expires_at=SYSUTCDATETIME() WHERE id=(SELECT MAX(id) FROM auth.refresh_tokens)");
        await db.SendAsync(Session,status:401,token:access);
        await db.SendAsync(Activity,HttpMethod.Post,new {},401,access);
        await db.SendAsync(Settings,HttpMethod.Put,new {},401,access);
        await Rotate(rotated,401);
        await db.SendAsync(Session,token:other);
    }

    [Fact]
    public async Task A06_A09_NoResurrection()
    {
        var first = await Login(true);
        var access = Access(first);
        await db.SendAsync(Session,token:access);
        try
        {
            await db.SqlAsync("UPDATE auth.refresh_tokens SET last_activity_at=DATEADD(minute,-8,SYSUTCDATETIME()) WHERE id=(SELECT MAX(id) FROM auth.refresh_tokens); UPDATE core.stores SET idle_lock_minutes=5");
            await db.SendAsync(Session,status:401,token:access);
            await db.SqlAsync("UPDATE core.stores SET idle_lock_minutes=30");
            await Rotate(first,401);
            var fresh = Access(await Login());
            await db.SqlAsync("UPDATE auth.refresh_tokens SET last_activity_at=NULL,idle_expires_at=NULL WHERE id=(SELECT MAX(id) FROM auth.refresh_tokens)");
            await db.SendAsync(Session,status:401,token:fresh);
        }
        finally { await db.SqlAsync("UPDATE core.stores SET idle_lock_minutes=15"); }
    }
}
