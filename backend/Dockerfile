FROM node:22-bookworm-slim

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

RUN npm run setup-engine

EXPOSE 3000

CMD ["node", "server.js"]
