# syntax=docker/dockerfile:1

# ---------- Frontend (React + Vite) ----------
# Debian slim (glibc) en vez de Alpine: las binarias nativas de Vite/Rolldown
# se publican para glibc y en musl pueden fallar.
FROM node:24-slim AS frontend
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---------- Backend (.NET 10) ----------
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY global.json Directory.Build.props Directory.Packages.props ./
COPY src/ ./src/
RUN dotnet restore src/Web/Web.csproj

# El frontend ya está compilado: se sirve desde wwwroot y se salta el target
# PublishRunWebpack (que exigiría Node dentro de la imagen del SDK).
COPY --from=frontend /app/dist ./src/Web/wwwroot

# GenerateOpenApiDocuments arranca la app durante el publish y necesita una
# cadena de conexión para construir el DbContext (no llega a conectarse: en
# Production no se migra al inicio). Es solo del stage de build; la imagen
# final no la hereda.
ENV ConnectionStrings__DefaultConnection="Host=localhost;Port=5432;Database=postgres;Username=postgres;Password=postgres"

RUN dotnet publish src/Web/Web.csproj -c Release -o /out --no-restore -p:SkipSpaBuild=true

# ---------- Runtime ----------
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app
COPY --from=build /out ./

ENV ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080

# Render inyecta el puerto en $PORT; en local cae a 8080.
ENTRYPOINT ["sh", "-c", "exec dotnet Smart_Routes.Web.dll --urls http://+:${PORT:-8080}"]
