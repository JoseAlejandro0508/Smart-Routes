using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Smart_Routes.Infrastructure.Identity;

namespace Smart_Routes.Infrastructure.Data.Configurations;

/// <summary>Persisted one-time codes used by registration, login and password reset.</summary>
public class VerificationCodeConfiguration : IEntityTypeConfiguration<VerificationCode>
{
    /// <inheritdoc />
    public void Configure(EntityTypeBuilder<VerificationCode> builder)
    {
        builder.Property(code => code.UserId)
            .HasMaxLength(450);

        builder.Property(code => code.CodeHash)
            .HasMaxLength(64)
            .IsRequired();

        // Active codes are looked up by user and purpose.
        builder.HasIndex(code => new { code.UserId, code.Purpose });

        builder.HasOne(code => code.User)
            .WithMany()
            .HasForeignKey(code => code.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
