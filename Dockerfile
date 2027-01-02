FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS frontend-build
WORKDIR /source
COPY package.json package-lock.json ./
RUN npm ci && node --version > /tmp/frontend.txt && npm --version >> /tmp/frontend.txt \
    && npm ls --all --json >> /tmp/frontend.txt && sha256sum /tmp/frontend.txt > /tmp/frontend.sha256
COPY angular.json tsconfig.json tsconfig.app.json tsconfig.spec.json ./
COPY scripts/ scripts/
COPY client/ client/
COPY public/ public/
# Es un token público pk; formará parte del frontend distribuido.
ARG MAPBOX_PUBLIC_TOKEN
ENV MAPBOX_PUBLIC_TOKEN=$MAPBOX_PUBLIC_TOKEN
RUN npm run build:clean

FROM mcr.microsoft.com/dotnet/sdk:10.0.405@sha256:20ea3ff66cb468380b277c332b64cf816a385e44179a11f43fbd9385de4b0f60 AS backend-build
WORKDIR /source
COPY server/MineApp.Api.csproj server/packages.lock.json server/
RUN test "$(dotnet --version)" = 10.0.405 && dotnet restore server/MineApp.Api.csproj --locked-mode
COPY server/ server/
RUN dotnet publish server/MineApp.Api.csproj -c Release -o /publish --no-restore /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0.16@sha256:482bca7e7729e4a3231f67968b91a9ae167943e8d9f1c9b3e8f4ec0216c3afeb AS runtime
WORKDIR /app
COPY --from=backend-build /publish/ ./
COPY --from=frontend-build /source/dist/mine-app/browser/ /app/wwwroot/
COPY --from=frontend-build /tmp/frontend.sha256 /app/frontend.sha256
RUN mkdir -p /var/lib/mine-app/keys && chown -R app:app /var/lib/mine-app
USER app
ENV ASPNETCORE_ENVIRONMENT=Production \
    ASPNETCORE_URLS=http://+:8080 \
    DataProtection__KeyRingPath=/var/lib/mine-app/keys \
    Spa__Enabled=true
EXPOSE 8080
ENTRYPOINT ["dotnet", "MineApp.Api.dll"]
