FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY services/notification-service/package*.json ./
RUN npm ci --omit=dev
COPY services/shared ./services/shared
COPY services/notification-service/src ./services/notification-service/src
RUN mkdir -p /data && chown -R node:node /app /data
USER node
EXPOSE 8000
CMD ["node", "services/notification-service/src/index.cjs"]
