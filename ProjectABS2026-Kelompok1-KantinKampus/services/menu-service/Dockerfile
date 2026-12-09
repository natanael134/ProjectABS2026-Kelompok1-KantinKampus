FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY services/menu-service/package*.json ./
RUN npm ci --omit=dev
COPY services/shared ./services/shared
COPY services/menu-service/src ./services/menu-service/src
RUN mkdir -p /data && chown -R node:node /app /data
USER node
EXPOSE 8000
CMD ["node", "services/menu-service/src/index.cjs"]
