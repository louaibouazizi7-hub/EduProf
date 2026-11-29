# ---------- Backend EduProf : Node.js + Express + API PostgreSQL ----------
FROM node:18-alpine

WORKDIR /app
ENV NODE_ENV=production

# 1. Dépendances d'abord (cette couche reste en cache tant que package.json ne change pas)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# 2. Code du serveur
COPY server.js base.js ./

# Sécurité : le serveur ne tourne pas en administrateur (root)
USER node

EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/sante > /dev/null || exit 1

CMD ["node", "server.js"]
