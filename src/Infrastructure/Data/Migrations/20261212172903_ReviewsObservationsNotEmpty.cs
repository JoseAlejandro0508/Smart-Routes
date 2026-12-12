using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Smart_Routes.Infrastructure.Data.Migrations
{
    /// <inheritdoc />
    public partial class ReviewsObservationsNotEmpty : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Reviews_Observations",
                table: "Reviews");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Reviews_Observations",
                table: "Reviews",
                sql: "[Decision] <> 1 OR LEN([Observations]) > 0");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Reviews_Observations",
                table: "Reviews");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Reviews_Observations",
                table: "Reviews",
                sql: "[Decision] <> 1 OR [Observations] IS NOT NULL");
        }
    }
}
