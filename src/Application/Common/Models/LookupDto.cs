using Domain.Entities;

namespaceApplication.Common.Models;

public class LookupDto
{
    public int Id { get; init; }

    public required string? Title { get; init; }

    private class Mapping : Profile
    {
        public Mapping()
        {
            CreateMap<TodoList, LookupDto>();
            CreateMap<TodoItem, LookupDto>();
        }
    }
}
