# Build context: ./aclab-docs
FROM registry.access.redhat.com/ubi9/nodejs-24 AS build
USER 0
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM docker.io/nginxinc/nginx-unprivileged:1.31-alpine
USER root
RUN apk upgrade --no-cache
USER 101
COPY --from=build /app/build /usr/share/nginx/html
