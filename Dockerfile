# =========================================
# AUREVIX Backend - Build Stage
# =========================================
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build

WORKDIR /src

COPY src/backend/Aurevix.Api/Aurevix.Api.csproj \
     src/backend/Aurevix.Api/

RUN dotnet restore \
    src/backend/Aurevix.Api/Aurevix.Api.csproj

COPY src/backend/Aurevix.Api/ \
     src/backend/Aurevix.Api/

RUN dotnet publish \
    src/backend/Aurevix.Api/Aurevix.Api.csproj \
    -c Release \
    -o /app/publish \
    --no-restore

# =========================================
# AUREVIX Backend - Runtime Stage
# =========================================
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final

WORKDIR /app

COPY --from=build /app/publish .

ENV ASPNETCORE_URLS=http://0.0.0.0:10000

EXPOSE 10000

USER $APP_UID

CMD ["sh", "-c", "export ASPNETCORE_URLS=\"http://0.0.0.0:${PORT:-10000}\"; exec dotnet Aurevix.Api.dll"]
