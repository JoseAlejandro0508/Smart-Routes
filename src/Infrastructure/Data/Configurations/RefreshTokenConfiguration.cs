using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Smart_Routes.Infrastructure.Identity;

namespace Smart_Routes.Infrastructure.Data.Configurations;

/// <summary>Refresh tokens of the sessions (R-13).</summary>
public class RefreshTokenConfiguration : IEntityTypeConfiguration<RefreshToken>
{
    /// <inheritdoc />
    public void Configure(EntityTypeBuilder<RefreshToken> builder)
    {
        builder.Property(token => token.UserId)
            .HasMaxLength(450);

        builder.Property(token => token.TokenHash)
            .HasMaxLength(64)
            .IsRequired();

        // A token is looked up by its hash, and the same token cannot be stored twice.
        builder.HasIndex(token => token.TokenHash)
            .IsUnique();

        // Revoking every session of a user filters by user.
        builder.HasIndex(token => token.UserId);

        builder.HasOne(token => token.User)
            .WithMany()
            .HasForeignKey(token => token.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
