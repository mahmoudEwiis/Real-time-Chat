# One image with the web application and the API, so that both share an origin.

FROM node:24-slim AS frontend
WORKDIR /src
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS backend
WORKDIR /src
COPY .editorconfig ./
COPY backend/ backend/
WORKDIR /src/backend
RUN dotnet publish src/RealTimeChat.Api --configuration Release --output /publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=backend /publish ./
COPY --from=frontend /src/dist/realtime-chat/browser ./wwwroot
RUN mkdir uploads && chown "$APP_UID" uploads
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "RealTimeChat.Api.dll"]
