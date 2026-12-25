using System.Text.RegularExpressions;

namespace FoMart.Domain.Rules;

public static partial class TransferMatcher
{
    [GeneratedRegex(@"[hH][dD][0-9]{8}(?![0-9])", RegexOptions.CultureInvariant)]
    private static partial Regex Pattern();

    public static string? Extract(string content, string? hint)
    {
        var matches = Pattern().Matches(content);
        if (matches.Count != 1) return null;
        var code = matches[0].Value.ToUpperInvariant();
        return string.IsNullOrWhiteSpace(hint) || string.Equals(code, hint.Trim(), StringComparison.OrdinalIgnoreCase)
            ? code : null;
    }

    public static bool Eligible(DateTime occurred, DateTime created) =>
        occurred.Ticks / TimeSpan.TicksPerSecond >= created.Ticks / TimeSpan.TicksPerSecond;

    public static bool Supported(string? bin) => bin == "970436";
}
