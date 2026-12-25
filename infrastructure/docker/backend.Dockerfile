FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /source
COPY src/backend/Aurevix.Api/Aurevix.Api.csproj src/backend/Aurevix.Api/
RUN dotnet restore src/backend/Aurevix.Api/Aurevix.Api.csproj
COPY src/backend/Aurevix.Api/ src/backend/Aurevix.Api/
# The API embeds this shared logo in its emails (see Aurevix.Api.csproj).
COPY src/frontend/public/figma-assets/aurevix-logo.png src/frontend/public/figma-assets/
RUN dotnet publish src/backend/Aurevix.Api/Aurevix.Api.csproj --configuration Release --no-restore --output /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "Aurevix.Api.dll"]
