# Build context: ./aclab-docs
FROM registry.access.redhat.com/ubi9/nodejs-20 AS build
USER 0
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM docker.io/nginxinc/nginx-unprivileged:1.27-alpine
COPY --from=build /app/build /usr/share/nginx/html
