using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Smart_Routes.Infrastructure.Data.Migrations
{
    /// <inheritdoc />
    public partial class InitialPostgres : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "AspNetRoles",
                columns: table => new
                {
                    Id = table.Column<string>(type: "text", nullable: false),
                    Name = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                    NormalizedName = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                    ConcurrencyStamp = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetRoles", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "AspNetUsers",
                columns: table => new
                {
                    Id = table.Column<string>(type: "text", nullable: false),
                    FirstName = table.Column<string>(type: "text", nullable: true),
                    LastName = table.Column<string>(type: "text", nullable: true),
                    Active = table.Column<bool>(type: "boolean", nullable: false),
                    SmsTwoFactorEnabled = table.Column<bool>(type: "boolean", nullable: false),
                    LastLoginAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    UserName = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                    NormalizedUserName = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                    Email = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                    NormalizedEmail = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                    EmailConfirmed = table.Column<bool>(type: "boolean", nullable: false),
                    PasswordHash = table.Column<string>(type: "text", nullable: true),
                    SecurityStamp = table.Column<string>(type: "text", nullable: true),
                    ConcurrencyStamp = table.Column<string>(type: "text", nullable: true),
                    PhoneNumber = table.Column<string>(type: "text", nullable: true),
                    PhoneNumberConfirmed = table.Column<bool>(type: "boolean", nullable: false),
                    TwoFactorEnabled = table.Column<bool>(type: "boolean", nullable: false),
                    LockoutEnd = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    LockoutEnabled = table.Column<bool>(type: "boolean", nullable: false),
                    AccessFailedCount = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetUsers", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "DistributionCenters",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    LogisticsProgram = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    X = table.Column<double>(type: "double precision", nullable: true),
                    Y = table.Column<double>(type: "double precision", nullable: true),
                    Created = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "text", nullable: true),
                    LastModified = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastModifiedBy = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DistributionCenters", x => x.Id);
                    table.CheckConstraint("CK_DistributionCenters_Coordinates", "(\"X\" IS NULL AND \"Y\" IS NULL) OR (\"X\" BETWEEN -180 AND 180 AND \"Y\" BETWEEN -90 AND 90)");
                });

            migrationBuilder.CreateTable(
                name: "OutboxMessages",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Type = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Content = table.Column<string>(type: "text", nullable: false),
                    OccurredOn = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ProcessedOn = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    Attempts = table.Column<int>(type: "integer", nullable: false),
                    Error = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OutboxMessages", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "Zones",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Created = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "text", nullable: true),
                    LastModified = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastModifiedBy = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Zones", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "AspNetRoleClaims",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    RoleId = table.Column<string>(type: "text", nullable: false),
                    ClaimType = table.Column<string>(type: "text", nullable: true),
                    ClaimValue = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetRoleClaims", x => x.Id);
                    table.ForeignKey(
                        name: "FK_AspNetRoleClaims_AspNetRoles_RoleId",
                        column: x => x.RoleId,
                        principalTable: "AspNetRoles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "Administrators",
                columns: table => new
                {
                    Id = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: false),
                    AccessLevel = table.Column<int>(type: "integer", nullable: false),
                    Created = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "text", nullable: true),
                    LastModified = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastModifiedBy = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Administrators", x => x.Id);
                    table.CheckConstraint("CK_Administrators_AccessLevel", "\"AccessLevel\" IN (0, 1)");
                    table.ForeignKey(
                        name: "FK_Administrators_AspNetUsers_Id",
                        column: x => x.Id,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "AspNetUserClaims",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    UserId = table.Column<string>(type: "text", nullable: false),
                    ClaimType = table.Column<string>(type: "text", nullable: true),
                    ClaimValue = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetUserClaims", x => x.Id);
                    table.ForeignKey(
                        name: "FK_AspNetUserClaims_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "AspNetUserLogins",
                columns: table => new
                {
                    LoginProvider = table.Column<string>(type: "text", nullable: false),
                    ProviderKey = table.Column<string>(type: "text", nullable: false),
                    ProviderDisplayName = table.Column<string>(type: "text", nullable: true),
                    UserId = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetUserLogins", x => new { x.LoginProvider, x.ProviderKey });
                    table.ForeignKey(
                        name: "FK_AspNetUserLogins_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "AspNetUserRoles",
                columns: table => new
                {
                    UserId = table.Column<string>(type: "text", nullable: false),
                    RoleId = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetUserRoles", x => new { x.UserId, x.RoleId });
                    table.ForeignKey(
                        name: "FK_AspNetUserRoles_AspNetRoles_RoleId",
                        column: x => x.RoleId,
                        principalTable: "AspNetRoles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_AspNetUserRoles_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "AspNetUserTokens",
                columns: table => new
                {
                    UserId = table.Column<string>(type: "text", nullable: false),
                    LoginProvider = table.Column<string>(type: "text", nullable: false),
                    Name = table.Column<string>(type: "text", nullable: false),
                    Value = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetUserTokens", x => new { x.UserId, x.LoginProvider, x.Name });
                    table.ForeignKey(
                        name: "FK_AspNetUserTokens_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "DeliveryPersons",
                columns: table => new
                {
                    Id = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: false),
                    DateOfBirth = table.Column<DateOnly>(type: "date", nullable: false),
                    Fleet = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    Created = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "text", nullable: true),
                    LastModified = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastModifiedBy = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DeliveryPersons", x => x.Id);
                    table.CheckConstraint("CK_DeliveryPersons_Adult", "\"DateOfBirth\" <= CURRENT_DATE - INTERVAL '18 years'");
                    table.ForeignKey(
                        name: "FK_DeliveryPersons_AspNetUsers_Id",
                        column: x => x.Id,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "LogisticsCoordinators",
                columns: table => new
                {
                    Id = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: false),
                    Specialty = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Created = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "text", nullable: true),
                    LastModified = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastModifiedBy = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_LogisticsCoordinators", x => x.Id);
                    table.ForeignKey(
                        name: "FK_LogisticsCoordinators_AspNetUsers_Id",
                        column: x => x.Id,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "OperationsSupervisors",
                columns: table => new
                {
                    Id = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: false),
                    ControlArea = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Created = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "text", nullable: true),
                    LastModified = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastModifiedBy = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OperationsSupervisors", x => x.Id);
                    table.ForeignKey(
                        name: "FK_OperationsSupervisors_AspNetUsers_Id",
                        column: x => x.Id,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "RefreshTokens",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    UserId = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: false),
                    TokenHash = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    ExpiresAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    RevokedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RefreshTokens", x => x.Id);
                    table.ForeignKey(
                        name: "FK_RefreshTokens_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "VerificationCodes",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    UserId = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: false),
                    Purpose = table.Column<int>(type: "integer", nullable: false),
                    CodeHash = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ExpiresAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ConsumedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    Attempts = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_VerificationCodes", x => x.Id);
                    table.ForeignKey(
                        name: "FK_VerificationCodes_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "CenterZones",
                columns: table => new
                {
                    DistributionCenterId = table.Column<int>(type: "integer", nullable: false),
                    ZoneId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CenterZones", x => new { x.DistributionCenterId, x.ZoneId });
                    table.ForeignKey(
                        name: "FK_CenterZones_DistributionCenters_DistributionCenterId",
                        column: x => x.DistributionCenterId,
                        principalTable: "DistributionCenters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CenterZones_Zones_ZoneId",
                        column: x => x.ZoneId,
                        principalTable: "Zones",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Stops",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Address = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    X = table.Column<double>(type: "double precision", nullable: true),
                    Y = table.Column<double>(type: "double precision", nullable: true),
                    ZoneId = table.Column<int>(type: "integer", nullable: false),
                    Created = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "text", nullable: true),
                    LastModified = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastModifiedBy = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Stops", x => x.Id);
                    table.CheckConstraint("CK_Stops_Coordinates", "(\"X\" IS NULL AND \"Y\" IS NULL) OR (\"X\" BETWEEN -180 AND 180 AND \"Y\" BETWEEN -90 AND 90)");
                    table.ForeignKey(
                        name: "FK_Stops_Zones_ZoneId",
                        column: x => x.ZoneId,
                        principalTable: "Zones",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "DeliveryPersonCenters",
                columns: table => new
                {
                    DeliveryPersonId = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: false),
                    DistributionCenterId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DeliveryPersonCenters", x => new { x.DeliveryPersonId, x.DistributionCenterId });
                    table.ForeignKey(
                        name: "FK_DeliveryPersonCenters_DeliveryPersons_DeliveryPersonId",
                        column: x => x.DeliveryPersonId,
                        principalTable: "DeliveryPersons",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_DeliveryPersonCenters_DistributionCenters_DistributionCente~",
                        column: x => x.DistributionCenterId,
                        principalTable: "DistributionCenters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "BalanceCriteria",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Description = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    AuthorCoordinatorId = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: true),
                    Created = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "text", nullable: true),
                    LastModified = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastModifiedBy = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BalanceCriteria", x => x.Id);
                    table.ForeignKey(
                        name: "FK_BalanceCriteria_LogisticsCoordinators_AuthorCoordinatorId",
                        column: x => x.AuthorCoordinatorId,
                        principalTable: "LogisticsCoordinators",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "CoordinatorCenters",
                columns: table => new
                {
                    CoordinatorId = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: false),
                    DistributionCenterId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CoordinatorCenters", x => new { x.CoordinatorId, x.DistributionCenterId });
                    table.ForeignKey(
                        name: "FK_CoordinatorCenters_DistributionCenters_DistributionCenterId",
                        column: x => x.DistributionCenterId,
                        principalTable: "DistributionCenters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CoordinatorCenters_LogisticsCoordinators_CoordinatorId",
                        column: x => x.CoordinatorId,
                        principalTable: "LogisticsCoordinators",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Orders",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Description = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    DeliveryType = table.Column<int>(type: "integer", nullable: false),
                    Priority = table.Column<int>(type: "integer", nullable: false),
                    WeightKg = table.Column<decimal>(type: "numeric(10,2)", precision: 10, scale: 2, nullable: false),
                    EntryDate = table.Column<DateOnly>(type: "date", nullable: false),
                    DeadlineAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Status = table.Column<int>(type: "integer", nullable: false),
                    EntryCoordinatorId = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: false),
                    DistributionCenterId = table.Column<int>(type: "integer", nullable: false),
                    StopId = table.Column<int>(type: "integer", nullable: false),
                    Created = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "text", nullable: true),
                    LastModified = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastModifiedBy = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Orders", x => x.Id);
                    table.CheckConstraint("CK_Orders_DeadlineAt", "CAST(\"DeadlineAt\" AS date) >= \"EntryDate\"");
                    table.CheckConstraint("CK_Orders_DeliveryType", "\"DeliveryType\" IN (0, 1, 2)");
                    table.CheckConstraint("CK_Orders_Priority", "\"Priority\" IN (0, 1, 2)");
                    table.CheckConstraint("CK_Orders_Status", "\"Status\" IN (0, 1, 2, 3)");
                    table.CheckConstraint("CK_Orders_WeightKg", "\"WeightKg\" > 0");
                    table.ForeignKey(
                        name: "FK_Orders_DistributionCenters_DistributionCenterId",
                        column: x => x.DistributionCenterId,
                        principalTable: "DistributionCenters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Orders_LogisticsCoordinators_EntryCoordinatorId",
                        column: x => x.EntryCoordinatorId,
                        principalTable: "LogisticsCoordinators",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Orders_Stops_StopId",
                        column: x => x.StopId,
                        principalTable: "Stops",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "BalanceParameters",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Metric = table.Column<int>(type: "integer", nullable: false),
                    Operator = table.Column<int>(type: "integer", nullable: false),
                    TargetDeliveryType = table.Column<int>(type: "integer", nullable: true),
                    AppliedValue = table.Column<decimal>(type: "numeric(18,4)", precision: 18, scale: 4, nullable: false),
                    BalanceCriterionId = table.Column<int>(type: "integer", nullable: false),
                    Created = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "text", nullable: true),
                    LastModified = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastModifiedBy = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BalanceParameters", x => x.Id);
                    table.CheckConstraint("CK_BalanceParameters_Metric", "\"Metric\" IN (0, 1, 2, 3, 4)");
                    table.CheckConstraint("CK_BalanceParameters_Operator", "\"Operator\" IN (0, 1, 2)");
                    table.CheckConstraint("CK_BalanceParameters_ProportionRange", "\"Metric\" <> 1 OR (\"AppliedValue\" >= 0 AND \"AppliedValue\" <= 1)");
                    table.CheckConstraint("CK_BalanceParameters_TargetDeliveryType", "(\"Metric\" = 1 AND \"TargetDeliveryType\" IS NOT NULL) OR (\"Metric\" <> 1 AND \"TargetDeliveryType\" IS NULL)");
                    table.CheckConstraint("CK_BalanceParameters_TargetDeliveryTypeDomain", "\"TargetDeliveryType\" IS NULL OR \"TargetDeliveryType\" IN (0, 1, 2)");
                    table.ForeignKey(
                        name: "FK_BalanceParameters_BalanceCriteria_BalanceCriterionId",
                        column: x => x.BalanceCriterionId,
                        principalTable: "BalanceCriteria",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "DeliveryRecords",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    DeliveredAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Result = table.Column<int>(type: "integer", nullable: false),
                    Observations = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    RouteId = table.Column<int>(type: "integer", nullable: false),
                    OrderId = table.Column<int>(type: "integer", nullable: false),
                    Created = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "text", nullable: true),
                    LastModified = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastModifiedBy = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DeliveryRecords", x => x.Id);
                    table.CheckConstraint("CK_DeliveryRecords_Result", "\"Result\" IN (0, 1)");
                });

            migrationBuilder.CreateTable(
                name: "Reschedulings",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    RequestDate = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Reason = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    Status = table.Column<int>(type: "integer", nullable: false),
                    ManualResult = table.Column<int>(type: "integer", nullable: true),
                    ResolutionDate = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    RouteId = table.Column<int>(type: "integer", nullable: false),
                    OrderId = table.Column<int>(type: "integer", nullable: false),
                    ResolverCoordinatorId = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: false),
                    Created = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "text", nullable: true),
                    LastModified = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastModifiedBy = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Reschedulings", x => x.Id);
                    table.CheckConstraint("CK_Reschedulings_ManualResult", "\"ManualResult\" IS NULL OR \"ManualResult\" IN (0, 1, 2)");
                    table.CheckConstraint("CK_Reschedulings_Resolution", "(\"Status\" = 2 AND \"ManualResult\" IS NOT NULL AND \"ResolutionDate\" IS NOT NULL) OR (\"Status\" <> 2 AND \"ManualResult\" IS NULL AND \"ResolutionDate\" IS NULL)");
                    table.CheckConstraint("CK_Reschedulings_ResolutionDate", "\"ResolutionDate\" IS NULL OR \"ResolutionDate\" > \"RequestDate\"");
                    table.CheckConstraint("CK_Reschedulings_Status", "\"Status\" IN (0, 1, 2)");
                    table.ForeignKey(
                        name: "FK_Reschedulings_LogisticsCoordinators_ResolverCoordinatorId",
                        column: x => x.ResolverCoordinatorId,
                        principalTable: "LogisticsCoordinators",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "ReviewParameters",
                columns: table => new
                {
                    ReviewId = table.Column<int>(type: "integer", nullable: false),
                    BalanceParameterId = table.Column<int>(type: "integer", nullable: false),
                    IndicatedValue = table.Column<decimal>(type: "numeric(18,4)", precision: 18, scale: 4, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ReviewParameters", x => new { x.ReviewId, x.BalanceParameterId });
                    table.ForeignKey(
                        name: "FK_ReviewParameters_BalanceParameters_BalanceParameterId",
                        column: x => x.BalanceParameterId,
                        principalTable: "BalanceParameters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Reviews",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Decision = table.Column<int>(type: "integer", nullable: false),
                    Observations = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: true),
                    SupervisorId = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: false),
                    RouteId = table.Column<int>(type: "integer", nullable: false),
                    BalanceCriterioId = table.Column<int>(type: "integer", nullable: true),
                    Created = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "text", nullable: true),
                    LastModified = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastModifiedBy = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Reviews", x => x.Id);
                    table.CheckConstraint("CK_Reviews_Decision", "\"Decision\" IN (0, 1, 2)");
                    table.CheckConstraint("CK_Reviews_Observations", "\"Decision\" <> 1 OR \"Observations\" IS NOT NULL");
                    table.ForeignKey(
                        name: "FK_Reviews_BalanceCriteria_BalanceCriterioId",
                        column: x => x.BalanceCriterioId,
                        principalTable: "BalanceCriteria",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Reviews_OperationsSupervisors_SupervisorId",
                        column: x => x.SupervisorId,
                        principalTable: "OperationsSupervisors",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "RK",
                columns: table => new
                {
                    CoordinatorId = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: false),
                    DistributionCenterId = table.Column<int>(type: "integer", nullable: false),
                    BalanceParameterId = table.Column<int>(type: "integer", nullable: false),
                    ReviewId = table.Column<int>(type: "integer", nullable: false),
                    DeliveryRecordId = table.Column<int>(type: "integer", nullable: false),
                    ReschedulingId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RK", x => new { x.CoordinatorId, x.DistributionCenterId, x.BalanceParameterId, x.ReviewId, x.DeliveryRecordId, x.ReschedulingId });
                    table.ForeignKey(
                        name: "FK_RK_BalanceParameters_BalanceParameterId",
                        column: x => x.BalanceParameterId,
                        principalTable: "BalanceParameters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RK_DeliveryRecords_DeliveryRecordId",
                        column: x => x.DeliveryRecordId,
                        principalTable: "DeliveryRecords",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RK_DistributionCenters_DistributionCenterId",
                        column: x => x.DistributionCenterId,
                        principalTable: "DistributionCenters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RK_LogisticsCoordinators_CoordinatorId",
                        column: x => x.CoordinatorId,
                        principalTable: "LogisticsCoordinators",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RK_Reschedulings_ReschedulingId",
                        column: x => x.ReschedulingId,
                        principalTable: "Reschedulings",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RK_Reviews_ReviewId",
                        column: x => x.ReviewId,
                        principalTable: "Reviews",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Routes",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    ScheduledDate = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    GeneratorCoordinatorId = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: false),
                    DistributionCenterId = table.Column<int>(type: "integer", nullable: false),
                    DeliveryPersonId = table.Column<string>(type: "character varying(450)", maxLength: 450, nullable: true),
                    OriginReviewId = table.Column<int>(type: "integer", nullable: true),
                    BalanceCriterionId = table.Column<int>(type: "integer", nullable: false),
                    Created = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    CreatedBy = table.Column<string>(type: "text", nullable: true),
                    LastModified = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastModifiedBy = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Routes", x => x.Id);
                    table.CheckConstraint("CK_Routes_ScheduledDate", "CAST(\"ScheduledDate\" AS date) >= CAST(\"Created\" AS date)");
                    table.ForeignKey(
                        name: "FK_Routes_BalanceCriteria_BalanceCriterionId",
                        column: x => x.BalanceCriterionId,
                        principalTable: "BalanceCriteria",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Routes_DeliveryPersons_DeliveryPersonId",
                        column: x => x.DeliveryPersonId,
                        principalTable: "DeliveryPersons",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Routes_DistributionCenters_DistributionCenterId",
                        column: x => x.DistributionCenterId,
                        principalTable: "DistributionCenters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Routes_LogisticsCoordinators_GeneratorCoordinatorId",
                        column: x => x.GeneratorCoordinatorId,
                        principalTable: "LogisticsCoordinators",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Routes_Reviews_OriginReviewId",
                        column: x => x.OriginReviewId,
                        principalTable: "Reviews",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "RouteOrders",
                columns: table => new
                {
                    RouteId = table.Column<int>(type: "integer", nullable: false),
                    OrderId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RouteOrders", x => new { x.RouteId, x.OrderId });
                    table.ForeignKey(
                        name: "FK_RouteOrders_Orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "Orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RouteOrders_Routes_RouteId",
                        column: x => x.RouteId,
                        principalTable: "Routes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "RouteParameters",
                columns: table => new
                {
                    RouteId = table.Column<int>(type: "integer", nullable: false),
                    BalanceCriterionId = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RouteParameters", x => new { x.RouteId, x.BalanceCriterionId });
                    table.ForeignKey(
                        name: "FK_RouteParameters_BalanceCriteria_BalanceCriterionId",
                        column: x => x.BalanceCriterionId,
                        principalTable: "BalanceCriteria",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_RouteParameters_Routes_RouteId",
                        column: x => x.RouteId,
                        principalTable: "Routes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "RouteStops",
                columns: table => new
                {
                    RouteId = table.Column<int>(type: "integer", nullable: false),
                    StopId = table.Column<int>(type: "integer", nullable: false),
                    VisitOrder = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_RouteStops", x => new { x.RouteId, x.StopId });
                    table.CheckConstraint("CK_RouteStops_VisitOrder", "\"VisitOrder\" >= 1");
                    table.ForeignKey(
                        name: "FK_RouteStops_Routes_RouteId",
                        column: x => x.RouteId,
                        principalTable: "Routes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_RouteStops_Stops_StopId",
                        column: x => x.StopId,
                        principalTable: "Stops",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AspNetRoleClaims_RoleId",
                table: "AspNetRoleClaims",
                column: "RoleId");

            migrationBuilder.CreateIndex(
                name: "RoleNameIndex",
                table: "AspNetRoles",
                column: "NormalizedName",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_AspNetUserClaims_UserId",
                table: "AspNetUserClaims",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_AspNetUserLogins_UserId",
                table: "AspNetUserLogins",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_AspNetUserRoles_RoleId",
                table: "AspNetUserRoles",
                column: "RoleId");

            migrationBuilder.CreateIndex(
                name: "EmailIndex",
                table: "AspNetUsers",
                column: "NormalizedEmail");

            migrationBuilder.CreateIndex(
                name: "IX_AspNetUsers_Email",
                table: "AspNetUsers",
                column: "Email",
                unique: true,
                filter: "\"Email\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "UserNameIndex",
                table: "AspNetUsers",
                column: "NormalizedUserName",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_BalanceCriteria_AuthorCoordinatorId",
                table: "BalanceCriteria",
                column: "AuthorCoordinatorId");

            migrationBuilder.CreateIndex(
                name: "IX_BalanceParameters_BalanceCriterionId",
                table: "BalanceParameters",
                column: "BalanceCriterionId");

            migrationBuilder.CreateIndex(
                name: "IX_CenterZones_ZoneId",
                table: "CenterZones",
                column: "ZoneId");

            migrationBuilder.CreateIndex(
                name: "IX_CoordinatorCenters_DistributionCenterId",
                table: "CoordinatorCenters",
                column: "DistributionCenterId");

            migrationBuilder.CreateIndex(
                name: "IX_DeliveryPersonCenters_DistributionCenterId",
                table: "DeliveryPersonCenters",
                column: "DistributionCenterId");

            migrationBuilder.CreateIndex(
                name: "IX_DeliveryRecords_RouteId_OrderId",
                table: "DeliveryRecords",
                columns: new[] { "RouteId", "OrderId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Orders_DistributionCenterId_StopId_DeliveryType_Description~",
                table: "Orders",
                columns: new[] { "DistributionCenterId", "StopId", "DeliveryType", "Description", "EntryDate" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Orders_EntryCoordinatorId",
                table: "Orders",
                column: "EntryCoordinatorId");

            migrationBuilder.CreateIndex(
                name: "IX_Orders_StopId",
                table: "Orders",
                column: "StopId");

            migrationBuilder.CreateIndex(
                name: "IX_OutboxMessages_ProcessedOn_OccurredOn",
                table: "OutboxMessages",
                columns: new[] { "ProcessedOn", "OccurredOn" },
                filter: "\"ProcessedOn\" IS NULL");

            migrationBuilder.CreateIndex(
                name: "IX_RefreshTokens_TokenHash",
                table: "RefreshTokens",
                column: "TokenHash",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_RefreshTokens_UserId",
                table: "RefreshTokens",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_Reschedulings_ResolverCoordinatorId",
                table: "Reschedulings",
                column: "ResolverCoordinatorId");

            migrationBuilder.CreateIndex(
                name: "IX_Reschedulings_RouteId_OrderId",
                table: "Reschedulings",
                columns: new[] { "RouteId", "OrderId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ReviewParameters_BalanceParameterId",
                table: "ReviewParameters",
                column: "BalanceParameterId");

            migrationBuilder.CreateIndex(
                name: "IX_Reviews_BalanceCriterioId",
                table: "Reviews",
                column: "BalanceCriterioId");

            migrationBuilder.CreateIndex(
                name: "IX_Reviews_RouteId",
                table: "Reviews",
                column: "RouteId");

            migrationBuilder.CreateIndex(
                name: "IX_Reviews_SupervisorId",
                table: "Reviews",
                column: "SupervisorId");

            migrationBuilder.CreateIndex(
                name: "IX_RK_BalanceParameterId",
                table: "RK",
                column: "BalanceParameterId");

            migrationBuilder.CreateIndex(
                name: "IX_RK_DeliveryRecordId",
                table: "RK",
                column: "DeliveryRecordId");

            migrationBuilder.CreateIndex(
                name: "IX_RK_DistributionCenterId",
                table: "RK",
                column: "DistributionCenterId");

            migrationBuilder.CreateIndex(
                name: "IX_RK_ReschedulingId",
                table: "RK",
                column: "ReschedulingId");

            migrationBuilder.CreateIndex(
                name: "IX_RK_ReviewId",
                table: "RK",
                column: "ReviewId");

            migrationBuilder.CreateIndex(
                name: "IX_RouteOrders_OrderId",
                table: "RouteOrders",
                column: "OrderId");

            migrationBuilder.CreateIndex(
                name: "IX_RouteParameters_BalanceCriterionId",
                table: "RouteParameters",
                column: "BalanceCriterionId");

            migrationBuilder.CreateIndex(
                name: "IX_Routes_BalanceCriterionId",
                table: "Routes",
                column: "BalanceCriterionId");

            migrationBuilder.CreateIndex(
                name: "IX_Routes_DeliveryPersonId",
                table: "Routes",
                column: "DeliveryPersonId");

            migrationBuilder.CreateIndex(
                name: "IX_Routes_DistributionCenterId",
                table: "Routes",
                column: "DistributionCenterId");

            migrationBuilder.CreateIndex(
                name: "IX_Routes_GeneratorCoordinatorId",
                table: "Routes",
                column: "GeneratorCoordinatorId");

            migrationBuilder.CreateIndex(
                name: "IX_Routes_OriginReviewId",
                table: "Routes",
                column: "OriginReviewId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_RouteStops_RouteId_VisitOrder",
                table: "RouteStops",
                columns: new[] { "RouteId", "VisitOrder" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_RouteStops_StopId",
                table: "RouteStops",
                column: "StopId");

            migrationBuilder.CreateIndex(
                name: "IX_Stops_ZoneId",
                table: "Stops",
                column: "ZoneId");

            migrationBuilder.CreateIndex(
                name: "IX_VerificationCodes_UserId_Purpose",
                table: "VerificationCodes",
                columns: new[] { "UserId", "Purpose" });

            migrationBuilder.AddForeignKey(
                name: "FK_DeliveryRecords_RouteOrders_RouteId_OrderId",
                table: "DeliveryRecords",
                columns: new[] { "RouteId", "OrderId" },
                principalTable: "RouteOrders",
                principalColumns: new[] { "RouteId", "OrderId" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Reschedulings_RouteOrders_RouteId_OrderId",
                table: "Reschedulings",
                columns: new[] { "RouteId", "OrderId" },
                principalTable: "RouteOrders",
                principalColumns: new[] { "RouteId", "OrderId" },
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_ReviewParameters_Reviews_ReviewId",
                table: "ReviewParameters",
                column: "ReviewId",
                principalTable: "Reviews",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Reviews_Routes_RouteId",
                table: "Reviews",
                column: "RouteId",
                principalTable: "Routes",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_DeliveryPersons_AspNetUsers_Id",
                table: "DeliveryPersons");

            migrationBuilder.DropForeignKey(
                name: "FK_LogisticsCoordinators_AspNetUsers_Id",
                table: "LogisticsCoordinators");

            migrationBuilder.DropForeignKey(
                name: "FK_OperationsSupervisors_AspNetUsers_Id",
                table: "OperationsSupervisors");

            migrationBuilder.DropForeignKey(
                name: "FK_BalanceCriteria_LogisticsCoordinators_AuthorCoordinatorId",
                table: "BalanceCriteria");

            migrationBuilder.DropForeignKey(
                name: "FK_Routes_LogisticsCoordinators_GeneratorCoordinatorId",
                table: "Routes");

            migrationBuilder.DropForeignKey(
                name: "FK_Reviews_BalanceCriteria_BalanceCriterioId",
                table: "Reviews");

            migrationBuilder.DropForeignKey(
                name: "FK_Routes_BalanceCriteria_BalanceCriterionId",
                table: "Routes");

            migrationBuilder.DropForeignKey(
                name: "FK_Routes_DistributionCenters_DistributionCenterId",
                table: "Routes");

            migrationBuilder.DropForeignKey(
                name: "FK_Routes_DeliveryPersons_DeliveryPersonId",
                table: "Routes");

            migrationBuilder.DropForeignKey(
                name: "FK_Routes_Reviews_OriginReviewId",
                table: "Routes");

            migrationBuilder.DropTable(
                name: "Administrators");

            migrationBuilder.DropTable(
                name: "AspNetRoleClaims");

            migrationBuilder.DropTable(
                name: "AspNetUserClaims");

            migrationBuilder.DropTable(
                name: "AspNetUserLogins");

            migrationBuilder.DropTable(
                name: "AspNetUserRoles");

            migrationBuilder.DropTable(
                name: "AspNetUserTokens");

            migrationBuilder.DropTable(
                name: "CenterZones");

            migrationBuilder.DropTable(
                name: "CoordinatorCenters");

            migrationBuilder.DropTable(
                name: "DeliveryPersonCenters");

            migrationBuilder.DropTable(
                name: "OutboxMessages");

            migrationBuilder.DropTable(
                name: "RefreshTokens");

            migrationBuilder.DropTable(
                name: "ReviewParameters");

            migrationBuilder.DropTable(
                name: "RK");

            migrationBuilder.DropTable(
                name: "RouteParameters");

            migrationBuilder.DropTable(
                name: "RouteStops");

            migrationBuilder.DropTable(
                name: "VerificationCodes");

            migrationBuilder.DropTable(
                name: "AspNetRoles");

            migrationBuilder.DropTable(
                name: "BalanceParameters");

            migrationBuilder.DropTable(
                name: "DeliveryRecords");

            migrationBuilder.DropTable(
                name: "Reschedulings");

            migrationBuilder.DropTable(
                name: "RouteOrders");

            migrationBuilder.DropTable(
                name: "Orders");

            migrationBuilder.DropTable(
                name: "Stops");

            migrationBuilder.DropTable(
                name: "Zones");

            migrationBuilder.DropTable(
                name: "AspNetUsers");

            migrationBuilder.DropTable(
                name: "LogisticsCoordinators");

            migrationBuilder.DropTable(
                name: "BalanceCriteria");

            migrationBuilder.DropTable(
                name: "DistributionCenters");

            migrationBuilder.DropTable(
                name: "DeliveryPersons");

            migrationBuilder.DropTable(
                name: "Reviews");

            migrationBuilder.DropTable(
                name: "OperationsSupervisors");

            migrationBuilder.DropTable(
                name: "Routes");
        }
    }
}
