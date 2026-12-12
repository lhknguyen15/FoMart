namespace FoMart.Domain.Rules;

public static class PurchaseOrderRules
{
    public const int MaxLines = 100;

    public static bool ValidQuantity(int qty, int factor) =>
        qty > 0 && factor > 0 && (long)qty * factor <= int.MaxValue;

    public static string? NormalizeNote(string? note) => string.IsNullOrWhiteSpace(note) ? null : note.Trim();

    public static string SingleLine(string value) => string.Join(' ',
        value.Split((char[]?)null, StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries));
}
