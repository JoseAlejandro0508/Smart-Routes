namespace Smart_Routes.Domain.Entities;

public class TodoList : BaseAuditableEntity
{
    public required string? Title { get; set; }

    public Colour Colour { get; set; } = Colour.Grey;

    public IList<TodoItem> Items { get; private set; } = new List<TodoItem>();
}
