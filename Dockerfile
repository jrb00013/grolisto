FROM node:20-alpine
WORKDIR /app

RUN addgroup -S grolisto && adduser -S grolisto -G grolisto

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev || npm install --omit=dev

COPY --chown=grolisto:grolisto . .
RUN mkdir -p data/prefs data/users data/chat-sessions \
  && chown -R grolisto:grolisto /app

ENV NODE_ENV=production
USER grolisto
EXPOSE 3847

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3847/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/server.js"]
