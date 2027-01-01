# The web app as static files, only for the trial on your own computer (docker-compose.trial.yml).
# The real app stays on Vercel.
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY app.json metro.config.js tsconfig.json ./
COPY assets ./assets
COPY public ./public
COPY src ./src
# Expo writes these into the files it builds, so changing one means building again.
ARG EXPO_PUBLIC_API_URL
ARG EXPO_PUBLIC_VAPID_PUBLIC_KEY
ARG EXPO_PUBLIC_GIPHY_API_KEY
ENV EXPO_PUBLIC_BACKEND=api \
    EXPO_PUBLIC_API_URL=$EXPO_PUBLIC_API_URL \
    EXPO_PUBLIC_VAPID_PUBLIC_KEY=$EXPO_PUBLIC_VAPID_PUBLIC_KEY \
    EXPO_PUBLIC_GIPHY_API_KEY=$EXPO_PUBLIC_GIPHY_API_KEY \
    EXPO_NO_TELEMETRY=1
RUN npx expo export --platform web

FROM caddy:2
COPY deploy/Caddyfile.web /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
