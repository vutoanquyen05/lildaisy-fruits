FROM node:22-alpine
WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --omit=dev

COPY index.html ./index.html
COPY images ./images
COPY styles ./styles
COPY src ./src
COPY admin-web ./admin-web
COPY backend ./backend

EXPOSE 3000
CMD ["node", "backend/src/server.js"]
