using Smart_Routes.Application.Common.Models;

namespace Smart_Routes.Application.TodoLists.Queries.GetTodos;

public class TodosVm
{
    public IReadOnlyCollection<LookupDto> PriorityLevels { get; init; } = [];

    public IReadOnlyCollection<ColourDto> Colours { get; init; } = [];

    public IReadOnlyCollection<TodoListDto> Lists { get; init; } = [];
}

public class ColourDto
{
    public required string Code { get; init; } = string.Empty;

    public required string Name { get; init; } = string.Empty;
}
