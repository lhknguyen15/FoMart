namespace FoMart.Domain.Rules;

public static class ReceivingRules
{
    public static string Status(IEnumerable<(long Ordered, long Received)> quantities)
    {
        bool any = false, shortfall = false;
        foreach (var (ordered, received) in quantities)
        {
            any |= received > 0;
            shortfall |= received < ordered;
        }
        return !any ? "ordered" : shortfall ? "partial" : "received";
    }
}
